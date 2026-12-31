import Offer from '../models/Offer.js';
import { useFestivalOfferForMarquee } from '../utils/storeSettings.js';

// @desc    Get all offers
// @route   GET /api/offers
export const getOffers = async (req, res) => {
  try {
    const offers = await Offer.find({}).sort({ createdAt: -1 });
    res.json(offers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/** Returns an error message, or '' when the offer values are sensible. */
const validateOfferValues = ({ discountType, discountValue, startDate, endDate }) => {
  const value = Number(discountValue);
  if (!Number.isFinite(value) || value <= 0) return 'Discount value must be greater than 0.';
  if ((discountType || 'Percentage') === 'Percentage' && value > 100) {
    return 'A percentage discount cannot be more than 100%.';
  }
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end < start) {
    return 'End date cannot be before the start date.';
  }
  return '';
};

// @desc    Create new offer
// @route   POST /api/offers
export const createOffer = async (req, res) => {
  try {
    const { title, code, discountType, discountValue, bannerImage, startDate, endDate, status, minimumPurchase, showAsPopup, popupButtonText } = req.body;

    const valueError = validateOfferValues({ discountType, discountValue, startDate, endDate });
    if (valueError) return res.status(400).json({ message: valueError });
    if (!code || !title) return res.status(400).json({ message: 'Offer title and promo code are required.' });

    // Oru time la oru offer mattum festival popup-a varum
    if (showAsPopup) {
      await Offer.updateMany({}, { showAsPopup: false });
      await useFestivalOfferForMarquee();
    }

    const offer = new Offer({
      title,
      code: code.toUpperCase(),
      discountType,
      discountValue: Number(discountValue),
      bannerImage,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      status: status || 'Active',
      minimumPurchase: Number(minimumPurchase) || 0,
      showAsPopup: Boolean(showAsPopup),
      popupButtonText: popupButtonText || 'Shop Now',
    });

    const savedOffer = await offer.save();
    res.status(201).json(savedOffer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update offer
// @route   PUT /api/offers/:id
export const updateOffer = async (req, res) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ message: 'Offer not found' });

    const valueError = validateOfferValues({
      discountType: req.body.discountType ?? offer.discountType,
      discountValue: req.body.discountValue ?? offer.discountValue,
      startDate: req.body.startDate ?? offer.startDate,
      endDate: req.body.endDate ?? offer.endDate,
    });
    if (valueError) return res.status(400).json({ message: valueError });

    // Intha offer-a popup-a set panna, matha offers oda popup off aagum
    if (req.body.showAsPopup) {
      await Offer.updateMany({ _id: { $ne: offer._id } }, { showAsPopup: false });
      await useFestivalOfferForMarquee();
    }

    Object.assign(offer, req.body);
    if (req.body.code) offer.code = req.body.code.toUpperCase();

    const updatedOffer = await offer.save();
    res.json(updatedOffer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete offer
// @route   DELETE /api/offers/:id
export const deleteOffer = async (req, res) => {
  try {
    const offer = await Offer.findById(req.params.id);
    if (!offer) return res.status(404).json({ message: 'Offer not found' });

    await offer.deleteOne();
    res.json({ message: 'Offer deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
