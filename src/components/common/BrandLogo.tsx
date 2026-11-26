import React from 'react';
import { Link } from 'react-router-dom';

export const BRAND_EMBLEM_URL = '/src/assets/images/brand_emblem_hub_1795614254238.jpg';

export function BrandLogo({
  to = '/',
  size = 'md',
  showIcon = true,
}: {
  to?: string;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-9 w-9 sm:h-10 sm:w-10' : 'h-7 w-7 sm:h-8 sm:w-8';
  const textSize =
    size === 'sm'
      ? 'text-xs sm:text-base'
      : size === 'lg'
        ? 'text-base sm:text-xl'
        : 'text-xs sm:text-lg';

  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1.5 sm:gap-2.5 min-w-0 max-w-full focus-visible:outline-2 focus-visible:outline-violet-500 rounded-md"
    >
      {showIcon && (
        <img
          src={BRAND_EMBLEM_URL}
          alt="Programmers Hub emblem"
          referrerPolicy="no-referrer"
          className={`${iconSize} rounded-lg object-cover border border-slate-200 dark:border-white/10 shrink-0`}
        />
      )}
      <span className={`${textSize} font-display font-bold tracking-tight text-slate-900 dark:text-white truncate`}>
        PROGRAMMERS HUB
      </span>
    </Link>
  );
}
