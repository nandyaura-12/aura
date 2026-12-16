import Order from '../models/Order.js';
import {
  getCashfreeClient,
  getCashfreeFrontendMode,
  isCashfreeConfigured,
} from '../config/cashfree.js';
import { resolveOrderShipping } from '../utils/resolveOrderShipping.js';
import {
  buildCartSignature,
  findReusableCashfreeSession,
  releaseOrderStock,
  releaseStock,
  reserveStock,
} from '../utils/stockInventory.js';
import { finalizeFailedOrder, finalizePaidOrder } from '../utils/paymentLifecycle.js';
import { resolvePricedOrderItems } from '../utils/orderPricing.js';
import { makeSecureOrderId, toPaymentVerifyResult } from '../utils/orderPublic.js';

const normalizePhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '';
};

// @desc    Create local pending order + Cashfree payment session
// @route   POST /api/payments/cashfree/session
export const createCashfreeSession = async (req, res) => {
  let reservedItems = null;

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
      shippingAddress,
      shippingAmount: clientShippingAmount = 0,
      destinationPincode = '',
    } = req.body;

    const tokenEmail = String(req.customer?.email || '').toLowerCase();
    const email = String(customerEmail || '').trim().toLowerCase();
    const name = String(customerName || req.customer?.name || '').trim();
    const address = String(shippingAddress || '').trim();
    const phone = normalizePhone(customerPhone);

    if (!tokenEmail) {
      return res.status(401).json({ message: 'Customer authentication required.' });
    }
    if (email && email !== tokenEmail) {
      return res.status(403).json({
        message: 'Checkout email must match the signed-in customer.',
      });
    }

    const orderEmail = tokenEmail;

    if (!name || !address || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order is missing a customer, address, or items.' });
    }
    if (!phone) {
      return res.status(400).json({
        message: 'Cashfree needs a 10-digit mobile number. Add it in shipping contact.',
      });
    }

    // Catalogue prices only — never trust client unit prices / totals
    const normalizedItems = await resolvePricedOrderItems(items);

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

    if (!(shipping.totalAmount > 0)) {
      return res.status(400).json({ message: 'Order total is invalid.' });
    }

    // Reuse an in-flight Pending session for the same cart instead of double-reserving.
    const reusable = await findReusableCashfreeSession({
      customerEmail: orderEmail,
      items: normalizedItems,
      totalAmount: shipping.totalAmount,
    });
    if (reusable?.paymentSessionId) {
      return res.status(200).json({
        orderId: reusable.orderId,
        paymentSessionId: reusable.paymentSessionId,
        mode: getCashfreeFrontendMode(),
        amount: reusable.totalAmount,
        reusedSession: true,
      });
    }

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

    reservedItems = await reserveStock(normalizedItems);
    const cartSignature = buildCartSignature(normalizedItems, shipping.totalAmount);
    let order;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        order = await Order.create({
          orderId: makeSecureOrderId(),
          customerName: name,
          customerEmail: orderEmail,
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
          stockReserved: true,
          stockCommitted: false,
          stockReleased: false,
          stockReleaseInProgress: false,
          cartSignature,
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
        customer_id: orderEmail.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || order.orderId,
        customer_name: name,
        customer_email: orderEmail,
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
      await releaseOrderStock(order, 'fail');
      await order.deleteOne();
      reservedItems = null;
      const cfMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Cashfree could not create this payment session.';
      return res.status(502).json({ message: cfMessage });
    }

    const sessionId = cfResponse?.data?.payment_session_id;
    if (!sessionId) {
      await releaseOrderStock(order, 'fail');
      await order.deleteOne();
      reservedItems = null;
      return res.status(502).json({ message: 'Cashfree did not return a payment session.' });
    }

    order.cashfreeOrderId = cfResponse.data.cf_order_id || '';
    order.paymentSessionId = sessionId;
    await order.save();
    reservedItems = null;

    res.status(201).json({
      orderId: order.orderId,
      paymentSessionId: sessionId,
      mode: getCashfreeFrontendMode(),
      amount: order.totalAmount,
    });
  } catch (error) {
    if (reservedItems) {
      try {
        await releaseStock(reservedItems);
      } catch {
        /* best-effort */
      }
    }
    const status = error.status || 400;
    res.status(status).json({ message: error.message });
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
      const result = await finalizePaidOrder(order, { source: 'redirect_verify' });
      return res.json(
        toPaymentVerifyResult(result.order, {
          alreadyPaid: true,
          reconciliation: Boolean(result.reconciliation),
        })
      );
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
        const releaseAction = status === 'EXPIRED' ? 'expire' : status === 'CANCELLED' ? 'cancel' : 'fail';
        await finalizeFailedOrder(order, { action: releaseAction, source: 'redirect_verify' });
      }
      const fresh = await Order.findOne({ orderId });
      return res.status(402).json(
        toPaymentVerifyResult(fresh || order, {
          status: orderRes?.data?.order_status || 'PENDING',
          message: 'Payment is not completed yet. Waiting for Cashfree confirmation.',
        })
      );
    }

    const amount = Number(orderRes?.data?.order_amount);
    try {
      const result = await finalizePaidOrder(order, {
        amount: Number.isFinite(amount) ? amount : order.totalAmount,
        source: 'redirect_verify',
      });
      if (result.reconciliation) {
        return res.status(409).json(
          toPaymentVerifyResult(result.order, {
            reconciliation: true,
            message:
              result.order?.stockIssue || 'Payment succeeded but stock needs reconciliation.',
          })
        );
      }
      return res.json(
        toPaymentVerifyResult(result.order, { alreadyPaid: Boolean(result.alreadyPaid) })
      );
    } catch (error) {
      if (error.code === 'AMOUNT_MISMATCH') {
        return res.status(409).json({ message: error.message, orderId });
      }
      throw error;
    }
  } catch (error) {
    const cfMessage =
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      'Could not verify Cashfree payment.';
    res.status(error.status || 502).json({ message: cfMessage });
  }
};
