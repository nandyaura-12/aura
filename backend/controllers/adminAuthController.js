import {
  ensureAdminSettings,
  updateAdminEmail,
  updateAdminPassword,
  verifyAdminCredentials,
} from '../utils/adminCredentials.js';
import { issueAdminToken } from '../utils/adminToken.js';

/** Simple in-memory login rate limit (per IP). */
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX = 20;

const clientKey = (req) =>
  String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();

const checkLoginRate = (req) => {
  const key = clientKey(req);
  const now = Date.now();
  const entry = loginAttempts.get(key) || { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + LOGIN_WINDOW_MS;
  }
  entry.count += 1;
  loginAttempts.set(key, entry);
  if (entry.count > LOGIN_MAX) {
    const err = new Error('Too many login attempts. Try again later.');
    err.status = 429;
    throw err;
  }
};

// @desc    Admin login → Bearer token
// @route   POST /api/admin/login
export const adminLogin = async (req, res) => {
  try {
    checkLoginRate(req);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const { ok, settings } = await verifyAdminCredentials(email, password);
    if (!ok || !settings) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = issueAdminToken({
      email: settings.email,
      tokenVersion: settings.tokenVersion,
    });

    return res.json({
      token,
      email: settings.email,
      role: 'admin',
      expiresInSec: 60 * 60 * 12,
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message || 'Login failed.' });
  }
};

// @desc    Current admin session
// @route   GET /api/admin/me
export const adminMe = async (req, res) => {
  try {
    const settings = await ensureAdminSettings();
    return res.json({
      email: settings.email,
      role: 'admin',
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Change admin password (invalidates prior tokens)
// @route   PUT /api/admin/password
export const adminChangePassword = async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const nextPassword = String(req.body?.nextPassword || '');
    const settings = await updateAdminPassword(currentPassword, nextPassword);
    const token = issueAdminToken({
      email: settings.email,
      tokenVersion: settings.tokenVersion,
    });
    return res.json({
      ok: true,
      message: 'Password updated.',
      token,
      email: settings.email,
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Change admin email (invalidates prior tokens)
// @route   PUT /api/admin/email
export const adminChangeEmail = async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const nextEmail = String(req.body?.nextEmail || '');
    const settings = await updateAdminEmail(currentPassword, nextEmail);
    const token = issueAdminToken({
      email: settings.email,
      tokenVersion: settings.tokenVersion,
    });
    return res.json({
      ok: true,
      message: 'Email updated.',
      token,
      email: settings.email,
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
};
