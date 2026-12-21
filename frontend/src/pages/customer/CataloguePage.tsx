import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, ChevronDown, Grid3X3, History, Loader2, Package,
  RotateCcw, SlidersHorizontal, Star, X, AlertCircle,
} from 'lucide-react';
import { apiFetch, formatINR } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { translations } from '../../i18n/translations';
import { BottlePreview, CategoryGraphic } from '../../components/BottlePreview';

interface CategoryItem {
  _id: string;
  name: string;
  nameHi: string;
  slug: string;
}

interface ProductCardItem {
  _id: string;
  name: string;
  slug: string;
  modelCode: string;
  subcategory?: string;
  categoryId?: { _id: string; name: string; slug: string };
  images?: { main?: string };
  bodyColours: string[];
  variants: Array<{ capacity: number; unit: string; label: string; pricePaise?: number }>;
  restrictions?: { madeToOrder?: boolean; outOfMpOnly?: boolean };
}

interface OrderSummary {
  _id: string;
  orderNumber: string;
  totalQuantityPieces: number;
}

interface FrequentItem {
  count: number;
  sampleItem: {
    productName: string;
    productSlug: string;
    capacityLabel: string;
    bodyColour: string;
    capColourName?: string;
  };
}

type Variant = ProductCardItem['variants'][number];
type Sort = 'default' | 'name_asc' | 'name_desc';
type Lang = 'en' | 'hi';
type Capacity = { key: string; family: string; value: number; label: string };

const COLOUR_DOT: Record<string, string> = {
  White: '#FFFFFF', Black: '#1F2937', Pearl: '#EAE5D4', Gold: '#D49A3A',
  'Pearl/Colour': '#DFD8C4', Natural: '#E6EDF3', Red: '#D93636',
  Blue: '#2563EB', Green: '#287A38', Yellow: '#EAB308', Orange: '#F58220',
};
const COLOUR_HI: Record<string, string> = {
  White: 'सफेद', Black: 'काला', Pearl: 'पर्ल', Gold: 'गोल्ड',
  'Pearl/Colour': 'पर्ल / रंग', Natural: 'नेचुरल', Red: 'लाल',
  Blue: 'नीला', Green: 'हरा', Yellow: 'पीला', Orange: 'नारंगी',
};

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#287A38] focus-visible:ring-offset-2';
const GRID = 'grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 2xl:grid-cols-5';
const CONTROL = 'min-h-[44px] rounded-lg border border-[#DDE5DF] bg-white text-sm text-[#17251C] transition-colors';
const EMPTY_PRODUCTS: ProductCardItem[] = [];
const EMPTY_CATEGORIES: CategoryItem[] = [];
const EMPTY_FREQUENT: FrequentItem[] = [];

function tr(lang: Lang, en: string, hi: string) {
  return lang === 'hi' ? hi : en;
}

// Normalize equivalent units, so 1 litre and 1000 ml share one exact filter.
function normalizeCapacity(v: Variant): Capacity | null {
  const n = Number(v.capacity);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = String(v.unit || '').trim().toLowerCase();
  let family = unit;
  let value = n;
  if (['ml', 'millilitre', 'milliliter', 'millilitres', 'milliliters'].includes(unit)) {
    family = 'volume';
  } else if (['l', 'lt', 'ltr', 'ltrs', 'litre', 'liter', 'litres', 'liters'].includes(unit)) {
    family = 'volume'; value = n * 1000;
  } else if (['g', 'gm', 'gms', 'gram', 'grams'].includes(unit)) {
    family = 'mass';
  } else if (['kg', 'kgs', 'kilogram', 'kilograms'].includes(unit)) {
    family = 'mass'; value = n * 1000;
  }
  const formatted = (x: number) => String(Number(x.toFixed(6)));
  const label = family === 'volume'
    ? (value >= 1000 ? formatted(value / 1000) + ' L' : formatted(value) + ' ml')
    : family === 'mass'
      ? (value >= 1000 ? formatted(value / 1000) + ' kg' : formatted(value) + ' gm')
      : (v.label || (formatted(n) + ' ' + v.unit)).trim();
  return { key: family + ':' + formatted(value), family, value, label };
}

