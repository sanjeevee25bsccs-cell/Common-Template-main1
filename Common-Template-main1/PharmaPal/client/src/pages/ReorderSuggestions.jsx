import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, PackageMinus, AlertTriangle, ShoppingBag, DollarSign, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, StatCard, LoadingState, EmptyState, Badge } from '../components/UI';
import { formatMoney } from '../utils/format';
import { exportToExcel } from '../utils/export';

export default function ReorderSuggestions() {
  const { settings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [suggestions, setSuggestions] = useState([]);
  const [summary, setSummary] = useState({ total_items: 0, critical_count: 0, total_units: 0, estimated_budget: 0 });
  const [loading, setLoading] = useState(true);
  const [orderingId, setOrderingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/alerts/reorder-suggestions');
      setSuggestions(res.suggestions);
      setSummary(res.summary);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleQuickPO = async (item) => {
    if (!item.supplier_id) {
      showToast('Assign a supplier to this medicine in Inventory first.', 'info');
      return;
    }
    setOrderingId(item.id);
    try {
      const res = await api.post('/suppliers/purchases', {
        supplier_id: item.supplier_id,
        status: 'Pending',
        notes: `Smart reorder for ${item.name} (${item.reorder_reason})`,
        items: [
          {
            medicine_id: item.id,
            medicine_name: item.name,
            quantity: item.suggested_reorder_qty,
            unit_cost: item.purchase_price,
          },
        ],
      });
      showToast(`Created pending purchase order ${res.purchase.reference_no} for ${item.suggested_reorder_qty} units!`);
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setOrderingId(null);
    }
  };

  const handleExport = () => {
    exportToExcel(
      'pharmapal-reorder-suggestions',
      'ReorderPlan',
      [
        { header: 'Priority', accessor: 'priority' },
        { header: 'Medicine', accessor: 'name' },
        { header: 'Reason', accessor: 'reorder_reason' },
        { header: 'Current Stock', accessor: 'quantity' },
        { header: 'Min Stock', accessor: 'min_stock_level' },
        { header: 'Target Stock', accessor: 'target_stock_level' },
        { header: 'Suggested Qty', accessor: 'suggested_reorder_qty' },
        { header: 'Unit Cost', accessor: 'purchase_price' },
        { header: 'Est. Cost', accessor: 'estimated_cost' },
        { header: 'Supplier', accessor: 'supplier_name' },
      ],
      suggestions
    );
    showToast('Reorder plan exported to Excel');
  };

  const priorityBadge = (p) =>
    p === 'Critical'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : p === 'High'
      ? 'bg-orange-50 text-orange-700 border-orange-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Reorder Suggestions"
        subtitle="Automated replenishment quantities computed from current stock, minimum thresholds, and target levels"
        actions={
          <button onClick={handleExport} className="btn-secondary" disabled={suggestions.length === 0}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Reorder Plan
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Items to Reorder" value={summary.total_items} subtitle="Below min or expired" icon={PackageMinus} accent="blue" />
        <StatCard title="Critical Priority" value={summary.critical_count} subtitle="Out of stock / expired" icon={AlertTriangle} accent="red" />
        <StatCard title="Suggested Units" value={summary.total_units} subtitle="Combined recommended order" icon={ShoppingBag} accent="cyan" />
        <StatCard
          title="Estimated Budget"
          value={formatMoney(summary.estimated_budget, currency)}
          subtitle="Based on last purchase prices"
          icon={DollarSign}
          accent="green"
        />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingState label="Calculating smart reorder quantities..." />
        ) : suggestions.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="All stock levels are healthy!"
            description="No medicines are currently below their configured minimum stock threshold."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Priority</th>
                  <th className="py-3.5 px-4 font-semibold">Medicine / Reason</th>
                  <th className="py-3.5 px-4 font-semibold">Stock Level</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Min / Target</th>
                  <th className="py-3.5 px-4 font-semibold text-center">Suggested Qty</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Est. Cost</th>
                  <th className="py-3.5 px-4 font-semibold">Supplier</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suggestions.map((item) => {
                  const pct = Math.min(100, Math.round((item.quantity / Math.max(1, item.target_stock_level)) * 100));
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <Badge className={priorityBadge(item.priority)}>{item.priority}</Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">{item.reorder_reason}</div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[140px]">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-bold text-slate-900">{item.quantity} units</span>
                          <span className="text-slate-400">{pct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.priority === 'Critical' ? 'bg-rose-500' : item.priority === 'High' ? 'bg-orange-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs text-slate-600 font-semibold">
                        {item.min_stock_level} / {item.target_stock_level}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center rounded-xl bg-pharma-50 text-pharma-700 border border-pharma-200 px-3 py-1 text-sm font-extrabold">
                          +{item.suggested_reorder_qty}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900">
                        {formatMoney(item.estimated_cost, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-semibold text-slate-800">{item.supplier_name || 'Unassigned'}</div>
                        {item.supplier_phone && <div className="text-slate-400">{item.supplier_phone}</div>}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleQuickPO(item)}
                          disabled={orderingId === item.id}
                          className="btn-primary text-xs py-2 px-3"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${orderingId === item.id ? 'animate-spin' : ''}`} />
                          Create PO
                        </button>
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
