import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Eye, Download, Pill, RotateCcw } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, EmptyState, Badge, Modal } from '../components/UI';
import MedicineModal from '../components/MedicineModal';
import { formatMoney, formatDate, expiryBadgeMeta, stockBadgeMeta, MEDICINE_CATEGORIES } from '../utils/format';
import { exportToExcel } from '../utils/export';

export default function Inventory() {
  const { settings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const currency = settings?.currency_symbol || '$';

  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState('all');
  const [expiryStatus, setExpiryStatus] = useState('all');
  const [stockStatus, setStockStatus] = useState('all');
  const [sort, setSort] = useState('name_asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [viewMovements, setViewMovements] = useState([]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, category, expiryStatus, stockStatus, sort });
      const [medRes, supRes] = await Promise.all([
        api.get(`/medicines?${qs.toString()}`),
        api.get('/suppliers'),
      ]);
      setMedicines(medRes.medicines);
      setSuppliers(supRes.suppliers);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, category, expiryStatus, stockStatus, sort, showToast]);

  useEffect(() => {
    const timer = setTimeout(loadData, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleDelete = async (med) => {
    if (!window.confirm(`Delete "${med.name}" (Batch ${med.batch_number}) from inventory?`)) return;
    try {
      await api.delete(`/medicines/${med.id}`);
      showToast(`Deleted ${med.name}`);
      loadData();
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openDetails = async (med) => {
    try {
      const res = await api.get(`/medicines/${med.id}`);
      setViewing(res.medicine);
      setViewMovements(res.movements || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setExpiryStatus('all');
    setStockStatus('all');
    setSort('name_asc');
    setSearchParams({});
  };

  const handleExport = () => {
    exportToExcel(
      'pharmapal-medicine-inventory',
      'Inventory',
      [
        { header: 'Name', accessor: 'name' },
        { header: 'Barcode', accessor: 'barcode' },
        { header: 'Category', accessor: 'category' },
        { header: 'Manufacturer', accessor: 'manufacturer' },
        { header: 'Batch', accessor: 'batch_number' },
        { header: 'Purchase Price', accessor: 'purchase_price' },
        { header: 'Selling Price', accessor: 'selling_price' },
        { header: 'Quantity', accessor: 'quantity' },
        { header: 'Min Stock', accessor: 'min_stock_level' },
        { header: 'Expiry Date', accessor: 'expiry_date' },
        { header: 'Expiry Status', accessor: 'expiry_status' },
        { header: 'Supplier', accessor: 'supplier_name' },
      ],
      medicines
    );
    showToast('Inventory exported to Excel');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medicine Inventory"
        subtitle={`${medicines.length} medicine batch(es) matching current filters`}
        actions={
          <>
            <button onClick={handleExport} className="btn-secondary">
              <Download className="w-4 h-4" />
              Export Excel
            </button>
            <button
              onClick={() => {
                setEditingMed(null);
                setModalOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="w-4 h-4" />
              Add Medicine
            </button>
          </>
        }
      />

      {/* Search & Filters */}
      <div className="card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, barcode, batch, manufacturer..."
              className="input-field pl-10"
            />
          </div>
          <select className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            {MEDICINE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className="input-field" value={expiryStatus} onChange={(e) => setExpiryStatus(e.target.value)}>
            <option value="all">All Expiry Status</option>
            <option value="safe">Safe Stock</option>
            <option value="near_expiry">All Near-Expiry</option>
            <option value="30_days">Expiring ≤ 30 days</option>
            <option value="60_days">Expiring 31–60 days</option>
            <option value="90_days">Expiring 61–90 days</option>
            <option value="expired">Expired</option>
          </select>
          <select className="input-field" value={stockStatus} onChange={(e) => setStockStatus(e.target.value)}>
            <option value="all">All Stock Levels</option>
            <option value="healthy">Healthy Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <div className="flex gap-2">
            <select className="input-field flex-1" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="name_asc">Name A–Z</option>
              <option value="expiry_asc">Expiry Soonest</option>
              <option value="qty_asc">Lowest Stock</option>
              <option value="qty_desc">Highest Stock</option>
              <option value="price_desc">Price High–Low</option>
            </select>
            <button onClick={resetFilters} title="Reset filters" className="btn-secondary px-3">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <LoadingState label="Loading medicines..." />
        ) : medicines.length === 0 ? (
          <EmptyState
            icon={Pill}
            title="No medicines found"
            description="Adjust your search filters or register a new medicine batch."
            action={
              <button
                onClick={() => {
                  setEditingMed(null);
                  setModalOpen(true);
                }}
                className="btn-primary"
              >
                <Plus className="w-4 h-4" /> Add Medicine
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/90 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Medicine / Barcode</th>
                  <th className="py-3.5 px-4 font-semibold">Category</th>
                  <th className="py-3.5 px-4 font-semibold">Batch</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Buy / Sell</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Stock</th>
                  <th className="py-3.5 px-4 font-semibold">Expiry Date</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.map((m) => {
                  const exp = expiryBadgeMeta(m);
                  const stk = stockBadgeMeta(m);
                  return (
                    <tr key={m.id} className="hover:bg-pharma-50/30 transition">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{m.name}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                          <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{m.barcode}</span>
                          {m.manufacturer && <span>· {m.manufacturer}</span>}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge className="bg-slate-100 text-slate-700 border-slate-200">{m.category}</Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs font-semibold text-slate-700">{m.batch_number}</div>
                        {m.rack_location && <div className="text-[11px] text-slate-400">Rack {m.rack_location}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900">{formatMoney(m.selling_price, currency)}</div>
                        <div className="text-[11px] text-slate-400">Cost {formatMoney(m.purchase_price, currency)}</div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="font-extrabold text-slate-900">{m.quantity}</div>
                        <Badge className={`mt-0.5 ${stk.className}`}>{stk.label}</Badge>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-700 mb-1">{formatDate(m.expiry_date)}</div>
                        <Badge className={exp.className}>
                          <span className={`w-1.5 h-1.5 rounded-full ${exp.dot}`} />
                          {exp.short}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openDetails(m)}
                            className="p-2 rounded-lg text-slate-500 hover:text-pharma-600 hover:bg-pharma-50 transition"
                            title="View details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingMed(m);
                              setModalOpen(true);
                            }}
                            className="p-2 rounded-lg text-slate-500 hover:text-tealcare-600 hover:bg-tealcare-50 transition"
                            title="Edit medicine"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(m)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Delete medicine"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <MedicineModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        medicine={editingMed}
        suppliers={suppliers}
        onSaved={() => {
          loadData();
          refreshMeta();
        }}
      />

      {/* Detail View Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || 'Medicine Details'}
        subtitle={viewing ? `Barcode ${viewing.barcode} · Batch ${viewing.batch_number}` : ''}
        size="lg"
      >
        {viewing && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Quantity', `${viewing.quantity} units`],
                ['Min / Target', `${viewing.min_stock_level} / ${viewing.target_stock_level}`],
                ['Purchase Price', formatMoney(viewing.purchase_price, currency)],
                ['Selling Price', formatMoney(viewing.selling_price, currency)],
                ['Margin / Unit', formatMoney(viewing.margin_per_unit, currency)],
                ['Expiry Date', formatDate(viewing.expiry_date)],
                ['Rack Location', viewing.rack_location || '—'],
                ['Supplier', viewing.supplier_name || '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase">{k}</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">{v}</div>
                </div>
              ))}
            </div>
            {viewing.description && (
              <div className="rounded-xl bg-pharma-50/50 border border-pharma-100 p-3.5 text-sm text-slate-700">
                {viewing.description}
              </div>
            )}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Recent Stock Movements</h4>
              {viewMovements.length === 0 ? (
                <p className="text-xs text-slate-400">No recorded stock movements yet.</p>
              ) : (
                <div className="border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {viewMovements.map((mv) => (
                    <div key={mv.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-800 capitalize">{mv.type.replace('_', ' ')}</span>
                        <span className="text-slate-500"> · {mv.reason}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`font-bold ${mv.quantity_delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {mv.quantity_delta >= 0 ? `+${mv.quantity_delta}` : mv.quantity_delta}
                        </span>
                        <span className="text-slate-400">
                          {mv.previous_qty} → {mv.new_qty}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
