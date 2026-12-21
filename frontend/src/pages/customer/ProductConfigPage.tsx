import React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Minus, Plus, AlertCircle, ShoppingBag, PackageCheck, Star } from 'lucide-react';
import { apiFetch, ApiError, formatINR } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { translations } from '../../i18n/translations';
import {
  BottlePreview,
  CapSwatchPhoto,
  AccessoryIcon,
  CapacityScaleGraphic,
  CapOptionGraphic,
  PackCartonGraphic,
} from '../../components/BottlePreview';

interface VariantItem {
  variantKey: string;
  sku: string;
  capacity: number;
  unit: 'ml' | 'litre' | 'gm' | 'kg';
  label: string;
  variation?: string;
  bodyColour: string;
  weightGm?: string;
  pricePaise?: number;
  minOrderQty: number;
  piecesPerPack: number;
  packMultiples: number;
  altPackSizes: number[];
  allowCustomQty: boolean;
  imageUrl?: string;
}

interface CapColourItem {
  _id: string;
  code: string;
  name: string;
  hex: string;
  imageUrl?: string;
}

interface CapTypeItem {
  _id: string;
  code: string;
  name: string;
}

interface AccessoryRuleItem {
  accessoryId?: { _id: string; imageUrl?: string };
  code: string;
  label: string;
  state: 'MANDATORY' | 'INCLUDED_BY_DEFAULT' | 'OPTIONAL' | 'OPTIONAL_EXTRA' | 'NOT_COMPATIBLE' | 'REQUIRES_ADMIN_CONFIRMATION';
  pricePaise?: number;
  priceByCapacityPaise?: Record<string, number>;
  allowIndependentQty: boolean;
  requiresCap: boolean;
}

interface ProductDetail {
  _id: string;
  name: string;
  slug: string;
  modelCode: string;
  categoryId?: { _id: string; name: string; slug: string };
  images?: { main?: string; byBodyColour?: Record<string, string>; byCapacity?: Record<string, string> };
  bodyColours: string[];
  variants: VariantItem[];
  compatibleCapTypeIds: CapTypeItem[];
  compatibleCapColourIds: CapColourItem[];
  includedComponents: string[];
  accessoryRules: AccessoryRuleItem[];
  allowWithoutCap: boolean;
  capMandatory: boolean;
  restrictions: { madeToOrder: boolean; madeToOrderNote?: string; dualNeck: boolean; outOfMpOnly: boolean };
}

const StepHeading: React.FC<{ step: number; title: string }> = ({ step, title }) => (
  <div className="flex items-center gap-2 mb-2.5">
    <span className="w-5 h-5 rounded-full bg-[#287A38] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
      {step}
    </span>
    <h2 className="text-sm font-bold text-[#17212B]">{title}</h2>
  </div>
);

