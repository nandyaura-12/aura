import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { upload } from '../middleware/uploadMiddleware.js';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '..', 'uploads');

/** Public site origin for absolute /uploads URLs (no trailing slash). */
const publicBase = (req) => {
  const fromEnv = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host');
  return host ? `${proto}://${host}` : '';
};

const saveLocally = async (file, req) => {
  await fs.promises.mkdir(uploadsDir, { recursive: true });
  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const filename = `antique-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  await fs.promises.writeFile(path.join(uploadsDir, filename), file.buffer);
  const base = publicBase(req);
  const url = base ? `${base}/uploads/${filename}` : `/uploads/${filename}`;
  return { url, public_id: filename };
};

router.post('/', requireAdmin, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file uploaded' });
    }

    const result = await saveLocally(req.file, req);

    res.json({
      message: 'Image uploaded successfully',
      url: result.url,
      public_id: result.public_id,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post('/multiple', requireAdmin, upload.array('images', 5), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'No image files uploaded' });
    }

    const results = await Promise.all(req.files.map((file) => saveLocally(file, req)));

    res.json({
      message: 'Images uploaded successfully',
      urls: results.map((r) => r.url),
      public_ids: results.map((r) => r.public_id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
