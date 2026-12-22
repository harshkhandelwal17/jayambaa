import React from 'react';

export const AppLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center shrink-0">
    <img
      src="/logo.png"
      alt="Amba Plastolite"
      className={compact ? 'h-8 w-auto max-w-[130px] object-contain' : 'h-9 sm:h-10 w-auto max-w-[180px] object-contain'}
    />
  </div>
);
