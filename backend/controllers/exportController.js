import Order from '../models/Order.js';
import Product from '../models/Product.js';
import StockMovement from '../models/StockMovement.js';
import InventorySettings from '../models/InventorySettings.js';

const csvEscape = (value) => {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
};

const toCsv = (headers, rows) => {
  const lines = [headers.join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  });
  return `${lines.join('\n')}\n`;
};

const parseRange = (query) => {
  const { startDate, endDate } = query;
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

// @desc    Admin CSV exports (orders / inventory / movements / low-stock)
// @route   GET /api/exports/:type
export const exportCsv = async (req, res) => {
  try {
    const type = String(req.params.type || '').toLowerCase();
    const range = parseRange(req.query);
    const format = String(req.query.format || 'csv').toLowerCase();

    if (format !== 'csv') {
      return res.status(400).json({
        message:
          'Server export currently supports CSV. Use the admin Reports page for PDF; XLSX is generated client-side from the same data.',
      });
    }

    if (type === 'orders') {
      const query = {};
      if (range) query.createdAt = { $gte: range.start, $lte: range.end };
      if (req.query.paymentStatus) query.paymentStatus = req.query.paymentStatus;
      const orders = await Order.find(query).sort({ createdAt: -1 }).limit(5000).lean();
      const headers = [
        'orderId',
        'customerName',
        'customerEmail',
        'totalAmount',
        'paymentStatus',
        'orderStatus',
        'paymentMethod',
        'createdAt',
      ];
      const rows = orders.map((o) => ({
        orderId: o.orderId,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        totalAmount: o.totalAmount,
        paymentStatus: o.paymentStatus,
        orderStatus: o.orderStatus,
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt?.toISOString?.() || o.createdAt,
      }));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="aura-orders.csv"');
      return res.send(toCsv(headers, rows));
    }

    if (type === 'inventory' || type === 'low-stock' || type === 'out-of-stock') {
      const settings = await InventorySettings.findOne({ key: 'default' });
      const threshold = Number(settings?.lowStockThreshold) || 5;
      let products = await Product.find({ status: { $ne: 'Draft' } })
        .sort({ name: 1 })
        .lean();
      if (type === 'low-stock') {
        products = products.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= threshold);
      } else if (type === 'out-of-stock') {
        products = products.filter((p) => Number(p.stock) <= 0);
      }
      const headers = ['_id', 'name', 'sku', 'category', 'stock', 'status', 'price'];
      const rows = products.map((p) => ({
        _id: p._id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        stock: p.stock,
        status: p.status,
        price: p.price,
      }));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="aura-${type}.csv"`);
      return res.send(toCsv(headers, rows));
    }

    if (type === 'movements' || type === 'stock-movements') {
      const query = {};
      if (range) query.createdAt = { $gte: range.start, $lte: range.end };
      const movements = await StockMovement.find(query).sort({ createdAt: -1 }).limit(5000).lean();
      const headers = [
        'createdAt',
        'sku',
        'productName',
        'type',
        'quantity',
        'stockBefore',
        'stockAfter',
        'reason',
        'createdBy',
      ];
      const rows = movements.map((m) => ({
        createdAt: m.createdAt?.toISOString?.() || m.createdAt,
        sku: m.sku,
        productName: m.productName,
        type: m.type,
        quantity: m.quantity,
        stockBefore: m.stockBefore,
        stockAfter: m.stockAfter,
        reason: m.reason,
        createdBy: m.createdBy,
      }));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="aura-stock-movements.csv"');
      return res.send(toCsv(headers, rows));
    }

    if (type === 'payments') {
      const query = {};
      if (range) query.createdAt = { $gte: range.start, $lte: range.end };
      if (req.query.paymentStatus) query.paymentStatus = req.query.paymentStatus;
      const orders = await Order.find(query).sort({ createdAt: -1 }).limit(5000).lean();
      const headers = [
        'orderId',
        'paymentStatus',
        'paymentMethod',
        'totalAmount',
        'cashfreeOrderId',
        'lastPaymentSource',
        'createdAt',
      ];
      const rows = orders.map((o) => ({
        orderId: o.orderId,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        totalAmount: o.totalAmount,
        cashfreeOrderId: o.cashfreeOrderId || '',
        lastPaymentSource: o.lastPaymentSource || '',
        createdAt: o.createdAt?.toISOString?.() || o.createdAt,
      }));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="aura-payments.csv"');
      return res.send(toCsv(headers, rows));
    }

    return res.status(400).json({
      message: 'Unknown export type. Use orders, payments, inventory, low-stock, out-of-stock, or movements.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
