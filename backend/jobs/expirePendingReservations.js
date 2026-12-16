import Order from '../models/Order.js';
import { getCashfreeClient, isCashfreeConfigured } from '../config/cashfree.js';
import { finalizeFailedOrder, finalizePaidOrder } from '../utils/paymentLifecycle.js';

/**
 * Pending stock reservation expiry.
 *
 * Cashfree does NOT send a webhook when an order expires (official FAQ).
 * Docs: wait until order_expiry_time + Transaction Time Limit (TTL) before marking unpaid.
 * An EXPIRED order can still become PAID if a pre-expiry attempt succeeds within TTL.
 * https://www.cashfree.com/docs/payments/online/resources/payment-lifecycle
 * https://www.cashfree.com/docs/payments/online/webhooks/overview
 */

const DEFAULT_TIMEOUT_MIN = 45;
/** Cashfree TTL minimum is 10 minutes; default grace 30 must be ≥ merchant dashboard TTL. */
const DEFAULT_CF_EXPIRED_GRACE_MIN = 30;

export const getReservationTimeoutMs = () => {
  const mins = Number(process.env.STOCK_RESERVATION_TIMEOUT_MINUTES || DEFAULT_TIMEOUT_MIN);
  const safe = Number.isFinite(mins) && mins >= 5 ? mins : DEFAULT_TIMEOUT_MIN;
  return safe * 60 * 1000;
};

/**
 * Grace after first observing Cashfree order_status=EXPIRED before releasing stock.
 * Must be ≥ Cashfree dashboard TTL (min 10m, max 24h per official docs).
 */
export const getCfExpiredGraceMs = () => {
  const mins = Number(
    process.env.STOCK_RESERVATION_CF_EXPIRED_GRACE_MINUTES || DEFAULT_CF_EXPIRED_GRACE_MIN
  );
  const safe = Number.isFinite(mins) && mins >= 10 ? mins : DEFAULT_CF_EXPIRED_GRACE_MIN;
  return safe * 60 * 1000;
};

/**
 * Fetch CF order+payments. Distinguishes not-configured vs unreachable.
 * @returns {Promise<{ configured: boolean, unreachable: boolean, order: object|null, payments: any }>}
 */
export const fetchCashfreeOrderStatus = async (orderId) => {
  if (!isCashfreeConfigured()) {
    return { configured: false, unreachable: false, order: null, payments: null };
  }
  try {
    const cashfree = getCashfreeClient();
    const [orderRes, paymentsRes] = await Promise.all([
      cashfree.PGFetchOrder(orderId),
      cashfree.PGOrderFetchPayments(orderId).catch(() => ({ data: [] })),
    ]);
    return {
      configured: true,
      unreachable: false,
      order: orderRes?.data || null,
      payments: paymentsRes?.data,
    };
  } catch (error) {
    console.warn(`[stock-expiry] CF fetch failed for ${orderId}: ${error.message}`);
    return { configured: true, unreachable: true, order: null, payments: null };
  }
};

export const isCfPaid = (payload) => {
  if (!payload?.order && !payload?.payments) return false;
  const orderStatus = String(payload.order?.order_status || '').toUpperCase();
  if (orderStatus === 'PAID' || orderStatus === 'SUCCESS') return true;
  const payments = Array.isArray(payload.payments)
    ? payload.payments
    : Array.isArray(payload.payments?.payments)
      ? payload.payments.payments
      : [];
  return payments.some((p) => {
    const s = String(p?.payment_status || p?.status || '').toUpperCase();
    return s === 'SUCCESS' || s === 'PAID' || s === 'COMPLETED';
  });
};

/**
 * Pure decision helper for expiry / release (unit-testable, no I/O).
 *
 * @param {{
 *   configured: boolean,
 *   unreachable?: boolean,
 *   order?: object|null,
 *   payments?: any,
 *   now?: Date,
 *   expiredSeenAt?: Date|null,
 *   graceMs?: number,
 * }} input
 * @returns {{ action: 'paid'|'release'|'defer'|'mark_expired_seen', reason: string }}
 */
