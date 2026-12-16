import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    productName: { type: String, default: '' },
    sku: { type: String, default: '' },
    type: {
      type: String,
      enum: ['stock_in', 'stock_out', 'adjustment', 'reserve', 'release', 'commit'],
      required: true,
    },
    quantity: { type: Number, required: true }, // signed: +in / -out
    stockBefore: { type: Number, required: true },
    stockAfter: { type: Number, required: true },
    reason: { type: String, default: '' },
    reference: { type: String, default: '' }, // orderId etc.
    createdBy: { type: String, default: 'system' }, // admin email or system
  },
  { timestamps: true }
);

stockMovementSchema.index({ createdAt: -1 });

const StockMovement =
  mongoose.models.StockMovement || mongoose.model('StockMovement', stockMovementSchema);

export default StockMovement;
