import crypto from 'crypto';

/**
 * Safe order projection for customers / public payment verify.
 * Excludes gateway session secrets and internal stock machinery.
 */
export const toCustomerOrder = (order) => {
  if (!order) return null;
  const o = typeof order.toObject === 'function' ? order.toObject() : order;
  return {
    orderId: o.orderId,
    customerName: o.customerName,
    customerEmail: o.customerEmail,
    customerPhone: o.customerPhone || '',
    items: (o.items || []).map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      price: item.price,
      image: item.image || '',
    })),
    totalAmount: o.totalAmount,
    shippingAmount: o.shippingAmount || 0,
    destinationPincode: o.destinationPincode || '',
    paymentStatus: o.paymentStatus,
    orderStatus: o.orderStatus,
    paymentMethod: o.paymentMethod,
    shippingAddress: o.shippingAddress,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
};

export const toPaymentVerifyResult = (order, extra = {}) => ({
  status: order?.paymentStatus || extra.status || 'Pending',
  orderId: order?.orderId || extra.orderId || '',
  alreadyPaid: Boolean(extra.alreadyPaid),
  reconciliation: Boolean(extra.reconciliation),
  message: extra.message || undefined,
  order: order
    ? {
        orderId: order.orderId,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
      }
    : undefined,
});

/** Cryptographically strong order ids; keep NA- prefix for catalogue compatibility. */
export const makeSecureOrderId = () => {
  const rand = crypto.randomBytes(8).toString('hex').toUpperCase();
  return `NA-${rand}`;
};
