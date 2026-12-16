import crypto from 'crypto';
import Order from '../models/Order.js';
import WebhookReceipt from '../models/WebhookReceipt.js';
import {
  parseWebhookPayload,
  verifyCashfreeWebhookSignature,
} from '../utils/cashfreeWebhook.js';
import { finalizePaidOrder } from '../utils/paymentLifecycle.js';

const SUCCESS_TYPES = new Set([
  'PAYMENT_SUCCESS_WEBHOOK',
  'PAYMENT_SUCCESS',
  'SUCCESS',
]);

const ATTEMPT_FAIL_TYPES = new Set([
  'PAYMENT_FAILED_WEBHOOK',
  'PAYMENT_FAILED',
  'PAYMENT_USER_DROPPED_WEBHOOK',
  'PAYMENT_USER_DROPPED',
]);

const PROCESSING_LOCK_MS = 60_000;

const buildIdempotencyKey = (req, parsed) => {
  const headerKey =
    req.headers['x-idempotency-header'] ||
    req.headers['x-idempotency-key'] ||
    '';
  if (headerKey) return `cf:${String(headerKey).trim()}`;

  const basis = [
    parsed.type || 'UNKNOWN',
    parsed.orderId || '',
    parsed.cfPaymentId || '',
    parsed.paymentStatus || '',
    parsed.eventTime || '',
  ].join('|');
  const hash = crypto.createHash('sha256').update(basis).digest('hex').slice(0, 40);
  return `cf:hash:${hash}`;
};

/** Terminal results — Cashfree retries must not re-apply these. */
const TERMINAL_RESULTS = new Set([
  'paid',
  'already_paid',
  'attempt_failed_recorded',
  'ignored_already_paid',
  'ignored_missing_order_id',
  'ignored_unknown_order',
  'amount_mismatch',
  'amount_missing',
]);

const isTerminalResult = (result) =>
  TERMINAL_RESULTS.has(result) || String(result || '').startsWith('ignored_type_');

/**
 * Claim idempotency key with a short processing lock so concurrent deliveries
 * of the same event do not double-process. Stale locks / errors are reclaimable.
 */
const claimWebhookReceipt = async (key, orderId, eventType) => {
  const lockUntil = new Date(Date.now() + PROCESSING_LOCK_MS);

  try {
    await WebhookReceipt.create({
      key,
      orderId,
      eventType,
      result: 'processing',
      processingLockUntil: lockUntil,
    });
    return { duplicate: false };
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }

  const now = new Date();
  const reclaimed = await WebhookReceipt.findOneAndUpdate(
    {
      key,
      $or: [
        { result: 'error' },
        { result: 'processing', processingLockUntil: { $lte: now } },
        { result: 'processing', processingLockUntil: null },
        { result: 'processing', processingLockUntil: { $exists: false } },
      ],
    },
    {
      $set: {
        orderId,
        eventType,
        result: 'processing',
        processingLockUntil: lockUntil,
      },
    },
    { new: true }
  );

  if (reclaimed) return { duplicate: false, reclaim: true };

  const existing = await WebhookReceipt.findOne({ key }).lean();
  if (existing && isTerminalResult(existing.result)) {
    return { duplicate: true, result: existing.result };
  }
  // Active processing lock held by another in-flight handler.
  return { duplicate: true, result: existing?.result || 'processing_in_progress' };
};

/**
 * POST /api/payments/cashfree/webhook
 * Requires req.rawBody (captured via express.raw for this path).
 */
