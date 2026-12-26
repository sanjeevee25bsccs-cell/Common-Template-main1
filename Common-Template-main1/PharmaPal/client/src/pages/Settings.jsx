import React, { useState, useEffect } from 'react';
import { Save, Shield, UserPlus, Trash2, Lock, Building2 } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Badge } from '../components/UI';

export default function Settings() {
  const { user, settings, setSettings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const isOwner = user?.role === 'owner';

  const [form, setForm] = useState({ ...settings });
  const [savingSettings, setSavingSettings] = useState(false);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [savingPw, setSavingPw] = useState(false);

  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'pharmacist' });

  useEffect(() => {
    setForm((prev) => ({ ...prev, ...settings }));
  }, [settings]);

  useEffect(() => {
    if (isOwner) {
      api.get('/auth/users').then((res) => setUsers(res.users)).catch(() => {});
    }
  }, [isOwner]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.put('/settings', form);
      setSettings(res.settings);
      await refreshMeta();
      showToast('Pharmacy settings saved successfully');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await api.post('/auth/change-password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      showToast('Password updated successfully');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/users', newUser);
      setUsers((prev) => [res.user, ...prev]);
      setNewUser({ name: '', email: '', password: '', role: 'pharmacist' });
      showToast(`Created ${res.user.role} account for ${res.user.name}`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Remove staff account "${u.name}"?`)) return;
    try {
      await api.delete(`/auth/users/${u.id}`);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      showToast('Account removed');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure pharmacy profile, expiry warning thresholds, defaults, and user access"
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Pharmacy Profile & Thresholds */}
        <form onSubmit={handleSaveSettings} className="xl:col-span-7 card p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Building2 className="w-5 h-5 text-pharma-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Pharmacy Profile &amp; Alert Rules</h3>
              <p className="text-xs text-slate-500">
                {isOwner ? 'Changes apply immediately across dashboards and reports.' : 'Only pharmacy owners can edit store-wide settings.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label-text">Pharmacy Name</label>
              <input disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.pharmacy_name || ''} onChange={set('pharmacy_name')} />
            </div>
            <div>
              <label className="label-text">Phone Number</label>
              <input disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.pharmacy_phone || ''} onChange={set('pharmacy_phone')} />
            </div>
            <div>
              <label className="label-text">Contact Email</label>
              <input disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.pharmacy_email || ''} onChange={set('pharmacy_email')} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Address</label>
              <input disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.pharmacy_address || ''} onChange={set('pharmacy_address')} />
            </div>
            <div>
              <label className="label-text">License Number</label>
              <input disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.license_number || ''} onChange={set('license_number')} />
            </div>
            <div>
              <label className="label-text">Currency Symbol</label>
              <select disabled={!isOwner} className="input-field disabled:bg-slate-50" value={form.currency_symbol || '$'} onChange={set('currency_symbol')}>
                <option value="$">$ (USD)</option>
                <option value="₹">₹ (INR)</option>
                <option value="€">€ (EUR)</option>
                <option value="£">£ (GBP)</option>
              </select>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-100">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Expiry &amp; Stock Thresholds</h4>
            </div>
            <div>
              <label className="label-text">Critical Expiry Window (days)</label>
              <input disabled={!isOwner} type="number" min="7" className="input-field disabled:bg-slate-50" value={form.critical_expiry_days || 30} onChange={set('critical_expiry_days')} />
            </div>
            <div>
              <label className="label-text">Warning Expiry Window (days)</label>
              <input disabled={!isOwner} type="number" min="14" className="input-field disabled:bg-slate-50" value={form.warning_expiry_days || 60} onChange={set('warning_expiry_days')} />
            </div>
            <div>
              <label className="label-text">Near-Expiry Horizon (days)</label>
              <input disabled={!isOwner} type="number" min="30" className="input-field disabled:bg-slate-50" value={form.near_expiry_days || 90} onChange={set('near_expiry_days')} />
            </div>
            <div>
              <label className="label-text">Default Min / Target Stock</label>
              <div className="grid grid-cols-2 gap-2">
                <input disabled={!isOwner} type="number" min="0" className="input-field disabled:bg-slate-50" placeholder="Min" value={form.default_min_stock || 20} onChange={set('default_min_stock')} />
                <input disabled={!isOwner} type="number" min="0" className="input-field disabled:bg-slate-50" placeholder="Target" value={form.default_target_stock || 60} onChange={set('default_target_stock')} />
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button type="submit" disabled={savingSettings} className="btn-primary">
                <Save className="w-4 h-4" /> {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </form>

        {/* Account Security */}
        <div className="xl:col-span-5 space-y-5">
          <form onSubmit={handleChangePassword} className="card p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <Lock className="w-5 h-5 text-tealcare-600" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Change Password</h3>
                <p className="text-xs text-slate-500">Signed in as {user?.email}</p>
              </div>
            </div>
            <div>
              <label className="label-text">Current Password</label>
              <input
                required
                type="password"
                className="input-field"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">New Password (min 6 chars)</label>
              <input
                required
                minLength={6}
                type="password"
                className="input-field"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              />
            </div>
            <button type="submit" disabled={savingPw} className="btn-primary w-full">
              {savingPw ? 'Updating...' : 'Update Password'}
            </button>
          </form>

          {/* Role-Based Staff Management (Owner Only) */}
          {isOwner && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <Shield className="w-5 h-5 text-pharma-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Staff &amp; Role Access</h3>
                  <p className="text-xs text-slate-500">Manage Owner and Pharmacist accounts</p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {users.map((u) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{u.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge className={u.role === 'owner' ? 'bg-pharma-50 text-pharma-700 border-pharma-200' : 'bg-tealcare-50 text-tealcare-700 border-tealcare-200'}>
                        {u.role}
                      </Badge>
                      {u.id !== user.id && (
                        <button onClick={() => handleDeleteUser(u)} className="p-1 text-slate-400 hover:text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleCreateUser} className="pt-3 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5" /> Add Staff Member
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Full name" className="input-field py-2 text-xs" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
                  <select className="input-field py-2 text-xs" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                    <option value="pharmacist">Pharmacist</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>
                <input required type="email" placeholder="Email address" className="input-field py-2 text-xs" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
                <input required minLength={6} type="password" placeholder="Temporary password" className="input-field py-2 text-xs" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
                <button type="submit" className="btn-secondary w-full text-xs py-2">
                  Create Account
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
