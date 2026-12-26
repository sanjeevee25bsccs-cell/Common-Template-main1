import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const dbPath = path.join(dataDir, 'pharmapal.db');
export const db = new DatabaseSync(dbPath);

export function initDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);
}

export function runInTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {
    pharmacy_name: 'PharmaPal Care Pharmacy',
    pharmacy_phone: '+1 (555) 234-8910',
    pharmacy_email: 'contact@pharmapal.local',
    pharmacy_address: '42 Wellness Avenue, Medical District',
    license_number: 'RX-2026-00419',
    currency_symbol: '$',
    near_expiry_days: '90',
    critical_expiry_days: '30',
    warning_expiry_days: '60',
    default_min_stock: '20',
    default_target_stock: '60',
  };
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}
