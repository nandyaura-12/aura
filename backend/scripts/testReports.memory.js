/**
 * Pure unit checks for Paid-only revenue aggregation logic (mirrors reportController rules).
 */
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

const aggregate = (orders) => {
  const paid = orders.filter((o) => o.paymentStatus === 'Paid');
  const pending = orders.filter((o) => o.paymentStatus === 'Pending');
  const failedPay = orders.filter((o) => o.paymentStatus === 'Failed');
  const cancelled = orders.filter((o) => o.orderStatus === 'Cancelled');
  const refunded = orders.filter((o) => o.paymentStatus === 'Refunded');

  let revenue = 0;
  paid.forEach((o) => {
    revenue += Number(o.totalAmount) || 0;
  });

  return {
    revenue,
    paidCount: paid.length,
    pendingCount: pending.length,
    failedCount: failedPay.length,
    cancelledCount: cancelled.length,
    refundAmount: refunded.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0),
  };
};

console.log('=== Paid-only revenue ===');
const sample = [
  { paymentStatus: 'Paid', orderStatus: 'Processing', totalAmount: 1000 },
  { paymentStatus: 'Pending', orderStatus: 'Pending', totalAmount: 500 },
  { paymentStatus: 'Failed', orderStatus: 'Cancelled', totalAmount: 200 },
  { paymentStatus: 'Paid', orderStatus: 'Cancelled', totalAmount: 300 },
  { paymentStatus: 'Refunded', orderStatus: 'Cancelled', totalAmount: 150 },
];
const result = aggregate(sample);
assert(result.revenue === 1300, 'revenue = Paid totals only (1000+300)');
assert(result.paidCount === 2, 'paid count 2');
assert(result.pendingCount === 1, 'pending count 1');
assert(result.failedCount === 1, 'failed count 1');
assert(result.cancelledCount === 3, 'cancelled order count 3');
assert(result.refundAmount === 150, 'refund amount from Refunded only');
assert(result.revenue !== 1000 + 500 + 200 + 300 + 150, 'does not sum all orders');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
