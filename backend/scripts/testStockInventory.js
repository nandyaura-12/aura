/**
 * Phase 1A stock inventory self-test (local / test DB only).
 *
 * Usage:
 *   node scripts/testStockInventory.js
 *
 * Prefers MONGO_URI_TEST, else local mongodb://127.0.0.1:27017/aura_stock_test.
 * Refuses Atlas / remote URIs from MONGO_URI so production stock is never touched.
 * Creates temporary products prefixed TEST-STOCK-*, then deletes them.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import {
  aggregateStockLines,
  releaseStock,
  reserveStock,
  resolveStockLines,
} from '../utils/stockInventory.js';

dotenv.config();

// Never run against Atlas / production from this script.
const envUri = process.env.MONGO_URI_TEST || process.env.MONGO_URI || '';
const looksRemote = /mongodb\.net|atlas|amazonaws|digitalocean|azure/i.test(envUri);
const uri = process.env.MONGO_URI_TEST || (!looksRemote && envUri) || 'mongodb://127.0.0.1:27017/aura_stock_test';

const PREFIX = `TEST-STOCK-${Date.now()}-`;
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

const makeProduct = async (suffix, stock) =>
  Product.create({
    name: `${PREFIX}${suffix}`,
    slug: `${PREFIX}${suffix}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    description: 'Phase 1A stock test product — safe to delete',
    category: 'Earrings',
    price: 999,
    stock,
    sku: `${PREFIX}${suffix}`.slice(0, 40),
    status: stock > 0 ? 'Active' : 'Out of Stock',
  });

const cleanup = async (ids) => {
  await Product.deleteMany({ _id: { $in: ids } });
};

async function main() {
  console.log(`Connecting ${uri.replace(/\/\/.*@/, '//***@')} …`);
  if (/mongodb\.net|atlas/i.test(uri)) {
    throw new Error('Refusing to run stock tests against a remote Atlas URI.');
  }
  await mongoose.connect(uri);
  console.log('MongoDB connected\n');

  const ids = [];

  try {
    console.log('1) Single product reserve');
    const a = await makeProduct('A', 5);
    ids.push(a._id);
    await reserveStock([{ productId: String(a._id), quantity: 2, productName: a.name }]);
    const a1 = await Product.findById(a._id);
    assert(a1.stock === 3, 'stock 5→3 after reserve 2');

    console.log('2) Multi-qty + multi-product');
    const b = await makeProduct('B', 4);
    ids.push(b._id);
    await reserveStock([
      { productId: String(a._id), quantity: 1, productName: a.name },
      { productId: String(b._id), quantity: 3, productName: b.name },
    ]);
    const a2 = await Product.findById(a._id);
    const b2 = await Product.findById(b._id);
    assert(a2.stock === 2, 'A stock 3→2');
    assert(b2.stock === 1, 'B stock 4→1');

    console.log('3) Over-request rejected + no partial write');
    const before = (await Product.findById(b._id)).stock;
    let blocked = false;
    try {
      await reserveStock([{ productId: String(b._id), quantity: 99, productName: b.name }]);
    } catch {
      blocked = true;
    }
    assert(blocked, 'over-request throws');
    assert((await Product.findById(b._id)).stock === before, 'stock unchanged after reject');

    console.log('4) Concurrent last-item race (only one wins)');
    const c = await makeProduct('C', 1);
    ids.push(c._id);
    const results = await Promise.allSettled([
      reserveStock([{ productId: String(c._id), quantity: 1, productName: c.name }]),
      reserveStock([{ productId: String(c._id), quantity: 1, productName: c.name }]),
    ]);
    const wins = results.filter((r) => r.status === 'fulfilled').length;
    const losses = results.filter((r) => r.status === 'rejected').length;
    assert(wins === 1 && losses === 1, `concurrent last unit: wins=${wins} losses=${losses}`);
    const cAfter = await Product.findById(c._id);
    assert(cAfter.stock === 0, 'C stock is 0');
    assert(cAfter.status === 'Out of Stock', 'C marked Out of Stock');

    console.log('5) Release restores stock + Active status');
    await releaseStock([{ productId: String(c._id), quantity: 1 }]);
    const cRestored = await Product.findById(c._id);
    assert(cRestored.stock === 1, 'C stock restored to 1');
    assert(cRestored.status === 'Active', 'C Active again');

    console.log('6) Slug-based productId (storefront cart id)');
    const d = await makeProduct('D', 2);
    ids.push(d._id);
    await reserveStock([{ productId: d.slug, quantity: 1, productName: d.name }]);
    assert((await Product.findById(d._id)).stock === 1, 'reserve by slug works');

    console.log('7) Aggregate duplicate lines');
    const agg = aggregateStockLines([
      { productId: 'x', quantity: 2 },
      { productId: 'x', quantity: 3 },
    ]);
    assert(agg.length === 1 && agg[0].quantity === 5, 'duplicate lines merged to qty 5');

    console.log('8) resolveStockLines reports shortage');
    const resolved = await resolveStockLines([{ productId: String(d._id), quantity: 50 }]);
    assert(resolved.errors.length === 1, 'shortage error reported');

    console.log('9) Multi-line rollback when second product fails');
    const e = await makeProduct('E', 5);
    const f = await makeProduct('F', 0);
    ids.push(e._id, f._id);
    const eBefore = 5;
    let rolled = false;
    try {
      await reserveStock([
        { productId: String(e._id), quantity: 2, productName: e.name },
        { productId: String(f._id), quantity: 1, productName: f.name },
      ]);
    } catch {
      rolled = true;
    }
    assert(rolled, 'multi-line failure throws');
    assert((await Product.findById(e._id)).stock === eBefore, 'E rolled back to 5');

    console.log('10) Admin-style manual stock edit still works');
    const g = await makeProduct('G', 8);
    ids.push(g._id);
    g.stock = 20;
    await g.save();
    assert((await Product.findById(g._id)).stock === 20, 'manual stock update persists');
  } finally {
    await cleanup(ids);
    await mongoose.disconnect();
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
