import {
  isValidIndianPincode,
  normalizePincode,
  normalizeSlabs,
  quoteShipping,
} from '../utils/shippingQuote.js';
import { loadShippingConfig, saveShippingConfig } from '../utils/shippingConfigStore.js';

// @desc    Get shipping / delivery charge settings
// @route   GET /api/shipping/config
export const getShippingConfig = async (req, res) => {
  try {
    const config = await loadShippingConfig();
    res.json(config);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update shipping settings (admin)
// @route   PUT /api/shipping/config
export const updateShippingConfig = async (req, res) => {
  try {
    const {
      enabled,
      originPincode,
      originLabel,
      freeShippingMin,
      slabs,
    } = req.body || {};

    const pin = normalizePincode(originPincode);
    if (!isValidIndianPincode(pin)) {
      return res.status(400).json({ message: 'Origin pincode must be a valid 6-digit Indian PIN.' });
    }

    const nextSlabs = normalizeSlabs(slabs);
    if (!nextSlabs.length) {
      return res.status(400).json({ message: 'Add at least one delivery distance slab.' });
    }

    const config = await saveShippingConfig({
      enabled: enabled !== false,
      originPincode: pin,
      originLabel: String(originLabel || 'Warehouse').trim() || 'Warehouse',
      freeShippingMin: Math.max(0, Number(freeShippingMin) || 0),
      slabs: nextSlabs,
    });

    res.json(config);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Quote delivery charge for a destination pincode
// @route   POST /api/shipping/quote
export const quoteDelivery = async (req, res) => {
  try {
    const pincode = normalizePincode(req.body?.pincode || req.body?.destinationPincode);
    const subtotal = Number(req.body?.subtotal) || 0;
    const config = await loadShippingConfig();
    const quote = await quoteShipping(config, pincode, subtotal);
    if (!quote.ok) {
      return res.status(400).json(quote);
    }
    res.json(quote);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
