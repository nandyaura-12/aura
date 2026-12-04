import Order from '../models/Order.js';
import Customer from '../models/Customer.js';
import {
  getCashfreeClient,
  getCashfreeFrontendMode,
  isCashfreeConfigured,
} from '../config/cashfree.js';
import { resolveOrderShipping } from '../utils/resolveOrderShipping.js';

const makeOrderId = () => `NA-${Math.floor(10000 + Math.random() * 90000)}`;

const normalizePhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '';
};

const normalizeItems = (items = []) =>
  items.map((item) => ({
    productId: String(item.productId || item.id || ''),
    productName: String(item.productName || item.title || '').trim(),
    quantity: Number(item.quantity ?? item.qty),
    price: Number(item.price ?? item.unitPrice),
    image: item.image || '',
  }));

// @desc    Create local pending order + Cashfree payment session
// @route   POST /api/payments/cashfree/session
export const createCashfreeSession = async (req, res) => {
  try {
    if (!isCashfreeConfigured()) {
      return res.status(503).json({
        message:
          'Cashfree is not configured. Add CASHFREE_APP_ID and CASHFREE_SECRET_KEY to backend/.env',
      });
    }

    const {
      customerName,
      customerEmail,
      customerPhone = '',
      items,
      totalAmount,
      shippingAddress,
      shippingAmount: clientShippingAmount = 0,
      destinationPincode = '',
    } = req.body;

    const email = String(customerEmail || '').trim().toLowerCase();
    const name = String(customerName || '').trim();
    const address = String(shippingAddress || '').trim();
    const amount = Number(totalAmount);
    const phone = normalizePhone(customerPhone);

    if (!name || !email || !address || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order is missing a customer, address, or items.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Enter a valid email for this order.' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Order total is invalid.' });
    }
    if (!phone) {
      return res.status(400).json({
        message: 'Cashfree needs a 10-digit mobile number. Add it in shipping contact.',
      });
    }

    const normalizedItems = normalizeItems(items);
    if (
      normalizedItems.some(
        (item) => !item.productName || !(item.quantity >= 1) || !Number.isFinite(item.price)
      )
    ) {
      return res.status(400).json({ message: 'Each item needs a name, quantity, and price.' });
    }

    const itemsSubtotal = normalizedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    const shipping = await resolveOrderShipping({
      destinationPincode,
      shippingAddress: address,
      totalAmount: amount,
      clientShippingAmount,
      orderSubtotal: itemsSubtotal,
    });

    if (!(shipping.totalAmount > 0)) {
      return res.status(400).json({ message: 'Order total is invalid.' });
    }

    // CLIENT_URL may be comma-separated for CORS — Cashfree return_url needs one https origin.
    const rawClient =
      process.env.STOREFRONT_URL || process.env.CLIENT_URL || 'https://nandysaura.com';
    const clientUrl = String(rawClient)
      .split(/[\s,]+/)
      .map((part) => part.trim().replace(/^["']|["']$/g, ''))
      .find((part) => /^https?:\/\//i.test(part))
      ?.replace(/\/$/, '');
    if (!clientUrl) {
      return res.status(500).json({
        message:
          'STOREFRONT_URL / CLIENT_URL is invalid. Set STOREFRONT_URL=https://nandysaura.com in backend/.env',
      });
    }
    let order;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        order = await Order.create({
          orderId: makeOrderId(),
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          items: normalizedItems,
          totalAmount: shipping.totalAmount,
          shippingAmount: shipping.shippingAmount,
          destinationPincode: shipping.destinationPincode,
          shippingDistanceKm: shipping.shippingDistanceKm,
          paymentStatus: 'Pending',
          orderStatus: 'Pending',
          paymentMethod: 'Cashfree',
          shippingAddress: address,
        });
        break;
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error;
      }
    }

    const cashfree = getCashfreeClient();
    const request = {
      order_id: order.orderId,
      order_amount: Number(shipping.totalAmount.toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: email.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || order.orderId,
        customer_name: name,
        customer_email: email,
        customer_phone: phone,
      },
      order_meta: {
        return_url: `${clientUrl}/checkout/payment-return?order_id={order_id}`,
      },
      order_note: `Aura jewellery order ${order.orderId}`,
    };

    let cfResponse;
    try {
      cfResponse = await cashfree.PGCreateOrder(request);
    } catch (error) {
      await order.deleteOne();
      const cfMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Cashfree could not create this payment session.';
      return res.status(502).json({ message: cfMessage });
    }

    const sessionId = cfResponse?.data?.payment_session_id;
    if (!sessionId) {
      await order.deleteOne();
      return res.status(502).json({ message: 'Cashfree did not return a payment session.' });
    }

    order.cashfreeOrderId = cfResponse.data.cf_order_id || '';
    order.paymentSessionId = sessionId;
    await order.save();

    res.status(201).json({
      orderId: order.orderId,
      paymentSessionId: sessionId,
      mode: getCashfreeFrontendMode(),
      amount: order.totalAmount,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const isPaymentSuccess = (orderPayload, paymentsPayload) => {
  const orderStatus = String(orderPayload?.order_status || '').toUpperCase();
  if (orderStatus === 'PAID' || orderStatus === 'SUCCESS') return true;

  const payments = Array.isArray(paymentsPayload)
    ? paymentsPayload
    : Array.isArray(paymentsPayload?.payments)
      ? paymentsPayload.payments
      : [];

  return payments.some((payment) => {
    const status = String(
      payment?.payment_status || payment?.paymentStatus || payment?.status || ''
    ).toUpperCase();
    return status === 'SUCCESS' || status === 'PAID' || status === 'COMPLETED';
  });
};

// @desc    Verify Cashfree payment and mark order paid
// @route   POST /api/payments/cashfree/verify
export const verifyCashfreePayment = async (req, res) => {
  try {
    if (!isCashfreeConfigured()) {
      return res.status(503).json({ message: 'Cashfree is not configured on the server.' });
    }

    const orderId = String(req.body.orderId || req.query.order_id || '').trim();
    if (!orderId) {
      return res.status(400).json({ message: 'Missing order id.' });
    }

    const order = await Order.findOne({ orderId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    if (order.paymentStatus === 'Paid') {
      return res.json({
        status: 'Paid',
        order,
        alreadyPaid: true,
      });
    }

    const cashfree = getCashfreeClient();
    let orderRes;
    let paymentsRes = { data: [] };

    try {
      [orderRes, paymentsRes] = await Promise.all([
        cashfree.PGFetchOrder(orderId),
        cashfree.PGOrderFetchPayments(orderId).catch(() => ({ data: [] })),
      ]);
    } catch (error) {
      const cfMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Cashfree verify request failed.';
      return res.status(502).json({ message: cfMessage, orderId });
    }

    const paid = isPaymentSuccess(orderRes?.data, paymentsRes?.data);
    if (!paid) {
      const status = String(orderRes?.data?.order_status || 'PENDING').toUpperCase();
      if (status === 'EXPIRED' || status === 'TERMINATED' || status === 'CANCELLED') {
        order.paymentStatus = 'Failed';
        await order.save();
      }
      return res.status(402).json({
        message: 'Payment is not completed yet. Waiting for Cashfree confirmation.',
        status: orderRes?.data?.order_status || 'PENDING',
        orderId,
        order,
      });
    }

    order.paymentStatus = 'Paid';
    order.orderStatus = order.orderStatus === 'Pending' ? 'Processing' : order.orderStatus;
    order.paymentMethod = 'Cashfree';
    await order.save();

    await Customer.findOneAndUpdate(
      { email: order.customerEmail },
      {
        $set: {
          name: order.customerName,
          phone: order.customerPhone || '',
          address: order.shippingAddress,
          status: 'Active',
        },
        $inc: { ordersCount: 1, totalSpent: order.totalAmount },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ status: 'Paid', order });
  } catch (error) {
    const cfMessage =
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      'Could not verify Cashfree payment.';
    res.status(502).json({ message: cfMessage });
  }
};
