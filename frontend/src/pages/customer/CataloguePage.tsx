import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Star, History, SlidersHorizontal } from 'lucide-react';
import { apiFetch } from '../../lib/api';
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
  variants: Array<{ capacity: number; unit: string; label: string }>;
  restrictions?: { madeToOrder?: boolean; outOfMpOnly?: boolean };
}

const COLOUR_DOT: Record<string, string> = {
  White: '#FFFFFF',
  Black: '#1F2937',
  Pearl: '#EAE5D4',
  Gold: '#D49A3A',
  'Pearl/Colour': '#DFD8C4',
  Natural: '#E6EDF3',
};

export const CataloguePage: React.FC = () => {
  const { lang, catalogueSearch, setCatalogueSearch } = useAppStore();
  const t = translations[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const searchQuery = catalogueSearch || searchParams.get('q') || '';

  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [sizeFilter, setSizeFilter] = React.useState<'ALL' | 'SMALL' | 'MEDIUM' | 'LARGE' | 'POWDER'>('ALL');
  const [sortBy, setSortBy] = React.useState('default');
  const [showFilters, setShowFilters] = React.useState(false);
  const [showFrequent, setShowFrequent] = React.useState(false);

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: CategoryItem[] }>('/catalogue/categories'),
  });

  // Fetch all active products once so category/search/sort switching is 0ms instant with zero flash
  const { data: prodData, isLoading } = useQuery({
    queryKey: ['products-all'],
    queryFn: () => apiFetch<{ products: ProductCardItem[] }>('/catalogue/products'),
    staleTime: 5 * 60 * 1000,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['customer-orders'],
    queryFn: () => apiFetch<{ orders: Array<{ _id: string; orderNumber: string; totalQuantityPieces: number }> }>('/orders'),
  });

  const { data: freqData } = useQuery({
    queryKey: ['frequent-items'],
    queryFn: () =>
      apiFetch<{
        frequentItems: Array<{
          count: number;
          sampleItem: {
            productName: string;
            productSlug: string;
            capacityLabel: string;
            bodyColour: string;
            capColourName?: string;
          };
        }>;
      }>('/orders/frequent'),
    enabled: showFrequent,
  });

  const repeatLastMutation = useMutation({
    mutationFn: (orderId: string) =>
      apiFetch<{ warnings: unknown[] }>(`/orders/${orderId}/repeat`, {
        method: 'POST',
        body: JSON.stringify({ replaceBasket: true }),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['draft'] });
      navigate('/order', { state: { repeatWarnings: data.warnings } });
    },
  });

  const lastOrder = ordersData?.orders?.[0];
  const categories = catData?.categories || [];

  const products = React.useMemo(() => {
    let list = prodData?.products || [];
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categoryId?.slug === selectedCategory);
    }
    if (sizeFilter !== 'ALL') {
      list = list.filter((p) =>
        p.variants.some((v) => {
          if (sizeFilter === 'POWDER') return v.unit === 'gm' || v.unit === 'kg';
          const ml = v.unit === 'litre' ? v.capacity * 1000 : v.unit === 'ml' ? v.capacity : 0;
          if (ml === 0) return false;
          if (sizeFilter === 'SMALL') return ml <= 100;
          if (sizeFilter === 'MEDIUM') return ml >= 200 && ml <= 500;
          if (sizeFilter === 'LARGE') return ml >= 1000;
          return true;
        })
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.modelCode.toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q) ||
          p.variants.some((v) => v.label.toLowerCase().includes(q))
      );
    }
    if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'name_desc') {
      list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    }
    return list;
  }, [prodData?.products, selectedCategory, sizeFilter, searchQuery, sortBy]);

  const getCapacityRange = (variants: ProductCardItem['variants']) => {
    if (!variants.length) return '';
    const uniqueLabels = Array.from(new Set(variants.map((v) => `${v.capacity} ${v.unit}`)));
    if (uniqueLabels.length === 1) return uniqueLabels[0];
    return `${uniqueLabels[uniqueLabels.length - 1]} – ${uniqueLabels[0]}`;
  };

  return (
    <div className="space-y-3.5">
      {/* Compact quick-access actions (3-col clean stacked on mobile, sleek row on laptop/desktop) */}
      <div className="grid grid-cols-3 lg:flex lg:items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          disabled={!lastOrder || repeatLastMutation.isPending}
          onClick={() => lastOrder && repeatLastMutation.mutate(lastOrder._id)}
          className="min-h-[52px] sm:min-h-[48px] px-2 sm:px-4 py-2 rounded-xl bg-[#F58220] hover:bg-[#df7214] text-white active:scale-[0.98] disabled:opacity-45 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 transition-all shadow-xs lg:shrink-0"
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span className="text-[11px] sm:text-sm font-bold leading-tight text-center">
            {lang === 'hi' ? 'पिछला ऑर्डर' : 'Repeat Last'}
            {lastOrder ? ` · ${lastOrder.totalQuantityPieces.toLocaleString('en-IN')} pcs` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowFrequent((v) => !v)}
          className={`min-h-[52px] sm:min-h-[48px] px-2 sm:px-4 py-2 rounded-xl border active:scale-[0.99] flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 transition-all lg:shrink-0 ${
            showFrequent ? 'bg-[#EDF5EF] border-[#287A38]' : 'bg-white border-[#E4E7EC] hover:border-[#287A38]'
          }`}
        >
          <Star className="w-4 h-4 text-[#F58220] shrink-0" />
          <span className="text-[11px] sm:text-sm font-bold text-[#17212B] leading-tight text-center">
            {lang === 'hi' ? 'पसंदीदा' : 'Frequent'}
          </span>
        </button>

        <Link
          to="/orders"
          className="min-h-[52px] sm:min-h-[48px] px-2 sm:px-4 py-2 rounded-xl bg-white border border-[#E4E7EC] hover:border-[#287A38] active:scale-[0.99] flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 transition-all lg:shrink-0"
        >
          <History className="w-4 h-4 text-[#17212B] shrink-0" />
          <span className="text-[11px] sm:text-sm font-bold text-[#17212B] leading-tight text-center">
            {lang === 'hi' ? 'मेरे ऑर्डर' : 'My Orders'}
          </span>
        </Link>
      </div>

      {/* Frequently Ordered quick drawer */}
      {showFrequent && (
        <div className="bg-white border border-[#287A38]/30 rounded-xl p-3 space-y-2">
          {!freqData?.frequentItems?.length ? (
            <p className="text-xs text-gray-500">{t.noOrdersYet}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {freqData.frequentItems.map((f, idx) => (
                <Link
                  key={idx}
                  to={`/products/${f.sampleItem.productSlug}`}
                  className="p-2 rounded-xl border border-[#E4E7EC] hover:border-[#287A38] bg-[#F7F8FA] flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                      <BottlePreview
                        productName={f.sampleItem.productName}
                        slug={f.sampleItem.productSlug}
                        bodyColour={f.sampleItem.bodyColour}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#17212B] truncate">{f.sampleItem.productName}</p>
                      <p className="text-xs text-gray-500 truncate">
                        {f.sampleItem.capacityLabel} · {f.sampleItem.bodyColour}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#EDF5EF] text-xs font-extrabold text-[#185A2A] shrink-0 tabular-nums">
                    {f.count}×
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Horizontally scrollable visual category tabs + size chips & sort */}
      <div className="space-y-2">
        {/* Category tabs + compact Filter toggle */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[42px] pl-2.5 pr-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#287A38] text-white border-[#287A38]'
                : 'bg-white text-[#17212B] border-[#E4E7EC] hover:bg-gray-50'
            }`}
          >
            <CategoryGraphic slug="all" active={selectedCategory === 'all'} />
            <span>{t.allProducts}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`min-h-[42px] pl-2.5 pr-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                selectedCategory === cat.slug
                  ? 'bg-[#287A38] text-white border-[#287A38]'
                  : 'bg-white text-[#17212B] border-[#E4E7EC] hover:bg-gray-50'
              }`}
            >
              <CategoryGraphic slug={cat.slug} active={selectedCategory === cat.slug} />
              <span>{lang === 'hi' && cat.nameHi ? cat.nameHi : cat.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`min-h-[42px] px-3 rounded-full text-xs font-bold whitespace-nowrap border inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              showFilters || sizeFilter !== 'ALL' || sortBy !== 'default'
                ? 'bg-[#EDF5EF] border-[#287A38] text-[#185A2A]'
                : 'bg-white border-[#E4E7EC] text-gray-700 hover:bg-gray-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'साइज़' : 'Size'}</span>
          </button>
        </div>

        {/* Expandable Size Filter Pills + Sort (hidden by default to keep screen simple) */}
        {(showFilters || sizeFilter !== 'ALL' || sortBy !== 'default') && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1">
              {[
                { key: 'ALL', label: lang === 'hi' ? 'सभी साइज़' : 'All Sizes' },
                { key: 'SMALL', label: '≤ 100 ml' },
                { key: 'MEDIUM', label: '250–500 ml' },
                { key: 'LARGE', label: '1 Ltr +' },
                { key: 'POWDER', label: lang === 'hi' ? 'पाउडर (gm / kg)' : 'Powder (gm/kg)' },
              ].map((sf) => (
                <button
                  key={sf.key}
                  type="button"
                  onClick={() => setSizeFilter(sf.key as typeof sizeFilter)}
                  className={`min-h-[36px] px-3 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                    sizeFilter === sf.key
                      ? 'bg-[#EDF5EF] border-[#287A38] text-[#185A2A]'
                      : 'bg-white border-[#E4E7EC] text-gray-600 hover:border-[#287A38]/50'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>

            <div className="shrink-0 flex items-center gap-2">
              {!isLoading && (
                <span className="hidden sm:inline text-xs font-semibold text-gray-500 tabular-nums">
                  {products.length} {lang === 'hi' ? 'उत्पाद' : 'items'}
                </span>
              )}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort products"
                className="min-h-[36px] px-2 rounded-lg border border-[#E4E7EC] bg-white text-xs font-semibold text-[#17212B]"
              >
                <option value="default">Sort</option>
                <option value="name_asc">A–Z</option>
                <option value="name_desc">Z–A</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Image-First Clean Product Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-2.5 sm:gap-3.5 lg:gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="bg-white border border-[#E4E7EC] rounded-2xl p-2.5 animate-pulse space-y-2">
              <div className="aspect-square rounded-xl bg-gray-200" />
              <div className="h-4 bg-gray-200 rounded w-3/4" />
              <div className="h-3 bg-gray-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-gray-600">
            {lang === 'hi' ? 'कोई उत्पाद नहीं मिला।' : 'No matching products found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSizeFilter('ALL');
              setCatalogueSearch('');
              if (searchParams.get('q')) navigate('/products', { replace: true });
            }}
            className="min-h-[40px] px-4 rounded-xl bg-[#287A38] text-white text-xs font-bold"
          >
            {lang === 'hi' ? 'सभी उत्पाद देखें' : 'Show All Products'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-2.5 sm:gap-3.5 lg:gap-4">
          {products.map((product) => (
            <Link
              key={product._id}
              to={`/products/${product.slug}`}
              onMouseEnter={() =>
                queryClient.prefetchQuery({
                  queryKey: ['product', product.slug],
                  queryFn: () => apiFetch(`/catalogue/products/${product.slug}`),
                  staleTime: 3 * 60 * 1000,
                })
              }
              onTouchStart={() =>
                queryClient.prefetchQuery({
                  queryKey: ['product', product.slug],
                  queryFn: () => apiFetch(`/catalogue/products/${product.slug}`),
                  staleTime: 3 * 60 * 1000,
                })
              }
              className="group bg-white border border-[#E4E7EC] hover:border-[#287A38] active:scale-[0.98] rounded-2xl p-2 sm:p-2.5 flex flex-col transition-all"
            >
              <div className="relative aspect-square w-full mb-2.5 overflow-hidden rounded-xl border border-[#E4E7EC] bg-[#EEF1F5]">
                <BottlePreview
                  imageUrl={product.images?.main}
                  productName={product.name}
                  slug={product.slug}
                  categorySlug={product.categoryId?.slug}
                  bodyColour={product.bodyColours?.[0] || 'White'}
                  groupMode={true}
                />
                {getCapacityRange(product.variants) && (
                  <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-[#E5F7E8]/95 border border-[#287A38]/20 text-[10px] sm:text-[11px] font-extrabold text-[#145323] shadow-xs tabular-nums">
                    {getCapacityRange(product.variants)}
                  </span>
                )}
                {product.restrictions?.madeToOrder && (
                  <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    On Order
                  </span>
                )}
                {product.restrictions?.outOfMpOnly && (
                  <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                    Out of M.P.
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <h3 className="text-sm sm:text-base font-extrabold text-[#17212B] group-hover:text-[#287A38] leading-snug line-clamp-1">
                  {product.name}
                </h3>
                {product.bodyColours?.length > 1 && (
                  <div className="flex items-center gap-1 shrink-0">
                    {product.bodyColours.map((col) => (
                      <span
                        key={col}
                        className="w-2.5 h-2.5 rounded-full border border-gray-300"
                        style={{ backgroundColor: COLOUR_DOT[col] || '#FFFFFF' }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-[#EDF5EF] group-hover:bg-[#287A38] text-[#185A2A] group-hover:text-white flex items-center justify-between text-xs font-extrabold transition-colors">
                <span>{lang === 'hi' ? 'ऑर्डर करें' : 'Order Now'}</span>
                <span aria-hidden="true">→</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
