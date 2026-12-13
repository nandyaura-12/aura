import axios from 'axios';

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
export const fetchMyOrders = (email) => api.get(`/orders`, { params: { email } });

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
export const fetchReports = (startDate = '', endDate = '', productId = '') =>
  api.get(`/reports`, { params: { startDate, endDate, productId } });

// Upload API
export const uploadImageApi = (file) => {
  const formData = new FormData();
  formData.append('image', file);
  return api.post(`/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Shipping / delivery charges
export const fetchShippingConfigApi = () => api.get(`/shipping/config`);
export const updateShippingConfigApi = (config) => api.put(`/shipping/config`, config);
export const quoteShippingApi = (pincode, subtotal = 0) =>
  api.post(`/shipping/quote`, { pincode, subtotal });

export default api;
