import mongoose from 'mongoose';

/**
 * Deduplicates Cashfree webhook deliveries (at-least-once).
 * Prefer x-idempotency-header when present; else hash(type + orderId + cfPaymentId + eventTime).
 */
const webhookReceiptSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, default: '' },
    eventType: { type: String, default: '' },
    result: { type: String, default: '' },
    /** When set in the future, another worker holds the processing lock. */
    processingLockUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

const WebhookReceipt =
  mongoose.models.WebhookReceipt || mongoose.model('WebhookReceipt', webhookReceiptSchema);

export default WebhookReceipt;
