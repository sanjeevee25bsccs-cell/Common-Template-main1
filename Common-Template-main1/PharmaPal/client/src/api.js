const DEFAULT_MOBILE_SERVER = 'http://10.168.21.101:5000';
const API_URL_STORAGE_KEY = 'pharmapal_api_url';

export function isNativePlatform() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
  );
}

export function getServerUrl() {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  }
  const envUrl = import.meta.env?.VITE_API_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (isNativePlatform()) return DEFAULT_MOBILE_SERVER;
  return '';
}

export function setServerUrl(url) {
  if (typeof window === 'undefined') return;
  const clean = String(url || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (clean) localStorage.setItem(API_URL_STORAGE_KEY, clean);
  else localStorage.removeItem(API_URL_STORAGE_KEY);
}

export function getApiBase() {
  const server = getServerUrl();
  return server ? `${server}/api` : '/api';
}

export function getToken() {
  return localStorage.getItem('pharmapal_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('pharmapal_token', token);
  else localStorage.removeItem('pharmapal_token');
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const base = getApiBase();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(`${base}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      isNativePlatform()
        ? `Cannot reach server at ${getServerUrl()}. Ensure the PharmaPal backend is running and your phone is on the same Wi-Fi.`
        : 'Cannot connect to PharmaPal backend server.'
    );
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (path) => apiRequest(path),
  post: (path, body) => apiRequest(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => apiRequest(path, { method: 'DELETE' }),
};
