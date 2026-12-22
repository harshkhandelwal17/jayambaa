import React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Minus, Plus, AlertCircle, ShoppingBag, PackageCheck, Star, ChevronDown, Loader2, X, Maximize2, Minimize2 } from 'lucide-react';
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
  imageUrl?: string;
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

// Memoized visual wrappers: changing quantity alone must not repaint every thumbnail.
const VisualBottle = React.memo(BottlePreview);
const VisualCap = React.memo(CapSwatchPhoto);
const VisualAccessory = React.memo(AccessoryIcon);
const VisualCapacity = React.memo(CapacityScaleGraphic);
const VisualCapOption = React.memo(CapOptionGraphic);
const VisualPack = React.memo(PackCartonGraphic);

type Lang = 'en' | 'hi';
type Mode = 'PIECES' | 'PACKS';
type ErrorInfo = { message: string; lower?: number; upper?: number };
type DraftItem = Record<string, unknown>;
type DetailResponse = { product: ProductDetail; pricingPolicy: { mode: string; showPrices: boolean } };

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#287A38] focus-visible:ring-offset-2';
const PANEL = 'min-w-0 rounded-xl border border-[#E0E7E1] bg-white p-3 sm:p-4';
const COLOUR_HI: Record<string, string> = {
  White: 'सफेद', Black: 'काला', Pearl: 'पर्ल', Gold: 'गोल्ड', Natural: 'नेचुरल',
  'Pearl/Colour': 'पर्ल / रंग', Red: 'लाल', Blue: 'नीला', Green: 'हरा', Yellow: 'पीला', Orange: 'नारंगी',
  'Dark Blue': 'गहरा नीला', 'Light Blue': 'हल्का नीला',
  'Dark Green': 'गहरा हरा', 'Light Green': 'हल्का हरा',
  Purple: 'बैंगनी', 'Golden Yellow': 'सुनहरा पीला',
};

const tr = (lang: Lang, en: string, hi: string) => lang === 'hi' ? hi : en;
const fmt = (n: number) => n.toLocaleString('en-IN');
const positiveInt = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const packSize = (v?: VariantItem) => positiveInt(v?.piecesPerPack) ? v!.piecesPerPack : 0;
const minQty = (v: VariantItem) => positiveInt(v.minOrderQty) ? v.minOrderQty : 1;
const multiples = (v: VariantItem) => [...new Set([v.packMultiples, ...(v.altPackSizes || [])].filter(positiveInt))];

function isValidQuantity(n: number, v: VariantItem) {
  const steps = multiples(v);
  return Number.isSafeInteger(n) && n >= minQty(v) &&
    (v.allowCustomQty || (steps.length ? steps.some(m => n % m === 0) : packSize(v) > 0 && n % packSize(v) === 0));
}

function nearestQuantities(n: number, v: VariantItem) {
  const min = minQty(v);
  const input = Number.isFinite(n) ? Math.max(0, n) : 0;
  const stepList = multiples(v);
  const sizes = v.allowCustomQty ? [1] : stepList.length ? stepList : [packSize(v)].filter(positiveInt);
  const lower = sizes.map(m => Math.floor(input / m) * m)
    .filter(x => x >= min && isValidQuantity(x, v));
  const upper = sizes.map(m => Math.ceil(Math.max(input, min) / m) * m)
    .filter(x => isValidQuantity(x, v));
  return {
    lower: lower.length ? Math.max(...lower) : undefined,
    upper: upper.length ? Math.min(...upper) : undefined,
  };
}

function validateQuantity(n: number, v: VariantItem | undefined, lang: Lang): ErrorInfo | null {
  if (!v || isValidQuantity(n, v)) return null;
  const limits = nearestQuantities(n, v);
  if (!Number.isSafeInteger(n) || n < 0) {
    return { message: tr(lang, 'Enter a valid whole-number quantity.', 'सही पूर्ण संख्या भरें।'), ...limits };
  }
  if (n < minQty(v)) {
    return { message: tr(lang, 'Minimum order: ' + fmt(minQty(v)) + ' pcs', 'न्यूनतम ऑर्डर: ' + fmt(minQty(v)) + ' पीस'), ...limits };
  }
  const steps = multiples(v);
  const label = (steps.length ? steps : [packSize(v)].filter(positiveInt)).map(fmt).join(' / ');
  return {
    message: label
      ? tr(lang, 'Order in multiples of ' + label + ' pcs.', label + ' पीस के गुणक में ऑर्डर करें।')
      : tr(lang, 'Packing details are unavailable. Please contact the supplier.', 'पैकिंग की जानकारी उपलब्ध नहीं है। सप्लायर से संपर्क करें।'),
    ...limits,
  };
}

function getId(value: { _id: string } | string | undefined) {
  return typeof value === 'string' ? value : value?._id || '';
}

function Choice({ selected, children, onClick, className = '', disabled = false }: {
  selected: boolean; children: React.ReactNode; onClick: () => void; className?: string; disabled?: boolean;
}) {
  return (
    <button type="button" aria-pressed={selected} disabled={disabled} onClick={onClick}
      className={`relative flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-lg border px-2.5 py-2 text-sm font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS} ${selected ? 'border-[#287A38] bg-[#EAF5EC] text-[#185A2A]' : 'border-[#DDE5DF] bg-white text-[#27352B] hover:border-[#88B792]'} ${className}`}>
      {children}
    </button>
  );
}

