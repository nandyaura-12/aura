// Storefront settings edited from Admin > Settings (saved in this browser).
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

const readRaw = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getStoreSettings = () => ({
  ...DEFAULT_STORE_SETTINGS,
  ...(readRaw() || {}),
});

export const getShippingSettings = (store = getStoreSettings()) => ({
  enabled: store.shippingEnabled !== false,
  originPincode: store.shippingOriginPincode || DEFAULT_STORE_SETTINGS.shippingOriginPincode,
  originLabel: store.shippingOriginLabel || DEFAULT_STORE_SETTINGS.shippingOriginLabel,
  freeShippingMin: Math.max(0, Number(store.shippingFreeMin) || 0),
  slabs: Array.isArray(store.shippingSlabs) && store.shippingSlabs.length
    ? store.shippingSlabs
    : DEFAULT_STORE_SETTINGS.shippingSlabs,
});

export const saveStoreSettings = (partial) => {
  const next = {
    ...getStoreSettings(),
    ...partial,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return { ok: false, message: 'Could not save settings in this browser.' };
  }
  window.dispatchEvent(new Event(STORE_SETTINGS_CHANGED));
  return { ok: true, settings: next };
};

export const phoneTelHref = (phone) =>
  `tel:${String(phone || '').replace(/[^\d+]/g, '')}`;

export const whatsappHref = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : '#';
};
