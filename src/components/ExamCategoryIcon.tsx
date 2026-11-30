import { useState } from 'react';
import type { ExamBoardGroup, ExamGroup } from '../types/exam.ts';

export type ResolvedExamIconKind =
  | 'ssc'
  | 'railway'
  | 'ntpc'
  | 'group_d'
  | 'rpf'
  | 'banking'
  | 'upsc'
  | 'police'
  | 'upsssc'
  | 'bpsc'
  | 'other';

export function resolveExamIconKind(input?: {
  slug?: string;
  examCode?: string;
  name?: string;
  board?: ExamBoardGroup | ExamGroup | string;
}): ResolvedExamIconKind {
  const haystack = `${input?.slug || ''} ${input?.examCode || ''} ${input?.name || ''} ${input?.board || ''}`.toLowerCase();
  if (haystack.includes('upsc') || haystack.includes('civil service') || haystack.includes('ias') || haystack.includes('cds') || haystack.includes('nda')) {
    return 'upsc';
  }
  if (haystack.includes('upsssc') || haystack.includes('lekhpal') || haystack.includes('vdo') || haystack.includes('pet')) {
    return 'upsssc';
  }
  if (haystack.includes('bpsc') || haystack.includes('bihar psc') || haystack.includes('biharpcs')) {
    return 'bpsc';
  }
  if (haystack.includes('rpf')) {
    return 'rpf';
  }
  if (haystack.includes('ntpc')) {
    return 'ntpc';
  }
  if (haystack.includes('group d') || haystack.includes('group_d') || haystack.includes('group-d')) {
    return 'group_d';
  }
  if (
    haystack.includes('police') ||
    haystack.includes('bihar_si') ||
    haystack.includes('bihar-si') ||
    haystack.includes('daroga') ||
    haystack.includes('constable') && !haystack.includes('ssc')
  ) {
    return 'police';
  }
  if (
    haystack.includes('bank') ||
    haystack.includes('ibps') ||
    haystack.includes('sbi') ||
    haystack.includes('rbi')
  ) {
    return 'banking';
  }
  if (
    haystack.includes('rrb') ||
    haystack.includes('railway') ||
    haystack.includes('alp') ||
    haystack.includes('technician')
  ) {
    return 'railway';
  }
  if (haystack.includes('ssc')) {
    return 'ssc';
  }
  return 'other';
}

