import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  FileDown,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { keepPreviousData } from '@tanstack/react-query';
import { apiFetch, apiUrl, formatINR } from '../../lib/api';
import {
  AccessoryIcon,
  BottlePreview,
  CapacityScaleGraphic,
  CapSwatchPhoto,
} from '../../components/BottlePreview';
import { RupeeInput } from '../../components/RupeeInput';

type CapacityUnit = 'ml' | 'litre' | 'gm' | 'kg';
type AccessoryState =
  | 'NOT_COMPATIBLE'
  | 'INCLUDED_BY_DEFAULT'
  | 'MANDATORY'
  | 'OPTIONAL'
  | 'OPTIONAL_EXTRA';

interface ProductVariantRow {
  variantKey: string;
  sku: string;
  capacity: number;
  unit: CapacityUnit;
  label: string;
  bodyColour: string;
  weightGm?: string;
  pricePaise: number;
  minOrderQty: number;
  piecesPerPack: number;
  packMultiples: number;
  isActive: boolean;
}

interface ProductAccessoryRule {
  accessoryId?: string | { _id: string };
  code: string;
  label: string;
  state: string;
  pricePaise: number;
  requiresCap?: boolean;
}

interface AdminProductRow {
  _id: string;
  name: string;
  slug: string;
  modelCode: string;
  categoryId?: { _id: string; name: string } | string;
  subcategory?: string;
  sourcePage?: number;
  verificationStatus: 'verified' | 'needs_review';
  reviewNotes: string[];
  bodyColours: string[];
  includedComponents?: string[];
  compatibleCapTypeIds?: Array<string | { _id: string }>;
  compatibleCapColourIds?: Array<string | { _id: string }>;
  accessoryRules?: ProductAccessoryRule[];
  allowWithoutCap: boolean;
  capMandatory: boolean;
  restrictions?: { madeToOrder: boolean; madeToOrderNote?: string; outOfMpOnly: boolean; dualNeck: boolean };
  images?: { main?: string; mainPublicId?: string };
  variants: ProductVariantRow[];
  isActive: boolean;
  isArchived: boolean;
}

const PRESET_BODY_COLOURS = ['White', 'Black', 'Natural', 'Pearl', 'Gold'];
const PRESET_COMPONENTS = ['Bottle', 'Cap', 'Inner', 'Dom', 'Measurement Cap', 'Wad', 'Spoon'];
const PRESET_SIZES: Array<{ capacity: number; unit: CapacityUnit; label: string; defaultPack: number; defaultPaise: number }> = [
  { capacity: 50, unit: 'ml', label: '50 ml', defaultPack: 1000, defaultPaise: 550 },
  { capacity: 100, unit: 'ml', label: '100 ml', defaultPack: 500, defaultPaise: 650 },
  { capacity: 250, unit: 'ml', label: '250 ml', defaultPack: 500, defaultPaise: 1200 },
  { capacity: 500, unit: 'ml', label: '500 ml', defaultPack: 500, defaultPaise: 1600 },
  { capacity: 1, unit: 'litre', label: '1 litre', defaultPack: 250, defaultPaise: 2600 },
  { capacity: 5, unit: 'litre', label: '5 litre', defaultPack: 20, defaultPaise: 7500 },
  { capacity: 50, unit: 'gm', label: '50 gm', defaultPack: 500, defaultPaise: 600 },
  { capacity: 100, unit: 'gm', label: '100 gm', defaultPack: 500, defaultPaise: 750 },
  { capacity: 250, unit: 'gm', label: '250 gm', defaultPack: 500, defaultPaise: 1300 },
  { capacity: 500, unit: 'gm', label: '500 gm', defaultPack: 250, defaultPaise: 1750 },
  { capacity: 1, unit: 'kg', label: '1 kg', defaultPack: 150, defaultPaise: 2700 },
];

const COLOUR_SWATCH: Record<string, string> = {
  White: '#FFFFFF',
  Black: '#1E2126',
  Natural: '#E6EDF3',
  Pearl: '#F3ECD9',
  Gold: '#D49835',
};

function makeSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function makeCode(name: string): string {
  const words = name.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 6);
  return words
    .map((w) => w.slice(0, 3))
    .join('-')
    .slice(0, 10);
}

