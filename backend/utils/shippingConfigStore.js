import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import ShippingConfig from '../models/ShippingConfig.js';
import {
  DEFAULT_SHIPPING_CONFIG,
  normalizeSlabs,
  normalizePincode,
  serializeConfig,
} from './shippingQuote.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE_PATH = path.join(__dirname, '..', 'data', 'shipping-config.json');

const mongoReady = () => mongoose.connection.readyState === 1;

const ensureDir = () => {
  const dir = path.dirname(FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

const readFileConfig = () => {
  try {
    if (!fs.existsSync(FILE_PATH)) return null;
    return JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
  } catch {
    return null;
  }
};

const writeFileConfig = (config) => {
  ensureDir();
  fs.writeFileSync(FILE_PATH, JSON.stringify(config, null, 2), 'utf8');
};

export const loadShippingConfig = async () => {
  if (mongoReady()) {
    try {
      let doc = await ShippingConfig.findOne({ key: 'default' });
      if (!doc) {
        doc = await ShippingConfig.create({
          key: 'default',
          ...DEFAULT_SHIPPING_CONFIG,
        });
      }
      return serializeConfig(doc);
    } catch {
      /* fall through to file */
    }
  }

  const fromFile = readFileConfig();
  if (fromFile) return serializeConfig(fromFile);
  return serializeConfig({ ...DEFAULT_SHIPPING_CONFIG, updatedAt: null });
};

export const saveShippingConfig = async (payload) => {
  const next = {
    key: 'default',
    enabled: payload.enabled !== false,
    originPincode: normalizePincode(payload.originPincode) || DEFAULT_SHIPPING_CONFIG.originPincode,
    originLabel: String(payload.originLabel || 'Warehouse').trim() || 'Warehouse',
    freeShippingMin: Math.max(0, Number(payload.freeShippingMin) || 0),
    slabs: normalizeSlabs(payload.slabs),
    updatedAt: new Date().toISOString(),
  };

  if (mongoReady()) {
    try {
      const doc = await ShippingConfig.findOneAndUpdate(
        { key: 'default' },
        {
          $set: {
            enabled: next.enabled,
            originPincode: next.originPincode,
            originLabel: next.originLabel,
            freeShippingMin: next.freeShippingMin,
            slabs: next.slabs,
          },
          $setOnInsert: { key: 'default' },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      writeFileConfig(serializeConfig(doc));
      return serializeConfig(doc);
    } catch {
      /* fall through to file */
    }
  }

  writeFileConfig(next);
  return serializeConfig(next);
};
