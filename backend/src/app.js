import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import rateLimit from 'express-rate-limit';
import pool from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import artworkRoutes from './routes/artworkRoutes.js';
import artistRoutes from './routes/artistRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import commissionRoutes from './routes/commissionRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import { UPLOAD_ROOT } from './middleware/uploadMiddleware.js';
import { servePersistedUpload, serveThumbIfRequested } from './utils/fileStorage.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes('*') || allowedOrigins.includes(clean)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'คำขอมากเกินไป กรุณารอสักครู่' },
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve resized thumbnails when ?thumb=1 is requested before falling back to static full-res uploads
app.get('/uploads/:folder/:filename', serveThumbIfRequested);

// Public static uploads (high-res files/ and finals/ are protected by authenticated download endpoints)
app.use('/uploads/artworks', express.static(path.join(UPLOAD_ROOT, 'artworks'), { maxAge: '7d' }));
app.use('/uploads/avatars', express.static(path.join(UPLOAD_ROOT, 'avatars'), { maxAge: '7d' }));
app.use('/uploads/slips', express.static(path.join(UPLOAD_ROOT, 'slips')));
app.use('/uploads/refs', express.static(path.join(UPLOAD_ROOT, 'refs')));
app.use('/uploads/drafts', express.static(path.join(UPLOAD_ROOT, 'drafts')));
app.use('/uploads/banners', express.static(path.join(UPLOAD_ROOT, 'banners'), { maxAge: '7d' }));
app.get('/uploads/:folder/:filename', servePersistedUpload);

app.get('/robots.txt', (_req, res) => {
  res
    .type('text/plain')
    .send('User-agent: *\nAllow: /\n\nSitemap: https://e-gallery-one.vercel.app/sitemap.xml\n');
});

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'E-Gallery API is running',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/categories', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, slug, name, name_en, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/artworks', artworkRoutes);
app.use('/api/artists', artistRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
