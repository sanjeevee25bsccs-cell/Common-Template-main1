import express from 'express';
import { db, runInTransaction } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { round2 } from '../utils.js';

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const suppliers = db
    .prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM medicines m WHERE m.supplier_id = s.id) AS medicine_count,
        (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) AS purchase_count,
        (SELECT COALESCE(SUM(p.total_amount), 0) FROM purchases p WHERE p.supplier_id = s.id AND p.status != 'Cancelled') AS total_purchased
      FROM suppliers s
      ORDER BY s.name ASC
    `)
    .all()
    .map((s) => ({ ...s, total_purchased: round2(s.total_purchased) }));
  res.json({ suppliers });
});

router.get('/purchases', requireAuth, (req, res) => {
  const { supplierId = '' } = req.query;
  let where = '';
  const params = [];
  if (supplierId) {
    where = 'WHERE p.supplier_id = ?';
    params.push(Number(supplierId));
  }
  const purchases = db
    .prepare(`
      SELECT p.*, s.name AS supplier_name, u.name AS created_by_name,
        (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count,
        (SELECT COALESCE(SUM(pi.quantity), 0) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS total_units
      FROM purchases p
      JOIN suppliers s ON s.id = p.supplier_id
      LEFT JOIN users u ON u.id = p.created_by
      ${where}
      ORDER BY p.purchased_at DESC
    `)
    .all(...params);
  res.json({ purchases });
});

router.get('/purchases/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const purchase = db
    .prepare(`
      SELECT p.*, s.name AS supplier_name, s.email AS supplier_email, s.contact_number AS supplier_phone
      FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
      WHERE p.id = ?
    `)
    .get(id);
  if (!purchase) return res.status(404).json({ error: 'Purchase order not found' });
  const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(id);
  res.json({ purchase, items });
});

router.post('/purchases', requireAuth, (req, res) => {
  const { supplier_id, status = 'Received', notes = '', items = [] } = req.body || {};
  const supId = Number(supplier_id);
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supId);
  if (!supplier) return res.status(400).json({ error: 'Select a valid supplier' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Include at least one medicine in the purchase order' });
  }
  const validStatus = ['Pending', 'Received', 'Cancelled'].includes(status) ? status : 'Received';

  try {
    const result = runInTransaction(() => {
      let total = 0;
      const lines = [];
      for (const item of items) {
        const qty = Math.floor(Number(item.quantity));
        const unitCost = Number(item.unit_cost);
        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
          throw { status: 400, message: 'Each purchase line requires a positive quantity and valid unit cost' };
        }
        const med = item.medicine_id
          ? db.prepare('SELECT * FROM medicines WHERE id = ?').get(Number(item.medicine_id))
          : null;
        const name = med ? med.name : String(item.medicine_name || '').trim();
        if (!name) throw { status: 400, message: 'Medicine name is required for each purchase item' };
        const lineTotal = round2(qty * unitCost);
        total += lineTotal;
        lines.push({ med, name, qty, unitCost: round2(unitCost), lineTotal });
      }
      total = round2(total);

      const maxId = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM purchases').get().max_id;
      const refNo = `PO-${5001 + maxId}`;

      const info = db
        .prepare(`
          INSERT INTO purchases (reference_no, supplier_id, total_amount, status, notes, created_by, purchased_at)
          VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
        `)
        .run(refNo, supId, total, validStatus, String(notes || '').trim(), req.user.id);
      const purchaseId = Number(info.lastInsertRowid);

      const insertItem = db.prepare(`
        INSERT INTO purchase_items (purchase_id, medicine_id, medicine_name, quantity, unit_cost, line_total)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const incStock = db.prepare(`UPDATE medicines SET quantity = quantity + ?, purchase_price = ?, updated_at = datetime('now') WHERE id = ?`);
      const insertMove = db.prepare(`
        INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
        VALUES (?, 'purchase', ?, ?, ?, ?, ?)
      `);

      for (const l of lines) {
        insertItem.run(purchaseId, l.med ? l.med.id : null, l.name, l.qty, l.unitCost, l.lineTotal);
        if (validStatus === 'Received' && l.med) {
          incStock.run(l.qty, l.unitCost > 0 ? l.unitCost : l.med.purchase_price, l.med.id);
          insertMove.run(l.med.id, l.qty, l.med.quantity, l.med.quantity + l.qty, `Purchase received ${refNo}`, req.user.id);
        }
      }

      const purchase = db
        .prepare(`
          SELECT p.*, s.name AS supplier_name
          FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
          WHERE p.id = ?
        `)
        .get(purchaseId);
      const purchaseItems = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(purchaseId);
      return { purchase, items: purchaseItems };
    });

    res.status(201).json(result);
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    throw err;
  }
});

router.patch('/purchases/:id/receive', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const purchase = db.prepare('SELECT * FROM purchases WHERE id = ?').get(id);
  if (!purchase) return res.status(404).json({ error: 'Purchase order not found' });
  if (purchase.status === 'Received') {
    return res.status(400).json({ error: 'Purchase order is already marked as received' });
  }
  const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(id);
  runInTransaction(() => {
    db.prepare(`UPDATE purchases SET status = 'Received' WHERE id = ?`).run(id);
    for (const item of items) {
      if (item.medicine_id) {
        const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(item.medicine_id);
        if (med) {
          db.prepare(`UPDATE medicines SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?`).run(item.quantity, med.id);
          db.prepare(`
            INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
            VALUES (?, 'purchase', ?, ?, ?, ?, ?)
          `).run(med.id, item.quantity, med.quantity, med.quantity + item.quantity, `Purchase received ${purchase.reference_no}`, req.user.id);
        }
      }
    }
  });
  res.json({ message: `Purchase ${purchase.reference_no} marked received and stock updated.` });
});

router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
  const medicines = db
    .prepare('SELECT id, name, barcode, category, quantity, min_stock_level, selling_price, expiry_date FROM medicines WHERE supplier_id = ? ORDER BY name')
    .all(id);
  const purchases = db
    .prepare('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY purchased_at DESC')
    .all(id);
  res.json({ supplier, medicines, purchases });
});

router.post('/', requireAuth, (req, res) => {
  const { name, contact_number = '', email = '', address = '', supplied_categories = '', notes = '' } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Supplier name is required' });
  }
  const info = db
    .prepare(`
      INSERT INTO suppliers (name, contact_number, email, address, supplied_categories, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(name.trim(), contact_number.trim(), email.trim(), address.trim(), supplied_categories.trim(), notes.trim());
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ supplier });
});

router.put('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Supplier not found' });
  const b = req.body || {};
  db.prepare(`
    UPDATE suppliers SET
      name = ?, contact_number = ?, email = ?, address = ?, supplied_categories = ?, notes = ?
    WHERE id = ?
  `).run(
    b.name !== undefined ? String(b.name).trim() : existing.name,
    b.contact_number !== undefined ? String(b.contact_number).trim() : existing.contact_number,
    b.email !== undefined ? String(b.email).trim() : existing.email,
    b.address !== undefined ? String(b.address).trim() : existing.address,
    b.supplied_categories !== undefined ? String(b.supplied_categories).trim() : existing.supplied_categories,
    b.notes !== undefined ? String(b.notes).trim() : existing.notes,
    id
  );
  const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  res.json({ supplier: updated });
});

router.delete('/:id', requireAuth, requireRole('owner'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Supplier not found' });
  res.json({ message: 'Supplier deleted' });
});

export default router;
