import express from 'express';
import { db, getSettingsMap } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = express.Router();

const ALLOWED_KEYS = [
  'pharmacy_name',
  'pharmacy_phone',
  'pharmacy_email',
  'pharmacy_address',
  'license_number',
  'currency_symbol',
  'near_expiry_days',
  'critical_expiry_days',
  'warning_expiry_days',
  'default_min_stock',
  'default_target_stock',
];

router.get('/', requireAuth, (req, res) => {
  res.json({ settings: getSettingsMap() });
});

router.put('/', requireAuth, requireRole('owner'), (req, res) => {
  const body = req.body || {};
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  for (const key of ALLOWED_KEYS) {
    if (body[key] !== undefined) {
      upsert.run(key, String(body[key]).trim());
    }
  }
  res.json({ settings: getSettingsMap(), message: 'Settings saved successfully' });
});

export default router;
