import bcrypt from 'bcryptjs';
import { db, initDatabase, runInTransaction } from './db.js';
import { addDaysISO, round2 } from './utils.js';

export function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount > 0) return false;

  runInTransaction(() => {
    // 1. Default Settings
    const settingsEntries = [
      ['pharmacy_name', 'PharmaPal Care Pharmacy'],
      ['pharmacy_phone', '+1 (555) 234-8910'],
      ['pharmacy_email', 'contact@pharmapal.local'],
      ['pharmacy_address', '42 Wellness Avenue, Medical District'],
      ['license_number', 'RX-2026-00419'],
      ['currency_symbol', '$'],
      ['near_expiry_days', '90'],
      ['critical_expiry_days', '30'],
      ['warning_expiry_days', '60'],
      ['default_min_stock', '20'],
      ['default_target_stock', '60'],
    ];
    const insertSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of settingsEntries) insertSetting.run(k, v);

    // 2. Users (Owner + Pharmacist)
    const ownerHash = bcrypt.hashSync('admin123', 10);
    const pharmaHash = bcrypt.hashSync('pharma123', 10);
    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    const ownerId = insertUser.run('Dr. Sarah Mitchell', 'owner@pharmapal.local', ownerHash, 'owner').lastInsertRowid;
    const pharmaId = insertUser.run('Daniel Patel', 'pharmacist@pharmapal.local', pharmaHash, 'pharmacist').lastInsertRowid;

    // 3. Suppliers
    const suppliers = [
      ['MedCore Distributors', '+1 (555) 301-4420', 'orders@medcoredist.com', '118 Industrial Pkwy, Suite 4B', 'Antibiotics, Analgesics, Gastrointestinal', 'Primary fast-delivery wholesaler (24h turnaround).'],
      ['Apex Pharma Supply', '+1 (555) 488-9012', 'billing@apexpharma.com', '742 Harbor Blvd, Building C', 'Cardiovascular, Antidiabetics, Respiratory', 'Cold-chain certified supplier.'],
      ['VitalLife Healthcare', '+1 (555) 619-3305', 'supply@vitallife.io', '290 Oakridge Plaza', 'Vitamins & Supplements, Pediatric, Dermatology', 'Monthly rebate on bulk vitamin orders.'],
      ['PrimeGen Laboratories', '+1 (555) 742-1180', 'desk@primegenlabs.com', '55 Innovation Way', 'Antibiotics, Antihistamines, Analgesics', 'Generic formulations specialist.'],
      ['CareFirst Wholesale', '+1 (555) 890-5561', 'support@carefirstws.com', '1405 Central Ave', 'Cardiovascular, Vitamins & Supplements, Respiratory', 'Net-30 billing terms approved.'],
    ];
    const insertSupplier = db.prepare(
      'INSERT INTO suppliers (name, contact_number, email, address, supplied_categories, notes) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const supplierIds = suppliers.map((s) => Number(insertSupplier.run(...s).lastInsertRowid));

    // 4. Medicines (22 realistic items spanning expired, 30d, 60d, 90d, safe, and low-stock)
    const medicines = [
      // Expired (3)
      ['Amoxicillin 500mg Capsules', '8901234560011', 'Antibiotics', 'PrimeGen Labs', 'AMX-2409A', 4.20, 8.50, 18, 25, 80, addDaysISO(-14), supplierIds[3], 'A-02', 'Broad-spectrum penicillin antibiotic, pack of 20.'],
      ['Cetirizine 10mg Tablets', '8901234560028', 'Antihistamines', 'MedCore Labs', 'CTZ-2410B', 1.80, 4.99, 12, 20, 60, addDaysISO(-5), supplierIds[0], 'C-04', 'Non-drowsy allergy relief, strip of 10.'],
      ['Hydrocortisone 1% Cream', '8901234560035', 'Dermatology', 'VitalLife Bio', 'HCT-2407C', 3.40, 7.25, 9, 15, 45, addDaysISO(-28), supplierIds[2], 'D-01', 'Topical anti-itch cream, 30g tube.'],

      // Near expiry <= 30 days (4)
      ['Azithromycin 250mg Z-Pack', '8901234560042', 'Antibiotics', 'PrimeGen Labs', 'AZM-2501A', 6.50, 13.99, 14, 20, 60, addDaysISO(9), supplierIds[3], 'A-03', 'Macrolide antibiotic 5-day course.'],
      ['Paracetamol 500mg Extra', '8901234560059', 'Analgesics', 'MedCore Labs', 'PCM-2501D', 1.25, 3.50, 16, 40, 150, addDaysISO(18), supplierIds[0], 'A-01', 'Fever and mild pain relief, 16 tablets.'],
      ['Salbutamol Inhaler 100mcg', '8901234560066', 'Respiratory', 'Apex Pharma', 'SLB-2502E', 5.80, 12.50, 8, 15, 40, addDaysISO(24), supplierIds[1], 'B-05', 'Metered-dose bronchodilator, 200 puffs.'],
      ['Omeprazole 20mg DR Caps', '8901234560073', 'Gastrointestinal', 'MedCore Labs', 'OMP-2502F', 2.90, 6.75, 42, 25, 90, addDaysISO(29), supplierIds[0], 'C-01', 'Proton pump inhibitor for acid reflux.'],

      // Near expiry 31-60 days (3)
      ['Ibuprofen 400mg Tablets', '8901234560080', 'Analgesics', 'PrimeGen Labs', 'IBU-2503G', 2.10, 5.25, 65, 30, 120, addDaysISO(41), supplierIds[3], 'A-01', 'Anti-inflammatory pain reliever, 24 tabs.'],
      ['Pediatric Cough Syrup 100ml', '8901234560097', 'Pediatric', 'VitalLife Bio', 'PCS-2503H', 3.10, 7.50, 11, 18, 50, addDaysISO(52), supplierIds[2], 'P-02', 'Gentle cherry-flavored relief for children.'],
      ['Loratadine 10mg Tablets', '8901234560103', 'Antihistamines', 'PrimeGen Labs', 'LOR-2504J', 2.20, 5.80, 38, 20, 70, addDaysISO(58), supplierIds[3], 'C-04', '24-hour allergy relief tablets.'],

      // Near expiry 61-90 days (3)
      ['Metformin 500mg ER', '8901234560110', 'Antidiabetics', 'Apex Pharma', 'MET-2505K', 3.60, 8.90, 14, 30, 100, addDaysISO(71), supplierIds[1], 'B-02', 'Extended-release blood glucose control.'],
      ['Atorvastatin 20mg Tablets', '8901234560127', 'Cardiovascular', 'Apex Pharma', 'ATR-2505L', 4.80, 11.40, 54, 25, 80, addDaysISO(82), supplierIds[1], 'B-01', 'Cholesterol management, 30 tablets.'],
      ['Vitamin D3 2000 IU Softgels', '8901234560134', 'Vitamins & Supplements', 'VitalLife Bio', 'VD3-2506M', 4.00, 9.95, 29, 20, 75, addDaysISO(88), supplierIds[2], 'V-01', 'Bone and immune support, 60 softgels.'],

      // Safe stock > 90 days (9)
      ['Lisinopril 10mg Tablets', '8901234560141', 'Cardiovascular', 'CareFirst Pharma', 'LSN-2509N', 3.20, 7.90, 96, 30, 120, addDaysISO(240), supplierIds[4], 'B-01', 'ACE inhibitor for blood pressure.'],
      ['Losartan 50mg Tablets', '8901234560158', 'Cardiovascular', 'Apex Pharma', 'LOS-2510P', 3.90, 9.50, 12, 25, 90, addDaysISO(310), supplierIds[1], 'B-01', 'Angiotensin receptor blocker, 30 tabs.'],
      ['Vitamin C 1000mg Chewable', '8901234560165', 'Vitamins & Supplements', 'VitalLife Bio', 'VTC-2511Q', 3.50, 8.40, 88, 25, 100, addDaysISO(420), supplierIds[2], 'V-02', 'Immune defense citrus tablets, 60 count.'],
      ['Pantoprazole 40mg Tablets', '8901234560172', 'Gastrointestinal', 'MedCore Labs', 'PNT-2511R', 3.80, 9.20, 74, 25, 90, addDaysISO(295), supplierIds[0], 'C-01', 'Delayed-release gastric relief.'],
      ['Montelukast 10mg Tablets', '8901234560189', 'Respiratory', 'CareFirst Pharma', 'MNT-2512S', 5.10, 12.20, 7, 20, 60, addDaysISO(365), supplierIds[4], 'B-05', 'Asthma and allergic rhinitis daily tablet.'],
      ['Glimepiride 2mg Tablets', '8901234560196', 'Antidiabetics', 'Apex Pharma', 'GLM-2512T', 4.40, 10.50, 62, 20, 75, addDaysISO(275), supplierIds[1], 'B-02', 'Type 2 diabetes oral therapy.'],
      ['Multivitamin Daily Complete', '8901234560202', 'Vitamins & Supplements', 'CareFirst Pharma', 'MVT-2601U', 6.20, 14.99, 104, 25, 100, addDaysISO(510), supplierIds[4], 'V-03', 'Balanced daily vitamins and minerals, 90 tabs.'],
      ['Clotrimazole 1% Antifungal', '8901234560219', 'Dermatology', 'VitalLife Bio', 'CLT-2601V', 2.80, 6.95, 48, 15, 50, addDaysISO(330), supplierIds[2], 'D-02', 'Broad-spectrum antifungal cream, 20g.'],
      ['ORS Hydration Sachets (10pk)', '8901234560226', 'Pediatric', 'MedCore Labs', 'ORS-2602W', 1.90, 4.75, 115, 30, 120, addDaysISO(460), supplierIds[0], 'P-01', 'WHO-formula oral rehydration salts.'],
    ];

    const insertMed = db.prepare(`
      INSERT INTO medicines (
        name, barcode, category, manufacturer, batch_number,
        purchase_price, selling_price, quantity, min_stock_level,
        target_stock_level, expiry_date, supplier_id, rack_location, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const medRows = medicines.map((m) => {
      const id = Number(insertMed.run(...m).lastInsertRowid);
      return {
        id,
        name: m[0],
        batch_number: m[4],
        purchase_price: m[5],
        selling_price: m[6],
        expiry_date: m[10],
        supplier_id: m[11],
      };
    });

    // Safe/sellable medicines for historical sales
    const sellable = medRows.filter((m) => m.expiry_date >= addDaysISO(5));

    // 5. Historical Sales across past 30 days (including today and this week)
    const customers = [
      'Walk-in Customer', 'Emily Brooks', 'Marcus Lee', 'Sofia Ramirez',
      'James Carter', 'Priya Sharma', 'Liam Nguyen', 'Olivia Bennett',
      'Noah Jenkins', 'Hannah Kim',
    ];
    const payments = ['Card', 'Cash', 'UPI / Digital', 'Insurance Co-pay'];

    const insertSale = db.prepare(`
      INSERT INTO sales (
        invoice_no, customer_name, payment_method, subtotal, discount,
        total_amount, estimated_profit, sold_by, sold_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSaleItem = db.prepare(`
      INSERT INTO sale_items (
        sale_id, medicine_id, medicine_name, batch_number, quantity,
        unit_purchase_price, unit_selling_price, line_total, line_profit
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let invCounter = 1001;
    // Generate sales for days offset 0 (today) back to 29 days ago
    const dayOffsets = [
      0, 0, 0, 0,
      1, 1, 1,
      2, 2, 3, 3, 4, 5, 5, 6,
      8, 9, 10, 11, 13, 14, 16, 18, 20, 22, 24, 26, 28,
    ];

    dayOffsets.forEach((offset, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      d.setHours(9 + (idx % 9), (idx * 17) % 59, 0, 0);
      const soldAt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;

      const numItems = 1 + (idx % 3);
      let subtotal = 0;
      let totalProfit = 0;
      const items = [];
      for (let j = 0; j < numItems; j++) {
        const med = sellable[(idx * 3 + j * 5) % sellable.length];
        const qty = 1 + ((idx + j) % 4);
        const lineTotal = round2(med.selling_price * qty);
        const lineProfit = round2((med.selling_price - med.purchase_price) * qty);
        subtotal += lineTotal;
        totalProfit += lineProfit;
        items.push({ med, qty, lineTotal, lineProfit });
      }
      subtotal = round2(subtotal);
      const discount = idx % 5 === 0 ? round2(subtotal * 0.05) : 0;
      const totalAmount = round2(subtotal - discount);
      const estimatedProfit = round2(totalProfit - discount);

      const saleId = Number(
        insertSale.run(
          `INV-${invCounter++}`,
          customers[idx % customers.length],
          payments[idx % payments.length],
          subtotal,
          discount,
          totalAmount,
          estimatedProfit,
          idx % 2 === 0 ? pharmaId : ownerId,
          soldAt
        ).lastInsertRowid
      );

      for (const item of items) {
        insertSaleItem.run(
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
      }
    });

    // 6. Supplier Purchase Records
    const insertPurchase = db.prepare(`
      INSERT INTO purchases (
        reference_no, supplier_id, total_amount, status, notes, created_by, purchased_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPurchaseItem = db.prepare(`
      INSERT INTO purchase_items (
        purchase_id, medicine_id, medicine_name, quantity, unit_cost, line_total
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    const purchaseSeeds = [
      { supplierIdx: 0, daysAgo: 2, status: 'Received', notes: 'Weekly restock batch', meds: [4, 6, 16, 21] },
      { supplierIdx: 1, daysAgo: 5, status: 'Received', notes: 'Chronic care medications', meds: [5, 10, 11, 14, 18] },
      { supplierIdx: 2, daysAgo: 7, status: 'Received', notes: 'OTC vitamins & pediatric', meds: [8, 12, 15, 20] },
      { supplierIdx: 3, daysAgo: 11, status: 'Received', notes: 'Generic analgesic bulk order', meds: [3, 7, 9] },
      { supplierIdx: 4, daysAgo: 15, status: 'Received', notes: 'Cardio & multivitamin restock', meds: [13, 17, 19] },
      { supplierIdx: 0, daysAgo: 21, status: 'Received', notes: 'Routine replenishment', meds: [4, 6, 21] },
      { supplierIdx: 1, daysAgo: 26, status: 'Received', notes: 'Monthly cold-chain order', meds: [5, 10, 11] },
      { supplierIdx: 4, daysAgo: 1, status: 'Pending', notes: 'Low-stock priority reorder', meds: [17] },
    ];

    let poNum = 5001;
    for (const p of purchaseSeeds) {
      const d = new Date();
      d.setDate(d.getDate() - p.daysAgo);
      const purchasedAt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} 10:30:00`;

      let total = 0;
      const lines = p.meds.map((mIdx) => {
        const med = medRows[mIdx];
        const qty = p.status === 'Pending' ? 50 : 30 + (mIdx % 4) * 15;
        const lineTotal = round2(qty * med.purchase_price);
        total += lineTotal;
        return { med, qty, lineTotal };
      });
      total = round2(total);

      const purchaseId = Number(
        insertPurchase.run(
          `PO-${poNum++}`,
          supplierIds[p.supplierIdx],
          total,
          p.status,
          p.notes,
          ownerId,
          purchasedAt
        ).lastInsertRowid
      );
      for (const l of lines) {
        insertPurchaseItem.run(purchaseId, l.med.id, l.med.name, l.qty, l.med.purchase_price, l.lineTotal);
      }
    }

    // 7. Initial stock movement log entries
    const insertMove = db.prepare(`
      INSERT INTO stock_movements (medicine_id, type, quantity_delta, previous_qty, new_qty, reason, user_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMove.run(medRows[4].id, 'purchase', 40, 0, 40, 'Initial batch received PO-5001', ownerId, `${addDaysISO(-2)} 11:00:00`);
    insertMove.run(medRows[10].id, 'adjustment', -6, 20, 14, 'Stock count audit reconciliation', pharmaId, `${addDaysISO(-1)} 16:20:00`);
    insertMove.run(medRows[5].id, 'sale', -2, 10, 8, 'POS invoice INV-1002', pharmaId, `${addDaysISO(0)} 09:40:00`);
  });

  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  initDatabase();
  const seeded = seedIfEmpty();
  console.log(seeded ? 'PharmaPal database seeded successfully.' : 'Database already contains data.');
}
