import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  ScanBarcode,
  Search,
  Plus,
  Minus,
  PackagePlus,
  AlertTriangle,
  CheckCircle2,
  History,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageHeader, Badge } from '../components/UI';
import MedicineModal from '../components/MedicineModal';
import { formatMoney, formatDate, expiryBadgeMeta } from '../utils/format';

export default function BarcodeScanner() {
  const { settings, refreshMeta } = useAuth();
  const { showToast } = useToast();
  const currency = settings?.currency_symbol || '$';

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [result, setResult] = useState(null); // { found: true, medicine } | { found: false, barcode }
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustMode, setAdjustMode] = useState('add');
  const [adjustReason, setAdjustReason] = useState('Barcode scan update');
  const [updating, setUpdating] = useState(false);
  const [recentScans, setRecentScans] = useState([]);
  const [sampleMeds, setSampleMeds] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const scannerRef = useRef(null);
  const lastScannedRef = useRef('');

  useEffect(() => {
    Promise.all([api.get('/medicines'), api.get('/suppliers')]).then(([mRes, sRes]) => {
      setSampleMeds(mRes.medicines.slice(0, 6));
      setSuppliers(sRes.suppliers);
    }).catch(() => {});

    return () => {
      stopCamera();
    };
  }, []);

  const lookupBarcode = useCallback(
    async (rawCode) => {
      const code = String(rawCode || '').trim();
      if (!code) return;
      setBarcodeInput(code);
      try {
        const res = await api.get(`/medicines/barcode/${encodeURIComponent(code)}`);
        setResult({ found: true, medicine: res.medicine });
        setRecentScans((prev) => [
          { code, name: res.medicine.name, found: true, time: new Date().toLocaleTimeString() },
          ...prev.filter((p) => p.code !== code),
        ].slice(0, 8));
        showToast(`Found: ${res.medicine.name}`);
      } catch (err) {
        if (err.status === 404) {
          setResult({ found: false, barcode: code });
          setRecentScans((prev) => [
            { code, name: 'Unregistered barcode', found: false, time: new Date().toLocaleTimeString() },
            ...prev.filter((p) => p.code !== code),
          ].slice(0, 8));
          showToast('Barcode not registered — you can add it now', 'info');
        } else {
          showToast(err.message, 'error');
        }
      }
    },
    [showToast]
  );

  const startCamera = async () => {
    setCameraError('');
    try {
      const qr = new Html5Qrcode('pharmapal-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 150 } },
        (decodedText) => {
          if (decodedText && decodedText !== lastScannedRef.current) {
            lastScannedRef.current = decodedText;
            lookupBarcode(decodedText);
            setTimeout(() => {
              lastScannedRef.current = '';
            }, 2500);
          }
        },
        () => {}
      );
      setScanning(true);
    } catch (err) {
      setCameraError(
        err?.message || 'Camera access unavailable or denied. You can still use a USB barcode scanner or enter a barcode manually.'
      );
      setScanning(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    lookupBarcode(barcodeInput);
  };

  const handleStockUpdate = async () => {
    if (!result?.medicine) return;
    setUpdating(true);
    try {
      const res = await api.post(`/medicines/${result.medicine.id}/adjust-stock`, {
        mode: adjustMode,
        quantity: Number(adjustQty) || 0,
        reason: adjustReason,
      });
      setResult({ found: true, medicine: res.medicine });
      showToast(`Stock updated! New quantity: ${res.medicine.quantity}`);
      refreshMeta();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Barcode Scanner"
        subtitle="Scan using device camera or USB barcode gun to look up medicines, register new items, or adjust stock"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Scanner Panel */}
        <div className="lg:col-span-6 space-y-5">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-tealcare-50 text-tealcare-600 flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Camera Barcode Reader</h3>
                  <p className="text-xs text-slate-500">Supports EAN-13, UPC, Code 128, and QR codes</p>
                </div>
              </div>
              {scanning ? (
                <button onClick={stopCamera} className="btn-danger text-xs py-2">
                  <CameraOff className="w-4 h-4" /> Stop Camera
                </button>
              ) : (
                <button onClick={startCamera} className="btn-primary text-xs py-2">
                  <Camera className="w-4 h-4" /> Start Camera
                </button>
              )}
            </div>

            <div className="relative rounded-2xl bg-slate-900 overflow-hidden min-h-[260px] flex items-center justify-center">
              <div id="pharmapal-qr-reader" className="w-full" />
              {!scanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 p-6 text-center bg-gradient-to-br from-slate-900 to-slate-800">
                  <ScanBarcode className="w-14 h-14 text-tealcare-400 mb-3 opacity-80" />
                  <p className="text-sm font-semibold text-white">Camera preview is paused</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Click &ldquo;Start Camera&rdquo; to scan with your webcam/phone, or scan directly into the field below with a USB scanner.
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            <form onSubmit={handleManualSubmit} className="mt-5 pt-4 border-t border-slate-100">
              <label className="label-text">USB Scanner / Manual Barcode Entry</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    autoFocus
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan or type barcode (e.g., 8901234560059)"
                    className="input-field pl-10 font-mono"
                  />
                </div>
                <button type="submit" className="btn-primary">
                  <Search className="w-4 h-4" /> Lookup
                </button>
              </div>
            </form>

            {/* Quick demo barcodes */}
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Quick Test Barcodes (click to simulate scan)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sampleMeds.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => lookupBarcode(m.barcode)}
                    className="text-[11px] font-mono bg-slate-100 hover:bg-pharma-50 hover:text-pharma-700 border border-slate-200 rounded-lg px-2 py-1 transition"
                    title={m.name}
                  >
                    {m.barcode}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => lookupBarcode('8909999888777')}
                  className="text-[11px] font-mono bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg px-2 py-1 transition"
                >
                  8909999888777 (new)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Scan Result & Stock Adjustment */}
        <div className="lg:col-span-6 space-y-5">
          {!result ? (
            <div className="card p-10 text-center">
              <div className="w-16 h-16 rounded-2xl bg-pharma-50 text-pharma-600 flex items-center justify-center mx-auto mb-4">
                <ScanBarcode className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Ready to scan</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                Scan any medicine barcode to instantly inspect batch info, expiry alerts, pricing, and update stock quantities.
              </p>
            </div>
          ) : result.found ? (
            <div className="card p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold mb-1">
                    <CheckCircle2 className="w-4 h-4" /> REGISTERED MEDICINE FOUND
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900">{result.medicine.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    Barcode: {result.medicine.barcode} · Batch: {result.medicine.batch_number}
                  </p>
                </div>
                <Badge className={expiryBadgeMeta(result.medicine).className}>
                  {expiryBadgeMeta(result.medicine).label}
                </Badge>
              </div>

              {result.medicine.expiry_status === 'expired' && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Expired Batch Alert:</strong> This medicine expired on {formatDate(result.medicine.expiry_date)} and is blocked from normal sales. Remove it from active shelves.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-400">Stock Qty</div>
                  <div className="text-2xl font-extrabold text-slate-900">{result.medicine.quantity}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-400">Sell Price</div>
                  <div className="text-lg font-extrabold text-pharma-700">{formatMoney(result.medicine.selling_price, currency)}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-400">Category</div>
                  <div className="text-sm font-bold text-slate-800 mt-1 truncate">{result.medicine.category}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-400">Expiry</div>
                  <div className="text-sm font-bold text-slate-800 mt-1">{formatDate(result.medicine.expiry_date)}</div>
                </div>
              </div>

              {/* Barcode Stock Adjustment Form */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h4 className="text-sm font-bold text-slate-900">Quick Stock Update</h4>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'add', label: 'Receive (+)', icon: Plus },
                    { id: 'subtract', label: 'Deduct (−)', icon: Minus },
                    { id: 'set', label: 'Set Exact', icon: PackagePlus },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAdjustMode(id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition ${
                        adjustMode === id
                          ? 'bg-pharma-600 text-white border-pharma-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="label-text">Quantity</label>
                    <input
                      type="number"
                      min="0"
                      className="input-field"
                      value={adjustQty}
                      onChange={(e) => setAdjustQty(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label-text">Reason</label>
                    <input
                      type="text"
                      className="input-field"
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                      placeholder="e.g., Supplier delivery, damaged unit"
                    />
                  </div>
                </div>
                <button disabled={updating} onClick={handleStockUpdate} className="btn-primary w-full">
                  {updating ? 'Updating stock...' : 'Apply Barcode Stock Update'}
                </button>
              </div>
            </div>
          ) : (
            <div className="card p-8 text-center border-amber-200 bg-amber-50/30">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-3">
                <PackagePlus className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">Unregistered Barcode</h3>
              <p className="text-sm text-slate-600 mt-1">
                No medicine found matching <span className="font-mono font-bold text-slate-900">{result.barcode}</span>.
              </p>
              <button onClick={() => setAddModalOpen(true)} className="btn-primary mt-5">
                <Plus className="w-4 h-4" /> Register New Medicine with Barcode
              </button>
            </div>
          )}

          {/* Scan History */}
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-slate-400" />
              <h4 className="text-sm font-bold text-slate-900">Recent Scan History</h4>
            </div>
            {recentScans.length === 0 ? (
              <p className="text-xs text-slate-400">Scans from this session will appear here.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentScans.map((s) => (
                  <button
                    key={s.code}
                    onClick={() => lookupBarcode(s.code)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 rounded-lg px-2 transition"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-800">{s.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">{s.code}</div>
                    </div>
                    <div className="text-right">
                      <Badge className={s.found ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}>
                        {s.found ? 'Found' : 'New'}
                      </Badge>
                      <div className="text-[10px] text-slate-400 mt-0.5">{s.time}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <MedicineModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        initialBarcode={result?.barcode || ''}
        suppliers={suppliers}
        onSaved={(med) => {
          setResult({ found: true, medicine: med });
          refreshMeta();
        }}
      />
    </div>
  );
}
