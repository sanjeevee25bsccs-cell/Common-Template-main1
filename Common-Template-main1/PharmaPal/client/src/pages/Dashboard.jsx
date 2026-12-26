import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Pill,
  Boxes,
  CalendarClock,
  AlertOctagon,
  PackageMinus,
  TrendingUp,
  ArrowRight,
  ScanBarcode,
  ShoppingCart,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { StatCard, LoadingState, PageHeader, Badge } from '../components/UI';
import { formatMoney, formatDate, expiryBadgeMeta } from '../utils/format';

export default function Dashboard() {
  const { settings } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const currency = settings?.currency_symbol || '$';

  const load = useCallback(async () => {
    try {
      const res = await api.get('/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) return <LoadingState label="Loading pharmacy dashboard..." />;

  const { kpis, sales_summary, sales_trend, expiry_breakdown, category_distribution, urgent_expiry, low_stock_items, recent_sales } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pharmacy Dashboard"
        subtitle="Real-time overview of inventory health, expiry risks, and sales performance"
        actions={
          <>
            <button onClick={() => navigate('/scanner')} className="btn-secondary">
              <ScanBarcode className="w-4 h-4 text-tealcare-600" />
              Scan Barcode
            </button>
            <button onClick={() => navigate('/sales')} className="btn-primary">
              <ShoppingCart className="w-4 h-4" />
              Record Sale
            </button>
          </>
        }
      />

      {/* Alert Banner if Expired Items exist */}
      {(kpis.expired_count > 0 || kpis.near_30_count > 0) && (
        <div className="rounded-2xl bg-gradient-to-r from-rose-50 via-orange-50 to-amber-50 border border-rose-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertOctagon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                Action Required: {kpis.expired_count} expired &amp; {kpis.near_30_count} expiring within 30 days
              </h3>
              <p className="text-xs text-rose-700 mt-0.5">
                Expired batches are automatically blocked from normal sales. Value at risk: {formatMoney(kpis.expired_value_at_risk, currency)}.
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate('/expiry')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 shrink-0 transition"
          >
            Review Expiry Queue
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard
          title="Total Medicines"
          value={kpis.total_medicines}
          subtitle={`${kpis.suppliers_count} active suppliers`}
          icon={Pill}
          accent="blue"
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          title="Total Stock Qty"
          value={kpis.total_stock_quantity.toLocaleString()}
          subtitle={`Retail value ${formatMoney(kpis.inventory_value_retail, currency)}`}
          icon={Boxes}
          accent="green"
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          title="Nearing Expiry"
          value={kpis.near_expiry_count}
          subtitle={`30d: ${kpis.near_30_count} · 60d: ${kpis.near_60_count} · 90d: ${kpis.near_90_count}`}
          icon={CalendarClock}
          accent="amber"
          onClick={() => navigate('/expiry')}
        />
        <StatCard
          title="Expired Stock"
          value={kpis.expired_count}
          subtitle={`${formatMoney(kpis.expired_value_at_risk, currency)} cost at risk`}
          icon={AlertOctagon}
          accent="red"
          onClick={() => navigate('/expiry')}
        />
        <StatCard
          title="Low-Stock Alerts"
          value={kpis.low_stock_count}
          subtitle="Needs reorder review"
          icon={PackageMinus}
          accent="cyan"
          onClick={() => navigate('/reorder')}
        />
      </div>

      {/* Daily / Weekly / Monthly Sales Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Today's Sales", stats: sales_summary.daily, tint: 'from-pharma-600 to-pharma-700' },
          { label: 'Last 7 Days Sales', stats: sales_summary.weekly, tint: 'from-tealcare-600 to-tealcare-700' },
          { label: 'Last 30 Days Sales', stats: sales_summary.monthly, tint: 'from-sky-600 to-pharma-600' },
        ].map(({ label, stats, tint }) => (
          <div key={label} className={`rounded-2xl bg-gradient-to-br ${tint} p-5 text-white shadow-card`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/80">{label}</span>
              <TrendingUp className="w-4 h-4 text-white/80" />
            </div>
            <div className="mt-2 text-3xl font-extrabold tracking-tight">
              {formatMoney(stats.revenue, currency)}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-white/85 pt-3 border-t border-white/15">
              <span>{stats.count} transaction{stats.count === 1 ? '' : 's'}</span>
              <span className="font-semibold text-tealcare-100">
                Est. profit {formatMoney(stats.profit, currency)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">14-Day Sales &amp; Profit Trend</h3>
              <p className="text-xs text-slate-500">Revenue vs. estimated profit across recent transactions</p>
            </div>
            <button onClick={() => navigate('/reports')} className="text-xs font-semibold text-pharma-600 hover:underline flex items-center gap-1">
              Full report <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sales_trend} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v, name) => [formatMoney(v, currency), name === 'revenue' ? 'Revenue' : 'Est. Profit']}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 8px 20px rgba(15,23,42,0.08)' }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revGrad)" />
                <Area type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2.5} fill="url(#profGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">Expiry Health Breakdown</h3>
            <p className="text-xs text-slate-500">Medicines grouped by remaining shelf life</p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expiry_breakdown.filter((e) => e.count > 0)}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {expiry_breakdown
                    .filter((e) => e.count > 0)
                    .map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2">
            {expiry_breakdown.map((item) => (
              <div key={item.key} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-slate-600 font-medium">{item.name}</span>
                </div>
                <span className="font-bold text-slate-900">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category Distribution + Recent Sales */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Stock Quantity by Category</h3>
              <p className="text-xs text-slate-500">Active unit distribution across medicine groups</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={category_distribution.slice(0, 7)} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={115} tick={{ fontSize: 11, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                <Bar dataKey="quantity" fill="#0d9488" radius={[0, 8, 8, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recent Sales</h3>
              <p className="text-xs text-slate-500">Latest completed pharmacy invoices</p>
            </div>
            <button onClick={() => navigate('/sales')} className="text-xs font-semibold text-pharma-600 hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recent_sales.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 font-mono">{s.invoice_no}</span>
                    <Badge className="bg-slate-100 text-slate-600 border-slate-200">{s.payment_method}</Badge>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    {s.customer_name} · {s.item_count} item(s) · {formatDate(s.sold_at)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-slate-900">{formatMoney(s.total_amount, currency)}</div>
                  <div className="text-[11px] font-semibold text-tealcare-600">+{formatMoney(s.estimated_profit, currency)} profit</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Urgent Expiry & Low Stock Watchlists */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Urgent Expiry Watchlist</h3>
              <p className="text-xs text-slate-500">Expired and ≤ 30-day batches needing attention</p>
            </div>
            <button onClick={() => navigate('/expiry')} className="text-xs font-semibold text-rose-600 hover:underline">
              Manage all
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {urgent_expiry.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">No urgent expiry alerts. Great job!</div>
            ) : (
              urgent_expiry.map((m) => {
                const badge = expiryBadgeMeta(m);
                return (
                  <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{m.name}</div>
                      <div className="text-xs text-slate-500">
                        Batch <span className="font-mono">{m.batch_number}</span> · {m.quantity} units · Exp {formatDate(m.expiry_date)}
                      </div>
                    </div>
                    <Badge className={badge.className}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      {badge.short}
                    </Badge>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Low-Stock Reorder Queue</h3>
              <p className="text-xs text-slate-500">Items at or below configured minimum stock</p>
            </div>
            <button onClick={() => navigate('/reorder')} className="text-xs font-semibold text-pharma-600 hover:underline flex items-center gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> Reorder
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {low_stock_items.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">All medicines are well stocked.</div>
            ) : (
              low_stock_items.map((m) => (
                <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{m.name}</div>
                    <div className="text-xs text-slate-500">
                      Current: <strong className="text-rose-600">{m.quantity}</strong> · Min: {m.min_stock_level} · Target: {m.target_stock_level}
                    </div>
                  </div>
                  <Badge className="bg-pharma-50 text-pharma-700 border-pharma-200">
                    Order +{m.suggested_reorder_qty}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
