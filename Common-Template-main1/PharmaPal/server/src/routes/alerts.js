import express from 'express';
import { db, getSettingsMap } from '../db.js';
import { requireAuth } from '../auth.js';
import { enrichMedicine, parseThresholds, round2 } from '../utils.js';

const router = express.Router();

function buildAlerts() {
  const settings = getSettingsMap();
  const thresholds = parseThresholds(settings);
  const meds = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
    `)
    .all()
    .map((m) => enrichMedicine(m, thresholds));

  const readKeys = new Set(
    db.prepare('SELECT alert_key FROM notification_reads').all().map((r) => r.alert_key)
  );

  const alerts = [];

  for (const m of meds) {
    if (m.expiry_status === 'expired') {
      const key = `expired:${m.id}:${m.batch_number}`;
      alerts.push({
        key,
        type: 'expired',
        severity: 'critical',
        title: `Expired: ${m.name}`,
        message: `Batch ${m.batch_number} expired ${Math.abs(m.days_to_expiry)} day(s) ago (${m.expiry_date}). ${m.quantity} units blocked from sale.`,
        medicine_id: m.id,
        medicine_name: m.name,
        batch_number: m.batch_number,
        quantity: m.quantity,
        expiry_date: m.expiry_date,
        read: readKeys.has(key),
        action_route: '/expiry',
      });
    } else if (m.expiry_status === 'near_expiry') {
      const key = `near_expiry:${m.id}:${m.expiry_bucket}`;
      const severity = m.expiry_bucket === '30_days' ? 'high' : m.expiry_bucket === '60_days' ? 'medium' : 'info';
      alerts.push({
        key,
        type: 'near_expiry',
        severity,
        title: `Expiring in ${m.days_to_expiry} days: ${m.name}`,
        message: `Batch ${m.batch_number} expires on ${m.expiry_date} (${m.quantity} units remaining). Consider priority dispensing or supplier return.`,
        medicine_id: m.id,
        medicine_name: m.name,
        batch_number: m.batch_number,
        quantity: m.quantity,
        expiry_date: m.expiry_date,
        read: readKeys.has(key),
        action_route: '/expiry',
      });
    }

    if (m.is_out_of_stock || m.is_low_stock) {
      const key = `low_stock:${m.id}:${m.quantity}`;
      alerts.push({
        key,
        type: 'low_stock',
        severity: m.is_out_of_stock ? 'critical' : 'medium',
        title: m.is_out_of_stock ? `Out of stock: ${m.name}` : `Low stock: ${m.name}`,
        message: `Only ${m.quantity} units left (min level: ${m.min_stock_level}). Suggested reorder: ${m.suggested_reorder_qty} units.`,
        medicine_id: m.id,
        medicine_name: m.name,
        quantity: m.quantity,
        suggested_reorder_qty: m.suggested_reorder_qty,
        read: readKeys.has(key),
        action_route: '/reorder',
      });
    }
  }

  const severityOrder = { critical: 0, high: 1, medium: 2, info: 3 };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return { alerts, unread_count: alerts.filter((a) => !a.read).length };
}

router.get('/', requireAuth, (req, res) => {
  res.json(buildAlerts());
});

router.post('/mark-read', requireAuth, (req, res) => {
  const { alert_key, all = false } = req.body || {};
  const stmt = db.prepare('INSERT OR IGNORE INTO notification_reads (alert_key) VALUES (?)');
  if (all) {
    const { alerts } = buildAlerts();
    for (const a of alerts) stmt.run(a.key);
  } else if (alert_key) {
    stmt.run(String(alert_key));
  }
  res.json(buildAlerts());
});

router.get('/reorder-suggestions', requireAuth, (req, res) => {
  const settings = getSettingsMap();
  const thresholds = parseThresholds(settings);
  const meds = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name, s.email AS supplier_email, s.contact_number AS supplier_phone
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
    `)
    .all()
    .map((m) => enrichMedicine(m, thresholds));

  const suggestions = meds
    .filter((m) => m.quantity <= m.min_stock_level || m.expiry_status === 'expired')
    .map((m) => {
      const reorderQty =
        m.expiry_status === 'expired'
          ? m.target_stock_level
          : Math.max(m.target_stock_level - m.quantity, m.min_stock_level);
      const priority =
        m.quantity === 0 || m.expiry_status === 'expired'
          ? 'Critical'
          : m.quantity <= Math.floor(m.min_stock_level * 0.5)
          ? 'High'
          : 'Medium';
      return {
        ...m,
        reorder_reason: m.expiry_status === 'expired' ? 'Replace expired stock' : m.quantity === 0 ? 'Out of stock' : 'Below minimum level',
        suggested_reorder_qty: reorderQty,
        estimated_cost: round2(reorderQty * m.purchase_price),
        priority,
      };
    })
    .sort((a, b) => {
      const order = { Critical: 0, High: 1, Medium: 2 };
      return order[a.priority] - order[b.priority] || a.quantity - b.quantity;
    });

  const summary = {
    total_items: suggestions.length,
    critical_count: suggestions.filter((s) => s.priority === 'Critical').length,
    total_units: suggestions.reduce((a, s) => a + s.suggested_reorder_qty, 0),
    estimated_budget: round2(suggestions.reduce((a, s) => a + s.estimated_cost, 0)),
  };

  res.json({ suggestions, summary });
});

export default router;
