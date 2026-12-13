import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Faq from '../models/Faq.js';

const SUPPORT_EMAIL = 'nandys.aura@gmail.com';

export const DEFAULT_FAQS = [
  {
    question: 'What kind of jewellery does Nandys Aura sell?',
    answer:
      'Nandys Aura sells fashion and imitation jewellery — wearable necklaces, earrings, rings, bangles and related pieces. These are not solid gold, diamond or silver fine jewellery.',
  },
  {
    question: 'Does Nandys Aura have a showroom in Chennai?',
    answer:
      'Yes. Nandys Aura is based in Chennai, Tamil Nadu, and has a physical showroom where you can explore fashion jewellery. Contact us for visit guidance and order support.',
  },
  {
    question: 'Can I shop Nandys Aura jewellery online?',
    answer:
      'Yes. You can browse collections and buy fashion jewellery online at nandysaura.com, with shipping calculated by pincode at checkout.',
  },
  {
    question: 'How do I contact Nandys Aura for showroom or order help?',
    answer: `Email ${SUPPORT_EMAIL} or use the contact form. Phone support is listed on the Contact page. Our team can help with piece selection, sizing questions and order status.`,
  },
  {
    question: 'Are product finishes the same as real gold or silver?',
    answer:
      'No. Pieces are fashion / imitation jewellery with antique or fashion finishes on base materials as described on each product page. Product details show the listed finish and stock for that design.',
  },
];

/**
 * Storage
 *  - MongoDB (always, in production): FAQs are documents in the `faqs` collection, so they
 *    survive container rebuilds / redeploys. The default FAQs are inserted exactly once
 *    (tracked by a marker document) — deleting every FAQ does NOT bring the defaults back.
 *  - JSON file (local development only, when MongoDB is unreachable): backend/data/faqs.json.
 *    In production this fallback is disabled on purpose: a container's disk is wiped on
 *    every deploy and a file copy could drift from the database, so we answer 503 instead.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE_PATH = path.join(__dirname, '..', 'data', 'faqs.json');

const SEED_MARKER_KEY = 'faqs-default-seeded';
const metaSchema = new mongoose.Schema({ key: { type: String, unique: true } }, { collection: 'faqmeta' });
const FaqMeta = mongoose.models.FaqMeta || mongoose.model('FaqMeta', metaSchema);

const isProduction = () => process.env.NODE_ENV === 'production';
const mongoReady = () => mongoose.connection.readyState === 1;

const storageError = () => {
  const error = new Error('FAQ storage is temporarily unavailable. Please try again shortly.');
  error.status = 503;
  return error;
};

/** 'mongo' | 'file' — or throws 503 in production when the database is down. */
const pickBackend = () => {
  if (mongoReady()) return 'mongo';
  if (isProduction()) throw storageError();
  return 'file';
};

/* ---------------- MongoDB ---------------- */

let mongoSeedChecked = false;

const seedMongoOnce = async () => {
  if (mongoSeedChecked) return;
  const result = await FaqMeta.updateOne(
    { key: SEED_MARKER_KEY },
    { $setOnInsert: { key: SEED_MARKER_KEY } },
    { upsert: true }
  );
  // upsertedCount > 0 -> first time ever: add the defaults, but only into an empty collection.
  if (result.upsertedCount > 0 && (await Faq.countDocuments()) === 0) {
    try {
      await Faq.insertMany(
        DEFAULT_FAQS.map((item, index) => ({ ...item, status: 'Published', sortOrder: index }))
      );
    } catch (error) {
      await FaqMeta.deleteOne({ key: SEED_MARKER_KEY }).catch(() => {});
      throw error;
    }
  }
  mongoSeedChecked = true;
};

/* ---------------- JSON file (development fallback) ---------------- */

const seedFile = () =>
  DEFAULT_FAQS.map((item, index) => ({
    _id: crypto.randomUUID(),
    ...item,
    status: 'Published',
    sortOrder: index,
  }));

function writeFile(list) {
  const dir = path.dirname(FILE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FILE_PATH, JSON.stringify(list, null, 2), 'utf8');
}

const readFile = () => {
  try {
    if (fs.existsSync(FILE_PATH)) {
      const data = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch {
    /* fall through to defaults */
  }
  const seeded = seedFile();
  writeFile(seeded);
  return seeded;
};

const sorted = (list) =>
  [...list].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

/* ---------------- Public store API ---------------- */

export const listFaqs = async () => {
  if (pickBackend() === 'mongo') {
    await seedMongoOnce();
    return Faq.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  }
  return sorted(readFile());
};

export const createFaqItem = async ({ question, answer, status }) => {
  const nextStatus = status === 'Hidden' ? 'Hidden' : 'Published';
  if (pickBackend() === 'mongo') {
    await seedMongoOnce();
    const last = await Faq.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
    return Faq.create({
      question,
      answer,
      status: nextStatus,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    });
  }
  const list = readFile();
  const maxOrder = list.reduce((max, item) => Math.max(max, item.sortOrder ?? 0), -1);
  const item = {
    _id: crypto.randomUUID(),
    question,
    answer,
    status: nextStatus,
    sortOrder: maxOrder + 1,
  };
  writeFile([...list, item]);
  return item;
};

export const updateFaqItem = async (id, update) => {
  if (pickBackend() === 'mongo') {
    if (!mongoose.isValidObjectId(id)) return null;
    return Faq.findByIdAndUpdate(id, update, { new: true, runValidators: true });
  }
  const list = readFile();
  const index = list.findIndex((item) => item._id === id);
  if (index === -1) return null;
  list[index] = { ...list[index], ...update };
  writeFile(list);
  return list[index];
};

export const deleteFaqItem = async (id) => {
  if (pickBackend() === 'mongo') {
    if (!mongoose.isValidObjectId(id)) return null;
    return Faq.findByIdAndDelete(id);
  }
  const list = readFile();
  const next = list.filter((item) => item._id !== id);
  if (next.length === list.length) return null;
  writeFile(next);
  return true;
};

export const reorderFaqItems = async (ids) => {
  if (pickBackend() === 'mongo') {
    const valid = ids.filter((id) => mongoose.isValidObjectId(id));
    if (!valid.length) return;
    await Faq.bulkWrite(
      valid.map((id, index) => ({
        updateOne: { filter: { _id: id }, update: { $set: { sortOrder: index } } },
      }))
    );
    return;
  }
  const list = readFile();
  const position = new Map(ids.map((id, index) => [id, index]));
  const next = list.map((item) => ({
    ...item,
    sortOrder: position.has(item._id) ? position.get(item._id) : ids.length + (item.sortOrder ?? 0),
  }));
  writeFile(next);
};
