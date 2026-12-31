export const offerEndTime = (endDate) => {
  if (!endDate) return null;
  const date = new Date(endDate);
  if (Number.isNaN(date.getTime())) return null;
  const isDateOnlyMidnight =
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0;
  if (isDateOnlyMidnight) {
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999);
  }
  return date.getTime();
};

export const isOfferLive = (offer) => {
  if (!offer || offer.status !== 'Active') return false;
  const now = Date.now();
  if (offer.startDate && new Date(offer.startDate).getTime() > now) return false;
  const end = offerEndTime(offer.endDate);
  if (end != null && end < now) return false;
  return true;
};

export const formatOfferMarquee = (offer) => {
  if (!offer) return '';
  const title = String(offer.title || '').trim();
  const discount =
    offer.discountType === 'Percentage'
      ? `${offer.discountValue}% OFF`
      : `₹${Number(offer.discountValue || 0).toLocaleString('en-IN')} OFF`;
  return [title, discount].filter(Boolean).join(' · ');
};

export const pickPopupOffer = (offers = []) =>
  (Array.isArray(offers) ? offers : []).find((offer) => offer.showAsPopup && isOfferLive(offer)) || null;

export const pickLiveOfferForMarquee = (offers = []) => {
  const popup = pickPopupOffer(offers);
  if (popup) return popup;
  const live = (Array.isArray(offers) ? offers : []).filter(isOfferLive);
  return live[0] || null;
};

export const formatLiveOfferMarquee = (offers = []) =>
  formatOfferMarquee(pickLiveOfferForMarquee(offers));

export const resolveStoreMarquee = (settings = {}, offers = []) => {
  if (settings.useCustomBanner) {
    return settings.bannerText || '';
  }
  return formatLiveOfferMarquee(offers);
};
