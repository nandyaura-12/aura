import Order from '../models/Order.js';
import {
  getStockReleaseDecision,
  releaseOrderStock,
  releaseStock,
  rereserveForReopenedOrder,
  reserveStock,
} from '../utils/stockInventory.js';
import { resolveOrderShipping } from '../utils/resolveOrderShipping.js';
import { resolvePricedOrderItems } from '../utils/orderPricing.js';
import { makeSecureOrderId, toCustomerOrder } from '../utils/orderPublic.js';
import { notifyAdminOrderDelivered } from '../utils/adminDeliveryNotify.js';

const auditPaymentTransition = ({ orderId, from, to, actor, reason }) => {
  console.info(
    JSON.stringify({
      type: 'payment_status_audit',
      at: new Date().toISOString(),
      orderId,
      from,
      to,
      actor,
      reason,
    })
  );
};

// @desc    Authenticated customer — own orders only (safe projection)
// @route   GET /api/orders/me
export const getMyOrders = async (req, res) => {
  try {
    const email = String(req.customer?.email || '').toLowerCase();
    const orders = await Order.find({ customerEmail: email }).sort({ createdAt: -1 });
    res.json(orders.map(toCustomerOrder));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Admin list, or customer lookup via ?email= (token must match)
// @route   GET /api/orders
export const getOrders = async (req, res) => {
  try {
    const { status, search, email } = req.query;

    // Customer path (middleware already verified token email === query email)
    if (req.customerOrderLookup || (email && req.customer)) {
      const customerEmail = String(req.customer.email).toLowerCase();
      const orders = await Order.find({ customerEmail }).sort({ createdAt: -1 });
      return res.json(orders.map(toCustomerOrder));
    }

    // Admin path
    let query = {};
    if (status && status !== 'All') {
      query.orderStatus = status;
    }
    if (search) {
      query.$or = [
        { orderId: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerEmail: { $regex: search, $options: 'i' } },
      ];
    }

    const orders = await Order.find(query).sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const paymentLabels = {
  card: 'Credit Card',
  upi: 'UPI',
  paypal: 'PayPal',
  cashfree: 'Cashfree',
};

/**
 * Legacy non-Cashfree create — authenticated customers only.
 * Never marks Paid. Catalogue prices only. Cashfree must use /payments/cashfree/session.
 */
export const createOrder = async (req, res) => {
  let reservedItems = null;

  try {
    const {
      customerName,
      customerEmail,
      customerPhone = '',
      items,
      shippingAddress,
      shippingAmount: clientShippingAmount = 0,
      destinationPincode = '',
      paymentMethod,
      paymentStatus: clientPaymentStatus,
    } = req.body;

    // Never trust client payment status
    if (clientPaymentStatus != null && String(clientPaymentStatus).toLowerCase() === 'paid') {
      return res.status(400).json({
        message: 'Orders cannot be created as Paid. Complete payment through Cashfree checkout.',
      });
    }

    const tokenEmail = String(req.customer?.email || '').toLowerCase();
    const email = String(customerEmail || '').trim().toLowerCase();
    if (!tokenEmail || email !== tokenEmail) {
      return res.status(403).json({
        message: 'Order email must match the signed-in customer.',
      });
    }

    const name = String(customerName || req.customer?.name || '').trim();
    const address = String(shippingAddress || '').trim();

    if (!name || !address || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order is missing a customer, address, or items.' });
    }

    const method = paymentLabels[paymentMethod] || paymentMethod || 'Credit Card';
    if (method === 'Cashfree' || String(paymentMethod || '').toLowerCase() === 'cashfree') {
      return res.status(400).json({
        message:
          'Cashfree orders must be created via /api/payments/cashfree/session so stock is reserved with a payment session.',
      });
    }

    // Server-side catalogue pricing — ignore client unit prices
    const normalizedItems = await resolvePricedOrderItems(items);
    reservedItems = await reserveStock(normalizedItems);

    const itemsSubtotal = normalizedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const shipping = await resolveOrderShipping({
      destinationPincode,
      shippingAddress: address,
      totalAmount: itemsSubtotal + Number(clientShippingAmount || 0),
      clientShippingAmount,
      orderSubtotal: itemsSubtotal,
    });

    let order;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        order = await Order.create({
          orderId: makeSecureOrderId(),
          customerName: name,
          customerEmail: tokenEmail,
          customerPhone: String(customerPhone || '').trim(),
          items: normalizedItems,
          totalAmount: shipping.totalAmount,
          shippingAmount: shipping.shippingAmount,
          destinationPincode: shipping.destinationPincode,
          shippingDistanceKm: shipping.shippingDistanceKm,
          // Pending only — never Paid without gateway confirmation
          paymentStatus: 'Pending',
          orderStatus: 'Pending',
          paymentMethod: method,
          shippingAddress: address,
          stockReserved: true,
          stockCommitted: false,
          stockReleased: false,
          stockReleaseInProgress: false,
          lastPaymentSource: 'customer_create_pending',
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error;
      }
    }

    reservedItems = null;
    // Do not bump customer spend until Paid (Cashfree finalize / reconcile).
    res.status(201).json(toCustomerOrder(order));
  } catch (error) {
    if (reservedItems) {
      try {
        await releaseStock(reservedItems);
      } catch {
        /* best-effort */
      }
    }
    res.status(error.status || 400).json({ message: error.message });
  }
};

// @desc    Update order status (admin)
// @route   PUT /api/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  try {
    const { orderStatus, paymentStatus } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const prevPayment = order.paymentStatus;
    const prevOrderStatus = order.orderStatus;
    const actor = req.admin?.email || 'admin';

    // Block ordinary admin API from marking Paid — use Cashfree reconcile only.
    if (paymentStatus && String(paymentStatus) === 'Paid' && prevPayment !== 'Paid') {
      auditPaymentTransition({
        orderId: order.orderId,
        from: prevPayment,
        to: 'Paid',
        actor,
        reason: 'rejected_manual_mark_paid',
      });
      return res.status(403).json({
        message:
          'Cannot mark an order Paid via order edit. Use Payments → Reconcile (Cashfree confirmation) or wait for webhook/verify.',
      });
    }

    if (orderStatus) order.orderStatus = orderStatus;

    // Allowed payment transitions: Failed / Refunded only (not Paid)
    if (paymentStatus && ['Failed', 'Refunded', 'Pending'].includes(paymentStatus)) {
      if (paymentStatus !== prevPayment) {
        auditPaymentTransition({
          orderId: order.orderId,
          from: prevPayment,
          to: paymentStatus,
          actor,
          reason: 'admin_order_status_update',
        });
        order.paymentStatus = paymentStatus;
        order.lastPaymentSource = `admin_status:${actor}`;
      }
    } else if (paymentStatus && paymentStatus !== prevPayment) {
      return res.status(400).json({
        message: `Unsupported paymentStatus transition to "${paymentStatus}".`,
      });
    }

    const becameCancelled =
      orderStatus === 'Cancelled' && prevOrderStatus !== 'Cancelled';
    const becameFailed = order.paymentStatus === 'Failed' && prevPayment !== 'Failed';
    const becameRefunded = order.paymentStatus === 'Refunded' && prevPayment !== 'Refunded';

    if (becameCancelled || becameFailed || becameRefunded) {
      await order.save();
      const action = becameRefunded ? 'refund' : becameFailed ? 'fail' : 'cancel';
      await releaseOrderStock(order, action);
      const fresh = await Order.findById(order._id);
      return res.json(fresh);
    }

    const reopeningCancelled =
      prevOrderStatus === 'Cancelled' &&
      orderStatus &&
      orderStatus !== 'Cancelled' &&
      orderStatus !== 'On Hold';

    if (reopeningCancelled) {
      try {
        await rereserveForReopenedOrder(order);
      } catch (error) {
        order.orderStatus = 'Cancelled';
        order.stockIssue = error.message;
        await order.save();
        return res.status(409).json({
          message:
            error.message ||
            'Cannot reopen this order without available stock. Reserve inventory first.',
          order,
        });
      }
    }

    const updatedOrder = await order.save();

    if (prevOrderStatus !== 'Delivered' && updatedOrder.orderStatus === 'Delivered') {
      await notifyAdminOrderDelivered(updatedOrder, actor, { backgroundEmail: true });
    }

    res.json(updatedOrder);
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
};

// @desc    Delete order
// @route   DELETE /api/orders/:id
export const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const decision = getStockReleaseDecision(order, 'delete');
    if (decision.allow) {
      await releaseOrderStock(order, 'delete');
    }

    await Order.findByIdAndDelete(order._id);
    res.json({
      message: 'Order deleted',
      stockReleased: Boolean(decision.allow),
      stockPolicy: decision.reason,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};
