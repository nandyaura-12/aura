import express from 'express';
import {
  getOrders,
  getMyOrders,
  createOrder,
  updateOrderStatus,
  deleteOrder,
} from '../controllers/orderController.js';
import { requireAdmin, requireAdminOrMatchingCustomerEmail } from '../middleware/adminAuth.js';
import { requireCustomer } from '../middleware/customerAuth.js';

const router = express.Router();

router.get('/me', requireCustomer, getMyOrders);
router.route('/').get(requireAdminOrMatchingCustomerEmail, getOrders).post(requireCustomer, createOrder);
router.route('/:id/status').put(requireAdmin, updateOrderStatus);
router.route('/:id').delete(requireAdmin, deleteOrder);

export default router;
