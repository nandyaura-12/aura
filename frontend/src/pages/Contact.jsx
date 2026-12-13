import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Instagram,
  Facebook,
  Linkedin,
  ChevronDown,
  Mail,
  Phone,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import { toast } from '../lib/toast';
import StoreHeader from '../components/store/StoreHeader';
import StoreFooter from '../components/store/StoreFooter';
import Seo from '../components/seo/Seo';
import JsonLd from '../components/seo/JsonLd';
import Breadcrumbs from '../components/seo/Breadcrumbs';
import {
  getStoreSettings,
  phoneTelHref,
  STORE_SETTINGS_CHANGED,
  whatsappHref,
} from '../data/storeSettings';
import {
  PAGE_SEO,
  faqJsonLd,
  localBusinessJsonLd,
} from '../data/seoConfig';
import { categoryPath } from '../data/shopCategories';
import { useFaqs } from '../lib/useFaqs';
import '../styles/pages/storefront.css';
import '../styles/pages/Contact.css';

const CONTACT_INBOX = 'nandys.aura@gmail.com';

const SUBJECTS = [
  'Showroom visit / Chennai store enquiry',
  'Fashion jewellery enquiry',
  'Order support',
  'Finish care',
  'Wholesale / collaboration',
  'Feedback',
];

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  subject: '',
  message: '',
};

const PinterestIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="contact-pin-icon">
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 21c-1.2-1.1-2-2.6-2.2-4.2-.1-.6 0-1.3.2-1.9.4-1.1 1.5-4.6.2-6.1-1.6-1.8-4.6-.3-4.2 2.5.2 1.2.9 2 1 3.2.1 1.6-1 3.1-2.5 3.4C2.6 18.2 2 16.2 2 14.2 2 9.2 6.2 5 11.6 5c4.6 0 8.4 3.3 8.4 8.1 0 4.6-2.8 7.9-6.5 7.9-1.2 0-2.4-.6-2.8-1.6"
    />
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      d="M10.2 21.2c.6-2.1 1.6-5.4 2.1-7.2"
    />
  </svg>
);

const buildMailto = (form) => {
  const subject = encodeURIComponent(`[Nandys Aura] ${form.subject}`);
  const body = encodeURIComponent(
    [
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      `Phone: ${form.phone.trim() || '—'}`,
      `Subject: ${form.subject}`,
      '',
      form.message.trim(),
      '',
      '—',
      'Sent from nandysaura.com contact form',
    ].join('\n')
  );
  return `mailto:${CONTACT_INBOX}?subject=${subject}&body=${body}`;
};

