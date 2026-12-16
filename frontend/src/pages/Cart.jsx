import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import CheckoutStepper from '../components/checkout/CheckoutStepper';
import OrderSummary from '../components/checkout/OrderSummary';
import { formatMoney } from '../data/checkout';
import { productPath, toStoreProduct } from '../data/catalog';
import { fetchProducts } from '../services/api';
import { useCart } from '../context/CartContext';
import {
  isStoreLoggedIn,
  loginPathWithRedirect,
  promptStoreLogin,
} from '../lib/requireStoreLogin';
import '../styles/pages/storefront.css';
import '../styles/pages/Checkout.css';

const Cart = () => {
  const navigate = useNavigate();
  const { items, updateQty, removeItem, addItem } = useCart();
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetchProducts()
      .then((res) => {
        if (cancelled) return;
        const inCart = new Set(items.map((line) => String(line.id)));
        const picks = (res.data || [])
          .filter((p) => p.status === 'Active' && Number(p.stock) > 0)
          .filter((p) => {
            const keys = [p.slug, p._id, String(p._id)].filter(Boolean);
            return !keys.some((k) => inCart.has(String(k)));
          })
          .slice(0, 3)
          .map((p) => {
            const mapped = toStoreProduct(p);
            return {
              id: mapped.id,
              title: mapped.title,
              meta: mapped.specs?.purity || mapped.specs?.ringType || 'Antique finish',
              sku: mapped.sku || String(mapped.id).toUpperCase(),
              unitPrice: mapped.unitPrice || 0,
              currency: 'INR',
              image: mapped.images[0],
              stock: mapped.stock || 8,
              path: productPath(mapped),
            };
          });
        setSuggestions(picks);
      })
      .catch(() => {
        if (!cancelled) setSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [items]);

  const goCheckout = async () => {
    if (!items.length) return;
    if (isStoreLoggedIn()) {
      navigate('/checkout/shipping');
      return;
    }
    const auth = await promptStoreLogin({
      title: 'Sign in to checkout',
      text: 'Sign in to add your delivery address and pay securely.',
      confirmText: 'Sign in',
      cancelText: 'Cancel',
    });
    if (auth.goLogin) {
      navigate(loginPathWithRedirect('/checkout/shipping'));
    }
  };

  const handleSuggestAdd = async (item) => {
    const auth = await promptStoreLogin({
      title: 'Sign in to add to cart',
      text: 'Sign in first to add pieces and checkout — like Amazon.',
      confirmText: 'Sign in',
      cancelText: 'Cancel',
    });
    if (!auth.loggedIn) {
      if (auth.goLogin) navigate(loginPathWithRedirect('/cart'));
      return;
    }
    addItem({ ...item, qty: 1 });
  };

  return (
    <div className="storefront co-page">
      <StoreHeader />
      <main className="co-main">
        <div className="store-container">
          <header className="co-top">
            <h1>Your Cart</h1>
            <CheckoutStepper current="cart" />
          </header>

          <Link to="/collections" className="co-back">
            <ArrowLeft size={15} />
            Continue Shopping
          </Link>

          <div className="co-grid">
            <div className="co-primary">
              {items.length === 0 ? (
                <section className="co-card co-empty">
                  <h2>Your cart is empty</h2>
                  <p>Explore the collection and add a piece you love.</p>
                  <Link to="/collections" className="co-text-btn">
                    Browse collections
                  </Link>
                </section>
              ) : (
                <ul className="co-items">
                  {items.map((item) => {
                    const lineTotal = item.unitPrice * item.qty;
                    const lowStock = item.stock <= 3;
                    return (
                      <li key={item.id} className="co-item">
                        <img src={item.image} alt={item.title} />
                        <div className="co-item-copy">
                          <h2>{item.title}</h2>
                          <p>{item.meta}</p>
                          <p className="co-sku">SKU: {item.sku}</p>
                          <p className={lowStock ? 'co-stock is-low' : 'co-stock'}>
                            <span />
                            {lowStock ? `Only ${item.stock} left` : 'In Stock'}
                          </p>
                        </div>
                        <div className="co-item-price">
                          <strong>{formatMoney(lineTotal, item.currency)}</strong>
                          {item.qty > 1 && (
                            <span>{formatMoney(item.unitPrice, item.currency)} each</span>
                          )}
                        </div>
                        <div className="co-qty" aria-label={`Quantity for ${item.title}`}>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.qty - 1)}
                            aria-label={
                              item.qty <= 1
                                ? `Remove ${item.title} from cart`
                                : `Decrease ${item.title} quantity`
                            }
                          >
                            −
                          </button>
                          <span>{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.qty + 1)}
                            disabled={item.qty >= item.stock}
                            aria-label={`Increase ${item.title} quantity`}
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          className="co-remove"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.title}`}
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {suggestions.length > 0 ? (
                <section className="co-look">
                  <h2>Complete the look</h2>
                  <div className="co-look-grid">
                    {suggestions.map((item) => (
                      <article key={item.id} className="co-look-card">
                        <Link to={item.path} className="co-look-card-link">
                          <img src={item.image} alt={item.title} />
                        </Link>
                        <div className="co-look-meta">
                          <div>
                            <Link to={item.path} style={{ color: 'inherit', textDecoration: 'none' }}>
                              <h3>{item.title}</h3>
                            </Link>
                            <p>{formatMoney(item.unitPrice, item.currency)}</p>
                          </div>
                          <button type="button" onClick={() => handleSuggestAdd(item)}>
                            + Add
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ) : (
                items.length > 0 && (
                  <section className="co-look co-look--empty">
                    <h2>Complete the look</h2>
                    <p style={{ fontSize: '0.9rem', opacity: 0.85 }}>More pieces coming soon.</p>
                  </section>
                )
              )}
            </div>

            <OrderSummary
              cta="Proceed to Checkout"
              onCta={goCheckout}
              showPromo
            />
          </div>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
};

export default Cart;