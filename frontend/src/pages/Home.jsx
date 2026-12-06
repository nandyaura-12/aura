import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Star, Heart, MoveHorizontal } from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import { useWishlist } from '../context/WishlistContext';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import JsonLd from '../components/seo/JsonLd';
import {
  hero,
  categories as staticCategories,
  collections,
  featured as staticFeatured,
  bestSellers as staticBestSellers,
  testimonials,
  jewellery,
} from '../data/images';
import { formatInr, productPath } from '../data/catalog';
import { SHOP_CATEGORIES, categoryPath, getCategoryByName } from '../data/shopCategories';
import {
  PAGE_SEO,
  organizationJsonLd,
  websiteJsonLd,
} from '../data/seoConfig';
import { fetchCategories, fetchProducts } from '../services/api';
import { toggleWishlistSecure } from '../lib/wishlistAuth';
import '../styles/pages/storefront.css';
import '../styles/pages/Home.css';

const homeCategoryFallback = SHOP_CATEGORIES.filter((c) => c.group === 'type').slice(0, 4).map((c) => ({
  name: c.name,
  image: c.image,
}));

const HOME_CATEGORY_PREVIEW = 4;

const HERO_SLIDES = [
  {
    id: 'main',
    src: hero.main,
    alt: 'Gold chain necklaces close-up',
    // Match home hero framing — gold chains clear in center
    focus: '52% 42%',
    focusMobile: '50% 44%',
    thumbFocus: '52% 40%',
  },
  {
    id: 'thumb1',
    src: hero.thumb1,
    alt: 'Antique necklace with green kemp stones',
    // Keep full green kemp necklace visible (avoid top crop)
    focus: '50% 38%',
    focusMobile: '50% 36%',
    thumbFocus: '50% 34%',
  },
  {
    id: 'thumb2',
    src: hero.thumb2,
    alt: 'Floral gold temple earring',
    // Keep floral earring in frame on the right, clear of left text
    focus: '64% 32%',
    focusMobile: '58% 34%',
    thumbFocus: '62% 30%',
  },
];

