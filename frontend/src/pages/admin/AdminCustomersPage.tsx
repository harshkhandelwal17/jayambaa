import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Edit3, IndianRupee, KeyRound, Plus, Search, ShoppingBag } from 'lucide-react';
import { apiFetch, formatINR } from '../../lib/api';
import { RupeeInput } from '../../components/RupeeInput';

interface CustomerRow {
  _id: string;
  customerCode: string;
  contactName: string;
  companyName: string;
  mobile: string;
  billingAddress: string;
  deliveryAddress: string;
  city: string;
  state: string;
  gstNumber?: string;
  internalNotes?: string;
  blockedProductIds?: string[];
  status: 'ACTIVE' | 'DISABLED';
  pricingMode: string;
  khataDuePaise?: number;
  totalPaidPaise?: number;
}

export const AdminCustomersPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [khataOnly, setKhataOnly] = React.useState(searchParams.get('khata') === 'due');
  const [sortBy, setSortBy] = React.useState<'udhar' | 'name'>('udhar');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<CustomerRow | null>(null);
  const [resetId, setResetId] = React.useState<string | null>(null);
  const [newPassword, setNewPassword] = React.useState('');
  const [toastMsg, setToastMsg] = React.useState('');
  const [pricingCustomer, setPricingCustomer] = React.useState<CustomerRow | null>(null);
  const [pricingProductId, setPricingProductId] = React.useState('');
  const [pricingVariantKey, setPricingVariantKey] = React.useState('');
  const [pricingPaise, setPricingPaise] = React.useState(2400);
  const [collectCustomer, setCollectCustomer] = React.useState<CustomerRow | null>(null);
  const [collectAmountPaise, setCollectAmountPaise] = React.useState(0);
  const [collectMode, setCollectMode] = React.useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'>('CASH');
  const [collectNote, setCollectNote] = React.useState('');
  const [confirmToggleCustomer, setConfirmToggleCustomer] = React.useState<CustomerRow | null>(null);

  const emptyForm = {
    contactName: '',
    companyName: '',
    mobile: '',
    password: '',
    billingAddress: '',
    deliveryAddress: '',
    city: '',
    state: 'Madhya Pradesh',
    gstNumber: '',
    internalNotes: '',
    blockedProductIds: [] as string[],
    pricingMode: 'INHERIT',
  };
  const [form, setForm] = React.useState(emptyForm);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-customers', search],
    queryFn: () =>
      apiFetch<{ customers: CustomerRow[] }>(
        `/admin/customers${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`
      ),
    placeholderData: keepPreviousData,
  });

  const { data: custPricingData } = useQuery({
    queryKey: ['customer-pricing', pricingCustomer?._id],
    queryFn: () =>
      apiFetch<{
        pricing: Array<{
          _id: string;
          productId: { _id: string; name: string; modelCode: string };
          variantKey: string;
          pricePaise: number;
        }>;
      }>(`/admin/customers/${pricingCustomer?._id}/pricing`),
    enabled: Boolean(pricingCustomer),
  });

  const { data: prodData } = useQuery({
    queryKey: ['admin-products-for-pricing'],
    queryFn: () =>
      apiFetch<{
        products: Array<{
          _id: string;
          name: string;
          variants: Array<{ variantKey: string; label: string; pricePaise: number }>;
        }>;
      }>('/admin/products'),
    enabled: Boolean(pricingCustomer) || modalOpen,
  });

  const saveCustomerMutation = useMutation({
    mutationFn: () => {
      if (editingCustomer) {
        const { password: _unusedPwd, ...rest } = form;
        return apiFetch(`/admin/customers/${editingCustomer._id}`, {
          method: 'PUT',
          body: JSON.stringify(rest),
        });
      }
      return apiFetch('/admin/customers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditingCustomer(null);
      setForm(emptyForm);
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (c: CustomerRow) =>
      apiFetch(`/admin/customers/${c._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: c.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }),
      }),
    onSuccess: (_res, c) => {
      setConfirmToggleCustomer(null);
      setToastMsg(`${c.companyName} ${c.status === 'ACTIVE' ? 'disabled' : 'enabled'}.`);
      setTimeout(() => setToastMsg(''), 3500);
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
  });

  const resetPwdMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/customers/${resetId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      }),
    onSuccess: () => {
      setResetId(null);
      setNewPassword('');
      setToastMsg('Customer password reset successfully.');
      setTimeout(() => setToastMsg(''), 3500);
    },
  });

  const savePricingMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/customers/${pricingCustomer?._id}/pricing`, {
        method: 'PUT',
        body: JSON.stringify({
          entries: [{ productId: pricingProductId, variantKey: pricingVariantKey, pricePaise: pricingPaise }],
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-pricing', pricingCustomer?._id] });
      setToastMsg('Custom customer rate updated!');
      setTimeout(() => setToastMsg(''), 3500);
    },
  });

  const collectPaymentMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ appliedPaise: number; updatedOrdersCount: number }>(
        `/admin/customers/${collectCustomer?._id}/collect-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            amountPaise: collectAmountPaise,
            paymentMode: collectMode,
            paymentNote: collectNote.trim(),
          }),
        }
      ),
    onSuccess: (res) => {
      setCollectCustomer(null);
      setCollectNote('');
      setToastMsg(`${formatINR(res.appliedPaise)} jama ho gaya (${res.updatedOrdersCount} order(s) updated)!`);
      setTimeout(() => setToastMsg(''), 4000);
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    },
  });

  const openCollectModal = (c: CustomerRow) => {
    setCollectCustomer(c);
    setCollectAmountPaise(c.khataDuePaise || 0);
    setCollectMode('CASH');
    setCollectNote('');
  };

  const openCreate = () => {
    setEditingCustomer(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditingCustomer(c);
    setForm({
      contactName: c.contactName,
      companyName: c.companyName,
      mobile: c.mobile,
      password: '',
      billingAddress: c.billingAddress,
      deliveryAddress: c.deliveryAddress,
      city: c.city,
      state: c.state,
      gstNumber: c.gstNumber || '',
      internalNotes: c.internalNotes || '',
      blockedProductIds: c.blockedProductIds || [],
      pricingMode: c.pricingMode || 'INHERIT',
    });
    setModalOpen(true);
  };

  React.useEffect(() => {
    setKhataOnly(searchParams.get('khata') === 'due');
  }, [searchParams]);

  const allCustomers = data?.customers || [];

  React.useEffect(() => {
    const collectId = searchParams.get('collect');
    if (collectId && allCustomers.length > 0) {
      const target = allCustomers.find((c) => c._id === collectId);
      if (target && (target.khataDuePaise || 0) > 0) {
        openCollectModal(target);
      }
      const next = new URLSearchParams(searchParams);
      next.delete('collect');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, allCustomers]);
  const dueCustomers = allCustomers.filter((c) => (c.khataDuePaise || 0) > 0);
  const totalKhataDue = dueCustomers.reduce((s, c) => s + (c.khataDuePaise || 0), 0);
  const customers = React.useMemo(() => {
    const base = khataOnly ? [...dueCustomers] : [...allCustomers];
    if (sortBy === 'udhar') {
      return base.sort((a, b) => (b.khataDuePaise || 0) - (a.khataDuePaise || 0));
    }
    return base.sort((a, b) => a.companyName.localeCompare(b.companyName));
  }, [allCustomers, dueCustomers, khataOnly, sortBy]);
  const selectedPricingProd = prodData?.products.find((p) => p._id === pricingProductId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#17212B]">Customers &amp; Khata</h1>
          <p className="text-xs text-gray-500">Party accounts, custom rates aur kisse kitna udhar hai</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] px-4 rounded-xl bg-[#287A38] text-white font-bold text-sm inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      {/* 3-Card Khata Summary Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setKhataOnly(false);
            setSearchParams({});
          }}
          className={`text-left bg-white border rounded-2xl p-3.5 transition-colors ${
            !khataOnly ? 'border-[#287A38] ring-1 ring-[#287A38]/20' : 'border-[#E4E7EC]'
          }`}
        >
          <p className="text-[11px] font-bold text-gray-500 uppercase">Total Parties</p>
          <p className="text-xl font-extrabold text-[#17212B] tabular-nums mt-0.5">{allCustomers.length}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setKhataOnly(true);
            setSearchParams({ khata: 'due' });
          }}
          className={`text-left bg-white border rounded-2xl p-3.5 transition-colors ${
            khataOnly ? 'border-[#C45E08] ring-1 ring-[#C45E08]/20' : 'border-[#E4E7EC]'
          }`}
        >
          <p className="text-[11px] font-bold text-gray-500 uppercase">Udhar Parties</p>
          <p className="text-xl font-extrabold text-[#C45E08] tabular-nums mt-0.5">{dueCustomers.length}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setKhataOnly(true);
            setSearchParams({ khata: 'due' });
          }}
          className="text-left bg-orange-50/60 border border-orange-200 rounded-2xl p-3.5"
        >
          <p className="text-[11px] font-bold text-[#9A3412] uppercase">Total Udhar</p>
          <p className="text-xl font-extrabold text-[#9A3412] tabular-nums mt-0.5">{formatINR(totalKhataDue)}</p>
        </button>
      </div>

      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, mobile, customer ID..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'udhar' | 'name')}
          className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] text-xs font-bold text-[#17212B]"
        >
          <option value="udhar">Sort: Highest Udhar First</option>
          <option value="name">Sort: Company Name (A-Z)</option>
        </select>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setKhataOnly(false);
              setSearchParams({});
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold ${
              !khataOnly ? 'bg-[#287A38] text-white border-[#287A38]' : 'bg-[#F7F8FA] text-[#17212B] border-[#E4E7EC]'
            }`}
          >
            All ({allCustomers.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setKhataOnly(true);
              setSearchParams({ khata: 'due' });
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold tabular-nums ${
              khataOnly
                ? 'bg-[#C45E08] text-white border-[#C45E08]'
                : 'bg-orange-50 text-[#9A3412] border-orange-200'
            }`}
          >
            Udhar Only ({dueCustomers.length})
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EDF5EF] border border-[#287A38] text-xs font-bold text-[#185A2A]">
          {toastMsg}
        </div>
      )}

      {isLoading ? (
        <div className="p-6 text-sm text-gray-500">Loading customers...</div>
      ) : customers.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center text-sm text-gray-500">
          Koi customer match nahi hua.
        </div>
      ) : (
        <>
          {/* Desktop Clean Scannable Table */}
          <div className="hidden lg:block bg-white border border-[#E4E7EC] rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F8FA] border-b border-[#E4E7EC] text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-4">Party / Company</th>
                  <th className="py-3 px-4">Contact &amp; Mobile</th>
                  <th className="py-3 px-4 text-right">Udhar (Due)</th>
                  <th className="py-3 px-4 text-right">Total Paid</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] text-sm">
                {customers.map((c) => (
                  <tr key={c._id} className="hover:bg-[#F7F8FA]/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#EDF5EF] text-[#185A2A] tabular-nums">
                          {c.customerCode}
                        </span>
                        <span className="font-bold text-[#17212B]">{c.companyName}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[260px]">
                        {c.city}, {c.state} {c.gstNumber ? `· GST: ${c.gstNumber}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#17212B] text-xs">{c.contactName}</p>
                      <a href={`tel:${c.mobile}`} className="text-xs font-bold text-[#287A38] hover:underline tabular-nums">
                        {c.mobile}
                      </a>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {(c.khataDuePaise || 0) > 0 ? (
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-orange-100 text-[#9A3412] font-extrabold text-xs">
                          {formatINR(c.khataDuePaise)}
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-[#EDF5EF] text-[#185A2A] font-bold text-xs">
                          Clear
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs font-bold text-gray-700">
                      {formatINR(c.totalPaidPaise || 0)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          c.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {(c.khataDuePaise || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => openCollectModal(c)}
                            className="h-8 px-2.5 rounded-lg bg-[#F58220] hover:bg-[#df7214] text-white text-xs font-extrabold inline-flex items-center gap-1"
                          >
                            <IndianRupee className="w-3.5 h-3.5" /> Collect ₹
                          </button>
                        )}
                        {c.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/orders/new?customerId=${c._id}`)}
                            className="h-8 px-2.5 rounded-lg bg-[#287A38] text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" /> + Order
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/orders?search=${encodeURIComponent(c.customerCode)}`)}
                          className="h-8 px-2.5 rounded-lg bg-orange-50 text-[#9A3412] border border-orange-200 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <ClipboardList className="w-3.5 h-3.5" /> Orders
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="h-8 px-2.5 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPricingCustomer(c)}
                          className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                        >
                          <IndianRupee className="w-3.5 h-3.5 text-[#287A38]" /> Rates
                        </button>
                        <button
                          type="button"
                          onClick={() => setResetId(c._id)}
                          className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Pwd
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmToggleCustomer(c)}
                          className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold hover:bg-gray-50"
                        >
                          {c.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Clean Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
            {customers.map((c) => (
              <div key={c._id} className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#287A38]">{c.customerCode}</span>
                    <h3 className="text-base font-bold text-[#17212B]">{c.companyName}</h3>
                    <p className="text-xs text-gray-600">
                      {c.contactName} · <a href={`tel:${c.mobile}`} className="font-bold text-[#287A38]">{c.mobile}</a>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {(c.khataDuePaise || 0) > 0 ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-[#9A3412] text-xs font-extrabold tabular-nums">
                        Udhar: {formatINR(c.khataDuePaise)}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EDF5EF] text-[#185A2A] text-[11px] font-bold">
                        Khata Clear
                      </span>
                    )}
                    <span className="text-[11px] text-gray-500 tabular-nums">Paid: {formatINR(c.totalPaidPaise || 0)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E4E7EC]">
                  {(c.khataDuePaise || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => openCollectModal(c)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#F58220] hover:bg-[#df7214] text-white text-xs font-extrabold inline-flex items-center gap-1"
                    >
                      <IndianRupee className="w-3.5 h-3.5" /> Collect ₹
                    </button>
                  )}
                  {c.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/admin/orders/new?customerId=${c._id}`)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#287A38] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> + Order
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/orders?search=${encodeURIComponent(c.customerCode)}`)}
                    className="min-h-[38px] px-3 rounded-lg bg-orange-50 text-[#9A3412] border border-orange-200 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <ClipboardList className="w-3.5 h-3.5" /> Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingCustomer(c)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <IndianRupee className="w-3.5 h-3.5 text-[#287A38]" /> Rates
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmToggleCustomer(c)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold"
                  >
                    {c.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetId(c._id)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Password
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 my-8">
            <h2 className="text-lg font-bold text-[#17212B]">
              {editingCustomer ? `Edit ${editingCustomer.customerCode}` : 'Create Business Customer Account'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Company Name *"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              <input
                type="text"
                placeholder="Contact Person *"
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              <input
                type="text"
                placeholder="Mobile Number *"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              {!editingCustomer && (
                <input
                  type="password"
                  placeholder="Initial Password (min 6) *"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
                />
              )}
              <input
                type="text"
                placeholder="City *"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              <input
                type="text"
                placeholder="State *"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Billing Address *"
              value={form.billingAddress}
              onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-500">Delivery Address</span>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, deliveryAddress: form.billingAddress })}
                  className="text-[11px] font-bold text-[#287A38] hover:underline"
                >
                  Copy from Billing
                </button>
              </div>
              <input
                type="text"
                placeholder="Delivery Address *"
                value={form.deliveryAddress}
                onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="GST Number (Optional)"
                value={form.gstNumber}
                onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              />
              <select
                value={form.pricingMode}
                onChange={(e) => setForm({ ...form, pricingMode: e.target.value })}
                className="min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
              >
                <option value="INHERIT">Pricing: Inherit Global</option>
                <option value="HIDDEN">Hidden</option>
                <option value="CATALOGUE">Catalogue</option>
                <option value="CUSTOMER_SPECIFIC">Customer Specific</option>
                <option value="ESTIMATED">Estimated</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Internal Notes (Admin only)"
              value={form.internalNotes}
              onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
            {prodData?.products && prodData.products.length > 0 && (
              <div className="border border-[#E4E7EC] rounded-xl p-2.5 space-y-1.5">
                <span className="block text-xs font-bold text-gray-600">
                  Block Specific Products for This Customer (Optional)
                </span>
                <div className="max-h-28 overflow-y-auto grid grid-cols-2 gap-1 text-xs">
                  {prodData.products.map((p) => {
                    const blocked = form.blockedProductIds.includes(p._id);
                    return (
                      <label key={p._id} className="inline-flex items-center gap-1.5 truncate">
                        <input
                          type="checkbox"
                          checked={blocked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...form.blockedProductIds, p._id]
                              : form.blockedProductIds.filter((id) => id !== p._id);
                            setForm({ ...form, blockedProductIds: next });
                          }}
                          className="accent-red-600"
                        />
                        <span className="truncate">{p.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            {saveCustomerMutation.isError && (
              <p className="text-xs text-red-600">{(saveCustomerMutation.error as Error).message}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#E4E7EC] font-semibold text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saveCustomerMutation.isPending}
                onClick={() => saveCustomerMutation.mutate()}
                className="min-h-[44px] rounded-xl bg-[#287A38] text-white font-bold text-sm"
              >
                {editingCustomer ? 'Save Changes' : 'Create Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer-Specific Pricing Modal */}
      {pricingCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3">
            <h2 className="text-base font-bold text-[#17212B]">
              Custom Rates — {pricingCustomer.companyName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={pricingProductId}
                onChange={(e) => {
                  const p = prodData?.products.find((x) => x._id === e.target.value);
                  setPricingProductId(e.target.value);
                  setPricingVariantKey(p?.variants[0]?.variantKey || '');
                  setPricingPaise(p?.variants[0]?.pricePaise || 0);
                }}
                className="min-h-[42px] px-2.5 rounded-xl border border-[#E4E7EC] text-xs sm:text-sm"
              >
                <option value="">Product...</option>
                {prodData?.products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={pricingVariantKey}
                disabled={!selectedPricingProd}
                onChange={(e) => {
                  const v = selectedPricingProd?.variants.find((x) => x.variantKey === e.target.value);
                  setPricingVariantKey(e.target.value);
                  if (v) setPricingPaise(v.pricePaise);
                }}
                className="min-h-[42px] px-2.5 rounded-xl border border-[#E4E7EC] text-xs sm:text-sm"
              >
                <option value="">Size...</option>
                {selectedPricingProd?.variants.map((v) => (
                  <option key={v.variantKey} value={v.variantKey}>
                    {v.label} ({formatINR(v.pricePaise)})
                  </option>
                ))}
              </select>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">₹</span>
                <RupeeInput
                  paise={pricingPaise}
                  onChangePaise={setPricingPaise}
                  placeholder="Rate (₹/pc)"
                  className="w-full min-h-[42px] pl-7 pr-2.5 rounded-xl border border-[#E4E7EC] text-sm font-bold tabular-nums"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={!pricingProductId || !pricingVariantKey || savePricingMutation.isPending}
              onClick={() => savePricingMutation.mutate()}
              className="w-full min-h-[42px] rounded-xl bg-[#287A38] text-white text-sm font-bold disabled:opacity-50"
            >
              Set Custom Rate ({formatINR(pricingPaise)}/pc)
            </button>

            <div className="max-h-48 overflow-y-auto divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-xl">
              {(custPricingData?.pricing || []).length === 0 ? (
                <p className="p-3 text-xs text-gray-500">No custom rates assigned yet.</p>
              ) : (
                custPricingData?.pricing.map((row) => (
                  <div key={row._id} className="p-2.5 flex justify-between text-xs">
                    <span>
                      <strong>{row.productId?.name}</strong> ({row.variantKey})
                    </span>
                    <strong className="text-[#287A38]">{formatINR(row.pricePaise)}</strong>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setPricingCustomer(null)}
              className="w-full min-h-[42px] rounded-xl border border-[#E4E7EC] text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {resetId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
            <h2 className="text-base font-bold text-[#17212B]">Reset Customer Password</h2>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
            />
            {resetPwdMutation.isError && (
              <p className="text-xs text-red-600">{(resetPwdMutation.error as Error).message}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setResetId(null)} className="min-h-[44px] rounded-xl border border-[#E4E7EC] text-sm font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={newPassword.length < 6 || resetPwdMutation.isPending}
                onClick={() => resetPwdMutation.mutate()}
                className="min-h-[44px] rounded-xl bg-[#287A38] text-white text-sm font-bold disabled:opacity-50"
              >
                {resetPwdMutation.isPending ? 'Saving...' : 'Reset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {collectCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4">
            <div>
              <span className="text-[11px] font-bold text-[#287A38]">{collectCustomer.customerCode}</span>
              <h2 className="text-lg font-bold text-[#17212B]">Collect Payment (Khata Jama)</h2>
              <p className="text-xs text-gray-600">{collectCustomer.companyName} · {collectCustomer.contactName}</p>
            </div>

            <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between">
              <span className="text-xs font-bold text-[#9A3412]">Total Udhar (Due)</span>
              <span className="text-base font-extrabold text-[#9A3412] tabular-nums">
                {formatINR(collectCustomer.khataDuePaise || 0)}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600">Amount Received (₹)</label>
                  <button
                    type="button"
                    onClick={() => setCollectAmountPaise(collectCustomer.khataDuePaise || 0)}
                    className="text-[11px] font-bold text-[#287A38] hover:underline"
                  >
                    Fill Full Due ({formatINR(collectCustomer.khataDuePaise || 0)})
                  </button>
                </div>
                <RupeeInput
                  paise={collectAmountPaise}
                  onChangePaise={setCollectAmountPaise}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-gray-600 block mb-1">Payment Mode</label>
                  <select
                    value={collectMode}
                    onChange={(e) => setCollectMode(e.target.value as 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm bg-white"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 block mb-1">Note / UTR</label>
                  <input
                    type="text"
                    value={collectNote}
                    onChange={(e) => setCollectNote(e.target.value)}
                    placeholder="Ref / UTR / Receipt..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
                  />
                </div>
              </div>

              <p className="text-[11px] text-gray-500">
                Ye amount automatically sabse purane pending orders me adjust ho jayega.
              </p>
            </div>

            {collectPaymentMutation.isError && (
              <p className="text-xs text-red-600 font-semibold">
                {(collectPaymentMutation.error as Error).message}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCollectCustomer(null)}
                className="min-h-[44px] rounded-xl border border-[#E4E7EC] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={collectAmountPaise <= 0 || collectPaymentMutation.isPending}
                onClick={() => collectPaymentMutation.mutate()}
                className="min-h-[44px] rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-sm font-bold disabled:opacity-50"
              >
                {collectPaymentMutation.isPending ? 'Saving...' : 'Save Payment (Jama)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmToggleCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3">
            <h2 className="text-base font-bold text-[#17212B]">
              {confirmToggleCustomer.status === 'ACTIVE' ? 'Disable Customer Account?' : 'Enable Customer Account?'}
            </h2>
            <p className="text-xs text-gray-600">
              {confirmToggleCustomer.status === 'ACTIVE'
                ? `Kya aap sure hain ki "${confirmToggleCustomer.companyName}" (${confirmToggleCustomer.customerCode} · ${confirmToggleCustomer.mobile}) ko disable karna hai? Unka login turant band aur logout ho jayega.`
                : `Kya aap "${confirmToggleCustomer.companyName}" (${confirmToggleCustomer.customerCode}) ko wapas enable karna chahte hain?`}
            </p>
            {toggleStatusMutation.isError && (
              <p className="text-xs font-semibold text-red-600">{(toggleStatusMutation.error as Error).message}</p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  toggleStatusMutation.reset();
                  setConfirmToggleCustomer(null);
                }}
                className="min-h-[44px] rounded-xl border border-[#E4E7EC] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={toggleStatusMutation.isPending}
                onClick={() => toggleStatusMutation.mutate(confirmToggleCustomer)}
                className={`min-h-[44px] rounded-xl text-white text-sm font-bold disabled:opacity-50 ${
                  confirmToggleCustomer.status === 'ACTIVE'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#287A38] hover:bg-[#185A2A]'
                }`}
              >
                {toggleStatusMutation.isPending
                  ? 'Updating...'
                  : confirmToggleCustomer.status === 'ACTIVE'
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
