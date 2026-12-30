import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Collections from './pages/Collections';
import AllCollections from './pages/AllCollections';
import JustArrived from './pages/JustArrived';
import BestSellers from './pages/BestSellers';
import ProductDetail from './pages/ProductDetail';
import CategoryShop from './pages/CategoryShop';
import About from './pages/About';
import Cart from './pages/Cart';
import Shipping from './pages/Shipping';
import Payment from './pages/Payment';
import PaymentReturn from './pages/PaymentReturn';
import OrderConfirmed from './pages/OrderConfirmed';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import Contact from './pages/Contact';
import ReturnsPolicy from './pages/ReturnsPolicy';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Categories from './pages/Categories';
import Orders from './pages/Orders';
import Customers from './pages/Customers';
import Offers from './pages/Offers';
import Reviews from './pages/Reviews';
import Faqs from './pages/Faqs';
import Reports from './pages/Reports';
import Inventory from './pages/Inventory';
import Payments from './pages/Payments';
import Settings from './pages/Settings';
import CookieConsent from './components/store/CookieConsent';
import AdminLogin from './pages/AdminLogin';
import UserLogin from './pages/UserLogin';
import Account from './pages/Account';
import RequireStoreUser from './components/store/RequireStoreUser';
import Wishlist from './pages/Wishlist';
import FestivalOfferPopup from './components/store/FestivalOfferPopup';
import NotFound from './pages/NotFound';
import Seo from './components/seo/Seo';
import { isAdminLoggedIn } from './data/adminAuth';
import { loadShippingSettings, loadStoreSettings } from './data/storeSettings';
import 'sweetalert2/dist/sweetalert2.min.css';
import './styles/pages/AdminLayout.css';
import './styles/components/AdminShared.css';
import './styles/components/Toast.css';

/** Block indexing of private / transactional routes. */
function NoIndex({ title, path, children }) {
  return (
    <>
      <Seo title={title} description="Private Nandys Aura page." path={path} noindex nofollow />
      {children}
    </>
  );
}

