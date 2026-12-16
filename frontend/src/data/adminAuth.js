// Admin login gate (UI + API token).
// Production: set VITE_ADMIN_EMAIL only as a login placeholder hint (optional).
// Never embed a default password in the client bundle.
const ADMIN_EMAIL = String(import.meta.env.VITE_ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASSWORD = String(import.meta.env.VITE_ADMIN_PASSWORD || '');

const SESSION_KEY = 'aura-admin-session';
const TOKEN_KEY = 'aura-admin-token';
const PASSWORD_KEY = 'aura-admin-password';
const EMAIL_KEY = 'aura-admin-email';

const readStoredPassword = () => {
  try {
    return localStorage.getItem(PASSWORD_KEY) || '';
  } catch {
    return '';
  }
};

const readStoredEmail = () => {
  try {
    return (localStorage.getItem(EMAIL_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
};

export const getAdminPassword = () => readStoredPassword() || ADMIN_PASSWORD;

export const getAdminEmail = () => readStoredEmail() || ADMIN_EMAIL;

export const isCustomAdminPassword = () => Boolean(readStoredPassword());

export const isCustomAdminEmail = () => Boolean(readStoredEmail());

/** True only in Vite DEV — never show credential hints in production builds. */
export const showAdminLoginHint = () => Boolean(import.meta.env.DEV);

export const getAdminToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const setAdminToken = (token) => {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};

export const isAdminLoggedIn = () => {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1' && Boolean(getAdminToken());
  } catch {
    return false;
  }
};

/**
 * Complete UI session after a successful backend /api/admin/login.
 */
export const completeAdminLogin = (token, email) => {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    if (email) {
      try {
        localStorage.setItem(EMAIL_KEY, String(email).trim().toLowerCase());
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
};

/** @deprecated Prefer completeAdminLogin after API auth. */
export const loginAdmin = (email, password) => {
  const expectedEmail = getAdminEmail();
  const expectedPassword = getAdminPassword();
  if (!expectedEmail || !expectedPassword) return false;
  const ok =
    String(email || '').trim().toLowerCase() === expectedEmail && password === expectedPassword;
  if (ok) sessionStorage.setItem(SESSION_KEY, '1');
  return ok;
};

export const changeAdminPassword = (currentPassword, nextPassword) => {
  if (String(currentPassword || '') !== getAdminPassword()) {
    return { ok: false, message: 'Current password is incorrect.' };
  }
  const next = String(nextPassword || '');
  if (
    /\s/.test(next) ||
    next.length < 8 ||
    !/[A-Za-z]/.test(next) ||
    !/[0-9]/.test(next) ||
    !/[^A-Za-z0-9]/.test(next)
  ) {
    return {
      ok: false,
      message:
        'New password must be at least 8 characters and include letters, numbers, and a special character. Spaces are not allowed.',
    };
  }
  if (next === currentPassword) {
    return { ok: false, message: 'Choose a password different from the current one.' };
  }
  try {
    localStorage.setItem(PASSWORD_KEY, next);
  } catch {
    return { ok: false, message: 'Could not save the new password in this browser.' };
  }
  return { ok: true };
};

export const changeAdminEmail = (currentPassword, nextEmail) => {
  if (String(currentPassword || '') !== getAdminPassword()) {
    return { ok: false, message: 'Current password is incorrect.' };
  }
  const email = String(nextEmail || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: 'Enter a valid email address.' };
  }
  if (email === getAdminEmail()) {
    return { ok: false, message: 'That is already the current admin email.' };
  }
  try {
    localStorage.setItem(EMAIL_KEY, email);
  } catch {
    return { ok: false, message: 'Could not save the new email in this browser.' };
  }
  return { ok: true, email };
};

export const logoutAdmin = () => {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};

/** @deprecated Prefer getAdminEmail() — kept for older call sites. */
export const adminEmailHint = ADMIN_EMAIL;
