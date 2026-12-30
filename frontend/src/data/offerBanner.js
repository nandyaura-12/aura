const isOfferLive = (offer) => {
  if (!offer || offer.status !== 'Active') return false;
  const now = Date.now();
  if (offer.startDate && new Date(offer.startDate).getTime() > now) return false;
  if (offer.endDate && new Date(offer.endDate).getTime() < now) return false;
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

export const pickLiveOfferForMarquee = (offers = []) => {
  const live = (Array.isArray(offers) ? offers : []).filter(isOfferLive);
  return live.find((offer) => offer.showAsPopup) || live[0] || null;
};

export const formatLiveOfferMarquee = (offers = []) =>
  formatOfferMarquee(pickLiveOfferForMarquee(offers));
