import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiFetch } from './lib/api';
import { AuthUser, useAppStore } from './store/useAppStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CustomerLayout } from './layouts/CustomerLayout';
import { AdminLayout } from './layouts/AdminLayout';
import { ProductionLayout } from './layouts/ProductionLayout';
import { LoginPage } from './pages/LoginPage';

import { CataloguePage } from './pages/customer/CataloguePage';
import { ProductConfigPage } from './pages/customer/ProductConfigPage';
import { OrderReviewPage } from './pages/customer/OrderReviewPage';

// Named dynamic loaders so we can preload role modules silently with zero click lag
const loadOrdersHistory = () => import('./pages/customer/OrdersHistoryPage');
const loadOrderDetail = () => import('./pages/customer/OrderDetailPage');
const loadAccount = () => import('./pages/customer/AccountPage');

const loadAdminDashboard = () => import('./pages/admin/AdminDashboardPage');
const loadAdminOrders = () => import('./pages/admin/AdminOrdersPage');
const loadAdminNewOrder = () => import('./pages/admin/AdminNewTelephoneOrderPage');
const loadAdminOrderDetail = () => import('./pages/admin/AdminOrderDetailPage');
const loadAdminCustomers = () => import('./pages/admin/AdminCustomersPage');
const loadAdminProducts = () => import('./pages/admin/AdminProductsPage');
const loadAdminMeta = () => import('./pages/admin/AdminMetaPages');

const loadProductionOrders = () => import('./pages/production/ProductionOrdersPage');
const loadProductionOrderDetail = () => import('./pages/production/ProductionOrderDetailPage');

const OrdersHistoryPage = React.lazy(() => loadOrdersHistory().then((m) => ({ default: m.OrdersHistoryPage })));
const OrderDetailPage = React.lazy(() => loadOrderDetail().then((m) => ({ default: m.OrderDetailPage })));
const AccountPage = React.lazy(() => loadAccount().then((m) => ({ default: m.AccountPage })));

const AdminDashboardPage = React.lazy(() => loadAdminDashboard().then((m) => ({ default: m.AdminDashboardPage })));
const AdminOrdersPage = React.lazy(() => loadAdminOrders().then((m) => ({ default: m.AdminOrdersPage })));
const AdminNewTelephoneOrderPage = React.lazy(() =>
  loadAdminNewOrder().then((m) => ({ default: m.AdminNewTelephoneOrderPage }))
);
const AdminOrderDetailPage = React.lazy(() => loadAdminOrderDetail().then((m) => ({ default: m.AdminOrderDetailPage })));
const AdminCustomersPage = React.lazy(() => loadAdminCustomers().then((m) => ({ default: m.AdminCustomersPage })));
const AdminProductsPage = React.lazy(() => loadAdminProducts().then((m) => ({ default: m.AdminProductsPage })));
const AdminCategoriesPage = React.lazy(() => loadAdminMeta().then((m) => ({ default: m.AdminCategoriesPage })));
const AdminAccessoriesPage = React.lazy(() => loadAdminMeta().then((m) => ({ default: m.AdminAccessoriesPage })));
const AdminReportsPage = React.lazy(() => loadAdminMeta().then((m) => ({ default: m.AdminReportsPage })));
const AdminStaffPage = React.lazy(() => loadAdminMeta().then((m) => ({ default: m.AdminStaffPage })));
const AdminSettingsPage = React.lazy(() => loadAdminMeta().then((m) => ({ default: m.AdminSettingsPage })));

