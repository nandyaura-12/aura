import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from '../lib/toast';
import { useCart } from './CartContext';
import { getCustomerToken, USER_CHANGED_EVENT } from '../data/userAuth';
import { getSignedInStoreUser, isStoreLoggedIn } from '../lib/requireStoreLogin';
import {
  restockWishlistCancelApi,
  restockWishlistSubscribeApi,
  restockWishlistSyncApi,
} from '../services/api';

const STORAGE_PREFIX = 'aura-wishlist-v1:';
const WishlistContext = createContext(null);

const ownerOf = (user) => String(user?.email || '').trim().toLowerCase();
const signedInOwner = () => ownerOf(getSignedInStoreUser());

const loadWishlist = (owner) => {
  if (!owner) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${owner}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const productKeyOf = (item) =>
  String(item?.slug || item?.id || item?._id || '').trim();

const notifyRestockSubscribe = (item) => {
  if (!getCustomerToken()) return;
  const productId = productKeyOf(item);
  if (!productId) return;
  restockWishlistSubscribeApi(productId).catch(() => {});
};

const notifyRestockCancel = (itemOrId) => {
  if (!getCustomerToken()) return;
  const productId =
    typeof itemOrId === 'string' ? itemOrId : productKeyOf(itemOrId);
  if (!productId) return;
  restockWishlistCancelApi(productId).catch(() => {});
};

const notifyRestockSync = (wishlistItems) => {
  if (!getCustomerToken()) return;
  const items = (wishlistItems || []).map((item) => ({
    id: item.id,
    slug: item.slug,
    productId: productKeyOf(item),
  }));
  restockWishlistSyncApi(items).catch(() => {});
};

// Accepts product shapes from Home cards, Collections catalogue and the API.
export const normalizeWishlistItem = (product) => {
  const priceText =
    typeof product.price === 'string'
      ? product.price
      : product.unitPrice != null
        ? `₹${Number(product.unitPrice).toLocaleString('en-IN')}`
        : '';
  return {
    id: product.id || product.slug || product._id || product.name || product.title,
    title: product.title || product.name || 'Antique Piece',
    price: priceText,
    unitPrice:
      product.unitPrice != null
        ? Number(product.unitPrice)
        : Number(String(priceText).replace(/[^\d.]/g, '')) || 0,
    image: product.image || product.images?.[0] || '',
    slug: product.slug || product.id || '',
    stock: product.stock,
  };
};

export const WishlistProvider = ({ children }) => {
  const [owner, setOwner] = useState(() => signedInOwner());
  const [items, setItems] = useState(() => loadWishlist(signedInOwner()));
  const { items: cartItems } = useCart();

  // Clear wishlist on logout and load the right user's wishlist on login/account switch.
  useEffect(() => {
    const sync = () => {
      const nextOwner = signedInOwner();
      setOwner((prevOwner) => {
        if (prevOwner === nextOwner) return prevOwner;
        setItems(loadWishlist(nextOwner));
        return nextOwner;
      });
    };
    window.addEventListener(USER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!owner) return;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${owner}`, JSON.stringify(items));
    } catch {
      /* storage unavailable */
    }
  }, [owner, items]);

  useEffect(() => {
    if (!owner) return;
    notifyRestockSync(items);
  }, [owner]);

  // Remove any wishlisted product once it is added to the cart.
  useEffect(() => {
    if (!cartItems?.length) return;
    const cartKeys = new Set();
    cartItems.forEach((c) => {
      if (c.id) cartKeys.add(String(c.id));
      if (c.slug) cartKeys.add(String(c.slug));
    });
    setItems((prev) => {
      const next = prev.filter(
        (w) => !cartKeys.has(String(w.id)) && (!w.slug || !cartKeys.has(String(w.slug)))
      );
      if (next.length !== prev.length) {
        prev
          .filter((w) => !next.some((n) => n.id === w.id))
          .forEach((removed) => notifyRestockCancel(removed));
      }
      return next.length === prev.length ? prev : next;
    });
  }, [cartItems]);

  const isWishlisted = (id) => Boolean(owner) && items.some((item) => item.id === id);

  const toggleWishlist = (product) => {
    if (!isStoreLoggedIn() || !owner) return false;
    const entry = normalizeWishlistItem(product);
    if (!entry.id) return false;
    if (items.some((item) => item.id === entry.id)) {
      setItems((prev) => prev.filter((item) => item.id !== entry.id));
      notifyRestockCancel(entry);
      toast.success('Removed from your wishlist');
      return false;
    }
    setItems((prev) => [...prev, entry]);
    notifyRestockSubscribe(entry);
    toast.success('Added to your wishlist ❤');
    return true;
  };

  const removeFromWishlist = (id) => {
    if (!isStoreLoggedIn() || !owner) return;
    const existing = items.find((item) => item.id === id);
    setItems((prev) => prev.filter((item) => item.id !== id));
    notifyRestockCancel(existing || id);
  };

  const value = useMemo(
    () => ({
      wishlistItems: items,
      wishlistCount: items.length,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
    }),
    [items]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};

export const useWishlist = () => {
  const context = useContext(WishlistContext);
  if (!context) throw new Error('useWishlist must be used within WishlistProvider');
  return context;
};
