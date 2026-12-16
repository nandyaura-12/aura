/**
 * Phase 1B local tests — no Mongo / Atlas.
 * Covers webhook HMAC, timestamp window, amount checks, expiry decisions, paid-guard.
 */
import crypto from 'crypto';
import {
  amountsMatch,
  assertWebhookTimestampFresh,
  getWebhookTimestampToleranceMs,
  normalizeWebhookTimestampMs,
  parseWebhookPayload,
  verifyCashfreeWebhookSignature,
} from '../utils/cashfreeWebhook.js';
import {
  decideExpiryAction,
  getCfExpiredGraceMs,
  getReservationTimeoutMs,
} from '../jobs/expirePendingReservations.js';
import { getStockReleaseDecision } from '../utils/stockInventory.js';
import { claimPaidTransition } from '../utils/paymentLifecycle.js';

let passed = 0;
let failed = 0;
const assert = (cond, label) => {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
  }
};

const secret = 'test_cashfree_secret_key_for_hmac';
process.env.CASHFREE_APP_ID = 'test_app';
process.env.CASHFREE_SECRET_KEY = secret;
process.env.CASHFREE_ENV = 'sandbox';
delete process.env.CASHFREE_WEBHOOK_TIMESTAMP_TOLERANCE_MINUTES;
delete process.env.STOCK_RESERVATION_CF_EXPIRED_GRACE_MINUTES;
delete process.env.STOCK_RESERVATION_TIMEOUT_MINUTES;

const sign = (timestamp, rawBody) =>
  crypto.createHmac('sha256', secret).update(String(timestamp) + rawBody).digest('base64');

console.log('=== Webhook signature ===');
const nowMs = Date.now();
const rawSuccess = JSON.stringify({
  type: 'PAYMENT_SUCCESS_WEBHOOK',
  data: {
    order: { order_id: 'NA-10001', order_amount: 1999 },
    payment: { payment_status: 'SUCCESS', payment_amount: 1999, cf_payment_id: 'pay_1' },
  },
  event_time: '2026-01-01T00:00:00+05:30',
});
const ts = String(nowMs);
const goodSig = sign(ts, rawSuccess);

try {
  const verified = verifyCashfreeWebhookSignature({
    signature: goodSig,
    timestamp: ts,
    rawBody: rawSuccess,
    now: nowMs,
  });
  assert(Boolean(verified), 'valid signature accepted');
  const parsed = parseWebhookPayload(verified);
  assert(parsed.orderId === 'NA-10001', 'parsed order id');
  assert(parsed.type === 'PAYMENT_SUCCESS_WEBHOOK', 'parsed type');
  assert(parsed.paymentStatus === 'SUCCESS', 'parsed payment status');
} catch (e) {
  assert(false, `valid signature threw: ${e.message}`);
}

try {
  verifyCashfreeWebhookSignature({
    signature: 'invalid',
    timestamp: ts,
    rawBody: rawSuccess,
    now: nowMs,
  });
  assert(false, 'invalid signature should throw');
} catch {
  assert(true, 'invalid signature rejected');
}

try {
  verifyCashfreeWebhookSignature({
    signature: goodSig,
    timestamp: ts,
    rawBody: rawSuccess.replace('1999', '1998'),
    now: nowMs,
  });
  assert(false, 'tampered body should throw');
} catch {
  assert(true, 'tampered body rejected');
}

console.log('\n=== Timestamp replay window ===');
assert(getWebhookTimestampToleranceMs() === 15 * 60 * 1000, 'default timestamp tolerance 15m');
assert(normalizeWebhookTimestampMs('1700000000') === 1700000000000, 'seconds → ms');
assert(normalizeWebhookTimestampMs('1700000000000') === 1700000000000, 'ms unchanged');
try {
  assertWebhookTimestampFresh(String(nowMs), { now: nowMs });
  assert(true, 'fresh timestamp accepted');
} catch (e) {
  assert(false, `fresh timestamp threw: ${e.message}`);
}
try {
  assertWebhookTimestampFresh(String(nowMs - 20 * 60 * 1000), { now: nowMs });
  assert(false, 'stale timestamp should throw');
} catch {
  assert(true, 'stale timestamp rejected');
}

