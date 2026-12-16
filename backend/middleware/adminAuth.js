import { ensureAdminSettings } from '../utils/adminCredentials.js';
import { verifyAdminToken } from '../utils/adminToken.js';
import { requireCustomer } from './customerAuth.js';

/**
 * Admin Bearer from Authorization or X-Admin-Authorization
 * (storefront may send customer token on Authorization while admin uses X-Admin-Authorization).
 */
const extractAdminBearer = (req) => {
  const adminHeader = req.headers['x-admin-authorization'] || '';
  const adminMatch = /^Bearer\s+(.+)$/i.exec(adminHeader);
  if (adminMatch) return adminMatch[1];

  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : '';
};

/**
 * Require a valid admin Bearer token (role + expiry + tokenVersion).
 * Never trust frontend-only session flags. Rejects customer-role tokens.
 */
export const requireAdmin = async (req, res, next) => {
  try {
    const token = extractAdminBearer(req);
    if (!token) {
      return res.status(401).json({ message: 'Admin authentication required.' });
    }

    const payload = verifyAdminToken(token);
    const settings = await ensureAdminSettings();

    if (String(payload.email).toLowerCase() !== String(settings.email).toLowerCase()) {
      return res.status(401).json({ message: 'Admin session is no longer valid.' });
    }
    if (Number(payload.v || 0) !== Number(settings.tokenVersion || 0)) {
      return res.status(401).json({ message: 'Admin session expired. Please sign in again.' });
    }

    req.admin = {
      email: settings.email,
      role: 'admin',
      tokenVersion: settings.tokenVersion,
    };
    return next();
  } catch (error) {
    return res.status(error.status || 401).json({
      message: error.message || 'Admin authentication required.',
    });
  }
};

/**
 * GET /api/orders:
 * - No email → admin list
 * - With email → customer token required; token email must match query email
 */
export const requireAdminOrMatchingCustomerEmail = async (req, res, next) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) {
    return requireAdmin(req, res, next);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Enter a valid email.' });
  }

  return requireCustomer(req, res, (err) => {
    if (err) return next(err);
    if (String(req.customer?.email || '').toLowerCase() !== email) {
      return res.status(403).json({
        message: 'You can only access orders for your own account.',
      });
    }
    // Strip admin-only filters for customer lookup.
    delete req.query.status;
    delete req.query.search;
    req.customerOrderLookup = true;
    return next();
  });
};
