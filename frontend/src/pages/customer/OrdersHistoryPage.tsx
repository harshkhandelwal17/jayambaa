import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, RotateCcw, ChevronRight } from 'lucide-react';
import { apiFetch, apiUrl, formatINR } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { BottlePreview } from '../../components/BottlePreview';

interface CustomerOrderRow {
  _id: string;
  orderNumber: string;
  status: string;
  totalLines: number;
  totalQuantityPieces: number;
  pricingModeSnapshot: string;
  totalAmountPaise: number;
  createdAt: string;
  items?: Array<{
    productName: string;
    productSlug?: string;
    productImage?: string;
    capacityLabel: string;
    bodyColour: string;
    capColourName?: string;
    capColourHex?: string;
    capRequired: boolean;
  }>;
}

export const OrdersHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['customer-orders'],
    queryFn: () => apiFetch<{ orders: CustomerOrderRow[] }>('/orders'),
  });

  const repeatMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiFetch<{ warnings: unknown[] }>(`/orders/${orderId}/repeat`, {
        method: 'POST',
        body: JSON.stringify({ replaceBasket: true }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      navigate('/order', { state: { repeatWarnings: res.warnings } });
    },
  });

  const orders = data?.orders || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#17212B]">Previous Orders</h1>
        <Link to="/products" className="min-h-[44px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center">
          New Order
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center text-sm text-gray-600">
          You have not placed any orders yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((order) => {
            const lead = order.items?.[0];
            return (
              <div
                key={order._id}
                className="bg-white border border-[#E4E7EC] hover:border-[#287A38]/40 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <Link to={`/orders/${order._id}`} className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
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
                      <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-white">
                        {order.orderNumber.slice(-4)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-extrabold text-[#185A2A]">{order.orderNumber}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    {lead && (
                      <p className="text-xs font-bold text-[#17212B] truncate flex items-center gap-1.5">
                        {lead.capRequired && lead.capColourHex && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: lead.capColourHex }}
                          />
                        )}
                        <span className="truncate">
                          {lead.productName} · {lead.capacityLabel}
                          {order.totalLines > 1 ? ` (+${order.totalLines - 1})` : ''}
                        </span>
                      </p>
                    )}
                    <p className="text-xs text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} ·{' '}
                      <strong className="text-[#17212B]">{order.totalQuantityPieces.toLocaleString('en-IN')} pcs</strong>
                      {order.pricingModeSnapshot !== 'HIDDEN' && ` · ${formatINR(order.totalAmountPaise)}`}
                    </p>
                    <div className="pt-0.5">
                      <StatusFlowGraphic status={order.status} showLabels={true} />
                    </div>
                  </div>
                </Link>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={repeatMutation.isPending}
                    onClick={() => repeatMutation.mutate(order._id)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#EDF5EF] text-[#185A2A] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Repeat Order
                  </button>
                  <a
                    href={apiUrl(`/orders/${order._id}/pdf`)}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] bg-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FileDown className="w-4 h-4" />
                    PDF
                  </a>
                  <Link
                    to={`/orders/${order._id}`}
                    className="min-h-[42px] px-2.5 rounded-xl border border-[#E4E7EC] bg-white inline-flex items-center"
                    aria-label="View order"
                  >
                    <ChevronRight className="w-4 h-4" />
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
