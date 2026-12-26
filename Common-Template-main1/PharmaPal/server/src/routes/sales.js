import express from 'express';
import { db, getSettingsMap, runInTransaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { addDaysISO, classifyExpiry, parseThresholds, round2, todayISO } from '../utils.js';

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const { period = 'all', search = '' } = req.query;
  let where = 'WHERE 1=1';
  const params = [];

  if (period === 'daily') {
    where += ' AND date(s.sold_at) >= ?';
    params.push(todayISO());
  } else if (period === 'weekly') {
    where += ' AND date(s.sold_at) >= ?';
    params.push(addDaysISO(-6));
  } else if (period === 'monthly') {
    where += ' AND date(s.sold_at) >= ?';
    params.push(addDaysISO(-29));
  }

  if (search.trim()) {
    where += ' AND (lower(s.invoice_no) LIKE ? OR lower(s.customer_name) LIKE ? OR lower(s.payment_method) LIKE ?)';
    const q = `%${search.trim().toLowerCase()}%`;
    params.push(q, q, q);
  }

  const sales = db
    .prepare(`
      SELECT s.*, u.name AS cashier_name,
             (SELECT SUM(quantity) FROM sale_items WHERE sale_id = s.id) AS total_units,
             (SELECT COUNT(*) FROM sale_items WHERE sale_id = s.id) AS item_count
      FROM sales s
      LEFT JOIN users u ON u.id = s.sold_by
      ${where}
      ORDER BY s.sold_at DESC
    `)
    .all(...params);

  const summary = {
    count: sales.length,
    revenue: round2(sales.reduce((acc, s) => acc + s.total_amount, 0)),
    profit: round2(sales.reduce((acc, s) => acc + s.estimated_profit, 0)),
    units: sales.reduce((acc, s) => acc + (s.total_units || 0), 0),
  };

  const todayStats = db
    .prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total_amount),0) AS revenue, COALESCE(SUM(estimated_profit),0) AS profit FROM sales WHERE date(sold_at) >= ?`)
    .get(todayISO());
  const weekStats = db
    .prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total_amount),0) AS revenue, COALESCE(SUM(estimated_profit),0) AS profit FROM sales WHERE date(sold_at) >= ?`)
    .get(addDaysISO(-6));
  const monthStats = db
    .prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total_amount),0) AS revenue, COALESCE(SUM(estimated_profit),0) AS profit FROM sales WHERE date(sold_at) >= ?`)
    .get(addDaysISO(-29));

  res.json({
    sales,
    summary,
    periods: {
      daily: { count: todayStats.count, revenue: round2(todayStats.revenue), profit: round2(todayStats.profit) },
      weekly: { count: weekStats.count, revenue: round2(weekStats.revenue), profit: round2(weekStats.profit) },
      monthly: { count: monthStats.count, revenue: round2(monthStats.revenue), profit: round2(monthStats.profit) },
    },
  });
});

router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const sale = db
    .prepare(`
      SELECT s.*, u.name AS cashier_name
      FROM sales s LEFT JOIN users u ON u.id = s.sold_by
      WHERE s.id = ?
    `)
    .get(id);
  if (!sale) return res.status(404).json({ error: 'Sale transaction not found' });
  const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(id);
  res.json({ sale, items });
});

router.post('/', requireAuth, (req, res) => {
  const { customer_name = 'Walk-in Customer', payment_method = 'Cash', discount = 0, items = [] } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Add at least one medicine to complete the sale' });
  }

  const thresholds = parseThresholds(getSettingsMap());

  try {
    const result = runInTransaction(() => {
      let subtotal = 0;
      let totalProfit = 0;
      const preparedItems = [];

      for (const line of items) {
        const medId = Number(line.medicine_id);
        const qty = Math.floor(Number(line.quantity));
        if (!medId || !Number.isFinite(qty) || qty <= 0) {
          throw { status: 400, message: 'Each sale item requires a valid medicine and positive quantity' };
        }
        const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(medId);
        if (!med) {
          throw { status: 404, message: `Medicine ID ${medId} not found` };
        }

        // Strict safeguard: block expired medicines from normal sales
        const expiryInfo = classifyExpiry(med.expiry_date, thresholds);
        if (expiryInfo.status === 'expired') {
          throw {
            status: 400,
            message: `SALE BLOCKED: "${med.name}" (Batch ${med.batch_number}) expired on ${med.expiry_date}. Expired medicines cannot be sold.`,
          };
        }

        if (med.quantity < qty) {
          throw {
            status: 400,
            message: `Insufficient stock for "${med.name}". Available: ${med.quantity}, requested: ${qty}.`,
          };
        }

        const lineTotal = round2(med.selling_price * qty);
        const lineProfit = round2((med.selling_price - med.purchase_price) * qty);
        subtotal += lineTotal;
        totalProfit += lineProfit;
        preparedItems.push({ med, qty, lineTotal, lineProfit });
      }

      subtotal = round2(subtotal);
      const disc = Math.min(Math.max(0, round2(Number(discount) || 0)), subtotal);
      const totalAmount = round2(subtotal - disc);
      const estimatedProfit = round2(totalProfit - disc);

      const lastId = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM sales').get().max_id;
      const invoiceNo = `INV-${1001 + lastId}`;

      const saleInfo = db
        .prepare(`
          INSERT INTO sales (
            invoice_no, customer_name, payment_method, subtotal, discount,
            total_amount, estimated_profit, sold_by, sold_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
        `)
        .run(
          invoiceNo,
          String(customer_name || 'Walk-in Customer').trim(),
          String(payment_method || 'Cash').trim(),
          subtotal,
          disc,
          totalAmount,
          estimatedProfit,
          req.user.id
        );

      const saleId = Number(saleInfo.lastInsertRowid);
      const insertItem = db.prepare(`
        INSERT INTO sale_items (
          sale_id, medicine_id, medicine_name, batch_number, quantity,
          unit_purchase_price, unit_selling_price, line_total, line_profit
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const decStock = db.prepare(`UPDATE medicines SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ?`);
      const insertMove = db.prepare(`
        INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
        VALUES (?, 'sale', ?, ?, ?, ?, ?)
      `);

      for (const item of preparedItems) {
        insertItem.run(
          saleId,
          item.med.id,
          item.med.name,
          item.med.batch_number,
          item.qty,
          item.med.purchase_price,
          item.med.selling_price,
          item.lineTotal,
          item.lineProfit
        );
        decStock.run(item.qty, item.med.id);
        insertMove.run(
          item.med.id,
          -item.qty,
          item.med.quantity,
          item.med.quantity - item.qty,
          `POS sale ${invoiceNo}`,
          req.user.id
        );
      }

      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
      const saleItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);
      return { sale, items: saleItems };
    });

    res.status(201).json(result);
  } catch (err) {
    if (err && err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

export default router;
