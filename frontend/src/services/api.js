import axios from 'axios';
import { getAdminToken, logoutAdmin, setAdminToken } from '../data/adminAuth';
import { clearUser, getCustomerToken } from '../data/userAuth';

// Local: Vite proxies `/api` → backend. Production: set VITE_API_URL (e.g. https://api.YOUR_DOMAIN/api)
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

/** Absolute URL for API-hosted files (/uploads/...) when frontend is on another domain. */
export const mediaUrl = (url) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  if (url.startsWith('/')) return `${origin}${url}`;
  return url;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  const customerToken = getCustomerToken();
  const adminToken = getAdminToken();
  // Customer token on Authorization; admin on X-Admin-Authorization so roles never collide.
  if (customerToken) {
    config.headers.Authorization = `Bearer ${customerToken}`;
    config.__auraCustomerAuth = true;
  }
  if (adminToken) {
    config.headers['X-Admin-Authorization'] = `Bearer ${adminToken}`;
    config.__auraAdminAuth = true;
    // Admin-only calls without a customer session still use Authorization.
    if (!customerToken) {
      config.headers.Authorization = `Bearer ${adminToken}`;
    }
  }
  return config;
});

const isCustomerAuthFailureMessage = (message = '') => {
  const msg = String(message).toLowerCase();
  return (
    msg.includes('customer authentication') ||
    msg.includes('customer session') ||
    msg.includes('customer token') ||
    msg.includes('invalid customer') ||
    msg.includes('sign in again') ||
    msg.includes('session expired')
  );
};

const isAdminAuthFailureMessage = (message = '') => {
  const msg = String(message).toLowerCase();
  return (
    msg.includes('admin authentication') ||
    msg.includes('admin session') ||
    msg.includes('admin token') ||
    msg.includes('invalid admin') ||
    msg.includes('sign in again') ||
    msg.includes('session expired')
  );
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const config = error?.config || {};
    const url = String(config.url || '');
    const message = error?.response?.data?.message || '';
    const onAdmin =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
    const isAdminAuthCall = url.includes('/admin/login');
    const isCustomerAuthCall =
      url.includes('/customers/login') ||
      url.includes('/customers/register') ||
      url.includes('/customers/google');

    // Admin: only clear when this request carried an admin token and auth failed on admin UI.
    if (
      status === 401 &&
      !isAdminAuthCall &&
      config.__auraAdminAuth &&
      onAdmin &&
      isAdminAuthFailureMessage(message)
    ) {
      logoutAdmin();
      window.location.assign('/admin/login');
    }

    // Customer: only clear when this request carried a customer token and the server
    // rejected that customer auth (not unrelated 401s on public/admin endpoints).
    if (
      status === 401 &&
      !isCustomerAuthCall &&
      config.__auraCustomerAuth &&
      !onAdmin &&
      isCustomerAuthFailureMessage(message)
    ) {
      clearUser();
    }

    return Promise.reject(error);
  }
);

// Admin auth API
export const adminLoginApi = (email, password) =>
  api.post(`/admin/login`, { email, password });
export const adminMeApi = () => api.get(`/admin/me`);
export const adminChangePasswordApi = (currentPassword, nextPassword) =>
  api.put(`/admin/password`, { currentPassword, nextPassword });
export const adminChangeEmailApi = (currentPassword, nextEmail) =>
  api.put(`/admin/email`, { currentPassword, nextEmail });

export const persistAdminApiToken = (token) => setAdminToken(token);

// Products API
export const fetchProducts = (search = '', category = '') =>
  api.get(`/products`, { params: { search, category } });
export const fetchProduct = (idOrSlug) => api.get(`/products/${encodeURIComponent(idOrSlug)}`);
export const createProductApi = (productData) => api.post(`/products`, productData);
export const updateProductApi = (id, productData) => api.put(`/products/${id}`, productData);
export const deleteProductApi = (id) => api.delete(`/products/${id}`);

// Categories API
export const CATEGORIES_CHANGED_EVENT = 'aura-categories-changed';
export const notifyCategoriesChanged = () => {
  window.dispatchEvent(new Event(CATEGORIES_CHANGED_EVENT));
};
export const fetchCategories = () => api.get(`/categories`);
export const createCategoryApi = (categoryData) => api.post(`/categories`, categoryData);
export const updateCategoryApi = (id, categoryData) => api.put(`/categories/${id}`, categoryData);
export const deleteCategoryApi = (id) => api.delete(`/categories/${id}`);

// Orders API
export const fetchOrders = (status = '', search = '') =>
  api.get(`/orders`, { params: { status, search } });
export const createOrderApi = (orderData) => api.post(`/orders`, orderData);
export const updateOrderStatusApi = (id, statusData) =>
  api.put(`/orders/${id}/status`, statusData);
export const deleteOrderApi = (id) => api.delete(`/orders/${id}`);

// Cashfree payments
export const createCashfreeSessionApi = (payload) =>
  api.post(`/payments/cashfree/session`, payload);
export const verifyCashfreePaymentApi = (orderId) =>
  api.post(`/payments/cashfree/verify`, { orderId }, { timeout: 20000 });

// Customers API
export const fetchCustomers = (search = '', status = '') =>
  api.get(`/customers`, { params: { search, status } });
export const updateCustomerStatusApi = (id, status) =>
  api.put(`/customers/${id}/status`, { status });

// Offers API
export const fetchOffers = () => api.get(`/offers`);
export const createOfferApi = (offerData) => api.post(`/offers`, offerData);
export const updateOfferApi = (id, offerData) => api.put(`/offers/${id}`, offerData);
export const deleteOfferApi = (id) => api.delete(`/offers/${id}`);

