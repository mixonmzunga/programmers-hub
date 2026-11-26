import React from 'react';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

export function Avatar({ name, src, size = 'md', isOnline }: AvatarProps) {
  const initials = (name || 'PH')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]}`}>
      {src ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="h-full w-full rounded-full object-cover border border-slate-200 dark:border-white/10"
        />
      ) : (
        <div className="h-full w-full rounded-full bg-gradient-to-br from-violet-600/90 to-blue-600/90 text-white font-display font-semibold flex items-center justify-center border border-white/10">
          {initials}
        </div>
      )}
      {isOnline && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111520]"
        />
      )}
    </div>
  );
}
