import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { maybeHandleStockChange } from './restockNotify.js';

/**
 * Atomic stock reserve / release for checkout.
 *
 * Transactions: not required. Standalone Mongo often lacks replica-set transactions;
 * Atlas would support them, but this module uses single-document atomic claims so it
 * works in both environments without multi-doc transactions.
 *
 * Reserve: findOneAndUpdate({ stock: { $gte: qty } }, { $inc: { stock: -qty } })
 * Release: claim order flags atomically, then $inc stock back; revert claim on failure.
 */

const stockError = (message, status = 409) => {
  const error = new Error(message);
  error.status = status;
  error.code = 'STOCK_ERROR';
  return error;
};

/** Positive integers only — rejects 0, negative, decimals, NaN, missing. */
export const validateStockQuantity = (value, label = 'Quantity') => {
  if (value === undefined || value === null || value === '') {
    throw stockError(`${label} is required.`, 400);
  }
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) {
    throw stockError(`${label} must be a positive whole number.`, 400);
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
    throw stockError(`${label} must be a positive whole number.`, 400);
  }
  return n;
};

export const validateOrderItemQuantities = (items = []) => {
  if (!Array.isArray(items) || !items.length) {
    throw stockError('Order items are required.', 400);
  }
  return items.map((item, index) => ({
    ...item,
    quantity: validateStockQuantity(item.quantity ?? item.qty, `Item ${index + 1} quantity`),
  }));
};

export const findProductForStock = async (productIdOrSlug) => {
  const key = String(productIdOrSlug || '').trim();
  if (!key) return null;

  if (mongoose.isValidObjectId(key)) {
    const byId = await Product.findById(key);
    if (byId) return byId;
  }
  return Product.findOne({
    $or: [{ slug: key }, { sku: key }],
  });
};

/** Merge duplicate product lines so one atomic update covers total qty. */
export const aggregateStockLines = (items = []) => {
  const map = new Map();
  for (const item of items) {
    const productId = String(item.productId || '').trim();
    if (!productId) continue;
    const quantity = validateStockQuantity(item.quantity, 'Quantity');
    const prev = map.get(productId);
    if (prev) prev.quantity += quantity;
    else map.set(productId, { productId, quantity, productName: item.productName || '' });
  }
  return Array.from(map.values());
};

/**
 * Stable cart fingerprint for duplicate Cashfree session detection.
 * Uses canonical productId + qty + payable total.
 */
export const buildCartSignature = (items = [], totalAmount = 0) => {
  const lines = [...items]
    .map((item) => ({
      productId: String(item.productId || '').trim(),
      quantity: Number(item.quantity),
    }))
    .filter((item) => item.productId && Number.isInteger(item.quantity) && item.quantity >= 1)
    .sort((a, b) => a.productId.localeCompare(b.productId) || a.quantity - b.quantity)
    .map((item) => `${item.productId}:${item.quantity}`);
  const total = Number(totalAmount);
  return `${lines.join('|')}::${Number.isFinite(total) ? total.toFixed(2) : '0.00'}`;
};

export const itemsMatchSignature = (orderItems = [], signature = '') => {
  // Recompute from order items alone is insufficient without total — callers pass full signature.
  return Boolean(signature) && buildCartSignature(orderItems, 0).split('::')[0] === String(signature).split('::')[0];
};

/**
 * Explicit release policy.
 * @param {'cancel'|'fail'|'refund'|'expire'|'delete'} action
 * @returns {{ allow: boolean, reason: string }}
 */
export const getStockReleaseDecision = (order, action) => {
  const isPaid = String(order?.paymentStatus) === 'Paid';
  const isCommitted = Boolean(order?.stockCommitted);
  const paidCommitted = isPaid && isCommitted;

  if (action === 'delete') {
    if (paidCommitted) {
      return {
        allow: false,
        reason: 'Paid + committed orders must not restore stock on delete.',
      };
    }
    if (order?.stockReserved && !order?.stockReleased) {
      return { allow: true, reason: 'Eligible unpaid/failed reservation may be released on delete.' };
    }
    return { allow: false, reason: 'Nothing reserved to release on delete.' };
  }

  // expire / fail: never restore shelf stock for Paid or already-committed payments.
  if (action === 'expire' || action === 'fail') {
    if (isPaid || isCommitted) {
      return {
        allow: false,
        reason: `Refuse ${action} release when paymentStatus is Paid or stockCommitted is true.`,
      };
    }
    if (order?.stockReleased) {
      return { allow: false, reason: 'Stock already released once.' };
    }
    if (order?.stockReserved && !order?.stockReleased) {
      return { allow: true, reason: `Release once for ${action}.` };
    }
    return { allow: false, reason: 'No active reservation to release.' };
  }

  if (action === 'cancel' || action === 'refund') {
    if (order?.stockReleased) {
      return { allow: false, reason: 'Stock already released once.' };
    }
    // Paid + committed + cancel/refund → return-to-shelf once (admin/customer return path).
    if (order?.stockReserved && !order?.stockReleased) {
      return {
        allow: true,
        reason: paidCommitted
          ? `Paid + committed ${action}: return stock to shelf once.`
          : `Release once for ${action}.`,
      };
    }
    return { allow: false, reason: 'No active reservation to release.' };
  }

  return { allow: false, reason: `Unknown action: ${action}` };
};

