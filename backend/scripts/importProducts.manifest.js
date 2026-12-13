/**
 * Manifest for scripts/importProducts.js
 *
 * - One entry = one unique product (several photos of the SAME design go into one product's gallery).
 * - `images` are filename PREFIXES (the part before the random id), resolved inside the images folder.
 * - Prices / stock below are PLACEHOLDERS — edit them before running with --apply.
 * - Existing products are never touched: an entry whose name or SKU already exists is skipped.
 */

const CAT = {
  PENDANT: 'Pendant Sets',
  NECKLACE: 'Necklace Sets',
  BANGLES: 'Bangles',
  HAND: 'Hand Chains',
  MEN: "Men's Collection",
};

export const NEW_PRODUCTS = [
  // ───────────── Pendant Sets ─────────────
  {
    sku: 'SKU-NA-P001',
    name: 'Champagne Crystal Leaf Pendant Set',
    category: CAT.PENDANT,
    price: 1999,
    stock: 10,
    description:
      'Cream enamel leaves set with champagne-toned marquise crystals — a pendant necklace on a fine gold-tone chain with matching stud earrings.',
    images: ['image_362a269c-', 'IMG-20260917-WA0069-'],
  },
  {
    sku: 'SKU-NA-P002',
    name: 'Rainbow Gem Flower Pendant Set',
    category: CAT.PENDANT,
    price: 2299,
    stock: 10,
    description:
      'A gold-tone blossom pavé with multicolour gemstone centres. Comes as a pendant necklace with matching flower stud earrings.',
    images: ['IMG-20260916-WA0033-', 'IMG-20260920-WA0058-', 'IMG-20260916-WA0034-'],
  },
  {
    sku: 'SKU-NA-P003',
    name: 'Garden Bloom Pavé Pendant Set',
    category: CAT.PENDANT,
    price: 2499,
    stock: 10,
    description:
      'Large pavé-set petals in emerald green, amber and lilac around a ruby-pink centre. Pendant necklace with matching statement stud earrings.',
    images: ['IMG-20260917-WA0070-', 'IMG-20260917-WA0071-'],
  },
  {
    sku: 'SKU-NA-P004',
    name: 'Magenta Rose Cluster Pendant Set',
    category: CAT.PENDANT,
    price: 1799,
    stock: 10,
    description:
      'A dome of tiny magenta roses with sparkling crystal accents. Round pendant on a gold-tone chain with matching stud earrings.',
    images: ['IMG-20260916-WA0037-', 'IMG-20260920-WA0065-'],
  },
  {
    sku: 'SKU-NA-P005',
    name: 'Dragonfly Enamel Pendant Set',
    category: CAT.PENDANT,
    price: 1899,
    stock: 10,
    description:
      'Pink enamel dragonflies and green leaves inside a gold-tone ring. Round pendant necklace with matching ring-frame earrings.',
    images: ['IMG-20260920-WA0066-'],
  },
  {
    sku: 'SKU-NA-P006',
    name: 'Peach Crystal Orb Pendant Set',
    category: CAT.PENDANT,
    price: 1599,
    stock: 10,
    description:
      'A sculpted gold-tone bar pairing a pavé crystal orb with a peach gemstone and a matte gold bead. Pendant necklace with matching earrings.',
    images: ['IMG-20260920-WA0060-'],
  },
  {
    sku: 'SKU-NA-P007',
    name: 'Amethyst Leaf Mangalsutra Pendant Chain',
    category: CAT.PENDANT,
    price: 1699,
    stock: 10,
    description:
      'Oval amethyst-coloured stones and green leaf accents on a gold-tone chain with black bead detailing. A delicate everyday mangalsutra-style pendant.',
    images: ['IMG-20260922-WA0024-'],
  },
  {
    sku: 'SKU-NA-P008',
    name: 'Gemstone Blossom Pendant Collection',
    category: CAT.PENDANT,
    price: 1299,
    stock: 10,
    description:
      'Delicate flower, tulip and butterfly pendants in tinted crystals on fine gold-tone snake chains. Shown as a collection — please choose your favourite design when ordering.',
    images: ['image_ac5747a8-'],
  },

  // ───────────── Necklace Sets ─────────────
  {
    sku: 'SKU-NA-N001',
    name: 'Emerald Double-Layer Necklace Set',
    category: CAT.NECKLACE,
    price: 4499,
    stock: 6,
    description:
      'A two-layer necklace of emerald-green teardrop stones and crystal flower links, with matching drop earrings. A statement set for weddings and festive evenings.',
    images: ['IMG-20260924-WA0022-', 'IMG-20260924-WA0023-'],
  },

  // ───────────── Bangles ─────────────
  {
    sku: 'SKU-NA-B010',
    name: 'Emerald Filigree Cuff Bangle',
    category: CAT.BANGLES,
    price: 2199,
    stock: 10,
    description:
      'A gold-tone cuff with a central oval emerald-green stone framed by crystal-set filigree.',
    images: ['IMG-20260916-WA0040_1_-'],
  },
  {
    sku: 'SKU-NA-B011',
    name: 'Emerald Pear Fleur Bangle',
    category: CAT.BANGLES,
    price: 1999,
    stock: 10,
    description:
      'A slim gold-tone bangle with a pear-cut emerald-green stone in a crystal-set fleur motif.',
    images: ['IMG-20260917-WA0064-', 'IMG-20260917-WA0057-'],
  },
  {
    sku: 'SKU-NA-B012',
    name: 'Emerald Cut Halo Bangle',
    category: CAT.BANGLES,
    price: 1899,
    stock: 10,
    description:
      'An emerald-cut green stone with a crystal halo on a double-row sparkling bangle.',
    images: ['IMG-20260917-WA0059-'],
  },
  {
    sku: 'SKU-NA-B013',
    name: 'Sapphire Halo Baguette Bangle',
    category: CAT.BANGLES,
    price: 2099,
    stock: 10,
    description:
      'A blue oval stone in a crystal halo, flanked by rows of baguette-cut stones on a gold-tone bangle.',
    images: ['IMG-20260917-WA0066-'],
  },
  {
    sku: 'SKU-NA-B014',
    name: 'Ruby Oval Halo Bangle',
    category: CAT.BANGLES,
    price: 2199,
    stock: 10,
    description:
      'Five ruby-red oval stones, each in a crystal halo, on a hinged gold-tone bangle.',
    images: ['IMG-20260917-WA0058-'],
  },
  {
    sku: 'SKU-NA-B015',
    name: 'Pastel Rose Enamel Bangles',
    category: CAT.BANGLES,
    price: 2499,
    stock: 10,
    description:
      'A pair of openwork gold-tone bangles with hand-painted pastel pink, mint and gold roses and crystal centres.',
    images: ['IMG-20260924-WA0017-', 'IMG-20260924-WA0018-', 'IMG-20260917-WA0062-'],
  },
  {
    sku: 'SKU-NA-B016',
    name: 'Pink Blossom Enamel Bangles',
    category: CAT.BANGLES,
    price: 2499,
    stock: 10,
    description:
      'A pair of gold-tone bangles with pink and magenta enamel blossoms, green leaves and crystal centres.',
    images: ['IMG-20260924-WA0019-', 'IMG-20260924-WA0020-'],
  },
  {
    sku: 'SKU-NA-B017',
    name: 'Pink Heart Floral Bangle',
    category: CAT.BANGLES,
    price: 2299,
    stock: 10,
    description:
      'A heart-shaped pink stone surrounded by enamel flowers in pink, blue and green on a gold-tone bangle.',
    images: ['IMG-20260920-WA0063-', 'IMG-20260920-WA0062-'],
  },
  {
    sku: 'SKU-NA-B018',
    name: 'Crystal Tennis Bracelet Stack',
    category: CAT.BANGLES,
    price: 1799,
    stock: 10,
    description:
      'Slim gold-tone tennis bracelets in sparkling crystals with ruby-red and soft pink accent stones — made to be stacked.',
    images: ['IMG-20260922-WA0027-'],
  },
  {
    sku: 'SKU-NA-B019',
    name: 'Aquamarine Pearl Bezel Bracelet',
    category: CAT.BANGLES,
    price: 1499,
    stock: 10,
    description:
      'Blue-green crystal and mother-of-pearl-look stones set in gold-tone bezels on a fine link chain bracelet.',
    images: ['IMG-20260917-WA0073-'],
  },

  // ───────────── Hand Chains ─────────────
  {
    sku: 'SKU-NA-H001',
    name: 'Hamsa Gemstone Hand Chain',
    category: CAT.HAND,
    price: 1199,
    stock: 10,
    description:
      'A gold-tone hand chain with a hamsa charm and small pastel bead drops, finishing in a finger loop.',
    images: ['IMG-20260920-WA0070-'],
  },
  {
    sku: 'SKU-NA-H002',
    name: 'Clover Crystal Hand Chain',
    category: CAT.HAND,
    price: 1099,
    stock: 10,
    description:
      'Fine gold-tone hand chain with clover charms and sparkling crystal stations, linking wrist to finger.',
    images: ['IMG-20260922-WA0030-'],
  },
  {
    sku: 'SKU-NA-H003',
    name: 'Butterfly Hand Chain',
    category: CAT.HAND,
    price: 999,
    stock: 10,
    description:
      'A delicate gold-tone hand chain with butterfly charms and a finger ring loop.',
    images: ['IMG-20260922-WA0031-'],
  },

  // ───────────── Men's Collection ─────────────
  {
    sku: 'SKU-NA-M001',
    name: "Men's Gold Chain Bracelet Stack",
    category: CAT.MEN,
    price: 1799,
    stock: 10,
    description:
      'Three gold-tone chain bracelets in different link styles — box link, bold curb and textured rope — made to be worn together.',
    images: ['IMG-20260920-WA0059-'],
  },
];

