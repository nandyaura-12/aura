/**
 * Import new jewellery products (photos + details) into an existing Nandys Aura API.
 *
 *   node scripts/importProducts.js                  -> DRY RUN (reads only, writes nothing)
 *   node scripts/importProducts.js --apply          -> uploads images and creates the products
 *
 * Options
 *   --api <url>                  API base URL (default: env API_URL or https://api.nandysaura.com)
 *   --images <dir>               Folder that holds the photos (default: env IMPORT_IMAGES_DIR,
 *                                then ./import-images next to this script's backend folder)
 *   --create-missing-categories  Create "Hand Chains" / "Rings" if the target API doesn't have them yet
 *
 * Safety
 *   - Existing products are NEVER edited. A manifest entry whose name or SKU already exists is skipped,
 *     so the script is safe to re-run.
 *   - Identical photo files are detected by hash and uploaded once only.
 *   - Needs Node 18+ (built-in fetch / FormData / Blob).
 *
 * Edit prices / stock / descriptions in importProducts.manifest.js before using --apply.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NEW_PRODUCTS, SKIPPED_IMAGES, CREATABLE_CATEGORIES } from './importProducts.manifest.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

const APPLY = flag('--apply');
const CREATE_CATEGORIES = flag('--create-missing-categories');
const API = (option('--api') || process.env.API_URL || 'https://api.nandysaura.com').replace(/\/$/, '');
const IMAGES_DIR = path.resolve(
  option('--images') || process.env.IMPORT_IMAGES_DIR || path.join(__dirname, '..', 'import-images')
);

const norm = (s) => String(s || '').trim().toLowerCase();

const api = async (method, route, body, isForm = false) => {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${method} ${route} -> ${res.status} ${data?.message || text.slice(0, 200)}`);
  }
  return data;
};

const listFrom = (data) => (Array.isArray(data) ? data : data?.products || data?.categories || data?.data || []);

const filesInDir = () => {
  if (!fs.existsSync(IMAGES_DIR)) {
    throw new Error(
      `Images folder not found: ${IMAGES_DIR}\nCopy the photos there or pass --images <folder>.`
    );
  }
  return fs.readdirSync(IMAGES_DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
};

// Manifest prefixes look like "IMG-20260917-WA0069-" / "IMG-20260916-WA0040_1_-" (a trailing "-"
// where a random id used to follow). Match the file name without extension, treating "(1)" as "_1_",
// so both "IMG-20260917-WA0069.jpg" and "IMG-20260917-WA0069-<id>.jpg" resolve.
const stemOf = (file) =>
  path.basename(file, path.extname(file)).replace(/[()]/g, '_');

const resolvePrefix = (files, prefix) => {
  const wanted = prefix.replace(/-$/, '');
  const hits = files.filter((f) => {
    const stem = stemOf(f);
    return stem === wanted || stem.startsWith(`${wanted}-`);
  });
  if (hits.length !== 1) {
    throw new Error(`Image prefix "${prefix}" matched ${hits.length} files in ${IMAGES_DIR}`);
  }
  return hits[0];
};

const sha1 = (file) => crypto.createHash('sha1').update(fs.readFileSync(path.join(IMAGES_DIR, file))).digest('hex');

const uploadImage = async (file) => {
  const buf = await fs.promises.readFile(path.join(IMAGES_DIR, file));
  const ext = path.extname(file).toLowerCase();
  const type = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const form = new FormData();
  form.append('image', new Blob([buf], { type }), file);
  const data = await api('POST', '/api/upload', form, true);
  if (!data?.url) throw new Error(`Upload of ${file} returned no url`);
  return data.url;
};

const run = async () => {
  console.log(`API:    ${API}`);
  console.log(`Images: ${IMAGES_DIR}`);
  console.log(`Mode:   ${APPLY ? 'APPLY (writes to the API)' : 'DRY RUN (no changes)'}\n`);

  const files = filesInDir();

  // 1. Resolve + validate every image in the manifest (and make sure none repeats).
  const seenHash = new Map();
  const prepared = NEW_PRODUCTS.map((p) => {
    const resolved = p.images.map((prefix) => {
      const file = resolvePrefix(files, prefix);
      const hash = sha1(file);
      if (seenHash.has(hash)) {
        throw new Error(`Duplicate photo content: ${file} is identical to ${seenHash.get(hash)}`);
      }
      seenHash.set(hash, file);
      return file;
    });
    return { ...p, files: resolved };
  });
  const names = new Set();
  const skus = new Set();
  for (const p of prepared) {
    if (names.has(norm(p.name)) || skus.has(norm(p.sku))) throw new Error(`Manifest repeats "${p.name}" / ${p.sku}`);
    names.add(norm(p.name));
    skus.add(norm(p.sku));
  }

  // 2. Read what already exists on the target API.
  const existingProducts = listFrom(await api('GET', '/api/products'));
  const existingCategories = listFrom(await api('GET', '/api/categories'));
  const productNames = new Set(existingProducts.map((p) => norm(p.name)));
  const productSkus = new Set(existingProducts.map((p) => norm(p.sku)));
  const categoryByName = new Map(existingCategories.map((c) => [norm(c.name), c]));
  console.log(`Target already has ${existingProducts.length} products and ${existingCategories.length} categories.\n`);

  const summary = { created: [], skippedExisting: [], skippedNoCategory: [] };

  for (const p of prepared) {
    if (productNames.has(norm(p.name)) || productSkus.has(norm(p.sku))) {
      summary.skippedExisting.push(p.name);
      console.log(`= exists, skipped   ${p.name}`);
      continue;
    }

    let category = categoryByName.get(norm(p.category));
    if (!category) {
      const def = CREATABLE_CATEGORIES[p.category];
      if (!(def && CREATE_CATEGORIES)) {
        summary.skippedNoCategory.push(p.name);
        console.log(
          `! no category "${p.category}" on the API, skipped   ${p.name}` +
            (def ? '  (re-run with --create-missing-categories to create it)' : '')
        );
        continue;
      }
      console.log(`+ category "${p.category}" will be created`);
    }

    console.log(`+ ${APPLY ? 'creating' : 'would create'}  [${p.category}] ${p.name}  (${p.files.length} photo${p.files.length > 1 ? 's' : ''}, ₹${p.price})`);
    if (!APPLY) {
      summary.created.push(p.name);
      continue;
    }

    const urls = [];
    for (const file of p.files) urls.push(await uploadImage(file));

    if (!category) {
      const def = CREATABLE_CATEGORIES[p.category];
      category = await api('POST', '/api/categories', {
        name: p.category,
        description: def.description,
        menuName: def.menuName,
        image: urls[0],
        status: 'Active',
      });
      categoryByName.set(norm(p.category), category);
    }

    await api('POST', '/api/products', {
      name: p.name,
      description: p.description,
      category: p.category,
      price: p.price,
      discountPrice: 0,
      stock: p.stock,
      sku: p.sku,
      purity: 'Gold-tone alloy with crystal stones',
      images: urls,
      status: 'Active',
    });
    productNames.add(norm(p.name));
    productSkus.add(norm(p.sku));
    summary.created.push(p.name);
  }

  console.log('\n── Photos intentionally not imported ──');
  for (const s of SKIPPED_IMAGES) console.log(`- ${s.prefix}  ${s.reason}`);

  console.log('\n── Summary ──');
  console.log(`${APPLY ? 'Created' : 'Would create'}: ${summary.created.length}`);
  console.log(`Already existed (skipped): ${summary.skippedExisting.length}`);
  console.log(`Skipped, category missing: ${summary.skippedNoCategory.length}`);
  if (!APPLY) console.log('\nDry run only. Re-run with --apply to write.');
};

run().catch((err) => {
  console.error('\nImport failed:', err.message);
  process.exit(1);
});
