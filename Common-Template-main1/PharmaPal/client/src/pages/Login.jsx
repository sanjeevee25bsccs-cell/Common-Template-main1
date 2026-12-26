import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, User, ArrowRight, CheckCircle2, ScanBarcode, CalendarClock, TrendingUp, Server } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isNativePlatform, getServerUrl, setServerUrl } from '../api';

export default function Login() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('owner@pharmapal.local');
  const [password, setPassword] = useState('admin123');
  const [submitting, setSubmitting] = useState(false);
  const [showServerCfg, setShowServerCfg] = useState(false);
  const [serverInput, setServerInput] = useState(getServerUrl() || 'http://10.168.21.101:5000');
  const nativeApp = isNativePlatform();

  const handleSaveServer = () => {
    setServerUrl(serverInput);
    showToast(`Backend URL saved: ${getServerUrl()}`);
    setShowServerCfg(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        showToast('Welcome back to PharmaPal!');
      } else {
        await register(name, email, password);
        showToast('Account created successfully!');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (role) => {
    setMode('login');
    if (role === 'owner') {
      setEmail('owner@pharmapal.local');
      setPassword('admin123');
    } else {
      setEmail('pharmacist@pharmapal.local');
      setPassword('pharma123');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:w-[52%] relative overflow-hidden bg-gradient-to-br from-pharma-800 via-pharma-700 to-tealcare-700 text-white p-12 flex-col justify-between">
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-tealcare-400/20 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-pharma-400/20 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur border border-white/25 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <div>
            <div className="text-2xl font-extrabold tracking-tight">PharmaPal</div>
            <div className="text-xs text-pharma-100 font-medium">Smart Pharmacy Inventory & Expiry Management</div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
            Zero expired sales. Zero stock surprises.
          </h1>
          <p className="mt-4 text-pharma-100 text-base leading-relaxed">
            A modern control center built for independent pharmacies to scan barcodes, track 30/60/90-day expiry windows, automate reorder suggestions, and export instant PDF & Excel reports.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-3.5">
            {[
              { icon: ScanBarcode, title: 'Instant Barcode Workflows', desc: 'Use device camera or USB scanners to retrieve, register, or update stock.' },
              { icon: CalendarClock, title: 'Proactive Expiry Protection', desc: 'Automatic 30/60/90-day alerts with hard checkout blocks on expired batches.' },
              { icon: TrendingUp, title: 'Sales & Smart Reordering', desc: 'Live profit analytics, supplier purchase orders, and reorder recommendations.' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3.5 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-4">
                <div className="w-9 h-9 rounded-xl bg-tealcare-400/25 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-tealcare-200" />
                </div>
                <div>
                  <div className="text-sm font-bold">{title}</div>
                  <div className="text-xs text-pharma-100 mt-0.5">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-pharma-100/90">
          <CheckCircle2 className="w-4 h-4 text-tealcare-300" />
          <span>Role-based authentication · Real-time SQLite inventory · PDF & Excel exports</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pharma-600 to-tealcare-500 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <span className="text-2xl font-extrabold bg-gradient-to-r from-pharma-700 to-tealcare-600 bg-clip-text text-transparent">
              PharmaPal
            </span>
          </div>

          <div className="card p-7 sm:p-8 shadow-elevated">
            <h2 className="text-2xl font-extrabold text-slate-900">
              {mode === 'login' ? 'Sign in to PharmaPal' : 'Create staff account'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Manage pharmacy inventory, expiry alerts, and sales.'
                : 'Register a new pharmacist account for this store.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="label-text">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Dr. Alex Morgan"
                      className="input-field pl-10"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="label-text">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@pharmacy.com"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting ? 'Signing in...' : mode === 'login' ? 'Sign In' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {mode === 'login' && (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                  Demo Quick-Fill Accounts
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => quickFill('owner')}
                    className="rounded-xl border border-pharma-200 bg-pharma-50/70 px-3 py-2 text-left hover:bg-pharma-50 transition"
                  >
                    <div className="text-xs font-bold text-pharma-800">Owner (Admin)</div>
                    <div className="text-[11px] text-pharma-600 truncate">owner@pharmapal.local</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('pharmacist')}
                    className="rounded-xl border border-tealcare-200 bg-tealcare-50/70 px-3 py-2 text-left hover:bg-tealcare-50 transition"
                  >
                    <div className="text-xs font-bold text-tealcare-800">Pharmacist</div>
                    <div className="text-[11px] text-tealcare-600 truncate">pharmacist@pharmapal.local</div>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 text-center text-xs text-slate-500">
              {mode === 'login' ? (
                <>
                  Need a staff account?{' '}
                  <button onClick={() => setMode('register')} className="font-semibold text-pharma-600 hover:underline">
                    Register here
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button onClick={() => setMode('login')} className="font-semibold text-pharma-600 hover:underline">
                    Sign in
                  </button>
                </>
              )}
            </div>

            {nativeApp && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowServerCfg((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-pharma-700"
                >
                  <span className="flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5" /> Server: {getServerUrl()}
                  </span>
                  <span className="text-pharma-600">{showServerCfg ? 'Hide' : 'Change'}</span>
                </button>
                {showServerCfg && (
                  <div className="mt-3 space-y-2">
                    <input
                      type="url"
                      value={serverInput}
                      onChange={(e) => setServerInput(e.target.value)}
                      placeholder="http://10.168.21.101:5000"
                      className="input-field py-2 text-xs font-mono"
                    />
                    <div className="flex gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setServerInput('http://10.168.21.101:5000')}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                      >
                        Wi-Fi PC
                      </button>
                      <button
                        type="button"
                        onClick={() => setServerInput('http://10.0.2.2:5000')}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                      >
                        Emulator
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveServer}
                        className="ml-auto px-3 py-1 rounded-lg bg-pharma-600 text-white font-semibold"
                      >
                        Save URL
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
