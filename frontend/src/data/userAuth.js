// Storefront user session (stored locally after login/register).
const USER_KEY = 'aura-user';
const TOKEN_KEY = 'aura-customer-token';

export const getStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getCustomerToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const setCustomerToken = (token, { remember = true } = {}) => {
  try {
    if (!token) {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
      return;
    }
    if (remember) localStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
};

export const storeUser = (user, { remember = true } = {}) => {
  try {
    const { token, ...profile } = user || {};
    localStorage.setItem(USER_KEY, JSON.stringify(profile));
    if (token) setCustomerToken(token, { remember });
  } catch {
    // storage unavailable — session simply won't persist
  }
  window.dispatchEvent(new Event('aura-user-changed'));
};

export const clearUser = () => {
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('aura-user-changed'));
};

export const USER_CHANGED_EVENT = 'aura-user-changed';