export const handleCashfreeWebhook = async (req, res) => {
  let idempotencyKey = null;
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const rawBody =
      req.rawBody != null
        ? req.rawBody
        : Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : typeof req.body === 'string'
            ? req.body
            : null;

    if (rawBody == null) {
      return res.status(400).json({ message: 'Raw webhook body required for signature verification.' });
    }

    let verified;
    try {
      verified = verifyCashfreeWebhookSignature({ signature, timestamp, rawBody });
    } catch (error) {
      console.warn('[cashfree-webhook] signature rejected');
      return res.status(error.status || 401).json({ message: 'Invalid webhook signature.' });
    }

    const parsed = parseWebhookPayload(verified);
    idempotencyKey = buildIdempotencyKey(req, parsed);
    const claim = await claimWebhookReceipt(idempotencyKey, parsed.orderId, parsed.type);
    if (claim.duplicate) {
      return res.status(200).json({ ok: true, duplicate: true });
    }

    if (!parsed.orderId) {
      await WebhookReceipt.updateOne(
        { key: idempotencyKey },
        { $set: { result: 'ignored_missing_order_id', processingLockUntil: null } }
      );
      return res.status(200).json({ ok: true, ignored: true, reason: 'missing_order_id' });
    }

    const order = await Order.findOne({ orderId: parsed.orderId });
    if (!order) {
      await WebhookReceipt.updateOne(
        { key: idempotencyKey },
        { $set: { result: 'ignored_unknown_order', processingLockUntil: null } }
      );
      return res.status(200).json({ ok: true, ignored: true, reason: 'unknown_order' });
    }

    const type = parsed.type;

    // --- SUCCESS: only final confirmation path (Cashfree docs) ---
    if (SUCCESS_TYPES.has(type) || parsed.paymentStatus === 'SUCCESS') {
      const amount = parsed.orderAmount ?? parsed.paymentAmount;
      if (!Number.isFinite(amount) || amount <= 0) {
        await WebhookReceipt.updateOne(
          { key: idempotencyKey },
          { $set: { result: 'amount_missing', processingLockUntil: null } }
        );
        console.warn(`[cashfree-webhook] missing/invalid amount orderId=${parsed.orderId}`);
        return res.status(200).json({ ok: false, reason: 'amount_missing' });
      }

      try {
        const result = await finalizePaidOrder(order, {
          amount,
          source: 'webhook_success',
        });
        await WebhookReceipt.updateOne(
          { key: idempotencyKey },
          {
            $set: {
              result: result.alreadyPaid ? 'already_paid' : 'paid',
              processingLockUntil: null,
            },
          }
        );
        return res.status(200).json({
          ok: true,
          status: 'Paid',
          alreadyPaid: Boolean(result.alreadyPaid),
          reconciliation: Boolean(result.reconciliation),
        });
      } catch (error) {
        if (error.code === 'AMOUNT_MISMATCH') {
          await WebhookReceipt.updateOne(
            { key: idempotencyKey },
            { $set: { result: 'amount_mismatch', processingLockUntil: null } }
          );
          console.warn(`[cashfree-webhook] amount mismatch orderId=${parsed.orderId}`);
          return res.status(200).json({ ok: false, reason: 'amount_mismatch' });
        }
        throw error;
      }
    }

    // --- FAILED / USER_DROPPED: attempt-level only — do NOT release stock or finalize order ---
    if (
      ATTEMPT_FAIL_TYPES.has(type) ||
      parsed.paymentStatus === 'FAILED' ||
      parsed.paymentStatus === 'USER_DROPPED'
    ) {
      if (order.paymentStatus === 'Paid') {
        await WebhookReceipt.updateOne(
          { key: idempotencyKey },
          { $set: { result: 'ignored_already_paid', processingLockUntil: null } }
        );
        return res.status(200).json({ ok: true, ignored: true, reason: 'already_paid' });
      }
      order.lastPaymentSource = `webhook_${parsed.paymentStatus || type || 'failed'}`;
      await order.save();
      await WebhookReceipt.updateOne(
        { key: idempotencyKey },
        { $set: { result: 'attempt_failed_recorded', processingLockUntil: null } }
      );
      return res.status(200).json({ ok: true, recorded: true, finalized: false });
    }

    await WebhookReceipt.updateOne(
      { key: idempotencyKey },
      { $set: { result: `ignored_type_${type || 'unknown'}`, processingLockUntil: null } }
    );
    return res.status(200).json({ ok: true, ignored: true, type });
  } catch (error) {
    console.error('[cashfree-webhook] handler error:', error.message);
    if (idempotencyKey) {
      await WebhookReceipt.updateOne(
        { key: idempotencyKey },
        { $set: { result: 'error', processingLockUntil: null } }
      ).catch(() => {});
    }
    return res.status(500).json({ message: 'Webhook processing failed.' });
  }
};
