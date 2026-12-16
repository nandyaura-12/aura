import AdminSettings from '../models/AdminSettings.js';
import { hashPassword, verifyPassword } from './password.js';

const DEFAULT_EMAIL = 'admin@nandysaura.in';
/** Local-dev fallback only — never used when NODE_ENV=production. */
const LOCAL_DEV_PASSWORD = 'Aura@123';

const WEAK_PASSWORDS = new Set([
  'Aura@123',
  'aura@123',
  'admin',
  'password',
  'Password1!',
  'Admin@123',
  '12345678',
]);

export const isProductionEnv = () =>
  String(process.env.NODE_ENV || '').toLowerCase() === 'production';

export const getConfiguredAdminEmail = () =>
  String(process.env.ADMIN_EMAIL || (isProductionEnv() ? '' : DEFAULT_EMAIL))
    .trim()
    .toLowerCase();

export const getConfiguredAdminPassword = () => {
  if (isProductionEnv()) {
    return String(process.env.ADMIN_PASSWORD || '');
  }
  return String(process.env.ADMIN_PASSWORD || LOCAL_DEV_PASSWORD);
};

export const isStrongAdminPassword = (password) => {
  const next = String(password || '');
  if (WEAK_PASSWORDS.has(next)) return false;
  if (/\s/.test(next) || next.length < 12) return false;
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next) || !/[^A-Za-z0-9]/.test(next)) return false;
  return true;
};

/**
 * Fail fast in production if secrets are missing/weak.
 * Does not print secret values.
 */
export const assertProductionAdminConfig = () => {
  if (!isProductionEnv()) return;

  const tokenSecret = String(process.env.ADMIN_TOKEN_SECRET || '').trim();
  if (tokenSecret.length < 32) {
    throw new Error(
      'Production requires ADMIN_TOKEN_SECRET (min 32 characters). Refusing to start.'
    );
  }

  // Existing AdminSettings is OK without ADMIN_PASSWORD in env (password already hashed in DB).
  // First boot without AdminSettings requires a strong ADMIN_PASSWORD in env.
};

/**
 * Ensure a singleton AdminSettings row exists.
 * Production: never seeds weak/default passwords; requires strong ADMIN_PASSWORD if creating.
 * Does not overwrite an existing password hash.
 */
export const ensureAdminSettings = async () => {
  const existing = await AdminSettings.findOne({ key: 'default' });
  if (existing) return existing;

  if (isProductionEnv()) {
    const email = getConfiguredAdminEmail();
    const password = String(process.env.ADMIN_PASSWORD || '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(
        'Production first-boot requires ADMIN_EMAIL. Refusing to seed admin credentials.'
      );
    }
    if (!isStrongAdminPassword(password)) {
      throw new Error(
        'Production first-boot requires a strong ADMIN_PASSWORD (12+ chars, letters, numbers, special; not a known default). Refusing to seed.'
      );
    }
    try {
      return await AdminSettings.create({
        key: 'default',
        email,
        passwordHash: hashPassword(password),
        tokenVersion: 0,
      });
    } catch (error) {
      if (error?.code === 11000) {
        return AdminSettings.findOne({ key: 'default' });
      }
      throw error;
    }
  }

  const email = getConfiguredAdminEmail();
  const password = getConfiguredAdminPassword();
  try {
    return await AdminSettings.create({
      key: 'default',
      email,
      passwordHash: hashPassword(password),
      tokenVersion: 0,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return AdminSettings.findOne({ key: 'default' });
    }
    throw error;
  }
};

export const verifyAdminCredentials = async (email, password) => {
  const settings = await ensureAdminSettings();
  const normalized = String(email || '').trim().toLowerCase();
  if (normalized !== String(settings.email).toLowerCase()) {
    return { ok: false, settings: null };
  }
  if (!verifyPassword(password, settings.passwordHash)) {
    return { ok: false, settings: null };
  }
  return { ok: true, settings };
};

export const updateAdminPassword = async (currentPassword, nextPassword) => {
  const settings = await ensureAdminSettings();
  if (!verifyPassword(currentPassword, settings.passwordHash)) {
    const err = new Error('Current password is incorrect.');
    err.status = 400;
    throw err;
  }
  const next = String(nextPassword || '');
  // Settings UI historically allowed 8+; keep that for non-prod, require strong in production.
  if (isProductionEnv() && !isStrongAdminPassword(next)) {
    const err = new Error(
      'New password must be at least 12 characters and include letters, numbers, and a special character. Spaces and known defaults are not allowed.'
    );
    err.status = 400;
    throw err;
  }
  if (
    /\s/.test(next) ||
    next.length < 8 ||
    !/[A-Za-z]/.test(next) ||
    !/[0-9]/.test(next) ||
    !/[^A-Za-z0-9]/.test(next)
  ) {
    const err = new Error(
      'New password must be at least 8 characters and include letters, numbers, and a special character. Spaces are not allowed.'
    );
    err.status = 400;
    throw err;
  }
  if (next === currentPassword) {
    const err = new Error('Choose a password different from the current one.');
    err.status = 400;
    throw err;
  }
  if (WEAK_PASSWORDS.has(next)) {
    const err = new Error('Choose a stronger password (not a common default).');
    err.status = 400;
    throw err;
  }
  settings.passwordHash = hashPassword(next);
  settings.tokenVersion = (settings.tokenVersion || 0) + 1;
  await settings.save();
  return settings;
};

export const updateAdminEmail = async (currentPassword, nextEmail) => {
  const settings = await ensureAdminSettings();
  if (!verifyPassword(currentPassword, settings.passwordHash)) {
    const err = new Error('Current password is incorrect.');
    err.status = 400;
    throw err;
  }
  const email = String(nextEmail || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Enter a valid email address.');
    err.status = 400;
    throw err;
  }
  if (email === String(settings.email).toLowerCase()) {
    const err = new Error('That is already the current admin email.');
    err.status = 400;
    throw err;
  }
  settings.email = email;
  settings.tokenVersion = (settings.tokenVersion || 0) + 1;
  await settings.save();
  return settings;
};

/**
 * Manual rotation procedure (ops):
 * 1. Set ADMIN_TOKEN_SECRET (32+ random bytes) in production .env
 * 2. Sign in with current password OR if locked out, set a one-time strong ADMIN_PASSWORD
 *    only after deleting/updating AdminSettings via secured DB access (never commit secrets)
 * 3. Use Admin Settings UI to set a new strong password (bumps tokenVersion)
 * 4. Restart API; all prior tokens are invalid after password/email change or secret rotation
 */