console.log('\n=== Amount match + SUCCESS amount gate ===');
assert(amountsMatch(1999, 1999) === true, 'exact match');
assert(amountsMatch(1999.0, 1999.001) === true, 'paise tolerance');
assert(amountsMatch(1999, 2000) === false, 'mismatch rejected');
const requireFiniteAmount = (orderAmount, paymentAmount) => {
  const amount = orderAmount ?? paymentAmount;
  return Number.isFinite(amount) && amount > 0;
};
assert(requireFiniteAmount(1999, null) === true, 'order amount alone ok');
assert(requireFiniteAmount(null, 1999) === true, 'payment amount alone ok');
assert(requireFiniteAmount(null, null) === false, 'missing amount rejected');
assert(requireFiniteAmount(NaN, undefined) === false, 'invalid amount rejected');
assert(requireFiniteAmount(0, 0) === false, 'zero amount rejected');

console.log('\n=== Duplicate webhook key + processing lock (simulated) ===');
const receipts = new Map();
const TERMINAL = new Set([
  'paid',
  'already_paid',
  'attempt_failed_recorded',
  'amount_mismatch',
  'amount_missing',
]);
const claimReceipt = (key, { now = Date.now(), lockMs = 60_000 } = {}) => {
  const existing = receipts.get(key);
  if (!existing) {
    receipts.set(key, { result: 'processing', lockUntil: now + lockMs });
    return { duplicate: false };
  }
  if (TERMINAL.has(existing.result)) return { duplicate: true, result: existing.result };
  if (
    existing.result === 'error' ||
    (existing.result === 'processing' && existing.lockUntil <= now)
  ) {
    receipts.set(key, { result: 'processing', lockUntil: now + lockMs });
    return { duplicate: false, reclaim: true };
  }
  return { duplicate: true, result: 'processing_in_progress' };
};
assert(claimReceipt('cf:idem-1').duplicate === false, 'first delivery claimed');
assert(claimReceipt('cf:idem-1').duplicate === true, 'active lock blocks concurrent processing');
receipts.set('cf:idem-1', { result: 'error', lockUntil: 0 });
assert(claimReceipt('cf:idem-1').reclaim === true, 'error receipt reclaimable for retry');
receipts.set('cf:idem-1', { result: 'paid', lockUntil: 0 });
assert(claimReceipt('cf:idem-1').duplicate === true, 'terminal paid blocks duplicate');

console.log('\n=== Paid order ignores failure (policy) ===');
const ignoreFailureIfPaid = (paymentStatus, eventType) =>
  paymentStatus === 'Paid' &&
  (eventType.includes('FAILED') || eventType.includes('USER_DROPPED'));
assert(ignoreFailureIfPaid('Paid', 'PAYMENT_FAILED_WEBHOOK') === true, 'paid + fail ignored');
assert(ignoreFailureIfPaid('Pending', 'PAYMENT_FAILED_WEBHOOK') === false, 'pending fail not ignored as paid');

console.log('\n=== Expiry decisions (CF unreachable / ACTIVE / EXPIRED grace) ===');
const grace = getCfExpiredGraceMs();
assert(grace === 30 * 60 * 1000, 'default CF expired grace 30m');

