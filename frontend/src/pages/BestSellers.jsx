import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import { useWishlist } from '../context/WishlistContext';
import { productPath, toStoreProduct } from '../data/catalog';
import { PAGE_SEO } from '../data/seoConfig';
import { fetchProducts } from '../services/api';
import { toggleWishlistSecure } from '../lib/wishlistAuth';
import '../styles/pages/storefront.css';
import '../styles/pages/Collections.css';
import '../styles/pages/Wishlist.css';

const BestSellers = () => {
  const navigate = useNavigate();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchProducts()
      .then((res) => {
        if (cancelled) return;
        const active = (res.data || [])
          .filter((product) => product.status === 'Active' || product.status !== 'Draft')
          .map(toStoreProduct)
          // Prefer featured / on-sale first, then newest
          .sort((a, b) => {
            const score = (p) => (p.featured ? 2 : 0) + (p.onSale ? 1 : 0);
            const diff = score(b) - score(a);
            if (diff !== 0) return diff;
            return String(b.id).localeCompare(String(a.id));
          });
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
  }, []);

  const seo = PAGE_SEO.bestsellers;

  return (
    <div className="storefront">
      <Seo
        title={seo.title}
        description={seo.description}
        path={seo.path}
        keywords={seo.keywords}
      />
      <StoreHeader />

      <section
        className="section related-products-section"
        style={{ borderTop: 'none', paddingTop: '3rem' }}
      >
        <div className="store-container">
          <div className="store-page-intro">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                { name: 'Best Sellers', path: '/bestsellers' },
              ]}
            />
            <p className="product-category-label">Customer favourites</p>
            <h1 className="related-title-serif">Best Selling Fashion Jewellery</h1>
            <p className="product-lead-copy store-page-intro__lead">
              Trending imitation jewellery favourites — curated from pieces guests buy and wear again.
            </p>
          </div>

          {loading ? (
            <p className="product-lead-copy">Gathering best sellers…</p>
          ) : products.length === 0 ? (
            <p className="product-lead-copy">Best sellers will appear here soon.</p>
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
                      alt={`${product.title} — best selling fashion jewellery`}
                      loading="lazy"
                    />
                    {product.onSale && (
                      <span className="badge-sale" style={{ position: 'absolute', top: 12, left: 12 }}>
                        SALE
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
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleWishlistSecure({
                          product,
                          productId: product.id,
                          isWishlisted,
                          toggleWishlist,
                          navigate,
                          returnTo: '/bestsellers',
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

export default BestSellers;
