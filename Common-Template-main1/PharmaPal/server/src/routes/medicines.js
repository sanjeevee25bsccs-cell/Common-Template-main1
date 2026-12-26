import express from 'express';
import { db, getSettingsMap, runInTransaction } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { enrichMedicine, parseThresholds } from '../utils.js';

const router = express.Router();

function getMedicinesWithSupplier() {
  const rows = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
      ORDER BY m.name ASC
    `)
    .all();
  const thresholds = parseThresholds(getSettingsMap());
  return rows.map((r) => enrichMedicine(r, thresholds));
}

router.get('/', requireAuth, (req, res) => {
  const { search = '', category = '', expiryStatus = '', stockStatus = '', sort = 'name_asc' } = req.query;
  let items = getMedicinesWithSupplier();

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.batch_number.toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }
  if (category && category !== 'all') {
    items = items.filter((m) => m.category === category);
  }
  if (expiryStatus && expiryStatus !== 'all') {
    if (expiryStatus === 'near_expiry') {
      items = items.filter((m) => m.expiry_status === 'near_expiry');
    } else if (expiryStatus === '30_days' || expiryStatus === '60_days' || expiryStatus === '90_days') {
      items = items.filter((m) => m.expiry_bucket === expiryStatus);
    } else {
      items = items.filter((m) => m.expiry_status === expiryStatus);
    }
  }
  if (stockStatus && stockStatus !== 'all') {
    if (stockStatus === 'low') items = items.filter((m) => m.is_low_stock || m.is_out_of_stock);
    else if (stockStatus === 'out') items = items.filter((m) => m.is_out_of_stock);
    else if (stockStatus === 'healthy') items = items.filter((m) => !m.is_low_stock && !m.is_out_of_stock);
  }

  const sorters = {
    name_asc: (a, b) => a.name.localeCompare(b.name),
    name_desc: (a, b) => b.name.localeCompare(a.name),
    expiry_asc: (a, b) => a.days_to_expiry - b.days_to_expiry,
    expiry_desc: (a, b) => b.days_to_expiry - a.days_to_expiry,
    qty_asc: (a, b) => a.quantity - b.quantity,
    qty_desc: (a, b) => b.quantity - a.quantity,
    price_asc: (a, b) => a.selling_price - b.selling_price,
    price_desc: (a, b) => b.selling_price - a.selling_price,
  };
  if (sorters[sort]) items.sort(sorters[sort]);

  const categories = [...new Set(db.prepare('SELECT DISTINCT category FROM medicines ORDER BY category').all().map((r) => r.category))];
  res.json({ medicines: items, categories, total: items.length });
});

router.get('/barcode/:barcode', requireAuth, (req, res) => {
  const code = req.params.barcode.trim();
  const row = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
      WHERE m.barcode = ?
    `)
    .get(code);
  if (!row) {
    return res.status(404).json({ error: 'Medicine not found for this barcode', barcode: code });
  }
  const thresholds = parseThresholds(getSettingsMap());
  res.json({ medicine: enrichMedicine(row, thresholds) });
});

router.get('/:id', requireAuth, (req, res) => {
  const row = db
    .prepare(`
      SELECT m.*, s.name AS supplier_name
      FROM medicines m
      LEFT JOIN suppliers s ON s.id = m.supplier_id
      WHERE m.id = ?
    `)
    .get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Medicine not found' });
  const thresholds = parseThresholds(getSettingsMap());
  const movements = db
    .prepare(`
      SELECT sm.*, u.name AS user_name
      FROM stock_movements sm
      LEFT JOIN users u ON u.id = sm.user_id
      WHERE sm.medicine_id = ?
      ORDER BY sm.created_at DESC
      LIMIT 25
    `)
    .all(row.id);
  res.json({ medicine: enrichMedicine(row, thresholds), movements });
});

