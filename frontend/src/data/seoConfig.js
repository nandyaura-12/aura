/** Site-wide SEO / GEO constants for Nandys Aura (www.nandysaura.com). */

export const SITE_URL = 'https://www.nandysaura.com';
export const SITE_NAME = 'Nandys Aura';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/favicon.svg`;
export const SUPPORT_EMAIL = 'nandys.aura@gmail.com';

/** Verified locality only — no invented street, hours, or coordinates. */
export const BUSINESS = {
  name: SITE_NAME,
  legalName: 'Nandys Aura',
  description:
    'Nandys Aura is a fashion and imitation jewellery brand based in Chennai, Tamil Nadu, offering necklaces, earrings, rings, bangles and everyday pieces online and through a physical showroom in Chennai.',
  email: SUPPORT_EMAIL,
  telephone: '+91 44 4850 0321',
  addressLocality: 'Chennai',
  addressRegion: 'Tamil Nadu',
  addressCountry: 'IN',
  priceRange: '₹₹',
  sameAs: [],
};

export const absoluteUrl = (path = '/') => {
  if (!path) return SITE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
};

export const PAGE_SEO = {
  home: {
    title: 'Fashion Jewellery in Chennai | Imitation Jewellery Online | Nandys Aura',
    description:
      'Shop fashion and imitation jewellery online from Nandys Aura — necklaces, earrings, rings and bangles with a physical showroom in Chennai, Tamil Nadu.',
    path: '/',
    keywords: [
      'Fashion Jewellery in Chennai',
      'Imitation Jewellery',
      'Fashion Jewellery Online',
      'Nandys Aura',
    ],
  },
  collections: {
    title: 'Shop Fashion Jewellery Collections | Nandys Aura',
    description:
      'Browse Nandys Aura fashion jewellery collections — antique-inspired and everyday imitation pieces for women, available online and in Chennai.',
    path: '/collections',
    keywords: ['Fashion Jewellery Collections', 'Imitation Jewellery Online'],
  },
  bestsellers: {
    title: 'Best Selling Fashion Jewellery | Trending Jewellery | Nandys Aura',
    description:
      'Explore best-selling and trending fashion jewellery from Nandys Aura — customer favourites in imitation necklaces, earrings, rings and bangles.',
    path: '/bestsellers',
    keywords: ['Best Selling Fashion Jewellery', 'Trending Jewellery'],
  },
  about: {
    title: 'About Nandys Aura | Fashion & Imitation Jewellery Brand in Chennai',
    description:
      'Learn about Nandys Aura — a fashion and imitation jewellery brand with a Chennai showroom, crafting wearable everyday and festive pieces.',
    path: '/about',
    keywords: ['Nandys Aura', 'Fashion Jewellery Brand Chennai'],
  },
  contact: {
    title: 'Jewellery Shop in Chennai | Fashion Jewellery Store | Nandys Aura',
    description:
      'Visit or contact Nandys Aura — fashion and imitation jewellery shop in Chennai. Call, email or message for showroom help and order support.',
    path: '/contact',
    keywords: [
      'Jewellery Shop in Chennai',
      'Fashion Jewellery Store Chennai',
      'Imitation Jewellery Shop Chennai',
    ],
  },
  returns: {
    title: 'Shipping, Care & Terms | Nandys Aura',
    description:
      'Read Nandys Aura shipping, care and sales terms for fashion and imitation jewellery ordered online from Chennai.',
    path: '/returns-policy',
    keywords: ['Nandys Aura shipping', 'jewellery care'],
  },
  notFound: {
    title: 'Page Not Found | Nandys Aura',
    description: 'This page could not be found. Browse Nandys Aura fashion jewellery collections instead.',
    path: '/',
    noindex: true,
  },
};

/** Category slug → primary SEO focus (matches existing /shop/:slug routes). */
export const CATEGORY_SEO = {
  'everyday-essentials': {
    title: 'Minimalist Jewellery for Women | Minimal Jewellery | Nandys Aura',
    description:
      'Shop minimalist and everyday fashion jewellery for women from Nandys Aura — light imitation pieces made for daily wear.',
    h1: 'Minimal Jewellery for Everyday Wear',
    intro:
      'Clean, wearable imitation jewellery designed for daily polish — minimal necklaces, earrings and more for women who prefer quiet elegance.',
    keywords: ['Minimalist Jewellery', 'Minimal Jewellery for Women'],
  },
  earrings: {
    title: 'Fashion Earrings | Minimal & Daily Wear Earrings | Nandys Aura',
    description:
      'Shop fashion earrings online — minimal studs, daily-wear drops and statement imitation earrings from Nandys Aura, Chennai.',
    h1: 'Fashion Earrings',
    intro:
      'From minimal daily-wear earrings to festive drops — imitation earrings crafted for everyday polish and occasion looks.',
    keywords: ['Fashion Earrings', 'Minimal Earrings', 'Daily Wear Earrings'],
  },
  'necklace-sets': {
    title: 'Fashion Necklaces | Minimal Necklaces | Nandys Aura',
    description:
      'Shop fashion and minimal necklace sets from Nandys Aura — imitation necklaces for everyday and festive wear, online and in Chennai.',
    h1: 'Fashion Necklaces',
    intro:
      'Coordinated fashion necklace sets and minimal necklaces in imitation finishes — wearable for daily looks and celebrations.',
    keywords: ['Fashion Necklaces', 'Minimal Necklaces'],
  },
  'pendant-sets': {
    title: 'Pendant Sets | Fashion Pendant Necklaces | Nandys Aura',
    description:
      'Browse fashion pendant sets and imitation pendant necklaces from Nandys Aura — light pieces for everyday and festive styling.',
    h1: 'Pendant Sets',
    intro: 'Pendant necklaces and matching sets with floral and pearl detailing in fashion jewellery finishes.',
    keywords: ['Pendant Sets', 'Fashion Pendant Necklaces'],
  },
  rings: {
    title: 'Fashion Rings | Minimal Rings for Women | Nandys Aura',
    description:
      'Shop fashion and minimal rings for women from Nandys Aura — imitation rings for daily wear and statement looks.',
    h1: 'Fashion Rings for Women',
    intro: 'Everyday and statement imitation rings with refined finishes — minimal rings for women who like wearable polish.',
    keywords: ['Fashion Rings', 'Minimal Rings for Women'],
  },
  bangles: {
    title: 'Fashion Bracelets & Bangles | Daily Wear Bracelets | Nandys Aura',
    description:
      'Shop fashion bangles and daily-wear bracelet-style pieces from Nandys Aura — imitation wrist jewellery for everyday and festive looks.',
    h1: 'Fashion Bangles & Daily Wear Bracelets',
    intro:
      'Floral and statement bangles styled as fashion bracelets for daily wear and festive outfits — imitation jewellery from Chennai.',
    keywords: ['Fashion Bracelets', 'Daily Wear Bracelets', 'Fashion Bangles'],
  },
  'hand-chains': {
    title: 'Hand Chains | Fashion Hand Jewellery | Nandys Aura',
    description:
      'Shop fashion hand chains and hath-phool style imitation jewellery from Nandys Aura for festive and bridal looks.',
    h1: 'Hand Chains',
    intro: 'Delicate hand chains for festive styling — imitation fashion jewellery finished for celebration wear.',
    keywords: ['Hand Chains', 'Fashion Hand Jewellery'],
  },
  'festive-bridal-wear': {
    title: 'Festive & Bridal Fashion Jewellery | Nandys Aura',
    description:
      'Explore festive and bridal fashion jewellery from Nandys Aura — imitation statement pieces for weddings and celebrations.',
    h1: 'Festive & Bridal Wear',
    intro: 'Statement bridal and festive imitation jewellery for weddings and celebrations.',
    keywords: ['Festive Jewellery', 'Bridal Fashion Jewellery'],
  },
  'mens-collection': {
    title: "Men's Fashion Jewellery | Nandys Aura",
    description:
      "Shop men's fashion and imitation jewellery from Nandys Aura — subtle antique-inspired pieces styled for him.",
    h1: "Men's Collection",
    intro: 'Subtle antique-inspired imitation pieces styled for him.',
    keywords: ["Men's Fashion Jewellery"],
  },
};

export const FAQS = [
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
    answer:
      `Email ${SUPPORT_EMAIL} or use the contact form. Phone support is listed on the Contact page. Our team can help with piece selection, sizing questions and order status.`,
  },
  {
    question: 'Are product finishes the same as real gold or silver?',
    answer:
      'No. Pieces are fashion / imitation jewellery with antique or fashion finishes on base materials as described on each product page. Product details show the listed finish and stock for that design.',
  },
];

export const buildProductSeo = (product) => {
  const name = product?.title || product?.name || 'Fashion Jewellery';
  const category = product?.specs?.category || product?.category || 'Jewellery';
  const price = product?.price || '';
  const descriptionText = String(product?.description || '')
    .replace(/\s+/g, ' ')
    .trim();
  const shortDesc =
    descriptionText.slice(0, 140) ||
    `${name} — ${category} fashion jewellery from Nandys Aura, Chennai.`;
  const title = `${name} | ${category} | Buy Online | Nandys Aura`;
  const description = `${shortDesc}${price ? ` Price ${price}.` : ''} Shop imitation fashion jewellery online from Nandys Aura.`.slice(
    0,
    160
  );
  return { title, description };
};

export const organizationJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: BUSINESS.name,
  url: SITE_URL,
  email: BUSINESS.email,
  telephone: BUSINESS.telephone,
  logo: DEFAULT_OG_IMAGE,
  description: BUSINESS.description,
  address: {
    '@type': 'PostalAddress',
    addressLocality: BUSINESS.addressLocality,
    addressRegion: BUSINESS.addressRegion,
    addressCountry: BUSINESS.addressCountry,
  },
});

export const websiteJsonLd = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: SITE_NAME,
  url: SITE_URL,
  potentialAction: {
    '@type': 'SearchAction',
    target: `${SITE_URL}/collections?q={search_term_string}`,
    'query-input': 'required name=search_term_string',
  },
});

/**
 * JewelryStore / LocalBusiness — only verified fields.
 * Omits streetAddress, geo, and openingHours until the business confirms them.
 */
export const localBusinessJsonLd = (settings = {}) => {
  const telephone = String(settings.contactPhone || BUSINESS.telephone || '').trim();
  const email = String(settings.contactEmail || BUSINESS.email || '').trim();
  const data = {
    '@context': 'https://schema.org',
    '@type': ['JewelryStore', 'LocalBusiness'],
    name: BUSINESS.name,
    url: SITE_URL,
    description: BUSINESS.description,
    priceRange: BUSINESS.priceRange,
    address: {
      '@type': 'PostalAddress',
      addressLocality: BUSINESS.addressLocality,
      addressRegion: BUSINESS.addressRegion,
      addressCountry: BUSINESS.addressCountry,
    },
    areaServed: {
      '@type': 'City',
      name: 'Chennai',
    },
  };
  if (email) data.email = email;
  if (telephone) data.telephone = telephone;
  return data;
};

export const faqJsonLd = (faqs = FAQS) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.answer,
    },
  })),
});

export const breadcrumbJsonLd = (items = []) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.name,
    item: absoluteUrl(item.path),
  })),
});

/**
 * Product schema from real product fields only.
 * AggregateRating only when genuine review stats are passed (from /api/reviews).
 */
export const productJsonLd = (product, path, reviewStats = null) => {
  if (!product) return null;
  const listPrice = Number(product.listPrice ?? 0);
  const unitPrice = Number(product.unitPrice ?? 0);
  const price = unitPrice > 0 ? unitPrice : listPrice;
  const images = (product.images || []).filter(Boolean);
  const availability =
    Number(product.stock) > 0 && product.status !== 'Out of Stock'
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock';

  const offer = {
    '@type': 'Offer',
    url: absoluteUrl(path),
    priceCurrency: 'INR',
    price: Number(price || 0).toFixed(2),
    availability,
    itemCondition: 'https://schema.org/NewCondition',
    seller: {
      '@type': 'Organization',
      name: SITE_NAME,
    },
  };

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title || product.name,
    description: String(product.description || '').trim() || undefined,
    sku: product.sku || undefined,
    image: images.length ? images : undefined,
    brand: {
      '@type': 'Brand',
      name: SITE_NAME,
    },
    category: product.specs?.category || product.category || undefined,
    offers: offer,
  };

  if (product.specs?.purity) {
    data.material = product.specs.purity;
  }

  const count = Number(reviewStats?.count) || 0;
  const average = Number(reviewStats?.average) || 0;
  if (count > 0 && average > 0) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: average.toFixed(1),
      reviewCount: count,
      bestRating: '5',
      worstRating: '1',
    };
  }

  return data;
};