function Heading({ children, extra }: { children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-bold text-[#17251C] sm:text-base">{children}</h2>
      {extra}
    </div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#F1D0BC] bg-[#FFF5EC] p-3 text-sm text-[#873A12]">
    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{message}</span>
  </div>;
}

// Reuse the project's image / rendered cap assets. Actual supplied photos
// take priority inside CapSwatchPhoto; its existing fallback handles missing images.
const CapColours = React.memo(function CapColours({ colours, selected, onSelect, label, lang }: {
  colours: CapColourItem[]; selected: string; onSelect: (id: string) => void; label: string; lang: Lang;
}) {
  const current = colours.find(c => c._id === selected);
  if (!colours.length) return null;
  const localized = (c: CapColourItem) => lang === 'hi' ? COLOUR_HI[c.name] || c.name : c.name;
  if (colours.length === 1) return (
    <div className="flex items-center gap-2.5 rounded-lg border border-[#E0E7E1] bg-[#F7F9F7] p-2">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md">
        <VisualCap imageUrl={colours[0].imageUrl} name={colours[0].name} hex={colours[0].hex} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-[#637168]">{label}</p>
        <p className="break-words text-sm font-semibold">{localized(colours[0])}</p>
      </div>
      <Check className="ml-auto h-4 w-4 shrink-0 text-[#287A38]" aria-hidden="true"/>
    </div>
  );
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-sm">
        <h3 className="font-semibold text-[#25362B]">{label}</h3>
        {current && <span className="font-medium text-[#287A38]">{localized(current)}</span>}
      </div>
      <div className="grid grid-cols-3 gap-1.5 min-[350px]:grid-cols-4 min-[400px]:grid-cols-5 sm:grid-cols-6">
        {colours.map(c => {
          const active = c._id === selected;
          return (
            <Choice key={c._id} selected={active} onClick={() => onSelect(c._id)}
              className="min-h-[78px] flex-col gap-1 !px-1 !py-1.5 sm:min-h-[92px]">
              <span className="flex h-11 w-full items-center justify-center overflow-hidden rounded-md sm:h-14">
                <VisualCap imageUrl={c.imageUrl} name={c.name} hex={c.hex} />
              </span>
              <span className="break-words text-center text-[11px] leading-tight">{localized(c)}</span>
              {active && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full border border-white bg-[#287A38] text-white">
                <Check className="h-3 w-3" aria-hidden="true" />
              </span>}
            </Choice>
          );
        })}
      </div>
    </div>
  );
});

type ConfigProps = { data: DetailResponse; editLineId?: string; editItem?: DraftItem; lang: Lang };

function ProductConfiguration({ data, editLineId, editItem, lang }: ConfigProps) {
  const t = translations[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const product = data.product;
  const variants = product.variants || [];
  const capTypes = product.compatibleCapTypeIds || [];
  const capColours = product.compatibleCapColourIds || [];
  const namedCapTypes = capTypes.filter(c => typeof c === 'object' && c !== null && Boolean(c._id));
  const namedCapColours = capColours.filter(c => typeof c === 'object' && c !== null && Boolean(c._id));
  const accessories = product.accessoryRules || [];
  const showPrices = Boolean(data.pricingPolicy?.showPrices);
  const capCanBeRemoved = Boolean(product.allowWithoutCap && !product.capMandatory);
  const startingVariant = editItem ? variants.find(v => v.variantKey === editItem.variantKey) : variants[0];

  const [variantKey, setVariantKey] = React.useState(startingVariant?.variantKey || '');
  const [mode, setMode] = React.useState<Mode>(editItem?.quantityMode === 'PACKS' ? 'PACKS' : 'PIECES');
  const [qty, setQty] = React.useState(() => editItem
    ? String(editItem.quantityMode === 'PACKS' ? editItem.packCount ?? '' : editItem.quantityPieces ?? '')
    : String(startingVariant?.minOrderQty ?? ''));
  const [capRequired, setCapRequired] = React.useState(!capCanBeRemoved || editItem?.capRequired !== false);
  const [capTypeId, setCapTypeId] = React.useState(String(editItem?.capTypeId || getId(capTypes[0])));
  const [selectedCapIds, setSelectedCapIds] = React.useState<string[]>(() => {
    if (Array.isArray(editItem?.capSplit) && (editItem.capSplit as unknown[]).length > 0) {
      return (editItem.capSplit as Array<{ capColourId?: string }>)
        .map(s => String(s.capColourId || ''))
        .filter(Boolean);
    }
    if (editItem?.capColourId) return [String(editItem.capColourId)];
    if (namedCapColours.length === 1) return [namedCapColours[0]._id];
    return [];
  });
  const [secondaryCapColourId, setSecondaryCapColourId] = React.useState(String(editItem?.secondaryCapColourId || getId(capColours[0])));
  const [capSplitMap, setCapSplitMap] = React.useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    if (Array.isArray(editItem?.capSplit)) {
      for (const s of editItem.capSplit as Array<{ capColourId?: string; quantity: number }>) {
        if (s.capColourId && s.quantity > 0) m[String(s.capColourId)] = s.quantity;
      }
    }
    return m;
  });
  const [selectedAccessories, setSelectedAccessories] = React.useState<Record<string, true>>(() => {
    const result: Record<string, true> = {};
    if (Array.isArray(editItem?.accessories)) for (const a of editItem.accessories as Array<{ code: string }>) result[a.code] = true;
    return result;
  });
  const [customQty, setCustomQty] = React.useState<Record<string, string>>(() => {
    const result: Record<string, string> = {};
    if (Array.isArray(editItem?.accessories)) {
      for (const a of editItem.accessories as Array<{ code: string; quantity: number }>) {
        const rule = accessories.find(r => r.code === a.code);
        const oldPieces = Number(editItem.quantityPieces || Number(editItem.packCount || 0) * packSize(startingVariant));
        if (rule?.allowIndependentQty && positiveInt(a.quantity) && a.quantity !== oldPieces) result[a.code] = String(a.quantity);
      }
    }
    return result;
  });
  const [notes, setNotes] = React.useState(String(editItem?.itemNotes || ''));
  const [previewExpanded, setPreviewExpanded] = React.useState(false);
  const [showNotes, setShowNotes] = React.useState(Boolean(editItem?.itemNotes));
  const [serverError, setServerError] = React.useState<ErrorInfo | null>(null);
  const [requestError, setRequestError] = React.useState('');
  const [added, setAdded] = React.useState(false);
  const [favoriteSaved, setFavoriteSaved] = React.useState(false);
  const [showQtyErrors, setShowQtyErrors] = React.useState(Boolean(editItem?.quantityPieces));
  const quantityRef = React.useRef<HTMLInputElement>(null);

  const activeVariant = variants.find(v => v.variantKey === variantKey);
  const selectedColour = activeVariant?.bodyColour || '';
  const piecesPerPack = packSize(activeVariant);
  const effectiveMode: Mode = mode === 'PACKS' && piecesPerPack ? 'PACKS' : 'PIECES';
  const totalPieces = Number(qty) * (effectiveMode === 'PACKS' ? piecesPerPack : 1);
  const clientError = validateQuantity(totalPieces, activeVariant, lang);
  const qtyError = serverError || (showQtyErrors || qty !== '' ? clientError : null);
  const effectiveCapRequired = !capCanBeRemoved || capRequired;
  const validId = (value: string, items: Array<{ _id: string }>) => items.some(i => getId(i) === value) ? value : getId(items[0]);
  const effectiveCapTypeId = validId(capTypeId, capTypes);
  const validSelectedCapIds = selectedCapIds.filter(id => namedCapColours.some(c => c._id === id));
  const effectiveCapColourId = validSelectedCapIds[0] || '';
  const effectiveSecondaryCapColourId = validId(secondaryCapColourId, capColours);
  const selectedCapObj = namedCapColours.find(c => c._id === effectiveCapColourId);
  const secondaryCapObj = namedCapColours.find(c => c._id === effectiveSecondaryCapColourId);

  // Actual available colours and sizes only. Capacity comes before body colour.
  // Keep separate buttons for multiple variations of the same size.
  const capacityKey = (v: VariantItem) => [v.capacity, v.unit, v.variation || ''].join('|');
  const capacityOptions = React.useMemo(() => {
    const map = new Map<string, VariantItem>();
    for (const v of variants) if (!map.has(capacityKey(v))) map.set(capacityKey(v), v);
    return [...map.values()].sort((a, b) => a.unit === b.unit ? a.capacity - b.capacity : 0);
  }, [variants]);
  const activeCapacityKey = activeVariant ? capacityKey(activeVariant) : '';
  const colourOptions = [...new Set(variants.filter(v => capacityKey(v) === activeCapacityKey).map(v => v.bodyColour))];

  const visibleAccessories = accessories.filter(r => r.state !== 'NOT_COMPATIBLE' && (!r.requiresCap || effectiveCapRequired));
  const locked = (r: AccessoryRuleItem) => r.state === 'MANDATORY' || r.state === 'INCLUDED_BY_DEFAULT';
  const accessoryChecked = (r: AccessoryRuleItem) => locked(r) || Boolean(selectedAccessories[r.code]);
  const accessoryQuantity = (r: AccessoryRuleItem) =>
    !locked(r) && r.allowIndependentQty && r.code in customQty ? Number(customQty[r.code]) : totalPieces;
  const accArray = visibleAccessories.filter(accessoryChecked).map(r => ({ code: r.code, quantity: accessoryQuantity(r) }));
  const invalidAccessory = accArray.some(a => !positiveInt(a.quantity));
  const missingVariant = !activeVariant;
  const isMultiCap = effectiveCapRequired && validSelectedCapIds.length > 1;
  const splitEntries = validSelectedCapIds.map(id => ({
    capColourId: id,
    quantity: capSplitMap[id] || 0,
  }));
  const splitTotal = splitEntries.reduce((s, e) => s + e.quantity, 0);
  const capSelectionValid =
    !effectiveCapRequired ||
    namedCapColours.length === 0 ||
    (validSelectedCapIds.length === 1) ||
    (validSelectedCapIds.length > 1 && splitEntries.every(e => Number.isInteger(e.quantity) && e.quantity > 0) && splitTotal === totalPieces);
  const canSubmit = !missingVariant && qty !== '' && !clientError && !serverError && !invalidAccessory && capSelectionValid;

  function autoDistributeSplit(ids: string[], total: number) {
    if (ids.length === 0 || total <= 0) return {};
    const base = Math.floor(total / ids.length);
    let rem = total - base * ids.length;
    const next: Record<string, number> = {};
    for (const id of ids) {
      next[id] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    return next;
  }

  function handleCapTap(id: string) {
    const exists = validSelectedCapIds.includes(id);
    const nextIds = exists ? validSelectedCapIds.filter(x => x !== id) : [...validSelectedCapIds, id];
    setSelectedCapIds(nextIds);
    if (nextIds.length >= 2) {
      setCapSplitMap(autoDistributeSplit(nextIds, totalPieces > 0 ? totalPieces : minQty(activeVariant || variants[0])));
    } else {
      setCapSplitMap({});
    }
    clearFeedback();
  }

  function clearFeedback() {
    setServerError(null);
    setRequestError('');
    setFavoriteSaved(false);
    setAdded(false);
  }
  function changeQty(value: string) {
    if (!/^\d*$/.test(value)) return;
    setQty(value);
    setShowQtyErrors(value !== '');
    clearFeedback();
  }
  function usePieces(n: number) {
    if (!positiveInt(n)) return;
    if (effectiveMode === 'PACKS' && piecesPerPack > 0 && n % piecesPerPack === 0) {
      setQty(String(n / piecesPerPack));
    } else {
      setMode('PIECES');
      setQty(String(n));
    }
    setShowQtyErrors(true);
    clearFeedback();
  }
  function switchMode(next: Mode) {
    if (next === effectiveMode || !piecesPerPack) return;
    if (next === 'PACKS' && qty !== '' && totalPieces % piecesPerPack !== 0) return;
    setMode(next);
    setQty(qty === '' ? '' : String(next === 'PACKS' ? totalPieces / piecesPerPack : totalPieces));
    clearFeedback();
  }
  function selectVariant(v: VariantItem) {
    // Keep custom quantity if the buyer already entered one; otherwise sync default minOrderQty for the new size.
    const wasDefault = qty === '' || qty === String(activeVariant?.minOrderQty ?? '');
    if (wasDefault && effectiveMode === 'PIECES') {
      setQty(String(v.minOrderQty));
    } else if (effectiveMode === 'PACKS') {
      const nextPack = packSize(v);
      if (qty !== '' && nextPack && totalPieces % nextPack === 0) setQty(String(totalPieces / nextPack));
      else if (qty !== '' || !nextPack) {
        setMode('PIECES');
        setQty(qty === '' ? String(v.minOrderQty) : String(totalPieces));
      }
    }
    setVariantKey(v.variantKey);
    clearFeedback();
  }
  function selectCapacity(option: VariantItem) {
    const match = variants.find(v => capacityKey(v) === capacityKey(option) && v.bodyColour === selectedColour) || option;
    selectVariant(match);
  }
  function setWithCap(value: boolean) {
    setCapRequired(value);
    if (!value) {
      const codes = new Set(accessories.filter(r => r.requiresCap).map(r => r.code));
      setSelectedAccessories(old => Object.fromEntries(Object.entries(old).filter(([code]) => !codes.has(code))));
      setCustomQty(old => Object.fromEntries(Object.entries(old).filter(([code]) => !codes.has(code))));
    }
    clearFeedback();
  }

  function configPayload() {
    if (!activeVariant || !canSubmit) throw new Error(tr(lang, 'Check your configuration and quantity.', 'कॉन्फ़िगरेशन और मात्रा जांचें।'));
    return {
      productId: product._id,
      variantKey: activeVariant.variantKey,
      capRequired: effectiveCapRequired,
      capTypeId: effectiveCapRequired && effectiveCapTypeId ? effectiveCapTypeId : undefined,
      capColourId: effectiveCapRequired ? effectiveCapColourId || undefined : undefined,
      capSplit: isMultiCap ? splitEntries : undefined,
      secondaryCapColourId: effectiveCapRequired && product.restrictions?.dualNeck && effectiveSecondaryCapColourId ? effectiveSecondaryCapColourId : undefined,
      selectedAccessories: accArray,
      quantityMode: effectiveMode,
      quantityValue: Number(qty),
      itemNotes: notes,
    };
  }

  function handleError(err: unknown) {
    if (err instanceof ApiError && err.code === 'INVALID_QUANTITY') {
      const d = err.details as { nearestLower?: number; nearestUpper?: number } | undefined;
      setServerError({ message: err.message, lower: d?.nearestLower, upper: d?.nearestUpper });
      quantityRef.current?.focus();
      return;
    }
    setRequestError(err instanceof Error ? err.message : tr(lang, 'Unable to save. Try again.', 'सेव नहीं हुआ। फिर कोशिश करें।'));
  }
  const favoriteMutation = useMutation({
    mutationFn: async () => {
      const validated = await apiFetch<{ line: unknown }>('/catalogue/validate-config', {
        method: 'POST', body: JSON.stringify(configPayload()),
      });
      return apiFetch('/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: product.name + ' (' + activeVariant?.label + (effectiveCapRequired && selectedCapObj ? ' · ' + selectedCapObj.name : '') + ')',
          kind: 'FAVORITE_ITEM', fromDraft: false, items: [validated.line],
        }),
      });
    },
    onSuccess: () => {
      setFavoriteSaved(true);
      void queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: handleError,
  });
  const addMutation = useMutation({
    mutationFn: async (goToBasket: boolean) => {
      await apiFetch('/draft/items', {
        method: 'POST', body: JSON.stringify({ lineId: editLineId, ...configPayload() }),
      });
      return goToBasket;
    },
    onSuccess: goToBasket => {
      void queryClient.invalidateQueries({ queryKey: ['draft'] });
      if (editLineId || goToBasket) navigate('/order');
      else setAdded(true);
    },
    onError: handleError,
  });

  const pending = addMutation.isPending || favoriteMutation.isPending;
  const unitPrice = showPrices && typeof activeVariant?.pricePaise === 'number' ? activeVariant.pricePaise : undefined;
  const bottleTotal = unitPrice !== undefined && Number.isSafeInteger(totalPieces) && totalPieces > 0 ? unitPrice * totalPieces : undefined;
  const accessoryTotal = showPrices && Number.isSafeInteger(totalPieces) && totalPieces > 0 && !invalidAccessory
    ? visibleAccessories.reduce((sum, r) => {
        if (r.state !== 'OPTIONAL_EXTRA' || !accessoryChecked(r)) return sum;
        const rate = r.priceByCapacityPaise?.[activeVariant!.capacity + ' ' + activeVariant!.unit] ?? r.pricePaise ?? 0;
        return sum + rate * accessoryQuantity(r);
      }, 0)
    : 0;
  const estimate = bottleTotal === undefined || invalidAccessory ? undefined : bottleTotal + accessoryTotal;
  const exactImageUrl = activeVariant?.imageUrl || (activeVariant && product.images?.byBodyColour?.[activeVariant.bodyColour])
    || (activeVariant && product.images?.byCapacity?.[activeVariant.capacity + ' ' + activeVariant.unit]) || product.images?.main;
  const quickQuantities = activeVariant ? [...new Set([
    nearestQuantities(minQty(activeVariant), activeVariant).upper,
    ...[1, 2, 4, 10].map(n => nearestQuantities(piecesPerPack ? n * piecesPerPack : minQty(activeVariant) * n, activeVariant).upper),
  ].filter((n): n is number => typeof n === 'number' && isValidQuantity(n, activeVariant)))].sort((a, b) => a - b).slice(0, 4) : [];
  const exactPackCount = piecesPerPack && totalPieces > 0 && totalPieces % piecesPerPack === 0 ? totalPieces / piecesPerPack : 0;
  const qtyLabel = tr(lang, 'How many bottles?', 'कितनी बोतलें चाहिए?');
  const packSwitchDisabled = qty !== '' && totalPieces % piecesPerPack !== 0;

  return (
    <div className="mx-auto max-w-[1200px] min-w-0 space-y-3 pb-[calc(var(--customer-bottom-nav-height,0px)+env(safe-area-inset-bottom,0px)+1rem)] text-[#17251C] sm:space-y-4">
      <button type="button" onClick={() => navigate(editLineId ? '/order' : '/products')}
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-1 text-sm font-semibold text-[#236B36] ${FOCUS}`}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {editLineId ? tr(lang, 'Back to order', 'ऑर्डर पर वापस') : t.backToProducts}
      </button>

      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-5 lg:items-start">
        {/* One main live bottle preview, tap once to enlarge on mobile.
            Reuses all existing 3D-style product assets and per-variant photos. */}
        <aside className={`${PANEL} flex gap-3 lg:sticky lg:top-24 lg:block ${previewExpanded ? 'flex-col' : 'items-center'}`}>
          <div className={`relative shrink-0 overflow-hidden rounded-lg bg-[#F1F4F1] ${previewExpanded ? 'h-[220px] w-full sm:h-[300px]' : 'h-28 w-28 sm:h-36 sm:w-36'} lg:aspect-square lg:h-auto lg:w-full`}>
            <VisualBottle imageUrl={exactImageUrl} productName={product.name} slug={product.slug}
              categorySlug={product.categoryId?.slug} bodyColour={selectedColour || 'White'}
              capColourHex={selectedCapObj?.hex || '#287A38'} capRequired={effectiveCapRequired}
              isTwinNeck={product.restrictions?.dualNeck} secondaryCapHex={secondaryCapObj?.hex} />
            <button type="button" aria-expanded={previewExpanded}
              aria-label={previewExpanded ? tr(lang, 'Minimize product preview', 'प्रीव्यू छोटा करें') : tr(lang, 'Enlarge product preview', 'प्रीव्यू बड़ा करें')}
              onClick={() => setPreviewExpanded(v => !v)}
              className={`absolute bottom-1 right-1 grid h-11 w-11 place-items-center rounded-lg bg-white/95 text-[#287A38] shadow-sm lg:hidden ${FOCUS}`}>
              {previewExpanded ? <Minimize2 className="h-4 w-4" aria-hidden="true"/> : <Maximize2 className="h-4 w-4" aria-hidden="true"/>}
            </button>
          </div>
          <div className="min-w-0 flex-1 lg:mt-3">
            <h1 className="break-words text-base font-bold leading-tight sm:text-lg lg:text-xl">{product.name}</h1>
            <p className="mt-1 break-words text-xs text-[#637168]">{product.modelCode}</p>
            {activeVariant && <p className="mt-1.5 text-sm font-semibold text-[#287A38]">{activeVariant.label} · {lang === 'hi' ? COLOUR_HI[selectedColour] || selectedColour : selectedColour}</p>}
            {(product.restrictions?.madeToOrder || product.restrictions?.outOfMpOnly) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {product.restrictions?.madeToOrder && <span className="rounded bg-[#FFF1E4] px-2 py-0.5 text-xs font-medium text-[#90400C]">{tr(lang, 'On order', 'ऑर्डर पर')}</span>}
                {product.restrictions?.outOfMpOnly && <span className="rounded bg-[#E9F1FC] px-2 py-0.5 text-xs font-medium text-[#24549A]">{tr(lang, 'Out of M.P. only', 'केवल म.प्र. के बाहर')}</span>}
              </div>
            )}
            {product.restrictions?.madeToOrderNote && <p className="mt-1.5 text-xs text-[#637168]">{product.restrictions.madeToOrderNote}</p>}
            {effectiveCapRequired && selectedCapObj && (
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md"><VisualCap imageUrl={selectedCapObj.imageUrl} name={selectedCapObj.name} hex={selectedCapObj.hex}/></span>
                <span className="text-xs text-[#637168]">{lang === 'hi' ? COLOUR_HI[selectedCapObj.name] || selectedCapObj.name : selectedCapObj.name}{product.restrictions?.dualNeck && secondaryCapObj ? ' / ' + (lang === 'hi' ? COLOUR_HI[secondaryCapObj.name] || secondaryCapObj.name : secondaryCapObj.name) : ''}</span>
              </div>
            )}
            {!effectiveCapRequired && <p className="mt-1.5 text-xs text-[#637168]">{t.withoutCap}</p>}
            <div className="hidden lg:block">
              {totalPieces > 0 && <p className="mt-3 border-t border-[#E0E7E1] pt-3 text-lg font-bold text-[#185A2A]">{fmt(totalPieces)} {tr(lang, 'pcs', 'पीस')}</p>}
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-3">
          {/* 1. Size & Body Colour first, then Quantity */}
          <fieldset disabled={pending} className={PANEL}>
            <Heading>{t.selectCapacity}</Heading>
            {editLineId && missingVariant && capacityOptions.length > 0 && (
              <div className="mb-2"><ErrorMessage message={tr(lang, 'The previous size is no longer available. Choose a new size.', 'पिछला साइज़ अब उपलब्ध नहीं है। नया साइज़ चुनें।')} /></div>
            )}
            {capacityOptions.length ? (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {capacityOptions.map(option => {
                  const v = variants.find(item => capacityKey(item) === capacityKey(option) && item.bodyColour === selectedColour) || option;
                  const selected = activeCapacityKey === capacityKey(option);
                  const sizeImage = v.imageUrl || product.images?.byCapacity?.[v.capacity + ' ' + v.unit];
                  return (
                    <Choice key={capacityKey(option)} selected={selected} onClick={() => selectCapacity(option)}
                      className="min-h-[86px] flex-col !gap-1 !px-1.5 !py-1.5 sm:min-h-[104px]">
                      <span className="flex h-12 w-full items-center justify-center overflow-hidden rounded-md sm:h-16" aria-hidden="true">
                        {sizeImage ? (
                          <VisualBottle imageUrl={sizeImage} productName={product.name} slug={product.slug}
                            categorySlug={product.categoryId?.slug} bodyColour={v.bodyColour}
                            capColourHex={selectedCapObj?.hex || '#287A38'} capRequired={effectiveCapRequired}
                            isTwinNeck={product.restrictions?.dualNeck} secondaryCapHex={secondaryCapObj?.hex} />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            <VisualCapacity capacity={v.capacity} unit={v.unit} selected={false} />
                          </span>
                        )}
                      </span>
                      <span className="break-words text-center text-xs font-bold sm:text-sm">{v.label}</span>
                      {v.variation && !v.label.includes(v.variation) && <span className="text-[11px] font-normal">{v.variation}</span>}
                      {showPrices && typeof v.pricePaise === 'number' && (
                        <span className="text-[11px] font-bold text-[#287A38] tabular-nums">{formatINR(v.pricePaise)}/pc</span>
                      )}
                      {selected && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full border border-white bg-[#287A38] text-white"><Check className="h-3 w-3" aria-hidden="true"/></span>}
                    </Choice>
                  );
                })}
              </div>
            ) : <ErrorMessage message={tr(lang, 'No sizes available for this product.', 'इस उत्पाद के लिए कोई साइज़ उपलब्ध नहीं है।')} />}
            {colourOptions.length > 1 && (
              <div className="mt-3 border-t border-[#E0E7E1] pt-3">
                <Heading>{t.bottleBodyColour}</Heading>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {colourOptions.map(c => {
                    const v = variants.find(item => capacityKey(item) === activeCapacityKey && item.bodyColour === c);
                    const active = selectedColour === c;
                    return (
                      <Choice key={c} selected={active} onClick={() => { if (v) selectVariant(v); }}
                        className="min-h-[64px] justify-start !gap-2 !px-1.5 !py-1.5">
                        <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[#F4F6F4]">
                          <VisualBottle imageUrl={v?.imageUrl || product.images?.byBodyColour?.[c]} productName={product.name}
                            slug={product.slug} categorySlug={product.categoryId?.slug} bodyColour={c}
                            capColourHex={selectedCapObj?.hex || '#287A38'} capRequired={effectiveCapRequired}
                            isTwinNeck={product.restrictions?.dualNeck} secondaryCapHex={secondaryCapObj?.hex}/>
                        </span>
                        <span className="min-w-0 break-words text-xs sm:text-sm">{lang === 'hi' ? COLOUR_HI[c] || c : c}</span>
                        {active && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full border border-white bg-[#287A38] text-white"><Check className="h-3 w-3" aria-hidden="true"/></span>}
                      </Choice>
                    );
                  })}
                </div>
              </div>
            )}
            {unitPrice !== undefined && <p className="mt-2 text-xs font-semibold text-[#287A38]">{formatINR(unitPrice)} / {tr(lang, 'pc', 'पीस')}</p>}
          </fieldset>

          {/* 2. Quantity */}
          <fieldset disabled={pending} className={`${PANEL} space-y-3 border-[#BCD9C2]`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#17251C] sm:text-lg">{qtyLabel}</h2>
              {piecesPerPack > 0 && (
                <div className="inline-flex rounded-lg bg-[#EFF3EF] p-0.5">
                  <button type="button" aria-pressed={effectiveMode === 'PIECES'} onClick={() => switchMode('PIECES')}
                    className={`min-h-[44px] rounded-md px-3 text-xs font-semibold ${FOCUS} ${effectiveMode === 'PIECES' ? 'bg-white text-[#185A2A] shadow-sm' : 'text-[#637168]'}`}>{t.inPieces}</button>
                  <button type="button" aria-pressed={effectiveMode === 'PACKS'} disabled={packSwitchDisabled}
                    title={packSwitchDisabled ? tr(lang, 'Current quantity does not form full packs.', 'मौजूदा मात्रा से पूरे पैक नहीं बनते।') : undefined}
                    onClick={() => switchMode('PACKS')}
                    className={`min-h-[44px] rounded-md px-3 text-xs font-semibold disabled:opacity-45 ${FOCUS} ${effectiveMode === 'PACKS' ? 'bg-white text-[#185A2A] shadow-sm' : 'text-[#637168]'}`}>{t.inPacks}</button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={tr(lang, 'Decrease quantity', 'मात्रा घटाएं')}
                onClick={() => changeQty(String(Math.max(0, Number(qty) - (effectiveMode === 'PACKS' ? 1 : piecesPerPack || 1))))}
                disabled={!qty || Number(qty) <= 0}
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-[#DDE5DF] bg-[#F6F8F6] text-[#287A38] disabled:opacity-40 ${FOCUS}`}>
                <Minus className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="relative flex min-w-0 flex-1 items-center">
                <input ref={quantityRef} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
                  value={qty} onChange={e => changeQty(e.target.value)} onBlur={() => setShowQtyErrors(true)}
                  aria-label={qtyLabel + (effectiveMode === 'PACKS' ? ' (' + t.inPacks + ')' : '')} aria-invalid={Boolean(qtyError)}
                  placeholder={activeVariant ? String(effectiveMode === 'PACKS' && piecesPerPack ? Math.ceil(minQty(activeVariant) / piecesPerPack) : minQty(activeVariant)) : '0'}
                  className={`h-12 w-full min-w-0 scroll-mt-[var(--customer-header-height,9rem)] rounded-lg border bg-white pl-3 pr-14 text-center text-2xl font-bold tabular-nums placeholder:text-[#A3AEA6] ${FOCUS} ${qtyError ? 'border-[#D87642]' : 'border-[#A9C9AE]'}`} />
                <span className="pointer-events-none absolute right-3 text-xs font-medium text-[#637168]">{effectiveMode === 'PACKS' ? tr(lang, 'packs', 'पैक') : tr(lang, 'pcs', 'पीस')}</span>
              </div>
              <button type="button" aria-label={tr(lang, 'Increase quantity', 'मात्रा बढ़ाएं')}
                onClick={() => {
                  if (qty === '' && activeVariant) {
                    const n = nearestQuantities(minQty(activeVariant), activeVariant).upper;
                    if (n) usePieces(n);
                  } else changeQty(String(Number(qty) + (effectiveMode === 'PACKS' ? 1 : piecesPerPack || 1)));
                }}
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#287A38] text-white ${FOCUS}`}>
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {quickQuantities.length > 0 && (
              <div className="grid grid-cols-4 gap-1.5">
                {quickQuantities.map(n => (
                  <Choice key={n} selected={qty !== '' && totalPieces === n} onClick={() => usePieces(n)} className="min-h-[55px] flex-col !gap-0.5 !px-1 !py-1.5 text-xs sm:text-sm">
                    <VisualPack className="h-5 w-5" />
                    <span className="tabular-nums">{fmt(n)}</span>
                  </Choice>
                ))}
              </div>
            )}
            {activeVariant && (
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#637168]">
                <span>{tr(lang, 'Min.', 'न्यूनतम')} {fmt(minQty(activeVariant))} {tr(lang, 'pcs', 'पीस')}{piecesPerPack > 0 ? ' · ' + fmt(piecesPerPack) + ' ' + tr(lang, 'pcs/pack', 'पीस/पैक') : ''}</span>
                {qty !== '' && totalPieces > 0 && <span className="font-semibold text-[#287A38]">{exactPackCount ? fmt(exactPackCount) + ' ' + tr(lang, exactPackCount === 1 ? 'pack' : 'packs', 'पैक') + ' = ' : ''}{fmt(totalPieces)} {tr(lang, 'pcs', 'पीस')}</span>}
              </div>
            )}
            {qtyError && (
              <div role="alert" className="space-y-2 rounded-lg border border-[#F1D0BC] bg-[#FFF5EC] p-2.5">
                <div className="flex items-start gap-2 text-xs font-medium text-[#873A12]"><AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />{qtyError.message}</div>
                <div className="flex flex-wrap gap-2">
                  {[...new Set([qtyError.lower, qtyError.upper])].filter((n): n is number => typeof n === 'number' && positiveInt(n)).map(n => (
                    <button type="button" key={n} onClick={() => usePieces(n)} className={`min-h-[44px] rounded-lg border border-[#E3BCA4] bg-white px-3 text-xs font-semibold text-[#873A12] ${FOCUS}`}>{tr(lang, 'Use', 'चुनें')} {fmt(n)} {tr(lang, 'pcs', 'पीस')}</button>
                  ))}
                </div>
              </div>
            )}
          </fieldset>

          <fieldset disabled={pending} className={`${PANEL} space-y-3`}>
            <Heading extra={!capCanBeRemoved ? <span className="text-xs font-semibold text-[#287A38]">{t.capMandatory}</span> : undefined}>{t.capRequirement}</Heading>
            {capCanBeRemoved && (
              <div className="grid grid-cols-2 gap-2">
                <Choice selected={effectiveCapRequired} onClick={() => setWithCap(true)} className="min-h-[66px] justify-start !gap-2 !px-2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden"><VisualCapOption withCap={true} capHex={selectedCapObj?.hex || '#287A38'} active={effectiveCapRequired}/></span>
                  {t.withCap}
                  {effectiveCapRequired && <Check className="absolute right-1 top-1 h-3.5 w-3.5 text-[#287A38]" aria-hidden="true"/>}
                </Choice>
                <Choice selected={!effectiveCapRequired} onClick={() => setWithCap(false)} className="min-h-[66px] justify-start !gap-2 !px-2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden"><VisualCapOption withCap={false} active={!effectiveCapRequired}/></span>
                  {t.withoutCap}
                  {!effectiveCapRequired && <Check className="absolute right-1 top-1 h-3.5 w-3.5 text-[#287A38]" aria-hidden="true"/>}
                </Choice>
              </div>
            )}
            {effectiveCapRequired && (
              <>
                {namedCapTypes.length > 1 ? (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">{t.selectCapType}</h3>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {namedCapTypes.map(c => (
                        <Choice key={c._id} selected={effectiveCapTypeId === c._id} onClick={() => { setCapTypeId(c._id); clearFeedback(); }}
                          className="min-h-[64px] justify-start !px-2">
                          {c.imageUrl && <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md"><VisualCap imageUrl={c.imageUrl} name={c.name} hex={selectedCapObj?.hex || '#287A38'}/></span>}
                          <span className="min-w-0 break-words text-xs sm:text-sm">{c.name}</span>
                          {effectiveCapTypeId === c._id && <Check className="absolute right-1 top-1 h-3.5 w-3.5" aria-hidden="true"/>}
                        </Choice>
                      ))}
                    </div>
                  </div>
                ) : namedCapTypes.length === 1 && <p className="text-sm"><span className="text-[#637168]">{t.selectCapType}: </span><strong>{namedCapTypes[0].name}</strong></p>}
                {product.restrictions?.dualNeck ? (
                  <>
                    <CapColours colours={namedCapColours} selected={effectiveCapColourId} lang={lang}
                      label={t.primaryNeckCap}
                      onSelect={id => { setSelectedCapIds([id]); clearFeedback(); }} />
                    <CapColours colours={namedCapColours} selected={effectiveSecondaryCapColourId} lang={lang} label={t.secondaryNeckCap}
                      onSelect={id => { setSecondaryCapColourId(id); clearFeedback(); }} />
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
                      <h3 className="font-semibold text-[#25362B]">{t.selectCapColour}</h3>
                      <span className="text-xs font-medium text-[#637168]">
                        {validSelectedCapIds.length === 0
                          ? tr(lang, 'Tap to select (tap 2+ to split)', 'चुनने के लिए टैप करें (2+ पर मात्रा बांटें)')
                          : validSelectedCapIds.length === 1
                          ? (lang === 'hi' ? COLOUR_HI[selectedCapObj?.name || ''] || selectedCapObj?.name : selectedCapObj?.name)
                          : `${validSelectedCapIds.length} ${tr(lang, 'colours selected', 'रंग चुने गए')}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                      {namedCapColours.map(c => {
                        const active = validSelectedCapIds.includes(c._id);
                        return (
                          <Choice key={c._id} selected={active} onClick={() => handleCapTap(c._id)}
                            className="min-h-[84px] flex-col !gap-1 !px-1.5 !py-1.5 sm:min-h-[92px]">
                            <span className="flex h-12 w-full items-center justify-center overflow-hidden rounded-md" aria-hidden="true">
                              <VisualCap imageUrl={c.imageUrl} name={c.name} hex={c.hex} />
                            </span>
                            <span className="w-full break-words text-center text-[11px] font-semibold leading-tight sm:text-xs">
                              {lang === 'hi' ? COLOUR_HI[c.name] || c.name : c.name}
                            </span>
                            {active && (
                              <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full border border-white bg-[#287A38] text-white">
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                            )}
                          </Choice>
                        );
                      })}
                    </div>

                    {isMultiCap && (
                      <div className="space-y-2.5 rounded-xl border border-[#BCD9C2] bg-[#F7FAF7] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#185A2A]">
                            {tr(lang, 'Cap Quantity Split', 'कैप की मात्रा बांटें')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (validSelectedCapIds.length > 0 && totalPieces > 0) {
                                setCapSplitMap(autoDistributeSplit(validSelectedCapIds, totalPieces));
                              }
                            }}
                            className="rounded-lg border border-[#287A38]/40 bg-white px-2.5 py-1 text-[11px] font-bold text-[#185A2A]"
                          >
                            {tr(lang, 'Split Equally', 'बराबर बांटें')}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {validSelectedCapIds.map(id => {
                            const c = namedCapColours.find(col => col._id === id);
                            if (!c) return null;
                            return (
                              <div key={id} className="flex items-center justify-between gap-2 rounded-lg border border-[#DDE5DF] bg-white px-2.5 py-1.5">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="h-8 w-8 shrink-0 overflow-hidden rounded">
                                    <VisualCap imageUrl={c.imageUrl} name={c.name} hex={c.hex} />
                                  </span>
                                  <span className="truncate text-xs font-bold text-[#17251C]">
                                    {lang === 'hi' ? COLOUR_HI[c.name] || c.name : c.name}
                                  </span>
                                </div>
                                <input
                                  type="number"
                                  min={1}
                                  value={capSplitMap[id] || ''}
                                  onChange={e => {
                                    setCapSplitMap(old => ({ ...old, [id]: Math.max(0, Number(e.target.value) || 0) }));
                                    clearFeedback();
                                  }}
                                  aria-label={c.name + ' quantity'}
                                  className="h-10 w-24 shrink-0 rounded-lg border border-[#A9C9AE] px-2 text-center text-sm font-bold tabular-nums"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <div className={`flex items-center justify-between text-xs font-bold ${splitTotal === totalPieces ? 'text-[#185A2A]' : 'text-[#9A3412]'}`}>
                          <span>{tr(lang, 'Cap Total:', 'कुल कैप:')} {fmt(splitTotal)} / {fmt(totalPieces)} {tr(lang, 'pcs', 'पीस')}</span>
                          <span>
                            {splitTotal === totalPieces
                              ? tr(lang, '✓ Matched', '✓ सही है')
                              : splitTotal < totalPieces
                              ? `${fmt(totalPieces - splitTotal)} ${tr(lang, 'left', 'बाकी')}`
                              : `${fmt(splitTotal - totalPieces)} ${tr(lang, 'extra', 'ज़्यादा')}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </fieldset>

          {(visibleAccessories.length > 0 || (product.includedComponents || []).length > 0) && (
            <fieldset disabled={pending} className={PANEL}>
              <Heading>{t.accessories}</Heading>
              {(product.includedComponents || []).length > 0 && (
                <div className="mb-2 flex items-start gap-2 text-xs font-medium text-[#287A38]">
                  <PackageCheck className="h-4 w-4 shrink-0" aria-hidden="true" />{t.included}: {product.includedComponents.join(', ')}
                </div>
              )}
              <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-3">
                {visibleAccessories.map(r => {
                  const checked = accessoryChecked(r);
                  const included = locked(r);
                  const rate = r.priceByCapacityPaise?.[activeVariant ? activeVariant.capacity + ' ' + activeVariant.unit : ''] ?? r.pricePaise ?? 0;
                  return (
                    <div key={r.code} className={`min-w-0 rounded-lg border p-1.5 ${checked ? 'border-[#287A38] bg-[#EAF5EC]' : 'border-[#DDE5DF] bg-white'}`}>
                      <label className="relative flex min-h-[88px] min-w-0 cursor-pointer flex-col items-center gap-1.5 text-center">
                        <input type="checkbox" checked={checked} disabled={included} onChange={e => {
                          const nextChecked = e.target.checked;
                          setSelectedAccessories(old => {
                            const next = { ...old };
                            if (nextChecked) next[r.code] = true;
                            else delete next[r.code];
                            return next;
                          });
                          setCustomQty(old => { const next = { ...old }; delete next[r.code]; return next; });
                          clearFeedback();
                        }} className={`absolute right-0 top-0 z-[1] h-4 w-4 shrink-0 accent-[#287A38] ${FOCUS}`} />
                        <span className="flex h-12 w-full items-center justify-center overflow-hidden rounded-md" aria-hidden="true"><VisualAccessory code={r.code} imageUrl={r.accessoryId?.imageUrl} /></span>
                        <span className="w-full min-w-0">
                          <span className="block break-words text-xs font-semibold sm:text-sm">{r.label}</span>
                          <span className="block text-xs text-[#637168]">{included ? (r.state === 'MANDATORY' ? t.mandatory : t.included)
                            : r.state === 'REQUIRES_ADMIN_CONFIRMATION' ? t.adminConfirm
                            : r.state === 'OPTIONAL_EXTRA' ? (showPrices && rate > 0 ? '+' + formatINR(rate) + '/' + tr(lang, 'pc', 'पीस') : t.extraCharge) : t.optional}</span>
                        </span>
                      </label>
                      {checked && !included && r.allowIndependentQty && (
                        <div className="mt-1.5 flex w-full min-w-0 items-center gap-1">
                          <input type="text" inputMode="numeric" value={r.code in customQty ? customQty[r.code] : totalPieces > 0 ? String(totalPieces) : ''}
                            aria-label={r.label + ' ' + t.quantity} aria-invalid={!positiveInt(accessoryQuantity(r))}
                            onChange={e => {
                              if (!/^\d*$/.test(e.target.value)) return;
                              setCustomQty(old => ({ ...old, [r.code]: e.target.value }));
                              clearFeedback();
                            }}
                            className={`h-11 w-full min-w-0 flex-1 rounded-lg border border-[#DDE5DF] px-2 text-center text-sm font-semibold ${FOCUS}`} />
                          {r.code in customQty && <button type="button" title={tr(lang, 'Match bottle quantity', 'बोतलों जितनी मात्रा')} aria-label={tr(lang, 'Match bottle quantity', 'बोतलों जितनी मात्रा')} onClick={() => {
                            setCustomQty(old => { const next = { ...old }; delete next[r.code]; return next; }); clearFeedback();
                          }} className={`grid h-11 w-8 place-items-center text-[#287A38] ${FOCUS}`}><X className="h-4 w-4" aria-hidden="true" /></button>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {invalidAccessory && qty !== '' && <p role="alert" className="mt-2 text-xs text-[#873A12]">{tr(lang, 'Enter a valid accessory quantity.', 'एक्सेसरी की सही मात्रा भरें।')}</p>}
            </fieldset>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => setShowNotes(v => !v)} aria-expanded={showNotes}
              className={`inline-flex min-h-[44px] items-center gap-1 px-1 text-sm font-semibold text-[#287A38] ${FOCUS}`}>
              {tr(lang, 'Add note', 'नोट जोड़ें')} <ChevronDown className={`h-4 w-4 transition-transform ${showNotes ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <button type="button" disabled={pending || !canSubmit || favoriteSaved} onClick={() => favoriteMutation.mutate()}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#9A480A] disabled:opacity-50 ${FOCUS}`}>
              <Star className={`h-4 w-4 ${favoriteSaved ? 'fill-current' : ''}`} aria-hidden="true" />
              {favoriteSaved ? tr(lang, 'Saved', 'सेव हो गया') : tr(lang, 'Save as favorite', 'पसंदीदा में सेव करें')}
            </button>
            {showNotes && <textarea rows={2} value={notes} onChange={e => { setNotes(e.target.value); clearFeedback(); }} disabled={pending}
              aria-label={tr(lang, 'Optional item note', 'वैकल्पिक नोट')} placeholder={tr(lang, 'Special instructions (optional)', 'विशेष निर्देश (वैकल्पिक)')}
              className={`w-full rounded-lg border border-[#DDE5DF] bg-white p-3 text-sm ${FOCUS}`} />}
          </div>
          {requestError && <ErrorMessage message={requestError} />}
        </div>
      </div>

      {/* Order actions stay in normal document flow (sticky at bottom on mobile so CTA is always 1-tap away). */}
      <div className="sticky bottom-0 z-20 min-w-0 rounded-xl border border-[#DCE5DE] bg-white/95 p-3 shadow-[0_-4px_14px_rgba(16,24,40,0.08)] backdrop-blur-xs sm:p-4 lg:static lg:shadow-none">
        {added && <div role="status" className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-[#EAF5EC] px-3 py-2 text-xs font-semibold text-[#185A2A]">
          <Check className="h-4 w-4" aria-hidden="true" />{tr(lang, 'Added to basket', 'बास्केट में जोड़ दिया')}
          <button type="button" onClick={() => navigate('/order')} className={`ml-auto min-h-[36px] underline ${FOCUS}`}>{tr(lang, 'View basket', 'बास्केट देखें')}</button>
        </div>}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[#F1F4F1]" aria-hidden="true">
              <VisualBottle imageUrl={exactImageUrl} productName={product.name} slug={product.slug}
                categorySlug={product.categoryId?.slug} bodyColour={selectedColour || 'White'}
                capColourHex={selectedCapObj?.hex || '#287A38'} capRequired={effectiveCapRequired}
                isTwinNeck={product.restrictions?.dualNeck} secondaryCapHex={secondaryCapObj?.hex} />
            </span>
            <div className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-[#185A2A] tabular-nums">{qty !== '' && totalPieces > 0 ? fmt(totalPieces) + ' ' + tr(lang, 'pcs', 'पीस') : tr(lang, 'Enter quantity', 'मात्रा भरें')}</span>
            {activeVariant && <span className="block break-words text-xs text-[#637168]">{activeVariant.label} · {effectiveCapRequired ? (selectedCapObj?.name || t.withCap) : t.withoutCap}</span>}
            {estimate !== undefined && (
              <span className="block text-sm font-bold text-[#17212B] tabular-nums">
                {formatINR(estimate)}{' '}
                <span className="text-[11px] font-normal text-[#637168]">
                  ({tr(lang, 'Bottle', 'बोतल')} {formatINR(bottleTotal || 0)}
                  {accessoryTotal > 0 ? ` + ${tr(lang, 'Acc.', 'एक्सेसरी')} ${formatINR(accessoryTotal)}` : ''})
                </span>
              </span>
            )}
            </div>
          </div>
          <div className="grid w-full min-w-0 grid-cols-[repeat(auto-fit,minmax(min(112px,100%),1fr))] gap-2 sm:flex sm:w-auto sm:shrink-0">
            {!editLineId && <button type="button" disabled={!canSubmit || pending || added} onClick={() => addMutation.mutate(false)}
              className={`min-h-[44px] min-w-0 rounded-lg border border-[#287A38] px-2 py-2 text-sm font-semibold text-[#185A2A] disabled:opacity-45 sm:flex-none ${FOCUS}`}>{t.addMoreBtn}</button>}
            <button type="button" disabled={pending || (!canSubmit && !added)} onClick={() => {
              if (added) navigate('/order'); else addMutation.mutate(true);
            }} className={`flex min-h-[46px] min-w-0 items-center justify-center gap-1.5 rounded-lg bg-[#287A38] px-2 py-2 text-sm font-bold text-white hover:bg-[#185A2A] disabled:opacity-45 sm:flex-none sm:px-6 ${FOCUS}`}>
              {addMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ShoppingBag className="h-4 w-4" aria-hidden="true" />}
              <span className="min-w-0 break-words">{addMutation.isPending ? tr(lang, 'Saving…', 'सेव हो रहा है…') : editLineId ? t.updateItem : added ? tr(lang, 'View basket', 'बास्केट देखें') : t.addToOrder}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ProductConfigPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const editLineId = searchParams.get('editLineId') || undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { lang } = useAppStore();
  const t = translations[lang];
  const productQuery = useQuery({
    queryKey: ['product', slug],
    queryFn: () => apiFetch<DetailResponse>('/catalogue/products/' + slug),
    enabled: Boolean(slug),
    staleTime: 3 * 60 * 1000,
    placeholderData: () => {
      const cached = queryClient.getQueryData<{ products: ProductDetail[] }>(['products-all']);
      const matched = cached?.products?.find((p: ProductDetail) => p.slug === slug);
      if (!matched) return undefined;
      return { product: matched, pricingPolicy: { mode: 'HIDDEN', showPrices: false } };
    },
  });
  const draftQuery = useQuery({
    queryKey: ['draft'],
    queryFn: () => apiFetch<{ draft: { items: DraftItem[] } }>('/draft'),
    enabled: Boolean(editLineId),
  });
  // Do not submit catalogue-summary placeholders that may omit compatibility rules.
  if (productQuery.isLoading || (editLineId && draftQuery.isLoading)) return (
    <div role="status" aria-label={tr(lang, 'Loading product', 'उत्पाद लोड हो रहा है')} className="mx-auto max-w-[1200px] space-y-3 motion-safe:animate-pulse">
      <div className="h-11 w-32 rounded-lg bg-[#E7EDE8]" />
      <div className="h-28 rounded-xl bg-[#E7EDE8]" />
      <div className="h-40 rounded-xl bg-[#E7EDE8]" />
      <div className="h-32 rounded-xl bg-[#E7EDE8]" />
    </div>
  );
  const editItem = editLineId ? draftQuery.data?.draft?.items?.find(i => i.lineId === editLineId) : undefined;
  if (!slug || !productQuery.data?.product || (editLineId && !editItem)) {
    const err = productQuery.error || (editLineId ? draftQuery.error : undefined);
    const message = err instanceof Error ? err.message : editLineId
      ? tr(lang, 'Order item could not be found.', 'ऑर्डर आइटम नहीं मिला।')
      : tr(lang, 'Product unavailable.', 'उत्पाद उपलब्ध नहीं है।');
    return (
      <div className={`${PANEL} mx-auto max-w-lg space-y-3`}>
        <ErrorMessage message={message} />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate(editLineId ? '/order' : '/products')}
            className={`min-h-[44px] rounded-lg bg-[#287A38] px-4 text-sm font-semibold text-white ${FOCUS}`}>{editLineId ? tr(lang, 'Back to order', 'ऑर्डर पर वापस') : t.backToProducts}</button>
          {Boolean(err) && <button type="button" onClick={() => {
            void productQuery.refetch();
            if (editLineId) void draftQuery.refetch();
          }} className={`min-h-[44px] rounded-lg border border-[#DDE5DF] px-4 text-sm font-semibold ${FOCUS}`}>{tr(lang, 'Try again', 'फिर कोशिश करें')}</button>}
        </div>
      </div>
    );
  }
  return <ProductConfiguration key={slug + ':' + (editLineId || 'new')} data={productQuery.data} editItem={editItem} editLineId={editLineId} lang={lang} />;
};
