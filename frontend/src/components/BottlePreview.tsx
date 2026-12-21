import React from 'react';

interface BottlePreviewProps {
  imageUrl?: string;
  productName: string;
  slug?: string;
  categorySlug?: string;
  bodyColour?: string;
  capColourHex?: string;
  capRequired?: boolean;
  isTwinNeck?: boolean;
  secondaryCapHex?: string;
  groupMode?: boolean;
  className?: string;
}

const BODY_PALETTE: Record<
  string,
  { highlight: string; light: string; mid: string; shade: string; deep: string; stroke: string }
> = {
  White: {
    highlight: '#FFFFFF',
    light: '#F7F9FB',
    mid: '#E7ECF1',
    shade: '#C6D0DA',
    deep: '#A2B0BE',
    stroke: '#8E9EAD',
  },
  Black: {
    highlight: '#6D7682',
    light: '#3E444D',
    mid: '#20242A',
    shade: '#111418',
    deep: '#060709',
    stroke: '#2D333B',
  },
  Pearl: {
    highlight: '#FFFDF5',
    light: '#FAF4E4',
    mid: '#EAE0C8',
    shade: '#C8BC9E',
    deep: '#A59877',
    stroke: '#A39678',
  },
  Gold: {
    highlight: '#FDE8AA',
    light: '#F4C562',
    mid: '#D3942C',
    shade: '#9B6512',
    deep: '#734707',
    stroke: '#7D510D',
  },
  'Pearl/Colour': {
    highlight: '#FFFDF4',
    light: '#F8F2DF',
    mid: '#E4DAC0',
    shade: '#C2B698',
    deep: '#9E9274',
    stroke: '#A19476',
  },
  Natural: {
    highlight: '#FFFFFF',
    light: '#EFF5FA',
    mid: '#DCE6EE',
    shade: '#B9CEDD',
    deep: '#96B0C4',
    stroke: '#8AA4B8',
  },
};

