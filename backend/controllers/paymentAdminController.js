import Order from '../models/Order.js';
import { finalizePaidOrder } from '../utils/paymentLifecycle.js';
import { getCashfreeClient, isCashfreeConfigured } from '../config/cashfree.js';

const fetchCashfreeOrder = async (cashfreeOrderId) => {
  if (!isCashfreeConfigured() || !cashfreeOrderId) return null;
  try {
    const client = getCashfreeClient();
    const response = await client.PGFetchOrder(cashfreeOrderId);
    // SDK may return { data: { order_status } } or nested { data: { order: {...} } }
    const data = response?.data || response || null;
    if (!data) return null;
    if (data.order_status || data.orderStatus) return data;
    if (data.order) return data.order;
    return data;
  } catch (error) {
    console.warn('[payment-admin] CF fetch failed:', error?.message || error);
    return null;
  }
};

// @desc    List payments by status for admin reconciliation
// @route   GET /api/payments/admin
export const listAdminPayments = async (req, res) => {
  try {
    const { status = 'All', startDate, endDate, limit = 100 } = req.query;
    const query = { paymentMethod: { $regex: /cashfree/i } };

    if (status && status !== 'All') {
      query.paymentStatus = status;
    }
    if (startDate && endDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt = { $gte: start, $lte: end };
    }

    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(300, Math.max(1, Number(limit) || 100)))
      .select(
        'orderId customerName customerEmail totalAmount paymentStatus orderStatus paymentMethod cashfreeOrderId paymentSessionId lastPaymentSource createdAt updatedAt stockReserved stockCommitted stockReleased'
      )
      .lean();

    const methods = {};
    orders.forEach((o) => {
      const m = o.paymentMethod || 'Unknown';
      methods[m] = (methods[m] || 0) + 1;
    });

    res.json({
      orders,
      summary: {
        total: orders.length,
        pending: orders.filter((o) => o.paymentStatus === 'Pending').length,
        paid: orders.filter((o) => o.paymentStatus === 'Paid').length,
        failed: orders.filter((o) => o.paymentStatus === 'Failed').length,
        refunded: orders.filter((o) => o.paymentStatus === 'Refunded').length,
      },
      paymentMethodsObserved: Object.entries(methods).map(([method, count]) => ({ method, count })),
      refundPolicy:
        'Store policy is no returns/refunds. Gateway refund APIs are not enabled. Do not mark Paid without Cashfree confirmation.',
      settlementNote:
        'Settlement/payout details are only available in the Cashfree merchant dashboard.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Refresh / reconcile a pending payment against Cashfree (no live charge)
// @route   POST /api/payments/admin/:orderId/reconcile
export const reconcileAdminPayment = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    if (order.paymentStatus === 'Paid') {
      return res.json({
        ok: true,
        alreadyPaid: true,
        order,
        message: 'Order is already Paid.',
      });
    }

    if (!order.cashfreeOrderId) {
      return res.status(400).json({
        message: 'No Cashfree order id on this record — cannot reconcile.',
      });
    }

    const cfOrder = await fetchCashfreeOrder(order.cashfreeOrderId);
    if (!cfOrder) {
      return res.status(503).json({
        message:
          'Cashfree status unavailable (missing credentials or API error). Stock not released.',
        deferred: true,
      });
    }

    const cfStatus = String(cfOrder.order_status || cfOrder.orderStatus || '').toUpperCase();
    const amount = Number(cfOrder.order_amount ?? cfOrder.orderAmount);

    if (cfStatus === 'PAID') {
      const result = await finalizePaidOrder(order, {
        amount: Number.isFinite(amount) ? amount : null,
        source: 'admin_reconcile',
      });
      console.info(
        JSON.stringify({
          type: 'payment_status_audit',
          at: new Date().toISOString(),
          orderId: order.orderId,
          from: 'Pending',
          to: 'Paid',
          actor: req.admin?.email || 'admin',
          reason: 'cashfree_reconcile_confirmed',
          alreadyPaid: Boolean(result.alreadyPaid),
        })
      );
      return res.json({
        ok: true,
        reconciled: true,
        paymentStatus: 'Paid',
        alreadyPaid: Boolean(result.alreadyPaid),
        order: result.order,
      });
    }

    return res.json({
      ok: true,
      reconciled: false,
      cashfreeStatus: cfStatus || 'UNKNOWN',
      message:
        'Cashfree has not confirmed payment. Order left unchanged; stock reservation policy unchanged.',
      order,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};