function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  // Sidebar starts collapsed on every screen — hover/touch opens it.
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [sidebarDragWidth, setSidebarDragWidth] = useState(null);
  const [sidebarHoverOpen, setSidebarHoverOpen] = useState(false);

  useEffect(() => {
    setSearchTerm(searchParams.get('q') || '');
  }, [location.pathname, searchParams]);

  const submitAdminSearch = (event) => {
    event?.preventDefault?.();
    const q = searchTerm.trim();
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    const path = location.pathname;

    if (path.includes('/orders') || /^ord[-_]?/i.test(q)) {
      navigate(`/admin/orders${qs}`);
      return;
    }
    if (path.includes('/customers')) {
      navigate(`/admin/customers${qs}`);
      return;
    }
    if (path.includes('/categories')) {
      navigate(`/admin/categories${qs}`);
      return;
    }
    navigate(`/admin/products${qs}`);
  };

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth <= 1024) {
        setSidebarExpanded(false);
        setSidebarHoverOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (window.innerWidth <= 768) {
      setSidebarExpanded(false);
      setSidebarHoverOpen(false);
    }
  }, [location.pathname]);

  if (!isAdminLoggedIn()) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  const sidebarOpen = sidebarExpanded || sidebarHoverOpen;

  return (
    <div className={`app-container${sidebarOpen ? ' sidebar-is-open' : ''}`}>
      {sidebarOpen && (
        <button
          type="button"
          className="admin-sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => {
            setSidebarExpanded(false);
            setSidebarHoverOpen(false);
          }}
        />
      )}
      <Sidebar
        expanded={sidebarExpanded}
        onToggle={() => setSidebarExpanded((open) => !open)}
        onSetExpanded={setSidebarExpanded}
        dragWidth={sidebarDragWidth}
        setDragWidth={setSidebarDragWidth}
        hoverOpen={sidebarHoverOpen}
        onHoverChange={setSidebarHoverOpen}
      />
      <div
        className={`main-content ${sidebarOpen ? '' : 'sidebar-collapsed'}`}
        style={
          sidebarDragWidth != null
            ? { marginLeft: `${sidebarDragWidth}px`, transition: 'none' }
            : undefined
        }
      >
        <Navbar
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onSearchSubmit={submitAdminSearch}
          onToggleSidebar={() => {
            setSidebarHoverOpen(false);
            setSidebarExpanded((open) => !open);
          }}
          sidebarOpen={sidebarOpen}
        />
        <div className="page-wrapper">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="orders" element={<Orders />} />
            <Route path="customers" element={<Customers />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="faqs" element={<Faqs />} />
            <Route path="offers" element={<Offers />} />
            <Route path="reports" element={<Reports />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="payments" element={<Payments />} />
            <Route path="settings" element={<Settings />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = hash.slice(1);
      const scrollToSection = () => {
        const section = document.getElementById(id);
        if (section) {
          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo(0, 0);
        }
      };
      // Wait a tick so settings sections are in the DOM before scrolling.
      const timer = window.setTimeout(scrollToSection, 50);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);

  return null;
}

function App() {
  useEffect(() => {
    loadStoreSettings().catch(() => {});
    loadShippingSettings().catch(() => {});
    const refresh = () => {
      loadStoreSettings().catch(() => {});
      loadShippingSettings().catch(() => {});
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return (
    <Router>
      <CartProvider>
       <WishlistProvider>
        <ScrollToTop />
        <FestivalOfferPopup />
        <CookieConsent />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/collections" element={<Collections />} />
          <Route path="/all-collections" element={<AllCollections />} />
          <Route path="/just-arrived" element={<JustArrived />} />
          <Route path="/bestsellers" element={<BestSellers />} />
          <Route path="/product/:slug" element={<ProductDetail />} />
          <Route path="/shop/:categorySlug" element={<CategoryShop />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/returns-policy" element={<ReturnsPolicy />} />
          <Route
            path="/cart"
            element={
              <NoIndex title="Cart" path="/cart">
                <Cart />
              </NoIndex>
            }
          />
          <Route
            path="/login"
            element={
              <NoIndex title="Sign in" path="/login">
                <UserLogin />
              </NoIndex>
            }
          />
          <Route
            path="/account"
            element={
              <NoIndex title="Account" path="/account">
                <Account />
              </NoIndex>
            }
          />
          <Route
            path="/wishlist"
            element={
              <NoIndex title="Wishlist" path="/wishlist">
                <Wishlist />
              </NoIndex>
            }
          />
          <Route
            path="/checkout/shipping"
            element={
              <NoIndex title="Checkout shipping" path="/checkout/shipping">
                <RequireStoreUser>
                  <Shipping />
                </RequireStoreUser>
              </NoIndex>
            }
          />
          <Route
            path="/checkout/payment"
            element={
              <NoIndex title="Checkout payment" path="/checkout/payment">
                <RequireStoreUser>
                  <Payment />
                </RequireStoreUser>
              </NoIndex>
            }
          />
          <Route
            path="/checkout/payment-return"
            element={
              <NoIndex title="Payment return" path="/checkout/payment-return">
                <PaymentReturn />
              </NoIndex>
            }
          />
          <Route
            path="/checkout/confirmation"
            element={
              <NoIndex title="Order confirmation" path="/checkout/confirmation">
                <RequireStoreUser>
                  <OrderConfirmed />
                </RequireStoreUser>
              </NoIndex>
            }
          />
          <Route
            path="/account/orders"
            element={
              <NoIndex title="Orders" path="/account/orders">
                <Account />
              </NoIndex>
            }
          />
          <Route
            path="/admin/login"
            element={
              <NoIndex title="Admin login" path="/admin/login">
                <AdminLogin />
              </NoIndex>
            }
          />
          <Route
            path="/admin/*"
            element={
              <NoIndex title="Admin" path="/admin">
                <AdminLayout />
              </NoIndex>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
       </WishlistProvider>
      </CartProvider>
    </Router>
  );
}

export default App;