export const decideExpiryAction = (input = {}) => {
  const now = input.now || new Date();
  const graceMs = input.graceMs != null ? input.graceMs : getCfExpiredGraceMs();
  const configured = Boolean(input.configured);
  const unreachable = Boolean(input.unreachable);

  if (configured && unreachable) {
    return { action: 'defer', reason: 'cf_unreachable' };
  }

  const payload = { order: input.order, payments: input.payments };

  if (configured && isCfPaid(payload)) {
    return { action: 'paid', reason: 'cf_paid' };
  }

  // Cashfree not configured — local timeout already applied by caller; safe to release.
  if (!configured) {
    return { action: 'release', reason: 'cf_not_configured' };
  }

  // Configured but no order payload and not marked unreachable → treat as empty/null response.
  if (!input.order) {
    return { action: 'defer', reason: 'cf_null_response' };
  }

  const orderStatus = String(input.order.order_status || '').toUpperCase();

  if (orderStatus === 'EXPIRED') {
    if (!input.expiredSeenAt) {
      return { action: 'mark_expired_seen', reason: 'expired_grace_start' };
    }
    const seenAt = new Date(input.expiredSeenAt).getTime();
    if (!Number.isFinite(seenAt) || now.getTime() - seenAt < graceMs) {
      return { action: 'defer', reason: 'expired_within_grace' };
    }
    return { action: 'release', reason: 'expired_past_grace' };
  }

  // TERMINATED: merchant-terminated; docs say customers can no longer pay.
  if (orderStatus === 'TERMINATED' || orderStatus === 'CANCELLED') {
    return { action: 'release', reason: 'cf_dead' };
  }

  // ACTIVE / TERMINATION_REQUESTED / unknown — payment may still complete.
  return { action: 'defer', reason: 'cf_active' };
};

const clearExpiryClaim = async (orderId) => {
  await Order.updateOne(
    { _id: orderId, paymentStatus: 'Pending' },
    { $set: { stockExpiryClaimedAt: null } }
  );
};

/**
 * @returns {Promise<{ scanned: number, claimed: number, paid: number, released: number, skipped: number, errors: number, deferred: number }>}
 */
