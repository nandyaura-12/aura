import mongoose from 'mongoose';

const inventorySettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
  },
  { timestamps: true }
);

const InventorySettings =
  mongoose.models.InventorySettings ||
  mongoose.model('InventorySettings', inventorySettingsSchema);

export default InventorySettings;
