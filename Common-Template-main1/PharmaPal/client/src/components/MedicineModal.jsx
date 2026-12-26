import React, { useState, useEffect } from 'react';
import { Modal } from './UI';
import { MEDICINE_CATEGORIES } from '../utils/format';
import { api } from '../api';
import { useToast } from '../context/ToastContext';

const INITIAL_FORM = {
  name: '',
  barcode: '',
  category: 'Analgesics',
  manufacturer: '',
  batch_number: '',
  purchase_price: '',
  selling_price: '',
  quantity: '',
  min_stock_level: 20,
  target_stock_level: 60,
  expiry_date: '',
  supplier_id: '',
  rack_location: '',
  description: '',
};

export default function MedicineModal({ open, onClose, onSaved, medicine = null, initialBarcode = '', suppliers = [] }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (medicine) {
      setForm({
        name: medicine.name || '',
        barcode: medicine.barcode || '',
        category: medicine.category || 'Analgesics',
        manufacturer: medicine.manufacturer || '',
        batch_number: medicine.batch_number || '',
        purchase_price: medicine.purchase_price ?? '',
        selling_price: medicine.selling_price ?? '',
        quantity: medicine.quantity ?? '',
        min_stock_level: medicine.min_stock_level ?? 20,
        target_stock_level: medicine.target_stock_level ?? 60,
        expiry_date: medicine.expiry_date ? String(medicine.expiry_date).slice(0, 10) : '',
        supplier_id: medicine.supplier_id || '',
        rack_location: medicine.rack_location || '',
        description: medicine.description || '',
      });
    } else {
      setForm({ ...INITIAL_FORM, barcode: initialBarcode || '' });
    }
  }, [open, medicine, initialBarcode]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        purchase_price: Number(form.purchase_price) || 0,
        selling_price: Number(form.selling_price) || 0,
        quantity: Number(form.quantity) || 0,
        min_stock_level: Number(form.min_stock_level) || 20,
        target_stock_level: Number(form.target_stock_level) || 60,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      };
      const res = medicine
        ? await api.put(`/medicines/${medicine.id}`, payload)
        : await api.post('/medicines', payload);
      showToast(medicine ? 'Medicine updated successfully' : 'Medicine added to inventory');
      onSaved(res.medicine);
      onClose();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={medicine ? `Edit ${medicine.name}` : 'Add New Medicine'}
      subtitle={medicine ? 'Update stock, pricing, batch, or expiry details' : 'Register a new medicine batch in PharmaPal inventory'}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label-text">Medicine Name *</label>
            <input required className="input-field" placeholder="e.g., Amoxicillin 500mg Capsules" value={form.name} onChange={set('name')} />
          </div>

          <div>
            <label className="label-text">Barcode (EAN/UPC) *</label>
            <input required className="input-field font-mono" placeholder="8901234567890" value={form.barcode} onChange={set('barcode')} />
          </div>

          <div>
            <label className="label-text">Category *</label>
            <select className="input-field" value={form.category} onChange={set('category')}>
              {MEDICINE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-text">Manufacturer</label>
            <input className="input-field" placeholder="e.g., PrimeGen Labs" value={form.manufacturer} onChange={set('manufacturer')} />
          </div>

          <div>
            <label className="label-text">Batch Number *</label>
            <input required className="input-field font-mono" placeholder="BATCH-2601A" value={form.batch_number} onChange={set('batch_number')} />
          </div>

          <div>
            <label className="label-text">Purchase Price *</label>
            <input required type="number" step="0.01" min="0" className="input-field" placeholder="0.00" value={form.purchase_price} onChange={set('purchase_price')} />
          </div>

          <div>
            <label className="label-text">Selling Price *</label>
            <input required type="number" step="0.01" min="0" className="input-field" placeholder="0.00" value={form.selling_price} onChange={set('selling_price')} />
          </div>

          <div>
            <label className="label-text">Current Quantity *</label>
            <input required type="number" min="0" className="input-field" placeholder="0" value={form.quantity} onChange={set('quantity')} />
          </div>

          <div>
            <label className="label-text">Expiry Date *</label>
            <input required type="date" className="input-field" value={form.expiry_date} onChange={set('expiry_date')} />
          </div>

          <div>
            <label className="label-text">Minimum Stock Level</label>
            <input type="number" min="0" className="input-field" value={form.min_stock_level} onChange={set('min_stock_level')} />
          </div>

          <div>
            <label className="label-text">Target Stock Level (Reorder To)</label>
            <input type="number" min="0" className="input-field" value={form.target_stock_level} onChange={set('target_stock_level')} />
          </div>

          <div>
            <label className="label-text">Supplier</label>
            <select className="input-field" value={form.supplier_id} onChange={set('supplier_id')}>
              <option value="">— Select supplier —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-text">Shelf / Rack Location</label>
            <input className="input-field" placeholder="e.g., A-02" value={form.rack_location} onChange={set('rack_location')} />
          </div>

          <div className="sm:col-span-2">
            <label className="label-text">Description / Notes</label>
            <textarea rows={2} className="input-field" placeholder="Optional dosage form, pack size, or storage guidance" value={form.description} onChange={set('description')} />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'Saving...' : medicine ? 'Save Changes' : 'Add Medicine'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
