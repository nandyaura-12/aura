import mongoose from 'mongoose';
import Product from '../models/Product.js';
import RestockSubscription from '../models/RestockSubscription.js';

// @desc    Subscribe for restock email (public)
// @route   POST /api/restock/subscribe
export const subscribeRestock = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const productId = String(req.body?.productId || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid product.' });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    if (Number(product.stock) > 0 && product.status !== 'Out of Stock') {
      return res.status(400).json({ message: 'This product is already in stock.' });
    }

    const existing = await RestockSubscription.findOne({ productId: product._id, email });
    if (existing) {
      if (existing.status === 'active') {
        return res.json({ ok: true, already: true, message: 'You are already subscribed.' });
      }
      existing.status = 'active';
      existing.notifiedAt = null;
      existing.lastNotifiedStock = null;
      await existing.save();
      return res.json({ ok: true, reactivated: true, message: 'Subscription reactivated.' });
    }

    await RestockSubscription.create({
      productId: product._id,
      email,
      status: 'active',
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
    res.status(500).json({ message: error.message });
  }
};

// @desc    Admin list restock subscriptions
// @route   GET /api/restock/subscriptions
export const listRestockSubscriptions = async (req, res) => {
  try {
    const { productId, status } = req.query;
    const query = {};
    if (productId) query.productId = productId;
    if (status && status !== 'All') query.status = status;
    const rows = await RestockSubscription.find(query).sort({ createdAt: -1 }).limit(500).lean();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