export const expirePendingReservations = async ({ now = new Date(), limit = 50 } = {}) => {
  const cutoff = new Date(now.getTime() - getReservationTimeoutMs());
  const summary = {
    scanned: 0,
    claimed: 0,
    paid: 0,
    released: 0,
    skipped: 0,
    errors: 0,
    deferred: 0,
  };

  const candidates = await Order.find({
    paymentStatus: 'Pending',
    stockReserved: true,
    stockCommitted: false,
    stockReleased: false,
    stockReleaseInProgress: { $ne: true },
    createdAt: { $lte: cutoff },
    $or: [{ stockExpiryClaimedAt: null }, { stockExpiryClaimedAt: { $exists: false } }],
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .select('_id orderId totalAmount stockCfExpiredAt')
    .lean();

  summary.scanned = candidates.length;

  for (const row of candidates) {
    const claimed = await Order.findOneAndUpdate(
      {
        _id: row._id,
        paymentStatus: 'Pending',
        stockReserved: true,
        stockCommitted: false,
        stockReleased: false,
        $or: [{ stockExpiryClaimedAt: null }, { stockExpiryClaimedAt: { $exists: false } }],
      },
      { $set: { stockExpiryClaimedAt: now } },
      { new: true }
    );

    if (!claimed) {
      summary.skipped += 1;
      continue;
    }
    summary.claimed += 1;

    try {
      const cf = await fetchCashfreeOrderStatus(claimed.orderId);
      const decision = decideExpiryAction({
        configured: cf.configured,
        unreachable: cf.unreachable,
        order: cf.order,
        payments: cf.payments,
        now,
        expiredSeenAt: claimed.stockCfExpiredAt,
        graceMs: getCfExpiredGraceMs(),
      });

      if (decision.action === 'paid') {
        const amount = Number(cf?.order?.order_amount);
        await finalizePaidOrder(claimed, {
          amount: Number.isFinite(amount) ? amount : claimed.totalAmount,
          source: 'expiry_job_paid',
        });
        summary.paid += 1;
        console.log(`[stock-expiry] order ${claimed.orderId} marked Paid (CF still PAID)`);
        continue;
      }

      if (decision.action === 'mark_expired_seen') {
        await Order.updateOne(
          { _id: claimed._id, paymentStatus: 'Pending' },
          {
            $set: {
              stockCfExpiredAt: now,
              stockExpiryClaimedAt: null,
            },
          }
        );
        summary.deferred += 1;
        console.log(
          `[stock-expiry] order ${claimed.orderId} CF EXPIRED — grace started (${getCfExpiredGraceMs() / 60000}m)`
        );
        continue;
      }

      if (decision.action === 'defer') {
        await clearExpiryClaim(claimed._id);
        summary.deferred += 1;
        console.log(`[stock-expiry] order ${claimed.orderId} deferred: ${decision.reason}`);
        continue;
      }

      if (decision.action === 'release') {
        const result = await finalizeFailedOrder(claimed, {
          action: 'expire',
          source: 'expiry_job',
        });
        if (result.skipped) {
          summary.skipped += 1;
          console.log(`[stock-expiry] order ${claimed.orderId} skipped: ${result.reason}`);
        } else {
          summary.released += 1;
          console.log(
            `[stock-expiry] order ${claimed.orderId} expired — stock released (${decision.reason})`
          );
        }
        continue;
      }

      await clearExpiryClaim(claimed._id);
      summary.skipped += 1;
    } catch (error) {
      summary.errors += 1;
      console.error(`[stock-expiry] order ${row.orderId} error: ${error.message}`);
      await clearExpiryClaim(row._id);
    }
  }

  return summary;
};

let intervalHandle = null;
let tickRunning = false;

export const startReservationExpiryScheduler = () => {
  const enabled = String(process.env.STOCK_RESERVATION_EXPIRY_ENABLED || 'true').toLowerCase();
  if (enabled === 'false' || enabled === '0' || enabled === 'off') {
    console.log('[stock-expiry] scheduler disabled via STOCK_RESERVATION_EXPIRY_ENABLED');
    return null;
  }

  const everyMin = Number(process.env.STOCK_RESERVATION_EXPIRY_INTERVAL_MINUTES || 5);
  const ms = Math.max(1, Number.isFinite(everyMin) ? everyMin : 5) * 60 * 1000;

  const tick = async () => {
    if (tickRunning) {
      console.log('[stock-expiry] skip overlapping tick');
      return;
    }
    tickRunning = true;
    try {
      const summary = await expirePendingReservations();
      if (summary.scanned > 0) {
        console.log('[stock-expiry] tick', summary);
      }
    } catch (error) {
      console.error('[stock-expiry] tick failed:', error.message);
    } finally {
      tickRunning = false;
    }
  };

  setTimeout(tick, 15_000);
  intervalHandle = setInterval(tick, ms);
  if (typeof intervalHandle.unref === 'function') intervalHandle.unref();
  console.log(
    `[stock-expiry] scheduler started (every ${Math.max(1, everyMin)}m, timeout ${getReservationTimeoutMs() / 60000}m, CF expired grace ${getCfExpiredGraceMs() / 60000}m)`
  );
  return intervalHandle;
};

export const stopReservationExpiryScheduler = () => {
  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = null;
  tickRunning = false;
};

/** Test helper — expose overlap guard state. */
export const __isExpiryTickRunning = () => tickRunning;
