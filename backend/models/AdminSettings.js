import mongoose from 'mongoose';

/**
 * Singleton admin credential store (password change persists without editing .env).
 * Seeded from ADMIN_EMAIL / ADMIN_PASSWORD on first successful login or ensureDefaults().
 */
const adminSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const AdminSettings =
  mongoose.models.AdminSettings || mongoose.model('AdminSettings', adminSettingsSchema);

export default AdminSettings;
