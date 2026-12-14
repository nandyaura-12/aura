// Client-side storefront search. Mirrors backend/controllers/productController.js so results
// are the same (and correct) even when the API in use still has the older, looser search.

// Words that describe "browse the shop" rather than a specific piece.
const FILLER_WORDS = new Set([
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

// field name -> weight (name matters most, description least)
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

const COMPACT_MIN_LENGTH = 5;

// "rings" -> "ring", "necklaces" -> "necklace"
const stemToken = (token) =>
  token.length > 3 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0, -1) : token;

export const tokenizeSearch = (value = '') =>
  String(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .filter((token) => !FILLER_WORDS.has(token))
    .map(stemToken);

const compactText = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Case-insensitive, multi-word, partial-match search over raw API products (name, category,
 * SKU, type, finish, description). Every keyword must match; ordered by relevance, then
 * original (newest-first) order.
 */
export const searchProducts = (products, search) => {
  const tokens = tokenizeSearch(search);
  if (!tokens.length) return products;

  // "ear ring" -> "earring" so split words still find one-word names.
  const joined = tokens.length > 1 ? tokens.join('') : '';

  const prepared = products.map((product) =>
    SEARCH_FIELDS.map(([key, weight]) => {
      const text = String(product[key] || '').toLowerCase();
      return { text, compact: compactText(text), weight };
    })
  );

  const scoreTokens = (fields, list) => {
    let score = 0;
    for (const token of list) {
      let best = 0;
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordStart = new RegExp(`(^|[^a-z0-9])${escaped}`);
      for (const { text, compact, weight } of fields) {
        if (!text) continue;
        const plain = text.includes(token);
        const squashed = token.length >= COMPACT_MIN_LENGTH && compact.includes(token);
        if (!plain && !squashed) continue;
        best = Math.max(best, weight * (plain && wordStart.test(text) ? 2 : 1));
      }
      if (!best) return 0;
      score += best;
    }
    return score;
  };

  const collect = (list) => {
    const scored = [];
    prepared.forEach((fields, index) => {
      const score = scoreTokens(fields, list);
      if (score > 0) scored.push({ product: products[index], score });
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.product);
  };

  if (joined) {
    const exact = collect([joined]);
    if (exact.length) return exact;
  }
  return collect(tokens);
};
