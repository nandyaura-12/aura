import express from 'express';
import {
  getPublicFaqs,
  getAllFaqs,
  createFaq,
  updateFaq,
  reorderFaqs,
  deleteFaq,
} from '../controllers/faqController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.get('/', getPublicFaqs);

router.get('/all', requireAdmin, getAllFaqs);
router.put('/reorder', requireAdmin, reorderFaqs);
router.post('/', requireAdmin, createFaq);
router.put('/:id', requireAdmin, updateFaq);
router.delete('/:id', requireAdmin, deleteFaq);

export default router;