function getCapacities(variants: Variant[] = []): Capacity[] {
  const values = new Map<string, Capacity>();
  variants.forEach(v => {
    const c = normalizeCapacity(v);
    if (c) values.set(c.key, c);
  });
  return [...values.values()].sort((a, b) =>
    a.family.localeCompare(b.family) || a.value - b.value);
}

function getCapacitySummary(variants: Variant[] = []) {
  const families = new Map<string, Capacity[]>();
  getCapacities(variants).forEach(c => {
    const group = families.get(c.family) || [];
    group.push(c);
    families.set(c.family, group);
  });
  return [...families.values()].map(group =>
    group.length === 1 ? group[0].label : group[0].label + ' – ' + group[group.length - 1].label
  ).join(' / ');
}

function compactSearch(value: string) {
  return value.toLowerCase().replace(/\s+/g, '');
}

function matchesSearch(product: ProductCardItem, query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const variants = product.variants || [];
  const text = [
    product.name, product.modelCode, product.slug, product.subcategory,
    product.categoryId?.name, product.categoryId?.slug,
    ...(product.bodyColours || []),
    ...variants.flatMap(v => {
      const c = normalizeCapacity(v);
      return [v.label, v.capacity + ' ' + v.unit, c?.label,
        c?.family === 'volume' ? c.value + ' ml' : '',
        c?.family === 'mass' ? c.value + ' gm' : ''];
    }),
  ].filter(Boolean).join(' ').toLowerCase();
  // Supports model numbers, multi-word queries and e.g. "500ml" / "500 ml".
  return terms.every(term => text.includes(term) || compactSearch(text).includes(compactSearch(term)))
    || compactSearch(text).includes(compactSearch(query));
}

// Keep labels short on mobile, while preserving the full backend category name
// for accessibility, desktop tooltips and all filtering.
function categoryLabel(category: CategoryItem, lang: Lang) {
  const name = category.name.trim().toLowerCase().replace(/\s+/g, ' ');
  const labels: Record<string, [string, string]> = {
    'hdpe bottles': ['HDPE Bottles', 'HDPE बोतलें'],
    'small bottles and dibbies': ['Small / Dibbies', 'छोटी / डिब्बी'],
    'small bottles & dibbies': ['Small / Dibbies', 'छोटी / डिब्बी'],
    'powder boxes': ['Powder Boxes', 'पाउडर डिब्बे'],
    'large containers': ['Containers', 'बड़े कंटेनर'],
    'single and twin neck bottles': ['Single / Twin Neck', 'सिंगल / ट्विन नेक'],
    'single & twin neck bottles': ['Single / Twin Neck', 'सिंगल / ट्विन नेक'],
  };
  const short = labels[name];
  return short
    ? short[lang === 'hi' ? 1 : 0]
    : (lang === 'hi' && category.nameHi ? category.nameHi : category.name);
}

