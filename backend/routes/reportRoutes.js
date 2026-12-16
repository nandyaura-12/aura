import express from 'express';
import { getReports } from '../controllers/reportController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.route('/').get(requireAdmin, getReports);

export default router;
