import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  GraduationCap,
  HelpCircle,
  IndianRupee,
  Landmark,
  Layers,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type {
  GovtJobCategory,
  GovtJobDateStatus,
  GovtJobNotification,
  GovtJobStatusBadge,
  GovtJobUpdateType,
  Language,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import type { MockLaunchRequest } from './HomeDashboard.tsx';

interface GovtJobsHubProps {
  lang: Language;
  studentToken: string | null;
  onLaunchMock: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
}

export type GovtJobSectionTab =
  | 'all'
  | 'latest'
  | 'upcoming'
  | 'admit_cards'
  | 'exam_dates'
  | 'results'
  | 'previous';

const SECTION_TABS: Array<{ id: GovtJobSectionTab; label: string }> = [
  { id: 'all', label: 'All Notices' },
  { id: 'latest', label: 'Latest Government Jobs' },
  { id: 'upcoming', label: 'Upcoming Vacancies' },
  { id: 'admit_cards', label: 'Admit Cards' },
  { id: 'exam_dates', label: 'Exam Dates' },
  { id: 'results', label: 'Results' },
  { id: 'previous', label: 'Previous Notifications' },
];

const QUALIFICATION_OPTIONS = ['All', '10th', '12th', 'ITI', 'Graduate', 'Postgraduate'] as const;

const FALLBACK_BOARD_IMAGE = '/media/govt-jobs/govt_india_default.svg';

export function resolveFallbackBoardImage(job: GovtJobNotification): string {
  if (
    job.imageUrl &&
    !job.imageUrl.includes('/uploads/avatars/') &&
    !job.imageUrl.startsWith('data:')
  ) {
    return job.imageUrl;
  }
  const hay = `${job.department} ${job.title}`.toLowerCase();
  if (/\brpf\b|railway protection/.test(hay)) return '/media/govt-jobs/rpf_railways.svg';
  if (/\brrb\b|railway|ntpc|group d|\balp\b|technician/.test(hay)) return '/media/govt-jobs/rrb_railway.svg';
  if (/\bssc\b|staff selection/.test(hay)) return '/media/govt-jobs/ssc_official.svg';
  if (/\bupsc\b|civil services/.test(hay)) return '/media/govt-jobs/upsc_civil.svg';
  if (/\bibps\b|\bsbi\b|banking/.test(hay)) return '/media/govt-jobs/ibps_banking.svg';
  if (/\bupprpb\b|up police|\bupsssc\b|uttar pradesh/.test(hay)) return '/media/govt-jobs/upprpb_police.svg';
  if (/\bcsbc\b|\bbpssc\b|\bbpsc\b|bihar police|bihar/.test(hay)) return '/media/govt-jobs/csbc_bihar.svg';
  if (/\buksssc\b|uttarakhand/.test(hay)) return '/media/govt-jobs/uksssc_uttarakhand.svg';
  if (/delhi police/.test(hay)) return '/media/govt-jobs/delhi_police.svg';
  if (/\brssb\b|\brpsc\b|rajasthan/.test(hay)) return '/media/govt-jobs/rssb_rajasthan.svg';
  if (/india post|\bgds\b|department of posts/.test(hay)) return '/media/govt-jobs/india_post.svg';
  return FALLBACK_BOARD_IMAGE;
}

export function getStatusBadgeStyle(status?: GovtJobStatusBadge): { label: string; cls: string } {
  switch (status) {
    case 'Upcoming':
      return {
        label: 'Upcoming',
        cls: 'bg-sky-500/15 border-sky-500/40 text-sky-600 dark:text-sky-300',
      };
    case 'Expected':
      return {
        label: 'Expected',
        cls: 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300',
      };
    case 'Closed':
      return {
        label: 'Closed',
        cls: 'bg-slate-500/15 border-slate-500/35 text-[var(--er-text-muted)]',
      };
    case 'Active':
    default:
      return {
        label: 'Active',
        cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400',
      };
  }
}

export function formatUpdateTypeBadge(type: GovtJobUpdateType): { label: string; cls: string } {
  switch (type) {
    case 'new_vacancy':
      return {
        label: 'New Vacancy',
        cls: 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-400',
      };
    case 'admit_card':
      return {
        label: 'Admit Card',
        cls: 'bg-blue-500/12 border-blue-500/35 text-[var(--er-accent-text)]',
      };
    case 'result':
      return {
        label: 'Result',
        cls: 'bg-violet-500/12 border-violet-500/35 text-violet-600 dark:text-violet-400',
      };
    case 'date_extended':
      return {
        label: 'Date Extended',
        cls: 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300',
      };
    case 'corrigendum':
    default:
      return {
        label: 'Corrigendum',
        cls: 'bg-rose-500/12 border-rose-500/35 text-rose-600 dark:text-rose-400',
      };
  }
}

export function formatDateStatusInfo(
  value: string | null | undefined,
  status?: GovtJobDateStatus
): {
  displayValue: string;
  tagLabel: 'OFFICIAL' | 'EXPECTED' | 'NOT ANNOUNCED';
  tagCls: string;
} {
  const clean = (value || '').trim();
  const isBlankOrUnannounced =
    !clean || /not released|not announced|to be notified|awaited|tba/i.test(clean);
  if (status === 'not_announced' || isBlankOrUnannounced) {
    return {
      displayValue: clean && !isBlankOrUnannounced ? clean : 'Not Announced',
      tagLabel: 'NOT ANNOUNCED',
      tagCls: 'text-[var(--er-text-muted)]',
    };
  }
  if (status === 'expected' || /expected|tentative|prior|window|likely|approx/i.test(clean)) {
    return {
      displayValue: clean,
      tagLabel: 'EXPECTED',
      tagCls: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    displayValue: clean,
    tagLabel: 'OFFICIAL',
    tagCls: 'text-emerald-600 dark:text-emerald-400',
  };
}

export function matchesSectionTab(job: GovtJobNotification, tab: GovtJobSectionTab): boolean {
  const badge = job.statusBadge || 'Active';
  const hasExamDate = Boolean(
    job.examDate && !/not released|not announced|to be notified/i.test(job.examDate)
  );
  const hasAdmitDate = Boolean(
    job.admitCardDate && !/not released|not announced|to be notified/i.test(job.admitCardDate)
  );
  const hasResultDate = Boolean(
    job.resultDate && !/not released|not announced|to be notified/i.test(job.resultDate)
  );

  switch (tab) {
    case 'latest':
      return badge === 'Active' && job.updateType !== 'result';
    case 'upcoming':
      return badge === 'Upcoming' || badge === 'Expected';
    case 'admit_cards':
      return job.updateType === 'admit_card' || (badge !== 'Closed' && hasAdmitDate);
    case 'exam_dates':
      return hasExamDate;
    case 'results':
      return job.updateType === 'result' || hasResultDate;
    case 'previous':
      return badge === 'Closed';
    case 'all':
    default:
      return true;
  }
}

export function GovtJobPosterBanner({ job }: { job: GovtJobNotification }) {
  const [imgSrc, setImgSrc] = useState(() => resolveFallbackBoardImage(job));
  const statusInfo = getStatusBadgeStyle(job.statusBadge);

  useEffect(() => {
    setImgSrc(resolveFallbackBoardImage(job));
  }, [job.id, job.imageUrl, job.department, job.title]);

  return (
    <div className="relative h-32 sm:h-36 w-full overflow-hidden bg-[#0B1E49] border-b border-[var(--er-border)]">
      <img
        src={imgSrc}
        alt={`${job.department} recruitment notice`}
        referrerPolicy="no-referrer"
        onError={() => {
          if (imgSrc !== FALLBACK_BOARD_IMAGE) {
            setImgSrc(FALLBACK_BOARD_IMAGE);
          }
        }}
        className="w-full h-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/25"
      />
      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
        <span className="px-2 py-0.5 rounded bg-slate-950/75 border border-white/20 text-[10px] font-bold uppercase tracking-wider text-blue-100 backdrop-blur-xs truncate">
          {job.category === 'State' && job.stateName ? `${job.stateName} · State Govt` : 'Central Govt'}
        </span>
        <span
          className={`px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase shrink-0 bg-slate-950/80 backdrop-blur-xs ${statusInfo.cls}`}
        >
          {statusInfo.label}
        </span>
      </div>
      <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-white">
        <span className="text-[11px] font-semibold truncate drop-shadow-xs">{job.department}</span>
        {job.linkedExamCode && (
          <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-mono-num font-bold uppercase shrink-0">
            {job.linkedExamCode.replace(/_/g, ' ')}
          </span>
        )}
      </div>
    </div>
  );
}

export function GovtJobDetailsModal({
  job,
  onClose,
  onLaunchMock,
}: {
  job: GovtJobNotification | null;
  onClose: () => void;
  onLaunchMock: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
}) {
  if (!job) return null;
  const details = job.details;
  const statusInfo = getStatusBadgeStyle(job.statusBadge);

  const dStart = formatDateStatusInfo(
    job.startDate || details?.importantDates?.applicationStartDate,
    job.dateStatuses?.startDate
  );
  const dLast = formatDateStatusInfo(
    job.lastDate || details?.importantDates?.lastDateToApply,
    job.dateStatuses?.lastDate
  );
  const dExam = formatDateStatusInfo(
    job.examDate || details?.importantDates?.examDate,
    job.dateStatuses?.examDate
  );
  const dAdmit = formatDateStatusInfo(
    job.admitCardDate || details?.importantDates?.admitCardDate,
    job.dateStatuses?.admitCardDate
  );
  const dResult = formatDateStatusInfo(
    job.resultDate || details?.importantDates?.resultDate,
    job.dateStatuses?.resultDate
  );
  const boardImage = resolveFallbackBoardImage(job);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${job.title} Job Details`}
    >
      <div className="animate-section-enter w-full max-w-4xl max-h-[92vh] overflow-hidden rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl flex flex-col">
        <div className="relative overflow-hidden px-5 py-4 bg-gradient-to-r from-[#0B1E49] via-[#173B8F] to-[#1D4ED8] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={boardImage}
              alt={job.department}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_BOARD_IMAGE;
              }}
              className="hidden sm:block w-24 h-16 rounded-xl object-cover border border-white/25 shrink-0 bg-slate-900"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-300/30">
                  {job.category === 'State' && job.stateName ? job.stateName : `${job.category} Govt`}
                </span>
                <span className={`px-2 py-0.5 rounded border ${statusInfo.cls}`}>{statusInfo.label}</span>
                <span className="text-white/85 font-mono-num">
                  Vacancies: {job.vacanciesCount || details?.vacancyDetails?.totalVacancies || 'Not Announced'}
                </span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-extrabold leading-snug">{job.title}</h2>
              <p className="text-xs text-blue-100/90">{job.department}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close job details"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-xs">
          {/* Quick 5-Date Strip with Explicit Official / Expected / Not Announced Labels */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                ['Start Date', dStart],
                ['Last Date', dLast],
                ['Exam Date', dExam],
                ['Admit Card', dAdmit],
                ['Result Date', dResult],
              ] as const
            ).map(([label, item]) => (
              <div key={label} className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase text-[var(--er-text-muted)]">
                  <span>{label}</span>
                  <span className={item.tagCls}>{item.tagLabel}</span>
                </div>
                <div className="font-mono-num font-bold text-[var(--er-text)] mt-1">
                  {item.displayValue}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Overview */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>1. Recruitment Overview</span>
              </h3>
              <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px]">
                <dt className="text-[var(--er-text-muted)]">Organization</dt>
                <dd className="font-semibold text-[var(--er-text)]">{details?.overview?.organization || job.department}</dd>
                <dt className="text-[var(--er-text-muted)]">Post Name</dt>
                <dd className="font-semibold text-[var(--er-text)]">{job.postName || details?.overview?.postName || job.title}</dd>
                <dt className="text-[var(--er-text-muted)]">Category</dt>
                <dd className="font-semibold text-[var(--er-text)]">{details?.overview?.examCategory || job.category}</dd>
                <dt className="text-[var(--er-text-muted)]">Job Location</dt>
                <dd className="font-semibold text-[var(--er-text)]">{details?.overview?.location || job.stateName || 'All India'}</dd>
                <dt className="text-[var(--er-text-muted)]">Advt. Number</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">{details?.overview?.advertisementNo || 'Refer Official Portal'}</dd>
              </dl>
            </section>

            {/* 2. Important Dates */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>2. Important Dates</span>
              </h3>
              <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px]">
                <dt className="text-[var(--er-text-muted)]">Apply Start Date</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {dStart.displayValue} <span className={`text-[10px] ${dStart.tagCls}`}>({dStart.tagLabel})</span>
                </dd>
                <dt className="text-[var(--er-text-muted)]">Last Date to Apply</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {dLast.displayValue} <span className={`text-[10px] ${dLast.tagCls}`}>({dLast.tagLabel})</span>
                </dd>
                <dt className="text-[var(--er-text-muted)]">Fee Payment Last Date</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {job.feePaymentDeadline || details?.importantDates?.feePaymentLastDate || dLast.displayValue}
                </dd>
                <dt className="text-[var(--er-text-muted)]">Exam / CBT Date</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {dExam.displayValue} <span className={`text-[10px] ${dExam.tagCls}`}>({dExam.tagLabel})</span>
                </dd>
                <dt className="text-[var(--er-text-muted)]">Admit Card Date</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {dAdmit.displayValue} <span className={`text-[10px] ${dAdmit.tagCls}`}>({dAdmit.tagLabel})</span>
                </dd>
                <dt className="text-[var(--er-text-muted)]">Result Date</dt>
                <dd className="font-mono-num font-semibold text-[var(--er-text)]">
                  {dResult.displayValue} <span className={`text-[10px] ${dResult.tagCls}`}>({dResult.tagLabel})</span>
                </dd>
              </dl>
            </section>

            {/* 3. Application Fee */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <IndianRupee className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>3. Application Fee</span>
              </h3>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--er-text-muted)]">General / OBC / EWS:</dt>
                  <dd className="font-semibold text-[var(--er-text)]">{details?.applicationFee?.generalObcEws || 'Refer Official Notification'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--er-text-muted)]">SC / ST / PwD / Female:</dt>
                  <dd className="font-semibold text-emerald-600 dark:text-emerald-400">{details?.applicationFee?.scStPwdFemale || 'Exempted / As per rules'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--er-text-muted)]">Payment Mode:</dt>
                  <dd className="font-semibold text-[var(--er-text)]">{details?.applicationFee?.paymentMode || 'Online (UPI / Card / NetBanking)'}</dd>
                </div>
              </dl>
            </section>

            {/* 4. Age Limit */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>4. Age Limit &amp; Relaxation</span>
              </h3>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--er-text-muted)]">Minimum Age:</dt>
                  <dd className="font-semibold text-[var(--er-text)]">{details?.ageLimit?.minimumAge || '18 Years'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--er-text-muted)]">Maximum Age:</dt>
                  <dd className="font-semibold text-[var(--er-text)]">{details?.ageLimit?.maximumAge || '27–30 Years (Post-wise)'}</dd>
                </div>
                <div className="text-[var(--er-text-secondary)]">
                  <strong>Relaxation:</strong> {details?.ageLimit?.ageRelaxation || 'OBC (+3 yrs), SC/ST (+5 yrs), PwD (+10 yrs) as per Govt norms.'}
                </div>
              </dl>
            </section>
          </div>

          {/* 5. Vacancy Details */}
          <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>5. Vacancy Details</span>
              </h3>
              <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                Total: {details?.vacancyDetails?.totalVacancies || job.vacanciesCount || 'Not Announced'}
              </span>
            </div>
            {details?.vacancyDetails?.breakdown && details.vacancyDetails.breakdown.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {details.vacancyDetails.breakdown.map((b, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--er-text)] truncate">{b.postName}</div>
                      {b.categoryNote && <div className="text-[10px] text-[var(--er-text-muted)]">{b.categoryNote}</div>}
                    </div>
                    <span className="font-mono-num font-bold text-[var(--er-accent-text)] shrink-0">{b.vacancies}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--er-text-secondary)]">
                Detailed category/post-wise vacancy distribution is published inside the official PDF notification.
              </p>
            )}
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 6. Eligibility */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>6. Eligibility Criteria</span>
              </h3>
              <p className="text-[11px] text-[var(--er-text-secondary)] leading-relaxed">
                <strong>Qualification:</strong> {details?.eligibility?.qualification || (job.qualification || []).join(', ') || 'As per official post requirements.'}
              </p>
              <p className="text-[11px] text-[var(--er-text-muted)]">
                <strong>Nationality:</strong> {details?.eligibility?.nationality || 'Citizen of India'} · {details?.eligibility?.additionalRequirements || 'Check official notice for trade/skill certificates.'}
              </p>
            </section>

            {/* 7. Selection Process */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>7. Selection Process</span>
              </h3>
              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[var(--er-text-secondary)]">
                {(details?.selectionProcess && details.selectionProcess.length > 0
                  ? details.selectionProcess
                  : ['Computer Based Examination (CBT)', 'Document Verification & Medical Test']
                ).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>
          </div>

          {/* 8. Exam Pattern & Syllabus */}
          <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2.5">
            <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>8. Exam Pattern &amp; Syllabus</span>
            </h3>
            <div className="text-[11px] text-[var(--er-text-secondary)]">
              <strong>Mode:</strong> {details?.examPatternSyllabus?.mode || 'Online CBT'} ·{' '}
              <strong>Marking:</strong> {details?.examPatternSyllabus?.markingScheme || 'As per Board Rules'}
            </div>
            {details?.examPatternSyllabus?.subjects && details.examPatternSyllabus.subjects.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--er-border)] text-[var(--er-text-muted)]">
                      <th className="py-1.5 pr-3">Subject</th>
                      <th className="py-1.5 pr-3">Questions</th>
                      <th className="py-1.5">Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {details.examPatternSyllabus.subjects.map((sub, idx) => (
                      <tr key={idx} className="border-b border-[var(--er-border)]/50">
                        <td className="py-1.5 pr-3 font-semibold text-[var(--er-text)]">{sub.name}</td>
                        <td className="py-1.5 pr-3 font-mono-num">{sub.questions}</td>
                        <td className="py-1.5 font-mono-num">{sub.marks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {details?.examPatternSyllabus?.syllabusTopics && details.examPatternSyllabus.syllabusTopics.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {details.examPatternSyllabus.syllabusTopics.map((topic, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-[var(--er-card)] border border-[var(--er-border)] text-[10px] text-[var(--er-text-secondary)]">
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 9. Salary & Pay Scale */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>9. Salary &amp; Pay Scale</span>
              </h3>
              <div className="space-y-1 text-[11px] text-[var(--er-text-secondary)]">
                <div><strong>Pay Level:</strong> {details?.salaryPayScale?.payLevel || '7th Pay Commission'}</div>
                <div><strong>Pay Range:</strong> {details?.salaryPayScale?.basicPay || 'As per official pay matrix'}</div>
                <div><strong>Allowances:</strong> {details?.salaryPayScale?.allowances || 'DA, HRA, TA, Medical & Govt Benefits'}</div>
              </div>
            </section>

            {/* 10. How to Apply */}
            <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
              <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>10. How to Apply</span>
              </h3>
              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[var(--er-text-secondary)]">
                {(details?.howToApply && details.howToApply.length > 0
                  ? details.howToApply
                  : [
                      'Visit the official recruitment portal listed below.',
                      'Complete OTR / Registration and fill application details.',
                      'Upload photo, signature, pay application fee, and print confirmation.',
                    ]
                ).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>
          </div>

          {/* 11. Important Official Links */}
          <section className="p-4 rounded-xl border border-[#2563EB]/35 bg-blue-500/5 space-y-2.5">
            <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
              <ExternalLink className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>11. Important Official Links</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              <a
                href={details?.importantLinks?.applyOnline || job.applyUrl || job.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Apply Online / Official Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={details?.importantLinks?.notificationPdf || job.notificationUrl || job.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5"
              >
                <span>Official Notification PDF</span>
                <ExternalLink className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
              </a>
              {job.linkedExamCode && (
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onClose();
                    onLaunchMock({ mode: 'official', examCode: job.linkedExamCode || undefined });
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Practice Linked Mock</span>
                </button>
              )}
            </div>
          </section>

          {/* 12. FAQs & Important Notes */}
          <section className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/60 space-y-2">
            <h3 className="font-bold text-sm text-[var(--er-text)] flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>12. FAQs &amp; Candidate Notes</span>
            </h3>
            <div className="space-y-2 text-[11px]">
              {(details?.faqsNotes && details.faqsNotes.length > 0
                ? details.faqsNotes
                : [
                    {
                      question: 'Where should I verify final dates?',
                      answer: 'Always confirm dates and corrigendums on the official board website before submitting forms.',
                    },
                  ]
              ).map((faq, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)]">
                  <div className="font-bold text-[var(--er-text)]">{faq.question}</div>
                  <div className="text-[var(--er-text-secondary)] mt-0.5">{faq.answer}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function GovtJobsHub({ lang, studentToken, onLaunchMock }: GovtJobsHubProps) {
  const [jobs, setJobs] = useState<GovtJobNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sectionTab, setSectionTab] = useState<GovtJobSectionTab>('all');
  const [categoryTab, setCategoryTab] = useState<'all' | GovtJobCategory>('all');
  const [qualification, setQualification] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedJob, setSelectedJob] = useState<GovtJobNotification | null>(null);
  const [reminderBusyId, setReminderBusyId] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/govt-jobs?limit=90', { headers, credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not load government jobs.');
      setJobs(Array.isArray(data.jobs) ? (data.jobs as GovtJobNotification[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load government job notifications.');
    } finally {
      setLoading(false);
    }
  }, [studentToken]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const handleToggleReminder = async (job: GovtJobNotification) => {
    if (reminderBusyId) return;
    setReminderBusyId(job.id);
    const nextEnabled = !job.reminderEnabled;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch(`/api/govt-jobs/${encodeURIComponent(job.id)}/reminder`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (res.ok) {
        playSoundEffect('click');
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, reminderEnabled: nextEnabled } : j))
        );
      }
    } finally {
      setReminderBusyId(null);
    }
  };

  const tabCounts = useMemo(() => {
    const map: Record<GovtJobSectionTab, number> = {
      all: jobs.length,
      latest: 0,
      upcoming: 0,
      admit_cards: 0,
      exam_dates: 0,
      results: 0,
      previous: 0,
    };
    for (const j of jobs) {
      if (matchesSectionTab(j, 'latest')) map.latest++;
      if (matchesSectionTab(j, 'upcoming')) map.upcoming++;
      if (matchesSectionTab(j, 'admit_cards')) map.admit_cards++;
      if (matchesSectionTab(j, 'exam_dates')) map.exam_dates++;
      if (matchesSectionTab(j, 'results')) map.results++;
      if (matchesSectionTab(j, 'previous')) map.previous++;
    }
    return map;
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (!matchesSectionTab(job, sectionTab)) return false;
      if (categoryTab !== 'all' && job.category !== categoryTab) return false;
      if (
        qualification !== 'All' &&
        !(job.qualification || []).some((item) =>
          item.toLowerCase().includes(qualification.toLowerCase())
        )
      ) {
        return false;
      }
      if (!q) return true;
      return `${job.title} ${job.postName || ''} ${job.department} ${job.stateName || ''} ${job.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [jobs, sectionTab, categoryTab, qualification, search]);

  const activeDeadlineAlerts = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (j.statusBadge === 'Active' && j.lastDate && !/not released|not announced/i.test(j.lastDate)) ||
          j.reminderEnabled
      ),
    [jobs]
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-6">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1E49] via-[#1D4ED8] to-[#F59E0B] absolute top-0 left-0 right-0" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 border border-[#2563EB]/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <Landmark className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Government Jobs & Official Exam Alerts',
                  hi: 'सरकारी नौकरी और आधिकारिक परीक्षा सूचनाएं',
                  bn: 'সরকারি চাকরি ও অফিসিয়াল পরীক্ষা সতর্কতা',
                  ta: 'அரசு வேலைவாய்ப்பு & அதிகாரப்பூர்வ தேர்வு அறிவிப்புகள்',
                })}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
                {pickLang(lang, {
                  en: 'Official recruitment notices, start/last/exam/admit card/result dates with verified Official vs Expected tags, fees, eligibility & apply links.',
                  hi: 'आधिकारिक भर्ती सूचनाएं, सभी 5 तिथियां (आधिकारिक/संभावित स्थिति सहित), शुल्क, पात्रता व सीधे आवेदन लिंक।',
                  bn: 'অফিসিয়াল নিয়োগ বিজ্ঞপ্তি, ৫টি গুরুত্বপূর্ণ তারিখ, আবেদন ফি, যোগ্যতা ও সরাসরি আবেদন লিংক।',
                  ta: 'அதிகாரப்பூர்வ வேலை அறிவிப்புகள், 5 முக்கிய தேதிகள், கட்டணம், தகுதி மற்றும் விண்ணப்ப இணைப்புகள்.',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              playSoundEffect('click');
              void loadJobs();
            }}
            className="er-press-btn min-h-[40px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-2 self-start md:self-auto cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Feed</span>
          </button>
        </div>

        {/* 6 Required Recruitment Section Tabs (+ All Notices) */}
        <div
          role="tablist"
          aria-label="Government Job Categories"
          className="mt-5 pt-4 border-t border-[var(--er-border)] flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {SECTION_TABS.map((tab) => {
            const active = sectionTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setSectionTab(tab.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-xs'
                    : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:border-[#2563EB]/60 hover:text-[var(--er-text)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    active ? 'text-blue-100' : 'text-[var(--er-text-muted)]'
                  }`}
                >
                  {tabCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Central/State + Qualification Filter Bar */}
        <div className="mt-3 pt-3 border-t border-[var(--er-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] gap-1">
              {(
                [
                  ['all', 'All India'],
                  ['Central', 'Central Govt'],
                  ['State', 'State Govt'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setCategoryTab(id);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    categoryTab === id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-[var(--er-text-muted)] shrink-0" />
              <select
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                aria-label="Filter by qualification"
                className="min-h-[36px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)]"
              >
                {QUALIFICATION_OPTIONS.map((qOpt) => (
                  <option key={qOpt} value={qOpt}>
                    {qOpt === 'All' ? 'All Qualifications' : qOpt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative flex-1 lg:max-w-sm">
            <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SSC, RRB, UP Police, Admit Card, Result..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>
      </section>

      {/* Active Deadline Alerts Strip */}
      {!loading && activeDeadlineAlerts.length > 0 && (
        <section className="p-3.5 sm:p-4 rounded-2xl border border-amber-500/40 bg-amber-500/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <BellRing className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs min-w-0">
              <div className="font-extrabold text-[var(--er-text)]">
                Active Application &amp; Deadline Tracker ({activeDeadlineAlerts.length} Notices)
              </div>
              <p className="text-[11px] text-[var(--er-text-secondary)] truncate">
                {activeDeadlineAlerts[0].title} · Last Date:{' '}
                <strong className="text-rose-500">{activeDeadlineAlerts[0].lastDate}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedJob(activeDeadlineAlerts[0])}
            className="min-h-[34px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold shrink-0 cursor-pointer self-start sm:self-center whitespace-nowrap"
          >
            View Notice
          </button>
        </section>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs sm:text-sm text-rose-500">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-80 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-2">
          <Briefcase className="w-8 h-8 mx-auto text-[var(--er-text-muted)]" />
          <div className="text-sm font-bold text-[var(--er-text)]">No matching government job notifications</div>
          <p className="text-xs text-[var(--er-text-muted)]">
            Try switching section tabs or clearing your qualification and search filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredJobs.map((job) => {
            const typeBadge = formatUpdateTypeBadge(job.updateType);
            const ageText =
              job.details?.ageLimit?.maximumAge ||
              job.details?.ageLimit?.minimumAge ||
              'As per official rules';
            const feeText =
              job.details?.applicationFee?.generalObcEws || 'Refer official notice';
            const eligText =
              job.details?.eligibility?.qualification ||
              (job.qualification || []).join(' / ') ||
              'Refer official notice';

            const dStart = formatDateStatusInfo(job.startDate, job.dateStatuses?.startDate);
            const dLast = formatDateStatusInfo(job.lastDate, job.dateStatuses?.lastDate);
            const dExam = formatDateStatusInfo(job.examDate, job.dateStatuses?.examDate);
            const dAdmit = formatDateStatusInfo(job.admitCardDate, job.dateStatuses?.admitCardDate);
            const dResult = formatDateStatusInfo(job.resultDate, job.dateStatuses?.resultDate);

            return (
              <article
                key={job.id}
                className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 overflow-hidden flex flex-col justify-between transition-colors shadow-xs"
              >
                <div>
                  <GovtJobPosterBanner job={job} />
                  <div className="p-4 sm:p-5 space-y-3.5">
                    {/* Update Type + Vacancies + Remind */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${typeBadge.cls}`}>
                        {typeBadge.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono-num font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          <span>{job.vacanciesCount || 'Not Announced'}</span>
                        </span>
                        <button
                          type="button"
                          disabled={reminderBusyId === job.id}
                          onClick={() => void handleToggleReminder(job)}
                          title={job.reminderEnabled ? 'Disable deadline alert' : 'Remind me before deadline'}
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            job.reminderEnabled
                              ? 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-300'
                              : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)] hover:border-[#2563EB]'
                          }`}
                        >
                          {job.reminderEnabled ? (
                            <BellRing className="w-3 h-3" />
                          ) : (
                            <Bell className="w-3 h-3" />
                          )}
                          <span>{job.reminderEnabled ? 'Alert On' : 'Remind'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Recruitment Title, Post Name & Organization */}
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('click');
                        setSelectedJob(job);
                      }}
                      className="text-left block w-full group cursor-pointer space-y-1"
                    >
                      <h2 className="font-display text-base font-extrabold text-[var(--er-text)] group-hover:text-[var(--er-accent-text)] leading-snug">
                        {job.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--er-text-secondary)]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--er-accent-text)]">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{job.department}</span>
                        </span>
                        {job.postName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate font-medium">Post: {job.postName}</span>
                          </>
                        )}
                      </div>
                    </button>

                    {/* All 5 Important Dates Separately with Official / Expected / Not Announced Status */}
                    <div className="rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]/75 p-3 space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--er-text-muted)] flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 text-[var(--er-accent-text)]" />
                        <span>Important Dates Schedule</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                        {(
                          [
                            ['Start Date', dStart, Sparkles],
                            ['Last Date', dLast, Calendar],
                            ['Exam Date', dExam, Clock],
                            ['Admit Card', dAdmit, FileText],
                            ['Result Date', dResult, Award],
                          ] as const
                        ).map(([label, info, Icon]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-2 py-0.5 border-b border-[var(--er-border)]/45 last:border-b-0 sm:last:col-span-2"
                          >
                            <span className="inline-flex items-center gap-1 text-[var(--er-text-muted)] shrink-0">
                              <Icon className="w-3 h-3 text-[var(--er-accent-text)]" />
                              <span>{label}:</span>
                            </span>
                            <span className="font-mono-num text-right truncate">
                              <strong className="text-[var(--er-text)]">{info.displayValue}</strong>{' '}
                              <span className={`text-[9px] font-extrabold uppercase ${info.tagCls}`}>
                                [{info.tagLabel}]
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Eligibility, Age Limit & Application Fee Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-[var(--er-card-alt)]/40 rounded-xl border border-[var(--er-border)] p-2.5">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-[var(--er-text-muted)]">Eligibility</div>
                        <div className="font-semibold text-[var(--er-text)] truncate" title={eligText}>
                          {eligText}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-[var(--er-text-muted)]">Age Limit</div>
                        <div className="font-semibold text-[var(--er-text)] truncate" title={ageText}>
                          {ageText}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase text-[var(--er-text-muted)]">Application Fee</div>
                        <div className="font-semibold text-[var(--er-text)] truncate" title={feeText}>
                          {feeText}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Actions: Details, Official PDF Link, Direct Apply Link, Linked Mock */}
                <div className="px-4 sm:px-5 pb-4 pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('click');
                      setSelectedJob(job);
                    }}
                    className="er-btn-primary flex-1 min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>Full Details</span>
                  </button>
                  <a
                    href={job.notificationUrl || job.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    <span>Notice PDF</span>
                  </a>
                  <a
                    href={job.applyUrl || job.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="er-press-btn min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <span>Apply Online</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {job.linkedExamCode && (
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('click');
                        onLaunchMock({ mode: 'official', examCode: job.linkedExamCode || undefined });
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Mock</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <GovtJobDetailsModal
        job={selectedJob}
        onClose={() => setSelectedJob(null)}
        onLaunchMock={onLaunchMock}
      />
    </div>
  );
}