const Home = () => {
  const navigate = useNavigate();
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  const [categories, setCategories] = useState(homeCategoryFallback.length ? homeCategoryFallback : staticCategories);
  const [featured, setFeatured] = useState(staticFeatured);
  const [bestSellers, setBestSellers] = useState(staticBestSellers);
  const [sellerIndex, setSellerIndex] = useState(0);
  const [heroMobile, setHeroMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
  );
  const [heroSlides, setHeroSlides] = useState(HERO_SLIDES);
  const sellersViewportRef = useRef(null);
  const { toggleWishlist, isWishlisted } = useWishlist();
  const visibleCategories = categories.slice(0, HOME_CATEGORY_PREVIEW);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px)');
    const sync = () => setHeroMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const swapHero = (thumbIndex) => {
    const sideIndex = thumbIndex + 1;
    setHeroSlides((prev) => {
      const next = [...prev];
      const temp = next[0];
      next[0] = next[sideIndex];
      next[sideIndex] = temp;
      return next;
    });
  };

  const activeHero = heroSlides[0];
  const heroObjectPosition = heroMobile
    ? activeHero.focusMobile || activeHero.focus || '50% 46%'
    : activeHero.focus || '48% 48%';

  const renderHeart = (item) => {
    const id = item.slug || item.name;
    const active = isWishlisted(id);
    return (
      <button
        type="button"
        className={`wishlist-heart-btn${active ? ' active' : ''}`}
        aria-label={active ? `Remove ${item.name} from wishlist` : `Add ${item.name} to wishlist`}
        aria-pressed={active}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleWishlistSecure({
            product: item,
            productId: id,
            isWishlisted,
            toggleWishlist,
            navigate,
            returnTo: '/',
          });
        }}
      >
        <Heart size={17} />
      </button>
    );
  };

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([fetchProducts(), fetchCategories()]).then(([productResult, categoryResult]) => {
      if (cancelled) return;

      if (productResult.status === 'fulfilled') {
        const active = (productResult.value.data || []).filter((product) => product.status === 'Active');
        if (active.length) {
          const cards = active.map((product, index) => ({
            name: product.name,
            price: formatInr(product.discountPrice > 0 ? product.discountPrice : product.price),
            image: product.images?.[0] || jewellery.img01,
            slug: product.slug,
            rating: '4.9',
            tall: index % 2 === 0,
          }));
          setFeatured(cards.slice(0, 4));
          setBestSellers(cards);
        }
      }

      if (categoryResult.status === 'fulfilled') {
        const activeCategories = (categoryResult.value.data || []).filter(
          (category) => category.status !== 'Inactive'
        );
        if (activeCategories.length) {
          setCategories(
            activeCategories.map((category) => ({
              name: category.name,
              image: category.image || jewellery.img05,
            }))
          );
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Arrow illa — segment click / swipe panna sellers move aagum
  const sellerStep = () => {
    const viewport = sellersViewportRef.current;
    if (!viewport) return 0;
    const card = viewport.querySelector('.stagger-card');
    if (!card) return 0;
    const track = viewport.querySelector('.stagger-track');
    const gap = track ? parseFloat(window.getComputedStyle(track).gap) || 22 : 22;
    return card.getBoundingClientRect().width + gap;
  };

  const scrollToSeller = (index) => {
    const viewport = sellersViewportRef.current;
    const step = sellerStep();
    if (!viewport || !step) return;
    viewport.scrollTo({ left: index * step, behavior: 'smooth' });
    setSellerIndex(index);
  };

  const handleSellersScroll = () => {
    const viewport = sellersViewportRef.current;
    const step = sellerStep();
    if (!viewport || !step) return;
    const index = Math.round(viewport.scrollLeft / step);
    setSellerIndex(Math.max(0, Math.min(index, bestSellers.length - 1)));
  };

  const visibleTestimonials = [
    testimonials[testimonialIndex],
    testimonials[(testimonialIndex + 1) % testimonials.length],
    testimonials[(testimonialIndex + 2) % testimonials.length],
  ];

  const homeSeo = PAGE_SEO.home;

  return (
    <div className="storefront">
      <Seo
        title={homeSeo.title}
        description={homeSeo.description}
        path={homeSeo.path}
        keywords={homeSeo.keywords}
        image={hero.main}
      />
      <JsonLd id="home-org" data={[organizationJsonLd(), websiteJsonLd()]} />
      <StoreHeader />

      {/* Hero — click a side thumb to swap it with the large background */}
      <section className="hero" data-hero-mobile={heroMobile ? 'true' : 'false'}>
        <img
          key={activeHero.src}
          src={activeHero.src}
          alt={activeHero.alt}
          className="hero-bg"
          style={{ objectPosition: heroObjectPosition }}
          fetchPriority="high"
        />
        <div className="hero-overlay" />
        <div className="hero-content">
          <h1>
            <span>Fashion Jewellery</span>
            <em>in Chennai</em>
          </h1>
          <p className="hero-copy">
            <span>Nandys Aura — fashion &amp; imitation jewellery online, with a showroom in Chennai.</span>
            <span>Shop necklaces, earrings, rings and bangles for everyday and festive wear.</span>
          </p>
          <Link to="/collections" className="hero-cta">
            Shop Fashion Jewellery
          </Link>
        </div>
        <div className="hero-thumbs">
          {heroSlides.slice(1).map((slide, index) => (
            <button
              key={`${slide.id}-${index}`}
              type="button"
              className="hero-thumb-btn"
              onClick={() => swapHero(index)}
              aria-label={`Show larger: ${slide.alt}`}
            >
              <img
                src={slide.src}
                alt={slide.alt}
                style={{
                  objectPosition:
                    slide.thumbFocus || slide.focusMobile || slide.focus || 'center',
                }}
              />
            </button>
          ))}
        </div>
      </section>

      {/* Shop by Category — 4 cards; View All Collections → shop */}
      <section className="section category-section" id="shop">
        <div className="store-container">
          <div className="section-head center category-section__head">
            <h2 className="section-title">Shop By Antique Category</h2>
            <Link to="/collections" className="text-link collections-link">
              View All Collections <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="category-grid">
            {visibleCategories.map((cat) => (
              <Link
                key={cat.name}
                to={getCategoryByName(cat.name) ? categoryPath(cat.name) : '/collections'}
                className="category-card"
              >
                <img src={cat.image} alt={`${cat.name} fashion jewellery`} loading="lazy" />
                <span>{cat.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Sophisticated Collections */}
      <section className="section collections-section" id="collections">
        <div className="store-container">
          <div className="section-head center collections-head">
            <span className="pill">Heritage Arrivals</span>
            <h2 className="section-title collections-title">
              Antique Collections for
              <br />
              Every Occasion
            </h2>
            <Link to="/collections" className="text-link collections-link">
              View All Collections <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="collections-mosaic">
            {collections.map((item) => (
              <Link key={item.slot} to="/collections" className={`mosaic-cell mosaic-${item.slot}`}>
                <img src={item.image} alt={item.alt} />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Creating Crafting & Wearing */}
      <section className="section featured-section" id="featured">
        <div className="store-container">
          <div className="section-head row">
            <div>
              <span className="pill">Featured Antique Pieces</span>
              <h2 className="section-title">Cast, Carved &amp; Hand-Finished.</h2>
            </div>
            <Link to="/collections" className="text-link underline">
              VIEW COLLECTION
            </Link>
          </div>
          <div className="product-row">
            {featured.map((item) => (
              <Link
                key={item.slug || item.name}
                to={productPath(item)}
                className="product-card"
              >
                {renderHeart(item)}
                <img src={item.image} alt={`${item.name} — Nandys Aura fashion jewellery`} loading="lazy" />
                <div className="product-meta">
                  <span>{item.name}</span>
                  <strong>{item.price}</strong>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Best Sellers */}
      <section className="section bestsellers-section" id="bestsellers">
        <div className="store-container">
          <div className="section-head row">
            <div>
              <span className="pill">Most Loved</span>
              <h2 className="section-title bestsellers-title">
                <span>Best selling fashion jewellery</span>
                <span>&amp; trending pieces</span>
              </h2>
              <p className="section-sub" style={{ marginTop: '0.75rem' }}>
                <Link to="/bestsellers">View all best sellers</Link>
              </p>
            </div>
          </div>
          <div className="bestsellers-frame">
            <div className="bestsellers-viewport" ref={sellersViewportRef} onScroll={handleSellersScroll}>
            <div className="stagger-track">
              {bestSellers.map((item, i) => (
                <Link
                  key={`${item.slug || item.name}-${i}`}
                  to={productPath(item)}
                  className={`stagger-card ${item.tall ? 'tall' : ''} ${i % 2 === 1 ? 'offset-1' : ''}`}
                >
                  {renderHeart(item)}
                  <div className="stagger-meta">
                    <div>
                      <h3>{item.name}</h3>
                      <span className="rating">
                        <Star size={14} fill="#E8B923" stroke="none" /> {item.rating}
                      </span>
                    </div>
                    <strong>{item.price}</strong>
                  </div>
                  <img src={item.image} alt={item.name} />
                </Link>
              ))}
            </div>
          </div>
            {/* Arrow-ku badhila segment navigation */}
            <div className="seller-controls">
              <span className="seller-hint">
                <MoveHorizontal size={15} /> Swipe to explore
              </span>
              <div className="seller-segments" role="tablist" aria-label="Best sellers">
                {bestSellers.map((item, i) => (
                  <button
                    key={`${item.slug || item.name}-seg-${i}`}
                    type="button"
                    className={`seller-seg ${i === sellerIndex ? 'active' : ''}`}
                    aria-label={`Show ${item.name}`}
                    aria-current={i === sellerIndex}
                    onClick={() => scrollToSeller(i)}
                  />
                ))}
              </div>
              <span className="seller-count">
                {String(sellerIndex + 1).padStart(2, '0')} / {String(bestSellers.length).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section testimonials-section">
        <div className="store-container">
          <div className="section-head center">
            <span className="pill">Wearer Stories</span>
            <h2 className="section-title">Loved like an heirloom</h2>
            <p className="section-sub">
              Brides, festive wearers and collectors who treasure our antique pieces.
            </p>
          </div>
          <div className="testimonial-grid">
            {visibleTestimonials.map((t) => (
              <article key={t.name} className="testimonial-card">
                <div className="stars">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} size={14} fill="currentColor" stroke="none" />
                  ))}
                </div>
                <div className="testimonial-user">
                  <img src={t.avatar} alt={t.name} />
                  <div>
                    <strong>{t.name}</strong>
                    <span>{t.role}</span>
                  </div>
                </div>
                <span className="quote-mark">“</span>
                <p>{t.quote}</p>
              </article>
            ))}
          </div>
          <div className="testimonial-dots" role="tablist" aria-label="Feedback">
            {testimonials.map((item, index) => (
              <button
                key={item.name}
                type="button"
                className={`testimonial-dot ${index === testimonialIndex ? 'active' : ''}`}
                aria-label={`Show feedback from ${item.name}`}
                onClick={() => setTestimonialIndex(index)}
              />
            ))}
          </div>
        </div>
      </section>

      <StoreFooter />
    </div>
  );
};

export default Home;
