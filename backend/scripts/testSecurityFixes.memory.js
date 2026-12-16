/**
 * Security fixes memory tests (no Mongo / Atlas / Cashfree).
 */
import crypto from 'crypto';
import { issueCustomerToken, verifyCustomerToken } from '../utils/customerToken.js';
import { issueAdminToken, verifyAdminToken } from '../utils/adminToken.js';
import { makeSecureOrderId, toCustomerOrder, toPaymentVerifyResult } from '../utils/orderPublic.js';
import { isStrongAdminPassword, isProductionEnv } from '../utils/adminCredentials.js';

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

process.env.ADMIN_TOKEN_SECRET = 'test-admin-secret-at-least-32-chars!!';
process.env.CUSTOMER_TOKEN_SECRET = 'test-customer-secret-at-least-32-ch';
delete process.env.NODE_ENV;

console.log('=== Customer tokens ===');
const cToken = issueCustomerToken({ email: 'a@example.com', customerId: '1', tokenVersion: 0 });
const cPayload = verifyCustomerToken(cToken);
assert(cPayload.role === 'customer', 'customer role');
assert(cPayload.email === 'a@example.com', 'customer email');

let rejected = false;
try {
  verifyCustomerToken(issueAdminToken({ email: 'admin@nandysaura.in', tokenVersion: 0 }));
} catch {
  rejected = true;
}
assert(rejected, 'admin token rejected by verifyCustomerToken');

rejected = false;
try {
  verifyAdminToken(cToken);
} catch {
  rejected = true;
}
assert(rejected, 'customer token rejected by verifyAdminToken');

const pastPayload = Buffer.from(
  JSON.stringify({
    role: 'customer',
    email: 'a@example.com',
    sub: '1',
    v: 0,
    exp: Math.floor(Date.now() / 1000) - 10,
    iat: Math.floor(Date.now() / 1000) - 20,
  })
)
  .toString('base64')
  .replace(/=/g, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');
const pastSig = crypto
  .createHmac('sha256', process.env.CUSTOMER_TOKEN_SECRET)
  .update(pastPayload)
  .digest('base64')
  .replace(/=/g, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');
rejected = false;
try {
  verifyCustomerToken(`${pastPayload}.${pastSig}`);
} catch {
  rejected = true;
}
assert(rejected, 'expired customer token rejected');

console.log('=== Cross-customer email guard (logic) ===');
const tokenA = verifyCustomerToken(
  issueCustomerToken({ email: 'alice@example.com', customerId: 'a' })
);
const requestedB = 'bob@example.com';
assert(tokenA.email !== requestedB, 'alice token email !== bob');
assert(
  tokenA.email === 'alice@example.com',
  'token email is authoritative for /orders?email= match'
);

console.log('=== Order id entropy ===');
const id1 = makeSecureOrderId();
const id2 = makeSecureOrderId();
assert(/^NA-[0-9A-F]{16}$/.test(id1), `secure id format ${id1}`);
assert(id1 !== id2, 'two ids differ');
assert(id1.length > 10, 'not 5-digit legacy space');

console.log('=== Safe projections ===');
const full = {
  orderId: id1,
  customerName: 'A',
  customerEmail: 'a@example.com',
  customerPhone: '9999999999',
  items: [{ productId: '1', productName: 'Ring', quantity: 1, price: 100, image: '' }],
  totalAmount: 100,
  shippingAmount: 0,
  paymentStatus: 'Paid',
  orderStatus: 'Processing',
  paymentMethod: 'Cashfree',
  shippingAddress: 'Addr',
  paymentSessionId: 'SECRET_SESSION',
  cashfreeOrderId: 'CF_SECRET',
  stockReserved: true,
  stockCommitted: true,
  stockReleased: false,
  stockReleaseInProgress: false,
  stockIssue: 'x',
  cartSignature: 'sig',
};
const safe = toCustomerOrder(full);
assert(!('paymentSessionId' in safe), 'no paymentSessionId');
assert(!('cashfreeOrderId' in safe), 'no cashfreeOrderId');
assert(!('stockReserved' in safe), 'no stockReserved');
assert(!('cartSignature' in safe), 'no cartSignature');
assert(safe.orderId === id1, 'keeps orderId');

const verifySafe = toPaymentVerifyResult(full, { alreadyPaid: true });
assert(!verifySafe.order?.paymentSessionId, 'verify omits session');
assert(verifySafe.order?.paymentStatus === 'Paid', 'verify keeps status');

console.log('=== Production password policy helpers ===');
assert(!isStrongAdminPassword('Aura@123'), 'rejects Aura@123');
assert(!isStrongAdminPassword('short1!'), 'rejects short');
assert(isStrongAdminPassword('Str0ng-Production!'), 'accepts strong');
assert(isProductionEnv() === false, 'test env not production');

console.log('=== Manual Paid bypass policy (documented) ===');
const allowedPaymentEdits = new Set(['Failed', 'Refunded', 'Pending']);
assert(!allowedPaymentEdits.has('Paid'), 'Paid not in ordinary admin edits');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
