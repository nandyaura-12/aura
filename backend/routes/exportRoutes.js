import express from 'express';
import { exportCsv } from '../controllers/exportController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.get('/:type', requireAdmin, exportCsv);

export default router;
