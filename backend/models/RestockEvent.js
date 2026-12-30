import mongoose from 'mongoose';

const restockEventSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: { type: String, default: '', trim: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    eligibleCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['processing', 'completed', 'pending_email'],
      default: 'processing',
      index: true,
    },
    trigger: { type: String, default: 'stock_update', trim: true },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

restockEventSchema.index(
  { productId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['processing', 'pending_email'] } },
  }
);
restockEventSchema.index({ productId: 1, createdAt: -1 });
restockEventSchema.index({ createdAt: -1 });

const RestockEvent =
  mongoose.models.RestockEvent || mongoose.model('RestockEvent', restockEventSchema);

export default RestockEvent;
