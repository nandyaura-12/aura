/** Shared shipping quote helpers — haversine + pincode geocode + slab match. */

const PIN_RE = /^\d{6}$/;

/** In-memory geocode cache (pincode → { lat, lng, source }). */
const geoCache = new Map();

/** Approx lat/lng for India PIN first-3-digit circles when live geocode fails. */
const PIN_PREFIX_COORDS = {
  110: [28.6139, 77.209], // Delhi
  121: [28.4089, 77.3178],
  122: [28.4595, 77.0266],
  141: [30.901, 75.8573], // Ludhiana
  160: [30.7333, 76.7794], // Chandigarh
  201: [28.6692, 77.4538], // Ghaziabad
  226: [26.8467, 80.9462], // Lucknow
  302: [26.9124, 75.7873], // Jaipur
  380: [23.0225, 72.5714], // Ahmedabad
  400: [19.076, 72.8777], // Mumbai
  411: [18.5204, 73.8567], // Pune
  440: [21.1458, 79.0882], // Nagpur
  500: [17.385, 78.4867], // Hyderabad
  530: [17.6868, 83.2185], // Vizag
  560: [12.9716, 77.5946], // Bengaluru
  570: [12.2958, 76.6394], // Mysuru
  600: [13.0827, 80.2707], // Chennai
  601: [12.9165, 80.144],
  602: [13.083, 80.17],
  603: [12.83, 80.05],
  620: [10.7905, 78.7047], // Trichy
  625: [9.9252, 78.1198], // Madurai
  641: [11.0168, 76.9558], // Coimbatore
  642: [10.36, 77.0],
  643: [11.41, 76.7],
  682: [9.9312, 76.2673], // Kochi
  700: [22.5726, 88.3639], // Kolkata
  751: [20.2961, 85.8245], // Bhubaneswar
  781: [26.1445, 91.7362], // Guwahati
  800: [25.5941, 85.1376], // Patna
  833: [22.8046, 86.2029], // Jamshedpur
};

export const DEFAULT_SHIPPING_CONFIG = {
  enabled: true,
  originPincode: '600001',
  originLabel: 'Chennai warehouse',
  freeShippingMin: 0,
  slabs: [
    { maxKm: 50, charge: 49 },
    { maxKm: 150, charge: 99 },
    { maxKm: 400, charge: 149 },
    { maxKm: null, charge: 249 },
  ],
};

export const normalizePincode = (value) => String(value || '').replace(/\D/g, '').slice(0, 6);

export const isValidIndianPincode = (value) => PIN_RE.test(normalizePincode(value));

export const extractPincode = (text = '') => {
  const match = String(text).match(/\b(\d{6})\b/);
  return match ? match[1] : '';
};

export const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const fromPrefix = (pincode) => {
  const prefix = pincode.slice(0, 3);
  const coords = PIN_PREFIX_COORDS[prefix];
  if (!coords) return null;
  return { lat: coords[0], lng: coords[1], source: 'prefix' };
};

