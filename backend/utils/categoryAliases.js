import Category from '../models/Category.js';
import Product from '../models/Product.js';

const NAME_ALIASES = {
  bangles: ['Bangles', 'Bangles & Bracelet', 'Bangles and Bracelet'],
  'bangles & bracelet': ['Bangles', 'Bangles & Bracelet', 'Bangles and Bracelet'],
  'bangles and bracelet': ['Bangles', 'Bangles & Bracelet', 'Bangles and Bracelet'],
};

const normalizeName = (value = '') => String(value || '').trim().toLowerCase();

export const categoryFilterNames = (categoryName = '') => {
  const requested = String(categoryName || '').trim();
  if (!requested || requested === 'All') return [];
  const aliases = NAME_ALIASES[normalizeName(requested)] || [requested];
  return [...new Set(aliases)];
};

export const currentCategoryNameForProduct = (productCategory = '', categories = []) => {
  const current = String(productCategory || '').trim();
  if (!current) return current;
  const exact = categories.find(
    (category) => normalizeName(category.name) === normalizeName(current)
  );
  if (exact) return exact.name;

  const aliasNames = categoryFilterNames(current);
  const matched = categories.find((category) =>
    aliasNames.some((alias) => normalizeName(alias) === normalizeName(category.name))
  );
  return matched?.name || current;
};

export const syncRenamedProductCategories = async () => {
  const categories = await Category.find({}).select('name').lean();
  let updated = 0;
  for (const category of categories) {
    const aliases = categoryFilterNames(category.name).filter(
      (name) => normalizeName(name) !== normalizeName(category.name)
    );
    if (!aliases.length) continue;
    const result = await Product.updateMany(
      { category: { $in: aliases } },
      { $set: { category: category.name } }
    );
    updated += result.modifiedCount || 0;
  }
  return updated;
};
