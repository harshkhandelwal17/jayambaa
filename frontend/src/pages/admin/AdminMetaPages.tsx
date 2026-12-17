import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Upload, FileDown } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { AccessoryIcon, CapSwatchPhoto } from '../../components/BottlePreview';
import { RupeeInput } from '../../components/RupeeInput';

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

/* 3. Reports Page */
export const AdminReportsPage: React.FC = () => {
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-reports', dateFrom, dateTo],
    queryFn: () => {
      const p = new URLSearchParams();
      if (dateFrom) p.set('dateFrom', dateFrom);
      if (dateTo) p.set('dateTo', dateTo);
      return apiFetch<{
        reports: {
          dailyOrders: Array<{ _id: string; orders: number; pieces: number }>;
          customerWise: Array<{ _id: string; companyName: string; orders: number; pieces: number }>;
          productWise: Array<{ _id: string; modelCode: string; pieces: number }>;
          capacityWise: Array<{ _id: string; pieces: number }>;
          capColourWise: Array<{ _id: string; pieces: number }>;
          accessoryWise: Array<{ _id: string; quantity: number }>;
          pendingOrders: Array<{ _id: string; orderNumber: string; status: string; totalQuantityPieces: number }>;
          productionCompletion: Array<{ _id: string; count: number }>;
          frequentConfigs: Array<{
            _id: { product: string; capacity: string; body: string; cap: string };
            orders: number;
            pieces: number;
          }>;
        };
      }>(`/admin/reports?${p.toString()}`);
    },
  });

  const r = data?.reports;

  const exportCsv = () => {
    if (!r) return;
    const rows = ['Section,Item,Count,Pieces'];
    r.dailyOrders.forEach((d) => rows.push(`Daily,${d._id},${d.orders},${d.pieces}`));
    r.productWise.forEach((x) => rows.push(`Product,"${x._id}",-,${x.pieces}`));
    r.capColourWise.forEach((x) => rows.push(`CapColour,"${x._id}",-,${x.pieces}`));
    r.capacityWise.forEach((x) => rows.push(`Capacity,"${x._id}",-,${x.pieces}`));
    r.accessoryWise.forEach((x) => rows.push(`Accessory,"${x._id}",-,${x.quantity}`));
    r.customerWise.forEach((x) => rows.push(`Customer,"${x.companyName}",${x.orders},${x.pieces}`));
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amba-plastolite-reports.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#17212B]">Operational Reports</h1>
        <button
          type="button"
          onClick={exportCsv}
          className="min-h-[42px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
        >
          <FileDown className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 flex flex-wrap gap-2.5 items-center">
        <label className="text-xs font-semibold text-gray-600">
          From
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="ml-2 min-h-[40px] px-2 rounded-lg border border-[#E4E7EC]" />
        </label>
        <label className="text-xs font-semibold text-gray-600">
          To
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="ml-2 min-h-[40px] px-2 rounded-lg border border-[#E4E7EC]" />
        </label>
      </div>

      {isLoading || !r ? (
        <div className="p-6 text-sm text-gray-500">Generating reports...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#17212B]">Daily Orders</h2>
            {r.dailyOrders.slice(0, 8).map((d) => {
              const maxP = Math.max(1, ...r.dailyOrders.slice(0, 8).map((x) => x.pieces));
              return (
                <div key={d._id} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-gray-700">{d._id}</span>
                    <strong>{d.orders} orders · {d.pieces.toLocaleString('en-IN')} pcs</strong>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#287A38]" style={{ width: `${Math.max(6, (d.pieces / maxP) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#17212B]">Product-wise Demand</h2>
            {r.productWise.slice(0, 8).map((p) => {
              const maxP = Math.max(1, ...r.productWise.slice(0, 8).map((x) => x.pieces));
              return (
                <div key={p._id} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-gray-700 truncate">{p._id}</span>
                    <strong className="shrink-0">{p.pieces.toLocaleString('en-IN')} pcs</strong>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#287A38]" style={{ width: `${Math.max(6, (p.pieces / maxP) * 100)}%` }} />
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
            <h2 className="text-sm font-bold text-[#17212B]">Capacity-wise Demand</h2>
            {r.capacityWise.map((c) => {
              const maxP = Math.max(1, ...r.capacityWise.map((x) => x.pieces));
              return (
                <div key={c._id} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-gray-700">{c._id}</span>
                    <strong>{c.pieces.toLocaleString('en-IN')} pcs</strong>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#185A2A]" style={{ width: `${Math.max(6, (c.pieces / maxP) * 100)}%` }} />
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

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#17212B]">Customer-wise Orders</h2>
            {r.customerWise.map((c) => {
              const maxP = Math.max(1, ...r.customerWise.map((x) => x.pieces));
              return (
                <div key={c._id} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-gray-700 truncate">{c.companyName}</span>
                    <strong className="shrink-0">{c.orders} · {c.pieces.toLocaleString('en-IN')} pcs</strong>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#287A38]" style={{ width: `${Math.max(6, (c.pieces / maxP) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2">
            <h2 className="text-sm font-bold text-[#17212B]">Pending Orders ({r.pendingOrders.length})</h2>
            {r.pendingOrders.slice(0, 8).map((o) => (
              <div key={o._id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                <span>{o.orderNumber} ({o.status})</span>
                <strong>{o.totalQuantityPieces.toLocaleString('en-IN')} pcs</strong>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2">
            <h2 className="text-sm font-bold text-[#17212B]">Production Completion</h2>
            {r.productionCompletion.map((p) => (
              <div key={p._id} className="flex justify-between text-xs py-1 border-b border-gray-100">
                <span>{p._id}</span>
                <strong>{p.count} jobs</strong>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2">
            <h2 className="text-sm font-bold text-[#17212B]">Frequent Configurations</h2>
            {r.frequentConfigs.slice(0, 8).map((f, idx) => (
              <div key={idx} className="flex justify-between text-xs py-1 border-b border-gray-100 gap-2">
                <span className="truncate">{f._id.product} · {f._id.capacity} · {f._id.cap || 'No Cap'}</span>
                <strong className="shrink-0">{f.orders}×</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* 4. Staff Management Page */
export const AdminStaffPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [identifier, setIdentifier] = React.useState('');
  const [name, setName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [role, setRole] = React.useState<'ADMIN' | 'PRODUCTION'>('PRODUCTION');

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-staff'] }),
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
        {(data?.staff || []).map((s) => (
          <div key={s._id} className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-[#17212B]">{s.name}</p>
              <p className="text-xs text-gray-500">
                ID: {s.identifier} · Role: {s.role}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleMutation.mutate(s)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border ${
                s.isActive ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {s.isActive ? 'Active' : 'Disabled'}
            </button>
          </div>
        ))}
      </div>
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
