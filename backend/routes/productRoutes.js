import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getProductLook,
} from '../controllers/productController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.route('/').get(getProducts).post(requireAdmin, createProduct);
router.get('/:id/look', getProductLook);
router.route('/:id').get(getProductById).put(requireAdmin, updateProduct).delete(requireAdmin, deleteProduct);

export default router;
