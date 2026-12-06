import React from 'react';
import { Link } from 'react-router-dom';
import { Gem, Sparkles, Heart, Star, ArrowRight } from 'lucide-react';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import JsonLd from '../components/seo/JsonLd';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import { PAGE_SEO, FAQS, faqJsonLd, organizationJsonLd } from '../data/seoConfig';
import { categoryPath } from '../data/shopCategories';
import ctaBannerBg from '../assets/jewellery/cta-banner-bg.jpg';
import '../styles/pages/storefront.css';
import '../styles/pages/About.css';
import '../styles/pages/Contact.css';

const aboutImages = {
  hero: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&q=80&w=1400',
  story: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&q=80&w=800',
  materials: 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&q=80&w=800',
  shaping: 'https://images.unsplash.com/photo-1531995811006-35cb42e1a022?auto=format&fit=crop&q=80&w=800',
  finishing: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&q=80&w=800',
  ctaBg: ctaBannerBg,
};

const About = () => {
  const seo = PAGE_SEO.about;

  return (
    <div className="storefront">
      <Seo
        title={seo.title}
        description={seo.description}
        path={seo.path}
        keywords={seo.keywords}
      />
      <JsonLd id="about-org" data={[organizationJsonLd(), faqJsonLd(FAQS)]} />
      <StoreHeader />

      {/* 1. Hero Header Section */}
      <section className="about-hero-section">
        <div className="store-container">
          <div className="about-hero-head text-center">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                { name: 'About', path: '/about' },
              ]}
            />
            <h1 className="about-page-title">
              About <em>Nandys Aura</em>
            </h1>
            <p className="about-page-sub">
              Fashion and imitation jewellery from Chennai — designed for everyday elegance and
              quiet confidence.
            </p>
          </div>

          <div className="about-hero-statement text-center">
            <h2 className="about-statement-headline">
              Pieces made to be <em>worn every day</em>,
              <br />
              and loved for years.
            </h2>
            <p className="about-statement-body">
              Nandys Aura is a fashion / imitation jewellery brand with a physical showroom in
              Chennai, Tamil Nadu. We create wearable necklaces, earrings, rings and bangles —
              refined lines and soft finishes made to layer, gift and wear with ease. These are not
              solid gold, diamond or silver fine jewellery.
            </p>
          </div>

          <div className="about-hero-banner">
            <img
              src={aboutImages.hero}
              alt="Model wearing a minimalist jewellery necklace"
              className="about-banner-img"
            />
          </div>
        </div>
      </section>

      {/* 2. Our Story Section */}
      <section className="about-story-section">
        <div className="store-container">
          <div className="about-story-grid">
            <div className="about-story-media">
              <img
                src={aboutImages.story}
                alt="Flatlay of handcrafted minimalist jewellery and studio tools"
              />
            </div>
            <div className="about-story-copy">
              <span className="about-pill">Our Story</span>
              <h2 className="about-section-title">
                It began with a love for
                <br />
                quiet, beautiful pieces.
              </h2>
              <p className="story-para">
                Nandys Aura began when we looked for jewellery that felt modern yet lasting —
                clean silhouettes that never shouted, only elevated every look. Friends asked
                for their own, and a small studio slowly took shape.
              </p>
              <p className="story-para">
                Today our small team still works the same way: fewer pieces, thoughtfully
                designed and finished by hand so they stay effortless for years to come.
              </p>
              <span className="story-signature">— Nandys Aura Founder</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Our Craftsmanship Section */}
      <section className="about-craft-section">
        <div className="store-container">
          <div className="craft-head-row">
            <div>
              <span className="about-pill">Our Craftsmanship</span>
              <h2 className="about-section-title">
                Every detail, finished by hand.
              </h2>
            </div>
            <p className="craft-sub-text">
              Each piece passes through careful hands before it reaches yours.
            </p>
          </div>

          <div className="craft-cards-grid">
            <div className="craft-card">
              <div className="craft-media-wrap">
                <img src={aboutImages.materials} alt="Minimalist jewellery materials and finishes" />
              </div>
              <h3 className="craft-card-title">Materials</h3>
              <p className="craft-card-text">
                Thoughtfully chosen metals with soft, refined finishes and skin-friendly
                materials — light to wear, never overdone.
              </p>
            </div>

            <div className="craft-card">
              <div className="craft-media-wrap">
                <img src={aboutImages.shaping} alt="Artisan shaping minimalist jewellery at a workbench" />
              </div>
              <h3 className="craft-card-title">Shaping</h3>
              <p className="craft-card-text">
                Each form is shaped with clean lines and balanced proportions so every piece
                feels intentional and easy to style.
              </p>
            </div>

            <div className="craft-card">
              <div className="craft-media-wrap">
                <img src={aboutImages.finishing} alt="Artisan finishing minimalist jewellery by hand" />
              </div>
              <h3 className="craft-card-title">Finishing</h3>
              <p className="craft-card-text">
                Hand-finished and inspected piece by piece so the polish, edges and feel stay
                consistently refined.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Our Values Section */}
      <section className="about-values-section">
        <div className="store-container text-center">
          <span className="about-pill center-pill">Our Values</span>
          <h2 className="about-section-title center-title">What we hold to</h2>

          <div className="values-cards-grid">
            <div className="value-card">
              <div className="value-icon-circle">
                <Gem size={22} strokeWidth={1.5} />
              </div>
              <h3 className="value-card-title">True minimal character</h3>
              <p className="value-card-text">
                Clean silhouettes and quiet detail — never loud, cluttered or overdesigned.
              </p>
            </div>

            <div className="value-card">
              <div className="value-icon-circle">
                <Sparkles size={22} strokeWidth={1.5} />
              </div>
              <h3 className="value-card-title">Timeless design</h3>
              <p className="value-card-text">
                Modern, wearable forms made to layer for everyday looks and special moments.
              </p>
            </div>

            <div className="value-card">
              <div className="value-icon-circle">
                <Heart size={22} strokeWidth={1.5} />
              </div>
              <h3 className="value-card-title">Genuine care</h3>
              <p className="value-card-text">
                Simple care guidance, thoughtful support and a real person ready to help.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Testimonials Review Quote Section */}
      <section className="about-quote-section">
        <div className="store-container text-center">
          <div className="quote-featured-block">
            <blockquote className="featured-quote-serif">
              “The pieces feel so light and elegant — I wear them every day and they still look new.”
            </blockquote>
            <span className="featured-quote-author">PRIYA SHARMA · MUMBAI</span>
          </div>

          <div className="about-reviews-divider" />

          <div className="reviews-trio-grid">
            <div className="review-trio-item">
              <div className="review-stars-row">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={14} fill="#bfa15f" stroke="none" />
                ))}
              </div>
              <p className="review-trio-body">
                Beautiful packaging, and the minimal necklace layered perfectly with my everyday look.
              </p>
              <span className="review-trio-buyer">Ananya R. · Verified buyer</span>
            </div>

            <div className="review-trio-item">
              <div className="review-stars-row">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={14} fill="#bfa15f" stroke="none" />
                ))}
              </div>
              <p className="review-trio-body">
                They exchanged my bracelet for the right size quickly, and the team was so warm to deal with.
              </p>
              <span className="review-trio-buyer">Meera K. · Verified buyer</span>
            </div>

            <div className="review-trio-item">
              <div className="review-stars-row">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} size={14} fill="#bfa15f" stroke="none" />
                ))}
              </div>
              <p className="review-trio-body">
                A gift that felt truly personal. Exceptional quality for the price.
              </p>
              <span className="review-trio-buyer">Rhea S. · Verified buyer</span>
            </div>
          </div>
        </div>
      </section>

      <section className="about-story-section" aria-labelledby="about-faq-heading">
        <div className="store-container">
          <span className="about-pill">GEO &amp; brand FAQs</span>
          <h2 id="about-faq-heading" className="about-section-title">
            Good to know about Nandys Aura
          </h2>
          <p className="story-para" style={{ maxWidth: '52ch', marginBottom: '1.5rem' }}>
            Clear answers for shoppers looking for a jewellery shop in Chennai or fashion jewellery
            online. Shop{' '}
            <Link to={categoryPath('everyday-essentials')}>minimal jewellery</Link>,{' '}
            <Link to={categoryPath('earrings')}>fashion earrings</Link>, or{' '}
            <Link to="/contact">contact our Chennai showroom</Link>.
          </p>
          <div className="contact-faq-list">
            {FAQS.map((item) => (
              <details key={item.question} className="contact-faq-item">
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Find the piece banner CTA */}
      <section className="about-cta-banner">
        <img
          src={aboutImages.ctaBg}
          alt="Handcrafted fashion jewellery — necklaces, earrings and bracelets from Nandys Aura"
          className="cta-banner-bg-img"
          loading="lazy"
        />
        <div className="cta-banner-overlay" />
        <div className="cta-banner-content">
          <h2 className="cta-banner-headline">
            Find the piece that becomes
            <br />
            <span className="cta-gold-accent">yours</span>
            <span className="cta-period-white">.</span>
          </h2>
          <p className="cta-banner-sub">
            Necklaces, earrings, rings and bracelets — fashion jewellery ready to wear.
          </p>
          <Link to="/collections" className="cta-banner-btn">
            EXPLORE FASHION JEWELLERY <ArrowRight size={15} strokeWidth={1.75} />
          </Link>
        </div>
      </section>

      <StoreFooter />
    </div>
  );
};

export default About;
