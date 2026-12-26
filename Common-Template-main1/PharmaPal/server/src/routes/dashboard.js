import express from 'express';
import { db, getSettingsMap } from '../db.js';
import { requireAuth } from '../auth.js';
import { addDaysISO, enrichMedicine, parseThresholds, round2, todayISO } from '../utils.js';

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const settings = getSettingsMap();
  const thresholds = parseThresholds(settings);

  const rawMeds = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
    `)
    .all();
  const meds = rawMeds.map((m) => enrichMedicine(m, thresholds));

  const totalMedicines = meds.length;
  const totalStockQuantity = meds.reduce((acc, m) => acc + m.quantity, 0);
  const inventoryValueCost = round2(meds.reduce((acc, m) => acc + m.stock_value_cost, 0));
  const inventoryValueRetail = round2(meds.reduce((acc, m) => acc + m.stock_value_retail, 0));

  const expiredMeds = meds.filter((m) => m.expiry_status === 'expired');
  const near30 = meds.filter((m) => m.expiry_bucket === '30_days');
  const near60 = meds.filter((m) => m.expiry_bucket === '60_days');
  const near90 = meds.filter((m) => m.expiry_bucket === '90_days');
  const safeMeds = meds.filter((m) => m.expiry_status === 'safe');
  const lowStockMeds = meds.filter((m) => m.is_low_stock || m.is_out_of_stock);
  const expiredValueAtRisk = round2(expiredMeds.reduce((acc, m) => acc + m.stock_value_cost, 0));

  const today = todayISO();
  const weekStart = addDaysISO(-6);
  const monthStart = addDaysISO(-29);

  const sumSales = (sinceDate) =>
    db
      .prepare(`
        SELECT
          COUNT(*) AS count,
          COALESCE(SUM(total_amount), 0) AS revenue,
          COALESCE(SUM(estimated_profit), 0) AS profit
        FROM sales
        WHERE date(sold_at) >= ?
      `)
      .get(sinceDate);

  const daily = sumSales(today);
  const weekly = sumSales(weekStart);
  const monthly = sumSales(monthStart);

  // 14-day sales trend
  const trendMap = new Map();
  for (let i = 13; i >= 0; i--) {
    const dt = addDaysISO(-i);
    trendMap.set(dt, { date: dt, label: dt.slice(5), revenue: 0, profit: 0, orders: 0 });
  }
  const trendRows = db
    .prepare(`
      SELECT
        date(sold_at) AS d,
        COUNT(*) AS orders,
        COALESCE(SUM(total_amount), 0) AS revenue,
        COALESCE(SUM(estimated_profit), 0) AS profit
      FROM sales
      WHERE date(sold_at) >= ?
      GROUP BY date(sold_at)
      ORDER BY d ASC
    `)
    .all(addDaysISO(-13));
  for (const r of trendRows) {
    if (trendMap.has(r.d)) {
      trendMap.set(r.d, {
        date: r.d,
        label: r.d.slice(5),
        revenue: round2(r.revenue),
        profit: round2(r.profit),
        orders: r.orders,
      });
    }
  }

  // Category distribution
  const catMap = new Map();
  for (const m of meds) {
    const curr = catMap.get(m.category) || { category: m.category, medicines: 0, quantity: 0, value: 0 };
    curr.medicines += 1;
    curr.quantity += m.quantity;
    curr.value = round2(curr.value + m.stock_value_retail);
    catMap.set(m.category, curr);
  }
  const categories = [...catMap.values()].sort((a, b) => b.quantity - a.quantity);

  // Top selling medicines (last 30 days)
  const topSelling = db
    .prepare(`
      SELECT
        si.medicine_name AS name,
        SUM(si.quantity) AS units_sold,
        ROUND(SUM(si.line_total), 2) AS revenue,
        ROUND(SUM(si.line_profit), 2) AS profit
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      WHERE date(s.sold_at) >= ?
      GROUP BY si.medicine_name
      ORDER BY units_sold DESC
      LIMIT 6
    `)
    .all(monthStart);

  const recentSales = db
    .prepare(`
      SELECT s.id, s.invoice_no, s.customer_name, s.payment_method, s.total_amount, s.estimated_profit, s.sold_at,
             (SELECT COUNT(*) FROM sale_items WHERE sale_id = s.id) AS item_count
      FROM sales s
      ORDER BY s.sold_at DESC
      LIMIT 6
    `)
    .all();

  const recentMovements = db
    .prepare(`
      SELECT sm.*, m.name AS medicine_name, u.name AS user_name
      FROM stock_movements sm
      JOIN medicines m ON m.id = sm.medicine_id
      LEFT JOIN users u ON u.id = sm.user_id
      ORDER BY sm.created_at DESC
      LIMIT 6
    `)
    .all();

  const suppliersCount = db.prepare('SELECT COUNT(*) as c FROM suppliers').get().c;

  res.json({
    kpis: {
      total_medicines: totalMedicines,
      total_stock_quantity: totalStockQuantity,
      inventory_value_cost: inventoryValueCost,
      inventory_value_retail: inventoryValueRetail,
      expired_count: expiredMeds.length,
      expired_value_at_risk: expiredValueAtRisk,
      near_expiry_count: near30.length + near60.length + near90.length,
      near_30_count: near30.length,
      near_60_count: near60.length,
      near_90_count: near90.length,
      safe_count: safeMeds.length,
      low_stock_count: lowStockMeds.length,
      suppliers_count: suppliersCount,
    },
    sales_summary: {
      daily: { count: daily.count, revenue: round2(daily.revenue), profit: round2(daily.profit) },
      weekly: { count: weekly.count, revenue: round2(weekly.revenue), profit: round2(weekly.profit) },
      monthly: { count: monthly.count, revenue: round2(monthly.revenue), profit: round2(monthly.profit) },
    },
    sales_trend: [...trendMap.values()],
    expiry_breakdown: [
      { name: 'Expired', key: 'expired', count: expiredMeds.length, color: '#ef4444' },
      { name: `≤ ${thresholds.critical} Days`, key: '30_days', count: near30.length, color: '#f97316' },
      { name: `≤ ${thresholds.warning} Days`, key: '60_days', count: near60.length, color: '#f59e0b' },
      { name: `≤ ${thresholds.near} Days`, key: '90_days', count: near90.length, color: '#0ea5e9' },
      { name: 'Safe Stock', key: 'safe', count: safeMeds.length, color: '#10b981' },
    ],
    category_distribution: categories,
    top_selling: topSelling,
    urgent_expiry: [...expiredMeds, ...near30].sort((a, b) => a.days_to_expiry - b.days_to_expiry).slice(0, 6),
    low_stock_items: lowStockMeds.sort((a, b) => a.quantity - b.quantity).slice(0, 6),
    recent_sales: recentSales,
    recent_movements: recentMovements,
    settings,
  });
});

export default router;
