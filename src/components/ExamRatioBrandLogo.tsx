import type { BrandSettings } from '../types/exam.ts';

interface ExamRatioBrandLogoProps {
  className?: string;
  size?: number;
  variant?: 'default' | 'inverted';
  primaryColor?: string;
}

/**
 * Clean geometric ExamRatio crest combining a precision check-mark chevron and compass apex.
 */
export function ExamRatioBrandLogo({
  className = '',
  size = 24,
  variant = 'default',
  primaryColor,
}: ExamRatioBrandLogoProps) {
  const strokePrimary = variant === 'inverted' ? '#FFFFFF' : primaryColor || '#1D4ED8';
  const accentFill = variant === 'inverted' ? '#93C5FD' : primaryColor || '#2563EB';
  const darkFill = variant === 'inverted' ? '#FFFFFF' : '#0F172A';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2.5"
        width="27"
        height="27"
        rx="7.5"
        stroke={strokePrimary}
        strokeWidth="2.2"
      />
      <path
        d="M9.5 22V10H18.5"
        stroke={darkFill}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 16H16.2"
        stroke={darkFill}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M16.5 16L21.5 22"
        stroke={accentFill}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="21.5" cy="10.5" r="2.2" fill={accentFill} />
    </svg>
  );
}

interface BrandLogoBadgeProps {
  branding?: BrandSettings | null;
  logoUrl?: string | null;
  appName?: string;
  primaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogoBadge({
  branding,
  logoUrl,
  appName,
  primaryColor,
  size = 'md',
  className = '',
}: BrandLogoBadgeProps) {
  const boxCls =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
      ? 'w-16 h-16 rounded-2xl'
      : 'w-11 h-11 rounded-2xl';
  const iconSize = size === 'sm' ? 22 : size === 'lg' ? 38 : 26;
  const customLogo = (logoUrl ?? branding?.logoUrl)?.trim();
  const resolvedName = (appName ?? branding?.appName)?.trim() || 'ExamRatio';
  const resolvedPrimary = primaryColor ?? branding?.primaryColor;

  if (customLogo) {
    return (
      <div
        className={`${boxCls} bg-white border border-white/40 flex items-center justify-center shrink-0 overflow-hidden shadow-xs ${className}`}
      >
        <img
          src={customLogo}
          alt={resolvedName}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${boxCls} bg-white text-[#1D4ED8] border border-blue-200/80 flex items-center justify-center shrink-0 overflow-hidden shadow-xs ${className}`}
    >
      <ExamRatioBrandLogo size={iconSize} variant="default" primaryColor={resolvedPrimary} />
    </div>
  );
}
