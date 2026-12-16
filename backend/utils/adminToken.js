import crypto from 'crypto';
import { isProductionEnv } from './adminCredentials.js';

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

export const getAdminTokenSecret = () => {
  const secret = String(process.env.ADMIN_TOKEN_SECRET || '').trim();
  if (secret) return secret;

  if (isProductionEnv()) {
    const err = new Error('ADMIN_TOKEN_SECRET is required in production.');
    err.status = 500;
    throw err;
  }

  // Local/dev only fallback — never used in production.
  const seed = String(process.env.ADMIN_PASSWORD || process.env.ADMIN_EMAIL || 'aura-admin-dev');
  return crypto.createHash('sha256').update(`aura-admin-token:${seed}`).digest('hex');
};

const sign = (payloadB64) =>
  b64url(crypto.createHmac('sha256', getAdminTokenSecret()).update(payloadB64).digest());

/**
 * @param {{ email: string, tokenVersion?: number, expiresInSec?: number }} opts
 */
export const issueAdminToken = ({ email, tokenVersion = 0, expiresInSec = 60 * 60 * 12 } = {}) => {
  const payload = {
    role: 'admin',
    email: String(email || '').trim().toLowerCase(),
    v: Number(tokenVersion) || 0,
    exp: Math.floor(Date.now() / 1000) + Math.max(300, Number(expiresInSec) || 43200),
    iat: Math.floor(Date.now() / 1000),
  };
  const payloadB64 = b64url(JSON.stringify(payload));
  return `${payloadB64}.${sign(payloadB64)}`;
};

export const verifyAdminToken = (token) => {
  const raw = String(token || '').trim();
  if (!raw || !raw.includes('.')) {
    const err = new Error('Invalid admin token.');
    err.status = 401;
    throw err;
  }
  const [payloadB64, sig] = raw.split('.');
  const expected = sign(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const err = new Error('Invalid admin token.');
    err.status = 401;
    throw err;
  }
  let payload;
  try {
    payload = JSON.parse(fromB64url(payloadB64));
  } catch {
    const err = new Error('Invalid admin token.');
    err.status = 401;
    throw err;
  }
  if (payload.role !== 'admin') {
    const err = new Error('Admin role required.');
    err.status = 403;
    throw err;
  }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    const err = new Error('Admin session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
  return payload;
};
