// Global storefront settings. MongoDB is the source of truth after a successful API load/save.
import { fetchShippingConfigApi, fetchStoreSettingsApi, updateStoreSettingsApi } from '../services/api';

const STORAGE_KEY = 'aura-store-settings';
export const STORE_SETTINGS_CHANGED = 'aura-store-settings-changed';

export const DEFAULT_STORE_SETTINGS = {
  bannerEnabled: true,
  bannerText: 'Flat 20% off on VA for Online Gold Jewellery.',
  useCustomBanner: false,
  contactEmail: 'nandys.aura@gmail.com',
  contactPhone: '+91 44 4850 0321',
  contactWhatsapp: '+91 98765 43210',
  contactAddress: 'Chennai, Tamil Nadu',
  socialInstagram: 'https://instagram.com',
  socialFacebook: 'https://facebook.com',
  socialLinkedin: 'https://linkedin.com',
  socialX: 'https://x.com',
  festivalEnabled: true,
  festivalDelayMs: 1200,
  festivalShowAgain: 'session', // 'session' | 'forever'
  // Delivery charges (also synced to API when backend supports /api/shipping)
  shippingEnabled: true,
  shippingOriginPincode: '600001',
  shippingOriginLabel: 'Chennai warehouse',
  shippingFreeMin: 0,
  shippingSlabs: [
    { maxKm: 50, charge: 49 },
    { maxKm: 150, charge: 99 },
    { maxKm: 400, charge: 149 },
    { maxKm: null, charge: 249 },
  ],
};

const GLOBAL_KEYS = [
  'bannerEnabled',
  'bannerText',
  'useCustomBanner',
  'contactEmail',
  'contactPhone',
  'contactWhatsapp',
  'contactAddress',
  'socialInstagram',
  'socialFacebook',
  'socialLinkedin',
  'socialX',
  'festivalEnabled',
  'festivalDelayMs',
  'festivalShowAgain',
];

const SHIPPING_KEYS = [
  'shippingEnabled',
  'shippingOriginPincode',
  'shippingOriginLabel',
  'shippingFreeMin',
  'shippingSlabs',
];

let memoryCache = null;
let loadPromise = null;
let shippingLoadPromise = null;
let storeSettingsConfirmed = false;
let shippingSettingsConfirmed = false;

const writeCache = (settings) => {
  memoryCache = settings;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* cache is optional */
  }
  window.dispatchEvent(new Event(STORE_SETTINGS_CHANGED));
  return settings;
};

const pickKeys = (source = {}, keys) => {
  const next = {};
  for (const key of keys) {
    if (source[key] !== undefined) next[key] = source[key];
  }
  return next;
};

const pickGlobal = (source = {}) => pickKeys(source, GLOBAL_KEYS);

const pickShipping = (source = {}) => pickKeys(source, SHIPPING_KEYS);

const shippingFromApi = (config = {}) => ({
  shippingEnabled: config.enabled !== false,
  shippingOriginPincode: config.originPincode || DEFAULT_STORE_SETTINGS.shippingOriginPincode,
  shippingOriginLabel: config.originLabel || DEFAULT_STORE_SETTINGS.shippingOriginLabel,
  shippingFreeMin: Math.max(0, Number(config.freeShippingMin) || 0),
  shippingSlabs: Array.isArray(config.slabs) && config.slabs.length
    ? config.slabs
    : DEFAULT_STORE_SETTINGS.shippingSlabs,
});

const confirmedBase = () => {
  const confirmed = {};
  if (storeSettingsConfirmed && memoryCache) Object.assign(confirmed, pickGlobal(memoryCache));
  if (shippingSettingsConfirmed && memoryCache) Object.assign(confirmed, pickShipping(memoryCache));
  return confirmed;
};

const mergeSettings = (partial = {}) => ({
  ...DEFAULT_STORE_SETTINGS,
  ...confirmedBase(),
  ...partial,
});

export const getStoreSettings = () => mergeSettings();

export const isStoreSettingsConfirmed = () => storeSettingsConfirmed;

export const getShippingSettings = (store = getStoreSettings()) => ({
  enabled: store.shippingEnabled !== false,
  originPincode: store.shippingOriginPincode || DEFAULT_STORE_SETTINGS.shippingOriginPincode,
  originLabel: store.shippingOriginLabel || DEFAULT_STORE_SETTINGS.shippingOriginLabel,
  freeShippingMin: Math.max(0, Number(store.shippingFreeMin) || 0),
  slabs: Array.isArray(store.shippingSlabs) && store.shippingSlabs.length
    ? store.shippingSlabs
    : DEFAULT_STORE_SETTINGS.shippingSlabs,
});

export const applyRemoteStoreSettings = (remote = {}) => {
  storeSettingsConfirmed = true;
  return writeCache(mergeSettings(pickGlobal(remote)));
};

export const applyRemoteShippingSettings = (config = {}) => {
  shippingSettingsConfirmed = true;
  return writeCache(mergeSettings(shippingFromApi(config)));
};

const fallbackUnconfirmedStoreSettings = () => {
  if (!storeSettingsConfirmed) {
    const next = mergeSettings();
    memoryCache = next;
    window.dispatchEvent(new Event(STORE_SETTINGS_CHANGED));
  }
  return getStoreSettings();
};

export const loadStoreSettings = async () => {
  if (loadPromise) return loadPromise;
  loadPromise = fetchStoreSettingsApi()
    .then((res) => {
      if (!res?.data || typeof res.data !== 'object') {
        throw new Error('Store settings were not loaded.');
      }
      return applyRemoteStoreSettings(res.data);
    })
    .catch((error) => {
      fallbackUnconfirmedStoreSettings();
      throw error;
    })
    .finally(() => {
      loadPromise = null;
    });
  return loadPromise;
};

export const loadShippingSettings = async () => {
  if (shippingLoadPromise) return shippingLoadPromise;
  shippingLoadPromise = fetchShippingConfigApi()
    .then((res) => {
      if (!res?.data || typeof res.data !== 'object') {
        throw new Error('Delivery charges were not loaded.');
      }
      return applyRemoteShippingSettings(res.data);
    })
    .catch((error) => {
      if (!shippingSettingsConfirmed) {
        const next = mergeSettings();
        memoryCache = next;
        window.dispatchEvent(new Event(STORE_SETTINGS_CHANGED));
      }
      throw error;
    })
    .finally(() => {
      shippingLoadPromise = null;
    });
  return shippingLoadPromise;
};

export const saveStoreSettings = (partial) => {
  const next = mergeSettings(partial);
  try {
    writeCache(next);
  } catch {
    return { ok: false, message: 'Could not save settings in this browser.' };
  }
  return { ok: true, settings: next };
};

export const saveStoreSettingsToApi = async (partial) => {
  const payload = pickGlobal({
    ...getStoreSettings(),
    ...partial,
  });
  const res = await updateStoreSettingsApi(payload);
  if (!res?.data || typeof res.data !== 'object') {
    throw new Error('Store settings were not saved.');
  }
  return applyRemoteStoreSettings(res.data);
};

export const phoneTelHref = (phone) =>
  `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;

export const whatsappHref = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : '#';
};
