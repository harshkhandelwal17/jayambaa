import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, FileDown, Printer, RotateCcw, Share2 } from 'lucide-react';
import { apiFetch, apiUrl, formatINR, printPdfUrl } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { BottlePreview } from '../../components/BottlePreview';

const TIMELINE_STEPS = [
  { key: 'RECEIVED', label: 'Received' },
  { key: 'UNDER_REVIEW', label: 'Review' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'IN_PRODUCTION', label: 'Production' },
  { key: 'READY', label: 'Ready' },
  { key: 'COMPLETED', label: 'Completed' },
];

function getTimelineIndex(status: string): number {
  if (status === 'RELEASED_TO_PRODUCTION') return 3;
  return TIMELINE_STEPS.findIndex((s) => s.key === status);
}

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['customer-order', id],
    queryFn: () =>
      apiFetch<{
        order: {
          _id: string;
          orderNumber: string;
          status: string;
          createdAt: string;
          currentRevision: number;
          totalQuantityPieces: number;
          pricingModeSnapshot: string;
          totalAmountPaise: number;
          customerNote: string;
          cancellationReason?: string;
          items: Array<{
            lineId: string;
            productName: string;
            productSlug?: string;
            productImage?: string;
            capacityLabel: string;
            bodyColour: string;
            capRequired: boolean;
            capColourName?: string;
            capColourHex?: string;
            secondaryCapColourName?: string;
            capSplit?: Array<{ capColourName: string; capColourHex?: string; quantity: number }>;
            accessories: Array<{ label: string; quantity: number }>;
            quantityPieces: number;
            unitPricePaise?: number;
            packCount: number;
            piecesPerPack: number;
            lineTotalPaise: number;
          }>;
        };
      }>(`/orders/${id}`),
  });

  const repeatMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ warnings: unknown[] }>(`/orders/${id}/repeat`, {
        method: 'POST',
        body: JSON.stringify({ replaceBasket: true }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      navigate('/order', { state: { repeatWarnings: res.warnings } });
    },
  });

  if (isLoading) return <div className="p-6 text-center text-sm text-gray-500">Loading order...</div>;
  const order = data?.order;
  if (!order) return <div className="p-6 text-center text-sm text-red-600">Order not found.</div>;

  const activeStepIdx = getTimelineIndex(order.status);

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => navigate('/orders')} className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#185A2A]">
        <ArrowLeft className="w-4 h-4" /> Back to Previous Orders
      </button>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-[#17212B]">{order.orderNumber}</h1>
              <StatusBadge status={order.status} />
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {new Date(order.createdAt).toLocaleString('en-IN')} · Revision R{order.currentRevision}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => repeatMutation.mutate()}
              className="min-h-[44px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Repeat This Order
            </button>
            <a
              href={apiUrl(`/orders/${order._id}/pdf`)}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-[#E4E7EC] bg-white font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" /> PDF
            </a>
            <button
              type="button"
              onClick={() => printPdfUrl(`/api/v1/orders/${order._id}/pdf`)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E4E7EC] bg-white font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Amba Plastolite Order ${order.orderNumber} (${order.totalQuantityPieces} pcs, Status: ${order.status})`)}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-[#E4E7EC] bg-white font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4" /> Share
            </a>
          </div>
        </div>

        {/* Visual Order Progress Timeline */}
        {order.status === 'CANCELLED' ? (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold">
            Order Cancelled{order.cancellationReason ? `: ${order.cancellationReason}` : ''}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-[#E4E7EC]">
            {TIMELINE_STEPS.map((st, idx) => {
              const reached = activeStepIdx >= idx;
              return (
                <div key={st.key} className="flex items-center gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      reached ? 'bg-[#287A38] text-white' : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    {reached ? <Check className="w-3 h-3" /> : idx + 1}
                  </span>
                  <span className={`text-xs font-semibold truncate ${reached ? 'text-[#17212B]' : 'text-gray-400'}`}>
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl divide-y divide-[#E4E7EC]">
        {order.items.map((item) => (
          <div key={item.lineId} className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                <BottlePreview
                  imageUrl={item.productImage}
                  productName={item.productName}
                  slug={item.productSlug}
                  bodyColour={item.bodyColour}
                  capColourHex={item.capColourHex || '#287A38'}
                  capRequired={item.capRequired}
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#17212B] truncate">{item.productName}</h3>
                <p className="text-xs text-gray-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#185A2A]">{item.capacityLabel}</span>
                  <span>· {item.bodyColour} ·</span>
                  {item.capRequired ? (
                    item.capSplit && item.capSplit.length > 1 ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {item.capSplit.map((cs, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1">
                            {cs.capColourHex && (
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20"
                                style={{ backgroundColor: cs.capColourHex }}
                              />
                            )}
                            <span>
                              {cs.capColourName} ({cs.quantity})
                            </span>
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        {item.capColourHex && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: item.capColourHex }}
                          />
                        )}
                        Cap: {item.capColourName || 'Standard'}
                        {item.secondaryCapColourName ? ` / 2nd: ${item.secondaryCapColourName}` : ''}
                      </span>
                    )
                  ) : (
                    <span>Without Cap</span>
                  )}
                </p>
                {item.accessories.length > 0 && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    Accessories: {item.accessories.map((a) => `${a.label} (${a.quantity})`).join(', ')}
                  </p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="block text-sm sm:text-base font-extrabold text-[#185A2A] tabular-nums">
                {item.quantityPieces.toLocaleString('en-IN')} pcs
              </span>
              <span className="block text-[11px] text-gray-500 tabular-nums">
                {item.packCount} × {item.piecesPerPack}
              </span>
              {order.pricingModeSnapshot !== 'HIDDEN' && item.lineTotalPaise > 0 && (
                <div className="mt-0.5">
                  <span className="block text-xs font-bold text-[#17212B] tabular-nums">{formatINR(item.lineTotalPaise)}</span>
                  <span className="block text-[10px] text-gray-500 tabular-nums">{formatINR(item.unitPricePaise)} / pc</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
