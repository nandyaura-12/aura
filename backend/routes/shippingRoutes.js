import express from 'express';
import {
  getShippingConfig,
  updateShippingConfig,
  quoteDelivery,
} from '../controllers/shippingController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.get('/config', getShippingConfig);
router.put('/config', requireAdmin, updateShippingConfig);
router.post('/quote', quoteDelivery);

export default router;
