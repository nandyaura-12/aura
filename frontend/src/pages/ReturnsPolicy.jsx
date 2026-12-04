import React from 'react';
import { Link } from 'react-router-dom';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import '../styles/pages/storefront.css';
import '../styles/pages/ReturnsPolicy.css';

const ReturnsPolicy = () => {
  return (
    <div className="storefront">
      <StoreHeader />

      <main className="returns-page">
        <div className="store-container">
          <header className="returns-hero">
            <p className="returns-eyebrow">Customer care</p>
            <h1>Terms &amp; Conditions</h1>
            <p>
              Clear guidelines for returns, exchanges, shipping, and care — so every Nandys Aura
              piece arrives and stays as beautiful as intended.
            </p>
          </header>

          <div className="returns-grid">
            <section className="returns-block">
              <h2>Shipping</h2>
              <ul>
                <li>Shipping charges are calculated based on the distance and delivery pincode.</li>
                <li>Typical delivery window: 3–5 business days after dispatch.</li>
                <li>Orders are packed in protective gift-ready packaging.</li>
                <li>You will receive tracking details once the order ships.</li>
              </ul>
            </section>

            <section className="returns-block">
              <h2>Care &amp; Warranty</h2>
              <ul>
                <li>Keep antique-finish jewellery away from water, perfume, and chemicals.</li>
                <li>Wipe gently with a soft dry cloth after wear.</li>
                <li>Guarantee card is attached for each product as per the requirement of the product.</li>
              </ul>
            </section>
          </div>

          <div className="returns-cta">
            <p>Need help with an order?</p>
            <div className="returns-cta__actions">
              <Link to="/contact" className="returns-btn">
                Contact us
              </Link>
              <Link to="/account" className="returns-btn returns-btn--ghost">
                View my orders
              </Link>
            </div>
          </div>
        </div>
      </main>

      <StoreFooter />
    </div>
  );
};

export default ReturnsPolicy;
