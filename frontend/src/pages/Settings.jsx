import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, Megaphone, PartyPopper, Phone, Plus, Trash2, Truck } from 'lucide-react';
import { toast } from '../lib/toast';
import {
  changeAdminPassword,
  getAdminEmail,
  isCustomAdminPassword,
  setAdminToken,
} from '../data/adminAuth';
import {
  DEFAULT_STORE_SETTINGS,
  getShippingSettings,
  getStoreSettings,
  loadShippingSettings,
  loadStoreSettings,
  applyRemoteShippingSettings,
  saveStoreSettingsToApi,
  STORE_SETTINGS_CHANGED,
} from '../data/storeSettings';
import {
  adminChangeEmailApi,
  adminChangePasswordApi,
  updateShippingConfigApi,
} from '../services/api';
import { stripPasswordSpaces } from '../lib/passwordValidation';
import '../styles/pages/Settings.css';

const shippingToForm = (cfg = getShippingSettings()) => ({
  enabled: cfg.enabled !== false,
  originPincode: cfg.originPincode || DEFAULT_STORE_SETTINGS.shippingOriginPincode,
  originLabel: cfg.originLabel || DEFAULT_STORE_SETTINGS.shippingOriginLabel,
  freeShippingMin: cfg.freeShippingMin ?? 0,
  slabs: (cfg.slabs?.length ? cfg.slabs : DEFAULT_STORE_SETTINGS.shippingSlabs).map((slab) => ({
    maxKm: slab.maxKm == null ? '' : slab.maxKm,
    charge: slab.charge ?? 0,
  })),
});

const SETTINGS_SECTIONS = {
  password: {
    title: 'Change password',
    subtitle: 'Update the password used to open the admin panel.',
  },
  email: {
    title: 'Admin email',
    subtitle: 'Change the email used on the admin and store sign-in screens.',
  },
  banner: {
    title: 'Store banner',
    subtitle: 'Festival Popup offer shows first. Save custom text here if you want a different marquee line.',
  },
  contact: {
    title: 'Contact details',
    subtitle: 'Update contact info and social links shown on the store.',
  },
  festival: {
    title: 'Festival popup',
    subtitle: 'Control whether the festival offer popup appears on the storefront.',
  },
  shipping: {
    title: 'Delivery charges',
    subtitle: 'Set warehouse pincode and distance-based delivery rates for checkout.',
  },
};

const PasswordField = ({ label, value, onChange, autoComplete, visible, onToggle, required = true }) => (
  <label className="form-group settings-field">
    <span>{label}</span>
    <span className="settings-password">
      <input
        className="form-control"
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
      />
      <button type="button" onClick={onToggle} aria-label={visible ? 'Hide password' : 'Show password'}>
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </span>
  </label>
);

const TextField = ({ label, value, onChange, type = 'text', placeholder, required }) => (
  <label className="form-group settings-field">
    <span>{label}</span>
    <input
      className="form-control"
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
    />
  </label>
);

