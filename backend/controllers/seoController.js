import Product from '../models/Product.js';
import Category from '../models/Category.js';

const SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://www.nandysaura.com').replace(
  /\/$/,
  ''
);

const STATIC_PATHS = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/collections', changefreq: 'daily', priority: '0.9' },
  { path: '/bestsellers', changefreq: 'daily', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.6' },
  { path: '/contact', changefreq: 'monthly', priority: '0.7' },
  { path: '/returns-policy', changefreq: 'yearly', priority: '0.3' },
];

const xmlEscape = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const urlEntry = ({ loc, lastmod, changefreq, priority }) => {
  const parts = [`  <url>`, `    <loc>${xmlEscape(loc)}</loc>`];
  if (lastmod) parts.push(`    <lastmod>${xmlEscape(lastmod)}</lastmod>`);
  if (changefreq) parts.push(`    <changefreq>${changefreq}</changefreq>`);
  if (priority) parts.push(`    <priority>${priority}</priority>`);
  parts.push(`  </url>`);
  return parts.join('\n');
};

const toDate = (value) => {
  if (!value) return undefined;
  try {
    return new Date(value).toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
};

// @desc    Dynamic XML sitemap (homepage, collections, categories, products, about, contact)
// @route   GET /sitemap.xml
export const getSitemap = async (_req, res) => {
  try {
    const [products, categories] = await Promise.all([
      Product.find({ status: { $ne: 'Draft' } })
        .select('slug updatedAt createdAt status')
        .lean(),
      Category.find({ status: 'Active' }).select('slug updatedAt').lean(),
    ]);

    const entries = [
      ...STATIC_PATHS.map((item) =>
        urlEntry({
          loc: `${SITE_URL}${item.path}`,
          changefreq: item.changefreq,
          priority: item.priority,
        })
      ),
      ...categories.map((category) =>
        urlEntry({
          loc: `${SITE_URL}/shop/${category.slug}`,
          lastmod: toDate(category.updatedAt),
          changefreq: 'weekly',
          priority: '0.8',
        })
      ),
      ...products
        .filter((product) => product.slug)
        .map((product) =>
          urlEntry({
            loc: `${SITE_URL}/product/${product.slug}`,
            lastmod: toDate(product.updatedAt || product.createdAt),
            changefreq: 'weekly',
            priority: product.status === 'Out of Stock' ? '0.4' : '0.7',
          })
        ),
    ];

    const xml = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      ...entries,
      `</urlset>`,
    ].join('\n');

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=3600');
    res.status(200).send(xml);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    robots.txt for API host (canonical robots live on www)
// @route   GET /robots.txt
export const getRobots = (_req, res) => {
  const body = [
    'User-agent: *',
    'Allow: /sitemap.xml',
    'Disallow: /api/',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
  res.type('text/plain').send(body);
};
