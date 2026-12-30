import mongoose from 'mongoose';

const restockSubscriptionSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true,
    },
    customerName: { type: String, default: '', trim: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    status: {
      type: String,
      enum: ['waiting', 'sent', 'failed', 'cancelled', 'active', 'notified'],
      default: 'waiting',
      index: true,
    },
    source: {
      type: String,
      enum: ['wishlist', 'notify_form'],
      default: 'wishlist',
    },
    restockEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestockEvent',
      default: null,
    },
    lastSuccessfulEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RestockEvent',
      default: null,
    },
    subscribedAt: { type: Date, default: Date.now },
    notifiedAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    lastNotifiedStock: { type: Number, default: null },
    errorDetails: { type: String, default: '', trim: true },
    sendLockAt: { type: Date, default: null },
  },
  { timestamps: true }
);

restockSubscriptionSchema.index({ productId: 1, email: 1 }, { unique: true });
restockSubscriptionSchema.index(
  { customerId: 1, productId: 1 },
  {
    unique: true,
    partialFilterExpression: { customerId: { $type: 'objectId' } },
  }
);
restockSubscriptionSchema.index({ productId: 1, status: 1 });

const RestockSubscription =
  mongoose.models.RestockSubscription ||
  mongoose.model('RestockSubscription', restockSubscriptionSchema);

export default RestockSubscription;
