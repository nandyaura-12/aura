import mongoose from 'mongoose';

const slabSchema = new mongoose.Schema(
  {
    maxKm: { type: Number, default: null }, // null = unlimited (catch-all)
    charge: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const shippingConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    enabled: { type: Boolean, default: true },
    originPincode: { type: String, default: '600001' },
    originLabel: { type: String, default: 'Chennai warehouse' },
    /** Order subtotal (after discount) at or above this gets free shipping. 0 = off. */
    freeShippingMin: { type: Number, default: 0, min: 0 },
    slabs: {
      type: [slabSchema],
      default: [
        { maxKm: 50, charge: 49 },
        { maxKm: 150, charge: 99 },
        { maxKm: 400, charge: 149 },
        { maxKm: null, charge: 249 },
      ],
    },
  },
  { timestamps: true }
);

const ShippingConfig =
  mongoose.models.ShippingConfig || mongoose.model('ShippingConfig', shippingConfigSchema);

export default ShippingConfig;