/**
 * Images deliberately NOT imported (documented for the import report).
 * `reason` is shown by the script.
 */
export const SKIPPED_IMAGES = [
  { prefix: 'IMG-20260916-WA0033_1_-', reason: 'Exact repeat of IMG-20260916-WA0033 (Rainbow Gem Flower Pendant Set)' },
  { prefix: 'image_ac5747a8_1_-', reason: 'Exact repeat of image_ac5747a8 (Gemstone Blossom Pendant Collection)' },
  { prefix: 'IMG-20260917-WA0030-', reason: 'Already in store: Floral Ruby Bangle' },
  { prefix: 'IMG-20260917-WA0065-', reason: 'Already in store: Ornate Pendant Necklace' },
  { prefix: 'IMG-20260917-WA0068-', reason: 'Already in store: Ornate Pearl Earrings' },
  { prefix: 'IMG-20260916-WA0031-', reason: 'Same design as Ornate Pendant Necklace / Ornate Pearl Earrings (already in store)' },
  { prefix: 'IMG-20260917-WA0060-', reason: 'Same design as Ornate Pendant Necklace / Ornate Pearl Earrings (already in store)' },
  { prefix: 'IMG-20260917-WA0072-', reason: 'Same design as Ornate Pendant Necklace / Ornate Pearl Earrings (already in store)' },
  { prefix: 'IMG-20260920-WA0061-', reason: 'Already in store: Mint Necklace Set' },
  { prefix: 'IMG-20260920-WA0064-', reason: 'Already in store: Floral Gemstone Bangle' },
];

/** Categories the site defines itself (see seed.js) that may be missing in the live DB. */
export const CREATABLE_CATEGORIES = {
  'Hand Chains': {
    slug: 'hand-chains',
    group: 'type',
    menuName: 'Shop by Category',
    description: 'Delicate hand chains and hath phools for festive looks',
  },
  Rings: {
    slug: 'rings',
    group: 'type',
    menuName: 'Shop by Category',
    description: 'Everyday and statement rings with antique matte finishes',
  },
};
