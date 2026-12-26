import express from 'express';
import { db, getSettingsMap } from '../db.js';
import { requireAuth } from '../auth.js';
import { addDaysISO, enrichMedicine, parseThresholds, round2, todayISO } from '../utils.js';

const router = express.Router();

function loadEnrichedMedicines() {
  const thresholds = parseThresholds(getSettingsMap());
  const rows = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
      ORDER BY m.name ASC
    `)
    .all();
  return rows.map((r) => enrichMedicine(r, thresholds));
}

router.get('/sales', requireAuth, (req, res) => {
  const { period = 'monthly' } = req.query;
  let since = addDaysISO(-29);
  if (period === 'daily') since = todayISO();
  else if (period === 'weekly') since = addDaysISO(-6);
  else if (period === 'all') since = '2000-01-01';

  const rows = db
    .prepare(`
      SELECT s.invoice_no, date(s.sold_at) AS sale_date, s.sold_at, s.customer_name,
             s.payment_method, s.subtotal, s.discount, s.total_amount, s.estimated_profit,
             u.name AS cashier_name,
             (SELECT COALESCE(SUM(quantity),0) FROM sale_items WHERE sale_id = s.id) AS total_units
      FROM sales s
      LEFT JOIN users u ON u.id = s.sold_by
      WHERE date(s.sold_at) >= ?
      ORDER BY s.sold_at DESC
    `)
    .all(since);

  const summary = {
    period,
    transactions: rows.length,
    total_units: rows.reduce((a, r) => a + r.total_units, 0),
    total_revenue: round2(rows.reduce((a, r) => a + r.total_amount, 0)),
    total_profit: round2(rows.reduce((a, r) => a + r.estimated_profit, 0)),
    total_discount: round2(rows.reduce((a, r) => a + r.discount, 0)),
  };

  res.json({ report: 'sales', summary, rows });
});

router.get('/stock', requireAuth, (req, res) => {
  const meds = loadEnrichedMedicines();
  const summary = {
    total_medicines: meds.length,
    total_units: meds.reduce((a, m) => a + m.quantity, 0),
    cost_value: round2(meds.reduce((a, m) => a + m.stock_value_cost, 0)),
    retail_value: round2(meds.reduce((a, m) => a + m.stock_value_retail, 0)),
    low_stock_count: meds.filter((m) => m.is_low_stock || m.is_out_of_stock).length,
  };
  res.json({ report: 'stock', summary, rows: meds });
});

router.get('/expiry', requireAuth, (req, res) => {
  const { bucket = 'all_risk' } = req.query;
  const meds = loadEnrichedMedicines();
  let rows = meds;
  if (bucket === 'expired') rows = meds.filter((m) => m.expiry_status === 'expired');
  else if (bucket === 'near_expiry') rows = meds.filter((m) => m.expiry_status === 'near_expiry');
  else if (bucket === '30_days') rows = meds.filter((m) => m.expiry_bucket === '30_days');
  else if (bucket === '60_days') rows = meds.filter((m) => m.expiry_bucket === '60_days');
  else if (bucket === '90_days') rows = meds.filter((m) => m.expiry_bucket === '90_days');
  else if (bucket === 'all_risk') rows = meds.filter((m) => m.expiry_status !== 'safe');

  rows.sort((a, b) => a.days_to_expiry - b.days_to_expiry);
  const summary = {
    bucket,
    items: rows.length,
    units_at_risk: rows.reduce((a, m) => a + m.quantity, 0),
    cost_value_at_risk: round2(rows.reduce((a, m) => a + m.stock_value_cost, 0)),
    expired_count: meds.filter((m) => m.expiry_status === 'expired').length,
    near_expiry_count: meds.filter((m) => m.expiry_status === 'near_expiry').length,
  };
  res.json({ report: 'expiry', summary, rows });
});

router.get('/low-stock', requireAuth, (req, res) => {
  const meds = loadEnrichedMedicines();
  const rows = meds
    .filter((m) => m.is_low_stock || m.is_out_of_stock)
    .sort((a, b) => a.quantity - b.quantity)
    .map((m) => ({
      ...m,
      estimated_reorder_cost: round2(m.suggested_reorder_qty * m.purchase_price),
    }));
  const summary = {
    low_stock_items: rows.length,
    out_of_stock_items: rows.filter((m) => m.is_out_of_stock).length,
    total_suggested_units: rows.reduce((a, m) => a + m.suggested_reorder_qty, 0),
    estimated_total_cost: round2(rows.reduce((a, m) => a + m.estimated_reorder_cost, 0)),
  };
  res.json({ report: 'low_stock', summary, rows });
});

router.get('/suppliers', requireAuth, (req, res) => {
  const rows = db
    .prepare(`
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        s.contact_number,
        s.email,
        (SELECT COUNT(*) FROM medicines m WHERE m.supplier_id = s.id) AS medicines_supplied,
        COUNT(p.id) AS total_orders,
        SUM(CASE WHEN p.status = 'Received' THEN 1 ELSE 0 END) AS received_orders,
        SUM(CASE WHEN p.status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
        COALESCE(SUM(CASE WHEN p.status != 'Cancelled' THEN p.total_amount ELSE 0 END), 0) AS total_spend,
        MAX(p.purchased_at) AS last_order_date
      FROM suppliers s
      LEFT JOIN purchases p ON p.supplier_id = s.id
      GROUP BY s.id
      ORDER BY total_spend DESC
    `)
    .all()
    .map((r) => ({ ...r, total_spend: round2(r.total_spend) }));

  const summary = {
    total_suppliers: rows.length,
    total_orders: rows.reduce((a, r) => a + r.total_orders, 0),
    total_spend: round2(rows.reduce((a, r) => a + r.total_spend, 0)),
  };
  res.json({ report: 'suppliers', summary, rows });
});

export default router;
