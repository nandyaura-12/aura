import express from 'express';
import {
  adjustInventory,
  getDeadStockReport,
  getInventoryOverview,
  getStockMovements,
  updateInventorySettings,
} from '../controllers/inventoryController.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

router.use(requireAdmin);

router.get('/', getInventoryOverview);
router.put('/settings', updateInventorySettings);
router.post('/adjust', adjustInventory);
router.get('/movements', getStockMovements);
router.get('/dead-stock', getDeadStockReport);

export default router;
