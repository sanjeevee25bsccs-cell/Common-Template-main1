import React, { useState } from 'react';
import { NavLink, useNavigate, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Pill,
  ScanBarcode,
  CalendarClock,
  RefreshCw,
  ShoppingCart,
  Truck,
  BarChart3,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Medicine Inventory', icon: Pill },
  { to: '/scanner', label: 'Barcode Scanner', icon: ScanBarcode },
  { to: '/expiry', label: 'Expiry Management', icon: CalendarClock },
  { to: '/reorder', label: 'Reorder Suggestions', icon: RefreshCw },
  { to: '/sales', label: 'Sales Management', icon: ShoppingCart },
  { to: '/suppliers', label: 'Supplier Management', icon: Truck },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: true },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, settings, unreadCount, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const navigate = useNavigate();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (globalSearch.trim()) {
      navigate(`/inventory?search=${encodeURIComponent(globalSearch.trim())}`);
      setGlobalSearch('');
    }
  };

  const renderNav = (onClickItem) => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {NAV_ITEMS.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onClickItem}
          className={({ isActive }) =>
            `group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              isActive
                ? 'bg-gradient-to-r from-pharma-600 to-tealcare-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-pharma-600'}`} />
              <span className="flex-1 truncate">{label}</span>
              {badge && unreadCount > 0 && (
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'
                  }`}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  const brandHeader = (
    <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-100">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pharma-600 to-tealcare-500 flex items-center justify-center shadow-md shadow-pharma-500/20">
        <ShieldCheck className="w-5 h-5 text-white" />
      </div>
      <div className="min-w-0">
        <div className="text-lg font-extrabold tracking-tight bg-gradient-to-r from-pharma-700 to-tealcare-600 bg-clip-text text-transparent">
          PharmaPal
        </div>
        <div className="text-[11px] font-medium text-slate-400 truncate">
          {settings?.pharmacy_name || 'Smart Pharmacy System'}
        </div>
      </div>
    </div>
  );

  const userFooter = (
    <div className="p-3 border-t border-slate-100">
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-100">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pharma-600 to-tealcare-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
          {(user?.name || 'U').charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-slate-900 truncate">{user?.name}</div>
          <div className="text-[11px] text-tealcare-700 font-semibold capitalize">{user?.role}</div>
        </div>
        <button
          onClick={logout}
          title="Sign out"
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        {brandHeader}
        {renderNav()}
        {userFooter}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-2xl">
            <button
              onClick={() => setSidebarOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {brandHeader}
            {renderNav(() => setSidebarOpen(false))}
            {userFooter}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearchSubmit} className="relative max-w-md w-full hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search medicine name, barcode, or batch..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/80 text-sm focus:bg-white focus:border-pharma-500 focus:outline-none focus:ring-2 focus:ring-pharma-500/15 transition"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/scanner')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-tealcare-50 text-tealcare-700 border border-tealcare-200 px-3 py-1.5 text-xs font-semibold hover:bg-tealcare-100 transition"
            >
              <ScanBarcode className="w-4 h-4" />
              Scan Barcode
            </button>
            <button
              onClick={() => navigate('/sales')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-pharma-50 text-pharma-700 border border-pharma-200 px-3 py-1.5 text-xs font-semibold hover:bg-pharma-100 transition"
            >
              <ShoppingCart className="w-4 h-4" />
              New Sale
            </button>
            <button
              onClick={() => navigate('/notifications')}
              className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
