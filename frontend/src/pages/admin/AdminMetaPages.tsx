import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Upload, FileDown, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { apiFetch, apiUrl, formatINR } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { AccessoryIcon, CapSwatchPhoto } from '../../components/BottlePreview';
import { RupeeInput } from '../../components/RupeeInput';
import { StatusBadge } from '../../components/StatusBadge';

/* 1. Categories Page */
export const AdminCategoriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [name, setName] = React.useState('');
  const [nameHi, setNameHi] = React.useState('');

  const { data } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () =>
      apiFetch<{ categories: Array<{ _id: string; name: string; nameHi: string; slug: string; sortOrder: number; isActive: boolean }> }>(
        '/admin/categories'
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name, nameHi, slug: name.toLowerCase().replace(/\s+/g, '-') }),
      }),
    onSuccess: () => {
      setName('');
      setNameHi('');
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (cat: { _id: string; isActive: boolean }) =>
      apiFetch(`/admin/categories/${cat._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !cat.isActive }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-categories'] }),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#17212B]">Dynamic Categories</h1>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 flex flex-wrap gap-2.5">
        <input
          type="text"
          placeholder="Category Name (EN)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        />
        <input
          type="text"
          placeholder="Hindi Name (Optional)"
          value={nameHi}
          onChange={(e) => setNameHi(e.target.value)}
          className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        />
        <button
          type="button"
          disabled={!name.trim()}
          onClick={() => createMutation.mutate()}
          className="min-h-[44px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center gap-1 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> Add Category
        </button>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl divide-y divide-[#E4E7EC]">
        {(data?.categories || []).map((c) => (
          <div key={c._id} className="p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#17212B]">
                {c.name} {c.nameHi ? `(${c.nameHi})` : ''}
              </p>
              <p className="text-xs text-gray-500">Slug: {c.slug}</p>
            </div>
            <button
              type="button"
              onClick={() => toggleMutation.mutate(c)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border ${
                c.isActive ? 'bg-green-50 border-green-200 text-green-800' : 'bg-gray-100 border-gray-200 text-gray-600'
              }`}
            >
              {c.isActive ? 'Active' : 'Hidden'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* 2. Caps & Accessories Page */
export const AdminAccessoriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [newCapName, setNewCapName] = React.useState('');
  const [newCapHex, setNewCapHex] = React.useState('#287A38');
  const [newAccName, setNewAccName] = React.useState('');
  const [newAccPrice, setNewAccPrice] = React.useState(100);

  const { data: capData } = useQuery({
    queryKey: ['admin-cap-colours'],
    queryFn: () =>
      apiFetch<{ capColours: Array<{ _id: string; code: string; name: string; hex: string; imageUrl?: string }> }>(
        '/admin/cap-colours'
      ),
  });
  const { data: accData } = useQuery({
    queryKey: ['admin-accessories'],
    queryFn: () =>
      apiFetch<{ accessories: Array<{ _id: string; code: string; name: string; defaultPricePaise: number; imageUrl?: string }> }>(
        '/admin/accessories'
      ),
  });

  const addCapMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/cap-colours', {
        method: 'POST',
        body: JSON.stringify({
          code: newCapName.trim().toUpperCase().replace(/\s+/g, '_'),
          name: newCapName.trim(),
          catalogueLabel: newCapName.trim(),
          hex: newCapHex,
        }),
      }),
    onSuccess: () => {
      setNewCapName('');
      queryClient.invalidateQueries({ queryKey: ['admin-cap-colours'] });
    },
  });

  const addAccMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/accessories', {
        method: 'POST',
        body: JSON.stringify({
          code: newAccName.trim().toUpperCase().replace(/\s+/g, '_'),
          type: 'OTHER',
          name: newAccName.trim(),
          defaultPricePaise: newAccPrice,
        }),
      }),
    onSuccess: () => {
      setNewAccName('');
      queryClient.invalidateQueries({ queryKey: ['admin-accessories'] });
    },
  });

  const handleUpload = async (kind: 'cap-colours' | 'accessories', id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('entityType', kind);
    fd.append('entityId', id);
    const up = await apiFetch<{ asset: { url: string; publicId: string } }>('/admin/media/upload', {
      method: 'POST',
      body: fd,
    });
    await apiFetch(`/admin/${kind}/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ imageUrl: up.asset.url, cloudinaryPublicId: up.asset.publicId }),
    });
    queryClient.invalidateQueries({ queryKey: [kind === 'cap-colours' ? 'admin-cap-colours' : 'admin-accessories'] });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-xl font-bold text-[#17212B]">Cap Colours</h1>
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 flex flex-wrap gap-2 items-center">
          <input
            type="text"
            placeholder="New Cap Colour (e.g. Silver)"
            value={newCapName}
            onChange={(e) => setNewCapName(e.target.value)}
            className="flex-1 min-w-[160px] min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <input
            type="color"
            value={newCapHex}
            onChange={(e) => setNewCapHex(e.target.value)}
            className="w-12 h-10 rounded-lg border border-[#E4E7EC] cursor-pointer"
          />
          <button
            type="button"
            disabled={!newCapName.trim()}
            onClick={() => addCapMutation.mutate()}
            className="min-h-[42px] px-4 rounded-xl bg-[#287A38] text-white text-xs sm:text-sm font-bold disabled:opacity-50"
          >
            + Add Cap Colour
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(capData?.capColours || []).map((c) => (
            <div key={c._id} className="bg-white border border-[#E4E7EC] rounded-2xl p-3 text-center space-y-2">
              <div className="w-12 h-12 mx-auto flex items-center justify-center">
                <CapSwatchPhoto imageUrl={c.imageUrl} name={c.name} hex={c.hex} className="w-12 h-12" />
              </div>
              <p className="text-sm font-bold text-[#17212B]">{c.name}</p>
              <p className="text-[11px] text-gray-400">{c.code}</p>
              <label className="min-h-[36px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3" /> Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload('cap-colours', c._id, f);
                  }}
                />
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#17212B]">Accessories Master</h2>
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 flex flex-wrap gap-2 items-center">
          <input
            type="text"
            placeholder="New Accessory Name"
            value={newAccName}
            onChange={(e) => setNewAccName(e.target.value)}
            className="flex-1 min-w-[160px] min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">₹</span>
            <RupeeInput
              paise={newAccPrice}
              onChangePaise={setNewAccPrice}
              placeholder="Rate (₹)"
              className="w-32 min-h-[42px] pl-7 pr-3 rounded-xl border border-[#E4E7EC] text-sm font-bold tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={!newAccName.trim()}
            onClick={() => addAccMutation.mutate()}
            className="min-h-[42px] px-4 rounded-xl bg-[#287A38] text-white text-xs sm:text-sm font-bold disabled:opacity-50"
          >
            + Add Accessory
          </button>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-2xl divide-y divide-[#E4E7EC]">
          {(accData?.accessories || []).map((a) => (
            <div key={a._id} className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#F7F8FA] border border-[#E4E7EC] flex items-center justify-center shrink-0">
                  <AccessoryIcon code={a.code} imageUrl={a.imageUrl} />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#17212B]">{a.name}</p>
                  <p className="text-xs text-gray-500">
                    {a.code} · Default Rate: ₹{(a.defaultPricePaise / 100).toFixed(2)}
                  </p>
                </div>
              </div>
              <label className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload('accessories', a._id, f);
                  }}
                />
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 3. Reports & Financial Analytics Page */
export const AdminReportsPage: React.FC = () => {
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [customerId, setCustomerId] = React.useState('');
  const [productId, setProductId] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [source, setSource] = React.useState('');
  const [priority, setPriority] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [reportTab, setReportTab] = React.useState<'khata' | 'orders' | 'production' | 'trends'>('khata');
  const [downloadingExcel, setDownloadingExcel] = React.useState(false);

  const { data: custData } = useQuery({
    queryKey: ['admin-customers-list'],
    queryFn: () =>
      apiFetch<{ customers: Array<{ _id: string; companyName: string; customerCode: string }> }>('/admin/customers'),
  });

  const { data: prodData } = useQuery({
    queryKey: ['admin-products-list'],
    queryFn: () =>
      apiFetch<{ products: Array<{ _id: string; name: string; modelCode: string }> }>('/admin/products'),
  });

  const buildFilterParams = () => {
    const p = new URLSearchParams();
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    if (customerId) p.set('customerId', customerId);
    if (productId) p.set('productId', productId);
    if (status) p.set('status', status);
    if (source) p.set('source', source);
    if (priority) p.set('priority', priority);
    if (search.trim()) p.set('search', search.trim());
    return p;
  };

  const applyDatePreset = (preset: 'today' | '7d' | 'month' | '30d' | 'all') => {
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
      return;
    }
    if (preset === 'today') {
      const t = fmt(now);
      setDateFrom(t);
      setDateTo(t);
      return;
    }
    if (preset === '7d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setDateFrom(fmt(start));
      setDateTo(fmt(now));
      return;
    }
    if (preset === '30d') {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      setDateFrom(fmt(start));
      setDateTo(fmt(now));
      return;
    }
    if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(fmt(start));
      setDateTo(fmt(now));
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ['admin-reports', dateFrom, dateTo, customerId, productId, status, source, priority, search],
    queryFn: () => {
      const p = buildFilterParams();
      return apiFetch<{
        reports: {
          financialSummary: {
            totalOrders: number;
            totalPieces: number;
            totalAmountPaise: number;
            totalPaidPaise?: number;
            totalKhataDuePaise?: number;
            confirmedAmountPaise: number;
            completedAmountPaise: number;
            pendingAmountPaise: number;
            avgOrderValuePaise: number;
          };
          dailyOrders: Array<{ _id: string; orders: number; pieces: number; amountPaise: number }>;
          customerWise: Array<{
            _id: string;
            customerId?: string;
            companyName: string;
            contactName?: string;
            mobile?: string;
            city?: string;
            orders: number;
            pieces: number;
            amountPaise: number;
            paidPaise?: number;
            duePaise?: number;
          }>;
          productWise: Array<{ _id: string; modelCode: string; pieces: number; amountPaise: number }>;
          capacityWise: Array<{ _id: string; pieces: number; amountPaise: number }>;
          capColourWise: Array<{ _id: string; pieces: number }>;
          accessoryWise: Array<{ _id: string; quantity: number }>;
          pendingOrders: Array<{ _id: string; orderNumber: string; status: string; totalQuantityPieces: number }>;
          productionCompletion: Array<{ _id: string; count: number }>;
          frequentConfigs: Array<{
            _id: { product: string; capacity: string; body: string; cap: string };
            orders: number;
            pieces: number;
            amountPaise: number;
          }>;
          sourceWise?: Array<{ _id: string; orders: number; pieces: number; amountPaise: number }>;
          statusWise?: Array<{ _id: string; orders: number; pieces: number; amountPaise: number }>;
          orderLedger: Array<{
            _id: string;
            orderNumber: string;
            createdAt: string;
            status: string;
            priority: string;
            source: string;
            totalLines: number;
            totalQuantityPieces: number;
            totalAmountPaise: number;
            paidAmountPaise?: number;
            paymentStatus?: 'UNPAID' | 'PARTIAL' | 'PAID';
            customerSnapshot: {
              customerCode: string;
              companyName: string;
              contactName: string;
              mobile: string;
              city: string;
            };
            items: Array<{ productName: string; capacityLabel: string; quantityPieces: number; lineTotalPaise: number }>;
          }>;
        };
      }>(`/admin/reports?${p.toString()}`);
    },
  });

  const r = data?.reports;
  const fin = r?.financialSummary;

  const exportExcel = async () => {
    try {
      setDownloadingExcel(true);
      const p = buildFilterParams();
      const url = apiUrl(`/admin/reports/export.xlsx?${p.toString()}`);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error('Excel export failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `amba-plastolite-report-${dateFrom || 'all'}-to-${dateTo || 'latest'}.xlsx`;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } finally {
      setDownloadingExcel(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#17212B]">Financial & Operational Reports</h1>
          <p className="text-xs text-gray-500">Multi-filter business analysis & structured Excel (.xlsx) export</p>
        </div>
        <button
          type="button"
          disabled={downloadingExcel || isLoading}
          onClick={exportExcel}
          className="min-h-[44px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <FileSpreadsheet className="w-4 h-4" /> {downloadingExcel ? 'Preparing Excel...' : 'Download Excel (.xlsx)'}
        </button>
      </div>

      {/* Combined Filters Bar */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-gray-500 mr-1">Quick Range:</span>
          {[
            { key: 'today', label: 'Today' },
            { key: '7d', label: 'Last 7 Days' },
            { key: 'month', label: 'This Month' },
            { key: '30d', label: 'Last 30 Days' },
            { key: 'all', label: 'All Time' },
          ].map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyDatePreset(preset.key as 'today' | '7d' | 'month' | '30d' | 'all')}
              className="px-3 py-1.5 rounded-full border border-[#E4E7EC] bg-[#F7F8FA] hover:border-[#287A38] text-xs font-bold text-[#17212B]"
            >
              {preset.label}
            </button>
          ))}
          {(dateFrom || dateTo || customerId || productId || status || source || priority || search) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setCustomerId('');
                setProductId('');
                setStatus('');
                setSource('');
                setPriority('');
                setSearch('');
              }}
              className="ml-auto px-3 py-1.5 rounded-full border border-red-200 bg-red-50 text-xs font-bold text-red-700 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Clear Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="text-xs font-semibold text-gray-600">
            From Date
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-600">
            To Date
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Customer
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm bg-white"
            >
              <option value="">All Customers</option>
              {(custData?.customers || []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.companyName} ({c.customerCode})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Product
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm bg-white"
            >
              <option value="">All Products</option>
              {(prodData?.products || []).map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Order Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm bg-white"
            >
              <option value="">All Active (Excl. Cancelled)</option>
              <option value="ALL">All Including Cancelled</option>
              <option value="RECEIVED">Received</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="RELEASED_TO_PRODUCTION">Released to Production</option>
              <option value="IN_PRODUCTION">In Production</option>
              <option value="READY">Ready</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Order Source
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm bg-white"
            >
              <option value="">All Channels</option>
              <option value="CUSTOMER_WEB">Customer App</option>
              <option value="ADMIN_PHONE">Admin Phone Order</option>
              <option value="REPEAT_ORDER">Repeat Order</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Priority
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm bg-white"
            >
              <option value="">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="NORMAL">Normal</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-600">
            Search
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order #, company, product..."
              className="mt-1 w-full min-h-[40px] px-2.5 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </label>
        </div>
      </div>

      {isLoading || !r ? (
        <div className="p-6 text-sm text-gray-500">Generating financial &amp; operational reports...</div>
      ) : (
        <>
          {/* Clean 4-Card Financial & Khata Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4">
              <p className="text-xs font-semibold text-gray-500">Total Business</p>
              <p className="text-2xl font-extrabold text-[#17212B] tabular-nums mt-1">
                {formatINR(fin?.totalAmountPaise || 0)}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5 tabular-nums">
                {fin?.totalOrders || 0} orders · {(fin?.totalPieces || 0).toLocaleString('en-IN')} pcs
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4">
              <p className="text-xs font-semibold text-gray-500">Collected (Received)</p>
              <p className="text-2xl font-extrabold text-[#185A2A] tabular-nums mt-1">
                {formatINR(fin?.totalPaidPaise || 0)}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">Payment received</p>
            </div>
            <div className="bg-white border border-orange-200 bg-orange-50/40 rounded-2xl p-4">
              <p className="text-xs font-bold text-[#9A3412]">Khata Due (Baaki)</p>
              <p className="text-2xl font-extrabold text-[#C45E08] tabular-nums mt-1">
                {formatINR(fin?.totalKhataDuePaise || 0)}
              </p>
              <p className="text-[11px] text-[#9A3412] mt-0.5 tabular-nums">
                {r.customerWise.filter((c) => (c.duePaise || 0) > 0).length} parties pending
              </p>
            </div>
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4">
              <p className="text-xs font-semibold text-gray-500">Avg. Order Deal</p>
              <p className="text-2xl font-extrabold text-[#17212B] tabular-nums mt-1">
                {formatINR(fin?.avgOrderValuePaise || 0)}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5 tabular-nums">
                Completed: {formatINR(fin?.completedAmountPaise || 0)}
              </p>
            </div>
          </div>

          {/* 4 Logical Report Section Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { key: 'khata', label: `Khata & Parties (${r.customerWise.filter((c) => (c.duePaise || 0) > 0).length} Due)` },
              { key: 'orders', label: `Orders & Deals (${r.orderLedger.length})` },
              { key: 'production', label: 'Production & Material' },
              { key: 'trends', label: 'Daily & Channels' },
            ].map((tb) => (
              <button
                key={tb.key}
                type="button"
                onClick={() => setReportTab(tb.key as typeof reportTab)}
                className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-bold shrink-0 border transition-colors ${
                  reportTab === tb.key
                    ? 'bg-[#287A38] text-white border-[#287A38]'
                    : 'bg-white text-[#17212B] border-[#E4E7EC] hover:border-[#287A38]'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {reportTab === 'khata' && (
            <div className="space-y-4">
              {/* Pending Khata Parties List */}
              <div className="bg-white border border-orange-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#17212B]">Baaki Khata Parties (Pending Payments)</h2>
                    <p className="text-xs text-gray-500">Customers with unpaid or partial balance, highest due first</p>
                  </div>
                  <Link
                    to="/admin/orders?payment=DUE"
                    className="min-h-[36px] px-3 rounded-lg bg-orange-50 border border-orange-200 text-xs font-bold text-[#9A3412] inline-flex items-center"
                  >
                    Open Unpaid Orders →
                  </Link>
                </div>

                {r.customerWise.filter((c) => (c.duePaise || 0) > 0).length === 0 ? (
                  <p className="text-sm text-[#185A2A] font-semibold py-2">All customer payments are clear in this period!</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E4E7EC] text-left text-gray-500">
                          <th className="py-2 pr-2">Party / Mobile</th>
                          <th className="py-2 px-2 text-right">Orders</th>
                          <th className="py-2 px-2 text-right">Total Billed</th>
                          <th className="py-2 px-2 text-right">Paid</th>
                          <th className="py-2 px-2 text-right">Baaki Due</th>
                          <th className="py-2 pl-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {r.customerWise
                          .filter((c) => (c.duePaise || 0) > 0)
                          .map((c) => (
                            <tr key={c._id}>
                              <td className="py-2.5 pr-2">
                                <p className="font-bold text-[#17212B]">{c.companyName}</p>
                                <p className="text-[11px] text-gray-500">
                                  {c._id} · {c.mobile || ''} {c.city ? `· ${c.city}` : ''}
                                </p>
                              </td>
                              <td className="py-2.5 px-2 text-right font-semibold tabular-nums">{c.orders}</td>
                              <td className="py-2.5 px-2 text-right font-semibold tabular-nums">
                                {formatINR(c.amountPaise || 0)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-semibold text-[#185A2A] tabular-nums">
                                {formatINR(c.paidPaise || 0)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-extrabold text-[#C45E08] tabular-nums">
                                {formatINR(c.duePaise || 0)}
                              </td>
                              <td className="py-2.5 pl-2 text-right whitespace-nowrap space-x-1.5">
                                {c.mobile && (
                                  <a
                                    href={`tel:${c.mobile}`}
                                    className="px-2.5 py-1 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-block"
                                  >
                                    Call
                                  </a>
                                )}
                                <Link
                                  to={`/admin/orders?search=${encodeURIComponent(c._id)}&payment=DUE`}
                                  className="px-2.5 py-1 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-block"
                                >
                                  Orders
                                </Link>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* All Customers Financial Summary */}
              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">All Customers Financial Summary</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E7EC] text-left text-gray-500">
                        <th className="py-2 pr-2">Customer</th>
                        <th className="py-2 px-2 text-right">Orders</th>
                        <th className="py-2 px-2 text-right">Pieces</th>
                        <th className="py-2 px-2 text-right">Billed</th>
                        <th className="py-2 px-2 text-right">Paid</th>
                        <th className="py-2 pl-2 text-right">Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {r.customerWise.map((c) => (
                        <tr key={c._id}>
                          <td className="py-2 pr-2">
                            <p className="font-bold text-[#17212B] truncate max-w-[200px]">{c.companyName}</p>
                            <p className="text-[10px] text-gray-500">{c._id}{c.city ? ` · ${c.city}` : ''}</p>
                          </td>
                          <td className="py-2 px-2 text-right font-semibold tabular-nums">{c.orders}</td>
                          <td className="py-2 px-2 text-right font-semibold tabular-nums">{c.pieces.toLocaleString('en-IN')}</td>
                          <td className="py-2 px-2 text-right font-bold tabular-nums">{formatINR(c.amountPaise || 0)}</td>
                          <td className="py-2 px-2 text-right font-bold text-[#185A2A] tabular-nums">{formatINR(c.paidPaise || 0)}</td>
                          <td className="py-2 pl-2 text-right font-extrabold text-[#C45E08] tabular-nums">{formatINR(c.duePaise || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {reportTab === 'orders' && (
            <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-[#17212B]">Order-wise Price Deals &amp; Payment Ledger ({r.orderLedger.length})</h2>
              <div className="divide-y divide-gray-100">
                {r.orderLedger.map((o) => {
                  const due = Math.max(0, (o.totalAmountPaise || 0) - (o.paidAmountPaise || 0));
                  return (
                    <Link
                      key={o._id}
                      to={`/admin/orders/${o._id}`}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F7F8FA] px-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-[#185A2A] tabular-nums">{o.orderNumber}</span>
                          <StatusBadge status={o.status} />
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              o.paymentStatus === 'PAID'
                                ? 'bg-green-100 text-green-800'
                                : o.paymentStatus === 'PARTIAL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-orange-100 text-[#9A3412]'
                            }`}
                          >
                            {o.paymentStatus === 'PAID' ? 'Paid' : o.paymentStatus === 'PARTIAL' ? 'Partial' : 'Khata Due'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#17212B] mt-0.5">{o.customerSnapshot.companyName}</p>
                        <p className="text-[11px] text-gray-500">
                          {new Date(o.createdAt).toLocaleDateString('en-IN')} · {o.totalLines} lines · {o.totalQuantityPieces.toLocaleString('en-IN')} pcs
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block text-sm font-extrabold text-[#17212B] tabular-nums">
                          {formatINR(o.totalAmountPaise || 0)}
                        </span>
                        {due > 0 && (
                          <span className="block text-[11px] font-bold text-[#C45E08] tabular-nums">
                            Due: {formatINR(due)}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {reportTab === 'production' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">Product-wise Demand &amp; Revenue</h2>
                {r.productWise.slice(0, 12).map((p) => {
                  const maxP = Math.max(1, ...r.productWise.slice(0, 12).map((x) => x.pieces));
                  return (
                    <div key={p._id} className="space-y-1 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-gray-700 truncate">{p._id}</span>
                        <strong className="shrink-0">
                          {p.pieces.toLocaleString('en-IN')} pcs · {formatINR(p.amountPaise || 0)}
                        </strong>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#287A38]" style={{ width: `${Math.max(6, (p.pieces / maxP) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">Capacity-wise Demand</h2>
                {r.capacityWise.map((c) => {
                  const maxP = Math.max(1, ...r.capacityWise.map((x) => x.pieces));
                  return (
                    <div key={c._id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-700">{c._id}</span>
                        <strong>
                          {c.pieces.toLocaleString('en-IN')} pcs · {formatINR(c.amountPaise || 0)}
                        </strong>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#185A2A]" style={{ width: `${Math.max(6, (c.pieces / maxP) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">Cap Colour Requirements</h2>
                {r.capColourWise.map((c) => {
                  const maxP = Math.max(1, ...r.capColourWise.map((x) => x.pieces));
                  return (
                    <div key={c._id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-700">{c._id || 'Standard'}</span>
                        <strong>{c.pieces.toLocaleString('en-IN')} pcs</strong>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#F58220]" style={{ width: `${Math.max(6, (c.pieces / maxP) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">Accessory Requirements</h2>
                {r.accessoryWise.map((a) => {
                  const maxQ = Math.max(1, ...r.accessoryWise.map((x) => x.quantity));
                  return (
                    <div key={a._id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-700">{a._id}</span>
                        <strong>{a.quantity.toLocaleString('en-IN')} pcs</strong>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(6, (a.quantity / maxQ) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {reportTab === 'trends' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#17212B]">Daily Orders &amp; Deal Value</h2>
                {r.dailyOrders.slice(0, 10).map((d) => {
                  const maxP = Math.max(1, ...r.dailyOrders.slice(0, 10).map((x) => x.pieces));
                  return (
                    <div key={d._id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-700">{d._id}</span>
                        <strong>
                          {d.orders} ord · {d.pieces.toLocaleString('en-IN')} pcs · {formatINR(d.amountPaise || 0)}
                        </strong>
                      </div>
                      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#287A38]" style={{ width: `${Math.max(6, (d.pieces / maxP) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2">
                <h2 className="text-sm font-bold text-[#17212B]">Channel &amp; Stage Breakdown</h2>
                {(r.sourceWise || []).map((s) => (
                  <div key={s._id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                    <span className="font-semibold text-gray-700">{s._id.replace(/_/g, ' ')}</span>
                    <strong>{s.orders} ord · {formatINR(s.amountPaise || 0)}</strong>
                  </div>
                ))}
                {(r.statusWise || []).map((st) => (
                  <div key={st._id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                    <span className="text-gray-600">{st._id.replace(/_/g, ' ')}</span>
                    <strong>{st.orders} ord · {formatINR(st.amountPaise || 0)}</strong>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2">
                <h2 className="text-sm font-bold text-[#17212B]">Frequent Configurations</h2>
                {r.frequentConfigs.slice(0, 10).map((f, idx) => (
                  <div key={idx} className="flex justify-between text-xs py-1 border-b border-gray-100 gap-2">
                    <span className="truncate">{f._id.product} · {f._id.capacity} · {f._id.cap || 'No Cap'}</span>
                    <strong className="shrink-0">{f.orders}×</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/* 4. Staff Management Page */
export const AdminStaffPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAppStore();
  const [identifier, setIdentifier] = React.useState('');
  const [name, setName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [role, setRole] = React.useState<'ADMIN' | 'PRODUCTION'>('PRODUCTION');
  const [confirmTarget, setConfirmTarget] = React.useState<{
    _id: string;
    identifier: string;
    name: string;
    role: string;
    isActive: boolean;
  } | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () =>
      apiFetch<{ staff: Array<{ _id: string; identifier: string; name: string; role: string; isActive: boolean }> }>(
        '/admin/staff'
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          name,
          password,
          role,
          permissions: role === 'ADMIN' ? ['*'] : ['production:read', 'production:write'],
        }),
      }),
    onSuccess: () => {
      setIdentifier('');
      setName('');
      setPassword('');
      queryClient.invalidateQueries({ queryKey: ['admin-staff'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (s: { _id: string; isActive: boolean }) =>
      apiFetch(`/admin/staff/${s._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: () => {
      setConfirmTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-staff'] });
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#17212B]">Staff & Production Accounts</h1>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        <input
          type="text"
          placeholder="Login ID"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        />
        <input
          type="text"
          placeholder="Full Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as 'ADMIN' | 'PRODUCTION')}
          className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
        >
          <option value="PRODUCTION">Production Staff</option>
          <option value="ADMIN">Administrator</option>
        </select>
        <button
          type="button"
          disabled={!identifier || !name || password.length < 6 || createMutation.isPending}
          onClick={() => createMutation.mutate()}
          className="min-h-[44px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm disabled:opacity-50"
        >
          {createMutation.isPending ? 'Adding...' : 'Add Staff'}
        </button>
      </div>

      {createMutation.isError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {(createMutation.error as Error).message}
        </div>
      )}

      <div className="bg-white border border-[#E4E7EC] rounded-2xl divide-y divide-[#E4E7EC]">
        {(data?.staff || []).map((s) => {
          const isSelf = currentUser?.id === s._id || currentUser?.identifier === s.identifier;
          return (
            <div key={s._id} className="p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#17212B]">{s.name}</p>
                  {isSelf && (
                    <span className="px-2 py-0.5 rounded-full bg-[#EDF5EF] text-[#185A2A] text-[10px] font-bold">
                      You (Logged In)
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  ID: {s.identifier} · Role: {s.role}
                </p>
              </div>
              <button
                type="button"
                disabled={isSelf}
                title={isSelf ? 'Aap apna khud ka Admin account disable nahi kar sakte' : undefined}
                onClick={() => setConfirmTarget(s)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border disabled:opacity-50 disabled:cursor-not-allowed ${
                  s.isActive ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {s.isActive ? 'Active' : 'Disabled'}
              </button>
            </div>
          );
        })}
      </div>

      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
            <h2 className="text-base font-bold text-[#17212B]">
              {confirmTarget.isActive ? 'Disable Staff Account?' : 'Enable Staff Account?'}
            </h2>
            <p className="text-xs text-gray-600">
              {confirmTarget.isActive
                ? `Kya aap sure hain ki "${confirmTarget.name}" (${confirmTarget.role}) ko disable karna hai? Unka active session turant logout ho jayega.`
                : `Kya aap "${confirmTarget.name}" (${confirmTarget.role}) ko wapas enable karna chahte hain?`}
            </p>
            {toggleMutation.isError && (
              <p className="text-xs font-semibold text-red-600">{(toggleMutation.error as Error).message}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  toggleMutation.reset();
                  setConfirmTarget(null);
                }}
                className="min-h-[42px] rounded-xl border border-[#E4E7EC] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={toggleMutation.isPending}
                onClick={() => toggleMutation.mutate(confirmTarget)}
                className={`min-h-[42px] rounded-xl text-white text-sm font-bold disabled:opacity-50 ${
                  confirmTarget.isActive ? 'bg-red-600 hover:bg-red-700' : 'bg-[#287A38] hover:bg-[#185A2A]'
                }`}
              >
                {toggleMutation.isPending
                  ? 'Updating...'
                  : confirmTarget.isActive
                  ? 'Yes, Disable'
                  : 'Yes, Enable'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 5. Settings Page */
export const AdminSettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      apiFetch<{
        settings: {
          companyName: string;
          phone: string;
          whatsapp: string;
          pricingVisibility: 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED';
          showPricingOnProductionPdf: boolean;
          sessionLifetimeDays: number;
          whatsappNotificationsEnabled: boolean;
          branding?: { primary: string; primaryDark: string; accent: string };
        };
      }>('/admin/settings'),
  });

  const [form, setForm] = React.useState({
    companyName: 'Amba Plastolite',
    phone: '+91 98260 68066',
    whatsapp: '+91 98260 68066',
    pricingVisibility: 'HIDDEN' as 'HIDDEN' | 'CATALOGUE' | 'CUSTOMER_SPECIFIC' | 'ESTIMATED',
    showPricingOnProductionPdf: false,
    sessionLifetimeDays: 90,
    whatsappNotificationsEnabled: false,
    branding: { primary: '#287A38', primaryDark: '#185A2A', accent: '#F58220' },
  });

  React.useEffect(() => {
    if (data?.settings) {
      setForm({
        ...data.settings,
        branding: data.settings.branding || { primary: '#287A38', primaryDark: '#185A2A', accent: '#F58220' },
      });
    }
  }, [data?.settings]);

  const { data: auditData } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () =>
      apiFetch<{
        logs: Array<{
          _id: string;
          actorName: string;
          actorRole: string;
          action: string;
          entityType: string;
          createdAt: string;
        }>;
      }>('/admin/audit-logs'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-settings'] }),
  });

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-bold text-[#17212B]">Platform Settings</h1>
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-4">
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Customer Pricing Visibility</label>
          <select
            value={form.pricingVisibility}
            onChange={(e) => setForm({ ...form, pricingVisibility: e.target.value as typeof form.pricingVisibility })}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
          >
            <option value="HIDDEN">Hide all prices from customers (Default)</option>
            <option value="CATALOGUE">Show catalogue prices</option>
            <option value="CUSTOMER_SPECIFIC">Show customer-specific negotiated prices</option>
            <option value="ESTIMATED">Show estimated prices subject to confirmation</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Company Name</label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Session Lifetime (Days)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={form.sessionLifetimeDays}
              onChange={(e) => setForm({ ...form, sessionLifetimeDays: Number(e.target.value) })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className="text-xs font-bold text-gray-600">
            Primary Colour
            <input
              type="color"
              value={form.branding.primary}
              onChange={(e) => setForm({ ...form, branding: { ...form.branding, primary: e.target.value } })}
              className="block mt-1 w-full h-10 rounded-lg border border-[#E4E7EC]"
            />
          </label>
          <label className="text-xs font-bold text-gray-600">
            Primary Dark
            <input
              type="color"
              value={form.branding.primaryDark}
              onChange={(e) => setForm({ ...form, branding: { ...form.branding, primaryDark: e.target.value } })}
              className="block mt-1 w-full h-10 rounded-lg border border-[#E4E7EC]"
            />
          </label>
          <label className="text-xs font-bold text-gray-600">
            Accent Colour
            <input
              type="color"
              value={form.branding.accent}
              onChange={(e) => setForm({ ...form, branding: { ...form.branding, accent: e.target.value } })}
              className="block mt-1 w-full h-10 rounded-lg border border-[#E4E7EC]"
            />
          </label>
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium text-[#17212B]">
          <input
            type="checkbox"
            checked={form.showPricingOnProductionPdf}
            onChange={(e) => setForm({ ...form, showPricingOnProductionPdf: e.target.checked })}
            className="w-4 h-4 accent-[#287A38]"
          />
          Display customer pricing on Production Job Sheet PDF (disabled by default)
        </label>

        <label className="flex items-center gap-2.5 text-sm font-medium text-[#17212B]">
          <input
            type="checkbox"
            checked={form.whatsappNotificationsEnabled}
            onChange={(e) => setForm({ ...form, whatsappNotificationsEnabled: e.target.checked })}
            className="w-4 h-4 accent-[#287A38]"
          />
          Enable automated WhatsApp API notifications
        </label>

        {saveMutation.isError && (
          <p className="text-xs font-semibold text-red-600">{(saveMutation.error as Error).message}</p>
        )}

        <button
          type="button"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="min-h-[46px] px-6 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> {saveMutation.isSuccess ? 'Saved!' : 'Save Settings'}
        </button>
      </div>

      {/* Audit Trail */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-bold text-[#17212B]">Recent Audit Trail</h2>
        <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E7EC]">
          {(auditData?.logs || []).slice(0, 30).map((log) => (
            <div key={log._id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-[#17212B]">{log.action}</span>{' '}
                <span className="text-gray-500">({log.entityType})</span>
                <p className="text-gray-500">
                  by {log.actorName} ({log.actorRole})
                </p>
              </div>
              <span className="text-gray-400 shrink-0">{new Date(log.createdAt).toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
