import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import {
  commitStockReservation,
  releaseOrderStock,
} from './stockInventory.js';
import { amountsMatch } from './cashfreeWebhook.js';

/**
 * Shared Paid / Failed transitions for redirect-verify, webhook, and expiry job.
 * Never downgrades an already-Paid order.
 */

export const assertAmountMatchesOrder = (order, amount) => {
  if (amount == null) return true;
  if (!amountsMatch(order.totalAmount, amount)) {
    const err = new Error(
      `Payment amount mismatch for order ${order.orderId} (expected ${order.totalAmount}).`
    );
    err.status = 409;
    err.code = 'AMOUNT_MISMATCH';
    throw err;
  }
  return true;
};

const bumpCustomer = async (order) => {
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
};

/**
 * Atomic Pending → Paid. Only the winning updater may bump customer totals.
 * @returns {{ won: boolean, order: import('mongoose').Document | null }}
 */
export const claimPaidTransition = async (order, source = 'unknown', { keepOnHold = false } = {}) => {
  const setFields = {
    paymentStatus: 'Paid',
    paymentMethod: 'Cashfree',
    lastPaymentSource: source,
  };

  if (!keepOnHold) {
    // Promote Pending/Cancelled → Processing in the same atomic write when possible.
    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentStatus: 'Pending',
        orderStatus: { $in: ['Pending', 'Cancelled'] },
      },
      { $set: { ...setFields, orderStatus: 'Processing' } },
      { new: true }
    );
    if (updated) return { won: true, order: updated };

    // Pending but already Processing/Shipped/etc.
    const updatedPending = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: 'Pending' },
      { $set: setFields },
      { new: true }
    );
    if (updatedPending) return { won: true, order: updatedPending };
  } else {
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: 'Pending' },
      { $set: { ...setFields, orderStatus: 'On Hold' } },
      { new: true }
    );
    if (updated) return { won: true, order: updated };
  }

  const fresh = await Order.findById(order._id);
  return { won: false, order: fresh };
};

const ensureCommittedIfNeeded = async (orderDoc) => {
  if (!orderDoc) return orderDoc;
  if (
    orderDoc.paymentStatus === 'Paid' &&
    orderDoc.stockReserved &&
    !orderDoc.stockCommitted &&
    !orderDoc.stockReleased
  ) {
    try {
      await commitStockReservation(orderDoc);
    } catch (error) {
      if (error.reconciliation) return error.order || orderDoc;
      throw error;
    }
  }
  return orderDoc;
};

/**
 * Mark order Paid + commit stock. Idempotent if already Paid.
 * Customer ordersCount/totalSpent increments only when this call wins Pending→Paid.
 */
export const finalizePaidOrder = async (order, { amount = null, source = 'unknown' } = {}) => {
  if (amount != null) assertAmountMatchesOrder(order, amount);

  if (order.paymentStatus === 'Paid') {
    const fresh = await ensureCommittedIfNeeded(order);
    return { order: fresh || order, alreadyPaid: true, source };
  }

  let reconciliation = false;
  try {
    await commitStockReservation(order);
  } catch (error) {
    if (!error.reconciliation) throw error;
    reconciliation = true;
    // Stock could not be allocated — still mark Paid (On Hold) if we win the race.
    const claim = await claimPaidTransition(order, source, { keepOnHold: true });
    if (claim.won) {
      await bumpCustomer(claim.order);
      return { order: claim.order || error.order || order, reconciliation: true, alreadyPaid: false, source };
    }
    const fresh = await ensureCommittedIfNeeded(claim.order);
    return {
      order: fresh || claim.order || error.order || order,
      reconciliation: true,
      alreadyPaid: true,
      source,
    };
  }

  const claim = await claimPaidTransition(order, source, { keepOnHold: false });
  if (!claim.won) {
    // Another request already marked Paid — do not bump customer; heal stock if needed.
    const fresh = await ensureCommittedIfNeeded(claim.order);
    return { order: fresh || claim.order || order, alreadyPaid: true, source };
  }

  await bumpCustomer(claim.order);
  return { order: claim.order, alreadyPaid: false, reconciliation, source };
};

/**
 * Fail pending order and release reserved stock once.
 * Atomic: never overwrites Paid. expire/fail release policy blocks Paid/committed stock.
 */
export const finalizeFailedOrder = async (order, { action = 'fail', source = 'unknown' } = {}) => {
  if (order.paymentStatus === 'Paid') {
    return { order, skipped: true, reason: 'Order already Paid — ignoring failure/expiry event.', source };
  }

  const setFields = {
    paymentStatus: 'Failed',
    lastPaymentSource: source,
  };

  let updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: { $ne: 'Paid' },
      orderStatus: 'Pending',
    },
    { $set: { ...setFields, orderStatus: 'Cancelled' } },
    { new: true }
  );

  if (!updated) {
    updated = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: { $ne: 'Paid' } },
      { $set: setFields },
      { new: true }
    );
  }

  if (!updated) {
    const fresh = await Order.findById(order._id);
    if (fresh?.paymentStatus === 'Paid') {
      return {
        order: fresh,
        skipped: true,
        reason: 'Order already Paid — ignoring failure/expiry event.',
        source,
      };
    }
    return { order: fresh || order, skipped: true, reason: 'Could not claim failure transition.', source };
  }

  const release = await releaseOrderStock(updated, action);
  const fresh = release.order || updated;
  return { order: fresh, skipped: false, release, source };
};