const ProductCard = React.memo(function ProductCard({
  product, lang, showPrices, onPrefetch,
}: {
  product: ProductCardItem;
  lang: Lang;
  showPrices: boolean;
  onPrefetch: (slug: string) => void;
}) {
  const colours = [...new Set(product.bodyColours || [])];
  const colourNames = colours.map(c => lang === 'hi' ? COLOUR_HI[c] || c : c);
  const sizes = getCapacitySummary(product.variants);
  const visibleColours = colours.slice(0, 3);
  const restriction = product.restrictions;
  const prices = showPrices
    ? (product.variants || []).map(v => v.pricePaise).filter((p): p is number => typeof p === 'number' && p > 0)
    : [];
  const minPrice = prices.length ? Math.min(...prices) : undefined;
  const maxPrice = prices.length ? Math.max(...prices) : undefined;
  return (
    <Link
      to={'/products/' + product.slug}
      onMouseEnter={() => onPrefetch(product.slug)}
      onFocus={() => onPrefetch(product.slug)}
      onTouchStart={() => onPrefetch(product.slug)}
      className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#E0E7E1] bg-white p-1.5 transition-colors hover:border-[#287A38] sm:p-2.5 ${FOCUS}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#F5F7F4] sm:aspect-[5/4]">
        <BottlePreview
          imageUrl={product.images?.main}
          productName={product.name}
          slug={product.slug}
          categorySlug={product.categoryId?.slug}
          bodyColour={colours[0] || 'White'}
          groupMode={true}
        />
        {(restriction?.madeToOrder || restriction?.outOfMpOnly) && (
          <div className="pointer-events-none absolute inset-x-1 top-1 flex flex-wrap gap-1 sm:inset-x-2 sm:top-2">
            {restriction.madeToOrder && (
              <span className="rounded bg-[#FFF1E4] px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-[#90400C] sm:text-xs">
                {tr(lang, 'On order', 'ऑर्डर पर')}
              </span>
            )}
            {restriction.outOfMpOnly && (
              <span className="rounded bg-[#E9F1FC] px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-[#24549A] sm:text-xs">
                {tr(lang, 'Out of M.P. only', 'केवल म.प्र. के बाहर')}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-1 pt-2">
        <h3 className="break-words text-sm font-semibold leading-tight text-[#17251C] sm:text-base" title={product.name}>
          {product.name}
        </h3>
        {product.modelCode && (
          <p className="mt-1 break-words text-[11px] leading-tight text-[#637168] sm:text-xs">{product.modelCode}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
          {sizes && (
            <p className="text-xs font-semibold leading-tight text-[#236B36] sm:text-sm">{sizes}</p>
          )}
          {colours.length > 0 && (
            <div className="flex min-h-[16px] flex-wrap items-center gap-1"
              role="img"
              aria-label={tr(lang, 'Available colours: ', 'उपलब्ध रंग: ') + colourNames.join(', ')}
              title={colourNames.join(', ')}>
              {visibleColours.map(c => (
                <span key={c} aria-hidden="true"
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#AEBBB2] sm:h-4 sm:w-4"
                  style={{ backgroundColor: COLOUR_DOT[c] || '#F4F5F3' }}>
                  {!COLOUR_DOT[c] && <span className="text-[9px] font-bold text-[#405047]">?</span>}
                </span>
              ))}
              {colours.length > 3 && <span aria-hidden="true" className="text-[11px] text-[#637168]">+{colours.length - 3}</span>}
              {colours.length === 1 && !COLOUR_DOT[colours[0]] && (
                <span aria-hidden="true" className="text-[11px] text-[#637168]">{colourNames[0]}</span>
              )}
            </div>
          )}
        </div>
        {minPrice !== undefined && (
          <p className="mt-1 text-xs font-extrabold text-[#17251C] tabular-nums">
            {minPrice === maxPrice
              ? `${formatINR(minPrice)} / ${tr(lang, 'pc', 'पीस')}`
              : `${formatINR(minPrice)} – ${formatINR(maxPrice)} / ${tr(lang, 'pc', 'पीस')}`}
          </p>
        )}
      </div>

      <span className="mt-2 flex min-h-[44px] items-center justify-between gap-1 rounded-lg bg-[#287A38] px-2.5 text-xs font-semibold text-white transition-colors group-hover:bg-[#185A2A] sm:px-3 sm:text-sm">
        {tr(lang, 'Select', 'चुनें')}
        <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      </span>
    </Link>
  );
});

function CategoryTile({ slug, label, fullLabel, active, onSelect }: {
  slug: string;
  label: string;
  fullLabel: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" aria-pressed={active} aria-label={label === fullLabel ? label : label + " — " + fullLabel} title={fullLabel}
      onClick={onSelect}
      className={`flex min-h-[46px] min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-left transition-colors sm:min-h-[48px] sm:gap-2 sm:px-3 ${FOCUS} ${active ? 'border-[#287A38] bg-[#E6F3E8] text-[#185A2A]' : 'border-[#E0E7E1] bg-white text-[#27392D] hover:border-[#88B792] hover:bg-[#F7FAF7]'}`}>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden sm:h-7 sm:w-7" aria-hidden="true">
        {slug === 'all'
          ? <Grid3X3 className="h-5 w-5" />
          : <CategoryGraphic slug={slug} active={false} />}
      </span>
      <span className="min-w-0 break-words text-[11px] font-semibold leading-tight min-[380px]:text-xs sm:text-sm">{label}</span>
    </button>
  );
}

function ErrorPanel({ message, retry, lang }: { message: string; retry: () => void; lang: Lang }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F1D5C3] bg-[#FFF8F2] p-3">
      <AlertCircle className="h-5 w-5 shrink-0 text-[#A64B11]" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-[#743A19]">{message}</p>
      <button type="button" className={`min-h-[44px] rounded-lg border border-[#D6B096] bg-white px-3 text-sm font-semibold text-[#743A19] ${FOCUS}`} onClick={retry}>
        {tr(lang, 'Try again', 'फिर कोशिश करें')}
      </button>
    </div>
  );
}

export const CataloguePage: React.FC = () => {
  const { lang, catalogueSearch, setCatalogueSearch } = useAppStore();
  const t = translations[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = catalogueSearch || searchParams.get('q') || '';
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [sizeFilter, setSizeFilter] = React.useState('all');
  const [sortBy, setSortBy] = React.useState<Sort>('default');
  const [showSort, setShowSort] = React.useState(false);
  const [showFrequent, setShowFrequent] = React.useState(false);
  const [repeatOrder, setRepeatOrder] = React.useState<OrderSummary | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: CategoryItem[] }>('/catalogue/categories'),
    staleTime: 5 * 60 * 1000,
  });
  const productsQuery = useQuery({
    queryKey: ['products-all'],
    queryFn: () => apiFetch<{ products: ProductCardItem[]; pricingPolicy?: { showPrices: boolean } }>('/catalogue/products'),
    staleTime: 5 * 60 * 1000,
  });
  const ordersQuery = useQuery({
    queryKey: ['customer-orders'],
    queryFn: () => apiFetch<{ orders: OrderSummary[] }>('/orders'),
  });
  const frequentQuery = useQuery({
    queryKey: ['frequent-items'],
    queryFn: () => apiFetch<{ frequentItems: FrequentItem[] }>('/orders/frequent'),
    enabled: showFrequent,
  });
  const repeatLastMutation = useMutation({
    mutationFn: (orderId: string) => apiFetch<{ warnings: unknown[] }>(
      '/orders/' + orderId + '/repeat',
      { method: 'POST', body: JSON.stringify({ replaceBasket: true }) },
    ),
    onSuccess: data => {
      void queryClient.invalidateQueries({ queryKey: ['draft'] });
      navigate('/order', { state: { repeatWarnings: data.warnings } });
    },
  });

  const allProducts = productsQuery.data?.products || EMPTY_PRODUCTS;
  const showPrices = Boolean(productsQuery.data?.pricingPolicy?.showPrices);
  const categories = categoriesQuery.data?.categories || EMPTY_CATEGORIES;
  const frequentItems = frequentQuery.data?.frequentItems || EMPTY_FREQUENT;
  const lastOrder = ordersQuery.data?.orders?.[0];
  const categoryProducts = React.useMemo(() => selectedCategory === 'all'
    ? allProducts
    : allProducts.filter(p => p.categoryId?.slug === selectedCategory),
    [allProducts, selectedCategory]);

  const sizeOptions = React.useMemo(() => getCapacities(categoryProducts.flatMap(p => p.variants || [])),
    [categoryProducts]);
  const effectiveSize = sizeFilter === 'all' || sizeOptions.some(c => c.key === sizeFilter)
    ? sizeFilter : 'all';

  const products = React.useMemo(() => {
    let result = categoryProducts.filter(p =>
      matchesSearch(p, searchQuery) &&
      (effectiveSize === 'all' || (p.variants || []).some(v => normalizeCapacity(v)?.key === effectiveSize)));
    if (sortBy !== 'default') {
      const direction = sortBy === 'name_asc' ? 1 : -1;
      result = [...result].sort((a, b) => direction * a.name.localeCompare(b.name));
    }
    return result;
  }, [categoryProducts, searchQuery, effectiveSize, sortBy]);

  const updateSearch = (value: string) => {
    setCatalogueSearch(value);
    // Remove the legacy URL query when editing so clearing input cannot restore stale text.
    if (searchParams.has('q')) {
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next, { replace: true });
    }
  };

  const selectCategory = (slug: string) => {
    setSelectedCategory(slug);
    setSizeFilter('all');
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSizeFilter('all');
    setSortBy('default');
    updateSearch('');
    setShowSort(false);
  };

  const prefetchProduct = React.useCallback((slug: string) => {
    void queryClient.prefetchQuery({
      queryKey: ['product', slug],
      queryFn: () => apiFetch('/catalogue/products/' + slug),
      staleTime: 3 * 60 * 1000,
    });
  }, [queryClient]);

  const hasFilters = selectedCategory !== 'all' || effectiveSize !== 'all' ||
    searchQuery.trim() !== '' || sortBy !== 'default';

  return (
    <div className="min-w-0 space-y-3 pb-20 text-[#17251C] sm:space-y-4 sm:pb-4">
      {/* CustomerLayout owns the search input and mobile bottom navigation.
          The catalogue only consumes its shared Zustand search value. */}
      {(lastOrder || ordersQuery.isError || showFrequent) ? (
        <div className="flex flex-wrap items-center gap-2">
          {lastOrder && (
            <button type="button" disabled={repeatLastMutation.isPending}
              onClick={() => {
                repeatLastMutation.reset();
                setRepeatOrder(lastOrder);
              }}
              aria-expanded={Boolean(repeatOrder)}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#FFF1E4] px-3 text-xs font-bold text-[#994509] transition-colors hover:bg-[#FFE4CB] disabled:opacity-50 sm:flex-none sm:text-sm ${FOCUS}`}>
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tr(lang, 'Repeat last order', 'पिछला ऑर्डर')}</span>
            </button>
          )}
          <button type="button" onClick={() => setShowFrequent(v => !v)} aria-expanded={showFrequent}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold sm:flex-none sm:text-sm ${FOCUS} ${showFrequent ? 'border-[#287A38] bg-[#EAF5EC] text-[#185A2A]' : 'border-[#E0E7E1] bg-white hover:border-[#88B792]'}`}>
            <Star className="h-4 w-4 shrink-0 text-[#B65B11]" aria-hidden="true" />
            <span>{tr(lang, 'Frequent items', 'नियमित उत्पाद')}</span>
          </button>
          <Link to="/orders"
            className={`hidden min-h-[44px] items-center gap-2 rounded-lg border border-[#E0E7E1] bg-white px-3 text-sm font-semibold hover:border-[#88B792] sm:inline-flex ${FOCUS}`}>
            <History className="h-4 w-4 shrink-0 text-[#287A38]" aria-hidden="true" />
            {tr(lang, 'My orders', 'मेरे ऑर्डर')}
          </Link>
        </div>
      ) : (
        <div className="hidden sm:flex sm:justify-end">
          <Link to="/orders" className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[#287A38] hover:bg-[#EAF5EC] ${FOCUS}`}>
            <History className="h-4 w-4" aria-hidden="true" />
            {tr(lang, 'My orders', 'मेरे ऑर्डर')}
          </Link>
        </div>
      )}

      {ordersQuery.isError && !lastOrder && (
        <ErrorPanel lang={lang} message={tr(lang, 'Could not load your last order.', 'पिछला ऑर्डर लोड नहीं हुआ।')} retry={() => void ordersQuery.refetch()} />
      )}

      {repeatOrder && (
        <section aria-labelledby="repeat-heading" className="rounded-2xl border border-[#F0C99F] bg-[#FFF8F1] p-4">
          <div className="flex items-start gap-3">
            <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-[#B65B11]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 id="repeat-heading" className="font-bold">{tr(lang, 'Repeat this order?', 'यह ऑर्डर दोहराएं?')}</h2>
              <p className="mt-1 break-words text-sm text-[#754D31]">
                {repeatOrder.orderNumber} · {repeatOrder.totalQuantityPieces.toLocaleString('en-IN')} {tr(lang, 'pcs', 'पीस')}
              </p>
              <p className="mt-1 text-sm text-[#754D31]">
                {tr(lang, 'This replaces your current basket. Review the items before placing the order.', 'इससे आपकी मौजूदा बास्केट बदल जाएगी। ऑर्डर भेजने से पहले सामान जांचें।')}
              </p>
            </div>
          </div>
          {repeatLastMutation.isError && (
            <p role="alert" className="mt-2 text-sm font-medium text-[#9A3412]">
              {tr(lang, 'Could not repeat the order. Check your basket before trying again.', 'ऑर्डर दोहराया नहीं जा सका। फिर कोशिश करने से पहले बास्केट जांचें।')}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={repeatLastMutation.isPending}
              onClick={() => { setRepeatOrder(null); repeatLastMutation.reset(); }}
              className={`${CONTROL} ${FOCUS} px-4 font-semibold disabled:opacity-50`}>
              {tr(lang, 'Cancel', 'रद्द करें')}
            </button>
            <button type="button" disabled={repeatLastMutation.isPending}
              onClick={() => repeatLastMutation.mutate(repeatOrder._id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#287A38] px-4 text-sm font-bold text-white disabled:opacity-60 ${FOCUS}`}>
              {repeatLastMutation.isPending && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {repeatLastMutation.isPending ? tr(lang, 'Loading…', 'लोड हो रहा है…') : tr(lang, 'Replace basket', 'बास्केट बदलें')}
            </button>
          </div>
        </section>
      )}

      {showFrequent && (
        <section aria-label={tr(lang, 'Frequently ordered', 'अक्सर मंगाए गए उत्पाद')} className="rounded-2xl border border-[#E0E7E1] bg-white p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">{tr(lang, 'Frequently ordered', 'अक्सर मंगाए गए उत्पाद')}</h2>
            <button type="button" onClick={() => setShowFrequent(false)} aria-label={tr(lang, 'Close frequent items', 'नियमित उत्पाद बंद करें')} className={`flex h-10 w-10 items-center justify-center rounded-lg text-[#637168] hover:bg-[#F2F5F2] ${FOCUS}`}><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          {frequentQuery.isLoading ? (
            <p role="status" className="flex items-center gap-2 text-sm text-[#637168]"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />{tr(lang, 'Loading…', 'लोड हो रहा है…')}</p>
          ) : frequentQuery.isError ? (
            <ErrorPanel lang={lang} message={tr(lang, 'Could not load frequent items.', 'नियमित उत्पाद लोड नहीं हुए।')} retry={() => void frequentQuery.refetch()} />
          ) : frequentItems.length === 0 ? (
            <p className="text-sm text-[#637168]">{t.noOrdersYet}</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {frequentItems.map((item, index) => {
                const f = item.sampleItem;
                const product = allProducts.find(p => p.slug === f.productSlug);
                return (
                  <Link key={f.productSlug + ':' + index} to={'/products/' + f.productSlug}
                    onFocus={() => prefetchProduct(f.productSlug)} onMouseEnter={() => prefetchProduct(f.productSlug)}
                    className={`flex min-w-0 items-center gap-2.5 rounded-xl border border-[#E0E7E1] p-2 hover:border-[#287A38] ${FOCUS}`}>
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#F5F7F4]">
                      <BottlePreview imageUrl={product?.images?.main} productName={f.productName} slug={f.productSlug} bodyColour={f.bodyColour} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">{f.productName}</p>
                      <p className="text-xs text-[#637168]">{f.capacityLabel} · {lang === 'hi' ? COLOUR_HI[f.bodyColour] || f.bodyColour : f.bodyColour}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#EAF5EC] px-2 py-1 text-xs font-semibold text-[#185A2A]">{item.count}×</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#287A38]" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* All categories fit in two compact rows on typical mobile screens.
          No duplicate product previews are rendered inside category controls. */}
      <section aria-label={tr(lang, 'Categories', 'श्रेणियां')}>
        {categoriesQuery.isError && (
          <div className="mb-2"><ErrorPanel lang={lang} message={tr(lang, 'Categories could not be loaded.', 'श्रेणियां लोड नहीं हुईं।')} retry={() => void categoriesQuery.refetch()} /></div>
        )}
        <div className="grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 sm:gap-2">
          <CategoryTile slug="all" label={t.allProducts} fullLabel={t.allProducts} active={selectedCategory === 'all'} onSelect={() => selectCategory('all')} />
          {categoriesQuery.isLoading && Array.from({ length: 5 }, (_, i) => (
            <div key={i} aria-hidden="true" className="h-[46px] animate-pulse rounded-lg bg-[#E8EEE9] motion-reduce:animate-none sm:h-12" />
          ))}
          {categories.map(c => (
            <CategoryTile key={c._id} slug={c.slug} label={categoryLabel(c, lang)}
              fullLabel={lang === 'hi' && c.nameHi ? c.nameHi : c.name}
              active={selectedCategory === c.slug} onSelect={() => selectCategory(c.slug)} />
          ))}
        </div>
      </section>

      <section aria-label={tr(lang, 'Products', 'उत्पाद')} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h2 className="min-w-0 text-sm font-bold sm:text-base" aria-live="polite">
            {productsQuery.isLoading || (productsQuery.isError && !productsQuery.data)
              ? tr(lang, 'Products', 'उत्पाद')
              : products.length.toLocaleString('en-IN') + ' ' + tr(lang, 'products', 'उत्पाद')}
          </h2>
          <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
            <div className="relative min-w-0">
              <select aria-label={tr(lang, 'Filter by size', 'साइज़ के अनुसार फ़िल्टर करें')} value={effectiveSize}
                onChange={e => setSizeFilter(e.target.value)}
                className={`${CONTROL} ${FOCUS} max-w-[142px] appearance-none py-2 pl-2.5 pr-8 text-xs font-semibold sm:max-w-[180px] sm:text-sm ${effectiveSize !== 'all' ? 'border-[#287A38] bg-[#EAF5EC] text-[#185A2A]' : ''}`}>
                <option value="all">{tr(lang, 'All sizes', 'सभी साइज़')}</option>
                {sizeOptions.map(s => <option value={s.key} key={s.key}>{s.label}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-[#637168]" />
            </div>
            <button type="button" onClick={() => setShowSort(v => !v)} aria-expanded={showSort}
              aria-label={tr(lang, 'Sort products', 'उत्पाद क्रमबद्ध करें')}
              className={`${CONTROL} ${FOCUS} flex items-center gap-2 px-3 font-semibold ${showSort || sortBy !== 'default' ? 'border-[#287A38] text-[#185A2A]' : ''}`}>
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{tr(lang, 'Sort', 'क्रम')}</span>
            </button>
            {hasFilters && (
              <button type="button" onClick={resetFilters}
                title={tr(lang, 'Clear search and filters', 'खोज और फ़िल्टर हटाएं')}
                aria-label={tr(lang, 'Clear search and filters', 'खोज और फ़िल्टर हटाएं')}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#DDE5DF] bg-white text-[#287A38] hover:bg-[#EAF5EC] ${FOCUS}`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {showSort && (
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={tr(lang, 'Sort order', 'क्रम चुनें')} value={sortBy}
              onChange={e => { setSortBy(e.target.value as Sort); setShowSort(false); }} className={`${CONTROL} ${FOCUS} px-3`}>
              <option value="default">{tr(lang, 'Default order', 'सामान्य क्रम')}</option>
              <option value="name_asc">A–Z</option>
              <option value="name_desc">Z–A</option>
            </select>
          </div>
        )}

        {productsQuery.isLoading ? (
          <div className={GRID} role="status" aria-label={tr(lang, 'Loading products', 'उत्पाद लोड हो रहे हैं')}>
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} aria-hidden="true" className="space-y-2 rounded-xl border border-[#E0E7E1] bg-white p-1.5 motion-safe:animate-pulse sm:p-2.5">
                <div className="aspect-[4/3] rounded-lg bg-[#E9EEEA] sm:aspect-[5/4]" />
                <div className="h-4 w-3/4 rounded bg-[#E9EEEA]" />
                <div className="h-3 w-1/2 rounded bg-[#E9EEEA]" />
                <div className="h-11 rounded-xl bg-[#E9EEEA]" />
              </div>
            ))}
          </div>
        ) : productsQuery.isError && !productsQuery.data ? (
          <ErrorPanel lang={lang} message={tr(lang, 'Products could not be loaded. Please check your connection.', 'उत्पाद लोड नहीं हुए। अपना इंटरनेट जांचें।')} retry={() => void productsQuery.refetch()} />
        ) : (
          <>
            {productsQuery.isError && (
              <ErrorPanel lang={lang} message={tr(lang, 'Showing saved catalogue. Could not refresh.', 'सेव किया गया कैटलॉग दिख रहा है। नया डेटा लोड नहीं हुआ।')} retry={() => void productsQuery.refetch()} />
            )}
            {products.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#E0E7E1] bg-white px-4 py-10 text-center">
                <Package className="h-9 w-9 text-[#91A899]" aria-hidden="true" />
                <p className="font-semibold">{tr(lang, 'No products found', 'कोई उत्पाद नहीं मिला')}</p>
                {hasFilters && (
                  <button type="button" onClick={resetFilters} className={`min-h-[44px] rounded-xl bg-[#287A38] px-4 text-sm font-semibold text-white ${FOCUS}`}>
                    {tr(lang, 'Show all products', 'सभी उत्पाद देखें')}
                  </button>
                )}
              </div>
            ) : (
              <div className={GRID}>
                {products.map(product => <ProductCard key={product._id} product={product} lang={lang} showPrices={showPrices} onPrefetch={prefetchProduct} />)}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