interface ExamCategoryIconProps {
  kind?: ResolvedExamIconKind;
  slug?: string;
  examCode?: string;
  name?: string;
  board?: ExamBoardGroup | ExamGroup | string;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const BADGE_STYLES: Record<
  ResolvedExamIconKind,
  { bg: string; border: string; text: string; label: string }
> = {
  ssc: {
    bg: 'bg-[#F8FAFF] dark:bg-slate-900',
    border: 'border-[#1E3A8A]/45',
    text: 'text-[#1E3A8A] dark:text-blue-300',
    label: 'Staff Selection Commission · SSC',
  },
  railway: {
    bg: 'bg-[#FFFDF8] dark:bg-slate-900',
    border: 'border-[#B91C1C]/45',
    text: 'text-[#B91C1C]',
    label: 'Indian Railways · RRB',
  },
  ntpc: {
    bg: 'bg-[#F8FAFF] dark:bg-slate-900',
    border: 'border-[#1D4ED8]/45',
    text: 'text-[#1D4ED8]',
    label: 'RRB NTPC',
  },
  group_d: {
    bg: 'bg-[#FFFDF8] dark:bg-slate-900',
    border: 'border-[#C2410C]/45',
    text: 'text-[#C2410C]',
    label: 'RRB Group D',
  },
  rpf: {
    bg: 'bg-[#F8FAFF] dark:bg-slate-900',
    border: 'border-[#0F2557]/45',
    text: 'text-[#0F2557]',
    label: 'Railway Protection Force · RPF',
  },
  banking: {
    bg: 'bg-[#F5F3FF] dark:bg-slate-900',
    border: 'border-[#5B21B6]/45',
    text: 'text-[#5B21B6] dark:text-violet-300',
    label: 'Banking · IBPS / SBI / RBI',
  },
  upsc: {
    bg: 'bg-[#FFFDF5] dark:bg-slate-900',
    border: 'border-[#B45309]/45',
    text: 'text-[#B45309] dark:text-amber-300',
    label: 'Union Public Service Commission · UPSC',
  },
  police: {
    bg: 'bg-[#ECFDF5] dark:bg-slate-900',
    border: 'border-[#047857]/45',
    text: 'text-[#047857] dark:text-emerald-300',
    label: 'State Police Services',
  },
  upsssc: {
    bg: 'bg-[#FFFBEB] dark:bg-slate-900',
    border: 'border-[#D97706]/45',
    text: 'text-[#D97706] dark:text-amber-300',
    label: 'UPSSSC',
  },
  bpsc: {
    bg: 'bg-[#F0F9FF] dark:bg-slate-900',
    border: 'border-[#0369A1]/45',
    text: 'text-[#0369A1] dark:text-sky-300',
    label: 'Bihar Public Service Commission · BPSC',
  },
  other: {
    bg: 'bg-blue-50 dark:bg-slate-900',
    border: 'border-blue-600/35',
    text: 'text-blue-700 dark:text-blue-300',
    label: 'Competitive Govt Exam',
  },
};

const SIZE_CLASSES: Record<
  NonNullable<ExamCategoryIconProps['size']>,
  { box: string; icon: string; officialIcon: string }
> = {
  xs: { box: 'w-6 h-6 rounded-lg', icon: 'w-4 h-4', officialIcon: 'w-5 h-5' },
  sm: { box: 'w-8 h-8 rounded-xl', icon: 'w-5 h-5', officialIcon: 'w-7 h-7' },
  md: { box: 'w-11 h-11 rounded-xl', icon: 'w-6 h-6', officialIcon: 'w-9 h-9' },
  lg: { box: 'w-13 h-13 rounded-2xl', icon: 'w-7 h-7', officialIcon: 'w-11 h-11' },
};

function RailwayCrestSvg({ className }: { className: string }) {
  const stars = Array.from({ length: 16 }, (_, idx) => {
    const angle = (idx * 22.5 * Math.PI) / 180;
    return { cx: 20 + Math.cos(angle) * 14.3, cy: 20 + Math.sin(angle) * 14.3 };
  });
  const spokes = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx * 30 * Math.PI) / 180;
    return { x2: 20 + Math.cos(angle) * 6.4, y2: 20 + Math.sin(angle) * 6.4 };
  });

  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.1" />
      <circle cx="20" cy="20" r="16.8" stroke="#FCD34D" strokeWidth="0.65" strokeDasharray="1.5 1" />
      {stars.map((s, idx) => (
        <circle key={idx} cx={s.cx} cy={s.cy} r="0.72" fill="#FDE68A" />
      ))}
      <circle cx="20" cy="20" r="11.2" fill="#FFFDF8" stroke="#D97706" strokeWidth="1.2" />
      <path d="M10.2 18.2h19.6M10.2 21.8h19.6" stroke="#1E3A8A" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="20" cy="20" r="7.2" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="1.5" />
      {spokes.map((sp, idx) => (
        <line key={idx} x1="20" y1="20" x2={sp.x2} y2={sp.y2} stroke="#1E3A8A" strokeWidth="0.8" strokeLinecap="round" />
      ))}
      <circle cx="20" cy="20" r="2.1" fill="#D97706" stroke="#7F1D1D" strokeWidth="0.7" />
      <path d="M11 31.2c2.8 1.5 5.8 2.2 9 2.2s6.2-.7 9-2.2" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function SscCrestSvg({ className }: { className: string }) {
  const wheelSpokes = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx * 30 * Math.PI) / 180;
    return { x2: 20 + Math.cos(angle) * 5.2, y2: 20.5 + Math.sin(angle) * 5.2 };
  });

  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#0F2557" stroke="#D97706" strokeWidth="1.3" />
      <circle cx="20" cy="20" r="15.8" stroke="#FBBF24" strokeWidth="0.7" />
      <path d="M16.2 12.2c0-2.1 1.6-3.8 3.8-3.8s3.8 1.7 3.8 3.8H16.2z" fill="#FBBF24" />
      <path d="M14.8 12.5h10.4M16 14h8" stroke="#FDE68A" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M12.2 13.5c-2.8 2.8-3.4 8-.8 11.8 1.2 1.8 3.1 2.9 5.2 3.3" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M27.8 13.5c2.8 2.8 3.4 8 .8 11.8-1.2 1.8-3.1 2.9-5.2 3.3" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="20" cy="20.5" r="6.2" fill="#FFFFFF" stroke="#D97706" strokeWidth="1.1" />
      {wheelSpokes.map((sp, idx) => (
        <line key={idx} x1="20" y1="20.5" x2={sp.x2} y2={sp.y2} stroke="#1E3A8A" strokeWidth="0.75" />
      ))}
      <circle cx="20" cy="20.5" r="1.4" fill="#1E3A8A" />
      <rect x="11.5" y="28.6" width="17" height="5.4" rx="2.7" fill="#FBBF24" stroke="#78350F" strokeWidth="0.7" />
      <text x="20" y="32.7" textAnchor="middle" fill="#091534" fontSize="4.6" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.7">
        SSC
      </text>
    </svg>
  );
}

function NtpcCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#1D4ED8" stroke="#0F2557" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="15.8" stroke="#93C5FD" strokeWidth="0.75" />
      {/* High-speed train silhouette */}
      <path d="M12 18.5c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5v3.2a2.3 2.3 0 0 1-2.3 2.3H14.3A2.3 2.3 0 0 1 12 21.7v-3.2z" fill="#FFFFFF" />
      <rect x="14.5" y="13.8" width="11" height="4.4" rx="1.6" fill="#1E3A8A" />
      <circle cx="15.6" cy="21" r="1.1" fill="#DC2626" />
      <circle cx="24.4" cy="21" r="1.1" fill="#DC2626" />
      <path d="M15 24.5l-2.8 4.2M25 24.5l2.8 4.2M13 27.2h14" stroke="#93C5FD" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="10.2" y="29" width="19.6" height="5.2" rx="2.6" fill="#DC2626" stroke="#FFFFFF" strokeWidth="0.7" />
      <text x="20" y="32.9" textAnchor="middle" fill="#FFFFFF" fontSize="4.2" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.5">
        NTPC
      </text>
    </svg>
  );
}

function GroupDCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="15.6" stroke="#FDBA74" strokeWidth="0.75" strokeDasharray="2 1" />
      <circle cx="20" cy="17.5" r="7" fill="#FFF7ED" stroke="#9A3412" strokeWidth="1.3" />
      <path d="M14 17.5h12M20 11.5v12M15.8 13.3l8.4 8.4M24.2 13.3l-8.4 8.4" stroke="#C2410C" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="20" cy="17.5" r="2.2" fill="#9A3412" />
      <rect x="9.5" y="28.5" width="21" height="5.4" rx="2.7" fill="#FFFFFF" stroke="#7C2D12" strokeWidth="0.7" />
      <text x="20" y="32.5" textAnchor="middle" fill="#9A3412" fontSize="4.1" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.4">
        GRP-D
      </text>
    </svg>
  );
}

function RpfCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <path d="M20 3.2l13.2 4.4v10.8c0 8.5-5.6 15.3-13.2 18.4C12.4 33.7 6.8 26.9 6.8 18.4V7.6L20 3.2z" fill="#0F2557" stroke="#FBBF24" strokeWidth="1.3" />
      <circle cx="20" cy="17" r="6.2" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="1.4" />
      <circle cx="20" cy="17" r="2.1" fill="#1E3A8A" />
      <path d="M13.8 17h12.4M20 10.8v12.4" stroke="#1E3A8A" strokeWidth="1" />
      <rect x="11.5" y="25.8" width="17" height="5.2" rx="2.5" fill="#B91C1C" stroke="#FDE68A" strokeWidth="0.6" />
      <text x="20" y="29.7" textAnchor="middle" fill="#FFFFFF" fontSize="4.3" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.6">
        RPF
      </text>
    </svg>
  );
}

function UpscCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#78350F" stroke="#F59E0B" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="15.8" fill="#FFFBEB" stroke="#B45309" strokeWidth="1.1" />
      {/* Emblem Capital Pillar */}
      <path d="M16.5 14c0-2.1 1.5-3.8 3.5-3.8s3.5 1.7 3.5 3.8v3.2h-7V14z" fill="#B45309" />
      <rect x="14.5" y="17.5" width="11" height="2" rx="1" fill="#78350F" />
      <circle cx="20" cy="22.8" r="3" fill="#FFFFFF" stroke="#1E3A8A" strokeWidth="1" />
      <circle cx="20" cy="22.8" r="1" fill="#1E3A8A" />
      <rect x="10.8" y="27.6" width="18.4" height="5.2" rx="2.6" fill="#78350F" />
      <text x="20" y="31.5" textAnchor="middle" fill="#FDE68A" fontSize="4.2" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.6">
        UPSC
      </text>
    </svg>
  );
}

function BankingCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#4C1D95" stroke="#A78BFA" strokeWidth="1.2" />
      <path d="M9.5 14.5L20 8.5l10.5 6h-21z" fill="#DDD6FE" />
      <path d="M12.5 15.5v7.5M17.5 15.5v7.5M22.5 15.5v7.5M27.5 15.5v7.5M10 23.5h20" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="10.5" y="27" width="19" height="5.2" rx="2.6" fill="#F59E0B" />
      <text x="20" y="31" textAnchor="middle" fill="#1E1B4B" fontSize="4.1" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.5">
        BANK
      </text>
    </svg>
  );
}

function PoliceCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <path d="M20 3.2l13.2 4.4v10.8c0 8.5-5.6 15.3-13.2 18.4C12.4 33.7 6.8 26.9 6.8 18.4V7.6L20 3.2z" fill="#064E3B" stroke="#34D399" strokeWidth="1.3" />
      <path d="M20 9.5l2.2 4.6 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.5 5-.7L20 9.5z" fill="#FBBF24" stroke="#78350F" strokeWidth="0.6" />
      <rect x="11" y="26.5" width="18" height="4.8" rx="2.4" fill="#FFFFFF" />
      <text x="20" y="30.2" textAnchor="middle" fill="#064E3B" fontSize="3.7" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.4">
        POLICE
      </text>
    </svg>
  );
}

function UpssscCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#B45309" stroke="#FCD34D" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="15.5" fill="#FFFBEB" />
      <path d="M11 15.5l9-5.5 9 5.5H11z" fill="#B45309" />
      <path d="M13.5 16v7.5M18 16v7.5M22 16v7.5M26.5 16v7.5M11 24h18" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="9.5" y="27.2" width="21" height="5.2" rx="2.6" fill="#78350F" />
      <text x="20" y="31.1" textAnchor="middle" fill="#FFFFFF" fontSize="3.6" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.4">
        UPSSSC
      </text>
    </svg>
  );
}

function BpscCrestSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" preserveAspectRatio="xMidYMid meet" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18.2" fill="#0369A1" stroke="#38BDF8" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="15.5" fill="#F0F9FF" />
      <path d="M13 21.5c0-3.9 3.1-7 7-7s7 3.1 7 7" stroke="#0369A1" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20" cy="14" r="3" fill="#0284C7" />
      <path d="M11 23.5h18" stroke="#0C4A6E" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="11" y="26.8" width="18" height="5.2" rx="2.6" fill="#0C4A6E" />
      <text x="20" y="30.7" textAnchor="middle" fill="#FFFFFF" fontSize="4.1" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="0.6">
        BPSC
      </text>
    </svg>
  );
}

function ExamVectorCrest({ kind, className }: { kind: ResolvedExamIconKind; className: string }) {
  switch (kind) {
    case 'railway':
      return <RailwayCrestSvg className={className} />;
    case 'ssc':
      return <SscCrestSvg className={className} />;
    case 'ntpc':
      return <NtpcCrestSvg className={className} />;
    case 'group_d':
      return <GroupDCrestSvg className={className} />;
    case 'rpf':
      return <RpfCrestSvg className={className} />;
    case 'upsc':
      return <UpscCrestSvg className={className} />;
    case 'banking':
      return <BankingCrestSvg className={className} />;
    case 'police':
      return <PoliceCrestSvg className={className} />;
    case 'upsssc':
      return <UpssscCrestSvg className={className} />;
    case 'bpsc':
      return <BpscCrestSvg className={className} />;
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="13.5" r="7.5" stroke="currentColor" strokeWidth="1.9" />
          <path d="M12 20.5l-1.5 7 5.5-2.8 5.5 2.8-1.5-7" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="13.5" r="2.6" fill="currentColor" />
        </svg>
      );
  }
}

export function ExamCategoryIcon({
  kind: kindProp,
  slug,
  examCode,
  name,
  board,
  logoUrl,
  size = 'sm',
  className = '',
}: ExamCategoryIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const kind = kindProp ?? resolveExamIconKind({ slug, examCode, name, board });
  const style = BADGE_STYLES[kind];
  const dim = SIZE_CLASSES[size];
  const hasFullCrest = kind !== 'other';

  if (logoUrl && !imgFailed) {
    return (
      <span
        title={`${name || style.label} Official Crest`}
        className={`inline-flex items-center justify-center border shrink-0 overflow-hidden bg-white ${dim.box} ${style.border} ${className}`}
      >
        <img
          src={logoUrl}
          alt={name || style.label}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      </span>
    );
  }

  return (
    <span
      title={style.label}
      aria-hidden="true"
      className={`inline-flex items-center justify-center border shrink-0 shadow-xs ${dim.box} ${style.bg} ${style.border} ${style.text} ${className}`}
    >
      <ExamVectorCrest kind={kind} className={hasFullCrest ? dim.officialIcon : dim.icon} />
    </span>
  );
}
