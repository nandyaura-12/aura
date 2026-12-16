/**
 * In-memory tests for admin token + credential helpers (no Mongo required for token tests).
 */
import crypto from 'crypto';
import { issueAdminToken, verifyAdminToken } from '../utils/adminToken.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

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

console.log('=== Password hash ===');
const hashed = hashPassword('Aura@123');
assert(verifyPassword('Aura@123', hashed), 'verify correct password');
assert(!verifyPassword('wrong', hashed), 'reject wrong password');

console.log('=== Admin token ===');
process.env.ADMIN_TOKEN_SECRET = 'test-secret-admin-auth';
const token = issueAdminToken({ email: 'admin@nandysaura.in', tokenVersion: 0, expiresInSec: 3600 });
const payload = verifyAdminToken(token);
assert(payload.role === 'admin', 'role is admin');
assert(payload.email === 'admin@nandysaura.in', 'email preserved');
assert(payload.v === 0, 'token version 0');

let rejected = false;
try {
  verifyAdminToken(token.slice(0, -2) + 'xx');
} catch {
  rejected = true;
}
assert(rejected, 'tampered token rejected');

const expired = issueAdminToken({ email: 'admin@nandysaura.in', tokenVersion: 0, expiresInSec: -10 });
// Force expire by crafting past exp
const [b64] = expired.split('.');
rejected = false;
try {
  verifyAdminToken(`${b64}.${crypto.createHmac('sha256', process.env.ADMIN_TOKEN_SECRET).update(b64).digest('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`);
} catch {
  rejected = true;
}
// expired token from issueAdminToken with negative expiresInSec uses Math.max(300,...) so still valid.
// Explicit past payload:
const pastPayload = Buffer.from(
  JSON.stringify({
    role: 'admin',
    email: 'admin@nandysaura.in',
    v: 0,
    exp: Math.floor(Date.now() / 1000) - 60,
    iat: Math.floor(Date.now() / 1000) - 120,
  })
)
  .toString('base64')
  .replace(/=/g, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');
const pastSig = crypto
  .createHmac('sha256', process.env.ADMIN_TOKEN_SECRET)
  .update(pastPayload)
  .digest('base64')
  .replace(/=/g, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');
rejected = false;
try {
  verifyAdminToken(`${pastPayload}.${pastSig}`);
} catch {
  rejected = true;
}
assert(rejected, 'expired token rejected');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
