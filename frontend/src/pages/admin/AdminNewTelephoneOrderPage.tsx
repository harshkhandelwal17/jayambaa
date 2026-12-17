import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Copy, Minus, PhoneCall, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { apiFetch, formatINR } from '../../lib/api';
import { BottlePreview, CapSwatchPhoto } from '../../components/BottlePreview';

interface CustomerItem {
  _id: string;
  customerCode: string;
  companyName: string;
  contactName: string;
  mobile: string;
  deliveryAddress: string;
  city: string;
  state: string;
  gstNumber?: string;
  pricingMode: string;
  status: 'ACTIVE' | 'DISABLED';
}

interface ProductItem {
  _id: string;
  name: string;
  slug?: string;
  modelCode: string;
  images?: { main?: string };
  allowWithoutCap: boolean;
  capMandatory: boolean;
  restrictions: { dualNeck: boolean; outOfMpOnly: boolean; madeToOrder: boolean };
  variants: Array<{
    variantKey: string;
    label: string;
    bodyColour: string;
    pricePaise: number;
    minOrderQty: number;
    piecesPerPack: number;
  }>;
  accessoryRules: Array<{
    code: string;
    label: string;
    state: string;
    pricePaise: number;
    priceByCapacityPaise?: Record<string, number>;
  }>;
}

interface CapColourItem {
  _id: string;
  name: string;
  hex: string;
  imageUrl?: string;
}

interface PhoneOrderLine {
  key: string;
  productId: string;
  variantKey: string;
  capRequired: boolean;
  capColourId: string;
  secondaryCapColourId: string;
  selectedAccessoryCodes: string[];
  quantityMode: 'PIECES' | 'PACKS';
  quantityValue: number;
  customRateRupees: string;
  itemNotes: string;
}

export const AdminNewTelephoneOrderPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const preselectedCustId = searchParams.get('customerId') || '';

  const [custSearch, setCustSearch] = React.useState('');
  const [selectedCustomerId, setSelectedCustomerId] = React.useState(preselectedCustId);
  const [productPickerLineKey, setProductPickerLineKey] = React.useState<string | null>(null);
  const [prodSearch, setProdSearch] = React.useState('');
  const [priority, setPriority] = React.useState<'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [customerNote, setCustomerNote] = React.useState('');
  const [internalNotes, setInternalNotes] = React.useState('');
  const [productionInstructions, setProductionInstructions] = React.useState('');
  const [lines, setLines] = React.useState<PhoneOrderLine[]>([]);

  const { data: custData } = useQuery({
    queryKey: ['admin-customers-all'],
    queryFn: () => apiFetch<{ customers: CustomerItem[] }>('/admin/customers'),
  });

  const { data: prodData } = useQuery({
    queryKey: ['admin-products-all'],
    queryFn: () => apiFetch<{ products: ProductItem[] }>('/admin/products'),
  });

  const { data: capData } = useQuery({
    queryKey: ['admin-cap-colours-all'],
    queryFn: () => apiFetch<{ capColours: CapColourItem[] }>('/admin/cap-colours'),
  });

  const { data: lastOrderData } = useQuery({
    queryKey: ['admin-customer-last-order', selectedCustomerId],
    queryFn: () =>
      apiFetch<{
        order: {
          orderNumber: string;
          customerNote: string;
          items: Array<{
            productId: string;
            variantKey: string;
            capRequired: boolean;
            capColourId?: string;
            secondaryCapColourId?: string;
            accessories: Array<{ code: string; state: string }>;
            quantityPieces: number;
            unitPricePaise: number;
          }>;
        } | null;
      }>(`/admin/customers/${selectedCustomerId}/last-order`),
    enabled: Boolean(selectedCustomerId),
  });

  const customers = (custData?.customers || []).filter((c) => c.status === 'ACTIVE');
  const products = prodData?.products || [];
  const capColours = capData?.capColours || [];

  const filteredCustomers = React.useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.companyName.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customers, custSearch]);

  const filteredProducts = React.useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.modelCode.toLowerCase().includes(q)
    );
  }, [products, prodSearch]);

  const selectedCustomer = customers.find((c) => c._id === selectedCustomerId);

  const createBlankLine = React.useCallback((): PhoneOrderLine => {
    const p = products[0];
    const v = p?.variants[0];
    const cap = capColours[0];
    return {
      key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: p?._id || '',
      variantKey: v?.variantKey || '',
      capRequired: true,
      capColourId: cap?._id || '',
      secondaryCapColourId: cap?._id || '',
      selectedAccessoryCodes: [],
      quantityMode: 'PIECES',
      quantityValue: v?.minOrderQty || 250,
      customRateRupees: '',
      itemNotes: '',
    };
  }, [products, capColours]);

  React.useEffect(() => {
    if (lines.length === 0 && products.length > 0 && capColours.length > 0) {
      setLines([createBlankLine()]);
    }
  }, [lines.length, products.length, capColours.length, createBlankLine]);

  const loadCustomerLastOrder = () => {
    const prev = lastOrderData?.order;
    if (!prev) return;
    setLines(
      prev.items.map((item, idx) => ({
        key: `prev-${Date.now()}-${idx}`,
        productId: item.productId,
        variantKey: item.variantKey,
        capRequired: item.capRequired,
        capColourId: item.capColourId || capColours[0]?._id || '',
        secondaryCapColourId: item.secondaryCapColourId || capColours[0]?._id || '',
        selectedAccessoryCodes: item.accessories
          .filter((a) => a.state !== 'MANDATORY' && a.state !== 'INCLUDED_BY_DEFAULT')
          .map((a) => a.code),
        quantityMode: 'PIECES',
        quantityValue: item.quantityPieces,
        customRateRupees: '',
        itemNotes: '',
      }))
    );
    if (prev.customerNote) setCustomerNote(prev.customerNote);
  };

  const submitMutation = useMutation({
    mutationFn: (mode: 'RECEIVED' | 'CONFIRMED' | 'RELEASE') =>
      apiFetch<{ order: { _id: string } }>('/admin/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomerId,
          priority,
          customerNote,
          internalNotes,
          productionInstructions,
          autoConfirm: mode === 'CONFIRMED',
          autoReleaseToProduction: mode === 'RELEASE',
          items: lines.map((l) => ({
            productId: l.productId,
            variantKey: l.variantKey,
            capRequired: l.capRequired,
            capColourId: l.capRequired ? l.capColourId : undefined,
            secondaryCapColourId: l.capRequired ? l.secondaryCapColourId : undefined,
            selectedAccessories: l.selectedAccessoryCodes.map((code) => ({ code })),
            quantityMode: l.quantityMode,
            quantityValue: l.quantityValue,
            ...(l.customRateRupees.trim() !== '' && !Number.isNaN(Number(l.customRateRupees))
              ? { overrideUnitPricePaise: Math.round(Number(l.customRateRupees) * 100) }
              : {}),
            itemNotes: l.itemNotes,
          })),
        }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      navigate(`/admin/orders/${res.order._id}`);
    },
  });

  const totals = React.useMemo(() => {
    let pieces = 0;
    let paise = 0;
    for (const l of lines) {
      const p = products.find((x) => x._id === l.productId);
      const v = p?.variants.find((x) => x.variantKey === l.variantKey);
      const pcsPerPack = v?.piecesPerPack || v?.minOrderQty || 250;
      const qtyPcs = l.quantityMode === 'PACKS' ? l.quantityValue * pcsPerPack : l.quantityValue;
      pieces += qtyPcs;
      const unitRate =
        l.customRateRupees.trim() !== '' && !Number.isNaN(Number(l.customRateRupees))
          ? Math.round(Number(l.customRateRupees) * 100)
          : v?.pricePaise || 0;
      paise += unitRate * qtyPcs;
    }
    return { pieces, paise };
  }, [lines, products]);

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/admin/orders')}
          className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold text-[#185A2A]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Orders Queue
        </button>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-[#C45E08] text-xs font-bold">
          <PhoneCall className="w-3.5 h-3.5" /> Phone / Direct Order
        </span>
      </div>

      {/* Step 1: Customer Selection */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-base font-bold text-[#17212B]">1. Customer</h1>
          {selectedCustomer && lastOrderData?.order && (
            <button
              type="button"
              onClick={loadCustomerLastOrder}
              className="min-h-[38px] px-3 rounded-xl bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Load Last Order ({lastOrderData.order.orderNumber})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={custSearch}
              onChange={(e) => setCustSearch(e.target.value)}
              placeholder="Search customer name, mobile, city..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-semibold"
          >
            <option value="">-- Choose Customer ({filteredCustomers.length}) --</option>
            {filteredCustomers.map((c) => (
              <option key={c._id} value={c._id}>
                {c.companyName} ({c.customerCode} · {c.mobile} · {c.city})
              </option>
            ))}
          </select>
        </div>

        {selectedCustomer && (
          <div className="p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-sm text-[#17212B]">{selectedCustomer.companyName}</strong> ·{' '}
              <span className="text-gray-600">{selectedCustomer.city}, {selectedCustomer.state}</span>
            </div>
            <span className="font-bold text-[#287A38]">{selectedCustomer.mobile}</span>
          </div>
        )}
      </section>

      {/* Step 2: Visual Product Line Builder */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#17212B]">2. Bottles & Quantities</h2>
          <button
            type="button"
            onClick={() => setLines([...lines, createBlankLine()])}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#287A38] text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add Bottle
          </button>
        </div>

        <div className="space-y-4">
          {lines.map((line, idx) => {
            const p = products.find((x) => x._id === line.productId);
            const v = p?.variants.find((x) => x.variantKey === line.variantKey) || p?.variants[0];
            const pcsPerPack = v?.piecesPerPack || v?.minOrderQty || 250;
            const totalLinePieces = line.quantityMode === 'PACKS' ? line.quantityValue * pcsPerPack : line.quantityValue;
            const selectedCap = capColours.find((c) => c._id === line.capColourId);
            const secondaryCap = capColours.find((c) => c._id === line.secondaryCapColourId);
            const pickerOpen = productPickerLineKey === line.key;
            const optionalAccs = (p?.accessoryRules || []).filter(
              (r) => r.state === 'OPTIONAL' || r.state === 'OPTIONAL_EXTRA' || r.state === 'REQUIRES_ADMIN_CONFIRMATION'
            );

            return (
              <div key={line.key} className="p-3.5 rounded-2xl border border-[#E4E7EC] bg-[#F7F8FA]/60 space-y-3">
                {/* Header: Bottle Visual + Name + Change Bottle + Duplicate/Remove */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                      <BottlePreview
                        imageUrl={p?.images?.main}
                        productName={p?.name || 'Bottle'}
                        slug={p?.slug}
                        bodyColour={v?.bodyColour || 'White'}
                        capColourHex={selectedCap?.hex || '#287A38'}
                        capRequired={line.capRequired}
                        isTwinNeck={p?.restrictions?.dualNeck}
                        secondaryCapHex={secondaryCap?.hex}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[#185A2A] bg-[#EDF5EF] px-2 py-0.5 rounded-full">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-extrabold text-[#17212B] truncate">{p?.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProdSearch('');
                          setProductPickerLineKey(pickerOpen ? null : line.key);
                        }}
                        className="mt-1 min-h-[32px] px-2.5 rounded-lg border border-[#287A38] bg-white text-[#185A2A] text-xs font-bold"
                      >
                        {pickerOpen ? 'Close Picker ▲' : 'Change Bottle ▼'}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLines([...lines, { ...line, key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }])
                      }
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#E4E7EC] bg-white text-xs font-semibold text-gray-700 inline-flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" /> Duplicate
                    </button>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                </div>

                {/* Visual Product Grid Picker (Expandable) */}
                {pickerOpen && (
                  <div className="p-3 rounded-xl bg-white border border-[#287A38]/40 space-y-2.5">
                    <div className="relative">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={prodSearch}
                        onChange={(e) => setProdSearch(e.target.value)}
                        placeholder="Filter bottle by name or code..."
                        className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#E4E7EC] text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2 max-h-60 overflow-y-auto pr-1">
                      {filteredProducts.map((prod) => {
                        const selected = prod._id === line.productId;
                        return (
                          <button
                            key={prod._id}
                            type="button"
                            onClick={() => {
                              const nextV = prod.variants[0];
                              const next = [...lines];
                              next[idx] = {
                                ...line,
                                productId: prod._id,
                                variantKey: nextV?.variantKey || '',
                                capRequired: true,
                                selectedAccessoryCodes: [],
                                quantityMode: 'PIECES',
                                quantityValue: nextV?.minOrderQty || 250,
                              };
                              setLines(next);
                              setProductPickerLineKey(null);
                            }}
                            className={`rounded-xl border p-1.5 text-left transition-all ${
                              selected
                                ? 'border-[#287A38] ring-2 ring-[#287A38]/30 bg-[#EDF5EF]'
                                : 'border-[#E4E7EC] bg-white hover:border-[#287A38]'
                            }`}
                          >
                            <div className="aspect-square rounded-lg overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] mb-1">
                              <BottlePreview
                                imageUrl={prod.images?.main}
                                productName={prod.name}
                                slug={prod.slug}
                                bodyColour={prod.variants[0]?.bodyColour || 'White'}
                                groupMode={true}
                              />
                            </div>
                            <p className="text-[11px] font-bold text-[#17212B] leading-tight line-clamp-2">
                              {prod.name}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Visual Size / Capacity Pills */}
                <div>
                  <p className="text-[11px] font-bold uppercase text-gray-500 mb-1.5">Size & Body Colour</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(p?.variants || []).map((vr) => {
                      const active = vr.variantKey === v?.variantKey;
                      return (
                        <button
                          key={vr.variantKey}
                          type="button"
                          onClick={() => {
                            const next = [...lines];
                            next[idx] = {
                              ...line,
                              variantKey: vr.variantKey,
                              quantityMode: 'PIECES',
                              quantityValue: vr.minOrderQty || line.quantityValue,
                            };
                            setLines(next);
                          }}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#287A38] text-white border-[#287A38]'
                              : 'bg-white text-[#17212B] border-[#E4E7EC] hover:border-[#287A38]'
                          }`}
                        >
                          {vr.label}
                          {vr.bodyColour !== 'White' ? ` · ${vr.bodyColour}` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Visual Cap Colour Swatches */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase text-gray-500">
                      Cap Colour {selectedCap && line.capRequired ? `— ${selectedCap.name}` : ''}
                    </p>
                    {p?.allowWithoutCap && !p.capMandatory && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...lines];
                          next[idx] = { ...line, capRequired: !line.capRequired };
                          setLines(next);
                        }}
                        className={`min-h-[30px] px-2.5 rounded-lg border text-xs font-bold ${
                          !line.capRequired
                            ? 'bg-orange-100 border-[#F58220] text-[#C45E08]'
                            : 'bg-white border-[#E4E7EC] text-gray-600'
                        }`}
                      >
                        {line.capRequired ? 'Switch to Without Cap' : 'Without Cap (Active)'}
                      </button>
                    )}
                  </div>

                  {line.capRequired && (
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                      {capColours.map((cap) => {
                        const active = line.capColourId === cap._id;
                        return (
                          <button
                            key={cap._id}
                            type="button"
                            onClick={() => {
                              const next = [...lines];
                              next[idx] = { ...line, capColourId: cap._id };
                              setLines(next);
                            }}
                            className={`p-1 rounded-xl border bg-white flex flex-col items-center gap-0.5 relative ${
                              active ? 'border-[#287A38] ring-2 ring-[#287A38]/25' : 'border-[#E4E7EC]'
                            }`}
                          >
                            {active && (
                              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <div className="w-7 h-7 rounded-md overflow-hidden">
                              <CapSwatchPhoto imageUrl={cap.imageUrl} name={cap.name} hex={cap.hex} />
                            </div>
                            <span className="text-[9px] font-semibold text-[#17212B] truncate w-full text-center">
                              {cap.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {p?.restrictions?.dualNeck && line.capRequired && (
                    <div className="pt-1">
                      <p className="text-[11px] font-bold uppercase text-[#C45E08] mb-1">2nd Neck Cap Colour</p>
                      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                        {capColours.map((cap) => {
                          const active = line.secondaryCapColourId === cap._id;
                          return (
                            <button
                              key={cap._id}
                              type="button"
                              onClick={() => {
                                const next = [...lines];
                                next[idx] = { ...line, secondaryCapColourId: cap._id };
                                setLines(next);
                              }}
                              className={`p-1 rounded-xl border bg-white flex flex-col items-center gap-0.5 ${
                                active ? 'border-[#F58220] ring-2 ring-[#F58220]/25' : 'border-[#E4E7EC]'
                              }`}
                            >
                              <div className="w-6 h-6 rounded-md overflow-hidden">
                                <CapSwatchPhoto imageUrl={cap.imageUrl} name={cap.name} hex={cap.hex} />
                              </div>
                              <span className="text-[9px] font-semibold truncate w-full text-center">{cap.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quantity Stepper + Packs/Pcs + Accessories + Rate */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E4E7EC]">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-0.5">
                      {(['PIECES', 'PACKS'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            if (line.quantityMode === m) return;
                            const next = [...lines];
                            next[idx] = {
                              ...line,
                              quantityMode: m,
                              quantityValue:
                                m === 'PACKS'
                                  ? Math.max(1, Math.round(line.quantityValue / pcsPerPack))
                                  : line.quantityValue * pcsPerPack,
                            };
                            setLines(next);
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold ${
                            line.quantityMode === m ? 'bg-[#287A38] text-white' : 'text-gray-600'
                          }`}
                        >
                          {m === 'PIECES' ? 'Pcs' : 'Packs'}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex items-center rounded-xl border border-[#E4E7EC] bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          const step = line.quantityMode === 'PACKS' ? 1 : pcsPerPack;
                          const next = [...lines];
                          next[idx] = { ...line, quantityValue: Math.max(1, line.quantityValue - step) };
                          setLines(next);
                        }}
                        className="w-9 h-9 flex items-center justify-center hover:bg-gray-100"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={line.quantityValue}
                        onChange={(e) => {
                          const next = [...lines];
                          next[idx] = { ...line, quantityValue: Math.max(1, Number(e.target.value) || 1) };
                          setLines(next);
                        }}
                        className="w-20 h-9 text-center text-sm font-extrabold border-x border-[#E4E7EC]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const step = line.quantityMode === 'PACKS' ? 1 : pcsPerPack;
                          const next = [...lines];
                          next[idx] = { ...line, quantityValue: line.quantityValue + step };
                          setLines(next);
                        }}
                        className="w-9 h-9 flex items-center justify-center hover:bg-gray-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {[1, 2, 5].map((pk) => (
                      <button
                        key={pk}
                        type="button"
                        onClick={() => {
                          const next = [...lines];
                          next[idx] = {
                            ...line,
                            quantityValue: line.quantityMode === 'PACKS' ? pk : pk * pcsPerPack,
                          };
                          setLines(next);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#E4E7EC] hover:border-[#287A38] text-xs font-bold"
                      >
                        {pk} pk
                      </button>
                    ))}

                    <span className="text-xs font-bold text-[#185A2A]">
                      = {totalLinePieces.toLocaleString('en-IN')} pcs
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {optionalAccs.map((acc) => {
                      const active = line.selectedAccessoryCodes.includes(acc.code);
                      return (
                        <button
                          key={acc.code}
                          type="button"
                          onClick={() => {
                            const next = [...lines];
                            next[idx] = {
                              ...line,
                              selectedAccessoryCodes: active
                                ? line.selectedAccessoryCodes.filter((c) => c !== acc.code)
                                : [...line.selectedAccessoryCodes, acc.code],
                            };
                            setLines(next);
                          }}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 ${
                            active
                              ? 'bg-[#287A38] text-white border-[#287A38]'
                              : 'bg-white text-gray-700 border-[#E4E7EC]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />} {acc.label}
                        </button>
                      );
                    })}

                    <input
                      type="number"
                      step="0.05"
                      value={line.customRateRupees}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, customRateRupees: e.target.value };
                        setLines(next);
                      }}
                      placeholder={`Rate ₹ (${((v?.pricePaise || 0) / 100).toFixed(2)})`}
                      className="w-36 min-h-[34px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Step 3: Notes & Direct Workflow Submit */}
      <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
        <h2 className="text-base font-bold text-[#17212B]">3. Instructions & Action</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'NORMAL' | 'HIGH' | 'URGENT')}
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-semibold"
          >
            <option value="NORMAL">Priority: Normal</option>
            <option value="HIGH">Priority: High</option>
            <option value="URGENT">Priority: Urgent</option>
          </select>
          <input
            type="text"
            value={customerNote}
            onChange={(e) => setCustomerNote(e.target.value)}
            placeholder="Customer note (receipt)"
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <input
            type="text"
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Internal admin note"
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <input
            type="text"
            value={productionInstructions}
            onChange={(e) => setProductionInstructions(e.target.value)}
            placeholder="Production instructions"
            className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
        </div>

        <div className="p-3 rounded-xl bg-[#EDF5EF] flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-[#185A2A]">
          <span>
            {lines.length} product(s) · {totals.pieces.toLocaleString('en-IN')} total pcs
          </span>
          <span>Est. Value: {formatINR(totals.paise)}</span>
        </div>

        {submitMutation.isError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
            {(submitMutation.error as Error).message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            disabled={!selectedCustomerId || submitMutation.isPending}
            onClick={() => submitMutation.mutate('RECEIVED')}
            className="min-h-[48px] px-4 rounded-xl border border-[#E4E7EC] bg-white hover:bg-gray-50 font-bold text-sm disabled:opacity-50"
          >
            Save as Received
          </button>
          <button
            type="button"
            disabled={!selectedCustomerId || submitMutation.isPending}
            onClick={() => submitMutation.mutate('CONFIRMED')}
            className="min-h-[48px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white font-bold text-sm disabled:opacity-50"
          >
            Confirm Order
          </button>
          <button
            type="button"
            disabled={!selectedCustomerId || submitMutation.isPending}
            onClick={() => submitMutation.mutate('RELEASE')}
            className="min-h-[48px] px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-sm disabled:opacity-50"
          >
            Confirm & Release to Production
          </button>
        </div>
      </section>
    </div>
  );
};
