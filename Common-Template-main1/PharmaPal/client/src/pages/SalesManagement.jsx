import React, { useState, useEffect, useCallback } from 'react';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Search,
  Receipt,
  AlertOctagon,
  TrendingUp,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, Badge, Modal, StatCard } from '../components/UI';
import { formatMoney, formatDateTime, expiryBadgeMeta } from '../utils/format';

export default function SalesManagement() {
  const { settings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [tab, setTab] = useState('pos'); // 'pos' | 'history'
  const [medicines, setMedicines] = useState([]);
  const [sales, setSales] = useState([]);
  const [periods, setPeriods] = useState({ daily: {}, weekly: {}, monthly: {} });
  const [periodFilter, setPeriodFilter] = useState('monthly');
  const [historySearch, setHistorySearch] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Cart state
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [paymentMethod, setPaymentMethod] = useState('Card');
  const [discount, setDiscount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Sale detail modal
  const [selectedSale, setSelectedSale] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [medRes, saleRes] = await Promise.all([
        api.get('/medicines'),
        api.get(`/sales?period=${periodFilter}&search=${encodeURIComponent(historySearch)}`),
      ]);
      setMedicines(medRes.medicines);
      setSales(saleRes.sales);
      setPeriods(saleRes.periods);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [periodFilter, historySearch, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addToCart = (med) => {
    if (med.expiry_status === 'expired') {
      showToast(`BLOCKED: "${med.name}" expired on ${med.expiry_date} and cannot be sold.`, 'error');
      return;
    }
    if (med.quantity <= 0) {
      showToast(`"${med.name}" is out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.medicine.id === med.id);
      if (existing) {
        if (existing.qty >= med.quantity) {
          showToast(`Maximum available stock (${med.quantity}) reached for ${med.name}.`, 'info');
          return prev;
        }
        return prev.map((i) => (i.medicine.id === med.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { medicine: med, qty: 1 }];
    });
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.medicine.id !== id) return i;
          const next = i.qty + delta;
          if (next <= 0) return null;
          if (next > i.medicine.quantity) {
            showToast(`Only ${i.medicine.quantity} units available.`, 'info');
            return i;
          }
          return { ...i, qty: next };
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (id) => setCart((prev) => prev.filter((i) => i.medicine.id !== id));

  const subtotal = cart.reduce((acc, i) => acc + i.medicine.selling_price * i.qty, 0);
  const estProfit = cart.reduce((acc, i) => acc + (i.medicine.selling_price - i.medicine.purchase_price) * i.qty, 0);
  const discNum = Math.min(Math.max(0, Number(discount) || 0), subtotal);
  const total = subtotal - discNum;

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
      showToast('Add at least one medicine to the sale cart.', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/sales', {
        customer_name: customerName,
        payment_method: paymentMethod,
        discount: discNum,
        items: cart.map((i) => ({ medicine_id: i.medicine.id, quantity: i.qty })),
      });
      showToast(`Sale ${res.sale.invoice_no} completed! Stock updated automatically.`);
      setCart([]);
      setDiscount(0);
      setCustomerName('Walk-in Customer');
      await loadData();
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const viewSaleDetail = async (sale) => {
    try {
      const res = await api.get(`/sales/${sale.id}`);
      setSelectedSale(res.sale);
      setSelectedItems(res.items);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const visibleMeds = medicines.filter((m) => {
    if (!medSearch.trim()) return true;
    const q = medSearch.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.barcode.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Management"
        subtitle="Record sales with automatic stock deduction and strict expired-batch protection"
        actions={
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            <button
              onClick={() => setTab('pos')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'pos' ? 'bg-pharma-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Point of Sale
            </button>
            <button
              onClick={() => setTab('history')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === 'history' ? 'bg-pharma-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Sales History
            </button>
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Daily Sales"
          value={formatMoney(periods.daily?.revenue || 0, currency)}
          subtitle={`${periods.daily?.count || 0} orders · Profit ${formatMoney(periods.daily?.profit || 0, currency)}`}
          icon={Receipt}
          accent="blue"
        />
        <StatCard
          title="Weekly Sales (7d)"
          value={formatMoney(periods.weekly?.revenue || 0, currency)}
          subtitle={`${periods.weekly?.count || 0} orders · Profit ${formatMoney(periods.weekly?.profit || 0, currency)}`}
          icon={TrendingUp}
          accent="green"
        />
        <StatCard
          title="Monthly Sales (30d)"
          value={formatMoney(periods.monthly?.revenue || 0, currency)}
          subtitle={`${periods.monthly?.count || 0} orders · Profit ${formatMoney(periods.monthly?.profit || 0, currency)}`}
          icon={ShoppingCart}
          accent="cyan"
        />
      </div>

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Medicine Selector */}
          <div className="xl:col-span-7 card p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  placeholder="Search medicine by name, barcode, or category..."
                  className="input-field pl-10"
                />
              </div>
            </div>

            {loading ? (
              <LoadingState label="Loading inventory..." />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
                {visibleMeds.map((m) => {
                  const isExpired = m.expiry_status === 'expired';
                  const expBadge = expiryBadgeMeta(m);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => addToCart(m)}
                      className={`text-left rounded-2xl border p-3.5 transition-all ${
                        isExpired
                          ? 'bg-rose-50/60 border-rose-200 opacity-80 hover:opacity-100'
                          : m.quantity === 0
                          ? 'bg-slate-50 border-slate-200 opacity-60'
                          : 'bg-white border-slate-200 hover:border-pharma-300 hover:shadow-card'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-sm text-slate-900 leading-tight">{m.name}</div>
                        <span className="text-sm font-extrabold text-pharma-700 shrink-0">
                          {formatMoney(m.selling_price, currency)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-400">
                        {m.barcode} · {m.batch_number}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <Badge className={expBadge.className}>
                          {isExpired && <AlertOctagon className="w-3 h-3" />}
                          {isExpired ? 'Blocked (Expired)' : expBadge.short}
                        </Badge>
                        <span className={`text-xs font-bold ${m.quantity <= m.min_stock_level ? 'text-amber-600' : 'text-slate-600'}`}>
                          {m.quantity} in stock
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Checkout Cart */}
          <form onSubmit={handleCheckout} className="xl:col-span-5 card p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-pharma-600" />
                  Current Sale Cart
                </h3>
                <Badge className="bg-pharma-50 text-pharma-700 border-pharma-200">{cart.length} item(s)</Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label-text">Customer Name</label>
                  <input className="input-field" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                </div>
                <div>
                  <label className="label-text">Payment Method</label>
                  <select className="input-field" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    <option>Card</option>
                    <option>Cash</option>
                    <option>UPI / Digital</option>
                    <option>Insurance Co-pay</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto border border-slate-100 rounded-xl">
                {cart.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Click any available medicine on the left to add it to this bill.
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.medicine.id} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">{item.medicine.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatMoney(item.medicine.selling_price, currency)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.medicine.id, -1)}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.medicine.id, 1)}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-right min-w-[60px]">
                        <div className="text-xs font-extrabold text-slate-900">
                          {formatMoney(item.medicine.selling_price * item.qty, currency)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.medicine.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold">{formatMoney(subtotal, currency)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Discount ({currency})</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right text-xs font-semibold"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-tealcare-700 font-semibold">
                <span>Estimated Profit</span>
                <span>{formatMoney(Math.max(0, estProfit - discNum), currency)}</span>
              </div>
              <div className="flex items-center justify-between text-lg font-extrabold text-slate-900 pt-2 border-t border-slate-100">
                <span>Total Payable</span>
                <span>{formatMoney(total, currency)}</span>
              </div>
              <button type="submit" disabled={submitting || cart.length === 0} className="btn-primary w-full py-3 mt-2">
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? 'Completing Sale...' : 'Complete Sale & Update Stock'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {[
                { id: 'daily', label: 'Today' },
                { id: 'weekly', label: '7 Days' },
                { id: 'monthly', label: '30 Days' },
                { id: 'all', label: 'All Time' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriodFilter(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    periodFilter === p.id ? 'bg-pharma-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="relative max-w-xs w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search invoice or customer..."
                className="input-field pl-9 py-2"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Invoice</th>
                  <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Payment</th>
                  <th className="py-3 px-4 font-semibold text-center">Units</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold text-right">Est. Profit</th>
                  <th className="py-3 px-4 font-semibold text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-pharma-700">{s.invoice_no}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{formatDateTime(s.sold_at)}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{s.customer_name}</td>
                    <td className="py-3 px-4">
                      <Badge className="bg-slate-100 text-slate-700 border-slate-200">{s.payment_method}</Badge>
                    </td>
                    <td className="py-3 px-4 text-center font-semibold">{s.total_units || 0}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">{formatMoney(s.total_amount, currency)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-tealcare-600">
                      +{formatMoney(s.estimated_profit, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button onClick={() => viewSaleDetail(s)} className="p-2 rounded-lg text-slate-500 hover:bg-pharma-50 hover:text-pharma-600">
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={`Invoice ${selectedSale?.invoice_no || ''}`}
        subtitle={selectedSale ? `${selectedSale.customer_name} · ${formatDateTime(selectedSale.sold_at)}` : ''}
      >
        {selectedSale && (
          <div className="space-y-4">
            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Medicine</th>
                    <th className="py-2.5 px-3 text-left">Batch</th>
                    <th className="py-2.5 px-3 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{it.medicine_name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{it.batch_number}</td>
                      <td className="py-2.5 px-3 text-center">{it.quantity}</td>
                      <td className="py-2.5 px-3 text-right">{formatMoney(it.unit_selling_price, currency)}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{formatMoney(it.line_total, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatMoney(selectedSale.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>−{formatMoney(selectedSale.discount, currency)}</span>
              </div>
              <div className="flex justify-between font-extrabold text-slate-900 text-base pt-1.5 border-t border-slate-200">
                <span>Total Paid ({selectedSale.payment_method})</span>
                <span>{formatMoney(selectedSale.total_amount, currency)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-tealcare-700 pt-1">
                <span>Estimated Profit</span>
                <span>{formatMoney(selectedSale.estimated_profit, currency)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
