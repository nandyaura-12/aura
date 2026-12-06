import Review from '../models/Review.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import mongoose from 'mongoose';

const normalizeEmail = (email = '') => String(email).trim().toLowerCase();

const resolveProduct = async (idOrSlug) => {
  const key = String(idOrSlug || '').trim();
  if (!key) return null;
  let product = null;
  if (mongoose.isValidObjectId(key)) {
    product = await Product.findById(key);
  }
  if (!product) {
    product = await Product.findOne({ slug: key });
  }
  return product;
};

const productKeys = (product) => {
  if (!product) return [];
  return [String(product.slug || ''), String(product._id || '')].filter(Boolean);
};

const findDeliveredPurchase = async (email, product) => {
  const keys = productKeys(product);
  if (!keys.length) return null;

  const orders = await Order.find({
    customerEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    orderStatus: 'Delivered',
  })
    .sort({ createdAt: -1 })
    .lean();

  for (const order of orders) {
    const match = (order.items || []).find((item) => {
      const pid = String(item.productId || '');
      if (keys.includes(pid)) return true;
      // Match by product name when productId missing/legacy
      return (
        String(item.productName || '').trim().toLowerCase() ===
        String(product.name || '').trim().toLowerCase()
      );
    });
    if (match) return { order, item: match };
  }
  return null;
};

const aggregateForKeys = async (keys) => {
  const reviews = await Review.find({
    status: 'Published',
    $or: [{ productId: { $in: keys } }, { productSlug: { $in: keys } }],
  })
    .sort({ createdAt: -1 })
    .lean();

  const count = reviews.length;
  const average =
    count === 0
      ? 0
      : Math.round((reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count) * 10) / 10;

  return { reviews, count, average };
};

// @desc    Public reviews for a product (by slug or id)
// @route   GET /api/reviews/product/:idOrSlug
export const getProductReviews = async (req, res) => {
  try {
    const product = await resolveProduct(req.params.idOrSlug);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    const keys = productKeys(product);
    const { reviews, count, average } = await aggregateForKeys(keys);
    res.json({
      productId: product._id,
      productSlug: product.slug,
      count,
      average,
      reviews: reviews.map((r) => ({
        id: r._id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        customerName: r.customerName,
        createdAt: r.createdAt,
        verifiedPurchase: true,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Can this signed-in customer review this product?
// @route   GET /api/reviews/eligibility
export const getReviewEligibility = async (req, res) => {
  try {
    const email = normalizeEmail(req.query.email);
    const productKey = String(req.query.productId || req.query.slug || '').trim();

    if (!email || !productKey) {
      return res.status(400).json({
        eligible: false,
        reason: 'Sign in and open a product to check review eligibility.',
      });
    }

    const product = await resolveProduct(productKey);
    if (!product) {
      return res.json({ eligible: false, reason: 'Product not found.' });
    }

    const keys = productKeys(product);
    const existing = await Review.findOne({
      customerEmail: email,
      $or: [{ productId: { $in: keys } }, { productSlug: { $in: keys } }],
    }).lean();

    if (existing) {
      return res.json({
        eligible: false,
        reason: 'You already reviewed this piece.',
        alreadyReviewed: true,
        reviewId: existing._id,
      });
    }

    const purchase = await findDeliveredPurchase(email, product);
    if (!purchase) {
      return res.json({
        eligible: false,
        reason: 'Reviews are available after your order is marked Delivered.',
      });
    }

    res.json({
      eligible: true,
      orderId: purchase.order.orderId,
      productId: product.slug || String(product._id),
      productSlug: product.slug,
      productName: product.name,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create a review (signed-in + delivered order required)
// @route   POST /api/reviews
export const createReview = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const customerName = String(req.body.customerName || '').trim();
    const productKey = String(req.body.productId || req.body.slug || '').trim();
    const rating = Number(req.body.rating);
    const title = String(req.body.title || '').trim().slice(0, 120);
    const comment = String(req.body.comment || '').trim().slice(0, 2000);

    if (!email || !customerName) {
      return res.status(401).json({ message: 'Sign in to write a review.' });
    }
    if (!productKey) {
      return res.status(400).json({ message: 'Missing product.' });
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Choose a rating from 1 to 5 stars.' });
    }
    if (comment.length < 10) {
      return res.status(400).json({ message: 'Please write at least 10 characters.' });
    }

    const product = await resolveProduct(productKey);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const keys = productKeys(product);
    const existing = await Review.findOne({
      customerEmail: email,
      $or: [{ productId: { $in: keys } }, { productSlug: { $in: keys } }],
    });
    if (existing) {
      return res.status(409).json({ message: 'You already reviewed this piece.' });
    }

    const purchase = await findDeliveredPurchase(email, product);
    if (!purchase) {
      return res.status(403).json({
        message: 'You can review only after this product’s order is Delivered.',
      });
    }

    const review = await Review.create({
      productId: product.slug || String(product._id),
      productSlug: product.slug || '',
      productName: product.name,
      orderId: purchase.order.orderId,
      customerEmail: email,
      customerName,
      rating: Math.round(rating),
      title,
      comment,
      status: 'Published',
    });

    res.status(201).json({
      id: review._id,
      rating: review.rating,
      title: review.title,
      comment: review.comment,
      customerName: review.customerName,
      createdAt: review.createdAt,
      verifiedPurchase: true,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'You already reviewed this piece.' });
    }
    res.status(400).json({ message: error.message });
  }
};

// @desc    Admin — list all reviews (Published + Hidden)
// @route   GET /api/reviews
export const getAllReviews = async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const query = {};

    if (status === 'Published' || status === 'Hidden') {
      query.status = status;
    }

    if (search) {
      const term = String(search).trim();
      query.$or = [
        { customerName: { $regex: term, $options: 'i' } },
        { customerEmail: { $regex: term, $options: 'i' } },
        { productName: { $regex: term, $options: 'i' } },
        { productSlug: { $regex: term, $options: 'i' } },
        { orderId: { $regex: term, $options: 'i' } },
        { comment: { $regex: term, $options: 'i' } },
        { title: { $regex: term, $options: 'i' } },
      ];
    }

    const reviews = await Review.find(query).sort({ createdAt: -1 }).lean();
    res.json(
      reviews.map((r) => ({
        _id: r._id,
        productId: r.productId,
        productSlug: r.productSlug,
        productName: r.productName,
        orderId: r.orderId,
        customerEmail: r.customerEmail,
        customerName: r.customerName,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Admin — publish / hide a review
// @route   PUT /api/reviews/:id/status
export const updateReviewStatus = async (req, res) => {
  try {
    const status = String(req.body.status || '').trim();
    if (!['Published', 'Hidden'].includes(status)) {
      return res.status(400).json({ message: 'Status must be Published or Hidden.' });
    }

    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found.' });

    review.status = status;
    await review.save();
    res.json({
      _id: review._id,
      status: review.status,
      message: status === 'Hidden' ? 'Review hidden from storefront.' : 'Review published on storefront.',
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Admin — delete a review
// @route   DELETE /api/reviews/:id
export const deleteReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found.' });
    await review.deleteOne();
    res.json({ message: 'Review deleted.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
