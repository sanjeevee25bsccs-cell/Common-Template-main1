import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import { LoadingState } from './components/UI';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import BarcodeScanner from './pages/BarcodeScanner';
import ExpiryManagement from './pages/ExpiryManagement';
import ReorderSuggestions from './pages/ReorderSuggestions';
import SalesManagement from './pages/SalesManagement';
import SupplierManagement from './pages/SupplierManagement';
import Reports from './pages/Reports';
import Notifications from './pages/Notifications';
import Settings from './pages/Settings';

function ProtectedApp() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb]">
        <LoadingState label="Starting PharmaPal..." />
      </div>
    );
  }
  if (!user) return <Login />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/scanner" element={<BarcodeScanner />} />
        <Route path="/expiry" element={<ExpiryManagement />} />
        <Route path="/reorder" element={<ReorderSuggestions />} />
        <Route path="/sales" element={<SalesManagement />} />
        <Route path="/suppliers" element={<SupplierManagement />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ProtectedApp />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
