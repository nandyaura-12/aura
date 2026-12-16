import express from 'express';
import {
  adminChangeEmail,
  adminChangePassword,
  adminLogin,
  adminMe,
} from '../controllers/adminAuthController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.post('/login', adminLogin);
router.get('/me', requireAdmin, adminMe);
router.put('/password', requireAdmin, adminChangePassword);
router.put('/email', requireAdmin, adminChangeEmail);

export default router;
