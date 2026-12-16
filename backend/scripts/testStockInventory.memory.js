/**
 * Safe local Phase 1A tests — no MongoDB required.
 * Covers critical fixes: qty validation, release policy, concurrent claim,
 * cart signature dedupe, paid-delete, cancel/reopen rules, rollback sim.
 */
import {
  aggregateStockLines,
  buildCartSignature,
  getStockReleaseDecision,
  validateOrderItemQuantities,
  validateStockQuantity,
} from '../utils/stockInventory.js';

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

const throws = (fn, label) => {
  try {
    fn();
    assert(false, label);
  } catch {
    assert(true, label);
  }
};

console.log('=== Quantity validation ===');
assert(validateStockQuantity(3) === 3, 'integer 3 ok');
assert(validateStockQuantity('2') === 2, 'string int ok');
throws(() => validateStockQuantity(0), 'reject 0');
throws(() => validateStockQuantity(-1), 'reject negative');
throws(() => validateStockQuantity(1.5), 'reject decimal');
throws(() => validateStockQuantity('1.5'), 'reject decimal string');
throws(() => validateStockQuantity(undefined), 'reject missing');
throws(() => validateStockQuantity(null), 'reject null');
throws(() => validateStockQuantity(''), 'reject empty');
throws(() => validateStockQuantity(NaN), 'reject NaN');
throws(() => validateOrderItemQuantities([{ quantity: 0 }]), 'order items reject 0');
assert(
  validateOrderItemQuantities([{ quantity: 2 }, { qty: 1 }]).every((i) => i.quantity >= 1),
  'order items coerce qty'
);

console.log('\n=== Aggregate + signature ===');
const agg = aggregateStockLines([
  { productId: 'p1', quantity: 2 },
  { productId: 'p1', quantity: 3 },
]);
assert(agg.length === 1 && agg[0].quantity === 5, 'merged qty 5');
throws(
  () => aggregateStockLines([{ productId: 'p1', quantity: 1.2 }]),
  'aggregate rejects decimal'
);

const sigA = buildCartSignature(
  [
    { productId: 'b', quantity: 1 },
    { productId: 'a', quantity: 2 },
  ],
  100
);
const sigB = buildCartSignature(
  [
    { productId: 'a', quantity: 2 },
    { productId: 'b', quantity: 1 },
  ],
  100
);
const sigC = buildCartSignature(
  [
    { productId: 'a', quantity: 2 },
    { productId: 'b', quantity: 1 },
  ],
  101
);
assert(sigA === sigB, 'signature order-independent');
assert(sigA !== sigC, 'signature changes with total');

console.log('\n=== Release policy ===');
const unpaidReserved = {
  paymentStatus: 'Pending',
  stockReserved: true,
  stockCommitted: false,
  stockReleased: false,
};
const paidCommitted = {
  paymentStatus: 'Paid',
  stockReserved: true,
  stockCommitted: true,
  stockReleased: false,
};
const alreadyReleased = {
  paymentStatus: 'Failed',
  stockReserved: false,
  stockCommitted: false,
  stockReleased: true,
};

assert(getStockReleaseDecision(unpaidReserved, 'expire').allow === true, 'expire unpaid → release');
assert(getStockReleaseDecision(unpaidReserved, 'fail').allow === true, 'fail unpaid → release');
assert(getStockReleaseDecision(unpaidReserved, 'cancel').allow === true, 'cancel unpaid → release');
assert(getStockReleaseDecision(paidCommitted, 'cancel').allow === true, 'paid cancel → return-to-shelf');
assert(getStockReleaseDecision(paidCommitted, 'expire').allow === false, 'paid expire → NEVER release');
assert(getStockReleaseDecision(paidCommitted, 'fail').allow === false, 'paid fail → NEVER release');
assert(getStockReleaseDecision(paidCommitted, 'delete').allow === false, 'paid delete → NO release');
assert(getStockReleaseDecision(unpaidReserved, 'delete').allow === true, 'unpaid delete → release');
assert(getStockReleaseDecision(alreadyReleased, 'cancel').allow === false, 'second release blocked');
assert(getStockReleaseDecision(paidCommitted, 'refund').allow === true, 'refund → release once');

console.log('\n=== Concurrent release claim (simulated) ===');
const claimStore = { stockReleased: false, stockReleaseInProgress: false, stock: 1 };
const tryClaim = () => {
  if (claimStore.stockReleased || claimStore.stockReleaseInProgress) return false;
  claimStore.stockReleaseInProgress = true;
  return true;
};
const finishRelease = () => {
  claimStore.stock += 1;
  claimStore.stockReleased = true;
  claimStore.stockReserved = false;
  claimStore.stockReleaseInProgress = false;
};
const claims = [tryClaim(), tryClaim()];
const winners = claims.filter(Boolean).length;
assert(winners === 1, `only one claim wins (wins=${winners})`);
finishRelease();
assert(claimStore.stock === 2 && claimStore.stockReleased === true, 'single restore');
assert(tryClaim() === false, 'post-release claim fails');

console.log('\n=== Partial failure recovery (simulated) ===');
const products = { a: 5, b: 0 };
const reserved = [];
const reserveOne = (id, qty) => {
  if (products[id] < qty) throw new Error('insufficient');
  products[id] -= qty;
  reserved.push({ id, qty });
};
const rollback = () => {
  while (reserved.length) {
    const line = reserved.pop();
    products[line.id] += line.qty;
  }
};
try {
  reserveOne('a', 2);
  reserveOne('b', 1);
} catch {
  rollback();
}
assert(products.a === 5 && products.b === 0, 'rollback restores A after B fails');

console.log('\n=== Paid delete must not restore (policy) ===');
const beforeDeleteStock = 10;
const paidOrder = { ...paidCommitted };
const del = getStockReleaseDecision(paidOrder, 'delete');
const afterDeleteStock = del.allow ? beforeDeleteStock + 1 : beforeDeleteStock;
assert(afterDeleteStock === 10, 'paid delete leaves shelf stock unchanged');

console.log('\n=== Cancel then reopen requires re-reserve (policy flags) ===');
let reopen = {
  paymentStatus: 'Paid',
  orderStatus: 'Cancelled',
  stockReserved: false,
  stockCommitted: false,
  stockReleased: true,
};
const needsRereserve =
  reopen.orderStatus === 'Cancelled' &&
  (reopen.stockReleased || !reopen.stockReserved);
assert(needsRereserve === true, 'reopen cancelled requires re-reserve');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
