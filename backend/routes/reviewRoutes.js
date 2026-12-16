import express from 'express';
import {
  createReview,
  getProductReviews,
  getReviewEligibility,
  getAllReviews,
  updateReviewStatus,
  deleteReview,
} from '../controllers/reviewController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.get('/product/:idOrSlug', getProductReviews);
router.get('/eligibility', getReviewEligibility);
router.post('/', createReview);

router.get('/', requireAdmin, getAllReviews);
router.put('/:id/status', requireAdmin, updateReviewStatus);
router.delete('/:id', requireAdmin, deleteReview);

export default router;
