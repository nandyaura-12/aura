import Customer from '../models/Customer.js';
import { verifyCustomerToken } from '../utils/customerToken.js';

const extractBearer = (req) => {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : '';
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

    const payload = verifyCustomerToken(token);
    const customer = await Customer.findOne({ email: payload.email });
    if (!customer) {
      return res.status(401).json({ message: 'Customer session is no longer valid.' });
    }
    if (customer.status === 'Blocked') {
      return res.status(403).json({ message: 'This account is blocked. Please contact us.' });
    }
    if (Number(payload.v || 0) !== Number(customer.tokenVersion || 0)) {
      return res.status(401).json({ message: 'Customer session expired. Please sign in again.' });
    }

    req.customer = {
      id: String(customer._id),
      email: customer.email,
      name: customer.name,
      role: 'customer',
      tokenVersion: customer.tokenVersion || 0,
    };
    return next();
  } catch (error) {
    return res.status(error.status || 401).json({
      message: error.message || 'Customer authentication required.',
    });
  }
};
