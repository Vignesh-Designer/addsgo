import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './database.js';
import { runMaintenance } from './maintenance.js';
import authRoutes from './routes/auth.js';
import listingRoutes from './routes/listings.js';
import categoryRoutes from './routes/categories.js';
import messageRoutes from './routes/messages.js';
import adminRoutes from './routes/admin.js';
import favoriteRoutes from './routes/favorites.js';
import notificationRoutes from './routes/notifications.js';
import supportRoutes from './routes/support.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
const allowedFrontendOrigins = (
  process.env.FRONTEND_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // Permit server-to-server/CLI requests without an Origin header.
    if (!origin || allowedFrontendOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('This origin is not allowed by the API CORS configuration'));
  },
  credentials: true,
}));
app.use(express.json());

// Serve uploads statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Bundle representative demo images locally, alongside the frontend category photos.
const categoryImageDir = path.resolve(__dirname, '../frontend/public/images/categories');
const demoImages = {
  '/placeholder_car.jpg': 'car.jpg',
  '/placeholder_g63.jpg': 'car.jpg',
  '/placeholder_apartment.jpg': 'apartment.jpg',
  '/placeholder_jvc.jpg': 'bedroom.jpg',
  '/placeholder_job.jpg': 'office.jpg',
  '/placeholder_phone.jpg': 'phone.jpg',
  '/placeholder_classifieds.jpg': 'computer.jpg',
};
for (const [route, filename] of Object.entries(demoImages)) {
  app.get(route, (_req, res) => res.sendFile(path.join(categoryImageDir, filename)));
}

// Friendly root route to redirect backend URL visitors to the frontend
app.get('/', (req, res) => {
  res.send(`
    <div style="font-family: system-ui, sans-serif; text-align: center; padding: 50px; color: #1e293b;">
      <h1 style="color: #004bbf;">Addsgo Backend API Running</h1>
      <p style="font-size: 1.1rem; margin: 20px 0;">The Addsgo API is running. Open the configured frontend URL to use the classifieds website:</p>
      <a href="http://localhost:3000" style="display: inline-block; background: #004bbf; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Go to http://localhost:3000</a>
    </div>
  `);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
// Convert upload/CORS/unexpected errors into a predictable JSON response.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Each image must be 5 MB or smaller' });
  }
  if (err && err.code === 'LIMIT_FILE_COUNT') {
    return res.status(400).json({ error: 'You can upload a maximum of 5 images per ad' });
  }
  if (err && /Only image files are allowed/.test(err.message || '')) {
    return res.status(400).json({ error: 'Only image files are allowed' });
  }
  if (err && /CORS configuration/.test(err.message || '')) {
    return res.status(403).json({ error: 'This website is not allowed to access the API' });
  }
  console.error('Unhandled API error:', err);
  return res.status(500).json({ error: 'Unexpected server error' });
});

// Start server
async function startServer() {
  try {
    console.log('Initializing database...');
    await initDatabase();
    await runMaintenance().catch((err) => {
      console.error('[Maintenance] Initial maintenance run failed:', err);
    });
    setInterval(() => {
      runMaintenance().catch((err) => {
        console.error('[Maintenance] Scheduled maintenance run failed:', err);
      });
    }, 15 * 60 * 1000);
    app.listen(PORT, () => {
      console.log(`Express server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
