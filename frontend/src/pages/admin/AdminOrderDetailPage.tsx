import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileDown,
  History,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, apiUrl, formatINR, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import {
  AccessoryIcon,
  BottlePreview,
  CapOptionGraphic,
  CapSwatchPhoto,
  PackCartonGraphic,
} from '../../components/BottlePreview';
import { RupeeInput } from '../../components/RupeeInput';

const CAP_HEX_FALLBACK: Record<string, string> = {
  'dark blue': '#153E7E',
  'light blue': '#3B9AD9',
  'dark green': '#185A2A',
  'light green': '#49B649',
  purple: '#6D3B8E',
  black: '#1F2429',
  red: '#D92D20',
  orange: '#F58220',
  'golden yellow': '#EAAA08',
  white: '#F4F6F8',
};

function capHex(name?: string, hex?: string): string {
  if (hex) return hex;
  if (!name) return '#287A38';
  return CAP_HEX_FALLBACK[name.trim().toLowerCase()] || '#287A38';
}

interface OrderLine {
  lineId: string;
  productId: string;
  productName: string;
  productSlug?: string;
  productImage?: string;
  variantKey: string;
  capacityLabel: string;
  bodyColour: string;
  capRequired: boolean;
  capTypeId?: string;
  capColourId?: string;
  capColourName?: string;
  capColourHex?: string;
  accessories: Array<{ code: string; label: string; quantity: number }>;
  quantityMode: 'PIECES' | 'PACKS';
  quantityPieces: number;
  packCount: number;
  piecesPerPack: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

interface AdminProductOption {
  _id: string;
  name: string;
  slug?: string;
  images?: { main?: string };
  allowWithoutCap: boolean;
  capMandatory: boolean;
  variants: Array<{ variantKey: string; label: string; bodyColour: string; pricePaise: number; minOrderQty: number; piecesPerPack?: number }>;
  accessoryRules: Array<{ code: string; label: string; state: string }>;
}

interface CapColourOption {
  _id: string;
  name: string;
  hex: string;
  imageUrl?: string;
}

export const AdminOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-order', id],
    queryFn: () =>
      apiFetch<{
        order: {
          _id: string;
          orderNumber: string;
          status: string;
          version: number;
          currentRevision: number;
          priority: 'NORMAL' | 'HIGH' | 'URGENT';
          customerNote: string;
          internalNotes: string;
          productionInstructions: string;
          totalQuantityPieces: number;
          totalAmountPaise: number;
          paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID';
          paidAmountPaise?: number;
          paymentMode?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT';
          paymentNote?: string;
          createdAt: string;
          customerSnapshot: {
            customerCode: string;
            companyName: string;
            contactName: string;
            mobile: string;
            deliveryAddress: string;
            city: string;
            state: string;
            gstNumber?: string;
          };
          items: OrderLine[];
        };
        revisions: Array<{
          _id: string;
          revisionNumber: number;
          superseded: boolean;
          changedByName: string;
          changedByRole: string;
          changeReason: string;
          diffSummary: string[];
          createdAt: string;
        }>;
        whatsappLink: string;
      }>(`/admin/orders/${id}`),
  });

  const { data: prodData } = useQuery({
    queryKey: ['admin-products-all'],
    queryFn: () => apiFetch<{ products: AdminProductOption[] }>('/admin/products'),
  });

  const { data: capsData } = useQuery({
    queryKey: ['admin-cap-colours-all'],
    queryFn: () => apiFetch<{ capColours: CapColourOption[] }>('/admin/cap-colours'),
  });

  const order = data?.order;
  const products = prodData?.products || [];
  const capColours = capsData?.capColours || [];

  const [editItems, setEditItems] = React.useState<OrderLine[]>([]);
  const [pickerLineId, setPickerLineId] = React.useState<string | null>(null);
  const [prodFilter, setProdFilter] = React.useState('');
  const [internalNotes, setInternalNotes] = React.useState('');
  const [productionInstructions, setProductionInstructions] = React.useState('');
  const [priority, setPriority] = React.useState<'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [changeReason, setChangeReason] = React.useState('');
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [feedbackMsg, setFeedbackMsg] = React.useState('');
  const [payAmountPaise, setPayAmountPaise] = React.useState(0);
  const [payMode, setPayMode] = React.useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT'>('CASH');
  const [payNote, setPayNote] = React.useState('');

  React.useEffect(() => {
    if (order) {
      setEditItems(order.items);
      setInternalNotes(order.internalNotes || '');
      setProductionInstructions(order.productionInstructions || '');
      setPriority(order.priority || 'NORMAL');
      setConfirmCancel(false);
      setPayAmountPaise(order.paidAmountPaise || 0);
      setPayMode(order.paymentMode || 'CREDIT');
      setPayNote(order.paymentNote || '');
    }
  }, [order]);

  const hasUnsavedChanges = React.useMemo(() => {
    if (!order) return false;
    if (priority !== (order.priority || 'NORMAL')) return true;
    if (internalNotes !== (order.internalNotes || '')) return true;
    if (productionInstructions !== (order.productionInstructions || '')) return true;
    if (editItems.length !== order.items.length) return true;
    return editItems.some((item, i) => {
      const orig = order.items[i];
      if (!orig) return true;
      return (
        item.productId !== orig.productId ||
        item.variantKey !== orig.variantKey ||
        item.capRequired !== orig.capRequired ||
        item.capColourId !== orig.capColourId ||
        item.quantityPieces !== orig.quantityPieces ||
        item.unitPricePaise !== orig.unitPricePaise ||
        JSON.stringify(item.accessories.map((a) => `${a.code}:${a.quantity}`).sort()) !==
          JSON.stringify(orig.accessories.map((a) => `${a.code}:${a.quantity}`).sort())
      );
    });
  }, [order, editItems, priority, internalNotes, productionInstructions]);

  const filteredProducts = React.useMemo(() => {
    const q = prodFilter.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, prodFilter]);

  const addProductLine = () => {
    const firstProd = products[0];
    const firstCap = capColours[0];
    if (!firstProd || !firstProd.variants[0]) return;
    const v = firstProd.variants[0];
    const newId = `new-${Date.now()}`;
    setEditItems([
      ...editItems,
      {
        lineId: newId,
        productId: firstProd._id,
        productName: firstProd.name,
        productSlug: firstProd.slug,
        productImage: firstProd.images?.main,
        variantKey: v.variantKey,
        capacityLabel: v.label,
        bodyColour: v.bodyColour,
        capRequired: true,
        capColourId: firstCap?._id,
        capColourName: firstCap?.name,
        capColourHex: firstCap?.hex,
        accessories: [],
        quantityMode: 'PIECES',
        quantityPieces: v.minOrderQty,
        packCount: 1,
        piecesPerPack: v.piecesPerPack || v.minOrderQty,
        unitPricePaise: v.pricePaise,
        lineTotalPaise: v.pricePaise * v.minOrderQty,
      },
    ]);
    setPickerLineId(newId);
  };

  const buildEditPayload = () => ({
    version: order?.version,
    changeReason: changeReason.trim().length >= 3 ? changeReason.trim() : 'Updated by administrator',
    internalNotes,
    productionInstructions,
    priority,
    items: editItems.map((i) => ({
      lineId: i.lineId,
      productId: i.productId,
      variantKey: i.variantKey,
      capRequired: i.capRequired,
      capTypeId: i.capTypeId,
      capColourId: i.capRequired ? i.capColourId : undefined,
      selectedAccessories: i.accessories.map((a) => ({ code: a.code, quantity: a.quantity })),
      quantityMode: 'PIECES',
      quantityValue: i.quantityPieces,
      overrideUnitPricePaise: i.unitPricePaise,
    })),
  });

  const saveEditMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify(buildEditPayload()),
      }),
    onSuccess: () => {
      setChangeReason('');
      setFeedbackMsg('New order revision saved!');
      setTimeout(() => setFeedbackMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-order', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });

  const transitionMutation = useMutation({
    mutationFn: async (arg: string | { status: string; confirmAndRelease?: boolean }) => {
      const payload = typeof arg === 'string' ? { status: arg } : arg;
      if (hasUnsavedChanges && payload.status === 'RELEASED_TO_PRODUCTION') {
        await apiFetch(`/admin/orders/${id}`, {
          method: 'PUT',
          body: JSON.stringify(buildEditPayload()),
        });
      }
      await apiFetch(`/admin/orders/${id}/status`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return payload.status;
    },
    onSuccess: (nextStatus) => {
      setChangeReason('');
      setConfirmCancel(false);
      setFeedbackMsg(`Order marked ${nextStatus.replace(/_/g, ' ')}`);
      setTimeout(() => setFeedbackMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-order', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
  });

  const paymentMutation = useMutation({
    mutationFn: (payload: {
      paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
      paidAmountPaise?: number;
      paymentMode?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT';
      paymentNote?: string;
    }) =>
      apiFetch(`/admin/orders/${id}/payment`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setFeedbackMsg('Payment & Khata updated!');
      setTimeout(() => setFeedbackMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-order', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    },
  });

  if (isLoading) return <div className="p-6 text-sm text-gray-500">Loading order details...</div>;
  if (!order) return <div className="p-6 text-sm text-red-600">Order not found.</div>;

  const isLocked = order.status === 'COMPLETED' || order.status === 'CANCELLED';

  return (
    <div className="space-y-4 pb-8">
      {/* Stitch-Style Header Card */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            aria-label="Back to Orders Queue"
            className="w-10 h-10 rounded-xl border border-[#E4E7EC] hover:bg-gray-50 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#17212B]" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#17212B] tabular-nums">{order.orderNumber}</h1>
              <StatusBadge status={order.status} />
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 tabular-nums">
                R{order.currentRevision}
              </span>
            </div>
            <p className="text-sm font-semibold text-gray-700 mt-0.5">
              {order.customerSnapshot.companyName} ·{' '}
              <span className="text-xs text-gray-500">{order.customerSnapshot.city}</span>
            </p>
            <div className="mt-1.5">
              <StatusFlowGraphic status={order.status} showLabels={true} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${order.customerSnapshot.mobile}`}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Phone className="w-3.5 h-3.5 text-[#287A38]" /> Call
          </a>
          {data?.whatsappLink && (
            <a
              href={data.whatsappLink}
              target="_blank"
              rel="noreferrer"
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 text-xs font-bold inline-flex items-center gap-1.5 text-[#128C7E]"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          )}
          <a
            href={apiUrl(`/admin/orders/${order._id}/pdf?type=CONFIRMED_ORDER`)}
            target="_blank"
            rel="noreferrer"
            className="min-h-[40px] px-3 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 text-xs font-semibold inline-flex items-center gap-1"
          >
            <FileDown className="w-3.5 h-3.5" /> PDF
          </a>
          <button
            type="button"
            onClick={() => printPdfUrl(`/api/v1/admin/orders/${order._id}/pdf?type=PRODUCTION_JOB_SHEET`)}
            className="min-h-[40px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print Job Sheet
          </button>
        </div>
      </div>

      {/* Quick Lifecycle Bar */}
      {!isLocked && (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Quick Actions</span>
            {hasUnsavedChanges && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                <AlertTriangle className="w-3 h-3" /> Unsaved edits — save revision first
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(order.status === 'RECEIVED' || order.status === 'UNDER_REVIEW') && (
              <button
                type="button"
                disabled={transitionMutation.isPending || saveEditMutation.isPending}
                onClick={() => transitionMutation.mutate({ status: 'RELEASED_TO_PRODUCTION', confirmAndRelease: true })}
                className="min-h-[40px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white font-bold text-xs sm:text-sm disabled:opacity-50"
              >
                {hasUnsavedChanges ? 'Save, Confirm & Send to Plant' : 'Confirm & Send to Plant'}
              </button>
            )}
            {order.status === 'CONFIRMED' && (
              <button
                type="button"
                disabled={transitionMutation.isPending || hasUnsavedChanges}
                onClick={() => transitionMutation.mutate('RELEASED_TO_PRODUCTION')}
                className="min-h-[40px] px-4 rounded-xl bg-purple-700 text-white font-bold text-xs sm:text-sm disabled:opacity-50"
              >
                Release to Production
              </button>
            )}
            {order.status === 'READY' && (
              <button
                type="button"
                disabled={transitionMutation.isPending || hasUnsavedChanges}
                onClick={() => transitionMutation.mutate('COMPLETED')}
                className="min-h-[40px] px-4 rounded-xl bg-green-700 text-white font-bold text-xs sm:text-sm disabled:opacity-50"
              >
                Mark Completed
              </button>
            )}
            {!confirmCancel ? (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="min-h-[40px] px-3.5 rounded-xl border border-red-200 text-red-700 font-semibold text-xs"
              >
                Cancel Order
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1">
                <span className="text-xs font-bold text-red-800">Cancel?</span>
                <button
                  type="button"
                  disabled={transitionMutation.isPending}
                  onClick={() => transitionMutation.mutate('CANCELLED')}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-xs font-semibold"
                >
                  Keep
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {feedbackMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EDF5EF] border border-[#287A38] text-xs font-bold text-[#185A2A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {feedbackMsg}
        </div>
      )}

      {(transitionMutation.isError || saveEditMutation.isError || paymentMutation.isError) && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />{' '}
          {((transitionMutation.error || saveEditMutation.error || paymentMutation.error) as Error)?.message ||
            'Action failed. Please try again.'}
        </div>
      )}

      {/* Payment Collection & Khata Bar */}
      {order.status !== 'CANCELLED' && (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="font-bold text-[#17212B]">Payment &amp; Khata:</span>
              <span className="px-2.5 py-0.5 rounded-full bg-gray-100 font-bold text-[#17212B] tabular-nums">
                Deal: {formatINR(order.totalAmountPaise)}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EDF5EF] font-bold text-[#185A2A] tabular-nums">
                Paid: {formatINR(order.paidAmountPaise || 0)}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-orange-50 font-bold text-[#C45E08] tabular-nums">
                Khata Due: {formatINR(Math.max(0, order.totalAmountPaise - (order.paidAmountPaise || 0)))}
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                order.paymentStatus === 'PAID'
                  ? 'bg-green-100 text-green-800'
                  : order.paymentStatus === 'PARTIAL'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-orange-100 text-[#9A3412]'
              }`}
            >
              {order.paymentStatus === 'PAID' ? 'PAID' : order.paymentStatus === 'PARTIAL' ? 'PARTIAL PAID' : 'KHATA DUE'}
            </span>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <button
              type="button"
              disabled={paymentMutation.isPending}
              onClick={() =>
                paymentMutation.mutate({
                  paymentStatus: 'PAID',
                  paymentMode: payMode === 'CREDIT' ? 'CASH' : payMode,
                  paymentNote: payNote,
                })
              }
              className="min-h-[40px] px-3.5 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold disabled:opacity-50"
            >
              ✓ Mark Full Paid
            </button>
            <button
              type="button"
              disabled={paymentMutation.isPending}
              onClick={() =>
                paymentMutation.mutate({
                  paymentStatus: 'UNPAID',
                  paymentMode: 'CREDIT',
                  paymentNote: payNote || 'Added to customer Khata',
                })
              }
              className="min-h-[40px] px-3.5 rounded-xl border border-orange-300 bg-orange-50 text-[#9A3412] text-xs font-bold disabled:opacity-50"
            >
              Add to Khata (Due)
            </button>
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <div>
                <span className="block text-[10px] font-bold text-gray-500">Collected (₹)</span>
                <RupeeInput
                  paise={payAmountPaise}
                  onChangePaise={setPayAmountPaise}
                  className="w-24 min-h-[38px] px-2 rounded-lg border border-[#E4E7EC] text-xs font-bold text-right tabular-nums"
                />
              </div>
              <div>
                <span className="block text-[10px] font-bold text-gray-500">Mode</span>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as typeof payMode)}
                  className="min-h-[38px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-semibold"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CREDIT">Khata (Credit)</option>
                </select>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-gray-500">Note</span>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Ref / UTR..."
                  className="w-28 min-h-[38px] px-2 rounded-lg border border-[#E4E7EC] text-xs"
                />
              </div>
              <button
                type="button"
                disabled={paymentMutation.isPending}
                onClick={() =>
                  paymentMutation.mutate({
                    paymentStatus:
                      payAmountPaise >= order.totalAmountPaise && order.totalAmountPaise > 0
                        ? 'PAID'
                        : payAmountPaise > 0
                        ? 'PARTIAL'
                        : 'UNPAID',
                    paidAmountPaise: payAmountPaise,
                    paymentMode: payMode,
                    paymentNote: payNote,
                  })
                }
                className="min-h-[38px] px-3 rounded-lg border border-[#287A38] text-[#185A2A] text-xs font-bold mt-3.5"
              >
                Save Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {transitionMutation.isError && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
          {(transitionMutation.error as Error).message}
        </div>
      )}

      {/* Stitch 2-Column 3D Showcase per Bottle Line */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">
            Order Bottles ({editItems.length})
          </h2>
          {!isLocked && (
            <button
              type="button"
              onClick={addProductLine}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#287A38] text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add Bottle
            </button>
          )}
        </div>

        {editItems.map((item, idx) => {
          const prodObj = products.find((p) => p._id === item.productId);
          const matchedCap = capColours.find((c) => c._id === item.capColourId);
          const liveCapHex = capHex(item.capColourName || matchedCap?.name, matchedCap?.hex || item.capColourHex);
          const pickerOpen = pickerLineId === item.lineId;
          const optionalAccs = (prodObj?.accessoryRules || []).filter(
            (r) => r.state === 'OPTIONAL' || r.state === 'OPTIONAL_EXTRA' || r.state === 'REQUIRES_ADMIN_CONFIRMATION'
          );

          return (
            <div key={item.lineId} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* LEFT COLUMN: Prominent 3D Studio Showcase Card */}
              <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div className="relative aspect-square max-h-[310px] w-full rounded-2xl overflow-hidden border border-[#E4E7EC]">
                  <BottlePreview
                    imageUrl={prodObj?.images?.main || item.productImage}
                    productName={item.productName}
                    slug={prodObj?.slug || item.productSlug}
                    bodyColour={item.bodyColour}
                    capColourHex={liveCapHex}
                    capRequired={item.capRequired}
                  />

                  {/* Top floating pills (Capacity + Body Colour) */}
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-20">
                    <span className="px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs border border-[#E4E7EC] text-xs font-extrabold text-[#17212B] tabular-nums shadow-xs">
                      {item.capacityLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs border border-[#E4E7EC] text-xs font-bold text-[#17212B] shadow-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/25"
                        style={{ backgroundColor: item.bodyColour === 'Black' ? '#1E2126' : '#FFFFFF' }}
                      />
                      {item.bodyColour}
                    </span>
                  </div>

                  {/* Bottom floating Active Cap bar */}
                  <div className="absolute bottom-3 left-3 right-3 px-3.5 py-2 rounded-xl bg-white/95 backdrop-blur-xs border border-[#E4E7EC] shadow-xs flex items-center justify-between z-20">
                    <span className="text-xs font-semibold text-gray-500">Active Cap</span>
                    {item.capRequired ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#185A2A]">
                        <span
                          className="w-3 h-3 rounded-full border border-black/20"
                          style={{ backgroundColor: liveCapHex }}
                        />
                        {item.capColourName || 'Cap'} Screw-Cap
                      </span>
                    ) : (
                      <span className="text-xs font-extrabold text-[#C45E08]">Without Cap</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-extrabold text-[#17212B]">{item.productName}</p>
                    <p className="text-xs text-gray-500">Line #{idx + 1}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setProdFilter('');
                          setPickerLineId(pickerOpen ? null : item.lineId);
                        }}
                        className="min-h-[34px] px-3 rounded-xl border border-[#287A38] bg-[#EDF5EF] text-[#185A2A] text-xs font-bold"
                      >
                        {pickerOpen ? 'Close ▲' : 'Change Bottle'}
                      </button>
                    )}
                    {!isLocked && editItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEditItems(editItems.filter((_, i) => i !== idx))}
                        aria-label="Remove line"
                        className="min-h-[34px] px-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable 3D Bottle Grid Picker */}
                {!isLocked && pickerOpen && (
                  <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#287A38]/40 space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={prodFilter}
                        onChange={(e) => setProdFilter(e.target.value)}
                        placeholder="Search bottle model..."
                        className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-[#E4E7EC] bg-white text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                      {filteredProducts.map((p) => {
                        const selected = p._id === item.productId;
                        return (
                          <button
                            key={p._id}
                            type="button"
                            onClick={() => {
                              const v = p.variants[0];
                              if (!v) return;
                              const next = [...editItems];
                              next[idx] = {
                                ...item,
                                productId: p._id,
                                productName: p.name,
                                productSlug: p.slug,
                                productImage: p.images?.main,
                                variantKey: v.variantKey,
                                capacityLabel: v.label,
                                bodyColour: v.bodyColour,
                                unitPricePaise: v.pricePaise,
                                quantityPieces: v.minOrderQty,
                                accessories: [],
                              };
                              setEditItems(next);
                              setPickerLineId(null);
                            }}
                            className={`rounded-xl border p-1.5 text-left ${
                              selected ? 'border-[#287A38] ring-2 ring-[#287A38]/25 bg-[#EDF5EF]' : 'border-[#E4E7EC] bg-white'
                            }`}
                          >
                            <div className="aspect-square rounded-lg overflow-hidden mb-1">
                              <BottlePreview
                                imageUrl={p.images?.main}
                                productName={p.name}
                                slug={p.slug}
                                bodyColour={p.variants[0]?.bodyColour || 'White'}
                                groupMode={true}
                              />
                            </div>
                            <p className="text-[10px] font-bold text-[#17212B] leading-tight line-clamp-2">{p.name}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: Zero-Confusion Touch Controls */}
              <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-2xl p-5 flex flex-col justify-between gap-5">
                {/* 1. Capacity & Body Colour Pills */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#17212B]">Capacity</span>
                    <span className="text-xs text-gray-500">Tap to switch bottle volume</span>
                  </div>
                  {prodObj ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {prodObj.variants.map((v) => {
                        const active = v.variantKey === item.variantKey;
                        return (
                          <button
                            key={v.variantKey}
                            type="button"
                            disabled={isLocked}
                            onClick={() => {
                              const next = [...editItems];
                              next[idx] = {
                                ...item,
                                variantKey: v.variantKey,
                                capacityLabel: v.label,
                                bodyColour: v.bodyColour,
                                unitPricePaise: v.pricePaise,
                              };
                              setEditItems(next);
                            }}
                            className={`min-h-[46px] px-3 rounded-xl border text-sm font-bold tabular-nums transition-all ${
                              active
                                ? 'border-2 border-[#287A38] bg-[#287A38] text-white'
                                : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-[#287A38] disabled:opacity-75'
                            }`}
                          >
                            {v.label}
                            {v.bodyColour !== 'White' ? ` · ${v.bodyColour}` : ''}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="inline-flex px-4 py-2.5 rounded-xl bg-[#287A38] text-white text-sm font-bold tabular-nums">
                      {item.capacityLabel} · {item.bodyColour}
                    </div>
                  )}
                </div>

                {/* 2. Screw-Cap 3D Colour Swatch Grid */}
                <div className="space-y-2.5 pt-4 border-t border-[#E4E7EC]">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#17212B]">Screw-Cap Colour</span>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#185A2A]">
                        <CapOptionGraphic withCap={item.capRequired} capHex={liveCapHex} active={item.capRequired} />
                        <span>{item.capRequired ? item.capColourName || 'Cap' : 'Without Cap'}</span>
                      </span>
                      {!isLocked && prodObj?.allowWithoutCap && !prodObj.capMandatory && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...editItems];
                            next[idx] = { ...item, capRequired: !item.capRequired };
                            setEditItems(next);
                          }}
                          className={`min-h-[28px] px-2.5 rounded-lg border text-xs font-bold ${
                            !item.capRequired
                              ? 'bg-orange-100 border-[#F58220] text-[#C45E08]'
                              : 'bg-white border-[#E4E7EC] text-gray-600'
                          }`}
                        >
                          {item.capRequired ? 'Without Cap' : 'Use Cap'}
                        </button>
                      )}
                    </div>
                  </div>

                  {item.capRequired && (
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                      {capColours.map((c) => {
                        const active = item.capColourId === c._id || item.capColourName === c.name;
                        return (
                          <button
                            key={c._id}
                            type="button"
                            disabled={isLocked}
                            onClick={() => {
                              const next = [...editItems];
                              next[idx] = {
                                ...item,
                                capRequired: true,
                                capColourId: c._id,
                                capColourName: c.name,
                                capColourHex: c.hex,
                              };
                              setEditItems(next);
                            }}
                            className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 relative transition-all ${
                              active
                                ? 'border-2 border-[#287A38] bg-[#EDF5EF]'
                                : 'border-[#E4E7EC] bg-white hover:border-[#287A38]/50'
                            }`}
                          >
                            {active && (
                              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center shadow-xs">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <CapSwatchPhoto imageUrl={c.imageUrl} name={c.name} hex={c.hex} className="w-8 h-8" />
                            <span className="text-[10px] font-semibold text-[#17212B] truncate w-full text-center">
                              {c.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 3. Visual Accessories */}
                {(item.accessories.length > 0 || (!isLocked && optionalAccs.length > 0)) && (
                  <div className="space-y-2.5 pt-4 border-t border-[#E4E7EC]">
                    <span className="block text-sm font-bold text-[#17212B]">Accessories</span>
                    <div className="flex flex-wrap gap-2.5">
                      {isLocked
                        ? item.accessories.map((acc) => (
                            <span
                              key={acc.code}
                              className="min-h-[42px] px-3.5 py-2 rounded-xl border-2 border-[#287A38] bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-flex items-center gap-2"
                            >
                              <div className="w-7 h-7 shrink-0 flex items-center justify-center [&>svg]:w-7 [&>svg]:h-7">
                                <AccessoryIcon code={acc.code} />
                              </div>
                              <span>{acc.label}</span>
                              <span className="text-[11px] font-semibold tabular-nums">({acc.quantity} pcs)</span>
                            </span>
                          ))
                        : optionalAccs.map((acc) => {
                            const active = item.accessories.some((a) => a.code === acc.code);
                            return (
                              <button
                                key={acc.code}
                                type="button"
                                onClick={() => {
                                  const next = [...editItems];
                                  const nextAcc = active
                                    ? item.accessories.filter((a) => a.code !== acc.code)
                                    : [...item.accessories, { code: acc.code, label: acc.label, quantity: item.quantityPieces }];
                                  next[idx] = { ...item, accessories: nextAcc };
                                  setEditItems(next);
                                }}
                                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all ${
                                  active
                                    ? 'border-2 border-[#287A38] bg-[#EDF5EF] text-[#185A2A]'
                                    : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-[#287A38]'
                                }`}
                              >
                                <div className="w-7 h-7 shrink-0 flex items-center justify-center [&>svg]:w-7 [&>svg]:h-7">
                                  <AccessoryIcon code={acc.code} />
                                </div>
                                <span>{acc.label}</span>
                                {active && <Check className="w-4 h-4 text-[#287A38]" />}
                              </button>
                            );
                          })}
                    </div>
                  </div>
                )}

                {/* 4. Quantity Stepper + Clear Rate & Total */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E4E7EC]">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#17212B] mb-1.5">
                      <PackCartonGraphic className="w-4 h-4" />
                      Quantity (Pieces) · {Math.max(1, Math.round(item.quantityPieces / (item.piecesPerPack || 250)))} pk
                    </span>
                    <div className="inline-flex items-center rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-1 gap-1">
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...editItems];
                            next[idx] = {
                              ...item,
                              quantityPieces: Math.max(1, item.quantityPieces - (item.piecesPerPack || 50)),
                            };
                            setEditItems(next);
                          }}
                          className="w-11 h-11 rounded-lg bg-white border border-[#E4E7EC] flex items-center justify-center hover:bg-gray-50"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                      )}
                      <input
                        type="number"
                        disabled={isLocked}
                        value={item.quantityPieces}
                        onChange={(e) => {
                          const next = [...editItems];
                          next[idx] = { ...item, quantityPieces: Math.max(1, Number(e.target.value) || 0) };
                          setEditItems(next);
                        }}
                        className="w-24 min-h-[44px] bg-transparent text-center text-lg font-extrabold text-[#17212B] tabular-nums focus:outline-none"
                      />
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...editItems];
                            next[idx] = {
                              ...item,
                              quantityPieces: item.quantityPieces + (item.piecesPerPack || 50),
                            };
                            setEditItems(next);
                          }}
                          className="w-11 h-11 rounded-lg bg-white border border-[#E4E7EC] flex items-center justify-center hover:bg-gray-50"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {!isLocked && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {[1, 2, 5].map((pk) => {
                          const packSize = item.piecesPerPack || 250;
                          return (
                            <button
                              key={pk}
                              type="button"
                              onClick={() => {
                                const next = [...editItems];
                                next[idx] = { ...item, quantityPieces: pk * packSize };
                                setEditItems(next);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-[#E4E7EC] bg-white hover:border-[#287A38] text-[11px] font-bold text-gray-700 tabular-nums"
                            >
                              {pk} pk ({pk * packSize})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-end gap-6">
                    <div>
                      <span className="block text-xs font-semibold text-gray-500">Rate / pc (₹)</span>
                      <RupeeInput
                        disabled={isLocked}
                        paise={item.unitPricePaise}
                        onChangePaise={(nextPaise) => {
                          const next = [...editItems];
                          next[idx] = { ...item, unitPricePaise: nextPaise };
                          setEditItems(next);
                        }}
                        className="w-24 min-h-[40px] mt-1 px-2.5 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-base font-bold text-[#17212B] tabular-nums text-right disabled:border-transparent disabled:bg-transparent"
                      />
                    </div>

                    <div className="text-right">
                      <span className="block text-xs font-semibold text-gray-500">Total Amount</span>
                      <span className="text-2xl font-extrabold text-[#185A2A] tabular-nums">
                        {formatINR(item.quantityPieces * item.unitPricePaise)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Notes & Revision Save Bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Priority</label>
            <select
              disabled={isLocked}
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'NORMAL' | 'HIGH' | 'URGENT')}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-semibold"
            >
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Internal Notes (Admin)</label>
            <input
              type="text"
              disabled={isLocked}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Production Instructions</label>
            <input
              type="text"
              disabled={isLocked}
              value={productionInstructions}
              onChange={(e) => setProductionInstructions(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
        </div>

        {!isLocked && (
          <div className="space-y-2.5 pt-2 border-t border-[#E4E7EC]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-gray-500 mr-1">Quick Reasons:</span>
              {[
                'Qty confirmed over call',
                'Cap colour changed on call',
                'Bottle / size adjusted',
                'Negotiated rate applied',
              ].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setChangeReason(reason)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
                    changeReason === reason
                      ? 'bg-[#287A38] text-white border-[#287A38]'
                      : 'bg-[#F7F8FA] text-gray-700 border-[#E4E7EC] hover:border-[#287A38]'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="Revision reason (pick above or type, e.g. Customer confirmed 500 pcs Red cap)"
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              <button
                type="button"
                disabled={!hasUnsavedChanges || saveEditMutation.isPending}
                onClick={() => saveEditMutation.mutate()}
                className="min-h-[44px] px-5 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" /> {saveEditMutation.isPending ? 'Saving...' : 'Save New Revision'}
              </button>
            </div>
          </div>
        )}
        {saveEditMutation.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            <span>{(saveEditMutation.error as Error).message}</span>
            <button
              type="button"
              onClick={() => queryClient.invalidateQueries({ queryKey: ['admin-order', id] })}
              className="px-3 py-1 rounded-lg bg-white border border-red-300 font-bold text-red-900"
            >
              Reload Latest Order
            </button>
          </div>
        )}
      </div>

      {/* Compact Revision Pills */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-[#17212B] flex items-center gap-2">
          <History className="w-4 h-4 text-[#287A38]" /> Revisions
        </h2>
        <div className="flex flex-wrap gap-2">
          {(data?.revisions || []).map((rev) => (
            <div
              key={rev._id}
              className="px-3.5 py-2 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-xs space-y-0.5"
            >
              <p className="font-bold text-[#17212B] tabular-nums">
                R{rev.revisionNumber} · {rev.changeReason}
                {rev.superseded && <span className="ml-1.5 text-red-600">(Superseded)</span>}
              </p>
              <p className="text-[11px] text-gray-500">
                {rev.changedByName} · {new Date(rev.createdAt).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
