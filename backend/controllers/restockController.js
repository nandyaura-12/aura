import mongoose from 'mongoose';
import Product from '../models/Product.js';
import RestockEvent from '../models/RestockEvent.js';
import RestockSubscription from '../models/RestockSubscription.js';
import {
  cancelCustomerRestock,
  isValidEmail,
  subscribeCustomerToRestock,
  syncCustomerWishlistRestock,
} from '../utils/restockNotify.js';

const productKeyFromBody = (body = {}) =>
  String(body.productId || body.slug || body.id || '').trim();

// @desc    Subscribe for restock email (legacy Notify me form + optional customer session)
// @route   POST /api/restock/subscribe
export const subscribeRestock = async (req, res) => {
  try {
    const productId = productKeyFromBody(req.body);
    if (!productId) {
      return res.status(400).json({ message: 'Invalid product.' });
    }

    if (req.customer) {
      const result = await subscribeCustomerToRestock({
        customer: req.customer,
        productIdOrSlug: productId,
        source: 'notify_form',
      });
      if (result.reason === 'in_stock') {
        return res.status(400).json({ message: 'This product is already in stock.' });
      }
      return res.status(result.created ? 201 : 200).json({
        ok: true,
        already: Boolean(result.already),
        reactivated: Boolean(result.reactivated),
        message: result.already
          ? 'You are already subscribed.'
          : 'We will notify you when this piece is back in stock.',
      });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!mongoose.isValidObjectId(productId) && !productId) {
      return res.status(400).json({ message: 'Invalid product.' });
    }

    const product = mongoose.isValidObjectId(productId)
      ? await Product.findById(productId)
      : await Product.findOne({ slug: productId });
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    if (Number(product.stock) > 0) {
      return res.status(400).json({ message: 'This product is already in stock.' });
    }

    const existing = await RestockSubscription.findOne({ productId: product._id, email });
    if (existing) {
      if (['waiting', 'active'].includes(existing.status)) {
        return res.json({ ok: true, already: true, message: 'You are already subscribed.' });
      }
      existing.status = 'waiting';
      existing.notifiedAt = null;
      existing.lastNotifiedStock = null;
      existing.cancelledAt = null;
      existing.source = existing.source || 'notify_form';
      await existing.save();
      return res.json({ ok: true, reactivated: true, message: 'Subscription reactivated.' });
    }

    await RestockSubscription.create({
      productId: product._id,
      email,
      status: 'waiting',
      source: 'notify_form',
    });

    res.status(201).json({
      ok: true,
      message: 'We will notify you when this piece is back in stock.',
      emailConfigured: Boolean(
        process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM
      ),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.json({ ok: true, already: true, message: 'You are already subscribed.' });
    }
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Auto-subscribe when a registered customer wishlists an out-of-stock product
// @route   POST /api/restock/wishlist
export const subscribeWishlistRestock = async (req, res) => {
  try {
    const productId = productKeyFromBody(req.body);
    if (!productId) return res.status(400).json({ message: 'Invalid product.' });

    const result = await subscribeCustomerToRestock({
      customer: req.customer,
      productIdOrSlug: productId,
      source: 'wishlist',
    });

    res.json({
      ok: true,
      subscribed: Boolean(result.subscribed),
      reason: result.reason || null,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Cancel restock subscription when wishlist item is removed
// @route   POST /api/restock/wishlist/cancel
export const cancelWishlistRestock = async (req, res) => {
  try {
    const productId = productKeyFromBody(req.body);
    if (!productId) return res.status(400).json({ message: 'Invalid product.' });
    const result = await cancelCustomerRestock({
      customer: req.customer,
      productIdOrSlug: productId,
    });
    res.json({ ok: true, cancelled: result.cancelled || 0 });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Sync current wishlist so out-of-stock items stay subscribed
// @route   POST /api/restock/wishlist/sync
export const syncWishlistRestock = async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const result = await syncCustomerWishlistRestock({
      customer: req.customer,
      items,
    });
    res.json({ ok: true, ...result });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Admin list restock subscriptions
// @route   GET /api/restock/subscriptions
export const listRestockSubscriptions = async (req, res) => {
  try {
    const { productId, status } = req.query;
    const query = {};
    if (productId) query.productId = productId;
    if (status && status !== 'All') {
      query.status = status === 'waiting' ? { $in: ['waiting', 'active'] } : status;
    }
    const rows = await RestockSubscription.find(query).sort({ createdAt: -1 }).limit(500).lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Admin restock event log
// @route   GET /api/restock/events
export const listRestockEvents = async (req, res) => {
  try {
    const { productId } = req.query;
    const query = {};
    if (productId) query.productId = productId;
    const rows = await RestockEvent.find(query).sort({ createdAt: -1 }).limit(200).lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
