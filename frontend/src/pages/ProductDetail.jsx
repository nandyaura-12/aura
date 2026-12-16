import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Star,
  Package,
  Truck,
  ShieldCheck,
  Gem,
  CheckCircle2,
  Heart,
  ArrowLeft,
} from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import ProductImageViewer from '../components/store/ProductImageViewer';
import ProductReviews from '../components/store/ProductReviews';
import Seo from '../components/seo/Seo';
import JsonLd from '../components/seo/JsonLd';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { productPath, toStoreProduct } from '../data/catalog';
import { buildProductSeo, productJsonLd } from '../data/seoConfig';
import { categoryPath } from '../data/shopCategories';
import { fetchProduct, fetchProducts, fetchProductLookApi, restockSubscribeApi } from '../services/api';
import { toast as uiToast } from '../lib/toast';
import {
  loginPathWithRedirect,
  promptStoreLogin,
} from '../lib/requireStoreLogin';
import { toggleWishlistSecure } from '../lib/wishlistAuth';
import '../styles/pages/storefront.css';
import '../styles/pages/Collections.css';
import '../styles/pages/Wishlist.css';

const asDetailLines = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value) return [];
  return String(value)
    .split(/\.\s+/)
    .map((line) => line.replace(/\.$/, '').trim())
    .filter(Boolean);
};

