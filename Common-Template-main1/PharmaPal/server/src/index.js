import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { initDatabase } from './db.js';
import { seedIfEmpty } from './seed.js';
import authRoutes from './routes/auth.js';
import medicinesRoutes from './routes/medicines.js';
import dashboardRoutes from './routes/dashboard.js';
import salesRoutes from './routes/sales.js';
import suppliersRoutes from './routes/suppliers.js';
import reportsRoutes from './routes/reports.js';
import alertsRoutes from './routes/alerts.js';
import settingsRoutes from './routes/settings.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();
const didSeed = seedIfEmpty();
if (didSeed) {
  console.log('[PharmaPal] Seeded initial demo pharmacy database.');
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'PharmaPal API', timestamp: new Date().toISOString() });
});

function handleApkDownload(req, res) {
  const releaseApk = path.join(__dirname, '..', '..', 'release', 'app-release.apk');
  const debugApk = path.join(
    __dirname,
    '..',
    '..',
    'client',
    'android',
    'app',
    'build',
    'outputs',
    'apk',
    'debug',
    'app-debug.apk'
  );
  const target = fs.existsSync(releaseApk) ? releaseApk : debugApk;
  if (!fs.existsSync(target)) {
    return res.status(404).json({ error: 'APK file not found. Build it first.' });
  }
  res.download(target, 'app-release.apk');
}

app.get('/download/pharmapal.apk', handleApkDownload);
app.get('/download/app-release.apk', handleApkDownload);

app.use('/api/auth', authRoutes);
app.use('/api/medicines', medicinesRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/settings', settingsRoutes);

// Serve built frontend in production if present
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(clientDist, 'index.html'));
    } else {
      res.status(404).json({ error: 'API endpoint not found' });
    }
  });
}

app.use((err, req, res, _next) => {
  console.error('[PharmaPal Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`[PharmaPal] API server listening on http://localhost:${PORT} (network: http://${HOST}:${PORT})`);
});