function BottleCap3D({
  x,
  y,
  w,
  h,
  rx = 5,
  color,
  capGradId,
  ribCount = 5,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  color: string;
  capGradId: string;
  ribCount?: number;
}) {
  const step = (w - 10) / Math.max(1, ribCount);
  return (
    <g>
      <rect x={x + 2} y={y + h - 1} width={w - 4} height={4.5} rx={2} fill="#000000" fillOpacity={0.28} />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={rx}
        fill={color}
        stroke="#0F172A"
        strokeOpacity={0.28}
        strokeWidth={1.3}
      />
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={`url(#${capGradId})`} />
      <line
        x1={x + 4}
        y1={y + 2.2}
        x2={x + w - 4}
        y2={y + 2.2}
        stroke="#FFFFFF"
        strokeOpacity={0.5}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <rect
        x={x + w * 0.16}
        y={y + 3}
        width={Math.max(4, w * 0.12)}
        height={h - 6}
        rx={2}
        fill="#FFFFFF"
        fillOpacity={0.28}
      />
      {Array.from({ length: ribCount }).map((_, idx) => {
        const lx = x + 6 + idx * step;
        return (
          <line
            key={idx}
            x1={lx}
            y1={y + 4}
            x2={lx}
            y2={y + h - 4}
            stroke="#0F172A"
            strokeOpacity={0.18}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function UncappedThreads3D({
  x,
  y,
  w,
  h,
  body,
  gradId,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  body: { shade: string; stroke: string };
  gradId: string;
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={3} fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth={1.5} />
      <ellipse cx={x + w / 2} cy={y + 1.5} rx={w * 0.42} ry={2.5} fill={body.shade} stroke={body.stroke} strokeWidth={1} />
      <line x1={x + 1} y1={y + h * 0.42} x2={x + w - 1} y2={y + h * 0.47} stroke={body.stroke} strokeWidth={1.4} />
      <line x1={x + 1} y1={y + h * 0.72} x2={x + w - 1} y2={y + h * 0.77} stroke={body.stroke} strokeWidth={1.4} />
    </g>
  );
}

function BottleSilhouette({
  shapeKey,
  categorySlug,
  body,
  capColourHex,
  capRequired,
  isTwinNeck,
  secondaryCapHex,
  uid,
}: {
  shapeKey: string;
  categorySlug: string;
  body: { highlight: string; light: string; mid: string; shade: string; deep: string; stroke: string };
  capColourHex: string;
  capRequired: boolean;
  isTwinNeck: boolean;
  secondaryCapHex?: string;
  uid: string;
}) {
  const gradId = `grad-${uid}`;
  const glossId = `gloss-${uid}`;
  const capGradId = `cap3d-${uid}`;

  const isBox =
    categorySlug === 'powder-boxes' ||
    shapeKey.includes('box') ||
    shapeKey.includes('ema') ||
    shapeKey.includes('nutra') ||
    shapeKey.includes('flora') ||
    shapeKey.includes('humic') ||
    shapeKey.includes('mercury');
  const isJerry = shapeKey.includes('mozo');
  const isSquare =
    shapeKey.includes('square') || shapeKey.includes('greta') || shapeKey.includes('nova') || shapeKey.includes('octa');
  const isRibbed =
    shapeKey.includes('double line') ||
    shapeKey.includes('double-line') ||
    shapeKey.includes('three line') ||
    shapeKey.includes('three-line') ||
    shapeKey.includes('pari');
  const isStar = shapeKey.includes('star') || shapeKey.includes('briyo');
  const isEmaGold = shapeKey.includes('ema') || shapeKey.includes('gold');
  const isHumic = shapeKey.includes('humic');
  const isBufro = shapeKey.includes('bufro');
  const isVita = shapeKey.includes('vita') || shapeKey.includes('single neck') || shapeKey.includes('single-neck');
  const isHorizon =
    shapeKey.includes('horizon') ||
    shapeKey.includes('speedo') ||
    shapeKey.includes('cora dom') ||
    shapeKey.includes('cora-dom');
  const isDibby =
    shapeKey.includes('start') || shapeKey.includes('met') || shapeKey.includes('proton') || shapeKey.includes('nutron');
  const twin = isTwinNeck || shapeKey.includes('twin neck') || shapeKey.includes('twin-neck');

  if (isJerry) {
    return (
      <g>
        <ellipse cx="97" cy="186" rx="56" ry="6.5" fill="#051B0D" fillOpacity="0.48" />
        <path
          d="M42,58 L84,58 L94,40 L142,40 C152,40 158,48 158,58 L158,172 C158,181 151,186 142,186 L50,186 C41,186 36,180 36,172 L36,72 C36,64 38,58 42,58 Z"
          fill={`url(#${gradId})`}
          stroke={body.stroke}
          strokeWidth="1.6"
        />
        <rect x="42" y="70" width="12" height="102" rx="6" fill={`url(#${glossId})`} />
        <rect x="108" y="58" width="28" height="38" rx="9" fill="#D5DCE3" stroke={body.stroke} strokeWidth="1.8" />
        <rect x="48" y="102" width="96" height="60" rx="6" fill="none" stroke={body.stroke} strokeOpacity="0.45" strokeWidth="1.4" />
        {capRequired ? (
          <BottleCap3D x={47} y={32} w={39} h={24} rx={5} color={capColourHex} capGradId={capGradId} ribCount={4} />
        ) : (
          <UncappedThreads3D x={51} y={42} w={31} h={16} body={body} gradId={gradId} />
        )}
      </g>
    );
  }

  if (twin) {
    return (
      <g>
        <ellipse cx="100" cy="186" rx="58" ry="6.5" fill="#051B0D" fillOpacity="0.48" />
        <rect x="38" y="66" width="124" height="120" rx="16" fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth="1.6" />
        <rect x="46" y="76" width="14" height="98" rx="7" fill={`url(#${glossId})`} />
        <rect x="52" y="48" width="32" height="22" rx="4" fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth="1.6" />
        <rect x="116" y="42" width="32" height="28" rx="4" fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth="1.6" />
        {capRequired ? (
          <>
            <BottleCap3D x={49} y={27} w={38} h={21} rx={5} color={capColourHex} capGradId={capGradId} ribCount={4} />
            <BottleCap3D
              x={113}
              y={21}
              w={38}
              h={21}
              rx={5}
              color={secondaryCapHex || capColourHex}
              capGradId={capGradId}
              ribCount={4}
            />
          </>
        ) : (
          <>
            <UncappedThreads3D x={54} y={34} w={28} h={14} body={body} gradId={gradId} />
            <UncappedThreads3D x={118} y={28} w={28} h={14} body={body} gradId={gradId} />
          </>
        )}
      </g>
    );
  }

  if (isBox) {
    const domeFill = isEmaGold && capColourHex === '#287A38' ? '#F15A18' : capColourHex;
    return (
      <g>
        <ellipse cx="100" cy="186" rx="54" ry="6.5" fill="#051B0D" fillOpacity="0.48" />
        <rect x="44" y="62" width="112" height="124" rx="12" fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth="1.6" />
        {isEmaGold && (
          <path d="M44,162 L156,162 L156,174 C156,181 151,186 144,186 L56,186 C49,186 44,181 44,174 Z" fill={domeFill} fillOpacity="0.88" />
        )}
        {isHumic && (
          <g>
            <line x1="44" y1="86" x2="156" y2="86" stroke={body.stroke} strokeWidth="2.2" strokeOpacity="0.45" />
            <line x1="44" y1="95" x2="156" y2="95" stroke={body.stroke} strokeWidth="1.6" strokeOpacity="0.35" />
          </g>
        )}
        <rect x="52" y="74" width="14" height="96" rx="7" fill={`url(#${glossId})`} />
        <line x1="44" y1="80" x2="156" y2="80" stroke={body.stroke} strokeOpacity="0.42" strokeWidth="1.4" />
        {capRequired ? (
          <g>
            <path
              d="M42,58 C42,35 58,27 100,27 C142,27 158,35 158,58 L158,70 L42,70 Z"
              fill={domeFill}
              stroke="#0F172A"
              strokeOpacity={0.25}
              strokeWidth={1.3}
            />
            <path d="M42,58 C42,35 58,27 100,27 C142,27 158,35 158,58 L158,70 L42,70 Z" fill={`url(#${capGradId})`} />
            <ellipse cx="82" cy="40" rx="24" ry="5.5" fill="#FFFFFF" fillOpacity="0.3" />
            <line x1="42" y1="62" x2="158" y2="62" stroke="#000000" strokeOpacity={0.2} strokeWidth={2} />
          </g>
        ) : (
          <UncappedThreads3D x={54} y={48} w={92} h={14} body={body} gradId={gradId} />
        )}
      </g>
    );
  }

  if (isVita) {
    return (
      <g>
        <ellipse cx="100" cy="186" rx="52" ry="6.5" fill="#051B0D" fillOpacity="0.48" />
        <path
          d="M46,82 L72,48 L112,48 L154,90 L154,176 C154,183 148,186 140,186 L60,186 C52,186 46,183 46,176 Z"
          fill={`url(#${gradId})`}
          stroke={body.stroke}
          strokeWidth="1.6"
        />
        <path d="M56,88 L76,58 L84,58 L68,90 L68,174 L56,174 Z" fill={`url(#${glossId})`} />
        {capRequired ? (
          <BottleCap3D x={71} y={26} w={42} h={22} rx={5} color={capColourHex} capGradId={capGradId} ribCount={4} />
        ) : (
          <UncappedThreads3D x={75} y={34} w={34} h={14} body={body} gradId={gradId} />
        )}
      </g>
    );
  }

  if (isDibby) {
    return (
      <g>
        <ellipse cx="100" cy="185" rx="46" ry="6" fill="#051B0D" fillOpacity="0.48" />
        <rect x="54" y="82" width="92" height="102" rx="16" fill={`url(#${gradId})`} stroke={body.stroke} strokeWidth="1.6" />
        <rect x="62" y="92" width="12" height="80" rx="6" fill={`url(#${glossId})`} />
        {capRequired ? (
          <BottleCap3D x={63} y={56} w={74} h={28} rx={7} color={capColourHex} capGradId={capGradId} ribCount={7} />
        ) : (
          <UncappedThreads3D x={69} y={67} w={62} h={15} body={body} gradId={gradId} />
        )}
      </g>
    );
  }

  return (
    <g>
      <ellipse cx="100" cy="186" rx="52" ry="6.5" fill="#051B0D" fillOpacity="0.48" />
      <path
        d={
          isSquare
            ? 'M48,68 L70,48 L130,48 L152,68 L152,176 C152,183 147,186 140,186 L60,186 C53,186 48,183 48,176 Z'
            : isHorizon
            ? 'M48,90 C50,68 72,56 76,44 L124,44 C128,56 150,68 152,90 L152,176 C152,183 146,186 138,186 L62,186 C54,186 48,183 48,176 Z'
            : 'M48,74 C48,54 68,48 74,46 L126,46 C132,48 152,54 152,74 L152,174 C152,182 145,186 136,186 L64,186 C55,186 48,182 48,174 Z'
        }
        fill={`url(#${gradId})`}
        stroke={body.stroke}
        strokeWidth="1.6"
      />
      <rect x="57" y="70" width="14" height="104" rx="7" fill={`url(#${glossId})`} />
      <line x1="147" y1="78" x2="147" y2="170" stroke={body.highlight} strokeOpacity="0.42" strokeWidth="2.5" strokeLinecap="round" />

      {isRibbed && (
        <g>
          <line x1="50" y1="80" x2="150" y2="80" stroke={body.deep} strokeWidth="2.2" strokeOpacity="0.52" />
          <line x1="50" y1="82" x2="150" y2="82" stroke={body.highlight} strokeWidth="1.2" strokeOpacity="0.6" />
          <line x1="50" y1="94" x2="150" y2="94" stroke={body.deep} strokeWidth="2.2" strokeOpacity="0.52" />
          <line x1="50" y1="96" x2="150" y2="96" stroke={body.highlight} strokeWidth="1.2" strokeOpacity="0.6" />
          <line x1="50" y1="168" x2="150" y2="168" stroke={body.deep} strokeWidth="2" strokeOpacity="0.48" />
        </g>
      )}

      {isStar && (
        <g fill={body.deep} fillOpacity="0.35">
          {[68, 78, 88].map((rx) =>
            [62, 70, 78].map((ry) => <circle key={`${rx}-${ry}`} cx={rx} cy={ry} r="2.2" />)
          )}
          {[112, 122, 132].map((rx) =>
            [62, 70, 78].map((ry) => <circle key={`${rx}-${ry}`} cx={rx} cy={ry} r="2.2" />)
          )}
        </g>
      )}

      {!capRequired && <UncappedThreads3D x={78} y={31} w={44} h={15} body={body} gradId={gradId} />}
      {capRequired && isBufro ? (
        <g>
          <path
            d="M66,66 L76,20 C78,14 122,14 124,20 L134,66 Z"
            fill={capColourHex}
            stroke="#0F172A"
            strokeOpacity={0.28}
            strokeWidth={1.3}
          />
          <path d="M66,66 L76,20 C78,14 122,14 124,20 L134,66 Z" fill={`url(#${capGradId})`} />
        </g>
      ) : (
        capRequired && <BottleCap3D x={71} y={21} w={58} h={26} rx={6} color={capColourHex} capGradId={capGradId} ribCount={5} />
      )}
    </g>
  );
}

function StudioPedestal({ uid, wide = false }: { uid: string; wide?: boolean }) {
  const cx = wide ? 130 : 100;
  const rx = wide ? 112 : 76;
  const x1 = cx - rx;
  const x2 = cx + rx;
  return (
    <g>
      <defs>
        <linearGradient id={`pod-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#082813" />
          <stop offset="28%" stopColor="#1B6635" />
          <stop offset="68%" stopColor="#104923" />
          <stop offset="100%" stopColor="#061D0D" />
        </linearGradient>
      </defs>
      {/* Ambient studio floor shadow */}
      <ellipse cx={cx} cy={205} rx={rx * 1.04} ry={11} fill="#1E293B" fillOpacity="0.22" />
      {/* Cylindrical pedestal side wall */}
      <path
        d={`M${x1},184 L${x1},200 A${rx},13 0 0,0 ${x2},200 L${x2},184 Z`}
        fill={`url(#pod-${uid})`}
      />
      {/* Pedestal top surface */}
      <ellipse cx={cx} cy={184} rx={rx} ry={12.5} fill="#1D6E39" stroke="#369A58" strokeOpacity="0.45" strokeWidth="1.2" />
    </g>
  );
}

export const BottlePreview: React.FC<BottlePreviewProps> = ({
  imageUrl,
  productName,
  slug = '',
  categorySlug = '',
  bodyColour = 'White',
  capColourHex = '#287A38',
  capRequired = true,
  isTwinNeck = false,
  secondaryCapHex,
  groupMode = false,
  className = 'w-full h-full',
}) => {
  const reactUid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative flex items-center justify-center bg-[#F3F5F8] rounded-xl overflow-hidden ${className}`}>
        <img
          src={imageUrl}
          alt={productName}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const body = BODY_PALETTE[bodyColour] || BODY_PALETTE.White;
  const shapeKey = `${slug} ${productName}`.toLowerCase();
  const uid = `bp-${reactUid}`;

  return (
    <div
      className={`relative flex items-center justify-center bg-[radial-gradient(ellipse_at_50%_30%,#F6F8FA_0%,#E5E9EE_60%,#D3D9E0_100%)] rounded-xl overflow-hidden ${className}`}
    >
      {groupMode ? (
        <svg viewBox="0 0 260 218" className="relative z-10 w-[95%] h-[95%]" aria-label={productName}>
          <defs>
            <linearGradient id={`grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={body.mid} />
              <stop offset="22%" stopColor={body.highlight} />
              <stop offset="48%" stopColor={body.light} />
              <stop offset="80%" stopColor={body.shade} />
              <stop offset="100%" stopColor={body.deep} />
            </linearGradient>
            <linearGradient id={`gloss-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
              <stop offset="70%" stopColor="#FFFFFF" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`cap3d-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.16" />
              <stop offset="26%" stopColor="#FFFFFF" stopOpacity="0.34" />
              <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.02" />
              <stop offset="86%" stopColor="#000000" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
            </linearGradient>
          </defs>
          <StudioPedestal uid={uid} wide={true} />
          <g transform="translate(0, 12) scale(0.9)">
            <BottleSilhouette
              shapeKey={shapeKey}
              categorySlug={categorySlug}
              body={body}
              capColourHex="#F4F6F8"
              capRequired={capRequired}
              isTwinNeck={isTwinNeck}
              secondaryCapHex={secondaryCapHex}
              uid={uid}
            />
          </g>
          <g transform="translate(92, 46) scale(0.72)">
            <BottleSilhouette
              shapeKey={shapeKey}
              categorySlug={categorySlug}
              body={body}
              capColourHex="#153E7E"
              capRequired={capRequired}
              isTwinNeck={isTwinNeck}
              secondaryCapHex={secondaryCapHex}
              uid={uid}
            />
          </g>
          <g transform="translate(166, 82) scale(0.52)">
            <BottleSilhouette
              shapeKey={shapeKey}
              categorySlug={categorySlug}
              body={body}
              capColourHex="#49B649"
              capRequired={capRequired}
              isTwinNeck={isTwinNeck}
              secondaryCapHex={secondaryCapHex}
              uid={uid}
            />
          </g>
          <g transform="translate(76, 110) scale(0.38)">
            <BottleSilhouette
              shapeKey={shapeKey}
              categorySlug={categorySlug}
              body={body}
              capColourHex="#D92D20"
              capRequired={capRequired}
              isTwinNeck={isTwinNeck}
              secondaryCapHex={secondaryCapHex}
              uid={uid}
            />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 200 220" className="relative z-10 w-[92%] h-[92%]" aria-label={productName}>
          <defs>
            <linearGradient id={`grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={body.mid} />
              <stop offset="22%" stopColor={body.highlight} />
              <stop offset="48%" stopColor={body.light} />
              <stop offset="80%" stopColor={body.shade} />
              <stop offset="100%" stopColor={body.deep} />
            </linearGradient>
            <linearGradient id={`gloss-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
              <stop offset="70%" stopColor="#FFFFFF" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`cap3d-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.16" />
              <stop offset="26%" stopColor="#FFFFFF" stopOpacity="0.34" />
              <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0.02" />
              <stop offset="86%" stopColor="#000000" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
            </linearGradient>
          </defs>
          <StudioPedestal uid={uid} />
          <BottleSilhouette
            shapeKey={shapeKey}
            categorySlug={categorySlug}
            body={body}
            capColourHex={capColourHex}
            capRequired={capRequired}
            isTwinNeck={isTwinNeck}
            secondaryCapHex={secondaryCapHex}
            uid={uid}
          />
        </svg>
      )}
    </div>
  );
};

export const CapSwatchPhoto: React.FC<{
  imageUrl?: string;
  name: string;
  hex: string;
  className?: string;
}> = ({ imageUrl, name, hex, className = 'w-12 h-12' }) => {
  const swatchUid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  if (imageUrl) {
    return <img src={imageUrl} alt={name} decoding="async" className={`object-contain rounded-lg ${className}`} />;
  }
  const gradId = `swatch-${swatchUid}`;
  return (
    <svg viewBox="0 0 64 64" className={`drop-shadow-sm ${className}`} aria-label={name}>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.22" />
          <stop offset="30%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="65%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.34" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="52" rx="23" ry="6" fill="#0F172A" fillOpacity="0.22" />
      <path
        d="M11,26 L53,26 L53,43 C53,48 44,52 32,52 C20,52 11,48 11,43 Z"
        fill={hex}
        stroke="#0F172A"
        strokeOpacity="0.26"
        strokeWidth="1.4"
      />
      <path d="M11,26 L53,26 L53,43 C53,48 44,52 32,52 C20,52 11,48 11,43 Z" fill={`url(#${gradId})`} />
      {[17, 23, 29, 35, 41, 47].map((kx) => (
        <line key={kx} x1={kx} y1={34} x2={kx} y2={49} stroke="#0F172A" strokeOpacity="0.2" strokeWidth="1.4" strokeLinecap="round" />
      ))}
      <ellipse cx="32" cy="26" rx="21" ry="11" fill={hex} stroke="#0F172A" strokeOpacity="0.24" strokeWidth="1.3" />
      <ellipse cx="32" cy="25.5" rx="18" ry="8.8" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.2" />
      <ellipse cx="26" cy="23" rx="8" ry="3.2" fill="#FFFFFF" fillOpacity="0.34" />
    </svg>
  );
};

export const AccessoryIcon: React.FC<{ code: string; imageUrl?: string }> = ({ code, imageUrl }) => {
  const accUid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  if (imageUrl) {
    return <img src={imageUrl} alt={code} decoding="async" className="w-11 h-11 object-contain rounded-lg" />;
  }
  const c = code.toUpperCase();
  const measGradId = `acc-meas-${accUid}`;
  if (c.includes('MEASUREMENT')) {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
        <defs>
          <linearGradient id={measGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.7" />
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.75" />
          </linearGradient>
        </defs>
        <ellipse cx="24" cy="36.5" rx="9" ry="2.8" fill="#64748B" fillOpacity="0.25" />
        <path d="M12,13 L36,13 L33,36 C33,37.5 15,37.5 15,36 Z" fill={`url(#${measGradId})`} stroke="#475569" strokeWidth="1.7" />
        <ellipse cx="24" cy="13" rx="12" ry="3.5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
        <line x1="18" y1="20" x2="26" y2="20" stroke="#334155" strokeWidth="1.4" />
        <line x1="18" y1="26" x2="24" y2="26" stroke="#334155" strokeWidth="1.4" />
      </svg>
    );
  }
  if (c.includes('SPOON')) {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
        <ellipse cx="16" cy="25" rx="9" ry="6.5" fill="#E2E8F0" stroke="#475569" strokeWidth="1.8" />
        <ellipse cx="16" cy="24" rx="6" ry="3.8" fill="#FFFFFF" />
        <rect x="24" y="22.5" width="18" height="4.5" rx="2.2" fill="#F8FAFC" stroke="#475569" strokeWidth="1.7" />
      </svg>
    );
  }
  if (c.includes('DOM')) {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
        <ellipse cx="24" cy="34" rx="14" ry="4" fill="#9A3412" fillOpacity="0.25" />
        <path d="M10,32 C10,17 16,12 24,12 C32,12 38,17 38,32 Z" fill="#F58220" stroke="#9A3412" strokeWidth="1.7" />
        <ellipse cx="20" cy="19" rx="5" ry="2.2" fill="#FFFFFF" fillOpacity="0.4" />
      </svg>
    );
  }
  if (c.includes('FOIL') || c.includes('SEAL') || c.includes('WAD')) {
    return (
      <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
        <ellipse cx="24" cy="27" rx="15" ry="8.5" fill="#94A3B8" fillOpacity="0.3" />
        <ellipse cx="24" cy="24" rx="15" ry="8.5" fill={c.includes('WAD') ? '#FFFFFF' : '#E2E8F0'} stroke="#475569" strokeWidth="1.7" />
        <ellipse cx="24" cy="23.5" rx="11" ry="5.5" fill="none" stroke={c.includes('WAD') ? '#94A3B8' : '#FFFFFF'} strokeWidth="1.3" />
        {!c.includes('WAD') && <path d="M35,19 L41,15 L40,21 Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0 drop-shadow-xs" aria-hidden="true">
      <ellipse cx="24" cy="30" rx="12" ry="6" fill="#94A3B8" fillOpacity="0.25" />
      <path d="M14,20 L34,20 L32,31 C32,34 16,34 16,31 Z" fill="#F8FAFC" stroke="#475569" strokeWidth="1.7" />
      <ellipse cx="24" cy="19.5" rx="13.5" ry="5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.7" />
      <ellipse cx="24" cy="19.5" rx="7" ry="2.5" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.1" />
    </svg>
  );
};

export const CategoryGraphic: React.FC<{ slug: string; active?: boolean }> = ({ slug, active = false }) => {
  const stroke = active ? '#FFFFFF' : '#185A2A';
  const fill = active ? 'rgba(255,255,255,0.28)' : '#DCEFE1';
  const accent = active ? '#FCD34D' : '#F58220';

  if (slug === 'powder-boxes') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M8,13 C8,8 24,8 24,13 Z" fill={accent} stroke={stroke} strokeWidth="1.6" />
        <rect x="8" y="13" width="16" height="14" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }
  if (slug === 'large-containers') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="8" y="5" width="5" height="4" rx="1" fill={accent} stroke={stroke} strokeWidth="1.4" />
        <path d="M6,10 L14,10 L16,7 L24,7 C26,7 27,8.5 27,11 L27,26 C27,27 25.5,28 24,28 L8,28 C6.5,28 5,27 5,25.5 L5,12 C5,10.5 5.5,10 6,10 Z" fill={fill} stroke={stroke} strokeWidth="1.6" />
        <rect x="18" y="11" width="5" height="6" rx="1.5" fill={active ? '#287A38' : '#FFFFFF'} stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }
  if (slug === 'single-and-twin-neck-bottles') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="8" y="6" width="5" height="4" rx="1" fill={accent} stroke={stroke} strokeWidth="1.3" />
        <rect x="19" y="5" width="5" height="4" rx="1" fill={accent} stroke={stroke} strokeWidth="1.3" />
        <rect x="6" y="11" width="20" height="16" rx="3.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }
  if (slug === 'small-bottles-and-dibbies') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="10" y="9" width="12" height="5" rx="1.5" fill={accent} stroke={stroke} strokeWidth="1.4" />
        <rect x="8" y="14" width="16" height="13" rx="3" fill={fill} stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }
  if (slug === 'all') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
        <rect x="5" y="5" width="9" height="9" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
        <rect x="18" y="5" width="9" height="9" rx="2" fill={accent} stroke={stroke} strokeWidth="1.6" />
        <rect x="5" y="18" width="9" height="9" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
        <rect x="18" y="18" width="9" height="9" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect x="12" y="4" width="8" height="4.5" rx="1.2" fill={accent} stroke={stroke} strokeWidth="1.4" />
      <path d="M9,13 C9,10 12,9 16,9 C20,9 23,10 23,13 L23,26 C23,27 22,28 20.5,28 L11.5,28 C10,28 9,27 9,26 Z" fill={fill} stroke={stroke} strokeWidth="1.6" />
    </svg>
  );
};

export const CapacityScaleGraphic: React.FC<{
  capacity: number;
  unit: 'ml' | 'litre' | 'gm' | 'kg';
  selected?: boolean;
}> = ({ capacity, unit, selected = false }) => {
  const equivMl = unit === 'litre' || unit === 'kg' ? capacity * 1000 : capacity;
  const isBox = unit === 'gm' || unit === 'kg';
  const ratio = Math.min(1, Math.max(0.32, Math.log10(Math.max(25, equivMl)) / Math.log10(5000)));
  const h = Math.round(14 + ratio * 18); // 14..32
  const w = isBox ? Math.round(14 + ratio * 10) : Math.round(10 + ratio * 8);
  const stroke = selected ? '#FFFFFF' : '#185A2A';
  const bodyFill = selected ? 'rgba(255,255,255,0.28)' : '#E5F5E9';
  const capFill = selected ? '#FCD34D' : '#F58220';

  if (equivMl >= 4000 && !isBox) {
    return (
      <svg viewBox="0 0 36 38" className="w-8 h-9 shrink-0" aria-hidden="true">
        <rect x="8" y="4" width="7" height="5" rx="1.5" fill={capFill} stroke={stroke} strokeWidth="1.4" />
        <path d="M6,10 L17,10 L20,7 L29,7 C31,7 32,9 32,12 L32,33 C32,35 30,36 28,36 L8,36 C6,36 4,35 4,33 L4,13 C4,11 5,10 6,10 Z" fill={bodyFill} stroke={stroke} strokeWidth="1.6" />
        <rect x="21" y="12" width="6" height="8" rx="2" fill={selected ? '#287A38' : '#FFFFFF'} stroke={stroke} strokeWidth="1.3" />
      </svg>
    );
  }

  const topY = 36 - h;
  const leftX = (36 - w) / 2;
  return (
    <svg viewBox="0 0 36 38" className="w-8 h-9 shrink-0" aria-hidden="true">
      <rect x={18 - w * 0.28} y={Math.max(2, topY - 4.5)} width={w * 0.56} height={5} rx="1.4" fill={capFill} stroke={stroke} strokeWidth="1.3" />
      <rect x={leftX} y={topY} width={w} height={h} rx={isBox ? 3 : 4} fill={bodyFill} stroke={stroke} strokeWidth="1.6" />
      <line x1={leftX + 2.5} y1={topY + 4} x2={leftX + 2.5} y2={topY + h - 4} stroke="#FFFFFF" strokeOpacity={selected ? 0.55 : 0.85} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

export const CapOptionGraphic: React.FC<{ withCap: boolean; capHex?: string; active?: boolean }> = ({
  withCap,
  capHex = '#F58220',
  active = false,
}) => {
  const stroke = active ? '#185A2A' : '#475569';
  return (
    <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
      <path d="M10,40 L10,29 C10,24 15,21 17,19 L27,19 C29,21 34,24 34,29 L34,40 Z" fill="#F1F5F9" stroke={stroke} strokeWidth="1.6" />
      {withCap ? (
        <g>
          <rect x="13" y="8" width="18" height="11" rx="3" fill={capHex} stroke="#0F172A" strokeOpacity="0.28" strokeWidth="1.4" />
          <line x1="17" y1="11" x2="17" y2="17" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="22" y1="11" x2="22" y2="17" stroke="#0F172A" strokeOpacity="0.2" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="27" y1="11" x2="27" y2="17" stroke="#0F172A" strokeOpacity="0.2" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <rect x="16" y="10" width="12" height="9" rx="1.5" fill="#E2E8F0" stroke={stroke} strokeWidth="1.4" />
          <line x1="16" y1="13" x2="28" y2="14.5" stroke={stroke} strokeWidth="1.3" />
          <line x1="16" y1="16.5" x2="28" y2="18" stroke={stroke} strokeWidth="1.3" />
          <circle cx="34" cy="11" r="6" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.4" />
          <line x1="30.5" y1="14.5" x2="37.5" y2="7.5" stroke="#DC2626" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

export const PackCartonGraphic: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M5,10 L16,5 L27,10 L27,23 L16,28 L5,23 Z" fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M5,10 L16,15 L27,10" fill="none" stroke="#92400E" strokeWidth="1.4" />
    <line x1="16" y1="15" x2="16" y2="28" stroke="#92400E" strokeWidth="1.4" />
    <path d="M10.5,7.5 L21.5,12.5" stroke="#F58220" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
