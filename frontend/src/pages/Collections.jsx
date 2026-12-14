import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart } from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import { useWishlist } from '../context/WishlistContext';
import { productPath, toStoreProduct } from '../data/catalog';
import { PAGE_SEO } from '../data/seoConfig';
import { categoryPath } from '../data/shopCategories';
import { fetchProducts } from '../services/api';
import { toggleWishlistSecure } from '../lib/wishlistAuth';
import { searchProducts } from '../lib/productSearch';
import '../styles/pages/storefront.css';
import '../styles/pages/Collections.css';
import '../styles/pages/Wishlist.css';

const JUST_ARRIVED_DAYS = 30;
const JUST_ARRIVED_FALLBACK_COUNT = 12;

/** Newly added pieces (last 30 days). If nothing is that recent, show the latest few. */
const pickJustArrived = (list) => {
  const byNewest = [...list].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
  const cutoff = Date.now() - JUST_ARRIVED_DAYS * 24 * 60 * 60 * 1000;
  const recent = byNewest.filter((product) => {
    const created = new Date(product.createdAt || 0).getTime();
    return Number.isFinite(created) && created >= cutoff;
  });
  return recent.length > 0 ? recent : byNewest.slice(0, JUST_ARRIVED_FALLBACK_COUNT);
};

/**
 * Shared storefront listing.
 *  - mode "all"           -> /all-collections (and /collections, search results): every product
 *  - mode "just-arrived"  -> /just-arrived: only newly added products
 */
const Collections = ({ mode = 'all' }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const piece = searchParams.get('piece');
  const query = (searchParams.get('q') || '').trim();
  const legacyJustArrived = searchParams.get('filter') === 'just-arrived';
  const justArrived = !query && mode === 'just-arrived';
  const listPath = justArrived ? '/just-arrived' : '/collections';
  const { toggleWishlist, isWishlisted } = useWishlist();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (piece) return undefined;
    let cancelled = false;
    setLoading(true);
    // Fetch everything and search on the client so results are identical whichever API
    // (local / live) is serving products — the live API's own search is looser.
    fetchProducts()
      .then((res) => {
        if (cancelled) return;
        const visible = (res.data || []).filter((product) => product.status !== 'Draft');
        const active = (query ? searchProducts(visible, query) : visible).map(toStoreProduct);
        setProducts(justArrived ? pickJustArrived(active) : active);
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
  }, [piece, query, justArrived]);

  // Old links used /collections?piece=slug — send them to the real PDP.
  if (piece) {
    return <Navigate to={`/product/${piece}`} replace />;
  }
  // Earlier link format /collections?filter=just-arrived -> its own page.
  if (legacyJustArrived && !query) {
    return <Navigate to="/just-arrived" replace />;
  }

  const seo = PAGE_SEO.collections;
  const pageTitle = query
    ? `Search “${query}” | Fashion Jewellery | Nandys Aura`
    : justArrived
      ? 'Just Arrived Fashion Jewellery | Nandys Aura'
      : seo.title;
  const pageDescription = query
    ? `Search results for “${query}” in Nandys Aura fashion and imitation jewellery.`
    : justArrived
      ? 'Newly added fashion and imitation jewellery from Nandys Aura, Chennai.'
      : seo.description;

  return (
    <div className="storefront">
      <Seo
        title={pageTitle}
        description={pageDescription}
        path={justArrived ? '/just-arrived' : '/collections'}
        keywords={seo.keywords}
        noindex={Boolean(query)}
      />
      <StoreHeader />

      <section className="section related-products-section" style={{ borderTop: 'none', paddingTop: '3rem' }}>
        <div className="store-container">
          <div className="store-page-intro">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                {
                  name: query ? `Search: ${query}` : justArrived ? 'Just Arrived' : 'Collections',
                  path: listPath,
                },
              ]}
            />
            <p className="product-category-label">Shop</p>
            <h1 className="related-title-serif">
              {query
                ? `Results for “${query}”`
                : justArrived
                  ? 'Just Arrived'
                  : 'Fashion Jewellery Collections'}
            </h1>
            {justArrived && (
              <p className="product-lead-copy store-page-intro__lead">
                Our newest fashion jewellery — freshly added pieces.{' '}
                <Link to="/all-collections">View all collections</Link>.
              </p>
            )}
            {!query && !justArrived && (
              <p className="product-lead-copy store-page-intro__lead">
                Browse imitation fashion jewellery online — or shop by category:{' '}
                <Link to={categoryPath('earrings')}>earrings</Link>,{' '}
                <Link to={categoryPath('necklace-sets')}>necklaces</Link>,{' '}
                <Link to={categoryPath('rings')}>rings</Link>,{' '}
                <Link to={categoryPath('bangles')}>bracelets &amp; bangles</Link>,{' '}
                <Link to={categoryPath('everyday-essentials')}>minimal jewellery</Link>.
              </p>
            )}
          </div>

          {loading ? (
            <p className="product-lead-copy">Gathering designs…</p>
          ) : products.length === 0 ? (
            <p className="product-lead-copy">
              {query
                ? `No pieces matched “${query}”. Try another search.`
                : justArrived
                  ? 'No new arrivals right now. Check back soon.'
                  : 'No pieces are listed yet. Check back soon.'}
            </p>
          ) : (
          <div className="related-cards-grid">
              {products.map((product) => (
                <Link
                  key={product.id}
                  to={productPath(product)}
                className="related-product-card"
                  style={{ textDecoration: 'none', color: 'inherit' }}
              >
                  <div className="related-card-media" style={{ position: 'relative' }}>
                    <img
                      src={product.images[0]}
                      alt={`${product.title} — fashion jewellery`}
                      loading="lazy"
                    />
                    {product.onSale && <span className="badge-sale" style={{ position: 'absolute', top: 12, left: 12 }}>SALE</span>}
                  <button
                    type="button"
                      className={`wishlist-heart-btn${isWishlisted(product.id) ? ' active' : ''}`}
                    aria-label={
                        isWishlisted(product.id)
                          ? `Remove ${product.title} from wishlist`
                          : `Add ${product.title} to wishlist`
                      }
                      aria-pressed={isWishlisted(product.id)}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleWishlistSecure({
                        product,
                        productId: product.id,
                        isWishlisted,
                        toggleWishlist,
                        navigate,
                        returnTo: query
                          ? `/collections?q=${encodeURIComponent(query)}`
                          : listPath,
                      });
                    }}
                  >
                    <Heart size={17} />
                  </button>
                </div>
                <div className="related-card-meta">
                    {product.specs?.category && (
                      <p className="product-category-label" style={{ marginBottom: '0.35rem' }}>
                        {product.specs.category}
                      </p>
                    )}
                    <h2 className="related-card-name">{product.title}</h2>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline' }}>
                      {product.originalPrice && (
                        <span className="price-original" style={{ fontSize: '0.85rem' }}>
                          {product.originalPrice}
                        </span>
                      )}
                      <span className="related-card-price">{product.price}</span>
                </div>
              </div>
                </Link>
            ))}
          </div>
          )}
        </div>
      </section>

      <StoreFooter />
    </div>
  );
};

export default Collections;
