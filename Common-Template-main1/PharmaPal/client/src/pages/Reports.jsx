import React, { useState, useEffect, useCallback } from 'react';
import { FileDown, FileSpreadsheet, BarChart3, TrendingUp, Boxes, CalendarClock, PackageMinus, Truck } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, Badge } from '../components/UI';
import { formatMoney, formatDate } from '../utils/format';
import { exportToExcel, exportToPDF } from '../utils/export';

const REPORT_TYPES = [
  { id: 'sales', label: 'Sales Report', icon: TrendingUp },
  { id: 'stock', label: 'Medicine Stock', icon: Boxes },
  { id: 'expiry', label: 'Near-Expiry & Expired', icon: CalendarClock },
  { id: 'low_stock', label: 'Low-Stock Report', icon: PackageMinus },
  { id: 'suppliers', label: 'Supplier Purchases', icon: Truck },
];

export default function Reports() {
  const { settings } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [reportType, setReportType] = useState('sales');
  const [salesPeriod, setSalesPeriod] = useState('monthly');
  const [expiryBucket, setExpiryBucket] = useState('all_risk');
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let endpoint = '/reports/sales';
      if (reportType === 'sales') endpoint = `/reports/sales?period=${salesPeriod}`;
      else if (reportType === 'stock') endpoint = '/reports/stock';
      else if (reportType === 'expiry') endpoint = `/reports/expiry?bucket=${expiryBucket}`;
      else if (reportType === 'low_stock') endpoint = '/reports/low-stock';
      else if (reportType === 'suppliers') endpoint = '/reports/suppliers';
      const res = await api.get(endpoint);
      setPayload(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [reportType, salesPeriod, expiryBucket, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const getSchema = () => {
    if (reportType === 'sales') {
      return {
        title: `Sales Report (${salesPeriod.toUpperCase()})`,
        subtitle: 'Revenue, discounts, and estimated profit breakdown',
        columns: [
          { header: 'Invoice', accessor: 'invoice_no' },
          { header: 'Date', accessor: 'sale_date' },
          { header: 'Customer', accessor: 'customer_name' },
          { header: 'Payment', accessor: 'payment_method' },
          { header: 'Units', accessor: 'total_units' },
          { header: 'Total', accessor: (r) => formatMoney(r.total_amount, currency) },
          { header: 'Est. Profit', accessor: (r) => formatMoney(r.estimated_profit, currency) },
        ],
        summaryPairs: payload?.summary
          ? [
              ['Orders', payload.summary.transactions],
              ['Units Sold', payload.summary.total_units],
              ['Revenue', formatMoney(payload.summary.total_revenue, currency)],
              ['Est. Profit', formatMoney(payload.summary.total_profit, currency)],
            ]
          : [],
      };
    }
    if (reportType === 'stock') {
      return {
        title: 'Medicine Stock Valuation Report',
        subtitle: 'Complete current inventory quantities and cost/retail valuation',
        columns: [
          { header: 'Medicine', accessor: 'name' },
          { header: 'Barcode', accessor: 'barcode' },
          { header: 'Category', accessor: 'category' },
          { header: 'Batch', accessor: 'batch_number' },
          { header: 'Qty', accessor: 'quantity' },
          { header: 'Cost Value', accessor: (r) => formatMoney(r.stock_value_cost, currency) },
          { header: 'Retail Value', accessor: (r) => formatMoney(r.stock_value_retail, currency) },
          { header: 'Expiry', accessor: 'expiry_date' },
        ],
        summaryPairs: payload?.summary
          ? [
              ['Medicines', payload.summary.total_medicines],
              ['Total Units', payload.summary.total_units],
              ['Cost Value', formatMoney(payload.summary.cost_value, currency)],
              ['Retail Value', formatMoney(payload.summary.retail_value, currency)],
            ]
          : [],
      };
    }
    if (reportType === 'expiry') {
      return {
        title: `Expiry & Near-Expiry Report (${expiryBucket.replace('_', ' ')})`,
        subtitle: 'Batches categorized by remaining shelf life and cost at risk',
        columns: [
          { header: 'Medicine', accessor: 'name' },
          { header: 'Batch', accessor: 'batch_number' },
          { header: 'Category', accessor: 'category' },
          { header: 'Expiry Date', accessor: 'expiry_date' },
          { header: 'Days Left', accessor: 'days_to_expiry' },
          { header: 'Qty', accessor: 'quantity' },
          { header: 'Cost at Risk', accessor: (r) => formatMoney(r.stock_value_cost, currency) },
          { header: 'Status', accessor: (r) => r.expiry_status.replace('_', ' ') },
        ],
        summaryPairs: payload?.summary
          ? [
              ['Batches', payload.summary.items],
              ['Units at Risk', payload.summary.units_at_risk],
              ['Cost at Risk', formatMoney(payload.summary.cost_value_at_risk, currency)],
            ]
          : [],
      };
    }
    if (reportType === 'low_stock') {
      return {
        title: 'Low-Stock & Reorder Report',
        subtitle: 'Medicines at or below minimum threshold with estimated restock budget',
        columns: [
          { header: 'Medicine', accessor: 'name' },
          { header: 'Category', accessor: 'category' },
          { header: 'Qty', accessor: 'quantity' },
          { header: 'Min Stock', accessor: 'min_stock_level' },
          { header: 'Target', accessor: 'target_stock_level' },
          { header: 'Order Qty', accessor: 'suggested_reorder_qty' },
          { header: 'Est. Cost', accessor: (r) => formatMoney(r.estimated_reorder_cost, currency) },
          { header: 'Supplier', accessor: (r) => r.supplier_name || '—' },
        ],
        summaryPairs: payload?.summary
          ? [
              ['Low-Stock Items', payload.summary.low_stock_items],
              ['Suggested Units', payload.summary.total_suggested_units],
              ['Est. Budget', formatMoney(payload.summary.estimated_total_cost, currency)],
            ]
          : [],
      };
    }
    return {
      title: 'Supplier-Wise Purchase Report',
      subtitle: 'Orders count and total spend per pharmacy vendor',
      columns: [
        { header: 'Supplier', accessor: 'supplier_name' },
        { header: 'Phone', accessor: 'contact_number' },
        { header: 'Medicines', accessor: 'medicines_supplied' },
        { header: 'Orders', accessor: 'total_orders' },
        { header: 'Received', accessor: 'received_orders' },
        { header: 'Pending', accessor: 'pending_orders' },
        { header: 'Total Spend', accessor: (r) => formatMoney(r.total_spend, currency) },
        { header: 'Last Order', accessor: (r) => formatDate(r.last_order_date) },
      ],
      summaryPairs: payload?.summary
        ? [
            ['Suppliers', payload.summary.total_suppliers],
            ['Orders', payload.summary.total_orders],
            ['Total Spend', formatMoney(payload.summary.total_spend, currency)],
          ]
        : [],
    };
  };

  const schema = getSchema();
  const rows = payload?.rows || [];

  const downloadExcel = () => {
    exportToExcel(`pharmapal-${reportType}-report`, reportType, schema.columns, rows);
    showToast('Excel report downloaded');
  };

  const downloadPDF = () => {
    exportToPDF(`pharmapal-${reportType}-report`, schema.title, schema.subtitle, schema.columns, rows, schema.summaryPairs);
    showToast('PDF report downloaded');
  };

  // Optional chart data per report
  const chartData =
    reportType === 'suppliers'
      ? rows.map((r) => ({ name: r.supplier_name.split(' ')[0], value: r.total_spend }))
      : reportType === 'sales'
      ? Object.values(
          rows.reduce((acc, r) => {
            acc[r.sale_date] = acc[r.sale_date] || { name: r.sale_date.slice(5), value: 0 };
            acc[r.sale_date].value = Number((acc[r.sale_date].value + r.total_amount).toFixed(2));
            return acc;
          }, {})
        ).reverse().slice(-14)
      : reportType === 'low_stock'
      ? rows.slice(0, 8).map((r) => ({ name: r.name.split(' ')[0], value: r.suggested_reorder_qty }))
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Generate business, stock, expiry, low-stock, and supplier reports with PDF & Excel exports"
        actions={
          <>
            <button onClick={downloadExcel} disabled={rows.length === 0} className="btn-secondary">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Excel
            </button>
            <button onClick={downloadPDF} disabled={rows.length === 0} className="btn-primary">
              <FileDown className="w-4 h-4" /> Export PDF
            </button>
          </>
        }
      />

      {/* Report selector tabs */}
      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setReportType(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition border ${
              reportType === id
                ? 'bg-gradient-to-r from-pharma-600 to-tealcare-600 text-white border-transparent shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Sub-filter bar */}
      {(reportType === 'sales' || reportType === 'expiry') && (
        <div className="card p-3.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">Filter window:</span>
          {reportType === 'sales' &&
            [
              { id: 'daily', label: 'Daily (Today)' },
              { id: 'weekly', label: 'Weekly (7 Days)' },
              { id: 'monthly', label: 'Monthly (30 Days)' },
              { id: 'all', label: 'All Records' },
            ].map((o) => (
              <button
                key={o.id}
                onClick={() => setSalesPeriod(o.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  salesPeriod === o.id ? 'bg-pharma-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {o.label}
              </button>
            ))}
          {reportType === 'expiry' &&
            [
              { id: 'all_risk', label: 'All At-Risk' },
              { id: 'expired', label: 'Expired Only' },
              { id: '30_days', label: '≤ 30 Days' },
              { id: '60_days', label: '31–60 Days' },
              { id: '90_days', label: '61–90 Days' },
              { id: 'all', label: 'All Medicines' },
            ].map((o) => (
              <button
                key={o.id}
                onClick={() => setExpiryBucket(o.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  expiryBucket === o.id ? 'bg-pharma-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {o.label}
              </button>
            ))}
        </div>
      )}

      {loading ? (
        <LoadingState label="Generating report..." />
      ) : (
        <>
          {/* Summary Strip */}
          {schema.summaryPairs.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {schema.summaryPairs.map(([label, val]) => (
                <div key={label} className="card p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{val}</div>
                </div>
              ))}
            </div>
          )}

          {/* Optional Chart */}
          {chartData.length > 0 && (
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-pharma-600" />
                <h3 className="text-sm font-bold text-slate-900">{schema.title} — Visual Summary</h3>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                    <Bar dataKey="value" fill="#2563eb" radius={[8, 8, 0, 0]} barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Report Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{schema.title}</h3>
                <p className="text-xs text-slate-500">{schema.subtitle}</p>
              </div>
              <Badge className="bg-slate-100 text-slate-600 border-slate-200">{rows.length} row(s)</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    {schema.columns.map((c) => (
                      <th key={c.header} className="py-3 px-4 font-semibold whitespace-nowrap">
                        {c.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={schema.columns.length} className="py-10 text-center text-xs text-slate-400">
                        No data available for the selected report parameters.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        {schema.columns.map((c) => (
                          <td key={c.header} className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {typeof c.accessor === 'function' ? c.accessor(r) : r[c.accessor] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