const Contact = () => {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [settings, setSettings] = useState(() => getStoreSettings());
  const faqs = useFaqs();
  const [subjectOpen, setSubjectOpen] = useState(false);
  const subjectRef = useRef(null);

  useEffect(() => {
    if (!subjectOpen) return undefined;
    const onPointerDown = (event) => {
      if (subjectRef.current && !subjectRef.current.contains(event.target)) {
        setSubjectOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSubjectOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [subjectOpen]);

  const chooseSubject = (subject) => {
    setForm((current) => ({ ...current, subject }));
    setErrors((current) => ({ ...current, subject: '' }));
    setSubjectOpen(false);
  };

  useEffect(() => {
    const refresh = () => setSettings(getStoreSettings());
    window.addEventListener(STORE_SETTINGS_CHANGED, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(STORE_SETTINGS_CHANGED, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const inbox = CONTACT_INBOX;
  const displayEmail = settings.contactEmail || CONTACT_INBOX;
  const seo = PAGE_SEO.contact;

  const update = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Please enter your full name.';
    if (!form.email.trim()) next.email = 'Please enter your email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!form.subject) next.subject = 'Please choose a subject.';
    if (!form.message.trim() || form.message.trim().length < 10) {
      next.message = 'Please share a short message (at least 10 characters).';
    }
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) return;

    setSending(true);
    try {
      const response = await fetch(`https://formsubmit.co/ajax/${CONTACT_INBOX}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || 'Not provided',
          subject: form.subject,
          message: form.message.trim(),
          _subject: `[Nandys Aura] ${form.subject}`,
          _template: 'table',
          _captcha: 'false',
        }),
      });

      if (!response.ok) throw new Error('Form service unavailable');
      setSent(true);
      toast.success('Message sent. We will reply shortly.');
    } catch {
      window.location.href = buildMailto(form);
      setSent(true);
      toast.info('Opening your email app to send to Nandys Aura.');
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setSent(false);
  };

  return (
    <div className="storefront contact-page">
      <Seo
        title={seo.title}
        description={seo.description}
        path={seo.path}
        keywords={seo.keywords}
      />
      <JsonLd
        id="contact-local"
        data={[localBusinessJsonLd(settings), ...(faqs.length ? [faqJsonLd(faqs)] : [])]}
      />
      <StoreHeader />

      <main className="contact-main">
        <div className="store-container">
          <header className="contact-hero">
            <Breadcrumbs
              items={[
                { name: 'Home', path: '/' },
                { name: 'Contact / Showroom', path: '/contact' },
              ]}
            />
            <p className="contact-eyebrow">Jewellery shop in Chennai</p>
            <h1 className="contact-title">
              Contact &amp; <em>Showroom</em>
            </h1>
            <p className="contact-lead">
              Nandys Aura is a fashion and imitation jewellery store in Chennai, Tamil Nadu.
              Write to us for showroom visits, styling help, or order support — messages go to{' '}
              <strong>{inbox}</strong>.
            </p>
          </header>

          <section className="contact-showroom" aria-labelledby="showroom-heading">
            <h2 id="showroom-heading" className="contact-showroom-title">
              Fashion jewellery store in <em>Chennai</em>
            </h2>
            <p className="contact-showroom-copy">
              Visit our Chennai showroom for necklaces, earrings, rings and bangles — or shop online
              across India.
            </p>
            <nav className="contact-showroom-links" aria-label="Popular pages">
              <Link to="/collections">Collections</Link>
              <Link to={categoryPath('earrings')}>Earrings</Link>
              <Link to="/bestsellers">Best sellers</Link>
            </nav>
          </section>

          <section className="contact-card" aria-labelledby="contact-heading">
            <div className="contact-info">
              <h2 id="contact-heading" className="contact-info-title">
                Get in <em>touch</em>
              </h2>
              <p className="contact-info-copy">
                Share a few details and we will guide you on pieces, showroom visits, shipping, or
                aftercare.
              </p>

              <ul className="contact-channels">
                <li>
                  <span className="contact-channel-icon" aria-hidden="true">
                    <Mail size={18} strokeWidth={1.6} />
                  </span>
                  <div>
                    <strong>Email</strong>
                    <a href={`mailto:${inbox}`}>{inbox}</a>
                    {displayEmail !== inbox && (
                      <a href={`mailto:${displayEmail}`} className="contact-channel-alt">
                        {displayEmail}
                      </a>
                    )}
                  </div>
                </li>
                <li>
                  <span className="contact-channel-icon" aria-hidden="true">
                    <Phone size={18} strokeWidth={1.6} />
                  </span>
                  <div>
                    <strong>Phone</strong>
                    <a href={phoneTelHref(settings.contactPhone)}>{settings.contactPhone}</a>
                  </div>
                </li>
                {settings.contactWhatsapp &&
                  !String(settings.contactWhatsapp).includes('98765 43210') && (
                  <li>
                    <span className="contact-channel-icon" aria-hidden="true">
                      <MessageCircle size={18} strokeWidth={1.6} />
                    </span>
                    <div>
                      <strong>WhatsApp</strong>
                      <a
                        href={whatsappHref(settings.contactWhatsapp)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {settings.contactWhatsapp}
                      </a>
                    </div>
                  </li>
                )}
                <li>
                  <span className="contact-channel-icon" aria-hidden="true">
                    <MapPin size={18} strokeWidth={1.6} />
                  </span>
                  <div>
                    <strong>Showroom</strong>
                    <span>
                      {settings.contactAddress &&
                      settings.contactAddress !== 'Chennai, Tamil Nadu'
                        ? settings.contactAddress
                        : 'Chennai, Tamil Nadu — contact us for showroom directions'}
                    </span>
                  </div>
                </li>
              </ul>

              <div className="contact-social">
                <span>Follow Us</span>
                <div className="contact-social-row">
                  <a
                    href={settings.socialInstagram || '#'}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                  >
                    <Instagram size={16} strokeWidth={1.6} />
                  </a>
                  <a
                    href={settings.socialFacebook || '#'}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Facebook"
                  >
                    <Facebook size={16} strokeWidth={1.6} />
                  </a>
                  <a
                    href={settings.socialLinkedin || '#'}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="LinkedIn"
                  >
                    <Linkedin size={16} strokeWidth={1.6} />
                  </a>
                  <a href="https://pinterest.com" target="_blank" rel="noreferrer" aria-label="Pinterest">
                    <PinterestIcon />
                  </a>
                </div>
              </div>
            </div>

            {sent ? (
              <div className="contact-success" role="status">
                <span className="contact-success-icon" aria-hidden="true">
                  <Mail size={28} strokeWidth={1.5} />
                </span>
                <h3>Thank you for writing in</h3>
                <p>
                  {form.name.trim().split(' ')[0] || 'Dear guest'}, your note is on its way to{' '}
                  <strong>{inbox}</strong>. Our team typically replies within 1–2 business days.
                </p>
                <button type="button" className="contact-submit" onClick={reset}>
                  SEND ANOTHER MESSAGE
                </button>
              </div>
            ) : (
              <form className="contact-form" onSubmit={handleSubmit} noValidate>
                <div className="contact-row">
                  <label className="contact-field">
                    <span>Full name</span>
                    <input
                      type="text"
                      name="name"
                      autoComplete="name"
                      placeholder="Your full name"
                      value={form.name}
                      onChange={update('name')}
                      aria-invalid={Boolean(errors.name)}
                    />
                    {errors.name && <small>{errors.name}</small>}
                  </label>

                  <label className="contact-field">
                    <span>Email address</span>
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={update('email')}
                      aria-invalid={Boolean(errors.email)}
                    />
                    {errors.email && <small>{errors.email}</small>}
                  </label>
                </div>

                <div className="contact-row">
                  <label className="contact-field">
                    <span>Phone number (optional)</span>
                    <input
                      type="tel"
                      name="phone"
                      autoComplete="tel"
                      placeholder="+91"
                      value={form.phone}
                      onChange={update('phone')}
                    />
                  </label>

                  <div className="contact-field">
                    <span id="subject-label">Enquiry subject</span>
                    <div
                      className={`contact-dropdown${subjectOpen ? ' is-open' : ''}`}
                      ref={subjectRef}
                    >
                      <button
                        type="button"
                        className={`contact-dropdown-trigger${form.subject ? ' has-value' : ''}`}
                        aria-haspopup="listbox"
                        aria-expanded={subjectOpen}
                        aria-labelledby="subject-label"
                        aria-invalid={Boolean(errors.subject)}
                        onClick={() => setSubjectOpen((open) => !open)}
                      >
                        <span>{form.subject || 'Select a subject'}</span>
                        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
                      </button>
                      {subjectOpen && (
                        <ul className="contact-dropdown-menu" role="listbox" aria-labelledby="subject-label">
                          {SUBJECTS.map((subject) => (
                            <li
                              key={subject}
                              role="option"
                              aria-selected={form.subject === subject}
                              className={form.subject === subject ? 'is-selected' : ''}
                              onClick={() => chooseSubject(subject)}
                            >
                              {subject}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {errors.subject && <small>{errors.subject}</small>}
                  </div>
                </div>

                <label className="contact-field">
                  <span>Message</span>
                  <textarea
                    name="message"
                    rows={6}
                    placeholder="Tell us about the piece, showroom visit, or how we can help…"
                    value={form.message}
                    onChange={update('message')}
                    aria-invalid={Boolean(errors.message)}
                  />
                  {errors.message && <small>{errors.message}</small>}
                </label>

                <p className="contact-form-note">
                  By sending, your message is delivered to <strong>{inbox}</strong>. We never share
                  your details.
                </p>

                <button type="submit" className="contact-submit" disabled={sending}>
                  {sending ? 'SENDING…' : 'SEND MESSAGE'}
                </button>
              </form>
            )}
          </section>

          {faqs.length > 0 && (
            <section className="contact-faq" aria-labelledby="faq-heading">
              <h2 id="faq-heading" className="contact-info-title">
                Frequently asked <em>questions</em>
              </h2>
              <div className="contact-faq-list">
                {faqs.map((item) => (
                  <details key={item.id || item.question} className="contact-faq-item">
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <StoreFooter />
    </div>
  );
};

export default Contact;
