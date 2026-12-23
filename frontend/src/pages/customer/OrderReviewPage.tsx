import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Copy, Edit3, Plus, Trash2, Bookmark, FileDown, AlertTriangle } from 'lucide-react';
import { apiFetch, apiUrl, formatINR } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { translations } from '../../i18n/translations';
import { AccessoryIcon, BottlePreview, PackCartonGraphic } from '../../components/BottlePreview';

interface DraftLine {
  lineId: string;
  productId: string;
  productName: string;
  productSlug: string;
  modelCode: string;
  productImage?: string;
  capacityLabel: string;
  bodyColour: string;
  capRequired: boolean;
  capTypeName?: string;
  capColourName?: string;
  capColourHex?: string;
  secondaryCapColourName?: string;
  capSplit?: Array<{ capColourName: string; capColourHex?: string; quantity: number }>;
  accessories: Array<{ code: string; label: string; quantity: number; unitPricePaise?: number; lineTotalPaise?: number }>;
  quantityPieces: number;
  packCount: number;
  piecesPerPack: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  itemNotes?: string;
}

export const OrderReviewPage: React.FC = () => {
  const { user, lang } = useAppStore();
  const t = translations[lang];
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const repeatWarnings =
    (location.state as { repeatWarnings?: Array<{ productName: string; variantLabel: string; issue: string; alternatives: string[] }> })
      ?.repeatWarnings || [];

  const [orderNote, setOrderNote] = React.useState('');
  const [templateName, setTemplateName] = React.useState('');
  const [templateSavedMsg, setTemplateSavedMsg] = React.useState('');
  const [submittedOrder, setSubmittedOrder] = React.useState<{
    _id: string;
    orderNumber: string;
    totalQuantityPieces: number;
    totalLines: number;
  } | null>(null);

  // Stable idempotency key per draft submission attempt
  const idempotencyKeyRef = React.useRef<string>(crypto.randomUUID());

  const { data, isLoading } = useQuery({
    queryKey: ['draft'],
    queryFn: () =>
      apiFetch<{
        pricingPolicy: { showPrices: boolean; mode: string };
        draft: { items: DraftLine[]; orderNote: string };
      }>('/draft'),
  });

  React.useEffect(() => {
    if (data?.draft?.orderNote !== undefined) setOrderNote(data.draft.orderNote);
  }, [data?.draft?.orderNote]);

  const removeMutation = useMutation({
    mutationFn: (lineId: string) => apiFetch(`/draft/items/${lineId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['draft'] }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (lineId: string) => apiFetch(`/draft/items/${lineId}/duplicate`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['draft'] }),
  });

  const clearBasketMutation = useMutation({
    mutationFn: () => apiFetch('/draft', { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['draft'] }),
  });

  const saveTemplateMutation = useMutation({
    mutationFn: (name: string) =>
      apiFetch('/templates', {
        method: 'POST',
        body: JSON.stringify({ name, kind: 'TEMPLATE', fromDraft: true, note: orderNote }),
      }),
    onSuccess: () => {
      setTemplateName('');
      setTemplateSavedMsg('Order template saved!');
      queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
  });

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ order: { _id: string; orderNumber: string; totalQuantityPieces: number; totalLines: number } }>('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKeyRef.current },
        body: JSON.stringify({ customerNote: orderNote }),
      }),
    onSuccess: (res) => {
      idempotencyKeyRef.current = crypto.randomUUID();
      setSubmittedOrder(res.order);
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      queryClient.invalidateQueries({ queryKey: ['customer-orders'] });
    },
  });

  // Persist order note to server draft with debounce so accidental refreshes keep the note
  React.useEffect(() => {
    if (submittedOrder || placeOrderMutation.isPending) return;
    if (data?.draft?.orderNote === undefined || orderNote === data.draft.orderNote) return;
    const timer = setTimeout(() => {
      apiFetch('/draft/note', {
        method: 'PATCH',
        body: JSON.stringify({ orderNote }),
      }).catch(() => undefined);
    }, 500);
    return () => clearTimeout(timer);
  }, [orderNote, data?.draft?.orderNote, submittedOrder, placeOrderMutation.isPending]);

  if (submittedOrder) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-[#E4E7EC] rounded-2xl p-6 text-center space-y-4 my-6">
        <div className="w-14 h-14 rounded-full bg-[#EDF5EF] text-[#287A38] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-[#17212B]">{t.orderReceivedTitle}</h1>
        <p className="text-sm text-gray-600">
          Order Number: <strong className="text-[#185A2A] text-base">{submittedOrder.orderNumber}</strong>
        </p>
        <p className="text-xs text-gray-500">
          {submittedOrder.totalLines} product line(s) · {submittedOrder.totalQuantityPieces} total pieces
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
          <a
            href={apiUrl(`/orders/${submittedOrder._id}/pdf`)}
            target="_blank"
            rel="noreferrer"
            className="min-h-[48px] px-4 rounded-xl border border-[#E4E7EC] bg-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            <FileDown className="w-4 h-4 text-[#287A38]" />
            Download Receipt PDF
          </a>
          <Link
            to={`/orders/${submittedOrder._id}`}
            className="min-h-[48px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm flex items-center justify-center"
          >
            View Order Details
          </Link>
        </div>
        <Link to="/products" className="block text-sm font-semibold text-[#287A38] pt-2">
          Back to Product Catalogue
        </Link>
      </div>
    );
  }

  const items = data?.draft?.items || [];
  const showPrices = Boolean(data?.pricingPolicy?.showPrices);
  const totalPieces = items.reduce((s, i) => s + i.quantityPieces, 0);
  const totalAmountPaise = items.reduce((s, i) => s + (i.lineTotalPaise || 0), 0);

  return (
    <div className="pb-28 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#17212B]">{t.orderBasket}</h1>
        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              disabled={clearBasketMutation.isPending}
              onClick={() => clearBasketMutation.mutate()}
              className="min-h-[44px] px-3.5 rounded-xl border border-red-200 text-red-700 font-semibold text-xs sm:text-sm"
            >
              Clear
            </button>
          )}
          <Link
            to="/products"
            className="min-h-[44px] px-4 rounded-xl border border-[#287A38] text-[#287A38] font-bold text-sm inline-flex items-center gap-1.5 bg-white"
          >
            <Plus className="w-4 h-4" />
            {t.addMoreProducts}
          </Link>
        </div>
      </div>

      {repeatWarnings.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            Some items from your previous order need attention:
          </div>
          {repeatWarnings.map((w, idx) => (
            <div key={idx} className="text-xs text-amber-800">
              • <strong>{w.productName}</strong> ({w.variantLabel}): {w.issue}
              {w.alternatives.length > 0 && ` — Available sizes: ${w.alternatives.join(', ')}`}
            </div>
          ))}
        </div>
      )}

      {/* Auto-populated Customer Info Banner on Mobile/Tablet (Desktop shows inside right summary column) */}
      {user?.customer && (
        <div className="lg:hidden bg-white border border-[#E4E7EC] rounded-xl px-4 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#17212B]">{user.customer.companyName}</span>
            <span className="text-gray-400">·</span>
            <span className="text-gray-600 text-xs">
              {user.customer.city}, {user.customer.state}
            </span>
          </div>
          <span className="text-xs font-semibold text-gray-500">{user.customer.mobile}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading your order basket...</div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-gray-600">Your order basket is empty.</p>
          <Link
            to="/products"
            className="inline-flex min-h-[48px] px-6 rounded-xl bg-[#287A38] text-white font-bold text-sm items-center"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-3">
          {items.map((item) => (
            <div key={item.lineId} className="bg-white border border-[#E4E7EC] rounded-2xl p-3.5 flex gap-3">
              <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-[#E4E7EC] bg-[#EEF1F5]">
                <BottlePreview
                  imageUrl={item.productImage}
                  productName={item.productName}
                  slug={item.productSlug}
                  bodyColour={item.bodyColour}
                  capColourHex={item.capColourHex || '#287A38'}
                  capRequired={item.capRequired}
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#17212B]">{item.productName}</h3>
                    <p className="text-xs text-gray-600 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="font-semibold text-[#185A2A]">{item.capacityLabel}</span>
                      <span>· Body: {item.bodyColour} ·</span>
                      {item.capRequired ? (
                        item.capSplit && item.capSplit.length > 1 ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {item.capSplit.map((cs, idx) => (
                              <span key={idx} className="inline-flex items-center gap-1">
                                {cs.capColourHex && (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-gray-300"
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
                                className="w-2.5 h-2.5 rounded-full border border-gray-300"
                                style={{ backgroundColor: item.capColourHex }}
                              />
                            )}
                            {lang === 'hi' ? 'ढक्कन' : 'Cap'}: {item.capColourName || 'Standard'}
                            {item.secondaryCapColourName ? ` / ${item.secondaryCapColourName}` : ''}
                          </span>
                        )
                      ) : (
                        <span>{t.withoutCap}</span>
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-sm font-bold text-[#185A2A] tabular-nums">{item.quantityPieces.toLocaleString('en-IN')} pcs</span>
                    <span className="inline-flex items-center justify-end gap-1 text-[11px] text-gray-500">
                      <PackCartonGraphic className="w-3.5 h-3.5" />
                      ({item.packCount} × {item.piecesPerPack})
                    </span>
                    {showPrices && (
                      <div className="mt-0.5">
                        <span className="block text-xs font-bold text-[#17212B] tabular-nums">
                          {formatINR(item.lineTotalPaise)}
                        </span>
                        <span className="block text-[10px] text-gray-500 tabular-nums">
                          {formatINR(item.unitPricePaise)} / pc
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {item.accessories?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.accessories.map((a) => (
                      <span
                        key={a.code}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-[11px] font-semibold text-gray-700"
                      >
                        <span className="w-4 h-4 flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4">
                          <AccessoryIcon code={a.code} />
                        </span>
                        {a.label} ({a.quantity})
                        {showPrices && (a.lineTotalPaise || 0) > 0 && (
                          <span className="text-[#287A38] font-bold">+{formatINR(a.lineTotalPaise)}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {item.itemNotes && <p className="text-xs text-amber-800 bg-amber-50 px-2 py-1 rounded">Note: {item.itemNotes}</p>}

                <div className="flex flex-wrap gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/products/${item.productSlug}?editLineId=${item.lineId}`)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold flex items-center gap-1 hover:bg-gray-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> {lang === 'hi' ? 'बदलें' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateMutation.mutate(item.lineId)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold flex items-center gap-1 hover:bg-gray-50"
                  >
                    <Copy className="w-3.5 h-3.5" /> {lang === 'hi' ? 'कॉपी' : 'Duplicate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(item.lineId)}
                    className="min-h-[38px] px-3 rounded-lg border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {lang === 'hi' ? 'हटाएं' : 'Remove'}
                  </button>
                </div>
              </div>
            </div>
          ))}

          </div>

          {/* Right Column on Laptop/Desktop: Customer Profile + Order Instructions & Template */}
          <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-20">
            {user?.customer && (
              <div className="hidden lg:block bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Account</span>
                <p className="text-sm font-extrabold text-[#17212B]">{user.customer.companyName}</p>
                <p className="text-xs text-gray-600">
                  {user.customer.city}, {user.customer.state}
                </p>
                <p className="text-xs font-semibold text-[#287A38]">{user.customer.mobile}</p>
              </div>
            )}

            {/* Order Note & Save as Template */}
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
              <label htmlFor="order-note" className="block text-sm font-bold text-[#17212B]">
                Order Instructions (Optional)
              </label>
              <textarea
                id="order-note"
                rows={2}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder={t.orderNotePlaceholder}
                className="w-full p-3 rounded-xl border border-[#E4E7EC] text-sm"
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Template name (e.g. Monthly 1L Order)"
                  className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={!templateName.trim() || saveTemplateMutation.isPending}
                  onClick={() => saveTemplateMutation.mutate(templateName.trim())}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-xs sm:text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Bookmark className="w-4 h-4 text-[#F58220]" />
                  Save Template
                </button>
              </div>
              {templateSavedMsg && <p className="text-xs font-semibold text-[#287A38]">{templateSavedMsg}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Direct Place Order Footer (1-Tap Submission — no redundant 2nd modal) */}
      {items.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#E4E7EC] px-3 sm:px-6 lg:px-8 pt-2.5 pb-safe shadow-lg">
          {placeOrderMutation.isError && (
            <div className="max-w-[1440px] mx-auto mb-2 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {(placeOrderMutation.error as Error).message}
            </div>
          )}
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#17212B] tabular-nums">
                {items.length} item{items.length > 1 ? 's' : ''} · {totalPieces.toLocaleString('en-IN')} pcs
              </p>
              <p className="text-[11px] font-semibold text-gray-500">
                {showPrices ? `Total: ${formatINR(totalAmountPaise)}` : user?.customer?.companyName || 'Ready to submit'}
              </p>
            </div>
            <button
              type="button"
              disabled={placeOrderMutation.isPending}
              onClick={() => placeOrderMutation.mutate()}
              className="min-h-[48px] px-6 sm:px-8 rounded-xl bg-[#287A38] hover:bg-[#185A2A] disabled:opacity-50 text-white font-bold text-sm sm:text-base shadow-xs"
            >
              {placeOrderMutation.isPending ? 'Placing Order...' : t.placeOrder}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
