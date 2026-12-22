import React from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Factory, LogOut } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AppLogo } from '../components/AppLogo';
import { NotificationBell } from '../components/NotificationBell';
import { apiFetch } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

export const ProductionLayout: React.FC = () => {
  const { user, setUser } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA]">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E4E7EC]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 shrink">
            <Link to="/production/orders" className="min-w-0 shrink">
              <span className="sm:hidden"><AppLogo compact /></span>
              <span className="hidden sm:inline"><AppLogo /></span>
            </Link>
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold">
              <Factory className="w-3.5 h-3.5" /> Production Panel
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NotificationBell role="PRODUCTION" />
            <span className="hidden sm:inline text-xs font-semibold text-gray-600">{user?.name}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3.5 rounded-xl border border-red-200 text-red-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4">
        <Outlet />
      </main>
    </div>
  );
};
