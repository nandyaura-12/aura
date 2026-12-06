import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, index: true }, // slug or Mongo id as stored on order items
    productSlug: { type: String, default: '', index: true },
    productName: { type: String, default: '' },
    orderId: { type: String, required: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    customerName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: '', trim: true, maxlength: 120 },
    comment: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['Published', 'Hidden'], default: 'Published' },
  },
  { timestamps: true }
);

// One review per customer per product
reviewSchema.index({ productId: 1, customerEmail: 1 }, { unique: true });

const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
export default Review;
