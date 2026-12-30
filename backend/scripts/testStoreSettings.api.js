/**
 * Local API tests for /api/store-settings.
 * Refuses to run unless MONGO_URI database is aura_admin_dev.
 * Restores the previous settings document after the save check.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

const API = process.env.STORE_SETTINGS_TEST_API || 'http://localhost:5000';
let passed = 0;
let failed = 0;
const assert = (cond, label) => {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
  }
};

const dbNameFromUri = (uri = '') => {
  try {
    const normalized = uri.replace(/^mongodb\+srv/i, 'https').replace(/^mongodb/i, 'http');
    return decodeURIComponent(new URL(normalized).pathname.replace(/^\//, '').split('/')[0] || '');
  } catch {
    return '';
  }
};

const request = async (path, options = {}) => {
  const res = await fetch(`${API}${path}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
};

const database = dbNameFromUri(process.env.MONGO_URI || '');
if (database !== 'aura_admin_dev') {
  console.error(`Refusing to run: connected database is "${database || 'unknown'}", expected aura_admin_dev.`);
  process.exit(1);
}

console.log('=== Store settings API ===');
console.log(`database=${database}`);

await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 20000 });
assert(mongoose.connection.name === 'aura_admin_dev', 'mongoose connected to aura_admin_dev');
assert(mongoose.connection.readyState === 1, 'mongoose readyState is 1');

const original = await mongoose.connection.db.collection('storesettings').findOne({ key: 'default' });
const originalShipping = await request('/api/shipping/config');
assert(originalShipping.status === 200, 'public GET shipping config returns 200');

let token = '';
const restoreDevData = async () => {
  if (original) {
    const { _id, ...rest } = original;
    await mongoose.connection.db.collection('storesettings').replaceOne({ key: 'default' }, rest, { upsert: true });
  } else {
    await mongoose.connection.db.collection('storesettings').deleteOne({ key: 'default' });
  }
  if (originalShipping.json && token) {
    await request('/api/shipping/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Admin-Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        enabled: originalShipping.json.enabled !== false,
        originPincode: originalShipping.json.originPincode,
        originLabel: originalShipping.json.originLabel,
        freeShippingMin: originalShipping.json.freeShippingMin,
        slabs: originalShipping.json.slabs,
      }),
    });
  }
};

try {

const unauth = await request('/api/store-settings', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ bannerText: 'should-not-save' }),
});
assert(unauth.status === 401, 'PUT without admin auth returns 401');

const unauthShipping = await request('/api/shipping/config', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    enabled: true,
    originPincode: '600001',
    originLabel: 'should-not-save',
    freeShippingMin: 0,
    slabs: [{ maxKm: null, charge: 1 }],
  }),
});
assert(unauthShipping.status === 401, 'shipping PUT without admin auth returns 401');

const login = await request('/api/admin/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  }),
});
assert(login.status === 200 && login.json?.token, 'admin login succeeds on local API');
token = login.json?.token || '';
const authHeaders = {
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
  'X-Admin-Authorization': `Bearer ${token}`,
};

const invalid = await request('/api/store-settings', {
  method: 'PUT',
  headers: authHeaders,
  body: JSON.stringify({ contactEmail: 'bad-email' }),
});
assert(invalid.status === 400, 'PUT with invalid email returns 400');

const marker = `DEV store settings ${Date.now()}`;
const saved = await request('/api/store-settings', {
  method: 'PUT',
  headers: authHeaders,
  body: JSON.stringify({
    bannerEnabled: false,
    bannerText: marker,
    useCustomBanner: true,
    contactEmail: 'nandys.aura@gmail.com',
    contactAddress: 'Chennai, Tamil Nadu',
    festivalEnabled: true,
    festivalDelayMs: 1200,
    festivalShowAgain: 'session',
  }),
});
assert(saved.status === 200, 'authenticated PUT returns 200');
assert(saved.json?.bannerText === marker, 'PUT response contains saved banner text');
assert(saved.json?.bannerEnabled === false, 'PUT response contains disabled banner');

const loaded = await request('/api/store-settings');
assert(loaded.status === 200, 'public GET returns 200');
assert(loaded.json?.bannerText === marker, 'GET returns the saved banner text');
assert(loaded.json?.useCustomBanner === true, 'GET returns saved custom banner flag');
assert(loaded.json?.bannerEnabled === false, 'GET returns saved bannerEnabled flag');

const dbDoc = await mongoose.connection.db.collection('storesettings').findOne({ key: 'default' });
assert(dbDoc?.bannerText === marker, 'aura_admin_dev storesettings contains saved banner text');
assert(dbDoc?.bannerEnabled === false, 'aura_admin_dev storesettings contains disabled banner');

const shippingMarker = `DEV shipping ${Date.now()}`;
const savedShipping = await request('/api/shipping/config', {
  method: 'PUT',
  headers: authHeaders,
  body: JSON.stringify({
    enabled: originalShipping.json?.enabled !== false,
    originPincode: originalShipping.json?.originPincode || '600001',
    originLabel: shippingMarker,
    freeShippingMin: originalShipping.json?.freeShippingMin ?? 0,
    slabs: originalShipping.json?.slabs || [{ maxKm: null, charge: 249 }],
  }),
});
assert(savedShipping.status === 200, 'authenticated shipping PUT returns 200');
assert(savedShipping.json?.originLabel === shippingMarker, 'shipping PUT response contains saved origin label');

const loadedShipping = await request('/api/shipping/config');
assert(loadedShipping.json?.originLabel === shippingMarker, 'GET shipping config returns saved origin label');

const shippingDoc = await mongoose.connection.db.collection('shippingconfigs').findOne({ key: 'default' });
assert(shippingDoc?.originLabel === shippingMarker, 'aura_admin_dev shippingconfigs contains saved origin label');

await restoreDevData();

const restored = await request('/api/store-settings');
assert(
  original ? restored.json?.bannerText === original.bannerText : restored.json?.bannerText !== marker,
  'original store settings restored after the test'
);

if (originalShipping.json) {
  const restoredShipping = await request('/api/shipping/config');
  assert(
    restoredShipping.json?.originLabel === originalShipping.json.originLabel,
    'restored shipping origin label matches the original'
  );
}
} catch (error) {
  failed += 1;
  console.error(`  FAIL  ${error.message}`);
  await restoreDevData();
}

await mongoose.disconnect();

console.log(`\nResult: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
