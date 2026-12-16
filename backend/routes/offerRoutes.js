import express from 'express';
import { getOffers, createOffer, updateOffer, deleteOffer } from '../controllers/offerController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.route('/').get(getOffers).post(requireAdmin, createOffer);
router.route('/:id').put(requireAdmin, updateOffer).delete(requireAdmin, deleteOffer);

export default router;