const syncStatusAfterStockChange = async (product) => {
  if (!product) return;
  if (product.stock <= 0 && product.status !== 'Draft') {
    if (product.status !== 'Out of Stock' || product.stock < 0) {
      product.status = 'Out of Stock';
      product.stock = Math.max(0, product.stock);
      await product.save();
    }
  } else if (product.stock > 0 && product.status === 'Out of Stock') {
    product.status = 'Active';
    await product.save();
  }
};

const tryReserveOne = async (mongoId, quantity) => {
  const qty = validateStockQuantity(quantity);
  const updated = await Product.findOneAndUpdate(
    { _id: mongoId, stock: { $gte: qty } },
    { $inc: { stock: -qty } },
    { new: true }
  );
  if (updated) {
    await syncStatusAfterStockChange(updated);
    const after = Number(updated.stock) || 0;
    if (after <= 0) {
      maybeHandleStockChange(updated, after + qty, after, 'stock_reserve');
    }
  }
  return updated;
};

const tryReleaseOne = async (mongoId, quantity) => {
  const qty = validateStockQuantity(quantity);
  const beforeDoc = await Product.findById(mongoId).select('stock');
  const stockBefore = Number(beforeDoc?.stock) || 0;
  const updated = await Product.findOneAndUpdate(
    { _id: mongoId },
    { $inc: { stock: qty } },
    { new: true }
  );
  if (updated) await syncStatusAfterStockChange(updated);
  if (updated) {
    maybeHandleStockChange(updated, stockBefore, Number(updated.stock) || 0, 'stock_release');
  }
  return updated;
};

export const resolveStockLines = async (items = []) => {
  const aggregated = aggregateStockLines(items);
  const lines = [];
  const errors = [];

  for (const line of aggregated) {
    const product = await findProductForStock(line.productId);
    if (!product) {
      errors.push(`Product not found: ${line.productName || line.productId}`);
      continue;
    }
    if (product.status === 'Draft') {
      errors.push(`"${product.name}" is not available for purchase.`);
      continue;
    }
    const available = Number(product.stock) || 0;
    if (available < line.quantity) {
      errors.push(
        available <= 0
          ? `"${product.name}" is out of stock.`
          : `"${product.name}" has only ${available} in stock (requested ${line.quantity}).`
      );
    }
    lines.push({
      productId: String(product._id),
      mongoId: product._id,
      quantity: line.quantity,
      name: product.name,
      available,
      slug: product.slug,
    });
  }

  return { lines, errors };
};

export const reserveStock = async (items = []) => {
  validateOrderItemQuantities(items);
  const { lines, errors } = await resolveStockLines(items);
  if (errors.length) {
    throw stockError(errors[0]);
  }
  if (!lines.length) {
    throw stockError('No valid products to reserve stock for.', 400);
  }

  const reserved = [];
  try {
    for (const line of lines) {
      const updated = await tryReserveOne(line.mongoId, line.quantity);
      if (!updated) {
        throw stockError(
          `"${line.name}" is no longer available in the requested quantity. Please refresh and try again.`
        );
      }
      reserved.push({
        productId: String(line.mongoId),
        quantity: line.quantity,
        name: line.name,
      });
    }
    return reserved;
  } catch (error) {
    for (const done of reserved.reverse()) {
      try {
        await tryReleaseOne(done.productId, done.quantity);
      } catch {
        /* best-effort rollback */
      }
    }
    throw error;
  }
};

export const releaseStock = async (items = []) => {
  const aggregated = aggregateStockLines(items);
  for (const line of aggregated) {
    const product = await findProductForStock(line.productId);
    if (!product) continue;
    await tryReleaseOne(product._id, line.quantity);
  }
};