const ProductionOrdersPage = React.lazy(() => loadProductionOrders().then((m) => ({ default: m.ProductionOrdersPage })));
const ProductionOrderDetailPage = React.lazy(() =>
  loadProductionOrderDetail().then((m) => ({ default: m.ProductionOrderDetailPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5 * 60 * 1000,
      gcTime: 20 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

// Hydrate catalogue cache from sessionStorage on reload so products appear in 0ms,
// but mark updatedAt: 0 so React Query immediately refreshes from the server in the background.
try {
  const cached = sessionStorage.getItem('apl_cat_cache');
  if (cached) {
    const parsed = JSON.parse(cached) as { categories?: unknown; products?: unknown };
    if (parsed.categories) queryClient.setQueryData(['categories'], parsed.categories, { updatedAt: 0 });
    if (parsed.products) queryClient.setQueryData(['products-all'], parsed.products, { updatedAt: 0 });
  }
} catch {}

function saveCatalogueCache(patch: { categories?: unknown; products?: unknown }) {
  try {
    const prev = JSON.parse(sessionStorage.getItem('apl_cat_cache') || '{}');
    sessionStorage.setItem('apl_cat_cache', JSON.stringify({ ...prev, ...patch }));
  } catch {}
}

function preloadRoleAssets(role: AuthUser['role']) {
  if (role === 'CUSTOMER') {
    loadOrdersHistory();
    loadOrderDetail();
    loadAccount();
    queryClient.prefetchQuery({
      queryKey: ['categories'],
      queryFn: async () => {
        const res = await apiFetch('/catalogue/categories');
        saveCatalogueCache({ categories: res });
        return res;
      },
    });
    queryClient.prefetchQuery({
      queryKey: ['products-all'],
      queryFn: async () => {
        const res = await apiFetch('/catalogue/products');
        saveCatalogueCache({ products: res });
        return res;
      },
    });
    queryClient.prefetchQuery({ queryKey: ['draft'], queryFn: () => apiFetch('/draft') });
    queryClient.prefetchQuery({ queryKey: ['customer-orders'], queryFn: () => apiFetch('/orders') });
  } else if (role === 'ADMIN') {
    loadAdminDashboard();
    loadAdminOrders();
    loadAdminOrderDetail();
    loadAdminNewOrder();
    loadAdminCustomers();
    loadAdminProducts();
    loadAdminMeta();
    loadProductionOrders();
    queryClient.prefetchQuery({ queryKey: ['admin-dashboard'], queryFn: () => apiFetch('/admin/dashboard') });
    queryClient.prefetchQuery({
      queryKey: ['admin-orders', 'ACTIVE', '', 'stage', false],
      queryFn: () => apiFetch('/admin/orders?status=ACTIVE&sort=stage'),
    });
    queryClient.prefetchQuery({ queryKey: ['admin-products-all'], queryFn: () => apiFetch('/admin/products') });
    queryClient.prefetchQuery({ queryKey: ['admin-cap-colours-all'], queryFn: () => apiFetch('/admin/cap-colours') });
  } else if (role === 'PRODUCTION') {
    loadProductionOrders();
    loadProductionOrderDetail();
    queryClient.prefetchQuery({ queryKey: ['production-jobs'], queryFn: () => apiFetch('/production/jobs') });
  }
}

const AuthBootstrap: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authChecked, user, setUser, setAuthChecked } = useAppStore();

  React.useEffect(() => {
    let active = true;
    apiFetch<{
      config: {
        branding?: { primary?: string; primaryDark?: string; accent?: string; background?: string; surface?: string; text?: string; border?: string };
      };
    }>('/catalogue/public-config', { skipRefresh: true })
      .then((res) => {
        const b = res.config?.branding;
        if (active && b) {
          const root = document.documentElement.style;
          if (b.primary) root.setProperty('--brand-primary', b.primary);
          if (b.primaryDark) root.setProperty('--brand-primary-dark', b.primaryDark);
          if (b.accent) root.setProperty('--brand-accent', b.accent);
          if (b.background) root.setProperty('--brand-bg', b.background);
          if (b.surface) root.setProperty('--brand-surface', b.surface);
          if (b.text) root.setProperty('--brand-text', b.text);
          if (b.border) root.setProperty('--brand-border', b.border);
        }
      })
      .catch(() => undefined);

    apiFetch<{ user: AuthUser }>('/auth/me')
      .then((res) => {
        if (active) {
          setUser(res.user);
          preloadRoleAssets(res.user.role);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [setUser, setAuthChecked]);

  // Also preload right after explicit login
  React.useEffect(() => {
    if (user?.role) {
      preloadRoleAssets(user.role);
    }
  }, [user?.role]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F8FA] gap-2">
        <div className="w-8 h-8 rounded-full border-3 border-[#287A38]/25 border-t-[#287A38] animate-spin" />
        <span className="text-xs font-bold text-[#185A2A]">Amba Plastolite</span>
      </div>
    );
  }
  return <>{children}</>;
};

const PageLoader: React.FC = () => (
  <div className="max-w-7xl mx-auto p-4 space-y-3 animate-pulse">
    <div className="h-8 bg-gray-200 rounded-xl w-48" />
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-24 bg-white border border-[#E4E7EC] rounded-2xl" />
      <div className="h-24 bg-white border border-[#E4E7EC] rounded-2xl" />
      <div className="h-24 bg-white border border-[#E4E7EC] rounded-2xl hidden lg:block" />
      <div className="h-24 bg-white border border-[#E4E7EC] rounded-2xl hidden lg:block" />
    </div>
    <div className="h-36 bg-white border border-[#E4E7EC] rounded-2xl" />
  </div>
);

const ProtectedRoute: React.FC<{ allowedRoles: Array<'CUSTOMER' | 'ADMIN' | 'PRODUCTION'>; children: React.ReactNode }> = ({
  allowedRoles,
  children,
}) => {
  const { user } = useAppStore();
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) {
    if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />;
    if (user.role === 'PRODUCTION') return <Navigate to="/production/orders" replace />;
    return <Navigate to="/products" replace />;
  }
  return <>{children}</>;
};

const HomeRedirect: React.FC = () => {
  const { user } = useAppStore();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />;
  if (user.role === 'PRODUCTION') return <Navigate to="/production/orders" replace />;
  return <Navigate to="/products" replace />;
};

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthBootstrap>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/" element={<HomeRedirect />} />

                {/* Customer Routes */}
                <Route
                  element={
                    <ProtectedRoute allowedRoles={['CUSTOMER']}>
                      <CustomerLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/products" element={<CataloguePage />} />
                  <Route path="/products/:slug" element={<ProductConfigPage />} />
                  <Route path="/order" element={<OrderReviewPage />} />
                  <Route path="/orders" element={<OrdersHistoryPage />} />
                  <Route path="/orders/:id" element={<OrderDetailPage />} />
                  <Route path="/account" element={<AccountPage />} />
                </Route>

                {/* Administrator Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['ADMIN']}>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="dashboard" element={<AdminDashboardPage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="orders/new" element={<AdminNewTelephoneOrderPage />} />
                  <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                  <Route path="customers" element={<AdminCustomersPage />} />
                  <Route path="products" element={<AdminProductsPage />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="accessories" element={<AdminAccessoriesPage />} />
                  <Route path="production" element={<ProductionOrdersPage />} />
                  <Route path="reports" element={<AdminReportsPage />} />
                  <Route path="staff" element={<AdminStaffPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>

                {/* Production Staff Routes */}
                <Route
                  path="/production"
                  element={
                    <ProtectedRoute allowedRoles={['PRODUCTION', 'ADMIN']}>
                      <ProductionLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="orders" element={<ProductionOrdersPage />} />
                  <Route path="orders/:id" element={<ProductionOrderDetailPage />} />
                </Route>

                <Route path="*" element={<HomeRedirect />} />
              </Routes>
            </Suspense>
          </AuthBootstrap>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
