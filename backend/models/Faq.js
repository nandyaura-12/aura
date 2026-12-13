import mongoose from 'mongoose';

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    status: { type: String, enum: ['Published', 'Hidden'], default: 'Published' },
    sortOrder: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

const Faq = mongoose.models.Faq || mongoose.model('Faq', faqSchema);

export default Faq;
