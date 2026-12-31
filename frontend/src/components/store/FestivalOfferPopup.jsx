import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X, Copy, Check, Sparkles, PartyPopper } from 'lucide-react';
import { fetchOffers } from '../../services/api';
import { festivalOfferConfig } from '../../data/festivalOffer';
import { getStoreSettings, STORE_SETTINGS_CHANGED } from '../../data/storeSettings';
import { isOfferLive, offerEndTime, pickPopupOffer } from '../../data/offerBanner';
import '../../styles/components/FestivalOfferPopup.css';

const DISMISS_KEY = 'nandys-festival-popup-dismissed';
const FAB_POS_KEY = 'nandys-festival-fab-pos';
const DRAG_THRESHOLD = 6;

const clampFabPos = (x, y, w, h) => {
  const pad = 8;
  const maxX = Math.max(pad, window.innerWidth - w - pad);
  const maxY = Math.max(pad, window.innerHeight - h - pad);
  return {
    x: Math.min(maxX, Math.max(pad, x)),
    y: Math.min(maxY, Math.max(pad, y)),
  };
};

const readSavedFabPos = () => {
  try {
    const raw = localStorage.getItem(FAB_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.x !== 'number' || typeof parsed?.y !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
};

function useCountdown(endDate) {
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (!endDate) return undefined;
    const tick = () => {
      const end = offerEndTime(endDate);
      const diff = (end ?? 0) - Date.now();
      if (diff <= 0) { setLeft(null); return; }
      setLeft({
        d: Math.floor(diff / 86400000),
        h: Math.floor(diff / 3600000) % 24,
        m: Math.floor(diff / 60000) % 60,
        s: Math.floor(diff / 1000) % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endDate]);
  return left;
}

const FestivalOfferPopup = () => {
  const { pathname } = useLocation();
  const [offer, setOffer] = useState(null);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState(() => getStoreSettings());
  const [fabPos, setFabPos] = useState(() => readSavedFabPos());
  const [dragging, setDragging] = useState(false);
  const fabRef = useRef(null);
  const dragRef = useRef(null);

  const openManually = () => {
    setCopied(false);
    setVisible(true);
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

  // Keep FAB inside viewport after resize / restore
  useEffect(() => {
    const keepInView = () => {
      const el = fabRef.current;
      if (!el) return;
      const { width, height } = el.getBoundingClientRect();
      setFabPos((prev) => {
        if (!prev) return prev;
        const next = clampFabPos(prev.x, prev.y, width, height);
        if (next.x === prev.x && next.y === prev.y) return prev;
        try {
          localStorage.setItem(FAB_POS_KEY, JSON.stringify(next));
        } catch { /* ignore */ }
        return next;
      });
    };
    keepInView();
    window.addEventListener('resize', keepInView);
    return () => window.removeEventListener('resize', keepInView);
  }, [visible, offer]);

  const onFabPointerDown = (e) => {
    if (e.button !== 0) return;
    const el = fabRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    el.setPointerCapture?.(e.pointerId);
    setDragging(true);
  };

  const onFabPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    e.preventDefault();
    setFabPos(clampFabPos(drag.originX + dx, drag.originY + dy, drag.width, drag.height));
  };

  const endFabDrag = (e) => {
    const drag = dragRef.current;
    if (!drag || (e && drag.pointerId !== e.pointerId)) return;
    const moved = drag.moved;
    dragRef.current = null;
    setDragging(false);
    if (moved) {
      setFabPos((prev) => {
        if (!prev) return prev;
        try {
          localStorage.setItem(FAB_POS_KEY, JSON.stringify(prev));
        } catch { /* ignore */ }
        return prev;
      });
      return;
    }
    openManually();
  };

  const festivalEnabled =
    settings.festivalEnabled !== false && festivalOfferConfig.enabled !== false;
  const festivalDelayMs = Number(settings.festivalDelayMs ?? festivalOfferConfig.delayMs) || 0;
  const festivalShowAgain =
    settings.festivalShowAgain === 'forever' ? 'forever' : festivalOfferConfig.showAgain || 'session';

  const shouldShowOnPage = useMemo(() => {
    if (!festivalEnabled) return false;
    // Admin is not a customer page. Terms & Conditions is the only storefront page without the popup.
    if (pathname.startsWith('/admin')) return false;
    const hideOnPaths = festivalOfferConfig.hideOnPaths || ['/returns-policy'];
    if (hideOnPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
      return false;
    }
    return true;
  }, [pathname, festivalEnabled]);

  const dismissId = offer ? `${offer.code}:${offer.endDate || ''}` : '';
  const countdown = useCountdown(visible ? offer?.endDate : null);

  const close = useCallback(() => {
    setVisible(false);
    try {
      const store = festivalShowAgain === 'session' ? sessionStorage : localStorage;
      store.setItem(DISMISS_KEY, dismissId);
    } catch { /* ignore */ }
  }, [dismissId, festivalShowAgain]);

  // Admin la showAsPopup set panna offer-a edukkanum
  useEffect(() => {
    if (!shouldShowOnPage) return undefined;
    let cancelled = false;
    const loadPopupOffer = () => {
      fetchOffers()
        .then((res) => {
          if (cancelled) return;
          const list = res.data || [];
          const popupOffer = pickPopupOffer(list);
          if (popupOffer && isOfferLive(popupOffer)) {
            const off = popupOffer.discountType === 'Percentage'
              ? `${popupOffer.discountValue}% OFF`
              : `₹${Number(popupOffer.discountValue).toLocaleString('en-IN')} OFF`;
            const nextOffer = {
              eyebrow: '✦ Festival Special ✦',
              title: popupOffer.title,
              highlight: off,
              description: popupOffer.minimumPurchase
                ? `On orders above ₹${Number(popupOffer.minimumPurchase).toLocaleString('en-IN')} · Handcrafted antique & temple jewellery for your festive look.`
                : 'Handcrafted antique & temple jewellery for your festive look.',
              code: popupOffer.code,
              ctaText: popupOffer.popupButtonText || 'Shop Now',
              ctaLink: '/collections',
              image: popupOffer.bannerImage || festivalOfferConfig.fallbackOffer.image,
              endDate: popupOffer.endDate || null,
            };
            setOffer((prev) => (
              prev &&
              prev.code === nextOffer.code &&
              prev.title === nextOffer.title &&
              prev.highlight === nextOffer.highlight &&
              prev.endDate === nextOffer.endDate
                ? prev
                : nextOffer
            ));
          } else if (list.length === 0) {
            setOffer(festivalOfferConfig.fallbackOffer);
          } else {
            setOffer(null); // Offers iruku, aana admin popup set pannala → popup varadhu
          }
        })
        .catch(() => { if (!cancelled) setOffer(festivalOfferConfig.fallbackOffer); });
    };
    loadPopupOffer();
    window.addEventListener('focus', loadPopupOffer);
    document.addEventListener('visibilitychange', loadPopupOffer);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', loadPopupOffer);
      document.removeEventListener('visibilitychange', loadPopupOffer);
    };
  }, [shouldShowOnPage]);

  useEffect(() => {
    if (!shouldShowOnPage) setVisible(false);
  }, [shouldShowOnPage]);

  // Page open aana delay kalichu auto-popup
  useEffect(() => {
    if (!offer || !shouldShowOnPage) return undefined;
    try {
      const store = festivalShowAgain === 'session' ? sessionStorage : localStorage;
      if (dismissId && store.getItem(DISMISS_KEY) === dismissId) return undefined;
    } catch { /* ignore */ }
    const id = setTimeout(() => setVisible(true), festivalDelayMs);
    return () => clearTimeout(id);
  }, [offer, shouldShowOnPage, dismissId, festivalDelayMs, festivalShowAgain]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [visible, close]);

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(offer.code); } catch {
      const el = document.createElement('textarea');
      el.value = offer.code; document.body.appendChild(el); el.select();
      document.execCommand('copy'); el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!shouldShowOnPage || !offer) return null;
  const pad = (n) => String(n).padStart(2, '0');

  return (
    <>
      {/* Festival Offer Button — drag to move, tap to open popup */}
      {!visible && (
        <button
          type="button"
          ref={fabRef}
          className={`fest-fab${dragging ? ' is-dragging' : ''}`}
          style={
            fabPos
              ? { left: fabPos.x, top: fabPos.y, right: 'auto', bottom: 'auto' }
              : undefined
          }
          onPointerDown={onFabPointerDown}
          onPointerMove={onFabPointerMove}
          onPointerUp={endFabDrag}
          onPointerCancel={endFabDrag}
          aria-label="Open festival offer. Drag to move."
          title="Drag to move · Tap to open"
        >
          <PartyPopper size={16} /> Festival Offer
        </button>
      )}

      {visible && (
        <div className="fest-overlay" onClick={close} role="dialog" aria-modal="true" aria-label={offer.title}>
          <div className="fest-popup" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="fest-close" onClick={close} aria-label="Close offer"><X size={18} /></button>
            <div className="fest-media">
              <img src={offer.image} alt={offer.title} />
              <span className="fest-badge"><Sparkles size={13} /> {offer.highlight}</span>
            </div>
            <div className="fest-body">
              <p className="fest-eyebrow">{offer.eyebrow}</p>
              <h2 className="fest-title">{offer.title}</h2>
              <p className="fest-highlight">{offer.highlight}</p>
              <p className="fest-desc">{offer.description}</p>
              {countdown && (
                <div className="fest-countdown" aria-label="Offer ends in">
                  {[['Days', countdown.d], ['Hrs', countdown.h], ['Min', countdown.m], ['Sec', countdown.s]].map(([label, v]) => (
                    <span key={label} className="fest-time"><strong>{pad(v)}</strong><small>{label}</small></span>
                  ))}
                </div>
              )}
              <button type="button" className="fest-code" onClick={copyCode} title="Copy code">
                <span>{offer.code}</span>
                {copied ? <><Check size={15} /> Copied!</> : <><Copy size={15} /> Copy</>}
              </button>
              <Link to={offer.ctaLink} className="fest-cta" onClick={close}>{offer.ctaText}</Link>
              <button type="button" className="fest-later" onClick={close}>No thanks, continue shopping</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default FestivalOfferPopup;