const Settings = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const section = (hash || '#password').slice(1);
  const active = SETTINGS_SECTIONS[section] ? section : 'password';

  const [adminEmail, setAdminEmail] = useState(() => getAdminEmail());
  const [store, setStore] = useState(() => getStoreSettings());
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [nextEmail, setNextEmail] = useState(() => getAdminEmail());
  const [showEmailPassword, setShowEmailPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [shipping, setShipping] = useState(() => shippingToForm());
  const [shippingSaving, setShippingSaving] = useState(false);
  const [storeSaving, setStoreSaving] = useState(false);
  const storeDirtyRef = useRef(false);

  useEffect(() => {
    if (!hash || !SETTINGS_SECTIONS[section]) {
      navigate('/admin/settings#password', { replace: true });
    }
  }, [hash, section, navigate]);

  useEffect(() => {
    const refresh = () => {
      if (storeDirtyRef.current) return;
      setStore(getStoreSettings());
    };
    window.addEventListener(STORE_SETTINGS_CHANGED, refresh);
    window.addEventListener('storage', refresh);
    loadStoreSettings()
      .then((settings) => {
        if (!storeDirtyRef.current) setStore(settings);
      })
      .catch(() => {
        if (!storeDirtyRef.current) setStore(getStoreSettings());
        toast.error('Could not load store settings from the server.');
      });
    return () => {
      window.removeEventListener(STORE_SETTINGS_CHANGED, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => {
    if (active !== 'shipping') return;
    setShipping(shippingToForm(getShippingSettings()));
    loadShippingSettings()
      .then(() => setShipping(shippingToForm(getShippingSettings())))
      .catch(() => {
        setShipping(shippingToForm(getShippingSettings()));
        toast.error('Could not load delivery charges from the server.');
      });
  }, [active]);

  const updateStore = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    storeDirtyRef.current = true;
    setStore((prev) => ({ ...prev, [field]: value }));
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    if (nextPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    try {
      const res = await adminChangePasswordApi(currentPassword, nextPassword);
      if (res.data?.token) setAdminToken(res.data.token);
      const local = changeAdminPassword(currentPassword, nextPassword);
      if (!local.ok) {
        // Backend already updated; keep local mirror best-effort.
        try {
          localStorage.setItem('aura-admin-password', nextPassword);
        } catch {
          /* ignore */
        }
      }
      setCurrentPassword('');
      setNextPassword('');
      setConfirmPassword('');
      toast.success('Admin password updated. Use it the next time you sign in.');
    } catch (err) {
      setPasswordError(err?.response?.data?.message || 'Could not update password.');
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setEmailError('');
    try {
      const res = await adminChangeEmailApi(emailPassword, nextEmail);
      if (res.data?.token) setAdminToken(res.data.token);
      const email = res.data?.email || String(nextEmail).trim().toLowerCase();
      try {
        localStorage.setItem('aura-admin-email', email);
      } catch {
        /* ignore */
      }
      setAdminEmail(email);
      setNextEmail(email);
      setEmailPassword('');
      toast.success('Admin email updated. Use it the next time you sign in.');
    } catch (err) {
      setEmailError(err?.response?.data?.message || 'Could not update email.');
    }
  };

  const updateSlab = (index, field) => (e) => {
    const value = e.target.value;
    setShipping((prev) => ({
      ...prev,
      slabs: prev.slabs.map((slab, i) => (i === index ? { ...slab, [field]: value } : slab)),
    }));
  };

  const addSlab = () => {
    setShipping((prev) => ({
      ...prev,
      slabs: [...prev.slabs, { maxKm: '', charge: 0 }],
    }));
  };

  const removeSlab = (index) => {
    setShipping((prev) => ({
      ...prev,
      slabs: prev.slabs.filter((_, i) => i !== index),
    }));
  };

  const handleShippingSave = async (e) => {
    e.preventDefault();
    const pin = String(shipping.originPincode || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pin)) {
      toast.error('Origin pincode must be a 6-digit Indian PIN.');
      return;
    }
    if (!shipping.slabs.length) {
      toast.error('Add at least one distance slab.');
      return;
    }

    const slabs = shipping.slabs.map((slab, index) => {
      const isLast = index === shipping.slabs.length - 1;
      const maxRaw = String(slab.maxKm ?? '').trim();
      return {
        maxKm: maxRaw === '' || isLast ? null : Number(maxRaw),
        charge: Number(slab.charge),
      };
    });

    if (slabs.some((s) => !Number.isFinite(s.charge) || s.charge < 0)) {
      toast.error('Each slab needs a delivery charge of 0 or more.');
      return;
    }
    if (slabs.slice(0, -1).some((s) => s.maxKm == null || !(s.maxKm > 0))) {
      toast.error('Enter max km for each slab (leave the last row blank for rest of India).');
      return;
    }

    setShippingSaving(true);
    const payload = {
      enabled: Boolean(shipping.enabled),
      originPincode: pin,
      originLabel: String(shipping.originLabel || '').trim() || 'Warehouse',
      freeShippingMin: Math.max(0, Number(shipping.freeShippingMin) || 0),
      slabs,
    };

    try {
      const res = await updateShippingConfigApi(payload);
      if (!res?.data || typeof res.data !== 'object') {
        throw new Error('Delivery charges were not saved.');
      }
      applyRemoteShippingSettings(res.data);
      setShipping(shippingToForm(getShippingSettings()));
      toast.success('Delivery charges saved. Checkout will use these rates.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not save delivery charges.');
    } finally {
      setShippingSaving(false);
    }
  };

  const persistStore = async (partial = {}) => {
    const next = { ...store, ...partial };
    const delay = Number(next.festivalDelayMs);
    if (!Number.isFinite(delay) || delay < 0) {
      toast.error('Festival delay must be 0 or more milliseconds.');
      return false;
    }
    if (!next.contactEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.contactEmail.trim())) {
      toast.error('Enter a valid store contact email.');
      return false;
    }
    const payload = {
      ...next,
      bannerEnabled: next.bannerEnabled !== false,
      bannerText: String(next.bannerText || '').trim() || DEFAULT_STORE_SETTINGS.bannerText,
      contactEmail: next.contactEmail.trim().toLowerCase(),
      contactPhone: String(next.contactPhone || '').trim(),
      contactWhatsapp: String(next.contactWhatsapp || '').trim(),
      contactAddress: String(next.contactAddress || '').trim(),
      festivalDelayMs: Math.round(delay),
      festivalShowAgain: next.festivalShowAgain === 'forever' ? 'forever' : 'session',
    };
    setStoreSaving(true);
    try {
      const saved = await saveStoreSettingsToApi(payload);
      storeDirtyRef.current = false;
      setStore(saved);
      toast.success('Settings saved. The storefront will use them right away.');
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not save settings.');
      return false;
    } finally {
      setStoreSaving(false);
    }
  };

  const meta = SETTINGS_SECTIONS[active];

  return (
    <div className="admin-settings">
      <div className="page-header">
        <div>
          <h1 className="page-title">{meta.title}</h1>
          <p className="page-subtitle">{meta.subtitle}</p>
        </div>
      </div>

      {active === 'password' && (
        <section id="password" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <Lock size={18} />
            </span>
            <div>
              <h2>Change password</h2>
              <p>
                Signed in as <strong>{adminEmail}</strong>
                {!isCustomAdminPassword() ? ' · using server-managed password' : ' · browser mirror saved'}
              </p>
            </div>
          </div>

          <form onSubmit={handlePasswordSubmit}>
            <PasswordField
              label="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(stripPasswordSpaces(e.target.value))}
              autoComplete="current-password"
              visible={showCurrent}
              onToggle={() => setShowCurrent((open) => !open)}
            />
            <PasswordField
              label="New password"
              value={nextPassword}
              onChange={(e) => setNextPassword(stripPasswordSpaces(e.target.value))}
              autoComplete="new-password"
              visible={showNext}
              onToggle={() => setShowNext((open) => !open)}
            />
            <PasswordField
              label="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(stripPasswordSpaces(e.target.value))}
              autoComplete="new-password"
              visible={showConfirm}
              onToggle={() => setShowConfirm((open) => !open)}
            />
            {passwordError && <p className="settings-error">{passwordError}</p>}
            <p className="settings-note">
              Password is saved in this browser. Use at least 8 characters with letters, numbers, and a
              special character. Spaces are not allowed.
            </p>
            <button type="submit" className="btn btn-primary">
              Update password
            </button>
          </form>
        </section>
      )}

      {active === 'email' && (
        <section id="email" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <Mail size={18} />
            </span>
            <div>
              <h2>Change admin email</h2>
              <p>This is the email used on the admin and store sign-in screens.</p>
            </div>
          </div>

          <form onSubmit={handleEmailSubmit}>
            <TextField
              label="New admin email"
              type="email"
              value={nextEmail}
              onChange={(e) => setNextEmail(e.target.value)}
              required
            />
            <PasswordField
              label="Confirm with current password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(stripPasswordSpaces(e.target.value))}
              autoComplete="current-password"
              visible={showEmailPassword}
              onToggle={() => setShowEmailPassword((open) => !open)}
            />
            {emailError && <p className="settings-error">{emailError}</p>}
            <button type="submit" className="btn btn-primary">
              Update email
            </button>
          </form>
        </section>
      )}

      {active === 'banner' && (
        <section id="banner" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <Megaphone size={18} />
            </span>
            <div>
              <h2>Store banner</h2>
              <p>Selecting a Festival Popup offer puts that offer on the marquee. Save custom text here only if you want to replace that line.</p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              // Save always applies this text on the storefront
              persistStore({ useCustomBanner: Boolean(store.useCustomBanner) });
            }}
          >
            <label className="settings-check">
              <input
                type="checkbox"
                checked={store.bannerEnabled !== false}
                onChange={updateStore('bannerEnabled')}
              />
              Show announcement banner on the storefront
            </label>
            <label className="settings-check">
              <input
                type="checkbox"
                checked={Boolean(store.useCustomBanner)}
                onChange={updateStore('useCustomBanner')}
              />
              Use custom banner text (instead of the Festival Popup offer line)
            </label>
            <TextField
              label="Banner text"
              value={store.bannerText}
              onChange={(e) => {
                storeDirtyRef.current = true;
                setStore((prev) => ({
                  ...prev,
                  bannerText: e.target.value,
                  useCustomBanner: true,
                }));
              }}
              placeholder={DEFAULT_STORE_SETTINGS.bannerText}
            />
            <div className="settings-actions">
              <button type="submit" className="btn btn-primary" disabled={storeSaving}>
                {storeSaving ? 'Saving…' : 'Save banner'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  persistStore({
                    useCustomBanner: false,
                    bannerText: DEFAULT_STORE_SETTINGS.bannerText,
                  })
                }
              >
                Remove banner
              </button>
            </div>
          </form>
        </section>
      )}

      {active === 'contact' && (
        <section id="contact" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <Phone size={18} />
            </span>
            <div>
              <h2>Contact details</h2>
              <p>Shown on the Contact page and footer social links.</p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              persistStore();
            }}
          >
            <div className="settings-grid">
              <TextField
                label="Contact email"
                type="email"
                value={store.contactEmail}
                onChange={updateStore('contactEmail')}
                required
              />
              <TextField
                label="Phone"
                value={store.contactPhone}
                onChange={updateStore('contactPhone')}
                placeholder="+91 44 4850 0321"
              />
              <TextField
                label="WhatsApp"
                value={store.contactWhatsapp}
                onChange={updateStore('contactWhatsapp')}
                placeholder="+91 98765 43210"
              />
              <TextField
                label="Address"
                value={store.contactAddress}
                onChange={updateStore('contactAddress')}
                placeholder="Chennai, Tamil Nadu"
              />
            </div>

            <div className="settings-grid">
              <TextField
                label="Instagram URL"
                value={store.socialInstagram}
                onChange={updateStore('socialInstagram')}
              />
              <TextField
                label="Facebook URL"
                value={store.socialFacebook}
                onChange={updateStore('socialFacebook')}
              />
              <TextField
                label="LinkedIn URL"
                value={store.socialLinkedin}
                onChange={updateStore('socialLinkedin')}
              />
              <TextField label="X / Twitter URL" value={store.socialX} onChange={updateStore('socialX')} />
            </div>

            <button type="submit" className="btn btn-primary" disabled={storeSaving}>
              {storeSaving ? 'Saving…' : 'Save contact details'}
            </button>
          </form>
        </section>
      )}

      {active === 'festival' && (
        <section id="festival" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <PartyPopper size={18} />
            </span>
            <div>
              <h2>Festival popup</h2>
              <p>Controls the auto popup on the storefront. Offer content still comes from Offers.</p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              persistStore();
            }}
          >
            <label className="settings-check">
              <input
                type="checkbox"
                checked={Boolean(store.festivalEnabled)}
                onChange={updateStore('festivalEnabled')}
              />
              Show festival offer popup on the storefront
            </label>

            <div className="settings-grid">
              <TextField
                label="Auto-open delay (ms)"
                type="number"
                value={store.festivalDelayMs}
                onChange={updateStore('festivalDelayMs')}
              />
              <label className="form-group settings-field">
                <span>After close, hide again until</span>
                <select
                  className="form-control"
                  value={store.festivalShowAgain}
                  onChange={updateStore('festivalShowAgain')}
                >
                  <option value="session">This browser session</option>
                  <option value="forever">Forever (this browser)</option>
                </select>
              </label>
            </div>

            <p className="settings-note">
              These settings apply to the storefront for every visitor. Closing the popup stays on this browser only.
            </p>
            <button type="submit" className="btn btn-primary" disabled={storeSaving}>
              {storeSaving ? 'Saving…' : 'Save festival popup'}
            </button>
          </form>
        </section>
      )}

      {active === 'shipping' && (
        <section id="shipping" className="settings-card">
          <div className="settings-card__head">
            <span className="settings-card__icon">
              <Truck size={18} />
            </span>
            <div>
              <h2>Delivery charges</h2>
              <p>
                Checkout calculates distance from your warehouse pincode to the customer&apos;s PIN and
                applies the matching slab.
              </p>
            </div>
          </div>

          <form onSubmit={handleShippingSave}>
              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={Boolean(shipping.enabled)}
                  onChange={(e) =>
                    setShipping((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                />
                Charge delivery based on distance (uncheck to make shipping free for everyone)
              </label>

              <div className="settings-grid">
                <TextField
                  label="Warehouse / origin pincode"
                  value={shipping.originPincode}
                  onChange={(e) =>
                    setShipping((prev) => ({
                      ...prev,
                      originPincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                    }))
                  }
                  placeholder="600001"
                  required
                />
                <TextField
                  label="Origin label"
                  value={shipping.originLabel}
                  onChange={(e) =>
                    setShipping((prev) => ({ ...prev, originLabel: e.target.value }))
                  }
                  placeholder="Chennai warehouse"
                />
                <TextField
                  label="Free shipping above (₹, 0 = off)"
                  type="number"
                  value={shipping.freeShippingMin}
                  onChange={(e) =>
                    setShipping((prev) => ({ ...prev, freeShippingMin: e.target.value }))
                  }
                  placeholder="0"
                />
              </div>

              <div className="settings-card__divider">
                <span className="settings-card__icon settings-card__icon--sm">
                  <Truck size={16} />
                </span>
                <div>
                  <h3>Distance slabs</h3>
                  <p>Last row max km can be blank (= rest of India).</p>
                </div>
              </div>

              <div className="settings-slabs">
                <div className="settings-slabs__head">
                  <span>Up to (km)</span>
                  <span>Charge (₹)</span>
                  <span />
                </div>
                {shipping.slabs.map((slab, index) => (
                  <div className="settings-slabs__row" key={`slab-${index}`}>
                    <input
                      className="form-control"
                      type="number"
                      min="1"
                      value={slab.maxKm}
                      onChange={updateSlab(index, 'maxKm')}
                      placeholder={index === shipping.slabs.length - 1 ? 'Rest of India' : '50'}
                    />
                    <input
                      className="form-control"
                      type="number"
                      min="0"
                      step="1"
                      value={slab.charge}
                      onChange={updateSlab(index, 'charge')}
                      required
                    />
                    <button
                      type="button"
                      className="settings-slabs__remove"
                      onClick={() => removeSlab(index)}
                      disabled={shipping.slabs.length <= 1}
                      aria-label="Remove slab"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="settings-actions">
                <button type="button" className="btn btn-secondary" onClick={addSlab}>
                  <Plus size={16} />
                  Add slab
                </button>
                <button type="submit" className="btn btn-primary" disabled={shippingSaving}>
                  {shippingSaving ? 'Saving…' : 'Save delivery charges'}
                </button>
              </div>

              <p className="settings-note">
                Example: 0–50 km → ₹49, 50–150 → ₹99, beyond last limit → last row charge. Rates apply
                on checkout after they are saved.
              </p>
            </form>
        </section>
      )}
    </div>
  );
};

export default Settings;