router.post('/', requireAuth, (req, res) => {
  const b = req.body || {};
  const required = ['name', 'barcode', 'category', 'batch_number', 'expiry_date'];
  for (const field of required) {
    if (!b[field] || String(b[field]).trim() === '') {
      return res.status(400).json({ error: `Field "${field}" is required` });
    }
  }
  const dup = db.prepare('SELECT id FROM medicines WHERE barcode = ?').get(String(b.barcode).trim());
  if (dup) {
    return res.status(409).json({ error: 'A medicine with this barcode already exists' });
  }

  const purchasePrice = Number(b.purchase_price) || 0;
  const sellingPrice = Number(b.selling_price) || 0;
  const quantity = Math.max(0, Math.floor(Number(b.quantity) || 0));
  const settings = getSettingsMap();
  const minStock = Math.max(0, Math.floor(Number(b.min_stock_level ?? settings.default_min_stock) || 20));
  const targetStock = Math.max(minStock, Math.floor(Number(b.target_stock_level ?? settings.default_target_stock) || 60));

  const created = runInTransaction(() => {
    const info = db
      .prepare(`
        INSERT INTO medicines (
          name, barcode, category, manufacturer, batch_number,
          purchase_price, selling_price, quantity, min_stock_level,
          target_stock_level, expiry_date, supplier_id, rack_location, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(b.name).trim(),
        String(b.barcode).trim(),
        String(b.category).trim(),
        String(b.manufacturer || '').trim(),
        String(b.batch_number).trim(),
        purchasePrice,
        sellingPrice,
        quantity,
        minStock,
        targetStock,
        String(b.expiry_date).slice(0, 10),
        b.supplier_id ? Number(b.supplier_id) : null,
        String(b.rack_location || '').trim(),
        String(b.description || '').trim()
      );
    const medId = Number(info.lastInsertRowid);
    if (quantity > 0) {
      db.prepare(`
        INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
        VALUES (?, 'in', ?, 0, ?, 'Initial stock entry', ?)
      `).run(medId, quantity, quantity, req.user.id);
    }
    return db
      .prepare(`
        SELECT m.*, s.name AS supplier_name
        FROM medicines m LEFT JOIN suppliers s ON s.id = m.supplier_id
        WHERE m.id = ?
      `)
      .get(medId);
  });

  res.status(201).json({ medicine: enrichMedicine(created, parseThresholds(settings)) });
});

router.put('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Medicine not found' });

  const b = req.body || {};
  const newBarcode = b.barcode !== undefined ? String(b.barcode).trim() : existing.barcode;
  if (newBarcode !== existing.barcode) {
    const dup = db.prepare('SELECT id FROM medicines WHERE barcode = ? AND id != ?').get(newBarcode, id);
    if (dup) return res.status(409).json({ error: 'Another medicine already uses this barcode' });
  }

  const nextQty = b.quantity !== undefined ? Math.max(0, Math.floor(Number(b.quantity))) : existing.quantity;
  const nextMin = b.min_stock_level !== undefined ? Math.max(0, Math.floor(Number(b.min_stock_level))) : existing.min_stock_level;
  const nextTarget =
    b.target_stock_level !== undefined
      ? Math.max(nextMin, Math.floor(Number(b.target_stock_level)))
      : Math.max(nextMin, existing.target_stock_level);

  const updated = runInTransaction(() => {
    db.prepare(`
      UPDATE medicines SET
        name = ?, barcode = ?, category = ?, manufacturer = ?, batch_number = ?,
        purchase_price = ?, selling_price = ?, quantity = ?, min_stock_level = ?,
        target_stock_level = ?, expiry_date = ?, supplier_id = ?, rack_location = ?,
        description = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      b.name !== undefined ? String(b.name).trim() : existing.name,
      newBarcode,
      b.category !== undefined ? String(b.category).trim() : existing.category,
      b.manufacturer !== undefined ? String(b.manufacturer).trim() : existing.manufacturer,
      b.batch_number !== undefined ? String(b.batch_number).trim() : existing.batch_number,
      b.purchase_price !== undefined ? Number(b.purchase_price) : existing.purchase_price,
      b.selling_price !== undefined ? Number(b.selling_price) : existing.selling_price,
      nextQty,
      nextMin,
      nextTarget,
      b.expiry_date !== undefined ? String(b.expiry_date).slice(0, 10) : existing.expiry_date,
      b.supplier_id !== undefined ? (b.supplier_id ? Number(b.supplier_id) : null) : existing.supplier_id,
      b.rack_location !== undefined ? String(b.rack_location).trim() : existing.rack_location,
      b.description !== undefined ? String(b.description).trim() : existing.description,
      id
    );
    if (nextQty !== existing.quantity) {
      db.prepare(`
        INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
        VALUES (?, 'adjustment', ?, ?, ?, 'Manual inventory edit', ?)
      `).run(id, nextQty - existing.quantity, existing.quantity, nextQty, req.user.id);
    }
    return db
      .prepare(`
        SELECT m.*, s.name AS supplier_name
        FROM medicines m LEFT JOIN suppliers s ON s.id = m.supplier_id
        WHERE m.id = ?
      `)
      .get(id);
  });

  res.json({ medicine: enrichMedicine(updated, parseThresholds(getSettingsMap())) });
});

router.post('/:id/adjust-stock', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { mode = 'add', quantity = 0, reason = 'Barcode stock update' } = req.body || {};
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer' });
  }
  const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Medicine not found' });

  let newQty = existing.quantity;
  let moveType = 'adjustment';
  if (mode === 'add') {
    newQty = existing.quantity + qty;
    moveType = 'in';
  } else if (mode === 'subtract') {
    if (qty > existing.quantity) {
      return res.status(400).json({ error: `Cannot remove ${qty} units; only ${existing.quantity} in stock` });
    }
    newQty = existing.quantity - qty;
    moveType = 'out';
  } else if (mode === 'set') {
    newQty = qty;
    moveType = 'adjustment';
  } else if (mode === 'dispose_expired') {
    newQty = 0;
    moveType = 'expired_removal';
  } else {
    return res.status(400).json({ error: 'Invalid stock adjustment mode' });
  }

  const delta = newQty - existing.quantity;
  const updated = runInTransaction(() => {
    db.prepare(`UPDATE medicines SET quantity = ?, updated_at = datetime('now') WHERE id = ?`).run(newQty, id);
    db.prepare(`
      INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, moveType, delta, existing.quantity, newQty, String(reason).trim() || 'Stock update', req.user.id);
    return db
      .prepare(`
        SELECT m.*, s.name AS supplier_name
        FROM medicines m LEFT JOIN suppliers s ON s.id = m.supplier_id
        WHERE m.id = ?
      `)
      .get(id);
  });

  res.json({ medicine: enrichMedicine(updated, parseThresholds(getSettingsMap())) });
});

router.delete('/:id', requireAuth, requireRole('owner', 'pharmacist'), (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM medicines WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Medicine not found' });
  res.json({ message: 'Medicine deleted successfully' });
});

export default router;
