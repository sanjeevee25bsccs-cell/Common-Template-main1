export function formatMoney(val, currency = '$') {
  const num = Number(val) || 0;
  return `${currency}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const clean = String(dateStr).replace(' ', 'T');
  const d = new Date(clean.length === 10 ? `${clean}T00:00:00` : clean);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const clean = String(dateStr).replace(' ', 'T');
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const MEDICINE_CATEGORIES = [
  'Analgesics',
  'Antibiotics',
  'Antidiabetics',
  'Antihistamines',
  'Cardiovascular',
  'Dermatology',
  'Gastrointestinal',
  'Pediatric',
  'Respiratory',
  'Vitamins & Supplements',
  'Other',
];

export function expiryBadgeMeta(med) {
  if (med.expiry_status === 'expired') {
    return {
      label: `Expired (${Math.abs(med.days_to_expiry)}d ago)`,
      short: 'Expired',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
      dot: 'bg-rose-500',
    };
  }
  if (med.expiry_bucket === '30_days') {
    return {
      label: `≤ 30d (${med.days_to_expiry}d left)`,
      short: `${med.days_to_expiry}d left`,
      className: 'bg-orange-50 text-orange-700 border-orange-200',
      dot: 'bg-orange-500',
    };
  }
  if (med.expiry_bucket === '60_days') {
    return {
      label: `≤ 60d (${med.days_to_expiry}d left)`,
      short: `${med.days_to_expiry}d left`,
      className: 'bg-amber-50 text-amber-700 border-amber-200',
      dot: 'bg-amber-500',
    };
  }
  if (med.expiry_bucket === '90_days') {
    return {
      label: `≤ 90d (${med.days_to_expiry}d left)`,
      short: `${med.days_to_expiry}d left`,
      className: 'bg-sky-50 text-sky-700 border-sky-200',
      dot: 'bg-sky-500',
    };
  }
  return {
    label: `Safe (${med.days_to_expiry}d)`,
    short: 'Safe',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  };
}

export function stockBadgeMeta(med) {
  if (med.quantity === 0) {
    return { label: 'Out of stock', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (med.quantity <= med.min_stock_level) {
    return { label: 'Low stock', className: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  return { label: 'In stock', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
}
