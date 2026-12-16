import express from 'express';
import {
  listRestockSubscriptions,
  subscribeRestock,
} from '../controllers/restockController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.post('/subscribe', subscribeRestock);
router.get('/subscriptions', requireAdmin, listRestockSubscriptions);

export default router;
