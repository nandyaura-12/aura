import express from 'express';
import {
  createReview,
  getProductReviews,
  getReviewEligibility,
  getAllReviews,
  updateReviewStatus,
  deleteReview,
} from '../controllers/reviewController.js';

const router = express.Router();

router.get('/product/:idOrSlug', getProductReviews);
router.get('/eligibility', getReviewEligibility);
router.post('/', createReview);

// Admin
router.get('/', getAllReviews);
router.put('/:id/status', updateReviewStatus);
router.delete('/:id', deleteReview);

export default router;
