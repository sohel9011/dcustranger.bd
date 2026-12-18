import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  online,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const initials = (name || 'D')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#20C997]/30 via-[#081C16] to-[#FF607A]/25 font-display font-semibold text-[#F4FFF9] ring-1 ring-white/15 overflow-hidden ${SIZE_MAP[size]} ${className}`}
    >
      {src && !imgError ? (
        <img
          src={src}
          alt={`${name} avatar`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initials || 'D'}</span>
      )}
      {online && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#20C997] ring-2 ring-[#061510]"
        />
      )}
    </div>
  );
};