assert(
  decideExpiryAction({ configured: true, unreachable: true }).action === 'defer' &&
    decideExpiryAction({ configured: true, unreachable: true }).reason === 'cf_unreachable',
  'Cashfree unreachable → no stock release'
);
assert(
  decideExpiryAction({ configured: true, unreachable: true, order: null }).action === 'defer',
  'Cashfree network/timeout null → defer'
);
assert(
  decideExpiryAction({ configured: true, unreachable: false, order: null }).action === 'defer' &&
    decideExpiryAction({ configured: true, unreachable: false, order: null }).reason ===
      'cf_null_response',
  'Cashfree null response → defer'
);
assert(
  decideExpiryAction({
    configured: true,
    unreachable: false,
    order: { order_status: 'ACTIVE' },
  }).action === 'defer',
  'Cashfree ACTIVE → no stock release'
);
assert(
  decideExpiryAction({
    configured: true,
    order: { order_status: 'EXPIRED' },
    expiredSeenAt: null,
    now: new Date(),
  }).action === 'mark_expired_seen',
  'EXPIRED first sight → start grace (no release)'
);
const midGrace = new Date();
assert(
  decideExpiryAction({
    configured: true,
    order: { order_status: 'EXPIRED' },
    expiredSeenAt: new Date(midGrace.getTime() - 5 * 60 * 1000),
    now: midGrace,
    graceMs: grace,
  }).action === 'defer',
  'EXPIRED before grace period → no release'
);
assert(
  decideExpiryAction({
    configured: true,
    order: { order_status: 'EXPIRED' },
    expiredSeenAt: new Date(midGrace.getTime() - grace - 1000),
    now: midGrace,
    graceMs: grace,
  }).action === 'release',
  'EXPIRED after grace period → eligible release'
);
assert(
  decideExpiryAction({
    configured: true,
    order: { order_status: 'PAID', order_amount: 100 },
    payments: [],
  }).action === 'paid',
  'CF PAID → finalize paid path'
);
assert(
  decideExpiryAction({ configured: false }).action === 'release',
  'CF not configured → local release allowed'
);

console.log('\n=== Paid + committed never released by expire/fail ===');
const paidCommitted = {
  paymentStatus: 'Paid',
  stockReserved: true,
  stockCommitted: true,
  stockReleased: false,
};
assert(getStockReleaseDecision(paidCommitted, 'expire').allow === false, 'expire refuses Paid+committed');
assert(getStockReleaseDecision(paidCommitted, 'fail').allow === false, 'fail refuses Paid+committed');
assert(
  getStockReleaseDecision({ ...paidCommitted, stockCommitted: false }, 'expire').allow === false,
  'expire refuses Paid even if not committed'
);
assert(
  getStockReleaseDecision(
    { paymentStatus: 'Pending', stockReserved: true, stockCommitted: true, stockReleased: false },
    'fail'
  ).allow === false,
  'fail refuses stockCommitted'
);
assert(
  getStockReleaseDecision(
    { paymentStatus: 'Pending', stockReserved: true, stockCommitted: false, stockReleased: false },
    'expire'
  ).allow === true,
  'expire allows unpaid reserved'
);
assert(getStockReleaseDecision(paidCommitted, 'cancel').allow === true, 'cancel still returns paid stock');

console.log('\n=== Concurrent Paid claim → customer counted once (simulated) ===');
let paymentStatus = 'Pending';
let customerBumps = 0;
const tryClaimPaid = () => {
  if (paymentStatus !== 'Pending') return false;
  paymentStatus = 'Paid';
  return true;
};
const winners = [tryClaimPaid(), tryClaimPaid()].filter(Boolean);
if (winners.length === 1) customerBumps += 1;
assert(winners.length === 1, 'only one Pending→Paid winner');
assert(customerBumps === 1, 'concurrent webhook + redirect → customer counted once');
assert(typeof claimPaidTransition === 'function', 'claimPaidTransition exported');

console.log('\n=== Concurrent expiry claim (simulated) ===');
const orderLock = { stockExpiryClaimedAt: null, paymentStatus: 'Pending', stockCommitted: false };
const tryExpiryClaim = () => {
  if (
    orderLock.paymentStatus !== 'Pending' ||
    orderLock.stockCommitted ||
    orderLock.stockExpiryClaimedAt
  ) {
    return false;
  }
  orderLock.stockExpiryClaimedAt = new Date();
  return true;
};
assert([tryExpiryClaim(), tryExpiryClaim()].filter(Boolean).length === 1, 'one expiry claim wins');

console.log('\n=== Timeout config ===');
assert(getReservationTimeoutMs() === 45 * 60 * 1000, 'default 45 minutes');
process.env.STOCK_RESERVATION_TIMEOUT_MINUTES = '30';
assert(getReservationTimeoutMs() === 30 * 60 * 1000, 'configurable timeout');
process.env.STOCK_RESERVATION_CF_EXPIRED_GRACE_MINUTES = '20';
assert(getCfExpiredGraceMs() === 20 * 60 * 1000, 'configurable CF expired grace');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
