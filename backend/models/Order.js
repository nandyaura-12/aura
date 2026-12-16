import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, default: '' },
    items: [
      {
        productId: { type: String },
        productName: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        price: { type: Number, required: true },
        image: { type: String, default: '' },
      },
    ],
    totalAmount: { type: Number, required: true },
    shippingAmount: { type: Number, default: 0, min: 0 },
    destinationPincode: { type: String, default: '' },
    shippingDistanceKm: { type: Number, default: null },
    paymentStatus: { type: String, enum: ['Paid', 'Pending', 'Failed', 'Refunded'], default: 'Pending' },
    orderStatus: {
      type: String,
      // On Hold = paid but stock could not be allocated (manual reconciliation)
      enum: ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'On Hold'],
      default: 'Pending',
    },
    paymentMethod: { type: String, default: 'Cashfree' },
    shippingAddress: { type: String, required: true },
    cashfreeOrderId: { type: String, default: '' },
    paymentSessionId: { type: String, default: '' },
    // Stock lifecycle (Phase 1A): reserve at session → commit on paid → release on fail/cancel
    stockReserved: { type: Boolean, default: false },
    stockCommitted: { type: Boolean, default: false },
    stockReleased: { type: Boolean, default: false },
    stockReleaseInProgress: { type: Boolean, default: false },
    stockIssue: { type: String, default: '' },
    cartSignature: { type: String, default: '' },
    /** Set when expiry job claims this Pending reservation (concurrency lock). */
    stockExpiryClaimedAt: { type: Date, default: null },
    /** First time expiry job observed Cashfree order_status=EXPIRED (TTL grace start). */
    stockCfExpiredAt: { type: Date, default: null },
    lastPaymentSource: { type: String, default: '' },
  },
  { timestamps: true }
);

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
export default Order;
