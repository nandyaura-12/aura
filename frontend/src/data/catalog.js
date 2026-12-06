import { jewellery } from './images';
import { mediaUrl } from '../services/api';
import { PRODUCT_DELIVERY_LINES } from './storePolicies';

const fallbackGallery = [jewellery.img21, jewellery.img07, jewellery.img12, jewellery.img20];

export const formatInr = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN')}`;

/** Canonical storefront product URL (slug preferred). */
export const productPath = (product) => {
  const key = product?.slug || product?.id || product?._id;
  return key ? `/product/${key}` : '/collections';
};

export const toStoreProduct = (product) => {
  const listPrice = Number(product.price) || 0;
  const salePrice = Number(product.discountPrice) || 0;
  const onSale = salePrice > 0 && salePrice < listPrice;
  const unitPrice = onSale ? salePrice : listPrice;
  const images = (product.images || []).filter(Boolean).map(mediaUrl);

  return {
    id: product.slug || product._id,
    slug: product.slug || '',
    title: product.name,
    originalPrice: onSale ? formatInr(listPrice) : '',
    price: formatInr(unitPrice),
    listPrice,
    unitPrice,
    // UI-only placeholders — not backed by a review collection; never use in AggregateRating schema.
    rating: product.rating || null,
    reviewsCount: Number(product.reviewsCount) || 0,
    onSale,
    isFeatured: Boolean(product.isFeatured),
    description: product.description || '',
    status: product.status || 'Active',
    styles: [],
    images: images.length ? images : [fallbackGallery[0]],
    stock: Number(product.stock) || 0,
    sku: product.sku || '',
    createdAt: product.createdAt || null,
    specs: {
      category: product.category || '',
      purity: product.purity || '',
      weightGrams: Number(product.weightGrams) || 0,
      makingCharge: Number(product.makingCharge) || 0,
      ringType: product.ringType || '',
      offerTag: product.offerTag || '',
    },
    details: {
      description: product.description || '',
      sizeAndMaterial: [
        product.ringType ? `Ring type: ${product.ringType}` : '',
        product.purity || (String(product.category || '').toLowerCase() === 'rings' ? '' : 'Antique matte finish on brass alloy'),
        product.weightGrams ? `Approx. weight ${product.weightGrams} g` : '',
        'Hand-finished nakshi detailing',
        product.category,
        product.sku ? `SKU ${product.sku}` : '',
      ].filter(Boolean),
      shippingAndReturns: [...PRODUCT_DELIVERY_LINES],

    },
  };
};
