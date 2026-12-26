export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(days, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDaysUntilExpiry(expiryDateStr) {
  if (!expiryDateStr) return 9999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = expiryDateStr.slice(0, 10).split('-').map(Number);
  const exp = new Date(y, (m || 1) - 1, d || 1);
  return Math.round((exp - today) / (1000 * 60 * 60 * 24));
}

export function classifyExpiry(expiryDateStr, thresholds = { critical: 30, warning: 60, near: 90 }) {
  const days = getDaysUntilExpiry(expiryDateStr);
  if (days < 0) {
    return { status: 'expired', bucket: 'expired', daysLeft: days };
  }
  if (days <= thresholds.critical) {
    return { status: 'near_expiry', bucket: '30_days', daysLeft: days };
  }
  if (days <= thresholds.warning) {
    return { status: 'near_expiry', bucket: '60_days', daysLeft: days };
  }
  if (days <= thresholds.near) {
    return { status: 'near_expiry', bucket: '90_days', daysLeft: days };
  }
  return { status: 'safe', bucket: 'safe', daysLeft: days };
}

export function enrichMedicine(med, thresholds) {
  const expiry = classifyExpiry(med.expiry_date, thresholds);
  const isLowStock = med.quantity <= med.min_stock_level && expiry.status !== 'expired';
  const isOutOfStock = med.quantity === 0;
  const suggestedReorderQty =
    med.quantity <= med.min_stock_level
      ? Math.max(med.target_stock_level - med.quantity, med.min_stock_level)
      : 0;
  const marginPerUnit = Number((med.selling_price - med.purchase_price).toFixed(2));
  const stockValueCost = Number((med.quantity * med.purchase_price).toFixed(2));
  const stockValueRetail = Number((med.quantity * med.selling_price).toFixed(2));

  return {
    ...med,
    days_to_expiry: expiry.daysLeft,
    expiry_status: expiry.status,
    expiry_bucket: expiry.bucket,
    is_low_stock: isLowStock,
    is_out_of_stock: isOutOfStock,
    suggested_reorder_qty: suggestedReorderQty,
    margin_per_unit: marginPerUnit,
    stock_value_cost: stockValueCost,
    stock_value_retail: stockValueRetail,
  };
}

export function parseThresholds(settings) {
  return {
    critical: Number(settings.critical_expiry_days) || 30,
    warning: Number(settings.warning_expiry_days) || 60,
    near: Number(settings.near_expiry_days) || 90,
  };
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}
