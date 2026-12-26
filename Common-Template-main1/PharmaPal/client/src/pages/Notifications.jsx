import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, AlertOctagon, CalendarClock, PackageMinus, CheckCheck, ArrowRight, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, LoadingState, EmptyState, Badge } from '../components/UI';

export default function Notifications() {
  const { setUnreadCount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('all'); // all | expired | near_expiry | low_stock
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/alerts');
      setAlerts(res.alerts);
      setUnreadCount(res.unread_count);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [setUnreadCount, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (alertKey) => {
    try {
      const res = await api.post('/alerts/mark-read', { alert_key: alertKey });
      setAlerts(res.alerts);
      setUnreadCount(res.unread_count);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const markAllRead = async () => {
    try {
      const res = await api.post('/alerts/mark-read', { all: true });
      setAlerts(res.alerts);
      setUnreadCount(res.unread_count);
      showToast('All notifications marked as read');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.type === filter);

  const meta = (type) => {
    if (type === 'expired')
      return { icon: AlertOctagon, bg: 'bg-rose-100 text-rose-600', badge: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Expired' };
    if (type === 'near_expiry')
      return { icon: CalendarClock, bg: 'bg-amber-100 text-amber-600', badge: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Near Expiry' };
    return { icon: PackageMinus, bg: 'bg-sky-100 text-sky-600', badge: 'bg-sky-50 text-sky-700 border-sky-200', label: 'Low Stock' };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & Alerts"
        subtitle="Real-time alerts for expired medicines, near-expiry batches, and low stock levels"
        actions={
          <button onClick={markAllRead} className="btn-secondary">
            <CheckCheck className="w-4 h-4 text-tealcare-600" /> Mark All Read
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All Alerts (${alerts.length})` },
          { id: 'expired', label: `Expired (${alerts.filter((a) => a.type === 'expired').length})` },
          { id: 'near_expiry', label: `Near Expiry (${alerts.filter((a) => a.type === 'near_expiry').length})` },
          { id: 'low_stock', label: `Low Stock (${alerts.filter((a) => a.type === 'low_stock').length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
              filter === t.id
                ? 'bg-pharma-600 text-white border-pharma-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card divide-y divide-slate-100 overflow-hidden">
        {loading ? (
          <LoadingState label="Checking live inventory alerts..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="You're all caught up!"
            description="No active alerts match the selected filter."
          />
        ) : (
          filtered.map((a) => {
            const m = meta(a.type);
            const Icon = m.icon;
            return (
              <div
                key={a.key}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 transition ${
                  a.read ? 'bg-white opacity-75' : 'bg-pharma-50/25'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.bg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{a.title}</span>
                    <Badge className={m.badge}>{m.label}</Badge>
                    {!a.read && <span className="w-2 h-2 rounded-full bg-pharma-600" title="Unread" />}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{a.message}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!a.read && (
                    <button onClick={() => markRead(a.key)} className="btn-secondary text-xs py-1.5 px-3">
                      <Bell className="w-3.5 h-3.5" /> Dismiss
                    </button>
                  )}
                  <button
                    onClick={() => navigate(a.action_route)}
                    className="btn-primary text-xs py-1.5 px-3"
                  >
                    Review <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
