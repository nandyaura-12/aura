import mongoose from 'mongoose';
import Product from '../models/Product.js';

// Words that describe "browse the shop" rather than a specific piece. They are ignored
// when other keywords are present, so "Ring collection" behaves like "Ring".
const SEARCH_FILLER_WORDS = new Set([
  'collection',
  'collections',
  'jewellery',
  'jewelry',
  'jewel',
  'jewels',
  'online',
  'shop',
  'buy',
  'all',
  'the',
  'for',
  'and',
  'of',
  'in',
]);

// "rings" -> "ring", "necklaces" -> "necklace" (simple plural handling)
const stemToken = (token) =>
  token.length > 3 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0, -1) : token;

const tokenizeSearch = (value = '') => {
  const tokens = String(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean);
  const meaningful = tokens.filter((token) => !SEARCH_FILLER_WORDS.has(token));
  // Only filler words typed (e.g. "collection") -> no keyword filter, show everything.
  return meaningful.map(stemToken);
};

const SEARCH_FIELDS = [
  ['name', 4],
  ['category', 3],
  ['ringType', 2],
  ['sku', 2],
  ['offerTag', 1],
  ['purity', 1],
  ['slug', 1],
  ['description', 0.5],
];

/**
 * Case-insensitive, multi-word, partial-match search across product name, category
 * (collection) name, SKU, type, finish and description. Every keyword must match
 * somewhere on the product; results are ordered by relevance, then newest first.
 */
const COMPACT_MIN_LENGTH = 5;

const compactText = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');

const searchProducts = (products, search) => {
  const tokens = tokenizeSearch(search);
  if (!tokens.length) return products;

  // "ear ring" / "ear rings" -> "earring": lets split words find one-word names (Earrings)
  // and "temple ring" find "Temple Ring" style names regardless of spaces/hyphens.
  const joined = tokens.length > 1 ? tokens.join('') : '';

  const prepared = products.map((product) =>
    SEARCH_FIELDS.map(([key, weight]) => {
      const text = String(product[key] || '').toLowerCase();
      return { text, compact: compactText(text), weight };
    })
  );

  const scoreTokens = (fields, list, useCompact) => {
    let score = 0;
    for (const token of list) {
      let best = 0;
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordStart = new RegExp(`(^|[^a-z0-9])${escaped}`);
      for (const { text, compact, weight } of fields) {
        if (!text) continue;
        const plain = text.includes(token);
        const squashed = useCompact && token.length >= COMPACT_MIN_LENGTH && compact.includes(token);
        if (!plain && !squashed) continue;
        // Matching at the start of a word ranks above a match buried in a word.
        best = Math.max(best, weight * (plain && wordStart.test(text) ? 2 : 1));
      }
      if (!best) return 0;
      score += best;
    }
    return score;
  };

  const collect = (list, useCompact) => {
    const scored = [];
    prepared.forEach((fields, index) => {
      const score = scoreTokens(fields, list, useCompact);
      if (score > 0) scored.push({ product: products[index], score });
    });
    // Array.prototype.sort is stable, so equal scores keep the newest-first order.
    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.product);
  };

  if (joined) {
    const exact = collect([joined], true);
    if (exact.length) return exact;
  }
  return collect(tokens, true);
};

// @desc    Get all products with search & category filter
// @route   GET /api/products
export const getProducts = async (req, res) => {
  try {
    const { search, category } = req.query;
    const query = {};

    if (category && category !== 'All') {
      query.category = category;
    }

    const products = await Product.find(query).sort({ createdAt: -1 });
    const keyword = String(search || '').trim();
    res.json(keyword ? searchProducts(products, keyword) : products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single product by Mongo id or slug
// @route   GET /api/products/:id
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    let product = null;

    if (mongoose.isValidObjectId(id)) {
      product = await Product.findById(id);
    }
    if (!product) {
      product = await Product.findOne({ slug: id });
    }
    if (!product) return res.status(404).json({ message: 'Antique item not found' });
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create new product
// @route   POST /api/products
export const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      category,
      price,
      discountPrice,
      stock,
      sku,
      purity,
      weightGrams,
      makingCharge,
      ringType,
      images,
      offerTag,
      isFeatured,
      status,
    } = req.body;

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    const isRings = String(category || '').toLowerCase() === 'rings';

    const product = new Product({
      name,
      slug: slug + '-' + Date.now().toString().slice(-4),
      description,
      category,
      price: Number(price),
      discountPrice: Number(discountPrice) || 0,
      stock: Number(stock),
      sku: sku || `SKU-AQ-${Math.floor(1000 + Math.random() * 9000)}`,
      purity: isRings ? '' : purity || 'Antique Matte Finish (Brass Alloy)',
      weightGrams: isRings ? 0 : Number(weightGrams) || 0,
      makingCharge: Number(makingCharge) || 0,
      ringType: isRings ? String(ringType || '').trim() : '',
      images: images || [],
      offerTag: offerTag || '',
      isFeatured: Boolean(isFeatured),
      status: status || (Number(stock) > 0 ? 'Active' : 'Out of Stock'),
    });

    const savedProduct = await product.save();
    res.status(201).json(savedProduct);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update product
// @route   PUT /api/products/:id
export const updateProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Antique item not found' });

    Object.assign(product, req.body);
    if (req.body.name) {
      product.slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }
    const nextCategory = req.body.category ?? product.category;
    if (String(nextCategory || '').toLowerCase() === 'rings') {
      product.purity = '';
      product.weightGrams = 0;
      product.ringType = String(req.body.ringType ?? product.ringType ?? '').trim();
    } else if (req.body.category) {
      product.ringType = '';
    }

    const updatedProduct = await product.save();
    res.json(updatedProduct);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete product
// @route   DELETE /api/products/:id
export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Antique item not found' });

    await product.deleteOne();
    res.json({ message: 'Antique item deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
