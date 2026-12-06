import React from 'react';
import { Link } from 'react-router-dom';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import {
  CARE_POLICY,
  SALES_POLICY,
  SHIPPING_POLICY,
  SUPPORT_EMAIL,
} from '../data/storePolicies';
import { PAGE_SEO } from '../data/seoConfig';
import '../styles/pages/storefront.css';
import '../styles/pages/ReturnsPolicy.css';

const ReturnsPolicy = () => {
  const seo = PAGE_SEO.returns;

  return (
    <div className="storefront">
      <Seo
        title={seo.title}
        description={seo.description}
        path={seo.path}
        keywords={seo.keywords}
      />
      <StoreHeader />

      <main className="returns-page">
        <div className="store-container">
          <header className="returns-hero">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                { name: 'Terms & Conditions', path: '/returns-policy' },
              ]}
            />
            <p className="returns-eyebrow">Customer care</p>
            <h1>Terms &amp; Conditions</h1>
            <p>
              Clear guidelines for shipping, care, and sales — so every Nandys Aura piece arrives
              and stays as beautiful as intended.
            </p>
          </header>

          <div className="returns-grid">
            <section className="returns-block">
              <h2>Shipping</h2>
              <ul>
                {SHIPPING_POLICY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>

            <section className="returns-block">
              <h2>Sales policy</h2>
              <ul>
                {SALES_POLICY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>
                  For order support only (not returns/refunds), contact{' '}
                  <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
                </li>
              </ul>
            </section>

            <section className="returns-block">
              <h2>Care &amp; Warranty</h2>
              <ul>
                {CARE_POLICY.map((line) => (
                  <li key={line}>{line}</li>
                ))}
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
