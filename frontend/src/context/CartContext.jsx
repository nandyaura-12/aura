import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  TAX_RATE,
  addressSummary,
  roundMoney,
} from '../data/checkout';
import {
  createCashfreeSessionApi,
  createOrderApi,
  fetchOffers,
  quoteShippingApi,
  verifyCashfreePaymentApi,
} from '../services/api';
import { getShippingSettings, STORE_SETTINGS_CHANGED } from '../data/storeSettings';
import { quoteLocalShipping } from '../lib/shippingQuote';
import { getStoredUser, USER_CHANGED_EVENT } from '../data/userAuth';
import { getSignedInStoreUser, isStoreLoggedIn } from '../lib/requireStoreLogin';

// v6: new visitors start with an empty cart (older versions pre-filled demo items, and a
// v5 save written during development could still hold them).
const STORAGE_KEY = 'aura-checkout-v6';
const PENDING_CASHFREE_KEY = 'aura-cashfree-pending';
const CartContext = createContext(null);

// Saved delivery details and cart items live per account (never demo/sample data).
const PROFILE_PREFIX = 'aura-checkout-profile-v1:';
const CART_ITEMS_PREFIX = 'aura-cart-items-v1:';

const defaultCard = {
  number: '',
  name: '',
  expiry: '',
  cvc: '',
};

const defaultState = {
  items: [],
  addresses: [],
  selectedAddressId: '',
  contact: { email: '', phone: '' },
  profileOwner: '',
  promoCode: '',
  discountRate: 0,
  discountFixed: 0,
  paymentMethod: 'cashfree',
  upiApp: 'gpay',
  upiId: '',
  upiVerified: false,
  card: defaultCard,
  billingSame: true,
  billing: { street: '', city: '', state: '', zip: '' },
  order: null,
};

const ownerOf = (user) => String(user?.email || '').trim().toLowerCase();

const readProfile = (owner) => {
  if (!owner) return null;
  try {
    return JSON.parse(localStorage.getItem(`${PROFILE_PREFIX}${owner}`) || 'null');
  } catch {
    return null;
  }
};

/** Addresses + contact belonging to the signed-in account only (empty if none saved). */
const profileFields = (owner, user) => {
  const saved = readProfile(owner);
  const addresses = Array.isArray(saved?.addresses) ? saved.addresses : [];
  const selectedAddressId = addresses.some((item) => item.id === saved?.selectedAddressId)
    ? saved.selectedAddressId
    : (addresses.find((item) => item.isDefault) || addresses[0])?.id || '';
  return {
    addresses,
    selectedAddressId,
    contact: {
      email: String(saved?.contact?.email || user?.email || ''),
      phone: String(saved?.contact?.phone || user?.phone || ''),
    },
    profileOwner: owner,
  };
};

const readCartItems = (owner) => {
  if (!owner) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(`${CART_ITEMS_PREFIX}${owner}`) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Swap in the right account's saved details & cart whenever the signed-in user changes. */
const applyOwner = (base, user) => {
  const owner = ownerOf(user);
  if ((base.profileOwner || '') === owner) {
    if (!owner && base.items?.length) {
      return {
        ...base,
        items: [],
        promoCode: '',
        discountRate: 0,
        discountFixed: 0,
        order: null,
      };
    }
    return base;
  }
  return {
    ...base,
    ...profileFields(owner, user),
    items: owner ? readCartItems(owner) : [],
    promoCode: '',
    discountRate: 0,
    discountFixed: 0,
    order: null,
  };
};

const loadState = () => {
  let base = defaultState;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) base = { ...defaultState, ...JSON.parse(raw) };
  } catch {
    base = defaultState;
  }
  return applyOwner(base, getSignedInStoreUser());
};

