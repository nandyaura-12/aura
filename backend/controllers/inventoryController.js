import Product from '../models/Product.js';
import Order from '../models/Order.js';
import StockMovement from '../models/StockMovement.js';
import InventorySettings from '../models/InventorySettings.js';
import { validateStockQuantity } from '../utils/stockInventory.js';
import { processRestockNotifications } from '../utils/restockNotify.js';

const getSettings = async () => {
  let settings = await InventorySettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await InventorySettings.create({ key: 'default', lowStockThreshold: 5 });
  }
  return settings;
};

const recordMovement = async ({
  product,
  type,
  quantity,
  stockBefore,
  stockAfter,
  reason,
  reference,
  createdBy,
}) => {
  await StockMovement.create({
    productId: product._id,
    productName: product.name,
    sku: product.sku || '',
    type,
    quantity,
    stockBefore,
    stockAfter,
    reason: reason || '',
    reference: reference || '',
    createdBy: createdBy || 'admin',
  });
};

// @desc    Inventory overview + low stock
// @route   GET /api/inventory
export const getInventoryOverview = async (req, res) => {
  try {
    const settings = await getSettings();
    const threshold = Number(settings.lowStockThreshold) || 5;
    const products = await Product.find({}).sort({ name: 1 }).lean();

    const active = products.filter((p) => p.status !== 'Draft');
    const outOfStock = active.filter((p) => Number(p.stock) <= 0);
    const lowStock = active.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= threshold);

    res.json({
      settings: { lowStockThreshold: threshold },
      summary: {
        totalProducts: products.length,
        activeProducts: active.length,
        outOfStockCount: outOfStock.length,
        lowStockCount: lowStock.length,
        totalUnits: active.reduce((sum, p) => sum + (Number(p.stock) || 0), 0),
      },
      lowStock,
      outOfStock,
      products: active.map((p) => ({
        _id: p._id,
        name: p.name,
        sku: p.sku,
        stock: p.stock,
        status: p.status,
        category: p.category,
        price: p.price,
        low: Number(p.stock) > 0 && Number(p.stock) <= threshold,
        out: Number(p.stock) <= 0,
      })),
      valuation: {
        available: false,
        reason: 'Product cost/purchase price is not stored. Selling price must not be used as cost.',
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update low-stock threshold
// @route   PUT /api/inventory/settings
export const updateInventorySettings = async (req, res) => {
  try {
    const threshold = Number(req.body?.lowStockThreshold);
    if (!Number.isInteger(threshold) || threshold < 0) {
      return res.status(400).json({ message: 'lowStockThreshold must be a whole number ≥ 0.' });
    }
    const settings = await getSettings();
    settings.lowStockThreshold = threshold;
    await settings.save();
    res.json({ lowStockThreshold: settings.lowStockThreshold });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Stock in / out / adjustment
// @route   POST /api/inventory/adjust
export const adjustInventory = async (req, res) => {
  try {
    const { productId, action, quantity, reason = '' } = req.body || {};
    if (!productId) return res.status(400).json({ message: 'productId is required.' });
    if (!['stock_in', 'stock_out', 'adjustment'].includes(action)) {
      return res.status(400).json({ message: 'action must be stock_in, stock_out, or adjustment.' });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const qty = validateStockQuantity(quantity, 'Quantity');
    const before = Number(product.stock) || 0;
    let after = before;

    if (action === 'stock_in') {
      after = before + qty;
    } else if (action === 'stock_out') {
      if (before < qty) {
        return res.status(409).json({
          message: `Cannot stock out ${qty}: only ${before} available.`,
        });
      }
      after = before - qty;
    } else {
      // adjustment: set absolute stock to quantity
      after = qty;
    }

    product.stock = after;
    if (after <= 0 && product.status !== 'Draft') product.status = 'Out of Stock';
    else if (after > 0 && product.status === 'Out of Stock') product.status = 'Active';
    await product.save();

    const delta = after - before;
    await recordMovement({
      product,
      type: action,
      quantity: delta,
      stockBefore: before,
      stockAfter: after,
      reason,
      createdBy: req.admin?.email || 'admin',
    });

    if (before <= 0 && after > 0) {
      await processRestockNotifications(product).catch((err) =>
        console.warn('[inventory] restock notify:', err.message)
      );
    }

    res.json({
      product: {
        _id: product._id,
        name: product.name,
        sku: product.sku,
        stock: product.stock,
        status: product.status,
      },
      stockBefore: before,
      stockAfter: after,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

// @desc    Stock movement history
// @route   GET /api/inventory/movements
export const getStockMovements = async (req, res) => {
  try {
    const { productId, limit = 100 } = req.query;
    const query = {};
    if (productId) query.productId = productId;
    const movements = await StockMovement.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(500, Math.max(1, Number(limit) || 100)))
      .lean();
    res.json(movements);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Dead-stock report (no paid sales in period)
// @route   GET /api/inventory/dead-stock
export const getDeadStockReport = async (req, res) => {
  try {
    const days = Math.min(365, Math.max(30, Number(req.query.days) || 90));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const paidOrders = await Order.find({
      paymentStatus: 'Paid',
      createdAt: { $gte: since },
    })
      .select('items')
      .lean();

    const soldIds = new Set();
    paidOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        if (item.productId) soldIds.add(String(item.productId));
      });
    });

    const products = await Product.find({ status: { $ne: 'Draft' } })
      .select('name sku stock status category price updatedAt createdAt')
      .lean();

    const deadStock = products.filter((p) => !soldIds.has(String(p._id)) && Number(p.stock) > 0);

    res.json({
      periodDays: days,
      since: since.toISOString(),
      basis: 'Products with stock > 0 and zero Paid-order sales in the period',
      count: deadStock.length,
      products: deadStock,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