// Storefront User Auth API
export const registerUserApi = (userData) => api.post(`/customers/register`, userData);
export const loginUserApi = (credentials) => api.post(`/customers/login`, credentials);
export const googleLoginApi = (payload) => api.post(`/customers/google`, payload);
/** Authenticated customer orders — uses Bearer customer token (GET /orders/me). */
export const fetchMyOrders = () => api.get(`/orders/me`);

// Reviews (signed-in + Delivered order required to create)
export const fetchProductReviewsApi = (idOrSlug) =>
  api.get(`/reviews/product/${encodeURIComponent(idOrSlug)}`);
export const fetchReviewEligibilityApi = (email, productId) =>
  api.get(`/reviews/eligibility`, { params: { email, productId } });
export const createReviewApi = (payload) => api.post(`/reviews`, payload);
export const fetchAdminReviewsApi = (search = '', status = '') =>
  api.get(`/reviews`, { params: { search, status } });
export const updateReviewStatusApi = (id, status) =>
  api.put(`/reviews/${id}/status`, { status });
export const deleteReviewApi = (id) => api.delete(`/reviews/${id}`);

// FAQs (public list + admin CRUD)
export const FAQS_CHANGED_EVENT = 'aura-faqs-changed';
const FAQ_TIMEOUT = { timeout: 15000 }; // fail fast instead of hanging on "Loading…"
export const fetchFaqsApi = () => api.get(`/faqs`, FAQ_TIMEOUT);
export const fetchAdminFaqsApi = () => api.get(`/faqs/all`, FAQ_TIMEOUT);
export const createFaqApi = (data) => api.post(`/faqs`, data, FAQ_TIMEOUT);
export const updateFaqApi = (id, data) => api.put(`/faqs/${id}`, data, FAQ_TIMEOUT);
export const reorderFaqsApi = (ids) => api.put(`/faqs/reorder`, { ids }, FAQ_TIMEOUT);
export const deleteFaqApi = (id) => api.delete(`/faqs/${id}`, FAQ_TIMEOUT);

// Reports API (Customized date range & product based)
export const fetchReports = (startDate = '', endDate = '', productId = '', preset = '') =>
  api.get(`/reports`, {
    params: {
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(productId ? { productId } : {}),
      ...(preset ? { preset } : {}),
    },
  });

// Inventory (admin)
export const fetchInventoryApi = () => api.get(`/inventory`);
export const updateInventorySettingsApi = (data) => api.put(`/inventory/settings`, data);
export const adjustInventoryApi = (data) => api.post(`/inventory/adjust`, data);
export const fetchInventoryMovementsApi = (params = {}) =>
  api.get(`/inventory/movements`, { params });
export const fetchDeadStockApi = (days = 90) =>
  api.get(`/inventory/dead-stock`, { params: { days } });

// Payments admin
export const fetchAdminPaymentsApi = (status = 'All', params = {}) =>
  api.get(`/payments/admin`, { params: { status, ...params } });
export const reconcileAdminPaymentApi = (orderId) =>
  api.post(`/payments/admin/${encodeURIComponent(orderId)}/reconcile`);

// Restock notifications
export const restockSubscribeApi = (email, productId) =>
  api.post(`/restock/subscribe`, { email, productId });
export const restockWishlistSubscribeApi = (productId) =>
  api.post(`/restock/wishlist`, { productId });
export const restockWishlistCancelApi = (productId) =>
  api.post(`/restock/wishlist/cancel`, { productId });
export const restockWishlistSyncApi = (items) =>
  api.post(`/restock/wishlist/sync`, { items });
export const fetchRestockSubscriptionsApi = () => api.get(`/restock/subscriptions`);
export const fetchRestockEventsApi = () => api.get(`/restock/events`);

// Admin delivery notifications
export const ADMIN_NOTIFICATIONS_CHANGED_EVENT = 'aura-admin-notifications-changed';
export const notifyAdminNotificationsChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ADMIN_NOTIFICATIONS_CHANGED_EVENT));
  }
};
export const fetchAdminNotificationsApi = (params = {}) =>
  api.get(`/admin/notifications`, { params });
export const markAdminNotificationReadApi = (id) =>
  api.patch(`/admin/notifications/${encodeURIComponent(id)}/read`);
export const markAllAdminNotificationsReadApi = () =>
  api.patch(`/admin/notifications/read-all`);

// Shop the Look
export const fetchProductLookApi = (idOrSlug) =>
  api.get(`/products/${encodeURIComponent(idOrSlug)}/look`);

/**
 * Download admin CSV export with Bearer auth (blob). Types: orders, payments, inventory, etc.
 */
export const downloadAdminExport = async (type, params = {}) => {
  const response = await api.get(`/exports/${encodeURIComponent(type)}`, {
    params,
    responseType: 'blob',
  });
  const disposition = response.headers['content-disposition'] || '';
  const match = /filename\*?=(?:UTF-8'')?["']?([^"';]+)/i.exec(disposition);
  const filename = match ? decodeURIComponent(match[1].trim()) : `aura-${type}.csv`;
  const blob = new Blob([response.data], {
    type: response.headers['content-type'] || 'text/csv;charset=utf-8',
  });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.URL.revokeObjectURL(url);
};

// Upload API
export const uploadImageApi = (file) => {
  const formData = new FormData();
  formData.append('image', file);
  return api.post(`/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Global store settings
export const fetchStoreSettingsApi = () => api.get(`/store-settings`);
export const updateStoreSettingsApi = (settings) => api.put(`/store-settings`, settings);

// Shipping / delivery charges
export const fetchShippingConfigApi = () => api.get(`/shipping/config`);
export const updateShippingConfigApi = (config) => api.put(`/shipping/config`, config);
export const quoteShippingApi = (pincode, subtotal = 0) =>
  api.post(`/shipping/quote`, { pincode, subtotal });

export default api;