export const ProductConfigPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const editLineId = searchParams.get('editLineId') || undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { lang } = useAppStore();
  const t = translations[lang];

  const { data, isLoading, error } = useQuery({
    queryKey: ['product', slug],
    queryFn: () =>
      apiFetch<{
        product: ProductDetail;
        pricingPolicy: { mode: string; showPrices: boolean };
      }>(`/catalogue/products/${slug}`),
    placeholderData: () => {
      const cached = queryClient.getQueryData<{ products: ProductDetail[] }>(['products-all']);
      const matched = cached?.products?.find((p) => p.slug === slug);
      if (!matched) return undefined;
      return {
        product: {
          ...matched,
          compatibleCapTypeIds: matched.compatibleCapTypeIds || [],
          compatibleCapColourIds: matched.compatibleCapColourIds || [],
          includedComponents: matched.includedComponents || [],
          accessoryRules: matched.accessoryRules || [],
          bodyColours: matched.bodyColours || ['White'],
          variants: matched.variants || [],
          allowWithoutCap: matched.allowWithoutCap ?? false,
          capMandatory: matched.capMandatory ?? true,
          restrictions: matched.restrictions || { madeToOrder: false, dualNeck: false, outOfMpOnly: false },
        },
        pricingPolicy: { mode: 'HIDDEN', showPrices: false },
      };
    },
  });

  const { data: draftData } = useQuery({
    queryKey: ['draft'],
    queryFn: () => apiFetch<{ draft: { items: Array<Record<string, unknown>> } }>('/draft'),
    enabled: Boolean(editLineId),
  });

  const product = data?.product;
  const showPrices = Boolean(data?.pricingPolicy?.showPrices);

  const [selectedColour, setSelectedColour] = React.useState<string>('');
  const [selectedVariantKey, setSelectedVariantKey] = React.useState<string>('');
  const [capRequired, setCapRequired] = React.useState<boolean>(true);
  const [capTypeId, setCapTypeId] = React.useState<string>('');
  const [capColourId, setCapColourId] = React.useState<string>('');
  const [secondaryCapColourId, setSecondaryCapColourId] = React.useState<string>('');
  const [selectedAccessories, setSelectedAccessories] = React.useState<Record<string, number>>({});
  const [customAccQtyCodes, setCustomAccQtyCodes] = React.useState<Record<string, boolean>>({});
  const [quantityMode, setQuantityMode] = React.useState<'PIECES' | 'PACKS'>('PIECES');
  const [quantityInput, setQuantityInput] = React.useState<number>(0);
  const [itemNotes, setItemNotes] = React.useState<string>('');
  const [showNoteInput, setShowNoteInput] = React.useState(false);
  const [qtyError, setQtyError] = React.useState<{ message: string; lower?: number; upper?: number } | null>(null);
  const [addedToast, setAddedToast] = React.useState(false);
  const [favoriteSaved, setFavoriteSaved] = React.useState(false);

  React.useEffect(() => {
    if (!product) return;
    if (editLineId && !draftData) return;
    const editItem = editLineId
      ? draftData?.draft?.items?.find((i) => i.lineId === editLineId)
      : undefined;

    if (editItem) {
      setSelectedColour(String(editItem.bodyColour || product.bodyColours[0] || 'White'));
      setSelectedVariantKey(String(editItem.variantKey));
      setCapRequired(editItem.capRequired !== false);
      setCapTypeId(String(editItem.capTypeId || product.compatibleCapTypeIds[0]?._id || ''));
      setCapColourId(String(editItem.capColourId || product.compatibleCapColourIds[0]?._id || ''));
      setSecondaryCapColourId(String(editItem.secondaryCapColourId || ''));
      const accMap: Record<string, number> = {};
      if (Array.isArray(editItem.accessories)) {
        for (const a of editItem.accessories as Array<{ code: string; quantity: number }>) {
          accMap[a.code] = a.quantity;
        }
      }
      setSelectedAccessories(accMap);
      const qMode = (editItem.quantityMode as 'PIECES' | 'PACKS') || 'PIECES';
      setQuantityMode(qMode);
      setQuantityInput(qMode === 'PACKS' ? Number(editItem.packCount || 1) : Number(editItem.quantityPieces || 250));
      setItemNotes(String(editItem.itemNotes || ''));
    } else if (!selectedVariantKey && product.variants.length > 0) {
      const firstVar = product.variants[0];
      setSelectedColour(firstVar.bodyColour);
      setSelectedVariantKey(firstVar.variantKey);
      setCapRequired(true);
      setCapTypeId(product.compatibleCapTypeIds[0]?._id || '');
      setCapColourId(product.compatibleCapColourIds[0]?._id || '');
      setSecondaryCapColourId(product.compatibleCapColourIds[0]?._id || '');
      setQuantityInput(firstVar.minOrderQty);
    }
  }, [product, editLineId, draftData, selectedVariantKey]);

  const effectiveColour = selectedColour || product?.variants?.[0]?.bodyColour || product?.bodyColours?.[0] || 'White';

  const activeVariants = React.useMemo(() => {
    if (!product) return [];
    const filtered = product.variants.filter((v) => v.bodyColour === effectiveColour);
    return filtered.length > 0 ? filtered : product.variants;
  }, [product, effectiveColour]);

  const activeVariant = React.useMemo(() => {
    return activeVariants.find((v) => v.variantKey === selectedVariantKey) || activeVariants[0];
  }, [activeVariants, selectedVariantKey]);

  const firstCapTypeId =
    typeof product?.compatibleCapTypeIds?.[0] === 'string'
      ? product.compatibleCapTypeIds[0]
      : product?.compatibleCapTypeIds?.[0]?._id || '';
  const firstCapColId =
    typeof product?.compatibleCapColourIds?.[0] === 'string'
      ? product.compatibleCapColourIds[0]
      : product?.compatibleCapColourIds?.[0]?._id || '';

  const effectiveCapTypeId = capTypeId || firstCapTypeId;
  const effectiveCapColourId = capColourId || firstCapColId;
  const effectiveSecondaryCapColourId = secondaryCapColourId || firstCapColId;
  const effectiveQuantityInput = quantityInput > 0 ? quantityInput : (activeVariant?.minOrderQty || 250);

  const handleColourChange = (colour: string) => {
    setSelectedColour(colour);
    if (!product) return;
    const match =
      product.variants.find((v) => v.bodyColour === colour && v.capacity === activeVariant?.capacity && v.unit === activeVariant?.unit) ||
      product.variants.find((v) => v.bodyColour === colour);
    if (match) {
      setSelectedVariantKey(match.variantKey);
      setQuantityInput(quantityMode === 'PACKS' ? 1 : match.minOrderQty);
      setQtyError(null);
    }
  };

  const handleVariantSelect = (v: VariantItem) => {
    setSelectedVariantKey(v.variantKey);
    setQuantityInput(quantityMode === 'PACKS' ? 1 : v.minOrderQty);
    setQtyError(null);
  };

  const piecesPerPack = activeVariant?.piecesPerPack || 250;
  const totalPieces = quantityMode === 'PACKS' ? effectiveQuantityInput * piecesPerPack : effectiveQuantityInput;
  const totalPacks = Math.max(1, Math.round(totalPieces / piecesPerPack));

  // Keep non-customized optional accessory quantities in sync with bottle quantity
  React.useEffect(() => {
    if (!totalPieces) return;
    setSelectedAccessories((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      let changed = false;
      const next: Record<string, number> = {};
      for (const k of keys) {
        if (customAccQtyCodes[k]) {
          next[k] = prev[k];
        } else {
          next[k] = totalPieces;
          if (prev[k] !== totalPieces) changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [totalPieces, customAccQtyCodes]);

  // Clear cap-dependent accessories when customer switches to Without Cap
  React.useEffect(() => {
    if (capRequired || !product) return;
    const capOnlyCodes = new Set(product.accessoryRules.filter((a) => a.requiresCap).map((a) => a.code));
    if (capOnlyCodes.size === 0) return;
    setSelectedAccessories((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const code of capOnlyCodes) {
        if (code in next) {
          delete next[code];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [capRequired, product]);

  const validateQtyClient = (pieces: number, v?: VariantItem) => {
    if (!v) return;
    if (!Number.isInteger(pieces) || pieces < v.minOrderQty) {
      setQtyError({ message: `Minimum order is ${v.minOrderQty} pieces.`, upper: v.minOrderQty });
      return;
    }
    const mults = [v.packMultiples, ...(v.altPackSizes || [])].filter((n) => n > 0);
    if (!v.allowCustomQty && !mults.some((m) => pieces % m === 0)) {
      const step = v.packMultiples || v.piecesPerPack;
      const lower = Math.max(v.minOrderQty, Math.floor(pieces / step) * step);
      const upper = Math.max(v.minOrderQty, Math.ceil(pieces / step) * step);
      setQtyError({
        message: `Must be a multiple of ${mults.join(' or ')} pieces.`,
        lower: lower >= v.minOrderQty ? lower : undefined,
        upper,
      });
      return;
    }
    setQtyError(null);
  };

  const selectedCapObj = product?.compatibleCapColourIds.find((c) => c._id === effectiveCapColourId);
  const secondaryCapObj = product?.compatibleCapColourIds.find((c) => c._id === effectiveSecondaryCapColourId);

  const saveFavoriteMutation = useMutation({
    mutationFn: async () => {
      if (!product || !activeVariant) throw new Error('Select a capacity');
      const validated = await apiFetch<{ line: unknown }>('/catalogue/validate-config', {
        method: 'POST',
        body: JSON.stringify({
          productId: product._id,
          variantKey: activeVariant.variantKey,
          capRequired,
          capTypeId: capRequired && effectiveCapTypeId ? effectiveCapTypeId : undefined,
          capColourId: capRequired && effectiveCapColourId ? effectiveCapColourId : undefined,
          secondaryCapColourId:
            capRequired && product.restrictions?.dualNeck && effectiveSecondaryCapColourId ? effectiveSecondaryCapColourId : undefined,
          selectedAccessories: Object.keys(selectedAccessories).map((code) => ({
            code,
            quantity: selectedAccessories[code] || totalPieces,
          })),
          quantityMode,
          quantityValue: effectiveQuantityInput,
          itemNotes,
        }),
      });
      return apiFetch('/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: `${product.name} (${activeVariant.label}${capRequired && selectedCapObj ? ` · ${selectedCapObj.name}` : ''})`,
          kind: 'FAVORITE_ITEM',
          fromDraft: false,
          items: [validated.line],
        }),
      });
    },
    onSuccess: () => {
      setFavoriteSaved(true);
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      setTimeout(() => setFavoriteSaved(false), 3000);
    },
  });

  const addToOrderMutation = useMutation({
    mutationFn: async (goToBasket: boolean) => {
      if (!product || !activeVariant) throw new Error('Select a capacity');
      const accArray = product.accessoryRules
        .filter((r) => {
          if (r.state === 'NOT_COMPATIBLE') return false;
          if (r.requiresCap && !capRequired) return false;
          if (r.state === 'MANDATORY' || r.state === 'INCLUDED_BY_DEFAULT') return true;
          return r.code in selectedAccessories;
        })
        .map((r) => ({
          code: r.code,
          quantity: selectedAccessories[r.code] || totalPieces,
        }));

      await apiFetch('/draft/items', {
        method: 'POST',
        body: JSON.stringify({
          lineId: editLineId,
          productId: product._id,
          variantKey: activeVariant.variantKey,
          capRequired,
          capTypeId: capRequired && effectiveCapTypeId ? effectiveCapTypeId : undefined,
          capColourId: capRequired && effectiveCapColourId ? effectiveCapColourId : undefined,
          secondaryCapColourId:
            capRequired && product.restrictions?.dualNeck && effectiveSecondaryCapColourId ? effectiveSecondaryCapColourId : undefined,
          selectedAccessories: accArray,
          quantityMode,
          quantityValue: effectiveQuantityInput,
          itemNotes,
        }),
      });
      return goToBasket;
    },
    onSuccess: (goToBasket) => {
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      if (editLineId || goToBasket) {
        navigate('/order');
      } else {
        setAddedToast(true);
        setTimeout(() => setAddedToast(false), 3000);
      }
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'INVALID_QUANTITY') {
        const d = err.details as { nearestLower?: number; nearestUpper?: number } | undefined;
        setQtyError({ message: err.message, lower: d?.nearestLower, upper: d?.nearestUpper });
      }
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse space-y-4">
        <div className="h-48 bg-gray-200 rounded-xl" />
        <div className="h-6 bg-gray-200 rounded w-1/3" />
        <div className="h-24 bg-gray-100 rounded-xl" />
      </div>
    );
  }
  if (error || !product) {
    return (
      <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm text-red-600">{(error as Error)?.message || 'Product unavailable'}</p>
        <button type="button" onClick={() => navigate('/products')} className="min-h-[44px] px-5 rounded-xl bg-[#287A38] text-white text-sm font-bold">
          {t.backToProducts}
        </button>
      </div>
    );
  }

  const exactImageUrl =
    activeVariant?.imageUrl ||
    product.images?.byBodyColour?.[selectedColour] ||
    (activeVariant ? product.images?.byCapacity?.[`${activeVariant.capacity} ${activeVariant.unit}`] : '') ||
    product.images?.main;

  const estimatedUnitPaise = (() => {
    if (!showPrices || !activeVariant || typeof activeVariant.pricePaise !== 'number') return undefined;
    let total = activeVariant.pricePaise;
    for (const rule of product.accessoryRules) {
      if (rule.state === 'OPTIONAL_EXTRA' && rule.code in selectedAccessories) {
        const capKey = `${activeVariant.capacity} ${activeVariant.unit}`;
        total += rule.priceByCapacityPaise?.[capKey] ?? rule.pricePaise ?? 0;
      }
    }
    return total;
  })();

  const visibleAccessories = product.accessoryRules.filter(
    (r) => r.state !== 'NOT_COMPATIBLE' && !(r.requiresCap && !capRequired)
  );

  // Dynamic step numbering depending on whether body colour & accessories are shown
  let stepCounter = 1;
  const stepColour = product.bodyColours.length > 1 ? stepCounter++ : 0;
  const stepCapacity = stepCounter++;
  const stepCap = stepCounter++;
  const stepAccessories = visibleAccessories.length > 0 ? stepCounter++ : 0;
  const stepQuantity = stepCounter++;

  return (
    <div className="pb-28 space-y-4">
      <button
        type="button"
        onClick={() => navigate('/products')}
        className="min-h-[44px] px-3 -ml-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-bold text-[#185A2A] hover:bg-[#EDF5EF] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.backToProducts}
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* A. Product Identification & Live 3D Showcase */}
        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-2xl p-3.5 sm:p-5 lg:sticky lg:top-20 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
          <div className="relative aspect-[4/3] sm:aspect-square max-h-[210px] sm:max-h-[340px] lg:max-h-[360px] mx-auto w-full rounded-2xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] mb-3">
            <BottlePreview
              imageUrl={exactImageUrl}
              productName={product.name}
              slug={product.slug}
              categorySlug={product.categoryId?.slug}
              bodyColour={selectedColour || activeVariant?.bodyColour || 'White'}
              capColourHex={selectedCapObj?.hex || '#287A38'}
              capRequired={capRequired}
              isTwinNeck={product.restrictions?.dualNeck}
              secondaryCapHex={secondaryCapObj?.hex}
            />

            {/* Floating Live Capacity & Body Colour Pills (Stitch pattern) */}
            <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-20">
              {activeVariant && (
                <span className="px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs border border-[#E4E7EC] text-xs font-extrabold text-[#17212B] tabular-nums shadow-xs">
                  {activeVariant.label}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 backdrop-blur-xs border border-[#E4E7EC] text-xs font-bold text-[#17212B] shadow-xs">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-gray-400"
                  style={{
                    backgroundColor: (selectedColour || activeVariant?.bodyColour) === 'Black' ? '#1E2126' : '#FFFFFF',
                  }}
                />
                {selectedColour || activeVariant?.bodyColour}
              </span>
            </div>

            {/* Bottom Floating Active Cap Pill */}
            <div className="absolute bottom-2.5 left-3 right-3 px-3 py-1.5 rounded-xl bg-white/95 backdrop-blur-xs border border-[#E4E7EC] shadow-xs flex items-center justify-between text-xs z-20">
              <span className="font-semibold text-gray-500">Cap</span>
              {capRequired ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[#185A2A]">
                  {selectedCapObj && (
                    <span
                      className="w-3 h-3 rounded-full border border-black/20"
                      style={{ backgroundColor: selectedCapObj.hex }}
                    />
                  )}
                  {selectedCapObj?.name || 'Standard'}
                </span>
              ) : (
                <span className="font-extrabold text-[#C45E08]">Without Cap</span>
              )}
            </div>
          </div>

          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold text-[#17212B]">{product.name}</h1>
              <p className="text-xs text-gray-500 font-semibold mt-0.5">{product.modelCode}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {product.restrictions?.madeToOrder && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                  On Order
                </span>
              )}
              <button
                type="button"
                disabled={saveFavoriteMutation.isPending || Boolean(qtyError)}
                onClick={() => saveFavoriteMutation.mutate()}
                title="Save as Favorite Configuration"
                className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                  favoriteSaved
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-[#E4E7EC] text-gray-700 hover:border-amber-300'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${favoriteSaved ? 'fill-amber-500 text-amber-500' : 'text-[#F58220]'}`} />
                {favoriteSaved ? 'Saved' : 'Favorite'}
              </button>
            </div>
          </div>

          {/* Live Selection Summary Chips (Desktop only — mobile already shows live pills on image) */}
          <div className="hidden lg:flex mt-3 flex-wrap gap-1.5">
            {activeVariant && (
              <span className="px-2.5 py-1 rounded-lg bg-[#EDF5EF] text-[#185A2A] text-xs font-bold">
                {activeVariant.label}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs font-semibold text-[#17212B]">
              Body: {selectedColour || activeVariant?.bodyColour}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E4E7EC] text-xs font-semibold text-[#17212B] inline-flex items-center gap-1.5">
              {capRequired ? (
                <>
                  {selectedCapObj && (
                    <span className="w-2.5 h-2.5 rounded-full border border-gray-300" style={{ backgroundColor: selectedCapObj.hex }} />
                  )}
                  Cap: {selectedCapObj?.name || 'Standard'}
                </>
              ) : (
                'Without Cap'
              )}
            </span>
          </div>

          {product.includedComponents.length > 0 && (
            <div className="mt-3 pt-3 border-t border-[#E4E7EC] flex flex-wrap items-center gap-1.5 text-xs">
              <PackageCheck className="w-4 h-4 text-[#287A38] shrink-0" />
              <span className="font-semibold text-gray-700">Included:</span>
              {product.includedComponents.map((comp) => (
                <span key={comp} className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium">
                  {comp}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Configuration Steps */}
        <div className="lg:col-span-7 space-y-4">
          {product.bodyColours.length > 1 && (
            <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5">
              <StepHeading step={stepColour} title={t.bottleBodyColour} />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {product.bodyColours.map((col) => {
                  const selected = effectiveColour === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => handleColourChange(col)}
                      className={`min-h-[68px] p-2.5 rounded-xl border-2 font-bold text-sm flex items-center gap-2.5 transition-all relative ${
                        selected
                          ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A] shadow-xs'
                          : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-[#287A38]/50'
                      }`}
                    >
                      <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                        <BottlePreview
                          imageUrl={product.images?.byBodyColour?.[col]}
                          productName={product.name}
                          slug={product.slug}
                          categorySlug={product.categoryId?.slug}
                          bodyColour={col}
                          capColourHex={selectedCapObj?.hex || '#287A38'}
                          capRequired={capRequired}
                        />
                      </div>
                      <span className="truncate">{col}</span>
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Size / Capacity */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4">
            <StepHeading step={stepCapacity} title={t.selectCapacity} />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {activeVariants.map((v) => {
                const selected = activeVariant?.variantKey === v.variantKey;
                return (
                  <button
                    key={v.variantKey}
                    type="button"
                    onClick={() => handleVariantSelect(v)}
                    className={`min-h-[64px] p-3 rounded-xl border-2 text-left transition-all relative flex items-center gap-2.5 ${
                      selected
                        ? 'border-[#287A38] bg-[#287A38] text-white shadow-xs'
                        : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-[#287A38]'
                    }`}
                  >
                    <CapacityScaleGraphic capacity={v.capacity} unit={v.unit} selected={selected} />
                    <div className="min-w-0">
                      <span className="block text-xs sm:text-sm font-extrabold leading-tight tabular-nums">
                        {v.label}
                      </span>
                      <span className={`block text-[11px] font-medium mt-0.5 ${selected ? 'text-white/85' : 'text-gray-500'}`}>
                        Min {v.minOrderQty}
                      </span>
                      {showPrices && typeof v.pricePaise === 'number' && (
                        <span className={`block text-xs font-bold mt-0.5 ${selected ? 'text-white' : 'text-[#287A38]'}`}>
                          {formatINR(v.pricePaise)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cap Requirement + Cap Colour */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5 space-y-4">
            <StepHeading step={stepCap} title={t.capRequirement} />
            {product.capMandatory || !product.allowWithoutCap ? (
              <div className="p-3 rounded-xl bg-[#EDF5EF] border border-[#287A38]/30 text-sm font-bold text-[#185A2A] flex items-center gap-2.5">
                <CapOptionGraphic withCap={true} capHex={selectedCapObj?.hex || '#287A38'} active={true} />
                <span>{t.capMandatory}</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCapRequired(true);
                    if (!capColourId && product.compatibleCapColourIds[0]?._id) {
                      setCapColourId(product.compatibleCapColourIds[0]._id);
                    }
                  }}
                  className={`min-h-[64px] p-2.5 rounded-xl border-2 font-bold text-sm flex items-center gap-2.5 transition-all relative ${
                    capRequired
                      ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A] shadow-xs'
                      : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-[#287A38]/50'
                  }`}
                >
                  <CapOptionGraphic withCap={true} capHex={selectedCapObj?.hex || '#287A38'} active={capRequired} />
                  <span>{t.withCap}</span>
                  {capRequired && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCapRequired(false)}
                  className={`min-h-[64px] p-2.5 rounded-xl border-2 font-bold text-sm flex items-center gap-2.5 transition-all relative ${
                    !capRequired
                      ? 'border-[#F58220] bg-orange-50 text-[#C45E08] shadow-xs'
                      : 'border-[#E4E7EC] bg-white text-[#17212B] hover:border-gray-300'
                  }`}
                >
                  <CapOptionGraphic withCap={false} active={!capRequired} />
                  <span>{t.withoutCap}</span>
                  {!capRequired && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F58220] text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              </div>
            )}

            {capRequired && (
              <>
                {product.compatibleCapTypeIds.length > 1 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">{t.selectCapType}</h3>
                    <div className="flex flex-wrap gap-2">
                      {product.compatibleCapTypeIds.map((ct) => (
                        <button
                          key={ct._id}
                          type="button"
                          onClick={() => setCapTypeId(ct._id)}
                          className={`min-h-[44px] px-4 rounded-xl border-2 text-sm font-semibold ${
                            effectiveCapTypeId === ct._id
                              ? 'border-[#287A38] bg-[#EDF5EF] text-[#185A2A]'
                              : 'border-[#E4E7EC] bg-white'
                          }`}
                        >
                          {ct.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">
                    {product.restrictions?.dualNeck ? t.primaryNeckCap : t.selectCapColour}
                  </h3>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {product.compatibleCapColourIds
                      .filter((col): col is CapColourItem => typeof col === 'object' && col !== null && Boolean(col._id))
                      .map((col) => {
                      const selected = effectiveCapColourId === col._id;
                      return (
                        <button
                          key={col._id}
                          type="button"
                          onClick={() => setCapColourId(col._id)}
                          className={`relative min-h-[88px] p-2 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
                            selected ? 'border-[#287A38] bg-[#EDF5EF] shadow-xs' : 'border-[#E4E7EC] bg-white hover:border-gray-300'
                          }`}
                        >
                          <CapSwatchPhoto imageUrl={col.imageUrl} name={col.name} hex={col.hex} />
                          <span className="text-[11px] font-bold text-center text-[#17212B] leading-tight">
                            {col.name}
                          </span>
                          {selected && (
                            <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#287A38] text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {product.restrictions?.dualNeck && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">{t.secondaryNeckCap}</h3>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {product.compatibleCapColourIds
                        .filter((col): col is CapColourItem => typeof col === 'object' && col !== null && Boolean(col._id))
                        .map((col) => {
                        const selected = effectiveSecondaryCapColourId === col._id;
                        return (
                          <button
                            key={col._id}
                            type="button"
                            onClick={() => setSecondaryCapColourId(col._id)}
                            className={`relative min-h-[88px] p-2 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
                              selected ? 'border-[#F58220] bg-orange-50' : 'border-[#E4E7EC] bg-white'
                            }`}
                          >
                            <CapSwatchPhoto imageUrl={col.imageUrl} name={col.name} hex={col.hex} />
                            <span className="text-[11px] font-bold text-center text-[#17212B] leading-tight">
                              {col.name}
                            </span>
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F58220] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Accessories */}
          {visibleAccessories.length > 0 && (
            <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 sm:p-5">
              <StepHeading step={stepAccessories} title={t.accessories} />
              <div className="space-y-2">
                {visibleAccessories.map((rule) => {
                  const isLockedIncluded = rule.state === 'MANDATORY' || rule.state === 'INCLUDED_BY_DEFAULT';
                  const checked = isLockedIncluded || rule.code in selectedAccessories;
                  const capKey = activeVariant ? `${activeVariant.capacity} ${activeVariant.unit}` : '';
                  const extraRate =
                    rule.state === 'OPTIONAL_EXTRA'
                      ? rule.priceByCapacityPaise?.[capKey] ?? rule.pricePaise ?? 0
                      : 0;

                  return (
                    <div
                      key={rule.code}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                        checked ? 'border-[#287A38] bg-[#EDF5EF]/50' : 'border-[#E4E7EC] bg-white'
                      }`}
                    >
                      <label className="flex items-center gap-3 flex-1 cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          disabled={isLockedIncluded}
                          checked={checked}
                          onChange={(e) => {
                            const next = { ...selectedAccessories };
                            if (e.target.checked) next[rule.code] = totalPieces;
                            else delete next[rule.code];
                            setSelectedAccessories(next);
                          }}
                          className="w-5 h-5 accent-[#287A38] rounded shrink-0"
                        />
                        <AccessoryIcon code={rule.code} imageUrl={rule.accessoryId?.imageUrl} />
                        <div>
                          <span className="block text-sm font-bold text-[#17212B]">{rule.label}</span>
                          <span className="text-xs font-medium text-gray-500">
                            {isLockedIncluded
                              ? rule.state === 'MANDATORY'
                                ? t.mandatory
                                : t.included
                              : rule.state === 'REQUIRES_ADMIN_CONFIRMATION'
                              ? t.adminConfirm
                              : rule.state === 'OPTIONAL_EXTRA'
                              ? showPrices && extraRate > 0
                                ? `${t.extraCharge}: +${formatINR(extraRate)}/pc`
                                : t.extraCharge
                              : t.optional}
                          </span>
                        </div>
                      </label>
                      {checked && !isLockedIncluded && rule.allowIndependentQty && (
                        <input
                          type="number"
                          min={1}
                          value={selectedAccessories[rule.code] ?? totalPieces}
                          onChange={(e) => {
                            setCustomAccQtyCodes((prev) => ({ ...prev, [rule.code]: true }));
                            setSelectedAccessories({
                              ...selectedAccessories,
                              [rule.code]: Math.max(1, Number(e.target.value) || totalPieces),
                            });
                          }}
                          aria-label={`${rule.label} quantity`}
                          className="w-24 min-h-[44px] px-2.5 rounded-xl border border-[#E4E7EC] bg-white text-sm font-bold text-right"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Quantity */}
          <section className="bg-white border border-[#E4E7EC] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StepHeading step={stepQuantity} title={t.quantity} />
              <div className="inline-flex rounded-xl border border-[#E4E7EC] p-0.5 bg-[#F7F8FA]">
                <button
                  type="button"
                  onClick={() => {
                    if (quantityMode !== 'PIECES') {
                      setQuantityMode('PIECES');
                      setQuantityInput(quantityInput * piecesPerPack);
                    }
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold ${
                    quantityMode === 'PIECES' ? 'bg-white text-[#287A38] shadow-xs' : 'text-gray-600'
                  }`}
                >
                  {t.inPieces}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (quantityMode !== 'PACKS') {
                      setQuantityMode('PACKS');
                      setQuantityInput(Math.max(1, Math.round(quantityInput / piecesPerPack)));
                    }
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold ${
                    quantityMode === 'PACKS' ? 'bg-white text-[#287A38] shadow-xs' : 'text-gray-600'
                  }`}
                >
                  {t.inPacks}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const step = quantityMode === 'PACKS' ? 1 : piecesPerPack;
                  const next = Math.max(step, effectiveQuantityInput - step);
                  setQuantityInput(next);
                  validateQtyClient(quantityMode === 'PACKS' ? next * piecesPerPack : next, activeVariant);
                }}
                aria-label="Decrease quantity"
                className="min-w-[54px] min-h-[54px] rounded-xl border-2 border-[#E4E7EC] bg-white hover:border-[#287A38] flex items-center justify-center"
              >
                <Minus className="w-5 h-5" />
              </button>

              <input
                type="number"
                inputMode="numeric"
                value={effectiveQuantityInput}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value || '0', 10));
                  setQuantityInput(val);
                  validateQtyClient(quantityMode === 'PACKS' ? val * piecesPerPack : val, activeVariant);
                }}
                className="flex-1 min-w-0 w-full min-h-[54px] text-center text-2xl font-extrabold rounded-xl border-2 border-[#E4E7EC] bg-white focus:outline-none focus:border-[#287A38]"
              />

              <button
                type="button"
                onClick={() => {
                  const step = quantityMode === 'PACKS' ? 1 : piecesPerPack;
                  const next = effectiveQuantityInput + step;
                  setQuantityInput(next);
                  validateQtyClient(quantityMode === 'PACKS' ? next * piecesPerPack : next, activeVariant);
                }}
                aria-label="Increase quantity"
                className="min-w-[54px] min-h-[54px] rounded-xl border-2 border-[#E4E7EC] bg-white hover:border-[#287A38] flex items-center justify-center"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            {/* Clear visual pack <-> piece conversion banner */}
            <div className="px-3.5 py-2.5 rounded-xl bg-[#EDF5EF] text-xs sm:text-sm font-bold text-[#185A2A] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <PackCartonGraphic className="w-5 h-5" />
                <span>
                  {totalPacks} Pack{totalPacks > 1 ? 's' : ''} × {piecesPerPack} pcs
                </span>
              </span>
              <span className="tabular-nums">= {totalPieces.toLocaleString('en-IN')} Pieces</span>
            </div>

            {/* Quick packing presets */}
            <div className="flex flex-wrap gap-2">
              {[1, 2, 4, 5, 10].map((packs) => {
                const pcs = packs * piecesPerPack;
                const isSelected = totalPieces === pcs;
                return (
                  <button
                    key={packs}
                    type="button"
                    onClick={() => {
                      setQuantityInput(quantityMode === 'PACKS' ? packs : pcs);
                      setQtyError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                      isSelected
                        ? 'border-[#287A38] bg-[#287A38] text-white'
                        : 'border-[#E4E7EC] bg-[#F7F8FA] hover:border-[#287A38] text-[#17212B]'
                    }`}
                  >
                    {pcs.toLocaleString('en-IN')} pcs ({packs} pk)
                  </button>
                );
              })}
            </div>

            {qtyError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{qtyError.message}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {qtyError.lower && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuantityInput(quantityMode === 'PACKS' ? Math.round(qtyError.lower! / piecesPerPack) : qtyError.lower!);
                        setQtyError(null);
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-white border border-red-300 font-bold text-red-900"
                    >
                      Use {qtyError.lower} pcs
                    </button>
                  )}
                  {qtyError.upper && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuantityInput(quantityMode === 'PACKS' ? Math.round(qtyError.upper! / piecesPerPack) : qtyError.upper!);
                        setQtyError(null);
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-white border border-red-300 font-bold text-red-900"
                    >
                      Use {qtyError.upper} pcs
                    </button>
                  )}
                </div>
              </div>
            )}

            {showNoteInput || itemNotes ? (
              <input
                type="text"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder={lang === 'hi' ? 'कोई विशेष नोट लिखें (वैकल्पिक)' : 'Optional note for this item (e.g. urgent)'}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E4E7EC] text-sm"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowNoteInput(true)}
                className="text-xs font-bold text-[#287A38] hover:underline"
              >
                {lang === 'hi' ? '+ विशेष नोट लिखें (वैकल्पिक)' : '+ Add note (optional)'}
              </button>
            )}
          </section>
        </div>
      </div>

      {/* H. Sticky Bottom Action Bar (1-Tap Add More or Add & Go to Order) */}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#E4E7EC] px-3 sm:px-6 lg:px-8 pt-2.5 pb-safe shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        {addedToast && (
          <div className="max-w-[1440px] mx-auto mb-2 px-3 py-1.5 rounded-lg bg-[#EDF5EF] border border-[#287A38]/40 text-xs font-bold text-[#185A2A] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Added to Basket! Pick another cap/size or tap Order.
            </span>
            <button type="button" onClick={() => navigate('/order')} className="underline font-extrabold">
              View Basket →
            </button>
          </div>
        )}
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#17212B] truncate">
              {product.name} · {activeVariant?.label}
            </p>
            <p className="text-[11px] sm:text-xs font-semibold text-gray-600 truncate">
              {totalPieces.toLocaleString('en-IN')} pcs
              {capRequired && selectedCapObj ? ` · ${selectedCapObj.name}` : ''}
              {showPrices && typeof estimatedUnitPaise === 'number'
                ? ` · ${formatINR(estimatedUnitPaise * totalPieces)}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!editLineId && (
              <button
                type="button"
                disabled={addToOrderMutation.isPending || Boolean(qtyError)}
                onClick={() => addToOrderMutation.mutate(false)}
                className="min-h-[46px] px-2.5 sm:px-4 rounded-xl border-2 border-[#287A38] bg-white hover:bg-[#EDF5EF] disabled:opacity-50 text-[#185A2A] font-bold text-xs sm:text-sm whitespace-nowrap"
              >
                {t.addMoreBtn}
              </button>
            )}
            <button
              type="button"
              disabled={addToOrderMutation.isPending || Boolean(qtyError)}
              onClick={() => addToOrderMutation.mutate(true)}
              className="min-h-[46px] px-3.5 sm:px-6 rounded-xl bg-[#287A38] hover:bg-[#185A2A] disabled:opacity-50 text-white font-bold text-xs sm:text-base flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              {addToOrderMutation.isPending ? 'Saving...' : editLineId ? t.updateItem : t.addToOrder}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
