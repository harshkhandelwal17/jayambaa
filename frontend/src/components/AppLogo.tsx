import React from 'react';

export const AppLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-2 shrink-0">
    <svg viewBox="0 0 48 48" className="w-9 h-9 shrink-0" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#287A38" />
      <circle cx="18" cy="18" r="6.5" fill="#FFFFFF" />
      <circle cx="30" cy="18" r="6.5" fill="#F58220" />
      <circle cx="18" cy="30" r="6.5" fill="#52AE32" />
      <circle cx="30" cy="30" r="6.5" fill="#FFFFFF" />
      <text x="24" y="27" textAnchor="middle" fontSize="13" fontWeight="800" fill="#185A2A">
        a
      </text>
    </svg>
    {!compact && (
      <div className="leading-tight min-w-0">
        <span className="block text-sm sm:text-base font-bold text-[#185A2A] tracking-tight truncate">Amba Plastolite</span>
        <span className="block text-[10px] sm:text-[11px] text-gray-500 font-medium truncate">HDPE Bottles & Containers</span>
      </div>
    )}
  </div>
);
