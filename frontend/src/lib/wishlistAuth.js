import {
  isStoreLoggedIn,
  loginPathWithRedirect,
  promptStoreLogin,
} from './requireStoreLogin';

/**
 * Require sign-in before adding or removing wishlist items.
 * @returns {Promise<boolean>} true if toggle was applied
 */
export const toggleWishlistSecure = async ({
  product,
  toggleWishlist,
  navigate,
  returnTo = '/',
}) => {
  if (!isStoreLoggedIn()) {
    const auth = await promptStoreLogin({
      title: 'Sign in to save wishlist',
      text: 'Sign in first to save pieces to your wishlist.',
      confirmText: 'Sign in',
      cancelText: 'Cancel',
    });
    if (auth.goLogin) navigate(loginPathWithRedirect(returnTo));
    return false;
  }

  toggleWishlist(product);
  return true;
};
