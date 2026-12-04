import { extractPincode, normalizePincode, quoteShipping } from './shippingQuote.js';
import { loadShippingConfig } from './shippingConfigStore.js';

/**
 * Recompute delivery charge from destination pincode (or from address text).
 * Adjusts totalAmount so payment matches server shipping.
 */
export const resolveOrderShipping = async ({
  destinationPincode,
  shippingAddress,
  totalAmount,
  clientShippingAmount,
  orderSubtotal = 0,
}) => {
  const pin =
    normalizePincode(destinationPincode) || extractPincode(shippingAddress) || '';

  if (!pin) {
    return {
      shippingAmount: Math.max(0, Number(clientShippingAmount) || 0),
      destinationPincode: '',
      shippingDistanceKm: null,
      totalAmount: Number(totalAmount),
    };
  }

  const config = await loadShippingConfig();
  const quote = await quoteShipping(config, pin, Number(orderSubtotal) || 0);
  const shippingAmount = quote.ok ? Number(quote.amount) || 0 : Math.max(0, Number(clientShippingAmount) || 0);
  const clientShip = Math.max(0, Number(clientShippingAmount) || 0);
  const rawTotal = Number(totalAmount);
  const adjustedTotal = Number.isFinite(rawTotal)
    ? Math.round((rawTotal - clientShip + shippingAmount) * 100) / 100
    : shippingAmount;

  return {
    shippingAmount,
    destinationPincode: pin,
    shippingDistanceKm: quote.distanceKm ?? null,
    totalAmount: Math.max(0, adjustedTotal),
  };
};