const ProductDetail = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [toast, setToast] = useState('');
  const [reviewStats, setReviewStats] = useState({ count: 0, average: 0 });
  const [productMongoId, setProductMongoId] = useState('');
  const [lookItems, setLookItems] = useState([]);
  const [restockEmail, setRestockEmail] = useState('');
  const [restockSending, setRestockSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setSelectedImageIndex(0);
    setQuantity(1);
    setReviewStats({ count: 0, average: 0 });

    fetchProduct(slug)
      .then(async (res) => {
        if (cancelled) return;
        if (res.data?.status === 'Draft') {
          setNotFound(true);
          setProduct(null);
          return;
        }
        const mapped = toStoreProduct(res.data);
        setProduct(mapped);
        setProductMongoId(res.data._id || '');

        try {
          const lookRes = await fetchProductLookApi(slug);
          if (!cancelled) {
            const items = (lookRes.data?.items || [])
              .filter((item) => item.available !== false)
              .map(toStoreProduct);
            setLookItems(items);
          }
        } catch {
          if (!cancelled) setLookItems([]);
        }

        try {
          const listRes = await fetchProducts('', mapped.specs?.category || '');
          if (cancelled) return;
          const others = (listRes.data || [])
            .filter((item) => item.status !== 'Draft')
            .map(toStoreProduct)
            .filter((item) => item.id !== mapped.id)
            .slice(0, 4);
          setRelated(others);
        } catch {
          if (!cancelled) setRelated([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          setProduct(null);
          setRelated([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const showToast = (msg) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const pushToCart = () => {
    if (!product || product.stock === 0) return;
    addItem({
      id: product.id,
      title: product.title,
      meta: product.specs?.purity || product.specs?.ringType || 'Antique finish',
      sku: product.sku || String(product.id).toUpperCase(),
      unitPrice: product.unitPrice || 0,
      currency: 'INR',
      image: product.images[0],
      stock: product.stock || 8,
      qty: quantity,
    });
  };

  const ensureLoginForCart = async (redirectTo = '/cart') => {
    const result = await promptStoreLogin({
      title: 'Sign in to add to cart',
      text: 'Sign in first to add pieces and checkout — like Amazon.',
      confirmText: 'Sign in',
      cancelText: 'Cancel',
    });
    if (result.loggedIn) return true;
    if (result.goLogin) navigate(loginPathWithRedirect(redirectTo));
    return false;
  };

  const handleAddToCart = async () => {
    const ok = await ensureLoginForCart(
      productPath(product) || `/product/${slug}`
    );
    if (!ok) return;
    pushToCart();
    showToast(`Added ${product.title} (x ${quantity}) to your cart!`);
  };

  const submitRestockNotify = async (e) => {
    e.preventDefault();
    const email = restockEmail.trim();
    if (!email || !productMongoId) return;
    try {
      setRestockSending(true);
      await restockSubscribeApi(email, productMongoId);
      uiToast.success('We will email you when this piece is back in stock.');
      setRestockEmail('');
    } catch (err) {
      uiToast.error(err.response?.data?.message || 'Could not save your alert.');
    } finally {
      setRestockSending(false);
    }
  };

  const handleBuyNow = async () => {
    const ok = await ensureLoginForCart('/checkout/shipping');
    if (!ok) return;
    pushToCart();
    navigate('/checkout/shipping');
  };

  if (loading) {
    return (
      <div className="storefront">
        <Seo title="Loading product" description="Loading fashion jewellery details." path={`/product/${slug}`} noindex />
        <StoreHeader />
        <div className="store-container collections-detail-section">
          <p className="product-lead-copy">Loading piece…</p>
        </div>
        <StoreFooter />
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="storefront">
        <Seo
          title="Product unavailable | Nandys Aura"
          description="This fashion jewellery piece is unavailable or has been removed from Nandys Aura."
          path={`/product/${slug}`}
          noindex
        />
        <StoreHeader />
        <div className="store-container collections-detail-section">
          <h1 className="product-title-serif">Piece not found</h1>
          <p className="product-lead-copy">This design is unavailable or has been removed.</p>
          <Link to="/collections" className="cta-btn btn-buy-now" style={{ display: 'inline-flex', width: 'auto', padding: '0 1.75rem', alignItems: 'center', textDecoration: 'none' }}>
            Browse collections
          </Link>
        </div>
        <StoreFooter />
      </div>
    );
  }

  const path = productPath(product);
  const productSeo = buildProductSeo(product);
  const categoryName = product.specs?.category || '';
  const categoryHref = categoryName ? categoryPath(categoryName) : '/collections';
  const hasReviews = Number(reviewStats.count) > 0 && Number(reviewStats.average) > 0;

  return (
    <div className="storefront">
      <Seo
        title={productSeo.title}
        description={productSeo.description}
        path={path}
        image={product.images?.[0]}
        type="product"
      />
      <JsonLd
        id="product-jsonld"
        data={productJsonLd(product, path, hasReviews ? reviewStats : null)}
      />
      <StoreHeader />

      {toast && (
        <div className="collection-toast">
          <CheckCircle2 size={18} />
          <span>{toast}</span>
        </div>
      )}

      <section className="collections-detail-section">
        <div className="store-container">
          <div className="product-page-head">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                { name: 'Collections', path: '/collections' },
                ...(categoryName
                  ? [{ name: categoryName, path: categoryHref }]
                  : []),
                { name: product.title, path },
              ]}
            />
            <Link to="/collections" className="co-back product-page-back">
              <ArrowLeft size={16} /> Back to collections
            </Link>
          </div>

          <div className="product-detail-grid">
            <div className="product-gallery-col">
              <div className="main-image-card">
                <ProductImageViewer
                  key={product.images[selectedImageIndex] || product.images[0]}
                  src={product.images[selectedImageIndex] || product.images[0]}
                  alt={`${product.title} — ${categoryName || 'fashion jewellery'} from Nandys Aura`}
                  objectPosition={
                    /earring/i.test(product.specs?.category || product.title || '')
                      ? 'center 78%'
                      : /necklace|pendant|bridal/i.test(product.specs?.category || product.title || '')
                        ? 'center 38%'
                        : 'center center'
                  }
                />
              </div>

              {product.images.length > 1 && (
                <div
                  className="thumbnails-grid"
                  style={{ gridTemplateColumns: `repeat(${Math.min(product.images.length, 4)}, 1fr)` }}
                >
                  {product.images.map((imgUrl, idx) => (
                    <button
                      key={imgUrl + idx}
                      type="button"
                      className={`thumb-btn ${selectedImageIndex === idx ? 'active' : ''}`}
                      onClick={() => setSelectedImageIndex(idx)}
                      aria-label={`View image ${idx + 1}`}
                    >
                      <img src={imgUrl} alt={`${product.title} view ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="product-info-col">
              {product.specs?.category && (
                <p className="product-category-label">
                  <Link to={categoryHref} style={{ color: 'inherit', textDecoration: 'none' }}>
                    {product.specs.category}
                  </Link>
                </p>
              )}
              <h1 className="product-title-serif">{product.title}</h1>

              <div className="product-price-row">
                {product.originalPrice && (
                  <span className="price-original">{product.originalPrice}</span>
                )}
                <span className="price-current">{product.price}</span>
                {product.onSale && <span className="badge-sale">SALE</span>}
              </div>
              {product.specs?.offerTag && (
                <p className="product-offer-tag">{product.specs.offerTag}</p>
              )}

              {hasReviews && (
                <a href="#reviews" className="product-rating-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="stars-flex">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        size={15}
                        fill={i < Math.round(reviewStats.average) ? '#b08d3e' : 'none'}
                        stroke={i < Math.round(reviewStats.average) ? 'none' : '#c4c0b4'}
                      />
                    ))}
                  </div>
                  <span className="review-count">
                    {reviewStats.average.toFixed(1)} ({reviewStats.count})
                  </span>
                </a>
              )}

              <div className="product-lead-copy">
                <p>{product.description}</p>
              </div>

              <dl className="product-spec-grid">
                {product.specs.ringType && (
                  <div>
                    <dt>Ring Type</dt>
                    <dd>{product.specs.ringType}</dd>
                  </div>
                )}
                {product.specs.purity && (
                  <div>
                    <dt>Finish</dt>
                    <dd>{product.specs.purity}</dd>
                  </div>
                )}
                {!!product.specs.weightGrams && (
                  <div>
                    <dt>Weight</dt>
                    <dd>{`${product.specs.weightGrams} g`}</dd>
                  </div>
                )}
                <div>
                  <dt>Craft</dt>
                  <dd>Hand-finished</dd>
                </div>
                <div>
                  <dt>Stock</dt>
                  <dd>{product.stock > 0 ? `${product.stock} pcs` : 'Out of stock'}</dd>
                </div>
                {product.sku && (
                  <div>
                    <dt>SKU</dt>
                    <dd>{product.sku}</dd>
                  </div>
                )}
              </dl>

              <div className="selector-group">
                <label className="selector-label">Quantity</label>
                <div className="qty-picker">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span className="qty-num">{quantity}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQuantity((q) => Math.min(product.stock || 8, q + 1))}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="trust-badges-bar">
                <div className="trust-badge">
                  <Package size={22} className="badge-icon" />
                  <span>{product.specs?.purity || 'Antique finish'}</span>
                </div>
                <div className="trust-badge">
                  <Truck size={22} className="badge-icon" />
                  <span>Pincode-based shipping</span>
                </div>
                <div className="trust-badge">
                  <ShieldCheck size={22} className="badge-icon" />
                  <span>All sales final</span>
                </div>
                <div className="trust-badge">
                  <Gem size={22} className="badge-icon" />
                  <span>{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}</span>
                </div>
              </div>

              {product.stock === 0 && (
                <form className="product-restock-form" onSubmit={submitRestockNotify}>
                  <p className="product-lead-copy" style={{ marginBottom: '0.5rem' }}>
                    Out of stock — get notified when it is available again.
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input
                      type="email"
                      required
                      placeholder="Your email"
                      className="form-control"
                      style={{ flex: '1 1 200px' }}
                      value={restockEmail}
                      onChange={(e) => setRestockEmail(e.target.value)}
                    />
                    <button type="submit" className="cta-btn btn-buy-now" disabled={restockSending}>
                      {restockSending ? 'Saving…' : 'Notify me'}
                    </button>
                  </div>
                </form>
              )}

              <div className="cta-buttons-stack">
                <button
                  type="button"
                  className="cta-btn btn-add-cart"
                  onClick={handleAddToCart}
                  disabled={product.stock === 0}
                >
                  {product.stock === 0 ? 'OUT OF STOCK' : 'ADD TO CART'}
                </button>
                <button
                  type="button"
                  className="cta-btn btn-buy-now"
                  onClick={handleBuyNow}
                  disabled={product.stock === 0}
                >
                  BUY NOW
                </button>
                <button
                  type="button"
                  className={`cta-btn btn-wishlist${isWishlisted(product.id) ? ' active' : ''}`}
                  onClick={() =>
                    toggleWishlistSecure({
                      product,
                      productId: product.id,
                      isWishlisted,
                      toggleWishlist,
                      navigate,
                      returnTo: productPath(product) || `/product/${slug}`,
                    })
                  }
                  aria-pressed={isWishlisted(product.id)}
                >
                  <Heart size={17} />
                  {isWishlisted(product.id) ? 'SAVED IN WISHLIST' : 'ADD TO WISHLIST'}
                </button>
              </div>

              <div className="product-details-panel">
                <section className="product-detail-block">
                  <h3>Product details</h3>
                  <p className="product-detail-copy">
                    {product.details?.description || product.description}
                  </p>
                </section>

                {asDetailLines(product.details?.sizeAndMaterial).length > 0 && (
                  <section className="product-detail-block">
                    <h3>Size &amp; material</h3>
                    <ul className="product-detail-list">
                      {asDetailLines(product.details.sizeAndMaterial).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="product-detail-block">
                  <h3>Delivery &amp; returns</h3>
                  <ul className="product-detail-list">
                    {asDetailLines(product.details?.shippingAndReturns).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="reviews" style={{ paddingTop: '2rem', paddingBottom: '1rem' }}>
        <div className="store-container">
          <ProductReviews
            productId={product.slug || product.id}
            productPath={path}
            onStatsChange={setReviewStats}
          />
        </div>
      </section>

      {lookItems.length > 0 && (
        <section className="section related-products-section">
          <div className="store-container">
            <div className="related-header-row">
              <h2 className="related-title-serif">Shop the Look</h2>
            </div>
            <div className="related-cards-grid">
              {lookItems.map((item) => (
                <Link
                  key={item.id}
                  to={productPath(item)}
                  className="related-product-card"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className="related-card-media">
                    <img src={item.images[0]} alt={item.title} loading="lazy" />
                  </div>
                  <div className="related-card-meta">
                    <h3 className="related-card-name">{item.title}</h3>
                    <span className="related-card-price">{item.price}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="section related-products-section">
          <div className="store-container">
            <div className="related-header-row">
              <h2 className="related-title-serif">You May Also Like</h2>
            </div>

            <div className="related-cards-grid">
              {related.map((item) => (
                <Link key={item.id} to={productPath(item)} className="related-product-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="related-card-media" style={{ position: 'relative' }}>
                    <img
                      src={item.images[0]}
                      alt={`${item.title} — related fashion jewellery`}
                      loading="lazy"
                    />
                    <button
                      type="button"
                      className={`wishlist-heart-btn${isWishlisted(item.id) ? ' active' : ''}`}
                      aria-label={
                        isWishlisted(item.id)
                          ? `Remove ${item.title} from wishlist`
                          : `Add ${item.title} to wishlist`
                      }
                      aria-pressed={isWishlisted(item.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleWishlistSecure({
                          product: item,
                          productId: item.id,
                          isWishlisted,
                          toggleWishlist,
                          navigate,
                          returnTo: productPath(product) || `/product/${slug}`,
                        });
                      }}
                    >
                      <Heart size={17} />
                    </button>
                  </div>
                  <div className="related-card-meta">
                    <h3 className="related-card-name">{item.title}</h3>
                    <span className="related-card-price">{item.price}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <StoreFooter />
    </div>
  );
};

export default ProductDetail;
