import Customer from '../models/Customer.js';
import { verifyCustomerToken } from '../utils/customerToken.js';

const extractBearer = (req) => {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : '';
};

const loadCustomerFromToken = async (token) => {
  const payload = verifyCustomerToken(token);
  const customer = await Customer.findOne({ email: payload.email });
  if (!customer) {
    const err = new Error('Customer session is no longer valid.');
    err.status = 401;
    throw err;
  }
  if (customer.status === 'Blocked') {
    const err = new Error('This account is blocked. Please contact us.');
    err.status = 403;
    throw err;
  }
  if (Number(payload.v || 0) !== Number(customer.tokenVersion || 0)) {
    const err = new Error('Customer session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
  return {
    id: String(customer._id),
    email: customer.email,
    name: customer.name,
    role: 'customer',
    tokenVersion: customer.tokenVersion || 0,
  };
};

/**
 * Require a valid customer Bearer token (role=customer only — admin tokens rejected).
 */
export const requireCustomer = async (req, res, next) => {
  try {
    const token = extractBearer(req);
    if (!token) {
      return res.status(401).json({ message: 'Customer authentication required.' });
    }

    req.customer = await loadCustomerFromToken(token);
    return next();
  } catch (error) {
    return res.status(error.status || 401).json({
      message: error.message || 'Customer authentication required.',
    });
  }
};

/** Attach req.customer when a valid token is present; continue as guest otherwise. */
export const optionalCustomer = async (req, _res, next) => {
  try {
    const token = extractBearer(req);
    if (!token) return next();
    req.customer = await loadCustomerFromToken(token);
    return next();
  } catch {
    return next();
  }
};
