import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Heart,
  ShieldCheck,
  CreditCard,
  Truck,
  Sparkles,
  SlidersHorizontal,
  X,
  ChevronDown,
} from 'lucide-react';
import { toast } from '../lib/toast';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { jewellery } from '../data/images';
import { formatInr, productPath, toStoreProduct } from '../data/catalog';
import {
  SHOP_CATEGORIES,
  getCategoryBySlug,
  categoryPath,
  slugifyCategory,
  productBelongsToCategory,
  resolveCategorySlug,
} from '../data/shopCategories';
import { CATEGORY_SEO } from '../data/seoConfig';
import { fetchProducts, fetchCategories } from '../services/api';
import {
  loginPathWithRedirect,
  promptStoreLogin,
} from '../lib/requireStoreLogin';
import { toggleWishlistSecure } from '../lib/wishlistAuth';
import '../styles/pages/storefront.css';
import '../styles/pages/Wishlist.css';
import '../styles/pages/CategoryShop.css';

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest' },
];

const TRUST_ITEMS = [
  { icon: ShieldCheck, title: 'Certified Quality', text: 'Antique finish guarantee' },
  { icon: CreditCard, title: 'Secure Payments', text: 'UPI & cards via Cashfree' },
  { icon: Truck, title: 'Free Shipping', text: 'Insured, pan India' },
  { icon: Sparkles, title: 'Personal Stylist', text: 'WhatsApp styling help' },
];

const defaultFilters = {
  priceMax: null,
  finishes: [],
  // Locked ON for customers — only in-stock pieces are listed (switch is read-only).
  inStockOnly: true,
  featuredOnly: false,
  onSaleOnly: false,
};

