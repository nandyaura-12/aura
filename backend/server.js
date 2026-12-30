import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from './config/db.js';

import productRoutes from './routes/productRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import shippingRoutes from './routes/shippingRoutes.js';
import seoRoutes from './routes/seoRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import faqRoutes from './routes/faqRoutes.js';
import adminAuthRoutes from './routes/adminAuthRoutes.js';
import adminNotificationRoutes from './routes/adminNotificationRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import restockRoutes from './routes/restockRoutes.js';
import exportRoutes from './routes/exportRoutes.js';
import storeSettingsRoutes from './routes/storeSettingsRoutes.js';
import { assertProductionAdminConfig } from './utils/adminCredentials.js';

dotenv.config();

try {
  assertProductionAdminConfig();
} catch (err) {
  console.error('[startup]', err.message);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Connect Database
connectDB();

// Middleware — production CLIENT_URL origins + local Vite (category image uploads, etc.)
const normalizeOrigin = (value = '') => String(value).trim().replace(/\/$/, '');
const allowedOrigins = new Set(
  [
    ...(process.env.CLIENT_URL || 'http://localhost:5173').split(','),
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
    'http://127.0.0.1:5175',
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.has('*') || allowedOrigins.has(normalized)) return true;
  // Any local Vite / tool port during development
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);
};

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser clients (curl, health checks) with no Origin header
      if (isAllowedOrigin(origin)) {
        // Reflect the exact Origin so browser accepts multipart upload responses
        return callback(null, origin || true);
      }
      // Don't throw — throwing becomes "CORS blocked for origin: …" 500s without headers
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Admin-Authorization',
      'X-Requested-With',
      'X-Admin-Token',
    ],
    exposedHeaders: ['Content-Type'],
    credentials: true,
    maxAge: 86400,
  })
);
// Cashfree webhook MUST see the exact raw body for HMAC (any Content-Type).
// Path-scoped raw parser only — other APIs keep normal JSON parsing below.
app.use(
  '/api/payments/cashfree/webhook',
  express.raw({ type: '*/*', limit: '1mb' }),
  (req, _res, next) => {
    const buf = req.body;
    req.rawBody = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf || '');
    try {
      req.body = req.rawBody ? JSON.parse(req.rawBody) : {};
    } catch {
      req.body = {};
    }
    next();
  }
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Product images stored on disk (Docker volume) — no Cloudinary
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Root — Hostinger Docker "Open" hits `/`
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Aura API',
    health: '/api/health',
    sitemap: '/sitemap.xml',
  });
});

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Aura Admin API is active & healthy' });
});

// Public SEO (dynamic sitemap from MongoDB products + categories)
app.use('/', seoRoutes);

// API Routes
app.use('/api/admin/notifications', adminNotificationRoutes);
app.use('/api/admin', adminAuthRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api/store-settings', storeSettingsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/faqs', faqRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/restock', restockRoutes);
app.use('/api/exports', exportRoutes);

// Error handling middleware (keep CORS headers so upload failures are readable)
app.use((err, req, res, next) => {
  console.error(err.stack);
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin) && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  const status = err.name === 'MulterError' ? 400 : err.status || 500;
  res.status(status).json({ message: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`🚀 Aura Admin Backend Server running on http://localhost:${PORT}`);
  // Phase 1B: release abandoned Cashfree reservations (CF sends no order-expiry webhook).
  import('./jobs/expirePendingReservations.js')
    .then(({ startReservationExpiryScheduler }) => startReservationExpiryScheduler())
    .catch((err) => console.warn('[stock-expiry] scheduler not started:', err.message));
  import('./utils/restockNotify.js')
    .then(({ retryPendingRestockEvents }) => retryPendingRestockEvents())
    .catch((err) => console.warn('[restock-notify] pending retry skipped:', err.message));
});
