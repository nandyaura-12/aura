import {
  isStoreLoggedIn,
  loginPathWithRedirect,
  promptStoreLogin,
} from './requireStoreLogin';

/**
 * Require sign-in before adding to wishlist (remove still works while logged in).
 * @returns {Promise<boolean>} true if toggle was applied
 */
export const toggleWishlistSecure = async ({
  product,
  productId,
  isWishlisted,
  toggleWishlist,
  navigate,
  returnTo = '/',
}) => {
  const id = productId || product?.id || product?.slug || product?.name;
  if (id && isWishlisted(id)) {
    toggleWishlist(product);
    return true;
  }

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
