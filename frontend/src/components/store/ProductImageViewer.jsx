import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../styles/components/ProductImageViewer.css';

const ZOOM = 2.5;
const LB_MIN = 1;
const LB_MAX = 4;

/**
 * Desktop: Amazon hover lens + side magnifier
 * Mobile: tap → fullscreen zoom, pinch + drag to explore
 */
const ProductImageViewer = ({ src, alt = '', objectPosition = 'center center' }) => {
  const stageRef = useRef(null);
  const [active, setActive] = useState(false);
  const [lens, setLens] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [panel, setPanel] = useState({ top: 0, left: 0, w: 0, h: 0 });
  const [lightbox, setLightbox] = useState(false);
  const [lbScale, setLbScale] = useState(2.2);
  const [lbPos, setLbPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef({
    mode: null, // 'pan' | 'pinch'
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    startDist: 0,
    startScale: 2.2,
  });

  const placeZoom = useCallback((clientX, clientY) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w < 40 || h < 40) return;

    const lensW = w / ZOOM;
    const lensH = h / ZOOM;
    let x = clientX - rect.left - lensW / 2;
    let y = clientY - rect.top - lensH / 2;
    x = Math.max(0, Math.min(w - lensW, x));
    y = Math.max(0, Math.min(h - lensH, y));

    const gap = 14;
    let left = rect.right + gap;
    if (left + w > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - w - 8);
    }
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - h - 8));

    setLens({ x, y, w: lensW, h: lensH });
    setPanel({ top, left, w, h });
    setActive(true);
  }, []);

  const onMouseEnter = (e) => {
    if (window.matchMedia('(hover: none)').matches) return;
    placeZoom(e.clientX, e.clientY);
  };

  const onMouseMove = (e) => {
    if (window.matchMedia('(hover: none)').matches) return;
    placeZoom(e.clientX, e.clientY);
  };

  const onMouseLeave = () => setActive(false);

  const openLightbox = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setActive(false);
    setLbScale(window.innerWidth <= 720 ? 2.4 : 2.2);
    setLbPos({ x: 0, y: 0 });
    setLightbox(true);
  };

  const closeLightbox = () => {
    setLightbox(false);
    dragRef.current.mode = null;
  };

  useEffect(() => {
    if (!lightbox) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (ev) => {
      if (ev.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightbox]);

  const touchDistance = (touches) => {
    const [a, b] = touches;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  const onLbPointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.touches && e.touches.length === 2) {
      dragRef.current = {
        mode: 'pinch',
        startX: 0,
        startY: 0,
        origX: lbPos.x,
        origY: lbPos.y,
        startDist: touchDistance(e.touches),
        startScale: lbScale,
      };
      return;
    }

    const point = e.touches?.[0] || e;
    dragRef.current = {
      mode: 'pan',
      startX: point.clientX,
      startY: point.clientY,
      origX: lbPos.x,
      origY: lbPos.y,
      startDist: 0,
      startScale: lbScale,
    };
  };

  const onLbPointerMove = (e) => {
    if (!dragRef.current.mode) return;
    e.preventDefault();

    if (dragRef.current.mode === 'pinch' && e.touches?.length === 2) {
      const dist = touchDistance(e.touches);
      const next = Math.min(
        LB_MAX,
        Math.max(LB_MIN, dragRef.current.startScale * (dist / (dragRef.current.startDist || dist)))
      );
      setLbScale(next);
      return;
    }

    if (dragRef.current.mode !== 'pan') return;
    if (e.touches && e.touches.length > 1) return;

    const point = e.touches?.[0] || e;
    const dx = point.clientX - dragRef.current.startX;
    const dy = point.clientY - dragRef.current.startY;
    const limit = 180 * (lbScale / 2);
    setLbPos({
      x: Math.max(-limit, Math.min(limit, dragRef.current.origX + dx)),
      y: Math.max(-limit, Math.min(limit, dragRef.current.origY + dy)),
    });
  };

  const onLbPointerUp = (e) => {
    if (e.touches && e.touches.length === 1) {
      // One finger left after pinch — switch to pan
      const point = e.touches[0];
      dragRef.current = {
        mode: 'pan',
        startX: point.clientX,
        startY: point.clientY,
        origX: lbPos.x,
        origY: lbPos.y,
        startDist: 0,
        startScale: lbScale,
      };
      return;
    }
    dragRef.current.mode = null;
  };

  const resultPosX = `-${lens.x * ZOOM}px`;
  const resultPosY = `-${lens.y * ZOOM}px`;

  const zoomPortal =
    active &&
    panel.w > 0 &&
    createPortal(
      <div
        className="product-zoom__result"
        style={{
          top: panel.top,
          left: panel.left,
          width: panel.w,
          height: panel.h,
        }}
        aria-hidden="true"
      >
        <img
          src={src}
          alt=""
          className="product-zoom__result-img"
          draggable={false}
          style={{
            width: panel.w * ZOOM,
            height: panel.h * ZOOM,
            objectPosition,
            transform: `translate(${resultPosX}, ${resultPosY})`,
          }}
        />
      </div>,
      document.body
    );

  const lightboxPortal =
    lightbox &&
    createPortal(
      <div
        className="product-zoom-lb"
        role="dialog"
        aria-modal="true"
        aria-label={`${alt} full view`}
        onClick={closeLightbox}
      >
        <button
          type="button"
          className="product-zoom-lb__close"
          onClick={closeLightbox}
          aria-label="Close full view"
        >
          ×
        </button>
        <div
          className="product-zoom-lb__frame"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={onLbPointerDown}
          onMouseMove={onLbPointerMove}
          onMouseUp={onLbPointerUp}
          onMouseLeave={onLbPointerUp}
          onTouchStart={onLbPointerDown}
          onTouchMove={onLbPointerMove}
          onTouchEnd={onLbPointerUp}
        >
          <img
            src={src}
            alt={alt}
            className="product-zoom-lb__img"
            draggable={false}
            style={{
              transform: `translate(${lbPos.x}px, ${lbPos.y}px) scale(${lbScale})`,
            }}
          />
          <p className="product-zoom-lb__hint">
            Drag to move · Pinch to zoom · Tap outside to close
          </p>
        </div>
      </div>,
      document.body
    );

  return (
    <>
      <div className={`product-zoom${active ? ' is-hovering' : ''}`}>
        <div
          ref={stageRef}
          className="product-zoom__stage"
          onMouseEnter={onMouseEnter}
          onMouseMove={onMouseMove}
          onMouseLeave={onMouseLeave}
          onClick={openLightbox}
          role="button"
          tabIndex={0}
          aria-label={`${alt} — tap to zoom`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') openLightbox(e);
          }}
        >
          <img
            src={src}
            alt={alt}
            className="product-zoom__img"
            draggable={false}
            style={{ objectPosition }}
          />

          {active && (
            <div
              className="product-zoom__lens"
              style={{
                width: lens.w,
                height: lens.h,
                transform: `translate(${lens.x}px, ${lens.y}px)`,
              }}
              aria-hidden="true"
            />
          )}

          <span className="product-zoom__hint product-zoom__hint--desktop" aria-hidden="true">
            Hover to zoom · Click full view
          </span>
          <span className="product-zoom__hint product-zoom__hint--mobile" aria-hidden="true">
            Tap to zoom
          </span>
        </div>
      </div>

      {zoomPortal}
      {lightboxPortal}
    </>
  );
};

export default ProductImageViewer;
