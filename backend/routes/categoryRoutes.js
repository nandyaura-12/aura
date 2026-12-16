import express from 'express';
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/categoryController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.route('/').get(getCategories).post(requireAdmin, createCategory);
router.route('/:id').put(requireAdmin, updateCategory).delete(requireAdmin, deleteCategory);

export default router;
