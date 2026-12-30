import { loadStoreSettings, saveStoreSettings } from '../utils/storeSettings.js';

const fail = (res, error, fallbackStatus = 500) =>
  res.status(error.status || fallbackStatus).json({ message: error.message });

// @desc    Public global store settings
// @route   GET /api/store-settings
export const getStoreSettings = async (req, res) => {
  try {
    const settings = await loadStoreSettings();
    res.set('Cache-Control', 'no-store');
    res.json(settings);
  } catch (error) {
    fail(res, error);
  }
};

// @desc    Save global store settings
// @route   PUT /api/store-settings
export const updateStoreSettings = async (req, res) => {
  try {
    const settings = await saveStoreSettings(req.body || {});
    res.set('Cache-Control', 'no-store');
    res.json(settings);
  } catch (error) {
    fail(res, error);
  }
};