const fetchZippopotam = async (pincode) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://api.zippopotam.us/in/${pincode}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const place = data?.places?.[0];
    const lat = Number(place?.latitude);
    const lng = Number(place?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, source: 'zippopotam' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

export const geocodePincode = async (pincode) => {
  const pin = normalizePincode(pincode);
  if (!isValidIndianPincode(pin)) return null;
  if (geoCache.has(pin)) return geoCache.get(pin);

  let result = await fetchZippopotam(pin);
  if (!result) result = fromPrefix(pin);
  if (result) geoCache.set(pin, result);
  return result;
};

export const normalizeSlabs = (slabs = []) => {
  const cleaned = (Array.isArray(slabs) ? slabs : [])
    .map((slab) => ({
      maxKm:
        slab.maxKm === null || slab.maxKm === '' || slab.maxKm === undefined
          ? null
          : Number(slab.maxKm),
      charge: Number(slab.charge),
    }))
    .filter((slab) => Number.isFinite(slab.charge) && slab.charge >= 0)
    .filter((slab) => slab.maxKm === null || (Number.isFinite(slab.maxKm) && slab.maxKm > 0));

  cleaned.sort((a, b) => {
    if (a.maxKm === null) return 1;
    if (b.maxKm === null) return -1;
    return a.maxKm - b.maxKm;
  });

  if (!cleaned.length) return [...DEFAULT_SHIPPING_CONFIG.slabs];
  if (!cleaned.some((s) => s.maxKm === null)) {
    const last = cleaned[cleaned.length - 1];
    cleaned.push({ maxKm: null, charge: last.charge });
  }
  return cleaned;
};

export const chargeForDistance = (distanceKm, slabs) => {
  const list = normalizeSlabs(slabs);
  const distance = Number(distanceKm);
  if (!Number.isFinite(distance) || distance < 0) {
    const fallback = list.find((s) => s.maxKm === null) || list[list.length - 1];
    return { charge: fallback.charge, slab: fallback };
  }
  for (const slab of list) {
    if (slab.maxKm === null || distance <= slab.maxKm) {
      return { charge: slab.charge, slab };
    }
  }
  const last = list[list.length - 1];
  return { charge: last.charge, slab: last };
};

export const serializeConfig = (doc) => {
  const raw = doc?.toObject ? doc.toObject() : doc || {};
  return {
    enabled: raw.enabled !== false,
    originPincode: normalizePincode(raw.originPincode) || DEFAULT_SHIPPING_CONFIG.originPincode,
    originLabel: String(raw.originLabel || DEFAULT_SHIPPING_CONFIG.originLabel).trim(),
    freeShippingMin: Math.max(0, Number(raw.freeShippingMin) || 0),
    slabs: normalizeSlabs(raw.slabs),
    updatedAt: raw.updatedAt || null,
  };
};

/**
 * @param {object} config - shipping config
 * @param {string} destinationPincode
 * @param {number} [orderSubtotal=0] - after discount, for free-shipping threshold
 */
export const quoteShipping = async (config, destinationPincode, orderSubtotal = 0) => {
  const settings = serializeConfig(config);
  const dest = normalizePincode(destinationPincode);

  if (!settings.enabled) {
    return {
      ok: true,
      amount: 0,
      distanceKm: 0,
      freeApplied: false,
      disabled: true,
      destinationPincode: dest,
      originPincode: settings.originPincode,
      message: 'Shipping charges are currently waived.',
    };
  }

  if (!isValidIndianPincode(dest)) {
    return {
      ok: false,
      amount: 0,
      distanceKm: null,
      freeApplied: false,
      destinationPincode: dest,
      originPincode: settings.originPincode,
      message: 'Enter a valid 6-digit Indian pincode.',
    };
  }

  const freeMin = settings.freeShippingMin;
  if (freeMin > 0 && Number(orderSubtotal) >= freeMin) {
    return {
      ok: true,
      amount: 0,
      distanceKm: null,
      freeApplied: true,
      destinationPincode: dest,
      originPincode: settings.originPincode,
      message: `Free shipping on orders ₹${freeMin.toLocaleString('en-IN')}+`,
    };
  }

  if (dest === settings.originPincode) {
    const { charge, slab } = chargeForDistance(0, settings.slabs);
    return {
      ok: true,
      amount: charge,
      distanceKm: 0,
      freeApplied: false,
      destinationPincode: dest,
      originPincode: settings.originPincode,
      slab,
      message: charge === 0 ? 'Free local delivery' : `Local delivery · ₹${charge}`,
    };
  }

  const [originGeo, destGeo] = await Promise.all([
    geocodePincode(settings.originPincode),
    geocodePincode(dest),
  ]);

  if (!originGeo || !destGeo) {
    const { charge, slab } = chargeForDistance(Number.POSITIVE_INFINITY, settings.slabs);
    return {
      ok: true,
      amount: charge,
      distanceKm: null,
      freeApplied: false,
      destinationPincode: dest,
      originPincode: settings.originPincode,
      slab,
      approximate: true,
      message: `Delivery charge ₹${charge} (distance estimate unavailable)`,
    };
  }

  const distanceKm = Math.round(haversineKm(originGeo.lat, originGeo.lng, destGeo.lat, destGeo.lng) * 10) / 10;
  const { charge, slab } = chargeForDistance(distanceKm, settings.slabs);

  return {
    ok: true,
    amount: charge,
    distanceKm,
    freeApplied: false,
    destinationPincode: dest,
    originPincode: settings.originPincode,
    slab,
    message:
      charge === 0
        ? `Free delivery · ~${distanceKm} km`
        : `~${distanceKm} km · ₹${charge}`,
  };
};