const CategoryShop = () => {
  const { categorySlug } = useParams();
  const navigate = useNavigate();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { addItem } = useCart();
  const [categories, setCategories] = useState(SHOP_CATEGORIES);
  const [category, setCategory] = useState(() => getCategoryBySlug(categorySlug));
  const [categoryReady, setCategoryReady] = useState(() => Boolean(getCategoryBySlug(categorySlug)));
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('featured');
  const [sortOpen, setSortOpen] = useState(false);
  const sortMenuRef = useRef(null);
  const [filters, setFilters] = useState(defaultFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (!sortOpen) return undefined;
    const onPointerDown = (event) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target)) {
        setSortOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setSortOpen(false);
    };
    // Use click (not mousedown) so option buttons receive their click first.
    document.addEventListener('click', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [sortOpen]);

  const sortLabel =
    SORT_OPTIONS.find((option) => option.value === sort)?.label || 'Featured';

  const applySort = (value) => {
    setSort(value);
    setSortOpen(false);
  };

  // Resolve category immediately from local map; hydrate from API without blocking Sort UI.
  useEffect(() => {
    let cancelled = false;
    const local = getCategoryBySlug(categorySlug);
    setCategory(local || null);
    // Unknown / renamed slugs must wait for the API. Redirecting immediately sends
    // Bangles & Bracelet (/shop/bangles-and-bracelet) back to Home.
    setCategoryReady(Boolean(local));
    setFilters(defaultFilters);
    setSort('featured');
    setSortOpen(false);

    fetchCategories()
      .then((res) => {
        if (cancelled) return;
        const active = (res.data || [])
          .filter((item) => item.status !== 'Inactive')
          .sort(
            (a, b) =>
              new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
          );
        const list = active.length ? active : SHOP_CATEGORIES;
        setCategories(list);
        const matched =
          list.find((item) => item.slug === categorySlug) ||
          list.find((item) => resolveCategorySlug(item.slug) === resolveCategorySlug(categorySlug)) ||
          getCategoryBySlug(categorySlug) ||
          null;
        setCategory((prev) => {
          if (!matched) return local || null;
          // Keep same reference when slug/name unchanged so product fetch / sort state is not reset.
          if (prev && prev.slug === matched.slug && prev.name === matched.name) {
            return { ...prev, ...matched, slug: matched.slug, name: matched.name };
          }
          return matched;
        });
        setCategoryReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setCategories(SHOP_CATEGORIES);
        setCategory(getCategoryBySlug(categorySlug) || null);
        setCategoryReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [categorySlug]);

  // Fetch products by category name — do not reset sort when API only refreshes the same category.
  useEffect(() => {
    if (!category) return undefined;
    let cancelled = false;
    setLoading(true);

    fetchProducts()
      .then((res) => {
        if (cancelled) return;
        const active = (res.data || [])
          .filter((product) => product.status !== 'Draft')
          .filter((product) => productBelongsToCategory(product.category, category))
          .map(toStoreProduct);
        setProducts(active);
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [category]);

  const priceBounds = useMemo(() => {
    if (!products.length) return { min: 0, max: 50000 };
    const prices = products.map((p) => Number(p.unitPrice) || 0);
    return {
      min: Math.min(...prices),
      max: Math.max(...prices),
    };
  }, [products]);

  const priceCeiling = filters.priceMax ?? priceBounds.max;

  const finishOptions = useMemo(() => {
    const set = new Set();
    products.forEach((p) => {
      if (p.specs?.purity) set.add(p.specs.purity);
    });
    return [...set];
  }, [products]);

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (filters.priceMax != null && filters.priceMax < priceBounds.max) {
      chips.push({
        key: 'price',
        label: `Under ${formatInr(filters.priceMax)}`,
      });
    }
    filters.finishes.forEach((finish) => {
      chips.push({ key: `finish:${finish}`, label: finish });
    });
    if (filters.featuredOnly) chips.push({ key: 'featured', label: 'Featured' });
    if (filters.onSaleOnly) chips.push({ key: 'sale', label: 'On sale' });
    // "In stock only" is always on and not removable, so it is not shown as a chip.
    return chips;
  }, [filters, priceBounds.max]);

  const visibleProducts = useMemo(() => {
    let list = products.filter((product) => {
      const price = Number(product.unitPrice) || 0;
      if (price > priceCeiling) return false;
      if (filters.inStockOnly && product.stock <= 0) return false;
      if (filters.featuredOnly && !product.isFeatured) return false;
      if (filters.onSaleOnly && !product.onSale) return false;
      if (
        filters.finishes.length &&
        !filters.finishes.includes(product.specs?.purity)
      ) {
        return false;
      }
      return true;
    });

    const priceOf = (p) => Number(p.unitPrice) || 0;
    const timeOf = (p) => {
      const t = new Date(p.createdAt || 0).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    list = [...list].sort((a, b) => {
      if (sort === 'price-asc') return priceOf(a) - priceOf(b);
      if (sort === 'price-desc') return priceOf(b) - priceOf(a);
      if (sort === 'newest') return timeOf(b) - timeOf(a);
      // featured (default): featured first, then A–Z
      if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) {
        return a.isFeatured ? -1 : 1;
      }
      return String(a.title || '').localeCompare(String(b.title || ''));
    });

    return list;
  }, [products, priceCeiling, filters, sort]);

  const clearFilters = () => setFilters(defaultFilters);

  const removeChip = (key) => {
    if (key === 'price') {
      setFilters((prev) => ({ ...prev, priceMax: null }));
      return;
    }
    if (key === 'featured') {
      setFilters((prev) => ({ ...prev, featuredOnly: false }));
      return;
    }
    if (key === 'sale') {
      setFilters((prev) => ({ ...prev, onSaleOnly: false }));
      return;
    }
    if (key.startsWith('finish:')) {
      const finish = key.slice(7);
      setFilters((prev) => ({
        ...prev,
        finishes: prev.finishes.filter((item) => item !== finish),
      }));
    }
  };

  const toggleFinish = (finish) => {
    setFilters((prev) => ({
      ...prev,
      finishes: prev.finishes.includes(finish)
        ? prev.finishes.filter((item) => item !== finish)
        : [...prev.finishes, finish],
    }));
  };

  const handleAddToBag = async (product) => {
    if (product.stock <= 0) {
      toast.info('This piece is currently out of stock');
      return;
    }
    const auth = await promptStoreLogin({
      title: 'Sign in to add to cart',
      text: 'Sign in first to add pieces and checkout — like Amazon.',
      confirmText: 'Sign in',
      cancelText: 'Cancel',
    });
    if (!auth.loggedIn) {
      if (auth.goLogin) {
        navigate(loginPathWithRedirect(categoryPath(category) || `/shop/${categorySlug}`));
      }
      return;
    }
    addItem({
      id: product.id,
      title: product.title,
      meta: product.specs?.purity || 'Antique finish',
      sku: product.sku || String(product.id).toUpperCase(),
      unitPrice: product.unitPrice || 0,
      currency: 'INR',
      image: product.images?.[0],
      stock: product.stock,
      qty: 1,
    });
    toast.success(`${product.title} added to bag`);
  };

  if (!categoryReady) {
    return (
      <div className="storefront category-shop">
        <Seo title="Loading collection" description="Loading fashion jewellery collection." path={`/shop/${categorySlug}`} noindex />
        <StoreHeader />
        <div className="store-container category-shop__loading">Loading collection…</div>
        <StoreFooter />
      </div>
    );
  }

  if (!category) {
    return <Navigate to="/#shop" replace />;
  }

  const heroImage = category.image || jewellery.img07;
  const countLabel = loading
    ? 'Gathering designs…'
    : `${visibleProducts.length} ${visibleProducts.length === 1 ? 'design' : 'designs'} available`;

  const filterPanel = (
    <aside className="category-shop__filters" aria-label="Refine collection">
      <div className="category-shop__filters-head">
        <h2>Refine</h2>
        <button
          type="button"
          className="category-shop__filters-close"
          onClick={() => setFiltersOpen(false)}
          aria-label="Close filters"
        >
          <X size={18} />
        </button>
      </div>

      {activeFilterChips.length > 0 && (
        <div className="category-shop__chips">
          {activeFilterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="category-shop__chip"
              onClick={() => removeChip(chip.key)}
            >
              {chip.label}
              <X size={12} />
            </button>
          ))}
          <button type="button" className="category-shop__clear" onClick={clearFilters}>
            Clear all
          </button>
        </div>
      )}

      <div className="category-shop__filter-block">
        <h3>Price</h3>
        <div className="category-shop__price-row">
          <span>{formatInr(priceBounds.min)}</span>
          <span>Up to {formatInr(priceCeiling)}</span>
        </div>
        <input
          type="range"
          min={priceBounds.min}
          max={priceBounds.max || priceBounds.min + 1}
          step={Math.max(100, Math.round((priceBounds.max - priceBounds.min) / 40) || 100)}
          value={priceCeiling}
          onChange={(e) =>
            setFilters((prev) => ({
              ...prev,
              priceMax: Number(e.target.value),
            }))
          }
          aria-label="Maximum price"
        />
      </div>

      {finishOptions.length > 0 && (
        <div className="category-shop__filter-block">
          <h3>Finish</h3>
          <div className="category-shop__checklist">
            {finishOptions.map((finish) => (
              <label key={finish}>
                <input
                  type="checkbox"
                  checked={filters.finishes.includes(finish)}
                  onChange={() => toggleFinish(finish)}
                />
                <span>{finish}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="category-shop__filter-block">
        <h3>Highlights</h3>
        <div className="category-shop__checklist">
          <label>
            <input
              type="checkbox"
              checked={filters.featuredOnly}
              onChange={() =>
                setFilters((prev) => ({ ...prev, featuredOnly: !prev.featuredOnly }))
              }
            />
            <span>Featured pieces</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={filters.onSaleOnly}
              onChange={() =>
                setFilters((prev) => ({ ...prev, onSaleOnly: !prev.onSaleOnly }))
              }
            />
            <span>On sale</span>
          </label>
        </div>
      </div>

      <div className="category-shop__filter-block category-shop__filter-block--toggle">
        <span>In stock only</span>
        <button
          type="button"
          role="switch"
          aria-checked={filters.inStockOnly}
          aria-disabled="true"
          disabled
          title="Only in-stock pieces are shown"
          className={`category-shop__switch is-locked${filters.inStockOnly ? ' is-on' : ''}`}
        >
          <span />
        </button>
      </div>

      <div className="category-shop__filter-block">
        <h3>Browse</h3>
        <nav className="category-shop__browse">
          {categories.map((item) => (
            <Link
              key={item.slug || item._id}
              to={categoryPath(item.slug || item.name)}
              className={item.slug === category.slug ? 'is-active' : ''}
              onClick={() => setFiltersOpen(false)}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      </div>
    </aside>
  );

  const slugKey = category.slug || categorySlug || slugifyCategory(category.name);
  const categorySeo = CATEGORY_SEO[slugKey] || CATEGORY_SEO[resolveCategorySlug(slugKey)] || {
    title: `${category.name} | Fashion Jewellery | Nandys Aura`,
    description:
      category.description ||
      `Shop ${category.name} fashion and imitation jewellery from Nandys Aura, Chennai.`,
    h1: category.name,
    intro:
      category.description ||
      `Hand-finished fashion jewellery from the ${category.name} edit — wearable pieces from Nandys Aura.`,
    keywords: [category.name, 'Fashion Jewellery'],
  };
  const shopPath = `/shop/${slugKey}`;

  return (
    <div
      className={`storefront category-shop category-shop--${
        category.slug || categorySlug || slugifyCategory(category.name) || 'collection'
      }`}
    >
      <Seo
        title={categorySeo.title}
        description={categorySeo.description}
        path={shopPath}
        keywords={categorySeo.keywords}
        image={heroImage}
      />
      <StoreHeader />

      <section className="category-shop__hero store-container">
        <figure className="category-shop__hero-media">
          <img
            src={heroImage}
            alt={`${category.name} fashion jewellery collection — Nandys Aura Chennai`}
          />
        </figure>
        <div className="category-shop__hero-intro">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Collections', path: '/collections' },
              { name: category.name, path: shopPath },
            ]}
          />
          <p className="category-shop__eyebrow">Fashion jewellery</p>
          <h1>{categorySeo.h1 || category.name}</h1>
          <p className="category-shop__hero-lead">{categorySeo.intro}</p>
        </div>
      </section>

      <section className="category-shop__board store-container">
        <div className="category-shop__toolbar">
          <div>
            <h2>Shop All {category.name}</h2>
            <p>{countLabel}</p>
          </div>
          <div className="category-shop__toolbar-actions">
            <button
              type="button"
              className="category-shop__refine-btn"
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal size={16} />
              Refine
            </button>
            <div className="category-shop__sort" ref={sortMenuRef}>
              <span>Sort</span>
              <button
                type="button"
                className={`category-shop__sort-trigger${sortOpen ? ' is-open' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setSortOpen((open) => !open);
                }}
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                aria-label={`Sort products: ${sortLabel}`}
              >
                {sortLabel}
                <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {sortOpen && (
                <ul
                  className="category-shop__sort-menu"
                  role="listbox"
                  aria-label="Sort products"
                  onClick={(event) => event.stopPropagation()}
                >
                  {SORT_OPTIONS.map((option) => (
                    <li key={option.value} role="option" aria-selected={sort === option.value}>
                      <button
                        type="button"
                        className={`category-shop__sort-option${
                          sort === option.value ? ' is-active' : ''
                        }`}
                        onClick={(event) => {
                          event.stopPropagation();
                          applySort(option.value);
                        }}
                      >
                        {option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="category-shop__layout">
          <div className="category-shop__filters-desktop">{filterPanel}</div>

          <div className="category-shop__results">
            {!loading && visibleProducts.length === 0 ? (
              <div className="category-shop__empty">
                <h3>No pieces match these filters</h3>
                <p>Try clearing filters or browse another collection.</p>
                <button type="button" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="category-shop__grid">
                {(loading ? Array.from({ length: 4 }, (_, i) => ({ id: `s-${i}`, skeleton: true })) : visibleProducts).map(
                  (product) =>
                    product.skeleton ? (
                      <article key={product.id} className="category-shop__card is-skeleton" />
                    ) : (
                      <article key={product.id} className="category-shop__card">
                        <div className="category-shop__card-media">
                          <Link to={productPath(product)}>
                            <img
                              src={product.images?.[0] || jewellery.img01}
                              alt={`${product.title} — ${category.name} fashion jewellery`}
                              loading="lazy"
                            />
                          </Link>
                          {(product.specs?.offerTag || product.isFeatured || product.onSale) && (
                            <span className="category-shop__badge">
                              {product.specs?.offerTag ||
                                (product.onSale ? 'Sale' : 'Bestseller')}
                            </span>
                          )}
                          <button
                            type="button"
                            className={`wishlist-heart-btn${isWishlisted(product.id) ? ' active' : ''}`}
                            aria-label={
                              isWishlisted(product.id)
                                ? `Remove ${product.title} from wishlist`
                                : `Add ${product.title} to wishlist`
                            }
                            aria-pressed={isWishlisted(product.id)}
                            onClick={() =>
                              toggleWishlistSecure({
                                product: {
                                  name: product.title,
                                  title: product.title,
                                  slug: product.id,
                                  image: product.images?.[0],
                                  price: product.price,
                                  unitPrice: product.unitPrice,
                                },
                                productId: product.id,
                                isWishlisted,
                                toggleWishlist,
                                navigate,
                                returnTo: categoryPath(category) || `/shop/${categorySlug}`,
                              })
                            }
                          >
                            <Heart size={17} />
                          </button>
                        </div>
                        <div className="category-shop__card-body">
                          <Link to={productPath(product)}>
                            <h3>{product.title}</h3>
                            <p className="category-shop__card-meta">
                              {product.specs?.purity || 'Antique matte finish'}
                            </p>
                          </Link>
                          <div className="category-shop__card-price">
                            <strong>{product.price || formatInr(product.unitPrice)}</strong>
                            {product.originalPrice && <span>{product.originalPrice}</span>}
                          </div>
                          <button
                            type="button"
                            className="category-shop__bag-btn"
                            disabled={product.stock <= 0}
                            onClick={() => handleAddToBag(product)}
                          >
                            {product.stock <= 0 ? 'Out of stock' : 'Add to bag'}
                          </button>
                        </div>
                      </article>
                    )
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="category-shop__trust" aria-label="Shopping assurances">
        <div className="store-container category-shop__trust-row">
          {TRUST_ITEMS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="category-shop__trust-item">
              <Icon size={20} strokeWidth={1.6} />
              <div>
                <strong>{title}</strong>
                <span>{text}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {filtersOpen && (
        <div className="category-shop__drawer" role="dialog" aria-modal="true" aria-label="Filters">
          <button
            type="button"
            className="category-shop__drawer-backdrop"
            aria-label="Close filters"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="category-shop__drawer-panel">{filterPanel}</div>
        </div>
      )}

      <StoreFooter />
    </div>
  );
};

export default CategoryShop;
