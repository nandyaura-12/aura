import mongoose from 'mongoose';

const storeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    bannerEnabled: { type: Boolean, default: true },
    bannerText: { type: String, default: 'Flat 20% off on VA for Online Gold Jewellery.' },
    useCustomBanner: { type: Boolean, default: false },
    contactEmail: { type: String, default: 'nandys.aura@gmail.com', trim: true, lowercase: true },
    contactPhone: { type: String, default: '+91 44 4850 0321', trim: true },
    contactWhatsapp: { type: String, default: '+91 98765 43210', trim: true },
    contactAddress: { type: String, default: 'Chennai, Tamil Nadu', trim: true },
    socialInstagram: { type: String, default: 'https://instagram.com', trim: true },
    socialFacebook: { type: String, default: 'https://facebook.com', trim: true },
    socialLinkedin: { type: String, default: 'https://linkedin.com', trim: true },
    socialX: { type: String, default: 'https://x.com', trim: true },
    festivalEnabled: { type: Boolean, default: true },
    festivalDelayMs: { type: Number, default: 1200, min: 0 },
    festivalShowAgain: { type: String, enum: ['session', 'forever'], default: 'session' },
  },
  { timestamps: true }
);

const StoreSettings =
  mongoose.models.StoreSettings || mongoose.model('StoreSettings', storeSettingsSchema);

export default StoreSettings;
