import React from 'react';
import { Link } from 'react-router-dom';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import { PAGE_SEO } from '../data/seoConfig';
import { categoryPath } from '../data/shopCategories';
import '../styles/pages/storefront.css';

const NotFound = () => {
  const seo = PAGE_SEO.notFound;

  return (
    <div className="storefront">
      <Seo
        title={seo.title}
        description={seo.description}
        path="/"
        noindex
      />
      <StoreHeader />
      <main className="store-container" style={{ padding: '4rem 0 5rem', textAlign: 'center' }}>
        <p className="product-category-label" style={{ marginBottom: '0.5rem' }}>
          404
        </p>
        <h1 className="related-title-serif" style={{ marginBottom: '0.75rem' }}>
          Page not found
        </h1>
        <p className="product-lead-copy" style={{ maxWidth: '42ch', margin: '0 auto 1.75rem' }}>
          This link is unavailable. Browse fashion jewellery collections or visit our Chennai
          showroom contact page.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'center' }}>
          <Link to="/collections" className="hero-cta" style={{ textDecoration: 'none' }}>
            Shop collections
          </Link>
          <Link to={categoryPath('earrings')} style={{ alignSelf: 'center' }}>
            Fashion earrings
          </Link>
          <Link to="/contact" style={{ alignSelf: 'center' }}>
            Contact / showroom
          </Link>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
};

export default NotFound;
