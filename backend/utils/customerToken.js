import crypto from 'crypto';

const b64url = (buf) =>
  Buffer.from(buf)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const fromB64url = (str) => {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
};

const isProduction = () => String(process.env.NODE_ENV || '').toLowerCase() === 'production';

/**
 * Customer token secret — never reuse admin token bytes without a distinct HMAC purpose prefix.
 * Production: CUSTOMER_TOKEN_SECRET or ADMIN_TOKEN_SECRET (already required) with purpose binding.
 */
export const getCustomerTokenSecret = () => {
  const dedicated = String(process.env.CUSTOMER_TOKEN_SECRET || '').trim();
  if (dedicated) return dedicated;

  const adminSecret = String(process.env.ADMIN_TOKEN_SECRET || '').trim();
  if (adminSecret) {
    return crypto.createHash('sha256').update(`aura-customer-token:${adminSecret}`).digest('hex');
  }

  if (isProduction()) {
    const err = new Error('CUSTOMER_TOKEN_SECRET or ADMIN_TOKEN_SECRET is required in production.');
    err.status = 500;
    throw err;
  }

  const seed = String(process.env.ADMIN_PASSWORD || process.env.ADMIN_EMAIL || 'aura-customer-dev');
  return crypto.createHash('sha256').update(`aura-customer-token-dev:${seed}`).digest('hex');
};

const sign = (payloadB64) =>
  b64url(crypto.createHmac('sha256', getCustomerTokenSecret()).update(payloadB64).digest());

/**
 * @param {{ email: string, customerId?: string, tokenVersion?: number, expiresInSec?: number }} opts
 */
export const issueCustomerToken = ({
  email,
  customerId = '',
  tokenVersion = 0,
  expiresInSec = 60 * 60 * 24 * 7,
} = {}) => {
  const payload = {
    role: 'customer',
    email: String(email || '').trim().toLowerCase(),
    sub: String(customerId || ''),
    v: Number(tokenVersion) || 0,
    exp: Math.floor(Date.now() / 1000) + Math.max(300, Number(expiresInSec) || 604800),
    iat: Math.floor(Date.now() / 1000),
  };
  const payloadB64 = b64url(JSON.stringify(payload));
  return `${payloadB64}.${sign(payloadB64)}`;
};

export const verifyCustomerToken = (token) => {
  const raw = String(token || '').trim();
  if (!raw || !raw.includes('.')) {
    const err = new Error('Invalid customer token.');
    err.status = 401;
    throw err;
  }
  const [payloadB64, sig] = raw.split('.');
  const expected = sign(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const err = new Error('Invalid customer token.');
    err.status = 401;
    throw err;
  }
  let payload;
  try {
    payload = JSON.parse(fromB64url(payloadB64));
  } catch {
    const err = new Error('Invalid customer token.');
    err.status = 401;
    throw err;
  }
  if (payload.role !== 'customer') {
    const err = new Error('Customer role required.');
    err.status = 403;
    throw err;
  }
  if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    const err = new Error('Invalid customer token.');
    err.status = 401;
    throw err;
  }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    const err = new Error('Customer session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
  return payload;
};
