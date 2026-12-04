import express from 'express';
import {
  getShippingConfig,
  updateShippingConfig,
  quoteDelivery,
} from '../controllers/shippingController.js';

const router = express.Router();

router.get('/config', getShippingConfig);
router.put('/config', updateShippingConfig);
router.post('/quote', quoteDelivery);

export default router;
