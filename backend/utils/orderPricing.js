import Product from '../models/Product.js';
import { canonicalizeItemProductIds, validateOrderItemQuantities } from './stockInventory.js';

/**
 * Resolve cart lines against live catalogue prices — never trust client unit prices.
 */
export const resolvePricedOrderItems = async (rawItems = []) => {
  const validated = validateOrderItemQuantities(rawItems).map((item) => ({
    productId: String(item.productId || item.id || ''),
    productName: String(item.productName || item.title || '').trim(),
    quantity: item.quantity,
    image: item.image || '',
  }));

  const canonical = await canonicalizeItemProductIds(validated);
  const priced = [];

  for (const item of canonical) {
    const product = await Product.findById(item.productId);
    if (!product) {
      const err = new Error(`Product not found: ${item.productName || item.productId}`);
      err.status = 400;
      throw err;
    }
    if (product.status === 'Draft') {
      const err = new Error(`"${product.name}" is not available for purchase.`);
      err.status = 400;
      throw err;
    }

    const list = Number(product.price) || 0;
    const discount = Number(product.discountPrice) || 0;
    const unit =
      discount > 0 && discount < list ? discount : list;
    if (!(unit > 0)) {
      const err = new Error(`"${product.name}" has an invalid catalogue price.`);
      err.status = 400;
      throw err;
    }

    priced.push({
      productId: String(product._id),
      productName: product.name,
      quantity: item.quantity,
      price: unit,
      image: item.image || product.images?.[0] || '',
    });
  }

  return priced;
};
