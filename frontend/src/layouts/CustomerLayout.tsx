import React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, ShoppingBag, User, Globe, LayoutGrid, ClipboardList, X, Phone } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { AppLogo } from '../components/AppLogo';
import { NotificationBell } from '../components/NotificationBell';
import { apiFetch } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { translations } from '../i18n/translations';

export const CustomerLayout: React.FC = () => {
  const { user, lang, setLang, catalogueSearch, setCatalogueSearch } = useAppStore();
  const t = translations[lang];
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  React.useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null && qParam !== catalogueSearch) {
      setCatalogueSearch(qParam);
    }
  }, [searchParams]);

  const { data: draftData } = useQuery({
    queryKey: ['draft'],
    queryFn: () => apiFetch<{ draft: { items: unknown[] } }>('/draft'),
  });

  const basketCount = draftData?.draft?.items?.length || 0;

  // Hide mobile bottom tab bar on screens that have their own sticky bottom CTA
  const hasStickyBottomBar =
    location.pathname.startsWith('/products/') || location.pathname === '/order';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.pathname !== '/products') {
      navigate('/products');
    }
  };

  const clearSearch = () => {
    setCatalogueSearch('');
    if (location.pathname === '/products' && searchParams.get('q')) {
      navigate('/products', { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA]">
      <header className="sticky top-0 z-30 bg-white border-b border-[#E4E7EC] shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 lg:px-8 py-2.5 flex items-center gap-2 sm:gap-4">
          <Link to="/products" aria-label="Home" className="min-w-0 shrink">
            <AppLogo compact={false} />
          </Link>

          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={catalogueSearch}
              onChange={(e) => {
                setCatalogueSearch(e.target.value);
                if (location.pathname !== '/products') {
                  navigate('/products');
                }
              }}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-sm focus:bg-white focus:outline-none focus:border-[#287A38] transition-colors"
            />
            {catalogueSearch && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {user?.customer?.companyName && (
              <span className="hidden xl:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold max-w-[200px] truncate">
                {user.customer.companyName}
              </span>
            )}

            <Link
              to="/orders"
              className={`hidden sm:inline-flex min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-semibold items-center gap-1.5 transition-colors ${
                location.pathname.startsWith('/orders')
                  ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A]'
                  : 'border-[#E4E7EC] bg-white hover:bg-gray-50 text-gray-800'
              }`}
            >
              <ClipboardList className="w-4 h-4 text-[#287A38]" />
              <span>{t.ordersNav}</span>
            </Link>

            <NotificationBell role="CUSTOMER" />

            <a
              href="tel:+919826068066"
              className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#E4E7EC] bg-white hover:bg-[#EDF5EF] text-xs font-bold text-[#185A2A] flex items-center gap-1.5 transition-colors"
              aria-label={lang === 'hi' ? 'मदद के लिए कॉल करें' : 'Call Support'}
            >
              <Phone className="w-4 h-4 text-[#287A38]" />
              <span className="hidden sm:inline">{lang === 'hi' ? 'मदद' : 'Help'}</span>
            </a>

            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#E4E7EC] bg-white text-xs font-semibold text-gray-700 flex items-center gap-1.5 hover:bg-gray-50 transition-colors"
              aria-label={t.language}
            >
              <Globe className="w-4 h-4 text-[#287A38]" />
              <span>{lang === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            <Link
              to="/order"
              className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white font-bold text-sm flex items-center gap-2 transition-colors shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{t.orderBasket}</span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#F58220] text-white text-xs font-extrabold">
                {basketCount}
              </span>
            </Link>

            <Link
              to="/account"
              className="hidden sm:flex min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 text-gray-800 text-sm font-semibold items-center gap-1.5 transition-colors"
              aria-label={t.account}
            >
              <User className="w-4 h-4 text-[#185A2A]" />
              <span>{t.account}</span>
            </Link>
          </div>
        </div>

        {/* Mobile search bar */}
        <div className="md:hidden px-3 pb-2.5">
          <form onSubmit={handleSearch} className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={catalogueSearch}
              onChange={(e) => {
                setCatalogueSearch(e.target.value);
                if (location.pathname !== '/products') {
                  navigate('/products');
                }
              }}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-sm focus:bg-white focus:outline-none focus:border-[#287A38]"
            />
            {catalogueSearch && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>
      </header>

      <main className={`flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 lg:py-6 ${hasStickyBottomBar ? '' : 'pb-20 sm:pb-8'}`}>
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation for quick one-thumb switching */}
      {!hasStickyBottomBar && (
        <nav className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#E4E7EC] grid grid-cols-4 pb-safe shadow-lg">
          <NavLink
            to="/products"
            className={({ isActive }) =>
              `min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#287A38]' : 'text-gray-500'
              }`
            }
          >
            <LayoutGrid className="w-5 h-5" />
            <span>{t.catalogueNav}</span>
          </NavLink>
          <NavLink
            to="/order"
            className={({ isActive }) =>
              `relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#287A38]' : 'text-gray-500'
              }`
            }
          >
            <ShoppingBag className="w-5 h-5" />
            <span>{t.orderBasket.split(' ')[0]}</span>
            {basketCount > 0 && (
              <span className="absolute top-1.5 right-5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F58220] text-white text-[10px] font-bold flex items-center justify-center">
                {basketCount}
              </span>
            )}
          </NavLink>
          <NavLink
            to="/orders"
            className={({ isActive }) =>
              `min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#287A38]' : 'text-gray-500'
              }`
            }
          >
            <ClipboardList className="w-5 h-5" />
            <span>{t.ordersNav}</span>
          </NavLink>
          <NavLink
            to="/account"
            className={({ isActive }) =>
              `min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                isActive ? 'text-[#287A38]' : 'text-gray-500'
              }`
            }
          >
            <User className="w-5 h-5" />
            <span>{t.account}</span>
          </NavLink>
        </nav>
      )}
    </div>
  );
};
