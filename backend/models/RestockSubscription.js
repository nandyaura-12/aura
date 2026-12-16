import mongoose from 'mongoose';

const restockSubscriptionSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    status: {
      type: String,
      enum: ['active', 'notified', 'cancelled'],
      default: 'active',
      index: true,
    },
    notifiedAt: { type: Date, default: null },
    lastNotifiedStock: { type: Number, default: null },
  },
  { timestamps: true }
);

restockSubscriptionSchema.index({ productId: 1, email: 1 }, { unique: true });

const RestockSubscription =
  mongoose.models.RestockSubscription ||
  mongoose.model('RestockSubscription', restockSubscriptionSchema);

export default RestockSubscription;
