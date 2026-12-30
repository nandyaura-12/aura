/**
 * Store settings validation tests. No Mongo / Atlas writes.
 */
import {
  DEFAULT_STORE_SETTINGS,
  serializeStoreSettings,
  validateStoreSettings,
} from '../utils/storeSettings.js';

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

console.log('=== Store settings validation ===');

const valid = validateStoreSettings({
  bannerEnabled: false,
  bannerText: 'Festive offer',
  useCustomBanner: true,
  contactEmail: 'Store@NandysAura.com',
  festivalDelayMs: 800,
  festivalShowAgain: 'forever',
});
assert(valid.ok, 'accepts a valid payload');
assert(valid.settings.bannerEnabled === false, 'keeps banner disabled');
assert(valid.settings.contactEmail === 'store@nandysaura.com', 'normalizes contact email');
assert(valid.settings.festivalShowAgain === 'forever', 'keeps forever hide option');

const badEmail = validateStoreSettings({ contactEmail: 'not-an-email' });
assert(!badEmail.ok, 'rejects invalid contact email');

const badDelay = validateStoreSettings({ festivalDelayMs: -5 });
assert(!badDelay.ok, 'rejects negative festival delay');

const badHide = validateStoreSettings({ festivalShowAgain: 'device' });
assert(!badHide.ok, 'rejects unknown festival hide option');

const badUrl = validateStoreSettings({ socialInstagram: 'instagram.com' });
assert(!badUrl.ok, 'rejects social URL without http(s)');

const longBanner = validateStoreSettings({ bannerText: 'x'.repeat(201) });
assert(!longBanner.ok, 'rejects oversized banner text');

const serialized = serializeStoreSettings({});
assert(serialized.bannerText === DEFAULT_STORE_SETTINGS.bannerText, 'serializes defaults');
assert(serialized.bannerEnabled === true, 'defaults banner to enabled');
assert(serialized.festivalShowAgain === 'session', 'defaults hide option to session');

const disabledBanner = serializeStoreSettings({ bannerEnabled: false });
assert(disabledBanner.bannerEnabled === false, 'serializes a disabled banner');

console.log(`\nResult: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
