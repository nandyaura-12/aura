import StoreSettings from '../models/StoreSettings.js';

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
  festivalShowAgain: 'session',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX = {
  bannerText: 200,
  contactEmail: 120,
  contactPhone: 40,
  contactWhatsapp: 40,
  contactAddress: 200,
  social: 200,
};

const asBool = (value, fallback) => {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;
  return fallback;
};

const asTrimmed = (value, fallback, max) => {
  if (value == null) return fallback;
  const next = String(value).trim();
  if (!next) return fallback;
  return next.slice(0, max);
};

const isHttpUrlOrEmpty = (value) => {
  if (!value) return true;
  return /^https?:\/\/\S+$/i.test(value);
};

export const serializeStoreSettings = (doc = {}) => ({
  bannerEnabled: doc.bannerEnabled !== false,
  bannerText: String(doc.bannerText || DEFAULT_STORE_SETTINGS.bannerText),
  useCustomBanner: Boolean(doc.useCustomBanner),
  contactEmail: String(doc.contactEmail || DEFAULT_STORE_SETTINGS.contactEmail).toLowerCase(),
  contactPhone: String(doc.contactPhone || DEFAULT_STORE_SETTINGS.contactPhone),
  contactWhatsapp: String(doc.contactWhatsapp || DEFAULT_STORE_SETTINGS.contactWhatsapp),
  contactAddress: String(doc.contactAddress || DEFAULT_STORE_SETTINGS.contactAddress),
  socialInstagram: String(doc.socialInstagram || DEFAULT_STORE_SETTINGS.socialInstagram),
  socialFacebook: String(doc.socialFacebook || DEFAULT_STORE_SETTINGS.socialFacebook),
  socialLinkedin: String(doc.socialLinkedin || DEFAULT_STORE_SETTINGS.socialLinkedin),
  socialX: String(doc.socialX || DEFAULT_STORE_SETTINGS.socialX),
  festivalEnabled: doc.festivalEnabled !== false,
  festivalDelayMs: Math.max(0, Math.round(Number(doc.festivalDelayMs ?? DEFAULT_STORE_SETTINGS.festivalDelayMs) || 0)),
  festivalShowAgain: doc.festivalShowAgain === 'forever' ? 'forever' : 'session',
  updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
});

export const validateStoreSettings = (input = {}, base = DEFAULT_STORE_SETTINGS) => {
  const next = {
    bannerEnabled: asBool(input.bannerEnabled, base.bannerEnabled !== false),
    bannerText: asTrimmed(input.bannerText, base.bannerText, MAX.bannerText),
    useCustomBanner: asBool(input.useCustomBanner, Boolean(base.useCustomBanner)),
    contactEmail: asTrimmed(input.contactEmail, base.contactEmail, MAX.contactEmail).toLowerCase(),
    contactPhone: asTrimmed(input.contactPhone, base.contactPhone, MAX.contactPhone),
    contactWhatsapp: asTrimmed(input.contactWhatsapp, base.contactWhatsapp, MAX.contactWhatsapp),
    contactAddress: asTrimmed(input.contactAddress, base.contactAddress, MAX.contactAddress),
    socialInstagram: asTrimmed(input.socialInstagram, base.socialInstagram, MAX.social),
    socialFacebook: asTrimmed(input.socialFacebook, base.socialFacebook, MAX.social),
    socialLinkedin: asTrimmed(input.socialLinkedin, base.socialLinkedin, MAX.social),
    socialX: asTrimmed(input.socialX, base.socialX, MAX.social),
    festivalEnabled: asBool(input.festivalEnabled, base.festivalEnabled !== false),
    festivalDelayMs: Math.round(Number(input.festivalDelayMs ?? base.festivalDelayMs)),
    festivalShowAgain: input.festivalShowAgain == null
      ? (base.festivalShowAgain === 'forever' ? 'forever' : 'session')
      : String(input.festivalShowAgain),
  };

  if (input.bannerText != null && String(input.bannerText).trim().length > MAX.bannerText) {
    return { ok: false, message: `Banner text must be ${MAX.bannerText} characters or fewer.` };
  }
  if (!next.bannerText) {
    return { ok: false, message: 'Banner text is required.' };
  }
  if (!EMAIL_RE.test(next.contactEmail)) {
    return { ok: false, message: 'Enter a valid store contact email.' };
  }
  if (!Number.isFinite(next.festivalDelayMs) || next.festivalDelayMs < 0) {
    return { ok: false, message: 'Festival delay must be 0 or more milliseconds.' };
  }
  if (next.festivalDelayMs > 60000) {
    return { ok: false, message: 'Festival delay must be 60000 milliseconds or fewer.' };
  }
  if (next.festivalShowAgain !== 'session' && next.festivalShowAgain !== 'forever') {
    return { ok: false, message: 'Festival popup hide option must be session or forever.' };
  }
  for (const [label, value] of [
    ['Instagram', next.socialInstagram],
    ['Facebook', next.socialFacebook],
    ['LinkedIn', next.socialLinkedin],
    ['X / Twitter', next.socialX],
  ]) {
    if (!isHttpUrlOrEmpty(value)) {
      return { ok: false, message: `${label} URL must start with http:// or https://.` };
    }
  }

  return { ok: true, settings: next };
};

export const loadStoreSettings = async () => {
  const doc = await StoreSettings.findOne({ key: 'default' }).lean();
  return serializeStoreSettings(doc || DEFAULT_STORE_SETTINGS);
};

export const useFestivalOfferForMarquee = async () => {
  await StoreSettings.findOneAndUpdate(
    { key: 'default' },
    { $set: { key: 'default', useCustomBanner: false } },
    { upsert: true, setDefaultsOnInsert: true }
  );
};

export const saveStoreSettings = async (input = {}) => {
  const current = await loadStoreSettings();
  const checked = validateStoreSettings(input, current);
  if (!checked.ok) {
    const error = new Error(checked.message);
    error.status = 400;
    throw error;
  }

  const saved = await StoreSettings.findOneAndUpdate(
    { key: 'default' },
    { $set: { key: 'default', ...checked.settings } },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  ).lean();

  return serializeStoreSettings(saved);
};
