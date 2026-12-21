import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  PhoneCall,
  Users,
  Package,
  FolderTree,
  Sliders,
  Factory,
  BarChart3,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  Search,
  CheckCheck,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLogo } from '../components/AppLogo';
import { apiFetch } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

const PRIMARY_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Orders Queue', icon: ClipboardList },
  { to: '/admin/orders/new', label: 'Phone Order', icon: PhoneCall },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/production', label: 'Production', icon: Factory },
];

const SETUP_NAV = [
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/accessories', label: 'Caps & Acc.', icon: Sliders },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/staff', label: 'Staff', icon: UserCog },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

interface AdminNotificationRow {
  _id: string;
  title: string;
  message: string;
  orderId?: string;
  orderNumber?: string;
  isRead: boolean;
  createdAt: string;
}

export const AdminLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [topSearch, setTopSearch] = React.useState('');
  const { user, setUser } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: notifData } = useQuery({
    queryKey: ['admin-notifications'],
    queryFn: () => apiFetch<{ notifications: AdminNotificationRow[] }>('/admin/notifications'),
    refetchInterval: 30000,
  });

  const markReadMutation = useMutation({
    mutationFn: () => apiFetch('/admin/notifications/read-all', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });

  const notifications = notifData?.notifications || [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleTopSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = topSearch.trim();
    navigate(q ? `/admin/orders?search=${encodeURIComponent(q)}` : '/admin/orders');
  };

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  const renderLinks = (closeMenu?: () => void) => (
    <>
      <div className="space-y-1">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin/orders'}
              onClick={closeMenu}
              className={({ isActive }) =>
                `min-h-[42px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold transition-colors ${
                  isActive ? 'bg-[#287A38] text-white' : 'text-[#17212B] hover:bg-gray-100'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="pt-3 mt-3 border-t border-[#E4E7EC] space-y-1">
        <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">Manage</p>
        {SETUP_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={closeMenu}
              className={({ isActive }) =>
                `min-h-[38px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                  isActive ? 'bg-[#EDF5EF] text-[#185A2A]' : 'text-gray-600 hover:bg-gray-50'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA]">
      <aside className="hidden lg:flex lg:flex-col w-56 bg-white border-r border-[#E4E7EC] shrink-0">
        <div className="p-4 border-b border-[#E4E7EC]">
          <Link to="/admin/dashboard">
            <AppLogo />
          </Link>
        </div>
        <nav className="flex-1 p-3 overflow-y-auto">{renderLinks()}</nav>
        <div className="p-3 border-t border-[#E4E7EC]">
          <p className="text-xs font-bold text-[#17212B] truncate px-2 mb-2">{user?.name}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[40px] px-3 rounded-xl border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Stitch Top Utility Bar */}
        <header className="hidden lg:flex sticky top-0 z-30 bg-white border-b border-[#E4E7EC] px-5 py-2.5 items-center justify-between gap-4">
          <form onSubmit={handleTopSearch} className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={topSearch}
              onChange={(e) => setTopSearch(e.target.value)}
              placeholder="Quick find order #, company, mobile..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] focus:bg-white text-sm focus:outline-none focus:border-[#287A38]"
            />
          </form>

          <div className="flex items-center gap-2.5 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative w-10 h-10 rounded-xl border border-[#E4E7EC] hover:bg-gray-50 flex items-center justify-center"
            >
              <Bell className="w-4 h-4 text-[#17212B]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F58220] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <Link
              to="/admin/orders/new"
              className="min-h-[40px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <PhoneCall className="w-3.5 h-3.5" /> + New Phone Order
            </Link>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 bg-white border border-[#E4E7EC] rounded-2xl shadow-lg z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[#E4E7EC] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#17212B]">Alerts ({unreadCount} unread)</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markReadMutation.mutate()}
                      className="text-[11px] font-bold text-[#287A38] inline-flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E7EC]">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-gray-500 text-center">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <button
                        key={n._id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          if (n.orderId) navigate(`/admin/orders/${n.orderId}`);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 hover:bg-gray-50 space-y-0.5 ${
                          !n.isRead ? 'bg-orange-50/50' : ''
                        }`}
                      >
                        <p className="text-xs font-bold text-[#17212B] truncate">{n.title}</p>
                        <p className="text-[11px] text-gray-600 line-clamp-2">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-[#E4E7EC] px-2.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 shrink">
            <AppLogo compact />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Mobile alerts"
              className="relative w-10 h-10 rounded-xl border border-[#E4E7EC] flex items-center justify-center"
            >
              <Bell className="w-4 h-4 text-[#17212B]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F58220] text-white text-[9px] font-extrabold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <Link
              to="/admin/orders/new"
              className="min-h-[40px] px-3 rounded-xl bg-[#F58220] text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <PhoneCall className="w-3.5 h-3.5" /> + Order
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E4E7EC] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-64 bg-white h-full border-r border-[#E4E7EC] flex flex-col p-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#E4E7EC]">
                <AppLogo compact />
                <button type="button" onClick={() => setSidebarOpen(false)} className="min-w-[40px] min-h-[40px] flex items-center justify-center">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 py-3 overflow-y-auto">{renderLinks(() => setSidebarOpen(false))}</nav>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[42px] px-3 rounded-xl border border-red-200 text-red-700 text-sm font-bold flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" /> Logout
              </button>
            </div>
            <div className="flex-1 bg-black/40" onClick={() => setSidebarOpen(false)} />
          </div>
        )}

        <main className="flex-1 p-3 sm:p-5 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
