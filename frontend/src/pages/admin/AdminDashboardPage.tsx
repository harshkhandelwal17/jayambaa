import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Factory, IndianRupee, Layers, Phone, PhoneCall, Printer } from 'lucide-react';
import { apiFetch, formatINR, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { BottlePreview } from '../../components/BottlePreview';

interface RecentOrder {
  _id: string;
  orderNumber: string;
  status: string;
  paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID';
  totalAmountPaise?: number;
  paidAmountPaise?: number;
  totalQuantityPieces: number;
  totalLines: number;
  createdAt: string;
  customerSnapshot: { companyName: string; contactName: string; mobile: string };
  items: Array<{
    productName: string;
    productSlug: string;
    productImage?: string;
    capacityLabel: string;
    bodyColour: string;
    capColourHex?: string;
    capRequired: boolean;
  }>;
}

interface KhataCustomerRow {
  _id: string;
  customerCode: string;
  companyName: string;
  contactName: string;
  mobile: string;
  khataDuePaise?: number;
  totalPaidPaise?: number;
}

export const AdminDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [toastMsg, setToastMsg] = React.useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () =>
      apiFetch<{
        stats: {
          newToday: number;
          awaitingReview: number;
          confirmed: number;
          releasedToProduction: number;
          inProduction: number;
          completed: number;
          pendingQuantitiesPieces: number;
          pendingOrderCount: number;
        };
        recentActivity: RecentOrder[];
      }>('/admin/dashboard'),
    refetchInterval: 30000,
  });

  const { data: custData } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: () => apiFetch<{ customers: KhataCustomerRow[] }>('/admin/customers'),
    refetchInterval: 60000,
  });

  const quickStatusMutation = useMutation({
    mutationFn: ({ id, status, orderNumber, confirmAndRelease }: { id: string; status: string; orderNumber: string; confirmAndRelease?: boolean }) =>
      apiFetch(`/admin/orders/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, confirmAndRelease }),
      }).then(() => ({ orderNumber, status })),
    onSuccess: ({ orderNumber, status }) => {
      setToastMsg(`${orderNumber} -> ${status.replace(/_/g, ' ')}`);
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
  });

  const s = data?.stats;
  const dueCustomers = React.useMemo(
    () =>
      (custData?.customers || [])
        .filter((c) => (c.khataDuePaise || 0) > 0)
        .sort((a, b) => (b.khataDuePaise || 0) - (a.khataDuePaise || 0)),
    [custData]
  );
  const totalKhataDue = dueCustomers.reduce((sum, c) => sum + (c.khataDuePaise || 0), 0);

  const cards = [
    {
      label: 'New Orders',
      badge: 'Action Needed',
      badgeClass: 'bg-orange-50 text-[#C45E08]',
      icon: Clock,
      iconBg: 'bg-orange-50 text-[#C45E08]',
      value: s?.awaitingReview ?? 0,
      unit: 'orders',
      to: '/admin/orders?status=RECEIVED',
    },
    {
      label: 'In Plant',
      badge: 'Making',
      badgeClass: 'bg-purple-50 text-purple-700',
      icon: Factory,
      iconBg: 'bg-purple-50 text-purple-700',
      value: (s?.confirmed ?? 0) + (s?.releasedToProduction ?? 0) + (s?.inProduction ?? 0),
      unit: 'orders',
      to: '/admin/orders?status=RELEASED_TO_PRODUCTION',
    },
    {
      label: 'Pending Pieces',
      badge: 'To Make',
      badgeClass: 'bg-gray-100 text-gray-700',
      icon: Layers,
      iconBg: 'bg-gray-100 text-[#17212B]',
      value: (s?.pendingQuantitiesPieces ?? 0).toLocaleString('en-IN'),
      unit: 'pcs',
      to: '/admin/orders',
    },
    {
      label: 'Total Udhar (Khata)',
      badge: `${dueCustomers.length} parties`,
      badgeClass: totalKhataDue > 0 ? 'bg-red-50 text-red-700' : 'bg-[#EDF5EF] text-[#185A2A]',
      icon: IndianRupee,
      iconBg: totalKhataDue > 0 ? 'bg-red-50 text-red-700' : 'bg-[#EDF5EF] text-[#287A38]',
      value: formatINR(totalKhataDue),
      unit: '',
      to: '/admin/customers?khata=due',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#17212B]">Operations Overview</h1>
          <p className="text-xs text-gray-500">Visual 3D production & order queue</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/orders/new"
            className="min-h-[44px] px-4 rounded-xl bg-[#F58220] hover:bg-[#df7214] text-white font-bold text-sm inline-flex items-center gap-1.5"
          >
            <PhoneCall className="w-4 h-4" /> + Phone Order
          </Link>
          <Link
            to="/admin/orders"
            className="min-h-[44px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white font-bold text-sm inline-flex items-center"
          >
            Full Queue →
          </Link>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EDF5EF] border border-[#287A38] text-xs font-bold text-[#185A2A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toastMsg}
        </div>
      )}

      {quickStatusMutation.isError && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
          {(quickStatusMutation.error as Error).message}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.label}
                to={c.to}
                className="bg-white border border-[#E4E7EC] hover:border-[#287A38] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${c.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold text-gray-600 truncate">{c.label}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${c.badgeClass}`}>{c.badge}</span>
                </div>
                <div className="flex items-baseline gap-1.5 pl-1">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#17212B] tabular-nums">{c.value}</span>
                  <span className="text-xs font-medium text-gray-500">{c.unit}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Clean 2-Column Workspace: Orders + Kisse Kitna Udhar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Left: Recent Orders */}
        <div className="lg:col-span-2 bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#17212B]">Recent Orders</h2>
            <Link to="/admin/orders" className="text-xs font-bold text-[#287A38]">
              View All →
            </Link>
          </div>

          <div className="space-y-2.5">
            {(data?.recentActivity || []).slice(0, 7).map((o) => {
              const leadItem = o.items?.[0];
              const duePaise = Math.max(0, (o.totalAmountPaise || 0) - (o.paidAmountPaise || 0));
              return (
                <div
                  key={o._id}
                  className="p-3 rounded-xl border border-[#E4E7EC] hover:border-[#287A38]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <Link
                    to={`/admin/orders/${o._id}`}
                    onMouseEnter={() =>
                      queryClient.prefetchQuery({
                        queryKey: ['admin-order', o._id],
                        queryFn: () => apiFetch(`/admin/orders/${o._id}`),
                      })
                    }
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-[#E4E7EC] bg-[#EEF1F5]">
                      {leadItem && (
                        <BottlePreview
                          imageUrl={leadItem.productImage}
                          productName={leadItem.productName}
                          slug={leadItem.productSlug}
                          bodyColour={leadItem.bodyColour}
                          capColourHex={leadItem.capColourHex || '#287A38'}
                          capRequired={leadItem.capRequired}
                        />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#185A2A] tabular-nums">{o.orderNumber}</span>
                        <StatusBadge status={o.status} />
                        {o.status !== 'CANCELLED' && (o.totalAmountPaise || 0) > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                              o.paymentStatus === 'PAID'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-orange-100 text-[#9A3412]'
                            }`}
                          >
                            {o.paymentStatus === 'PAID'
                              ? `Paid ${formatINR(o.totalAmountPaise)}`
                              : `Udhar ${formatINR(duePaise)}`}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#17212B] truncate">
                        {o.customerSnapshot.companyName}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {leadItem ? `${leadItem.productName} (${leadItem.capacityLabel})` : ''}{' '}
                        {o.totalLines > 1 ? `+${o.totalLines - 1} more` : ''} ·{' '}
                        <strong className="text-[#17212B] tabular-nums">{o.totalQuantityPieces.toLocaleString('en-IN')} pcs</strong>
                      </p>
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${o.customerSnapshot.mobile}`}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#287A38]" /> Call
                    </a>

                    {(o.status === 'RECEIVED' || o.status === 'UNDER_REVIEW') && (
                      <button
                        type="button"
                        disabled={quickStatusMutation.isPending}
                        onClick={() =>
                          quickStatusMutation.mutate({
                            id: o._id,
                            status: 'RELEASED_TO_PRODUCTION',
                            orderNumber: o.orderNumber,
                            confirmAndRelease: true,
                          })
                        }
                        className="min-h-[36px] px-3 rounded-lg bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Factory className="w-3.5 h-3.5" /> Confirm &amp; Send
                      </button>
                    )}

                    {o.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        disabled={quickStatusMutation.isPending}
                        onClick={() =>
                          quickStatusMutation.mutate({
                            id: o._id,
                            status: 'RELEASED_TO_PRODUCTION',
                            orderNumber: o.orderNumber,
                          })
                        }
                        className="min-h-[36px] px-3 rounded-lg bg-purple-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Factory className="w-3.5 h-3.5" /> Release
                      </button>
                    )}

                    {o.status === 'READY' && (
                      <button
                        type="button"
                        disabled={quickStatusMutation.isPending}
                        onClick={() => quickStatusMutation.mutate({ id: o._id, status: 'COMPLETED', orderNumber: o.orderNumber })}
                        className="min-h-[36px] px-3 rounded-lg bg-green-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => printPdfUrl(`/api/v1/admin/orders/${o._id}/pdf?type=CONFIRMED_ORDER`)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Kisse Kitna Udhar (Khata Ledger) */}
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#17212B]">Kisse Kitna Udhar</h2>
              <p className="text-[11px] text-gray-500">Party-wise pending Khata</p>
            </div>
            <Link to="/admin/customers?khata=due" className="text-xs font-bold text-[#C45E08]">
              All Khata →
            </Link>
          </div>

          {dueCustomers.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#EDF5EF] text-center">
              <p className="text-xs font-bold text-[#185A2A]">Sabhi parties ka Khata clear hai!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {dueCustomers.slice(0, 8).map((c) => (
                <div
                  key={c._id}
                  className="p-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA]/60 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/orders?search=${encodeURIComponent(c.customerCode)}&payment=DUE`}
                      className="text-xs font-bold text-[#17212B] hover:text-[#287A38] block truncate"
                    >
                      {c.companyName}
                    </Link>
                    <p className="text-[11px] text-gray-500 truncate">
                      {c.contactName} · {c.mobile}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-[#C45E08] tabular-nums">
                        {formatINR(c.khataDuePaise)}
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/admin/customers?khata=due&collect=${c._id}`}
                          className="text-[10px] font-extrabold text-[#185A2A] hover:underline"
                        >
                          Collect ₹
                        </Link>
                        <Link
                          to={`/admin/orders?search=${encodeURIComponent(c.customerCode)}&payment=DUE`}
                          className="text-[10px] font-bold text-gray-500 hover:underline"
                        >
                          Orders
                        </Link>
                      </div>
                    </div>
                    <a
                      href={`tel:${c.mobile}`}
                      aria-label={`Call ${c.companyName}`}
                      className="w-8 h-8 rounded-lg border border-[#E4E7EC] bg-white flex items-center justify-center hover:bg-gray-50"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#287A38]" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
