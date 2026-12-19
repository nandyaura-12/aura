import { jewellery } from './images';

/** Shop-by-category list — matches Collections dropdown order. */
export const SHOP_CATEGORIES = [
  {
    name: 'Necklace Sets',
    slug: 'necklace-sets',
    group: 'type',
    description: 'Coordinated necklace and earring sets in antique and temple finishes.',
    image: jewellery.img21,
  },
  {
    name: 'Pendant Sets',
    slug: 'pendant-sets',
    group: 'type',
    description: 'Pendant necklaces and matching sets with floral and pearl detailing.',
    image: jewellery.img18,
  },
  {
    name: 'Earrings',
    slug: 'earrings',
    group: 'type',
    description: 'Pearl studs, ornate drops, jhumkas and pendant earring sets.',
    image: jewellery.img13,
  },
  {
    name: 'Bangles',
    slug: 'bangles',
    group: 'type',
    description: 'Floral gemstone bangles and statement emerald / ruby wrist pieces.',
    image: jewellery.img23,
  },
  {
    name: 'Rings',
    slug: 'rings',
    group: 'type',
    description: 'Everyday and statement rings with antique matte finishes.',
    image: jewellery.img16,
  },
  {
    name: 'Hand Chains',
    slug: 'hand-chains',
    group: 'type',
    description: 'Delicate hand chains and hath phools for festive looks.',
    image: jewellery.img10,
  },
  {
    name: 'Festive & Bridal Wear',
    slug: 'festive-bridal-wear',
    group: 'occasion',
    description: 'Statement bridal and festive pieces for weddings and celebrations.',
    image: jewellery.img07,
  },
  {
    name: 'Everyday Essentials',
    slug: 'everyday-essentials',
    group: 'occasion',
    description: 'Light, wearable pieces made for daily polish.',
    image: jewellery.img04,
  },
  {
    name: "Men's Collection",
    slug: 'mens-collection',
    group: 'occasion',
    description: 'Subtle antique pieces styled for him.',
    image: jewellery.img03,
  },
];

export const TYPE_CATEGORIES = SHOP_CATEGORIES.filter((c) => c.group === 'type');
export const OCCASION_CATEGORIES = SHOP_CATEGORIES.filter((c) => c.group === 'occasion');

/** Known occasion slugs — used when older DB rows have no menuName yet. */
export const OCCASION_SLUGS = new Set(OCCASION_CATEGORIES.map((c) => c.slug));

export const DEFAULT_MENU_NAMES = ['Shop by Category', 'Shop by Occasion'];

export const resolveCategoryMenuName = (category = {}) => {
  const named = String(category.menuName || '').trim();
  if (named) return named;
  if (category.group === 'occasion' || OCCASION_SLUGS.has(category.slug)) {
    return 'Shop by Occasion';
  }
  return 'Shop by Category';
};

/**
 * Group categories under free-text menu names for Collections nav.
 * Returns [{ menuName, categories }] in first-seen order.
 */
export const groupCategoriesByMenu = (categories = []) => {
  const order = [];
  const map = new Map();

  categories.forEach((category) => {
    const menuName = resolveCategoryMenuName(category);
    if (!map.has(menuName)) {
      map.set(menuName, []);
      order.push(menuName);
    }
    map.get(menuName).push(category);
  });

  return order.map((menuName) => ({
    menuName,
    categories: map.get(menuName),
  }));
};

/** @deprecated Prefer groupCategoriesByMenu — kept for older callers. */
export const splitNavCategories = (categories = []) => {
  const sections = groupCategoriesByMenu(categories);
  const type =
    sections.find((s) => s.menuName === 'Shop by Category')?.categories ||
    sections.filter((s) => s.menuName !== 'Shop by Occasion').flatMap((s) => s.categories);
  const occasion =
    sections.find((s) => s.menuName === 'Shop by Occasion')?.categories || [];
  return { type, occasion };
};

export const slugifyCategory = (name = '') =>
  String(name)
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/&/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');

/** Admin rename: Bangles → Bangles & Bracelet. Keep old /shop/bangles working. */
const CATEGORY_SLUG_ALIASES = {
  'bangles-and-bracelet': 'bangles',
  'bangles-bracelet': 'bangles',
};

const CATEGORY_NAME_ALIASES = {
  'bangles & bracelet': 'Bangles',
  'bangles and bracelet': 'Bangles',
};

export const resolveCategorySlug = (slug) => {
  const value = String(slug || '').trim();
  return CATEGORY_SLUG_ALIASES[value] || value;
};

export const getCategoryBySlug = (slug) => {
  const value = String(slug || '').trim();
  return (
    SHOP_CATEGORIES.find((c) => c.slug === value) ||
    SHOP_CATEGORIES.find((c) => c.slug === resolveCategorySlug(value)) ||
    null
  );
};

export const getCategoryByName = (name) => {
  const value = String(name || '').trim();
  const aliased = CATEGORY_NAME_ALIASES[value.toLowerCase()] || value;
  return (
    SHOP_CATEGORIES.find((c) => c.name.toLowerCase() === value.toLowerCase()) ||
    SHOP_CATEGORIES.find((c) => c.name.toLowerCase() === aliased.toLowerCase()) ||
    null
  );
};

export const categoryPath = (nameOrSlug) => {
  const raw = String(nameOrSlug || '').trim();
  const bySlug = getCategoryBySlug(raw);
  // Keep the live renamed slug in the URL so Collections → Bangles & Bracelet opens that page.
  if (CATEGORY_SLUG_ALIASES[raw]) return `/shop/${raw}`;
  if (bySlug && bySlug.slug === raw) return `/shop/${bySlug.slug}`;
  const byName = getCategoryByName(raw);
  if (byName) {
    const liveSlug = Object.keys(CATEGORY_SLUG_ALIASES).find(
      (alias) => CATEGORY_SLUG_ALIASES[alias] === byName.slug && alias.includes('and')
    );
    if (CATEGORY_NAME_ALIASES[raw.toLowerCase()] && liveSlug) return `/shop/${liveSlug}`;
    return `/shop/${byName.slug}`;
  }
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw)) return `/shop/${raw}`;
  return `/shop/${slugifyCategory(raw)}`;
};

const normalizeCategoryKey = (value = '') =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');

/** Match products still stored under the old category name after an admin rename. */
export const productBelongsToCategory = (productCategory, category) => {
  if (!category) return false;
  const productName = String(productCategory || '').trim();
  if (!productName) return false;
  if (productName.toLowerCase() === String(category.name || '').trim().toLowerCase()) return true;

  const productKey = normalizeCategoryKey(productName);
  const categoryKey = normalizeCategoryKey(category.name);
  const categorySlug = normalizeCategoryKey(category.slug);
  if (productKey && (productKey === categoryKey || productKey === categorySlug)) return true;

  const fallback =
    getCategoryBySlug(category.slug) ||
    getCategoryByName(category.name) ||
    null;
  if (fallback && productName.toLowerCase() === fallback.name.toLowerCase()) return true;
  return false;
};
