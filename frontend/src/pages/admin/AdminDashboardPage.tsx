import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, Clock, Factory, Layers, Phone, PhoneCall, Printer } from 'lucide-react';
import { apiFetch, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { BottlePreview } from '../../components/BottlePreview';

interface RecentOrder {
  _id: string;
  orderNumber: string;
  status: string;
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

  const cards = [
    {
      label: 'New Review',
      badge: 'Action Needed',
      badgeClass: 'bg-orange-50 text-[#C45E08]',
      icon: Clock,
      iconBg: 'bg-orange-50 text-[#C45E08]',
      value: s?.awaitingReview ?? 0,
      unit: 'orders',
      to: '/admin/orders?status=RECEIVED',
    },
    {
      label: 'Confirmed',
      badge: 'Ready',
      badgeClass: 'bg-green-50 text-[#185A2A]',
      icon: CheckCircle2,
      iconBg: 'bg-[#EDF5EF] text-[#287A38]',
      value: s?.confirmed ?? 0,
      unit: 'orders',
      to: '/admin/orders?status=CONFIRMED',
    },
    {
      label: 'In Factory Plant',
      badge: 'Molding',
      badgeClass: 'bg-purple-50 text-purple-700',
      icon: Factory,
      iconBg: 'bg-purple-50 text-purple-700',
      value: (s?.releasedToProduction ?? 0) + (s?.inProduction ?? 0),
      unit: 'batches',
      to: '/admin/orders?status=RELEASED_TO_PRODUCTION',
    },
    {
      label: 'Total Pending Pieces',
      badge: 'Live Queue',
      badgeClass: 'bg-gray-100 text-gray-700',
      icon: Layers,
      iconBg: 'bg-gray-100 text-[#17212B]',
      value: (s?.pendingQuantitiesPieces ?? 0).toLocaleString('en-IN'),
      unit: 'pcs',
      to: '/admin/orders',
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

      {/* Visual 1-Click Action Queue */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#17212B]">Recent Orders — 1-Tap Actions</h2>
          <Link to="/admin/orders" className="text-xs font-bold text-[#287A38]">
            View All →
          </Link>
        </div>

        <div className="space-y-2.5">
          {(data?.recentActivity || []).map((o) => {
            const leadItem = o.items?.[0];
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
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E4E7EC] bg-[#EEF1F5]">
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
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#185A2A] tabular-nums">{o.orderNumber}</span>
                      <StatusBadge status={o.status} />
                      <StatusFlowGraphic status={o.status} />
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
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#287A38]" /> Call
                  </a>

                  {(o.status === 'RECEIVED' || o.status === 'UNDER_REVIEW') && (
                    <>
                      <button
                        type="button"
                        disabled={quickStatusMutation.isPending}
                        onClick={() => quickStatusMutation.mutate({ id: o._id, status: 'CONFIRMED', orderNumber: o.orderNumber })}
                        className="min-h-[38px] px-3 rounded-lg bg-[#287A38] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Confirm
                      </button>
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
                        className="min-h-[38px] px-3 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <Factory className="w-3.5 h-3.5" /> Confirm &amp; Release
                      </button>
                    </>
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
                      className="min-h-[38px] px-3 rounded-lg bg-purple-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Factory className="w-3.5 h-3.5" /> Release
                    </button>
                  )}

                  {o.status === 'READY' && (
                    <button
                      type="button"
                      disabled={quickStatusMutation.isPending}
                      onClick={() => quickStatusMutation.mutate({ id: o._id, status: 'COMPLETED', orderNumber: o.orderNumber })}
                      className="min-h-[38px] px-3 rounded-lg bg-green-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => printPdfUrl(`/api/v1/admin/orders/${o._id}/pdf?type=CONFIRMED_ORDER`)}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