/**
 * Concurrency-safe release for one order.
 * 1) Policy gate
 * 2) Atomic claim on Order (only one winner)
 * 3) Restore product stock
 * 4) Finalize flags — if step 3 fails, revert claim so a retry can succeed
 */
export const releaseOrderStock = async (order, action = 'cancel') => {
  if (!order?._id) {
    throw stockError('Order is required for stock release.', 400);
  }

  const decision = getStockReleaseDecision(order, action);
  if (!decision.allow) {
    return { already: true, order, skipped: true, reason: decision.reason };
  }

  // Atomic claim — parallel releases: only one update matches.
  const claimed = await Order.findOneAndUpdate(
    {
      _id: order._id,
      stockReserved: true,
      stockReleased: false,
      stockReleaseInProgress: { $ne: true },
    },
    {
      $set: {
        stockReleaseInProgress: true,
      },
    },
    { new: false }
  );

  if (!claimed) {
    const fresh = await Order.findById(order._id);
    return {
      already: true,
      order: fresh || order,
      skipped: true,
      reason: 'Release already claimed or nothing to release.',
    };
  }

  try {
    await releaseStock(claimed.items || order.items);
    const updated = await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          stockReleased: true,
          stockReserved: false,
          stockCommitted: false,
          stockReleaseInProgress: false,
          stockIssue: '',
        },
      },
      { new: true }
    );
    return { already: false, order: updated };
  } catch (error) {
    // Revert claim so a later retry can restore stock; avoid "released" with stock not restored.
    await Order.findByIdAndUpdate(order._id, {
      $set: {
        stockReleaseInProgress: false,
        stockReleased: false,
        stockReserved: true,
        stockCommitted: Boolean(claimed.stockCommitted),
      },
    });
    throw error;
  }
};

export const commitStockReservation = async (order) => {
  if (order.stockCommitted) return { already: true, order };

  if (!order.stockReserved || order.stockReleased) {
    try {
      await reserveStock(order.items);
      order.stockReserved = true;
      order.stockReleased = false;
      order.stockCommitted = true;
      order.stockIssue = '';
      order.stockReleaseInProgress = false;
      await order.save();
      return { already: false, order, lateReserve: true };
    } catch (error) {
      order.stockIssue =
        error.message ||
        'Payment succeeded but stock could not be allocated. Needs manual reconciliation.';
      order.orderStatus = 'On Hold';
      await order.save();
      const err = stockError(order.stockIssue, 409);
      err.order = order;
      err.reconciliation = true;
      throw err;
    }
  }

  order.stockCommitted = true;
  order.stockIssue = '';
  await order.save();
  return { already: false, order };
};

/** Re-reserve when reopening a cancelled order that previously released stock. */
export const rereserveForReopenedOrder = async (order) => {
  if (order.stockReserved && !order.stockReleased && !order.stockReleaseInProgress) {
    return { already: true, order };
  }
  await reserveStock(order.items);
  order.stockReserved = true;
  order.stockReleased = false;
  order.stockReleaseInProgress = false;
  order.stockCommitted = order.paymentStatus === 'Paid';
  order.stockIssue = '';
  await order.save();
  return { already: false, order };
};

export const canonicalizeItemProductIds = async (items = []) => {
  const validated = validateOrderItemQuantities(items);
  const next = [];
  for (const item of validated) {
    const product = await findProductForStock(item.productId);
    next.push({
      ...item,
      productId: product ? String(product._id) : String(item.productId || ''),
      productName: item.productName || product?.name || '',
      quantity: item.quantity,
    });
  }
  return next;
};

/** Find a recent pending Cashfree session for the same cart (dedupe). */
export const findReusableCashfreeSession = async ({
  customerEmail,
  items,
  totalAmount,
  windowMs = 15 * 60 * 1000,
}) => {
  const email = String(customerEmail || '').trim().toLowerCase();
  if (!email) return null;
  const signature = buildCartSignature(items, totalAmount);
  const since = new Date(Date.now() - windowMs);

  const candidates = await Order.find({
    customerEmail: email,
    paymentStatus: 'Pending',
    paymentMethod: 'Cashfree',
    stockReserved: true,
    stockReleased: false,
    stockReleaseInProgress: { $ne: true },
    paymentSessionId: { $nin: ['', null] },
    createdAt: { $gte: since },
  })
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  return (
    candidates.find((order) => buildCartSignature(order.items, order.totalAmount) === signature) ||
    null
  );
};