export const AdminProductsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [filterStatus, setFilterStatus] = React.useState('ALL');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);
  const [modalUploading, setModalUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState('');
  const [toastMsg, setToastMsg] = React.useState('');

  const [csvText, setCsvText] = React.useState('');
  const [csvOpen, setCsvOpen] = React.useState(false);
  const [csvPreview, setCsvPreview] = React.useState<Array<{ row: number; slug: string; status: string; message: string }>>([]);

  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [editingProd, setEditingProd] = React.useState<AdminProductRow | null>(null);
  const [customBodyColour, setCustomBodyColour] = React.useState('');

  const [prodForm, setProdForm] = React.useState({
    name: '',
    modelCode: '',
    slug: '',
    categoryId: '',
    subcategory: '',
    imageMain: '',
    imagePublicId: '',
    bodyColours: ['White'] as string[],
    includedComponents: ['Bottle', 'Cap', 'Inner'] as string[],
    compatibleCapTypeIds: [] as string[],
    compatibleCapColourIds: [] as string[],
    accessoryMap: {} as Record<string, { state: AccessoryState; pricePaise: number; label: string; accessoryId: string }>,
    allowWithoutCap: true,
    capMandatory: false,
    madeToOrder: false,
    outOfMpOnly: false,
    dualNeck: false,
    isActive: true,
    verificationStatus: 'verified' as 'verified' | 'needs_review',
    variants: [] as ProductVariantRow[],
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-products', filterStatus, includeArchived, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (filterStatus !== 'ALL') p.set('verificationStatus', filterStatus);
      if (includeArchived) p.set('includeArchived', 'true');
      if (search.trim()) p.set('search', search.trim());
      return apiFetch<{ products: AdminProductRow[] }>(`/admin/products?${p.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const { data: catData } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch<{ categories: Array<{ _id: string; name: string }> }>('/admin/categories'),
  });

  const { data: capTypesData } = useQuery({
    queryKey: ['admin-cap-types'],
    queryFn: () => apiFetch<{ capTypes: Array<{ _id: string; name: string }> }>('/admin/cap-types'),
  });

  const { data: capColoursData } = useQuery({
    queryKey: ['admin-cap-colours-all'],
    queryFn: () => apiFetch<{ capColours: Array<{ _id: string; name: string; hex: string; imageUrl?: string }> }>('/admin/cap-colours'),
  });

  const { data: accData } = useQuery({
    queryKey: ['admin-accessories'],
    queryFn: () =>
      apiFetch<{ accessories: Array<{ _id: string; code: string; name: string; defaultPricePaise: number; imageUrl?: string }> }>(
        '/admin/accessories'
      ),
  });

  const invalidateAllProductCaches = () => {
    try {
      sessionStorage.removeItem('apl_cat_cache');
    } catch {}
    queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    queryClient.invalidateQueries({ queryKey: ['admin-products-all'] });
    queryClient.invalidateQueries({ queryKey: ['admin-products-for-pricing'] });
    queryClient.invalidateQueries({ queryKey: ['products-all'] });
    queryClient.invalidateQueries({ queryKey: ['product'] });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const saveProductMutation = useMutation({
    mutationFn: () => {
      const codeUpper = prodForm.modelCode.trim().toUpperCase() || makeCode(prodForm.name) || 'PROD';
      const cleanedSlug = makeSlug(prodForm.slug || prodForm.name) || `product-${Date.now()}`;
      const seenKeys = new Set<string>();

      const normalizedVariants = prodForm.variants.map((v, idx) => {
        const cap = Number(v.capacity) > 0 ? Number(v.capacity) : 100;
        const unit = v.unit || 'ml';
        const colour = v.bodyColour.trim() || prodForm.bodyColours[0] || 'White';
        let key = `${cap}-${unit}-${colour}`;
        if (seenKeys.has(key)) key = `${key}-${idx + 1}`;
        seenKeys.add(key);

        const minQ = Math.max(1, Number(v.minOrderQty) || 1);
        const pcsPack = Math.max(1, Number(v.piecesPerPack) || minQ);
        const sku = v.sku?.trim() || `${codeUpper}-${cap}${unit.toUpperCase()}-${colour.slice(0, 3).toUpperCase()}${idx > 0 ? `-${idx + 1}` : ''}`;

        return {
          ...v,
          variantKey: key,
          sku,
          capacity: cap,
          unit,
          label: `${cap} ${unit}`,
          bodyColour: colour,
          pricePaise: Math.max(0, Number(v.pricePaise) || 0),
          minOrderQty: minQ,
          piecesPerPack: pcsPack,
          packMultiples: pcsPack,
          isActive: v.isActive !== false,
        };
      });

      const accessoryRules = Object.entries(prodForm.accessoryMap)
        .filter(([, cfg]) => cfg.state !== 'NOT_COMPATIBLE')
        .map(([code, cfg]) => ({
          accessoryId: cfg.accessoryId || undefined,
          code,
          label: cfg.label,
          state: cfg.state,
          pricePaise: cfg.state === 'OPTIONAL_EXTRA' ? Math.max(0, cfg.pricePaise) : 0,
          requiresCap: !code.includes('SPOON') && !code.includes('DOM'),
        }));

      const payload = {
        name: prodForm.name.trim(),
        modelCode: codeUpper,
        slug: cleanedSlug,
        categoryId: prodForm.categoryId || catData?.categories[0]?._id,
        subcategory: prodForm.subcategory.trim(),
        images: {
          main: prodForm.imageMain,
          mainPublicId: prodForm.imagePublicId,
        },
        bodyColours: prodForm.bodyColours.length ? prodForm.bodyColours : ['White'],
        includedComponents: prodForm.includedComponents,
        compatibleCapTypeIds: prodForm.compatibleCapTypeIds,
        compatibleCapColourIds: prodForm.compatibleCapColourIds,
        accessoryRules,
        allowWithoutCap: prodForm.capMandatory ? false : prodForm.allowWithoutCap,
        capMandatory: prodForm.capMandatory,
        restrictions: {
          madeToOrder: prodForm.madeToOrder,
          outOfMpOnly: prodForm.outOfMpOnly,
          dualNeck: prodForm.dualNeck,
        },
        isActive: prodForm.isActive,
        verificationStatus: prodForm.verificationStatus,
        variants: normalizedVariants,
      };

      if (editingProd) {
        return apiFetch(`/admin/products/${editingProd._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/admin/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      const wasEdit = Boolean(editingProd);
      setEditModalOpen(false);
      setEditingProd(null);
      invalidateAllProductCaches();
      showToast(wasEdit ? 'Product updated cleanly!' : 'New product created in catalogue!');
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/products/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => {
      invalidateAllProductCaches();
      showToast('Product duplicated!');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) =>
      apiFetch(`/admin/products/${id}/archive`, { method: 'POST', body: JSON.stringify({ isArchived }) }),
    onSuccess: (_, vars) => {
      invalidateAllProductCaches();
      showToast(vars.isArchived ? 'Product archived.' : 'Product restored.');
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (items: Array<{ id: string; sortOrder: number }>) =>
      apiFetch('/admin/products/reorder', { method: 'POST', body: JSON.stringify({ items }) }),
    onSuccess: () => invalidateAllProductCaches(),
  });

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ verificationStatus: 'verified' }),
      }),
    onSuccess: () => {
      invalidateAllProductCaches();
      showToast('Product marked verified.');
    },
  });

  const buildAccessoryMapFromProduct = (existingRules?: ProductAccessoryRule[]) => {
    const map: Record<string, { state: AccessoryState; pricePaise: number; label: string; accessoryId: string }> = {};
    (accData?.accessories || []).forEach((a) => {
      const found = existingRules?.find((r) => r.code === a.code);
      map[a.code] = {
        state: (found?.state as AccessoryState) || 'NOT_COMPATIBLE',
        pricePaise: found?.pricePaise ?? a.defaultPricePaise ?? 0,
        label: a.name,
        accessoryId: a._id,
      };
    });
    return map;
  };

  const openCreateModal = () => {
    setEditingProd(null);
    setUploadError('');
    setCustomBodyColour('');
    const allCapTypes = (capTypesData?.capTypes || []).map((c) => c._id);
    const allCapColours = (capColoursData?.capColours || []).map((c) => c._id);

    setProdForm({
      name: '',
      modelCode: '',
      slug: '',
      categoryId: catData?.categories[0]?._id || '',
      subcategory: '',
      imageMain: '',
      imagePublicId: '',
      bodyColours: ['White'],
      includedComponents: ['Bottle', 'Cap', 'Inner'],
      compatibleCapTypeIds: allCapTypes.slice(0, 1),
      compatibleCapColourIds: allCapColours,
      accessoryMap: buildAccessoryMapFromProduct(),
      allowWithoutCap: true,
      capMandatory: false,
      madeToOrder: false,
      outOfMpOnly: false,
      dualNeck: false,
      isActive: true,
      verificationStatus: 'verified',
      variants: [
        {
          variantKey: '500-ml-White',
          sku: `NEW-500ML-${Date.now().toString().slice(-3)}`,
          capacity: 500,
          unit: 'ml',
          label: '500 ml',
          bodyColour: 'White',
          pricePaise: 1850,
          minOrderQty: 250,
          piecesPerPack: 250,
          packMultiples: 250,
          isActive: true,
        },
      ],
    });
    setEditModalOpen(true);
  };

  const openEditModal = (p: AdminProductRow) => {
    setEditingProd(p);
    setUploadError('');
    setCustomBodyColour('');
    const capTypeIds = (p.compatibleCapTypeIds || []).map((x) => (typeof x === 'string' ? x : x._id));
    const capColIds =
      p.compatibleCapColourIds && p.compatibleCapColourIds.length > 0
        ? p.compatibleCapColourIds.map((x) => (typeof x === 'string' ? x : x._id))
        : (capColoursData?.capColours || []).map((c) => c._id);

    setProdForm({
      name: p.name,
      modelCode: p.modelCode,
      slug: p.slug,
      categoryId: typeof p.categoryId === 'string' ? p.categoryId : p.categoryId?._id || '',
      subcategory: p.subcategory || '',
      imageMain: p.images?.main || '',
      imagePublicId: p.images?.mainPublicId || '',
      bodyColours: p.bodyColours?.length ? p.bodyColours : ['White'],
      includedComponents: p.includedComponents || [],
      compatibleCapTypeIds: capTypeIds,
      compatibleCapColourIds: capColIds,
      accessoryMap: buildAccessoryMapFromProduct(p.accessoryRules),
      allowWithoutCap: p.allowWithoutCap,
      capMandatory: p.capMandatory,
      madeToOrder: Boolean(p.restrictions?.madeToOrder),
      outOfMpOnly: Boolean(p.restrictions?.outOfMpOnly),
      dualNeck: Boolean(p.restrictions?.dualNeck),
      isActive: p.isActive !== false,
      verificationStatus: p.verificationStatus,
      variants: p.variants || [],
    });
    setEditModalOpen(true);
  };

  const handleCardImageUpload = async (productId: string, file: File) => {
    setUploadingId(productId);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('entityType', 'products');
      formData.append('entityId', productId);

      const uploadRes = await apiFetch<{ asset: { url: string; publicId: string } }>('/admin/media/upload', {
        method: 'POST',
        body: formData,
      });

      await apiFetch(`/admin/products/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({
          images: { main: uploadRes.asset.url, mainPublicId: uploadRes.asset.publicId },
        }),
      });
      invalidateAllProductCaches();
      showToast('Product photo updated!');
    } catch (err) {
      setUploadError((err as Error).message || 'Photo upload failed');
    } finally {
      setUploadingId(null);
    }
  };

  const handleModalImageUpload = async (file: File) => {
    setModalUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('entityType', 'products');
      formData.append('entityId', editingProd?._id || `draft-${Date.now()}`);

      const uploadRes = await apiFetch<{ asset: { url: string; publicId: string } }>('/admin/media/upload', {
        method: 'POST',
        body: formData,
      });

      setProdForm((prev) => ({
        ...prev,
        imageMain: uploadRes.asset.url,
        imagePublicId: uploadRes.asset.publicId,
      }));
    } catch (err) {
      setUploadError((err as Error).message || 'Photo upload failed');
    } finally {
      setModalUploading(false);
    }
  };

  const addPresetSize = (preset: (typeof PRESET_SIZES)[number]) => {
    const bodyCol = prodForm.bodyColours[0] || 'White';
    const code = prodForm.modelCode.trim().toUpperCase() || makeCode(prodForm.name) || 'PRD';
    const newVar: ProductVariantRow = {
      variantKey: `${preset.capacity}-${preset.unit}-${bodyCol}-${prodForm.variants.length + 1}`,
      sku: `${code}-${preset.capacity}${preset.unit.toUpperCase()}-${prodForm.variants.length + 1}`,
      capacity: preset.capacity,
      unit: preset.unit,
      label: preset.label,
      bodyColour: bodyCol,
      pricePaise: preset.defaultPaise,
      minOrderQty: preset.defaultPack,
      piecesPerPack: preset.defaultPack,
      packMultiples: preset.defaultPack,
      isActive: true,
    };
    setProdForm((prev) => ({ ...prev, variants: [...prev.variants, newVar] }));
  };

  const runCsvImport = async (dryRun: boolean) => {
    const res = await apiFetch<{ preview: Array<{ row: number; slug: string; status: string; message: string }> }>(
      '/admin/products/import/csv',
      {
        method: 'POST',
        body: JSON.stringify({ csvText, dryRun }),
      }
    );
    setCsvPreview(res.preview);
    if (!dryRun) {
      invalidateAllProductCaches();
      showToast('CSV imported cleanly!');
    }
  };

  const products = data?.products || [];
  const capTypes = capTypesData?.capTypes || [];
  const capColours = capColoursData?.capColours || [];
  const accessoriesList = accData?.accessories || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[#17212B]">Product Master</h1>
          <p className="text-xs text-gray-500">{products.length} product(s)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] px-4 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Product
          </button>
          <a
            href={apiUrl('/admin/products/export/csv')}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#E4E7EC] bg-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" /> Export CSV
          </a>
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#287A38] text-[#287A38] bg-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Import CSV
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-[#EDF5EF] border border-[#287A38] text-xs font-bold text-[#185A2A] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {toastMsg}
        </div>
      )}

      {uploadError && !editModalOpen && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
          {uploadError}
        </div>
      )}

      {/* Search + Instant Filter Pills */}
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bottle name or model code..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E4E7EC] text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'ALL', label: 'All' },
            { key: 'needs_review', label: 'Needs Review' },
            { key: 'verified', label: 'Verified' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterStatus(f.key)}
              className={`min-h-[38px] px-3 rounded-full text-xs font-bold border transition-colors ${
                filterStatus === f.key
                  ? 'bg-[#287A38] text-white border-[#287A38]'
                  : 'bg-[#F7F8FA] text-[#17212B] border-[#E4E7EC]'
              }`}
            >
              {f.label}
            </button>
          ))}
          <label className="min-h-[38px] px-3 rounded-full border border-[#E4E7EC] bg-[#F7F8FA] inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-[#287A38]"
            />
            Archived
          </label>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {products.map((p, idx) => (
            <div
              key={p._id}
              className="bg-white border border-[#E4E7EC] hover:border-[#287A38]/40 rounded-2xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <label
                  title="Upload or change bottle photo"
                  className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E4E7EC] hover:border-[#287A38] bg-[#EEF1F5] shrink-0 cursor-pointer group"
                >
                  <BottlePreview
                    imageUrl={p.images?.main}
                    productName={p.name}
                    slug={p.slug}
                    bodyColour={p.bodyColours?.[0] || 'White'}
                    groupMode={true}
                  />
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-white/95 border border-[#E4E7EC] text-[9px] font-bold text-[#185A2A] inline-flex items-center gap-0.5 shadow-xs group-hover:bg-[#287A38] group-hover:text-white transition-colors">
                    <Upload className="w-2.5 h-2.5" />
                    {p.images?.main ? 'Edit' : 'Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCardImageUpload(p._id, f);
                    }}
                  />
                </label>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-[#17212B] truncate">{p.name}</h3>
                    <span className="text-xs font-semibold text-gray-400">{p.modelCode}</span>
                    {p.bodyColours?.length > 0 && (
                      <div className="inline-flex items-center gap-1">
                        {p.bodyColours.map((col) => (
                          <span
                            key={col}
                            title={`Body: ${col}`}
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: COLOUR_SWATCH[col] || '#FFFFFF' }}
                          />
                        ))}
                      </div>
                    )}
                    {!p.isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-bold">
                        Hidden
                      </span>
                    )}
                    {p.verificationStatus === 'needs_review' ? (
                      <span
                        title={p.reviewNotes?.join(' ')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold"
                      >
                        <AlertTriangle className="w-3 h-3" /> Needs Review
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 text-green-800 border border-green-200 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.variants.slice(0, 5).map((v) => (
                      <span
                        key={v.variantKey}
                        className="px-2 py-0.5 rounded-md bg-[#F7F8FA] border border-[#E4E7EC] text-[11px] font-semibold text-[#17212B] tabular-nums"
                      >
                        {v.label} · {formatINR(v.pricePaise)}
                      </span>
                    ))}
                    {p.variants.length > 5 && (
                      <span className="text-[11px] font-bold text-gray-400">+{p.variants.length - 5}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(p)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <label className="min-h-[38px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-gray-50">
                  <Upload className="w-3.5 h-3.5 text-[#287A38]" />
                  {uploadingId === p._id ? 'Uploading...' : 'Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCardImageUpload(p._id, f);
                    }}
                  />
                </label>
                {p.verificationStatus === 'needs_review' && (
                  <button
                    type="button"
                    onClick={() => verifyMutation.mutate(p._id)}
                    className="min-h-[38px] px-3 rounded-lg border border-green-300 bg-green-50 text-green-900 text-xs font-bold"
                  >
                    Verify
                  </button>
                )}
                <button
                  type="button"
                  disabled={idx === 0 || reorderMutation.isPending}
                  onClick={() => {
                    const prev = products[idx - 1];
                    if (prev) reorderMutation.mutate([{ id: p._id, sortOrder: idx }, { id: prev._id, sortOrder: idx + 1 }]);
                  }}
                  title="Move up"
                  className="min-h-[38px] px-2 rounded-lg border border-[#E4E7EC] text-xs disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === products.length - 1 || reorderMutation.isPending}
                  onClick={() => {
                    const next = products[idx + 1];
                    if (next) reorderMutation.mutate([{ id: p._id, sortOrder: idx + 2 }, { id: next._id, sortOrder: idx + 1 }]);
                  }}
                  title="Move down"
                  className="min-h-[38px] px-2 rounded-lg border border-[#E4E7EC] text-xs disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateMutation.mutate(p._id)}
                  title="Duplicate product"
                  className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => archiveMutation.mutate({ id: p._id, isArchived: !p.isArchived })}
                  title={p.isArchived ? 'Restore product' : 'Archive product'}
                  className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                    p.isArchived ? 'border-green-300 text-green-700' : 'border-red-200 text-red-700'
                  }`}
                >
                  {p.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Visual Guided 2-Column Product Studio Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-[#F7F8FA] rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl border border-[#E4E7EC]">
            {/* Sticky Modal Header */}
            <div className="bg-white px-5 py-3.5 border-b border-[#E4E7EC] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-extrabold text-[#17212B]">
                  {editingProd ? `Edit ${editingProd.name}` : 'Add New Bottle / Container'}
                </h2>
                <p className="text-xs text-gray-500">Photo, sizes, rates (₹), compatible caps & accessories</p>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl border border-[#E4E7EC] flex items-center justify-center hover:bg-gray-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT COLUMN: 3D Live Preview + Direct Photo Upload + Visibility Flags */}
                <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-0">
                  <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
                    <div className="aspect-square max-h-[240px] mx-auto w-full rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5]">
                      <BottlePreview
                        imageUrl={prodForm.imageMain || undefined}
                        productName={prodForm.name || 'New Bottle'}
                        slug={prodForm.slug || makeSlug(prodForm.name)}
                        bodyColour={prodForm.bodyColours[0] || 'White'}
                        groupMode={!prodForm.imageMain}
                      />
                    </div>

                    <div className="flex gap-2">
                      <label className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#EDF5EF] border border-[#287A38]/40 text-[#185A2A] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#dfeee3]">
                        <Upload className="w-3.5 h-3.5" />
                        {modalUploading ? 'Uploading...' : prodForm.imageMain ? 'Change Photo' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleModalImageUpload(f);
                          }}
                        />
                      </label>
                      {prodForm.imageMain && (
                        <button
                          type="button"
                          onClick={() => setProdForm({ ...prodForm, imageMain: '', imagePublicId: '' })}
                          className="min-h-[40px] px-3 rounded-xl border border-red-200 text-red-600 text-xs font-bold"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {uploadError && <p className="text-xs text-red-600 font-semibold">{uploadError}</p>}
                  </div>

                  {/* Quick Switches */}
                  <div className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                    <span className="block text-xs font-bold uppercase text-gray-500">Rules & Status</span>

                    <label className="flex items-center justify-between text-xs font-bold text-[#17212B] cursor-pointer">
                      <span>Show to Customers</span>
                      <input
                        type="checkbox"
                        checked={prodForm.isActive}
                        onChange={(e) => setProdForm({ ...prodForm, isActive: e.target.checked })}
                        className="w-4 h-4 accent-[#287A38]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer">
                      <span>Cap Mandatory (Included)</span>
                      <input
                        type="checkbox"
                        checked={prodForm.capMandatory}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            capMandatory: e.target.checked,
                            allowWithoutCap: e.target.checked ? false : prodForm.allowWithoutCap,
                          })
                        }
                        className="w-4 h-4 accent-[#287A38]"
                      />
                    </label>

                    {!prodForm.capMandatory && (
                      <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer">
                        <span>Allow Without Cap Option</span>
                        <input
                          type="checkbox"
                          checked={prodForm.allowWithoutCap}
                          onChange={(e) => setProdForm({ ...prodForm, allowWithoutCap: e.target.checked })}
                          className="w-4 h-4 accent-[#287A38]"
                        />
                      </label>
                    )}

                    <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer">
                      <span>Dual Neck (2 Caps)</span>
                      <input
                        type="checkbox"
                        checked={prodForm.dualNeck}
                        onChange={(e) => setProdForm({ ...prodForm, dualNeck: e.target.checked })}
                        className="w-4 h-4 accent-[#287A38]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer">
                      <span>Made to Order (On Order)</span>
                      <input
                        type="checkbox"
                        checked={prodForm.madeToOrder}
                        onChange={(e) => setProdForm({ ...prodForm, madeToOrder: e.target.checked })}
                        className="w-4 h-4 accent-[#287A38]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer">
                      <span>Supply Outside M.P. Only</span>
                      <input
                        type="checkbox"
                        checked={prodForm.outOfMpOnly}
                        onChange={(e) => setProdForm({ ...prodForm, outOfMpOnly: e.target.checked })}
                        className="w-4 h-4 accent-[#287A38]"
                      />
                    </label>

                    <div className="pt-2 border-t border-[#E4E7EC]">
                      <label className="block text-[11px] font-bold text-gray-500 mb-1">Verification</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['verified', 'needs_review'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setProdForm({ ...prodForm, verificationStatus: st })}
                            className={`min-h-[34px] rounded-lg text-xs font-bold border ${
                              prodForm.verificationStatus === st
                                ? 'bg-[#287A38] text-white border-[#287A38]'
                                : 'bg-white text-gray-600 border-[#E4E7EC]'
                            }`}
                          >
                            {st === 'verified' ? 'Verified' : 'Needs Review'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: Guided Sections */}
                <div className="lg:col-span-8 space-y-3.5">
                  {/* 1. Basic Info */}
                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#17212B]">1. Bottle Identity</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1">Bottle / Model Name *</label>
                        <input
                          type="text"
                          placeholder="e.g. Flair Regular"
                          value={prodForm.name}
                          onChange={(e) => {
                            const name = e.target.value;
                            setProdForm((prev) => ({
                              ...prev,
                              name,
                              ...(!editingProd
                                ? {
                                    modelCode: makeCode(name),
                                    slug: makeSlug(name),
                                  }
                                : {}),
                            }));
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1">Model Code *</label>
                        <input
                          type="text"
                          placeholder="e.g. FLR"
                          value={prodForm.modelCode}
                          onChange={(e) => setProdForm({ ...prodForm, modelCode: e.target.value.toUpperCase() })}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-bold uppercase"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1">Category *</label>
                        <select
                          value={prodForm.categoryId}
                          onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm font-semibold"
                        >
                          {catData?.categories.map((c) => (
                            <option key={c._id} value={c._id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1">Subcategory (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. Agro Bottle / Round Jar"
                          value={prodForm.subcategory}
                          onChange={(e) => setProdForm({ ...prodForm, subcategory: e.target.value })}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#E4E7EC] text-sm"
                        />
                      </div>
                    </div>
                  </section>

                  {/* 2. Body Colours & Included Components (Visual 3D Bottle Swatches) */}
                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
                    <div>
                      <span className="block text-sm font-extrabold text-[#17212B] mb-2">2. Body Colours</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {Array.from(new Set([...PRESET_BODY_COLOURS, ...prodForm.bodyColours])).map((col) => {
                          const active = prodForm.bodyColours.includes(col);
                          return (
                            <button
                              key={col}
                              type="button"
                              onClick={() => {
                                const next = active
                                  ? prodForm.bodyColours.filter((x) => x !== col)
                                  : [...prodForm.bodyColours, col];
                                if (next.length > 0) setProdForm({ ...prodForm, bodyColours: next });
                              }}
                              className={`min-h-[48px] pl-1.5 pr-3 py-1 rounded-xl border-2 text-xs font-bold inline-flex items-center gap-2 transition-all ${
                                active
                                  ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A]'
                                  : 'border-[#E4E7EC] bg-white text-gray-600'
                              }`}
                            >
                              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                                <BottlePreview
                                  productName={prodForm.name || 'Bottle'}
                                  slug={prodForm.slug || makeSlug(prodForm.name)}
                                  bodyColour={col}
                                />
                              </div>
                              <span>{col}</span>
                              {active && <Check className="w-3.5 h-3.5 text-[#287A38]" />}
                            </button>
                          );
                        })}
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            value={customBodyColour}
                            onChange={(e) => setCustomBodyColour(e.target.value)}
                            placeholder="Other colour"
                            className="w-28 min-h-[34px] px-2.5 rounded-full border border-[#E4E7EC] text-xs"
                          />
                          {customBodyColour.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                const val = customBodyColour.trim();
                                if (!prodForm.bodyColours.includes(val)) {
                                  setProdForm({ ...prodForm, bodyColours: [...prodForm.bodyColours, val] });
                                }
                                setCustomBodyColour('');
                              }}
                              className="min-h-[34px] px-2.5 rounded-full bg-[#287A38] text-white text-xs font-bold"
                            >
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E4E7EC]">
                      <span className="block text-xs font-bold text-gray-500 mb-2">Included in Box / Standard Set</span>
                      <div className="flex flex-wrap gap-1.5">
                        {PRESET_COMPONENTS.map((comp) => {
                          const active = prodForm.includedComponents.includes(comp);
                          return (
                            <button
                              key={comp}
                              type="button"
                              onClick={() => {
                                const next = active
                                  ? prodForm.includedComponents.filter((x) => x !== comp)
                                  : [...prodForm.includedComponents, comp];
                                setProdForm({ ...prodForm, includedComponents: next });
                              }}
                              className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
                                active
                                  ? 'border-[#287A38] bg-[#287A38] text-white'
                                  : 'border-[#E4E7EC] bg-[#F7F8FA] text-gray-600'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />} {comp}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* 3. Sizes, Packing & Rates (₹/pc) */}
                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-[#17212B]">3. Sizes, Packing & Rates</h3>
                        {prodForm.bodyColours.length > 1 && prodForm.variants.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const existing = new Set(prodForm.variants.map((v) => `${v.capacity}-${v.unit}-${v.bodyColour}`));
                              const baseSizes = prodForm.variants.filter((v, i, arr) =>
                                arr.findIndex((x) => x.capacity === v.capacity && x.unit === v.unit) === i
                              );
                              const extras: ProductVariantRow[] = [];
                              prodForm.bodyColours.forEach((col) => {
                                baseSizes.forEach((b) => {
                                  const key = `${b.capacity}-${b.unit}-${col}`;
                                  if (!existing.has(key)) {
                                    existing.add(key);
                                    extras.push({
                                      ...b,
                                      variantKey: key,
                                      bodyColour: col,
                                      sku: `${(prodForm.modelCode || 'PRD').toUpperCase()}-${b.capacity}${b.unit.toUpperCase()}-${col.slice(0, 3).toUpperCase()}`,
                                    });
                                  }
                                });
                              });
                              if (extras.length > 0) setProdForm({ ...prodForm, variants: [...prodForm.variants, ...extras] });
                            }}
                            className="min-h-[30px] px-2.5 rounded-lg border border-[#F58220] bg-orange-50 text-[#C45E08] text-[11px] font-bold"
                          >
                            + Generate All Colour Sizes
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {PRESET_SIZES.map((sz) => (
                          <button
                            key={sz.label}
                            type="button"
                            onClick={() => addPresetSize(sz)}
                            className="min-h-[30px] px-2.5 rounded-lg bg-[#EDF5EF] hover:bg-[#dceee0] text-[#185A2A] text-[11px] font-bold"
                          >
                            + {sz.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {prodForm.variants.length === 0 ? (
                      <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">
                        Tap a size preset above (e.g. + 500 ml or + 500 gm) to add sizes.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {prodForm.variants.map((v, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end p-2.5 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA]/80"
                          >
                            <div className="col-span-2 sm:col-span-3 flex items-end gap-1.5">
                              <div className="pb-1">
                                <CapacityScaleGraphic capacity={v.capacity || 100} unit={v.unit || 'ml'} />
                              </div>
                              <div className="flex-1 flex gap-1">
                                <div className="w-16">
                                  <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Size</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={v.capacity}
                                    onChange={(e) => {
                                      const next = [...prodForm.variants];
                                      next[idx] = { ...v, capacity: Number(e.target.value), label: `${e.target.value} ${v.unit}` };
                                      setProdForm({ ...prodForm, variants: next });
                                    }}
                                    placeholder="500"
                                    className="w-full min-h-[36px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-extrabold tabular-nums"
                                  />
                                </div>
                                <div className="flex-1">
                                  <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Unit</span>
                                  <select
                                    value={v.unit}
                                    onChange={(e) => {
                                      const unit = e.target.value as CapacityUnit;
                                      const next = [...prodForm.variants];
                                      next[idx] = { ...v, unit, label: `${v.capacity} ${unit}` };
                                      setProdForm({ ...prodForm, variants: next });
                                    }}
                                    className="w-full min-h-[36px] px-1.5 rounded-lg border border-[#E4E7EC] bg-white text-xs font-semibold"
                                  >
                                    <option value="ml">ml</option>
                                    <option value="litre">litre</option>
                                    <option value="gm">gm</option>
                                    <option value="kg">kg</option>
                                  </select>
                                </div>
                              </div>
                            </div>

                            <div className="sm:col-span-2">
                              <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Body Colour</span>
                              <select
                                value={v.bodyColour}
                                onChange={(e) => {
                                  const next = [...prodForm.variants];
                                  next[idx] = { ...v, bodyColour: e.target.value };
                                  setProdForm({ ...prodForm, variants: next });
                                }}
                                className="w-full min-h-[36px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-semibold"
                              >
                                {Array.from(new Set([...prodForm.bodyColours, v.bodyColour])).map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-2">
                              <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Rate (₹/pc)</span>
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">₹</span>
                                <RupeeInput
                                  paise={v.pricePaise}
                                  onChangePaise={(nextPaise) => {
                                    const next = [...prodForm.variants];
                                    next[idx] = { ...v, pricePaise: nextPaise };
                                    setProdForm({ ...prodForm, variants: next });
                                  }}
                                  className="w-full min-h-[36px] pl-5 pr-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-extrabold tabular-nums text-right"
                                />
                              </div>
                            </div>

                            <div className="sm:col-span-2">
                              <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Min Qty</span>
                              <input
                                type="number"
                                min={1}
                                value={v.minOrderQty}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value) || 1);
                                  const next = [...prodForm.variants];
                                  next[idx] = { ...v, minOrderQty: val };
                                  setProdForm({ ...prodForm, variants: next });
                                }}
                                placeholder="Min Qty"
                                className="w-full min-h-[36px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-bold tabular-nums"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <span className="block text-[9px] font-bold uppercase text-gray-500 mb-0.5">Pcs / Pack</span>
                              <input
                                type="number"
                                min={1}
                                value={v.piecesPerPack}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value) || 1);
                                  const next = [...prodForm.variants];
                                  next[idx] = { ...v, piecesPerPack: val, packMultiples: val };
                                  setProdForm({ ...prodForm, variants: next });
                                }}
                                placeholder="Pcs/Pack"
                                className="w-full min-h-[36px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-bold tabular-nums"
                              />
                            </div>

                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                disabled={prodForm.variants.length <= 1}
                                onClick={() =>
                                  setProdForm({ ...prodForm, variants: prodForm.variants.filter((_, i) => i !== idx) })
                                }
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 4. Compatible Caps & Colours (3D Swatch Selector) */}
                  <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-[#17212B]">4. Compatible Caps & Colours</h3>
                      <div className="flex gap-2 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setProdForm({ ...prodForm, compatibleCapColourIds: capColours.map((c) => c._id) })}
                          className="text-[#287A38]"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setProdForm({ ...prodForm, compatibleCapColourIds: [] })}
                          className="text-gray-400"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    {capTypes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {capTypes.map((ct) => {
                          const active = prodForm.compatibleCapTypeIds.includes(ct._id);
                          return (
                            <button
                              key={ct._id}
                              type="button"
                              onClick={() =>
                                setProdForm({
                                  ...prodForm,
                                  compatibleCapTypeIds: active
                                    ? prodForm.compatibleCapTypeIds.filter((x) => x !== ct._id)
                                    : [...prodForm.compatibleCapTypeIds, ct._id],
                                })
                              }
                              className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
                                active ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A]' : 'border-[#E4E7EC] text-gray-600'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />} {ct.name}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                      {capColours.map((c) => {
                        const active = prodForm.compatibleCapColourIds.includes(c._id);
                        return (
                          <button
                            key={c._id}
                            type="button"
                            onClick={() =>
                              setProdForm({
                                ...prodForm,
                                compatibleCapColourIds: active
                                  ? prodForm.compatibleCapColourIds.filter((x) => x !== c._id)
                                  : [...prodForm.compatibleCapColourIds, c._id],
                              })
                            }
                            className={`p-1 rounded-xl border flex flex-col items-center gap-0.5 relative ${
                              active ? 'border-[#287A38] bg-[#EDF5EF]' : 'border-[#E4E7EC] bg-white opacity-50'
                            }`}
                          >
                            {active && (
                              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                            <CapSwatchPhoto imageUrl={c.imageUrl} name={c.name} hex={c.hex} className="w-7 h-7" />
                            <span className="text-[9px] font-semibold truncate w-full text-center">{c.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 5. Accessories Rules */}
                  {accessoriesList.length > 0 && (
                    <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-2.5">
                      <h3 className="text-sm font-extrabold text-[#17212B]">5. Compatible Accessories</h3>
                      <div className="space-y-2">
                        {accessoriesList.map((acc) => {
                          const cfg = prodForm.accessoryMap[acc.code] || {
                            state: 'NOT_COMPATIBLE' as AccessoryState,
                            pricePaise: acc.defaultPricePaise || 0,
                            label: acc.name,
                            accessoryId: acc._id,
                          };
                          return (
                            <div
                              key={acc._id}
                              className="p-2.5 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA]/60 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 shrink-0 flex items-center justify-center [&>svg]:w-8 [&>svg]:h-8">
                                  <AccessoryIcon code={acc.code} imageUrl={acc.imageUrl} />
                                </div>
                                <span className="text-xs font-bold text-[#17212B]">{acc.name}</span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                  { key: 'NOT_COMPATIBLE', label: 'Off' },
                                  { key: 'INCLUDED_BY_DEFAULT', label: 'Included' },
                                  { key: 'OPTIONAL', label: 'Optional' },
                                  { key: 'OPTIONAL_EXTRA', label: 'Extra ₹' },
                                ].map((st) => (
                                  <button
                                    key={st.key}
                                    type="button"
                                    onClick={() =>
                                      setProdForm({
                                        ...prodForm,
                                        accessoryMap: {
                                          ...prodForm.accessoryMap,
                                          [acc.code]: { ...cfg, state: st.key as AccessoryState },
                                        },
                                      })
                                    }
                                    className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border ${
                                      cfg.state === st.key
                                        ? 'bg-[#287A38] text-white border-[#287A38]'
                                        : 'bg-white text-gray-600 border-[#E4E7EC]'
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                ))}
                                {cfg.state === 'OPTIONAL_EXTRA' && (
                                  <div className="relative">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400">₹</span>
                                    <RupeeInput
                                      paise={cfg.pricePaise}
                                      onChangePaise={(p) =>
                                        setProdForm({
                                          ...prodForm,
                                          accessoryMap: {
                                            ...prodForm.accessoryMap,
                                            [acc.code]: { ...cfg, pricePaise: p },
                                          },
                                        })
                                      }
                                      className="w-16 min-h-[30px] pl-4 pr-1.5 rounded-lg border border-[#287A38] bg-white text-xs font-bold text-right"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="bg-white px-5 py-3.5 border-t border-[#E4E7EC] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-red-600 font-semibold">
                {saveProductMutation.isError && (saveProductMutation.error as Error).message}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E4E7EC] text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!prodForm.name.trim() || !prodForm.modelCode.trim() || prodForm.variants.length === 0 || saveProductMutation.isPending}
                  onClick={() => saveProductMutation.mutate()}
                  className="min-h-[42px] px-6 rounded-xl bg-[#287A38] hover:bg-[#185A2A] text-white text-sm font-bold disabled:opacity-50"
                >
                  {saveProductMutation.isPending ? 'Saving...' : editingProd ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {csvOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-3">
            <h2 className="text-lg font-bold text-[#17212B]">CSV Catalogue Rate & Packing Import</h2>
            <p className="text-xs text-gray-500">
              Required headers: <code>slug,variantKey,pricePaise,minOrderQty</code>
            </p>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="slug,variantKey,pricePaise,minOrderQty"
              className="w-full p-3 rounded-xl border border-[#E4E7EC] text-xs font-mono"
            />
            {csvPreview.length > 0 && (
              <div className="max-h-40 overflow-y-auto border border-[#E4E7EC] rounded-xl p-2 text-xs space-y-1">
                {csvPreview.map((r) => (
                  <div key={r.row}>
                    Row {r.row} ({r.slug}): <strong>{r.status}</strong> — {r.message}
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCsvOpen(false)} className="min-h-[42px] px-4 rounded-xl border border-[#E4E7EC] text-sm font-semibold">
                Close
              </button>
              <button type="button" onClick={() => runCsvImport(true)} className="min-h-[42px] px-4 rounded-xl border border-[#287A38] text-[#287A38] text-sm font-bold">
                Preview
              </button>
              <button type="button" onClick={() => runCsvImport(false)} className="min-h-[42px] px-4 rounded-xl bg-[#287A38] text-white text-sm font-bold">
                Commit Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
