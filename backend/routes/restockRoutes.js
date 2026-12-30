import express from 'express';
import {
  cancelWishlistRestock,
  listRestockEvents,
  listRestockSubscriptions,
  subscribeRestock,
  subscribeWishlistRestock,
  syncWishlistRestock,
} from '../controllers/restockController.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { optionalCustomer, requireCustomer } from '../middleware/customerAuth.js';

const router = express.Router();

router.post('/subscribe', optionalCustomer, subscribeRestock);
router.post('/wishlist', requireCustomer, subscribeWishlistRestock);
router.post('/wishlist/cancel', requireCustomer, cancelWishlistRestock);
router.post('/wishlist/sync', requireCustomer, syncWishlistRestock);
router.get('/subscriptions', requireAdmin, listRestockSubscriptions);
router.get('/events', requireAdmin, listRestockEvents);

export default router;
