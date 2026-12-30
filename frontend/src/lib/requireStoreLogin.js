import Swal from 'sweetalert2';
import { getCustomerToken, getStoredUser } from '../data/userAuth';

const swalBase = {
  buttonsStyling: false,
  customClass: {
    popup: 'aura-swal',
    title: 'aura-swal__title',
    htmlContainer: 'aura-swal__text',
    confirmButton: 'aura-swal__confirm',
    cancelButton: 'aura-swal__cancel',
    denyButton: 'aura-swal__cancel',
    actions: 'aura-swal__actions',
    icon: 'aura-swal__icon',
  },
};

/** @returns {object|null} logged-in store user (profile only; prefer isStoreLoggedIn for auth) */
export const getStoreUser = () => getStoredUser();

/** True only when profile and customer Bearer token are both present. */
export const isStoreLoggedIn = () => Boolean(getStoredUser() && getCustomerToken());

/** Signed-in customer profile, or null for guests / incomplete sessions. */
export const getSignedInStoreUser = () => (isStoreLoggedIn() ? getStoredUser() : null);

/**
 * Amazon-style sign-in prompt. Returns whether the user is already logged in,
 * or chose to go to the login page.
 */
export const promptStoreLogin = async ({
  title = 'Sign in to continue',
  text = 'Sign in to add this piece and place your order.',
  confirmText = 'Sign in',
  cancelText = 'Not now',
} = {}) => {
  if (isStoreLoggedIn()) {
    return { loggedIn: true, goLogin: false, user: getStoredUser() };
  }

  const result = await Swal.fire({
    ...swalBase,
    icon: 'info',
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    timer: undefined,
  });

  return {
    loggedIn: false,
    goLogin: Boolean(result.isConfirmed),
    user: null,
  };
};

/** Success popup after payment — View My Orders CTA. */
export const showOrderSuccessPopup = async ({ orderId } = {}) => {
  const result = await Swal.fire({
    ...swalBase,
    icon: 'success',
    title: 'Order placed successfully!',
    html: orderId
      ? `Your order <strong>${orderId}</strong> is confirmed.<br/>Track it anytime under My Orders.`
      : 'Your order is confirmed. Track it anytime under My Orders.',
    showCancelButton: true,
    confirmButtonText: 'View My Orders',
    cancelButtonText: 'Continue shopping',
    reverseButtons: true,
    timer: undefined,
  });

  return {
    viewOrders: Boolean(result.isConfirmed),
    continueShopping: Boolean(result.isDismissed) || result.isDenied,
  };
};

export const loginPathWithRedirect = (redirectTo = '/cart') => {
  const target = redirectTo || '/cart';
  return `/login?redirect=${encodeURIComponent(target)}`;
};
