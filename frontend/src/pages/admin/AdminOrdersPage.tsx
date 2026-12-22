import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, Eye, Factory, Phone, PhoneCall, Plus, Printer, Search } from 'lucide-react';
import { apiFetch, formatINR, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { BottlePreview } from '../../components/BottlePreview';

interface AdminOrderRow {
  _id: string;
  orderNumber: string;
  status: string;
  paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID';
  totalAmountPaise?: number;
  paidAmountPaise?: number;
  source?: 'CUSTOMER_WEB' | 'ADMIN_PHONE' | 'REPEAT_ORDER';
  totalLines: number;
  totalQuantityPieces: number;
  currentRevision: number;
  createdAt: string;
  customerSnapshot: { companyName: string; contactName: string; customerCode: string; mobile: string };
  items?: Array<{
    productName: string;
    productSlug: string;
    productImage?: string;
    capacityLabel: string;
    bodyColour: string;
    capColourName?: string;
    capColourHex?: string;
    capRequired: boolean;
    quantityPieces: number;
  }>;
}

const STATUS_TABS = [
  { key: 'ACTIVE', label: 'Active' },
  { key: 'RECEIVED', label: 'New' },
  { key: 'RELEASED_TO_PRODUCTION', label: 'In Plant' },
  { key: 'IN_PRODUCTION', label: 'Making' },
  { key: 'READY', label: 'Ready' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'ALL', label: 'All' },
];

export const AdminOrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = React.useState(searchParams.get('status') || 'ACTIVE');
  const [dueOnly, setDueOnly] = React.useState(searchParams.get('payment') === 'DUE');
  const [sortBy, setSortBy] = React.useState<'stage' | 'newest' | 'oldest'>('stage');
  const [search, setSearch] = React.useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = React.useState(search);
  const [toastMsg, setToastMsg] = React.useState('');

  React.useEffect(() => {
    setStatus(searchParams.get('status') || 'ACTIVE');
    const s = searchParams.get('search') || '';
    setSearch(s);
    setDebouncedSearch(s);
  }, [searchParams]);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-orders', status, debouncedSearch, sortBy, dueOnly],
    queryFn: () => {
      const p = new URLSearchParams();
      if (status !== 'ALL') p.set('status', status);
      if (dueOnly) p.set('paymentStatus', 'DUE');
      if (debouncedSearch.trim()) p.set('search', debouncedSearch.trim());
      p.set('sort', sortBy);
      return apiFetch<{ orders: AdminOrderRow[]; stageCounts?: Record<string, number> }>(`/admin/orders?${p.toString()}`);
    },
    placeholderData: keepPreviousData,
    refetchInterval: 30000,
  });

  const quickStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus, orderNumber, confirmAndRelease }: { id: string; nextStatus: string; orderNumber: string; confirmAndRelease?: boolean }) =>
      apiFetch(`/admin/orders/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus, confirmAndRelease }),
      }).then(() => ({ orderNumber, nextStatus })),
    onSuccess: ({ orderNumber, nextStatus }) => {
      setToastMsg(`${orderNumber} -> ${nextStatus.replace(/_/g, ' ')}`);
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
  });

  const quickPayMutation = useMutation({
    mutationFn: ({ id, orderNumber }: { id: string; orderNumber: string }) =>
      apiFetch(`/admin/orders/${id}/payment`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: 'PAID', paymentMode: 'CASH' }),
      }).then(() => orderNumber),
    onSuccess: (orderNumber) => {
      setToastMsg(`${orderNumber} marked Paid`);
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    },
  });

  const orders = data?.orders || [];
  const stageCounts = data?.stageCounts || {};

  const updateFilterUrl = (nextStatus: string, nextSearch: string) => {
    const p: Record<string, string> = {};
    if (nextStatus !== 'ACTIVE') p.status = nextStatus;
    if (nextSearch.trim()) p.search = nextSearch.trim();
    setSearchParams(p);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#17212B]">Orders Queue</h1>
          <p className="text-xs text-gray-500">{orders.length} order(s) shown</p>
        </div>
        <Link
          to="/admin/orders/new"
          className="min-h-[44px] px-4 rounded-xl bg-[#F58220] hover:bg-[#df7214] text-white font-bold text-sm inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> New Telephone Order
        </Link>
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

      {/* Search + Sort + Quick Status Pills */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                const v = e.target.value;
                setSearch(v);
                updateFilterUrl(status, v);
              }}
              placeholder="Search order #, company, customer code, product..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'stage' | 'newest' | 'oldest')}
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-xs font-bold text-[#17212B]"
          >
            <option value="stage">Sort: Stage Priority</option>
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
          </select>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_TABS.map((t) => {
            const active = status === t.key;
            const count = stageCounts[t.key];
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setStatus(t.key);
                  updateFilterUrl(t.key, search);
                }}
                className={`min-h-[36px] px-3 rounded-full text-xs font-bold shrink-0 border transition-colors ${
                  active
                    ? 'bg-[#287A38] text-white border-[#287A38]'
                    : t.key === 'COMPLETED'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:border-emerald-400'
                    : 'bg-[#F7F8FA] text-[#17212B] border-[#E4E7EC] hover:border-[#287A38]'
                }`}
              >
                {t.label}
                {typeof count === 'number' ? ` (${count})` : ''}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDueOnly((v) => !v)}
            className={`min-h-[36px] px-3 rounded-full text-xs font-bold shrink-0 border transition-colors ${
              dueOnly
                ? 'bg-[#C45E08] text-white border-[#C45E08]'
                : 'bg-orange-50 text-[#9A3412] border-orange-200 hover:border-orange-400'
            }`}
          >
            ₹ Khata Due Only
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm text-gray-600">No orders match your current filter.</p>
          {(status !== 'ACTIVE' || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setStatus('ACTIVE');
                setSearch('');
                setSearchParams({});
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[#EDF5EF] text-[#185A2A] text-xs font-bold"
            >
              Show Active Orders
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => {
            const lead = o.items?.[0];
            return (
              <div
                key={o._id}
                className="bg-white border border-[#E4E7EC] hover:border-[#287A38]/40 rounded-2xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors"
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
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden shrink-0 border border-[#E4E7EC] bg-[#EEF1F5]">
                    {lead ? (
                      <BottlePreview
                        imageUrl={lead.productImage}
                        productName={lead.productName}
                        slug={lead.productSlug}
                        bodyColour={lead.bodyColour}
                        capColourHex={lead.capColourHex || '#287A38'}
                        capRequired={lead.capRequired}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#185A2A]">
                        {o.orderNumber.slice(-4)}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#185A2A] tabular-nums">{o.orderNumber}</span>
                      <StatusBadge status={o.status} />
                      <StatusFlowGraphic status={o.status} />
                      {o.source === 'ADMIN_PHONE' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-orange-50 text-[#C45E08] text-[10px] font-bold">
                          <PhoneCall className="w-2.5 h-2.5" /> Phone
                        </span>
                      )}
                      {o.source === 'REPEAT_ORDER' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#185A2A] text-[10px] font-bold">
                          Repeat
                        </span>
                      )}
                      {o.status !== 'CANCELLED' && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                            o.paymentStatus === 'PAID'
                              ? 'bg-green-100 text-green-800'
                              : o.paymentStatus === 'PARTIAL'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-orange-100 text-[#9A3412]'
                          }`}
                        >
                          {o.paymentStatus === 'PAID'
                            ? `Paid · ${formatINR(o.totalAmountPaise || 0)}`
                            : `Udhar: ${formatINR(Math.max(0, (o.totalAmountPaise || 0) - (o.paidAmountPaise || 0)))}`}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-[#17212B] truncate mt-0.5">
                      {o.customerSnapshot.companyName}{' '}
                      <span className="text-xs font-normal text-gray-500">({o.customerSnapshot.customerCode})</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 mt-0.5">
                      {lead && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                          {lead.capRequired && lead.capColourHex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: lead.capColourHex }}
                            />
                          )}
                          <span className="truncate">
                            {lead.productName} · {lead.capacityLabel}
                            {lead.capRequired && lead.capColourName ? ` · ${lead.capColourName}` : ''}
                          </span>
                        </span>
                      )}
                      {o.totalLines > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-gray-700">
                          +{o.totalLines - 1} items
                        </span>
                      )}
                      <span className="font-extrabold text-[#17212B] tabular-nums">
                        {o.totalQuantityPieces.toLocaleString('en-IN')} pcs
                      </span>
                      <span className="text-[11px] text-gray-400">
                        {new Date(o.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </Link>

                {/* 1-Tap Operations */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={`tel:${o.customerSnapshot.mobile}`}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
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
                          nextStatus: 'RELEASED_TO_PRODUCTION',
                          orderNumber: o.orderNumber,
                          confirmAndRelease: true,
                        })
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Factory className="w-3.5 h-3.5" /> Confirm &amp; Send to Plant
                    </button>
                  )}

                  {o.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      disabled={quickStatusMutation.isPending}
                      onClick={() =>
                        quickStatusMutation.mutate({
                          id: o._id,
                          nextStatus: 'RELEASED_TO_PRODUCTION',
                          orderNumber: o.orderNumber,
                        })
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Factory className="w-3.5 h-3.5" /> Release
                    </button>
                  )}

                  {o.status === 'READY' && (
                    <button
                      type="button"
                      disabled={quickStatusMutation.isPending}
                      onClick={() =>
                        quickStatusMutation.mutate({ id: o._id, nextStatus: 'COMPLETED', orderNumber: o.orderNumber })
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-green-700 hover:bg-green-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => printPdfUrl(`/api/v1/admin/orders/${o._id}/pdf?type=CONFIRMED_ORDER`)}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>

                  {o.status !== 'CANCELLED' && o.paymentStatus !== 'PAID' && (
                    <button
                      type="button"
                      disabled={quickPayMutation.isPending}
                      onClick={() => quickPayMutation.mutate({ id: o._id, orderNumber: o.orderNumber })}
                      className="min-h-[38px] px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      ₹ Paid
                    </button>
                  )}

                  <Link
                    to={`/admin/orders/${o._id}`}
                    className="min-h-[38px] px-3 rounded-lg bg-[#287A38]/10 text-[#185A2A] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#287A38]/20"
                  >
                    <Eye className="w-3.5 h-3.5" /> View / Edit
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
