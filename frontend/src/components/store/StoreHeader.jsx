import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Search, Heart, User, ShoppingBag, Menu, X, ChevronDown } from 'lucide-react';
import { brandLogo } from '../../data/images';
import { USER_CHANGED_EVENT } from '../../data/userAuth';
import { getSignedInStoreUser, isStoreLoggedIn } from '../../lib/requireStoreLogin';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { fetchOffers, fetchCategories, fetchProducts, CATEGORIES_CHANGED_EVENT } from '../../services/api';
import { suggestProducts } from '../../lib/productSearch';
import { productPath } from '../../data/catalog';
import {
  DEFAULT_STORE_SETTINGS,
  getStoreSettings,
  STORE_SETTINGS_CHANGED,
} from '../../data/storeSettings';
import {
  TYPE_CATEGORIES,
  OCCASION_CATEGORIES,
  categoryPath,
  groupCategoriesByMenu,
} from '../../data/shopCategories';
import '../../styles/components/StoreHeader.css';
import '../../styles/pages/Wishlist.css';

const fallbackMenuSections = groupCategoriesByMenu([
  ...TYPE_CATEGORIES,
  ...OCCASION_CATEGORIES,
]);

const StoreHeader = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [mobileCollectionsOpen, setMobileCollectionsOpen] = useState(false);
  const [menuSections, setMenuSections] = useState(fallbackMenuSections);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const collectionsRef = useRef(null);
  const searchSuggestRef = useRef(null);
  const headerRef = useRef(null);
  const marqueeGroupRef = useRef(null);
  const [marqueeGroupCount, setMarqueeGroupCount] = useState(2);
  const [banner, setBanner] = useState(() => {
    const settings = getStoreSettings();
    return settings.useCustomBanner
      ? settings.bannerText
      : DEFAULT_STORE_SETTINGS.bannerText;
  });
  const [bannerEnabled, setBannerEnabled] = useState(
    () => getStoreSettings().bannerEnabled !== false
  );
  const [user, setUser] = useState(() => getSignedInStoreUser());
  const [signedIn, setSignedIn] = useState(() => isStoreLoggedIn());
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();
  const visibleWishlistCount = signedIn ? wishlistCount : 0;
  const visibleCartCount = signedIn ? itemCount : 0;

  useEffect(() => {
    const refresh = () => {
      setSignedIn(isStoreLoggedIn());
      setUser(getSignedInStoreUser());
    };
    window.addEventListener(USER_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => {
    const applyCustomBanner = () => {
      const settings = getStoreSettings();
      setBannerEnabled(settings.bannerEnabled !== false);
      if (settings.useCustomBanner) {
        setBanner(settings.bannerText || DEFAULT_STORE_SETTINGS.bannerText);
      } else {
        setBanner(DEFAULT_STORE_SETTINGS.bannerText);
      }
    };
    applyCustomBanner();
    window.addEventListener(STORE_SETTINGS_CHANGED, applyCustomBanner);
    window.addEventListener('storage', applyCustomBanner);
    return () => {
      window.removeEventListener(STORE_SETTINGS_CHANGED, applyCustomBanner);
      window.removeEventListener('storage', applyCustomBanner);
    };
  }, []);

  useEffect(() => {
    // Desktop dropdown only — ignore clicks inside the mobile hamburger menu.
    if (!collectionsOpen || menuOpen) return undefined;
    const onPointerDown = (e) => {
      if (e.target.closest?.('.mobile-nav')) return;
      if (collectionsRef.current && !collectionsRef.current.contains(e.target)) {
        setCollectionsOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCollectionsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [collectionsOpen, menuOpen]);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const syncHeight = () => {
      document.documentElement.style.setProperty(
        '--store-header-height',
        `${el.offsetHeight}px`
      );
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--store-header-height');
    };
  }, [menuOpen, mobileCollectionsOpen, banner, bannerEnabled]);

  useEffect(() => {
    const syncMarqueeGroups = () => {
      const group = marqueeGroupRef.current;
      if (!group) return;
      const pairWidth = group.getBoundingClientRect().width;
      if (!pairWidth) return;
      const groupsPerHalf = Math.max(1, Math.ceil(window.innerWidth / pairWidth));
      setMarqueeGroupCount(groupsPerHalf * 2);
    };
    syncMarqueeGroups();
    window.addEventListener('resize', syncMarqueeGroups);
    return () => window.removeEventListener('resize', syncMarqueeGroups);
  }, [banner, marqueeGroupCount]);

  const closeCollections = () => setCollectionsOpen(false);

  // Sync header search only when landing on collections with ?q=
  useEffect(() => {
    if (location.pathname === '/collections') {
      setSearchQuery(searchParams.get('q') || '');
    }
  }, [location.pathname, searchParams]);

  const submitSearch = (event) => {
    event.preventDefault();
    const q = searchQuery.trim();
    setSuggestOpen(false);
    setMenuOpen(false);
    setMobileCollectionsOpen(false);
    if (!q) {
      navigate('/collections');
      return;
    }
    navigate(`/collections?q=${encodeURIComponent(q)}`);
  };

  useEffect(() => {
    let cancelled = false;
    fetchProducts()
      .then((res) => {
        if (!cancelled) {
          setCatalogProducts((res.data || []).filter((p) => p.status !== 'Draft'));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!suggestOpen) return undefined;
    const onPointerDown = (e) => {
      if (searchSuggestRef.current && !searchSuggestRef.current.contains(e.target)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [suggestOpen]);

  const searchSuggestions = searchQuery.trim().length >= 2
    ? suggestProducts(catalogProducts, searchQuery, 6)
    : [];

  useEffect(() => {
    let cancelled = false;
    const loadOfferBanner = () => {
      if (getStoreSettings().useCustomBanner) return;
      fetchOffers()
        .then((res) => {
          if (cancelled || getStoreSettings().useCustomBanner) return;
          const active = (res.data || []).find((offer) => offer.status === 'Active');
          if (!active) return;
          if (active.discountType === 'Percentage') {
            setBanner(`Flat ${active.discountValue}% off on VA for Online Gold Jewellery.`);
          } else {
            setBanner(
              `Flat ₹${Number(active.discountValue).toLocaleString('en-IN')} off on VA for Online Gold Jewellery.`
            );
          }
        })
        .catch(() => {});
    };
    loadOfferBanner();
    const onSettings = () => {
      if (getStoreSettings().useCustomBanner) return;
      loadOfferBanner();
    };
    window.addEventListener(STORE_SETTINGS_CHANGED, onSettings);
    return () => {
      cancelled = true;
      window.removeEventListener(STORE_SETTINGS_CHANGED, onSettings);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadNavCategories = () => {
      fetchCategories()
        .then((res) => {
          if (cancelled) return;
          const active = (res.data || [])
            .filter((category) => category.status !== 'Inactive')
            .sort(
              (a, b) =>
                new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
            );
          if (!active.length) return;
          setMenuSections(groupCategoriesByMenu(active));
        })
        .catch(() => {});
    };
    loadNavCategories();
    window.addEventListener(CATEGORIES_CHANGED_EVENT, loadNavCategories);
    return () => {
      cancelled = true;
      window.removeEventListener(CATEGORIES_CHANGED_EVENT, loadNavCategories);
    };
  }, []);

  const searchField = (className) => (
    <div className="store-search-wrap" ref={searchSuggestRef}>
      <form className={className} role="search" onSubmit={submitSearch}>
        <input
          type="search"
          placeholder="Search jewellery, SKU…"
          aria-label="Search"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setSuggestOpen(true);
          }}
          onFocus={() => setSuggestOpen(true)}
          enterKeyHint="search"
          autoComplete="off"
        />
        <button type="submit" className="store-search__btn" aria-label="Search">
          <Search size={16} aria-hidden="true" />
        </button>
      </form>
      {suggestOpen && searchSuggestions.length > 0 && (
        <ul className="store-search-suggest" role="listbox">
          {searchSuggestions.map((product) => {
            const path = productPath({ slug: product.slug, id: product.slug || product._id });
            return (
              <li key={product._id || product.slug}>
                <button
                  type="button"
                  role="option"
                  onClick={() => {
                    setSuggestOpen(false);
                    setMenuOpen(false);
                    navigate(path);
                  }}
                >
                  <span className="store-search-suggest__name">{product.name}</span>
                  {product.sku && (
                    <span className="store-search-suggest__sku">{product.sku}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <header className="store-header" ref={headerRef}>
      {/* 1. Logo first */}
      <div className="brand-bar">
        <div className="store-container brand-bar-inner">
          <Link to="/" className="brand-mark" aria-label="Nandys Aura home">
            <img src={brandLogo} alt="Nandys Aura" className="brand-logo-img" />
          </Link>

          {searchField('store-search')}

          <div className="brand-actions">
            <Link
              to="/wishlist"
              className={`wishlist-link${visibleWishlistCount > 0 ? ' active' : ''}`}
              aria-label={
                visibleWishlistCount
                  ? `Wishlist, ${visibleWishlistCount} ${visibleWishlistCount === 1 ? 'item' : 'items'}`
                  : 'Wishlist'
              }
              title="My Wishlist"
            >
              <Heart size={20} strokeWidth={1.5} />
              {visibleWishlistCount > 0 && <span className="wishlist-count">{visibleWishlistCount}</span>}
            </Link>
            <Link
              to="/cart"
              className="cart-link"
              aria-label={
                visibleCartCount
                  ? `Cart, ${visibleCartCount} ${visibleCartCount === 1 ? 'item' : 'items'}`
                  : 'Cart'
              }
            >
              <ShoppingBag size={20} strokeWidth={1.5} />
              {visibleCartCount > 0 && <span className="cart-count">{visibleCartCount}</span>}
            </Link>
            {user && (
              <Link
                to="/account/orders"
                className="orders-link"
                aria-label="My Orders"
                title="My Orders"
              >
                My Orders
              </Link>
            )}
            <Link
              to={user ? '/account' : '/login'}
              aria-label={user ? `Account — ${user.name}` : 'Login'}
              title={user ? `${user.name} · Account` : 'Login'}
              className="account-link"
            >
              {user ? (
                <span className="account-initial">{user.name?.charAt(0)?.toUpperCase() || 'U'}</span>
              ) : (
                <User size={20} strokeWidth={1.5} />
              )}
            </Link>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Menu"
              onClick={() => {
                setMenuOpen((v) => {
                  const next = !v;
                  if (!next) setMobileCollectionsOpen(false);
                  return next;
                });
              }}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile search — always visible below logo bar */}
      <div className="mobile-search-bar">
        <div className="store-container">{searchField('mobile-nav__search')}</div>
      </div>

      {/* 2. Collection navbar after logo */}
      <nav className="nav-links-bar">
        <div className="store-container nav-links-inner">
          <Link to="/">HOME</Link>
          <div
            className="nav-dropdown"
            ref={collectionsRef}
            onMouseEnter={() => setCollectionsOpen(true)}
            onMouseLeave={() => setCollectionsOpen(false)}
          >
            <button
              type="button"
              className="nav-dropdown__toggle"
              onClick={() => setCollectionsOpen((open) => !open)}
              aria-haspopup="true"
              aria-expanded={collectionsOpen}
            >
              COLLECTIONS
              <ChevronDown
                size={15}
                className={`nav-dropdown__chevron${collectionsOpen ? ' is-open' : ''}`}
              />
            </button>
            {collectionsOpen && (
              <div className="collections-dropdown">
                <div className="collections-dropdown__col">
                  <Link to="/just-arrived" onClick={closeCollections}>Just Arrived</Link>
                  <Link to="/all-collections" onClick={closeCollections}>All Collections</Link>
                  <Link to="/bestsellers" onClick={closeCollections}>Best Sellers</Link>
                </div>
                {menuSections.map((section) => (
                  <div className="collections-dropdown__col" key={section.menuName}>
                    <span className="collections-dropdown__label">{section.menuName}</span>
                    {section.categories.map((category) => (
                      <Link
                        key={category.slug || category._id}
                        to={categoryPath(category.slug || category.name)}
                        className="collections-dropdown__sub"
                        onClick={closeCollections}
                      >
                        {category.name}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
          <Link to="/about">ABOUT US</Link>
          <Link to="/contact">CONTACT US</Link>
          <Link to="/returns-policy">TERMS &amp; CONDITIONS</Link>
        </div>
      </nav>

      {/* 3. Offer bar below Collection navbar */}
      {bannerEnabled && (
        <div className="announce-bar" role="note" aria-label={banner}>
          <div className="announce-marquee" aria-hidden="true">
            {Array.from({ length: marqueeGroupCount }, (_, group) => (
              <div
                className="announce-marquee__group"
                key={group}
                ref={group === 0 ? marqueeGroupRef : undefined}
              >
                {[0, 1].map((copy) => (
                  <span className="announce-marquee__item" key={copy}>
                    {banner}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {menuOpen && (
        <div className="mobile-nav">
          <Link
            to="/"
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            HOME
          </Link>
          <button
            type="button"
            className="mobile-nav__toggle"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMobileCollectionsOpen((open) => !open);
            }}
            aria-expanded={mobileCollectionsOpen}
          >
            COLLECTIONS
            <ChevronDown
              size={15}
              className={`nav-dropdown__chevron${mobileCollectionsOpen ? ' is-open' : ''}`}
            />
          </button>
          {mobileCollectionsOpen && (
            <div className="mobile-nav__sub">
              <Link
                to="/just-arrived"
                onClick={() => {
                  setMenuOpen(false);
                  setMobileCollectionsOpen(false);
                }}
              >
                Just Arrived
              </Link>
              <Link
                to="/all-collections"
                onClick={() => {
                  setMenuOpen(false);
                  setMobileCollectionsOpen(false);
                }}
              >
                All Collections
              </Link>
              <Link
                to="/bestsellers"
                onClick={() => {
                  setMenuOpen(false);
                  setMobileCollectionsOpen(false);
                }}
              >
                Best Sellers
              </Link>
              {menuSections.map((section) => (
                <React.Fragment key={section.menuName}>
                  <span>{section.menuName}</span>
                  {section.categories.map((category) => (
                    <Link
                      key={category.slug || category._id}
                      to={categoryPath(category.slug || category.name)}
                      onClick={() => {
                        setMenuOpen(false);
                        setMobileCollectionsOpen(false);
                      }}
                    >
                      {category.name}
                    </Link>
                  ))}
                </React.Fragment>
              ))}
            </div>
          )}
          <Link
            to="/about"
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            ABOUT US
          </Link>
          <Link
            to="/contact"
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            CONTACT US
          </Link>
          <Link
            to="/returns-policy"
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            TERMS &amp; CONDITIONS
          </Link>
          <Link
            to="/wishlist"
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            WISHLIST{visibleWishlistCount ? ` (${visibleWishlistCount})` : ''}
          </Link>
          <Link
            to={user ? '/account/orders' : '/login'}
            onClick={() => {
              setMenuOpen(false);
              setMobileCollectionsOpen(false);
            }}
          >
            {user ? 'MY ORDERS' : 'LOGIN'}
          </Link>
        </div>
      )}
    </header>
  );
};

export default StoreHeader;
