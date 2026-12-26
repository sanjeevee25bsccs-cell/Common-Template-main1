import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Plus, Pencil, Phone, Mail, MapPin, PackageCheck, FileSpreadsheet, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, Badge, Modal, EmptyState } from '../components/UI';
import { formatMoney, formatDateTime } from '../utils/format';
import { exportToExcel } from '../utils/export';

const EMPTY_SUP = { name: '', contact_number: '', email: '', address: '', supplied_categories: '', notes: '' };

export default function SupplierManagement() {
  const { settings, user, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [tab, setTab] = useState('suppliers'); // 'suppliers' | 'purchases'
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState(EMPTY_SUP);

  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poStatus, setPoStatus] = useState('Received');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState([{ medicine_id: '', quantity: 25, unit_cost: '' }]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes, mRes] = await Promise.all([
        api.get('/suppliers'),
        api.get('/suppliers/purchases'),
        api.get('/medicines'),
      ]);
      setSuppliers(sRes.suppliers);
      setPurchases(pRes.purchases);
      setMedicines(mRes.medicines);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openSupModal = (sup = null) => {
    setEditingSup(sup);
    setSupForm(
      sup
        ? {
            name: sup.name || '',
            contact_number: sup.contact_number || '',
            email: sup.email || '',
            address: sup.address || '',
            supplied_categories: sup.supplied_categories || '',
            notes: sup.notes || '',
          }
        : EMPTY_SUP
    );
    setSupModalOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    try {
      if (editingSup) {
        await api.put(`/suppliers/${editingSup.id}`, supForm);
        showToast('Supplier updated successfully');
      } else {
        await api.post('/suppliers', supForm);
        showToast('Supplier added successfully');
      }
      setSupModalOpen(false);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteSupplier = async (sup) => {
    if (!window.confirm(`Delete supplier "${sup.name}"?`)) return;
    try {
      await api.delete(`/suppliers/${sup.id}`);
      showToast('Supplier deleted');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreatePO = async (e) => {
    e.preventDefault();
    try {
      const validLines = poLines
        .filter((l) => l.medicine_id && Number(l.quantity) > 0)
        .map((l) => {
          const med = medicines.find((m) => m.id === Number(l.medicine_id));
          return {
            medicine_id: Number(l.medicine_id),
            medicine_name: med?.name || '',
            quantity: Number(l.quantity),
            unit_cost: Number(l.unit_cost !== '' ? l.unit_cost : med?.purchase_price || 0),
          };
        });
      if (validLines.length === 0) {
        showToast('Add at least one medicine line item', 'info');
        return;
      }
      const res = await api.post('/suppliers/purchases', {
        supplier_id: Number(poSupplierId),
        status: poStatus,
        notes: poNotes,
        items: validLines,
      });
      showToast(`Purchase order ${res.purchase.reference_no} saved!`);
      setPoModalOpen(false);
      setPoLines([{ medicine_id: '', quantity: 25, unit_cost: '' }]);
      setPoNotes('');
      load();
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReceivePO = async (po) => {
    try {
      const res = await api.patch(`/suppliers/purchases/${po.id}/receive`, {});
      showToast(res.message);
      load();
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleExportReport = () => {
    exportToExcel(
      'pharmapal-supplier-purchases',
      'Purchases',
      [
        { header: 'Reference', accessor: 'reference_no' },
        { header: 'Supplier', accessor: 'supplier_name' },
        { header: 'Status', accessor: 'status' },
        { header: 'Units', accessor: 'total_units' },
        { header: 'Total Amount', accessor: 'total_amount' },
        { header: 'Date', accessor: 'purchased_at' },
        { header: 'Notes', accessor: 'notes' },
      ],
      purchases
    );
    showToast('Supplier purchase report exported');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Management"
        subtitle="Manage pharmacy vendors, supplied medicine categories, and purchase transactions"
        actions={
          <>
            <button onClick={handleExportReport} className="btn-secondary">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Purchases
            </button>
            <button onClick={() => setPoModalOpen(true)} className="btn-secondary">
              <PackageCheck className="w-4 h-4 text-pharma-600" /> Record Purchase
            </button>
            <button onClick={() => openSupModal(null)} className="btn-primary">
              <Plus className="w-4 h-4" /> Add Supplier
            </button>
          </>
        }
      />

      <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
        <button
          onClick={() => setTab('suppliers')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
            tab === 'suppliers' ? 'bg-pharma-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Suppliers ({suppliers.length})
        </button>
        <button
          onClick={() => setTab('purchases')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
            tab === 'purchases' ? 'bg-pharma-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Purchase Records ({purchases.length})
        </button>
      </div>

      {loading ? (
        <LoadingState label="Loading suppliers..." />
      ) : tab === 'suppliers' ? (
        suppliers.length === 0 ? (
          <div className="card">
            <EmptyState icon={Truck} title="No suppliers yet" description="Add your first medicine distributor or wholesaler." />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suppliers.map((s) => (
              <div key={s.id} className="card p-5 flex flex-col justify-between gap-4 hover:shadow-elevated transition">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pharma-500 to-tealcare-500 text-white flex items-center justify-center font-bold">
                        {s.name.charAt(0)}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900">{s.name}</h3>
                        <p className="text-[11px] text-slate-400">{s.medicine_count} medicines linked</p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => openSupModal(s)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-pharma-600">
                        <Pencil className="w-4 h-4" />
                      </button>
                      {user?.role === 'owner' && (
                        <button onClick={() => handleDeleteSupplier(s)} className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    {s.contact_number && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> {s.contact_number}
                      </div>
                    )}
                    {s.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400" /> {s.email}
                      </div>
                    )}
                    {s.address && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" /> <span>{s.address}</span>
                      </div>
                    )}
                  </div>

                  {s.supplied_categories && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {s.supplied_categories.split(',').map((cat) => (
                        <Badge key={cat.trim()} className="bg-pharma-50 text-pharma-700 border-pharma-100">
                          {cat.trim()}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{s.purchase_count} order(s)</span>
                  <span className="font-extrabold text-slate-900">
                    {formatMoney(s.total_purchased, currency)} total
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">PO Reference</th>
                  <th className="py-3.5 px-4 font-semibold">Supplier</th>
                  <th className="py-3.5 px-4 font-semibold">Date</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Units</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono font-bold text-pharma-700">{p.reference_no}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{p.supplier_name}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">{formatDateTime(p.purchased_at)}</td>
                    <td className="py-3.5 px-4 text-center font-semibold">{p.total_units}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900">{formatMoney(p.total_amount, currency)}</td>
                    <td className="py-3.5 px-4">
                      <Badge
                        className={
                          p.status === 'Received'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : p.status === 'Pending'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {p.status === 'Pending' ? (
                        <button onClick={() => handleReceivePO(p)} className="btn-primary text-xs py-1.5 px-3">
                          Mark Received
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Stock synced</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Supplier Add/Edit Modal */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSup ? 'Edit Supplier' : 'Add New Supplier'}
        subtitle="Store distributor contact and supplied medicine categories"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Supplier Name *</label>
              <input required className="input-field" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Contact Number</label>
              <input className="input-field" value={supForm.contact_number} onChange={(e) => setSupForm({ ...supForm, contact_number: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Email</label>
              <input type="email" className="input-field" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Address</label>
              <input className="input-field" value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Supplied Categories (comma-separated)</label>
              <input
                className="input-field"
                placeholder="Antibiotics, Analgesics, Vitamins"
                value={supForm.supplied_categories}
                onChange={(e) => setSupForm({ ...supForm, supplied_categories: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Notes</label>
              <textarea rows={2} className="input-field" value={supForm.notes} onChange={(e) => setSupForm({ ...supForm, notes: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setSupModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editingSup ? 'Save Changes' : 'Add Supplier'}</button>
          </div>
        </form>
      </Modal>

      {/* Record Purchase Order Modal */}
      <Modal
        open={poModalOpen}
        onClose={() => setPoModalOpen(false)}
        title="Record Supplier Purchase Order"
        subtitle="If marked Received, medicine stock quantities are updated automatically"
        size="lg"
      >
        <form onSubmit={handleCreatePO} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-text">Supplier *</label>
              <select required className="input-field" value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)}>
                <option value="">— Select supplier —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Status</label>
              <select className="input-field" value={poStatus} onChange={(e) => setPoStatus(e.target.value)}>
                <option value="Received">Received (add stock now)</option>
                <option value="Pending">Pending Order</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="label-text mb-0">Medicines</label>
              <button
                type="button"
                onClick={() => setPoLines((prev) => [...prev, { medicine_id: '', quantity: 25, unit_cost: '' }])}
                className="text-xs font-semibold text-pharma-600 hover:underline"
              >
                + Add line
              </button>
            </div>
            {poLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  className="input-field col-span-6"
                  value={line.medicine_id}
                  onChange={(e) => {
                    const med = medicines.find((m) => m.id === Number(e.target.value));
                    setPoLines((prev) =>
                      prev.map((l, i) =>
                        i === idx ? { ...l, medicine_id: e.target.value, unit_cost: med ? med.purchase_price : '' } : l
                      )
                    );
                  }}
                >
                  <option value="">— Select medicine —</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  className="input-field col-span-2"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) => setPoLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)))}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input-field col-span-3"
                  placeholder="Unit cost"
                  value={line.unit_cost}
                  onChange={(e) => setPoLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unit_cost: e.target.value } : l)))}
                />
                <button
                  type="button"
                  onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                  disabled={poLines.length === 1}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="label-text">Notes</label>
            <input className="input-field" placeholder="Invoice reference, delivery notes..." value={poNotes} onChange={(e) => setPoNotes(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setPoModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Purchase Order</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
