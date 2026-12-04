/** Client-side delivery quote (same slabs as admin Settings). */

export const DEFAULT_SHIPPING = {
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

const PIN_PREFIX_COORDS = {
  110: [28.6139, 77.209],
  121: [28.4089, 77.3178],
  122: [28.4595, 77.0266],
  141: [30.901, 75.8573],
  160: [30.7333, 76.7794],
  201: [28.6692, 77.4538],
  226: [26.8467, 80.9462],
  302: [26.9124, 75.7873],
  380: [23.0225, 72.5714],
  400: [19.076, 72.8777],
  411: [18.5204, 73.8567],
  440: [21.1458, 79.0882],
  500: [17.385, 78.4867],
  530: [17.6868, 83.2185],
  560: [12.9716, 77.5946],
  570: [12.2958, 76.6394],
  600: [13.0827, 80.2707],
  601: [12.9165, 80.144],
  602: [13.083, 80.17],
  603: [12.83, 80.05],
  620: [10.7905, 78.7047],
  625: [9.9252, 78.1198],
  641: [11.0168, 76.9558],
  642: [10.36, 77.0],
  643: [11.41, 76.7],
  682: [9.9312, 76.2673],
  700: [22.5726, 88.3639],
  751: [20.2961, 85.8245],
  781: [26.1445, 91.7362],
  800: [25.5941, 85.1376],
  833: [22.8046, 86.2029],
};

const geoCache = new Map();

export const normalizePincode = (value) => String(value || '').replace(/\D/g, '').slice(0, 6);

export const isValidIndianPincode = (value) => /^\d{6}$/.test(normalizePincode(value));

const haversineKm = (lat1, lon1, lat2, lon2) => {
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
  const coords = PIN_PREFIX_COORDS[pincode.slice(0, 3)];
  if (!coords) return null;
  return { lat: coords[0], lng: coords[1] };
};

const fetchZippopotam = async (pincode) => {
  try {
    const res = await fetch(`https://api.zippopotam.us/in/${pincode}`);
    if (!res.ok) return null;
    const data = await res.json();
    const place = data?.places?.[0];
    const lat = Number(place?.latitude);
    const lng = Number(place?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
};

const geocode = async (pincode) => {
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

  if (!cleaned.length) return DEFAULT_SHIPPING.slabs.map((s) => ({ ...s }));
  if (!cleaned.some((s) => s.maxKm === null)) {
    cleaned.push({ maxKm: null, charge: cleaned[cleaned.length - 1].charge });
  }
  return cleaned;
};

const chargeForDistance = (distanceKm, slabs) => {
  const list = normalizeSlabs(slabs);
  const distance = Number(distanceKm);
  if (!Number.isFinite(distance) || distance < 0) {
    const fallback = list.find((s) => s.maxKm === null) || list[list.length - 1];
    return fallback.charge;
  }
  for (const slab of list) {
    if (slab.maxKm === null || distance <= slab.maxKm) return slab.charge;
  }
  return list[list.length - 1].charge;
};

/**
 * Quote delivery from store settings + destination pincode.
 */
export const quoteLocalShipping = async (settings, destinationPincode, orderSubtotal = 0) => {
  const cfg = {
    ...DEFAULT_SHIPPING,
    ...(settings || {}),
    slabs: normalizeSlabs(settings?.slabs || DEFAULT_SHIPPING.slabs),
  };
  const dest = normalizePincode(destinationPincode);
  const origin = normalizePincode(cfg.originPincode) || DEFAULT_SHIPPING.originPincode;

  if (cfg.enabled === false) {
    return {
      ok: true,
      amount: 0,
      distanceKm: 0,
      freeApplied: false,
      message: 'Shipping charges are currently waived.',
      pincode: dest,
    };
  }

  if (!isValidIndianPincode(dest)) {
    return {
      ok: false,
      amount: 0,
      distanceKm: null,
      freeApplied: false,
      message: 'Enter a valid 6-digit Indian pincode.',
      pincode: dest,
      error: 'Invalid pincode',
    };
  }

  const freeMin = Math.max(0, Number(cfg.freeShippingMin) || 0);
  if (freeMin > 0 && Number(orderSubtotal) >= freeMin) {
    return {
      ok: true,
      amount: 0,
      distanceKm: null,
      freeApplied: true,
      message: `Free shipping on orders ₹${freeMin.toLocaleString('en-IN')}+`,
      pincode: dest,
    };
  }

  if (dest === origin) {
    const amount = chargeForDistance(0, cfg.slabs);
    return {
      ok: true,
      amount,
      distanceKm: 0,
      freeApplied: false,
      message: amount === 0 ? 'Free local delivery' : `Local delivery · ₹${amount}`,
      pincode: dest,
    };
  }

  const [originGeo, destGeo] = await Promise.all([geocode(origin), geocode(dest)]);
  if (!originGeo || !destGeo) {
    const amount = chargeForDistance(Number.POSITIVE_INFINITY, cfg.slabs);
    return {
      ok: true,
      amount,
      distanceKm: null,
      freeApplied: false,
      message: `Delivery charge ₹${amount}`,
      pincode: dest,
    };
  }

  const distanceKm =
    Math.round(haversineKm(originGeo.lat, originGeo.lng, destGeo.lat, destGeo.lng) * 10) / 10;
  const amount = chargeForDistance(distanceKm, cfg.slabs);

  return {
    ok: true,
    amount,
    distanceKm,
    freeApplied: false,
    message: amount === 0 ? `Free delivery · ~${distanceKm} km` : `~${distanceKm} km · ₹${amount}`,
    pincode: dest,
  };
};