const buildTotals = (items, discountRate, discountFixed = 0, shippingAmount = 0) => {
  const groups = new Map();
  items.forEach((item) => {
    const current = groups.get(item.currency) || {
      currency: item.currency,
      subtotal: 0,
      count: 0,
    };
    current.subtotal = roundMoney(current.subtotal + item.unitPrice * item.qty);
    current.count += 1;
    groups.set(item.currency, current);
  });

  const list = [...groups.values()];
  return list.map((group, index) => {
    const rateDiscount = roundMoney(group.subtotal * discountRate);
    const fixed = group.currency === 'INR' || groups.size === 1 ? discountFixed : 0;
    const discount = roundMoney(Math.min(group.subtotal, rateDiscount + fixed));
    const taxable = roundMoney(group.subtotal - discount);
    const tax = roundMoney(taxable * TAX_RATE);
    // Apply delivery charge once on the INR group (or the only / first group).
    const shipping =
      group.currency === 'INR' || (list.length === 1 && index === 0) || (index === 0 && !list.some((g) => g.currency === 'INR'))
        ? roundMoney(Math.max(0, Number(shippingAmount) || 0))
        : 0;
    const total = roundMoney(taxable + shipping + tax);
    return { ...group, discount, tax, shipping, total };
  });
};

export const CartProvider = ({ children }) => {
  const [state, setState] = useState(loadState);
  const [offers, setOffers] = useState([]);
  const [shippingQuote, setShippingQuote] = useState({
    amount: 0,
    distanceKm: null,
    message: '',
    loading: false,
    error: '',
    pincode: '',
    freeApplied: false,
  });
  const [shippingSettingsVersion, setShippingSettingsVersion] = useState(0);

  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Save the signed-in user's addresses / contact / cart items against their own account.
  useEffect(() => {
    if (!state.profileOwner) return;
    try {
      localStorage.setItem(
        `${PROFILE_PREFIX}${state.profileOwner}`,
        JSON.stringify({
          addresses: state.addresses,
          selectedAddressId: state.selectedAddressId,
          contact: state.contact,
        })
      );
      localStorage.setItem(
        `${CART_ITEMS_PREFIX}${state.profileOwner}`,
        JSON.stringify(state.items)
      );
    } catch {
      /* storage unavailable */
    }
  }, [state.profileOwner, state.addresses, state.selectedAddressId, state.contact, state.items]);

  // Login / logout / switching accounts: never carry another user's details over.
  useEffect(() => {
    const sync = () => setState((prev) => applyOwner(prev, getSignedInStoreUser()));
    window.addEventListener(USER_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(USER_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchOffers()
      .then((res) => {
        if (!cancelled) setOffers(res.data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const taxableSubtotal = useMemo(() => {
    const groups = buildTotals(state.items, state.discountRate, state.discountFixed || 0, 0);
    return groups.reduce((sum, group) => sum + (group.subtotal - group.discount), 0);
  }, [state.items, state.discountRate, state.discountFixed]);

  const selectedAddress = useMemo(
    () => state.addresses.find((item) => item.id === state.selectedAddressId) || null,
    [state.addresses, state.selectedAddressId]
  );

  useEffect(() => {
    const bump = () => setShippingSettingsVersion((n) => n + 1);
    window.addEventListener(STORE_SETTINGS_CHANGED, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(STORE_SETTINGS_CHANGED, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  useEffect(() => {
    const pin = String(selectedAddress?.zip || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(pin)) {
      setShippingQuote({
        amount: 0,
        distanceKm: null,
        message: selectedAddress ? 'Enter a valid 6-digit Indian pincode' : '',
        loading: false,
        error: selectedAddress && pin ? 'Invalid pincode' : '',
        pincode: pin,
        freeApplied: false,
      });
      return undefined;
    }

    let cancelled = false;
    setShippingQuote((prev) => ({ ...prev, loading: true, error: '', pincode: pin }));

    const applyQuote = (data) => {
      if (cancelled) return;
      setShippingQuote({
        amount: Number(data.amount) || 0,
        distanceKm: data.distanceKm ?? null,
        message: data.message || '',
        loading: false,
        error: data.ok === false ? data.message || 'Invalid pincode' : '',
        pincode: pin,
        freeApplied: Boolean(data.freeApplied),
      });
    };

    const timer = setTimeout(async () => {
      // Local admin settings first (works before /api/shipping is deployed).
      try {
        const local = await quoteLocalShipping(getShippingSettings(), pin, taxableSubtotal);
        applyQuote(local);
      } catch {
        /* ignore */
      }
      quoteShippingApi(pin, taxableSubtotal)
        .then((res) => applyQuote(res.data || {}))
        .catch(() => {});
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedAddress, taxableSubtotal, shippingSettingsVersion]);

  const totals = useMemo(
    () =>
      buildTotals(
        state.items,
        state.discountRate,
        state.discountFixed || 0,
        shippingQuote.amount
      ),
    [state.items, state.discountRate, state.discountFixed, shippingQuote.amount]
  );

  const itemCount = state.items.reduce((sum, item) => sum + item.qty, 0);

  const updateQty = (id, qty) => {
    setState((prev) => {
      if (qty < 1) {
        return { ...prev, items: prev.items.filter((item) => item.id !== id) };
      }
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== id) return item;
          const next = Math.min(item.stock, qty);
          return { ...item, qty: next };
        }),
      };
    });
  };

  const removeItem = (id) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const addItem = (product) => {
    if (!isStoreLoggedIn()) return;
    setState((prev) => {
      const qty = product.qty || 1;
      const existing = prev.items.find((item) => item.id === product.id);
      if (existing) {
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === product.id
              ? { ...item, qty: Math.min(item.stock, item.qty + qty) }
              : item
          ),
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            stock: product.stock || 8,
            currency: product.currency || 'INR',
            ...product,
            qty: Math.min(product.stock || 8, qty),
          },
        ],
      };
    });
  };

  const applyPromo = (code) => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return 'Enter a promo code';

    const subtotal = state.items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const offer = offers.find(
      (item) => item.code?.toUpperCase() === normalized && item.status === 'Active'
    );

    if (offer) {
      if (offer.minimumPurchase && subtotal < Number(offer.minimumPurchase)) {
        return `Add ₹${Number(offer.minimumPurchase).toLocaleString('en-IN')} to use this code`;
      }
      if (offer.discountType === 'Fixed Amount') {
        setState((prev) => ({
          ...prev,
          promoCode: normalized,
          discountRate: 0,
          discountFixed: Number(offer.discountValue) || 0,
        }));
        return '';
      }
      setState((prev) => ({
        ...prev,
        promoCode: normalized,
        discountRate: (Number(offer.discountValue) || 0) / 100,
        discountFixed: 0,
      }));
      return '';
    }

    if (normalized === 'AURA10') {
      setState((prev) => ({ ...prev, promoCode: normalized, discountRate: 0.1, discountFixed: 0 }));
      return '';
    }
    return "That code isn't valid";
  };

  const clearPromo = () => {
    setState((prev) => ({ ...prev, promoCode: '', discountRate: 0, discountFixed: 0 }));
  };

  const setContact = (contact) => {
    setState((prev) => ({ ...prev, contact: { ...prev.contact, ...contact } }));
  };

  const selectAddress = (id) => {
    setState((prev) => ({ ...prev, selectedAddressId: id }));
  };

  const saveAddress = (draft, editingId) => {
    setState((prev) => {
      const id = editingId || `addr-${Date.now()}`;
      const nextAddress = { ...draft, id, isDefault: Boolean(draft.isDefault) };
      let addresses = prev.addresses.map((address) =>
        address.id === id ? nextAddress : address
      );
      if (!editingId) addresses = [...addresses, nextAddress];
      if (nextAddress.isDefault) {
        addresses = addresses.map((address) => ({
          ...address,
          isDefault: address.id === id,
        }));
      }
      return { ...prev, addresses, selectedAddressId: id };
    });
  };

  const setPayment = (patch) => {
    setState((prev) => ({ ...prev, ...patch }));
  };

  const setCard = (patch) => {
    setState((prev) => ({ ...prev, card: { ...prev.card, ...patch } }));
  };

  const buildCheckoutPayload = () => {
    const address = state.addresses.find((item) => item.id === state.selectedAddressId);
    if (!address) {
      throw new Error('Choose a shipping address.');
    }
    if (!state.items.length) {
      throw new Error('Your cart is empty.');
    }

    const totalAmount = roundMoney(totals.reduce((sum, group) => sum + group.total, 0));
    const customerName = `${address.firstName} ${address.lastName}`.trim();
    const customerPhone = state.contact.phone || address.phone || '';
    const sessionUser = getStoredUser();
    const customerEmail = String(
      sessionUser?.email || state.contact.email || ''
    )
      .trim()
      .toLowerCase();

    const destinationPincode = String(address.zip || '').replace(/\D/g, '');
    const shippingAmount = roundMoney(
      totals.reduce((sum, group) => sum + (group.shipping || 0), 0)
    );

    return {
      address,
      totalAmount,
      payload: {
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress: addressSummary(address),
        paymentMethod: 'cashfree',
        totalAmount,
        shippingAmount,
        destinationPincode,
        items: state.items.map((item) => ({
          productId: item.id,
          productName: item.title,
          quantity: item.qty,
          price: item.unitPrice,
          image: item.image,
        })),
      },
    };
  };

  const startCashfreePayment = async () => {
    const { address, payload } = buildCheckoutPayload();
    const response = await createCashfreeSessionApi(payload);
    const session = response.data;

    try {
      sessionStorage.setItem(
        PENDING_CASHFREE_KEY,
        JSON.stringify({
          orderId: session.orderId,
          items: state.items,
          totals,
          address,
          contact: state.contact,
        })
      );
    } catch {
      /* ignore storage errors */
    }

    setState((prev) => ({ ...prev, paymentMethod: 'cashfree' }));
    return session;
  };

  const completeCashfreePayment = async (orderId) => {
    const response = await verifyCashfreePaymentApi(orderId);
    let pending = null;
    try {
      pending = JSON.parse(sessionStorage.getItem(PENDING_CASHFREE_KEY) || 'null');
    } catch {
      pending = null;
    }

    const apiOrder = response.data.order;
    const order = {
      id: apiOrder?.orderId || orderId,
      items: pending?.items || state.items,
      totals: pending?.totals || totals,
      address: pending?.address || state.addresses.find((item) => item.id === state.selectedAddressId),
      contact: pending?.contact || state.contact,
      paymentMethod: 'cashfree',
      placedAt: apiOrder?.createdAt || new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      order,
      items: [],
      promoCode: '',
      discountRate: 0,
      discountFixed: 0,
      paymentMethod: 'cashfree',
    }));

    try {
      sessionStorage.removeItem(PENDING_CASHFREE_KEY);
    } catch {
      /* ignore */
    }

    return order;
  };

  const placeOrder = async () => {
    const { address, payload } = buildCheckoutPayload();
    const response = await createOrderApi({
      ...payload,
      paymentMethod: state.paymentMethod || 'cashfree',
    });

    const order = {
      id: response.data.orderId,
      items: state.items,
      totals,
      address,
      contact: state.contact,
      paymentMethod: state.paymentMethod || 'cashfree',
      placedAt: response.data.createdAt,
    };
    setState((prev) => ({
      ...prev,
      order,
      items: [],
      promoCode: '',
      discountRate: 0,
      discountFixed: 0,
    }));
    return order;
  };

  const value = {
    ...state,
    totals,
    itemCount,
    shippingQuote,
    selectedAddress,
    updateQty,
    removeItem,
    addItem,
    applyPromo,
    clearPromo,
    setContact,
    selectAddress,
    saveAddress,
    setPayment,
    setCard,
    placeOrder,
    startCashfreePayment,
    completeCashfreePayment,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
};
