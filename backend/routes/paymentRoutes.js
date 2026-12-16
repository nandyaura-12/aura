import express from 'express';
import {
  createCashfreeSession,
  verifyCashfreePayment,
} from '../controllers/paymentController.js';
import { handleCashfreeWebhook } from '../controllers/cashfreeWebhookController.js';
import {
  listAdminPayments,
  reconcileAdminPayment,
} from '../controllers/paymentAdminController.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { requireCustomer } from '../middleware/customerAuth.js';

const router = express.Router();

router.post('/cashfree/session', requireCustomer, createCashfreeSession);
router.post('/cashfree/verify', verifyCashfreePayment);

// Webhook uses raw body captured in server.js before JSON parsing.
router.post('/cashfree/webhook', handleCashfreeWebhook);

router.get('/admin', requireAdmin, listAdminPayments);
router.post('/admin/:orderId/reconcile', requireAdmin, reconcileAdminPayment);

export default router;
