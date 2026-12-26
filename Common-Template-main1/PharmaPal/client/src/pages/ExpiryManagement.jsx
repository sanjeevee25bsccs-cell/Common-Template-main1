import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertOctagon,
  CalendarClock,
  ShieldCheck,
  FileDown,
  FileSpreadsheet,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, EmptyState, Badge, StatCard } from '../components/UI';
import { formatMoney, formatDate, expiryBadgeMeta } from '../utils/format';
import { exportToExcel, exportToPDF } from '../utils/export';

const TABS = [
  { id: 'all_risk', label: 'All At-Risk' },
  { id: 'expired', label: 'Expired Stock' },
  { id: '30_days', label: '≤ 30 Days' },
  { id: '60_days', label: '31–60 Days' },
  { id: '90_days', label: '61–90 Days' },
  { id: 'safe', label: 'Safe Stock' },
];

export default function ExpiryManagement() {
  const { settings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all_risk');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/medicines?sort=expiry_asc');
      setMedicines(res.medicines);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const expired = medicines.filter((m) => m.expiry_status === 'expired');
  const d30 = medicines.filter((m) => m.expiry_bucket === '30_days');
  const d60 = medicines.filter((m) => m.expiry_bucket === '60_days');
  const d90 = medicines.filter((m) => m.expiry_bucket === '90_days');
  const safe = medicines.filter((m) => m.expiry_status === 'safe');

  const filtered =
    activeTab === 'expired'
      ? expired
      : activeTab === '30_days'
      ? d30
      : activeTab === '60_days'
      ? d60
      : activeTab === '90_days'
      ? d90
      : activeTab === 'safe'
      ? safe
      : [...expired, ...d30, ...d60, ...d90];

  const handleDispose = async (med) => {
    if (
      !window.confirm(
        `Mark all ${med.quantity} expired units of "${med.name}" (Batch ${med.batch_number}) as disposed and set quantity to 0?`
      )
    )
      return;
    try {
      await api.post(`/medicines/${med.id}/adjust-stock`, {
        mode: 'dispose_expired',
        quantity: 0,
        reason: `Disposed expired batch ${med.batch_number}`,
      });
      showToast(`Expired batch ${med.batch_number} cleared from active stock.`);
      load();
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const columns = [
    { header: 'Medicine', accessor: 'name' },
    { header: 'Batch', accessor: 'batch_number' },
    { header: 'Category', accessor: 'category' },
    { header: 'Expiry Date', accessor: 'expiry_date' },
    { header: 'Days Left', accessor: 'days_to_expiry' },
    { header: 'Qty', accessor: 'quantity' },
    { header: 'Cost Value', accessor: (r) => formatMoney(r.stock_value_cost, currency) },
    { header: 'Status', accessor: (r) => expiryBadgeMeta(r).short },
  ];

  const handleExportPDF = () => {
    exportToPDF(
      `pharmapal-expiry-${activeTab}`,
      'Expiry & Near-Expiry Stock Report',
      `Filter: ${TABS.find((t) => t.id === activeTab)?.label || activeTab}`,
      columns,
      filtered,
      [
        ['Expired Items', expired.length],
        ['≤ 30 Days', d30.length],
        ['31–60 Days', d60.length],
        ['61–90 Days', d90.length],
      ]
    );
    showToast('Expiry report downloaded as PDF');
  };

  const handleExportExcel = () => {
    exportToExcel(`pharmapal-expiry-${activeTab}`, 'ExpiryReport', columns, filtered);
    showToast('Expiry report downloaded as Excel');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expiry Management"
        subtitle="Automatically track safe, near-expiry (30/60/90 days), and expired batches"
        actions={
          <>
            <button onClick={handleExportExcel} className="btn-secondary">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
            </button>
            <button onClick={handleExportPDF} className="btn-primary">
              <FileDown className="w-4 h-4" /> Download PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Expired Stock"
          value={expired.length}
          subtitle="Blocked from checkout"
          icon={AlertOctagon}
          accent="red"
          onClick={() => setActiveTab('expired')}
        />
        <StatCard
          title="Expiring ≤ 30 Days"
          value={d30.length}
          subtitle="Critical priority window"
          icon={CalendarClock}
          accent="amber"
          onClick={() => setActiveTab('30_days')}
        />
        <StatCard
          title="Expiring 31–90 Days"
          value={d60.length + d90.length}
          subtitle={`60d: ${d60.length} · 90d: ${d90.length}`}
          icon={CalendarClock}
          accent="cyan"
          onClick={() => setActiveTab('60_days')}
        />
        <StatCard
          title="Safe Stock (>90d)"
          value={safe.length}
          subtitle="Healthy remaining shelf life"
          icon={ShieldCheck}
          accent="green"
          onClick={() => setActiveTab('safe')}
        />
      </div>

      {/* Info safeguard notice */}
      <div className="rounded-2xl bg-pharma-50/70 border border-pharma-200 px-4 py-3 text-xs text-pharma-900 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-pharma-600 shrink-0" />
        <span>
          <strong>Automated Safety Protection:</strong> Expired medicines listed here are strictly prevented from being added or completed in normal Sales transactions.
        </span>
      </div>

      {/* Tabs + Table */}
      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap gap-1.5 bg-slate-50/60">
          {TABS.map((tab) => {
            const count =
              tab.id === 'expired'
                ? expired.length
                : tab.id === '30_days'
                ? d30.length
                : tab.id === '60_days'
                ? d60.length
                : tab.id === '90_days'
                ? d90.length
                : tab.id === 'safe'
                ? safe.length
                : expired.length + d30.length + d60.length + d90.length;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? 'bg-pharma-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <LoadingState label="Analyzing expiry dates..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No medicines in this window"
            description="Everything looks clean for the selected expiry category."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Medicine</th>
                  <th className="py-3 px-4 font-semibold">Batch / Rack</th>
                  <th className="py-3 px-4 font-semibold">Supplier</th>
                  <th className="py-3 px-4 font-semibold">Expiry Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-center">Qty</th>
                  <th className="py-3 px-4 font-semibold text-right">Value at Risk</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const badge = expiryBadgeMeta(m);
                  return (
                    <tr key={m.id} className={m.expiry_status === 'expired' ? 'bg-rose-50/40' : 'hover:bg-slate-50/60'}>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{m.name}</div>
                        <div className="text-xs text-slate-500">{m.category}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-xs font-semibold text-slate-700">{m.batch_number}</div>
                        <div className="text-[11px] text-slate-400">Rack {m.rack_location || '—'}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">{m.supplier_name || '—'}</td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {formatDate(m.expiry_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge className={badge.className}>
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-center font-extrabold text-slate-900">{m.quantity}</td>
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-800">
                        {formatMoney(m.stock_value_cost, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {m.expiry_status === 'expired' && m.quantity > 0 ? (
                          <button
                            onClick={() => handleDispose(m)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Dispose
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {m.expiry_status === 'expired' ? 'Cleared' : 'Monitor'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
