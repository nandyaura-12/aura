import crypto from 'crypto';
import { getCashfreeClient, isCashfreeConfigured } from '../config/cashfree.js';

/**
 * Cashfree PG webhook signature verification (official algorithm):
 *   signedPayload = x-webhook-timestamp + rawBody
 *   expected = Base64(HMAC-SHA256(signedPayload, clientSecret))
 * Docs: https://www.cashfree.com/docs/api-reference/payments/latest/webhooks/signature-verification
 *
 * Prefer SDK PGVerifyWebhookSignature; fall back to the same HMAC manually.
 */

const DEFAULT_TIMESTAMP_TOLERANCE_MIN = 15;

export const getWebhookTimestampToleranceMs = () => {
  const mins = Number(
    process.env.CASHFREE_WEBHOOK_TIMESTAMP_TOLERANCE_MINUTES || DEFAULT_TIMESTAMP_TOLERANCE_MIN
  );
  const safe = Number.isFinite(mins) && mins >= 1 ? mins : DEFAULT_TIMESTAMP_TOLERANCE_MIN;
  return safe * 60 * 1000;
};

/** Normalize Cashfree timestamp (ms or seconds) to ms. */
export const normalizeWebhookTimestampMs = (timestamp) => {
  const n = Number(timestamp);
  if (!Number.isFinite(n) || n <= 0) return null;
  // Seconds since epoch are ~1e9–1e10; ms are ~1e12+.
  return n < 1e12 ? n * 1000 : n;
};

/**
 * Reject replayed / skewed webhook timestamps.
 * Cashfree docs require signature over timestamp+body but do not specify a skew window;
 * this is local hardening (default ±15 minutes, configurable).
 */
export const assertWebhookTimestampFresh = (timestamp, { now = Date.now() } = {}) => {
  const tsMs = normalizeWebhookTimestampMs(timestamp);
  if (tsMs == null) {
    const err = new Error('Invalid webhook timestamp.');
    err.status = 401;
    throw err;
  }
  const skew = Math.abs(now - tsMs);
  if (skew > getWebhookTimestampToleranceMs()) {
    const err = new Error('Webhook timestamp outside allowed replay window.');
    err.status = 401;
    throw err;
  }
  return tsMs;
};

export const verifyCashfreeWebhookSignature = ({
  signature,
  timestamp,
  rawBody,
  now = Date.now(),
  skipTimestampCheck = false,
}) => {
  if (!signature || !timestamp || rawBody == null) {
    const err = new Error('Missing webhook signature, timestamp, or body.');
    err.status = 400;
    throw err;
  }
  if (!isCashfreeConfigured()) {
    const err = new Error('Cashfree is not configured on the server.');
    err.status = 503;
    throw err;
  }

  if (!skipTimestampCheck) {
    assertWebhookTimestampFresh(timestamp, { now });
  }

  const raw = typeof rawBody === 'string' ? rawBody : String(rawBody);

  try {
    const cashfree = getCashfreeClient();
    return cashfree.PGVerifyWebhookSignature(signature, raw, String(timestamp));
  } catch (sdkError) {
    // Manual HMAC — same algorithm as Cashfree docs / SDK.
    const secret = process.env.CASHFREE_SECRET_KEY;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(String(timestamp) + raw)
      .digest('base64');

    const sigBuf = Buffer.from(String(signature));
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      const err = new Error('Webhook signature verification failed.');
      err.status = 401;
      throw err;
    }
    const jsonObject = JSON.parse(raw);
    return { type: jsonObject.type, rawBody: raw, object: jsonObject };
  }
};

export const parseWebhookPayload = (verified) => {
  const object = verified?.object || verified || {};
  const type = String(object.type || verified?.type || '').toUpperCase();
  const data = object.data || {};
  const order = data.order || {};
  const payment = data.payment || {};

  const orderId = String(order.order_id || order.orderId || '').trim();
  const orderAmount = Number(order.order_amount ?? order.orderAmount);
  const paymentAmount = Number(payment.payment_amount ?? payment.paymentAmount);
  const paymentStatus = String(payment.payment_status || payment.paymentStatus || '').toUpperCase();
  const cfPaymentId = String(payment.cf_payment_id || payment.cfPaymentId || '');

  return {
    type,
    orderId,
    orderAmount: Number.isFinite(orderAmount) ? orderAmount : null,
    paymentAmount: Number.isFinite(paymentAmount) ? paymentAmount : null,
    paymentStatus,
    cfPaymentId,
    eventTime: object.event_time || null,
  };
};

/** Amount match within 1 paise. */
export const amountsMatch = (expected, actual) => {
  if (!Number.isFinite(expected) || !Number.isFinite(actual)) return false;
  return Math.abs(Number(expected) - Number(actual)) < 0.011;
};
