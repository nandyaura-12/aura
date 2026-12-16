import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/components/CookieConsent.css';

const STORAGE_KEY = 'aura-cookie-consent';

const defaultPrefs = () => ({
  essential: true,
  analytics: false,
  marketing: false,
});

const readConsent = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const persist = (payload) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...payload, updatedAt: Date.now() }));
};

const CookieConsent = () => {
  const [visible, setVisible] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [prefs, setPrefs] = useState(defaultPrefs);

  useEffect(() => {
    if (!readConsent()) setVisible(true);
  }, []);

  if (!visible) return null;

  const closeWith = (nextPrefs) => {
    persist({ choice: manageOpen ? 'custom' : 'saved', preferences: nextPrefs });
    setVisible(false);
    setManageOpen(false);
  };

  const acceptAll = () => {
    closeWith({ essential: true, analytics: true, marketing: true });
  };

  const rejectOptional = () => {
    closeWith(defaultPrefs());
  };

  const savePrefs = () => {
    closeWith({ ...prefs, essential: true });
  };

  return (
    <aside className="cookie-banner" role="dialog" aria-label="Cookie preferences">
      <div className="cookie-banner__inner">
        <p className="cookie-banner__text">
          We use essential cookies so cart and sign-in work. Optional cookies help us improve the
          shop. See our{' '}
          <Link to="/returns-policy" onClick={() => setVisible(false)}>
            Terms &amp; Conditions
          </Link>
          .
        </p>
        {manageOpen && (
          <div className="cookie-banner__prefs">
            <label className="cookie-banner__row">
              <input type="checkbox" checked disabled />
              <span>Essential (always on)</span>
            </label>
            <label className="cookie-banner__row">
              <input
                type="checkbox"
                checked={prefs.analytics}
                onChange={(e) => setPrefs((p) => ({ ...p, analytics: e.target.checked }))}
              />
              <span>Analytics</span>
            </label>
            <label className="cookie-banner__row">
              <input
                type="checkbox"
                checked={prefs.marketing}
                onChange={(e) => setPrefs((p) => ({ ...p, marketing: e.target.checked }))}
              />
              <span>Marketing</span>
            </label>
          </div>
        )}
        <div className="cookie-banner__actions">
          <button type="button" className="cookie-banner__btn cookie-banner__btn--primary" onClick={acceptAll}>
            Accept all
          </button>
          <button type="button" className="cookie-banner__btn" onClick={rejectOptional}>
            Reject optional
          </button>
          {!manageOpen ? (
            <button type="button" className="cookie-banner__btn cookie-banner__btn--ghost" onClick={() => setManageOpen(true)}>
              Manage preferences
            </button>
          ) : (
            <button type="button" className="cookie-banner__btn cookie-banner__btn--ghost" onClick={savePrefs}>
              Save preferences
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};

export default CookieConsent;