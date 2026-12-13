import express from 'express';
import {
  getPublicFaqs,
  getAllFaqs,
  createFaq,
  updateFaq,
  reorderFaqs,
  deleteFaq,
} from '../controllers/faqController.js';

const router = express.Router();

// Storefront
router.get('/', getPublicFaqs);

// Admin
router.get('/all', getAllFaqs);
router.put('/reorder', reorderFaqs);
router.post('/', createFaq);
router.put('/:id', updateFaq);
router.delete('/:id', deleteFaq);

export default router;
