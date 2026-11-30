import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Crown,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flame,
  History,
  Layers,
  Lock,
  LogIn,
  NotebookPen,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { pickLang, t } from '../data/i18n.ts';
import type { DailyStreakReminderState } from '../hooks/useDailyStreakReminder.ts';
import type {
  AppAnnouncement,
  BookCategory,
  CurrentAffairNote,
  DailyPaperSummary,
  DynamicBanner,
  GovtJobNotification,
  HomeSectionConfig,
  Language,
  MockAttempt,
  MockBoard,
  ProgressAttempt,
  Question,
  ReaderProgressItem,
  RemoteAppConfig,
  StudentUser,
  SubjectKey,
  SubscriptionPlan,
  SubscriptionSnapshot,
  WrongQuestionRecord,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { getRecentMistakeQuestionIds } from '../utils/recentMistakes.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import { computeStreakStats, toLocalDateKey } from '../utils/streak.ts';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';
import { GovtJobDetailsModal, GovtJobPosterBanner } from './GovtJobsHub.tsx';
import { PremiumSubscriptionAd } from './PremiumSubscriptionAd.tsx';
import { StreakConfetti } from './StreakConfetti.tsx';

const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'continue_reading', title: 'Continue Reading Vault', enabled: true, order: 1 },
  { id: 'daily_practice', title: 'Daily Practice & Mock Tests', enabled: true, order: 2 },
];

export type ActiveView =
  | 'dashboard'
  | 'books'
  | 'study_pdfs'
  | 'short_notes'
  | 'downloads'
  | 'pyqs'
  | 'topic_practice'
  | 'mocks'
  | 'govt_jobs'
  | 'news'
  | 'analytics'
  | 'wrong'
  | 'bookmarks'
  | 'study_plan'
  | 'recent_mistakes'
  | 'current_affairs'
  | 'rankings'
  | 'exam_select'
  | 'ai_dost'
  | 'subscription'
  | 'profile'
  | 'about'
  | 'admin';

export interface MockLaunchRequest {
  mode: 'daily_free_20' | 'daily_pyq' | 'daily_mock' | 'official' | 'custom_pdf';
  examCode?: string;
  setNumber?: 1 | 2;
  requestedDate?: string;
  openDailyHistory?: boolean;
  customTest?: {
    title: string;
    examCode?: string;
    board: MockBoard;
    pool: Question[];
    durationMinutes: number;
    marksPerCorrect: number;
    negativeMarks: number;
    language?: Language;
    paperType?: MockAttempt['paperType'];
    originTag?: 'pyq' | 'mock_ai' | 'mixed';
    mockToken?: string;
  };
  nonce: number;
}

interface HomeDashboardProps {
  lang: Language;
  studentUser: StudentUser | null;
  studentToken: string | null;
  questions: Question[];
  currentAffairs: CurrentAffairNote[];
  attempts: ProgressAttempt[];
  wrongQuestions: WrongQuestionRecord[];
  bookmarks: string[];
  mockHistory: MockAttempt[];
  reminder: DailyStreakReminderState;
  subscription?: SubscriptionSnapshot | null;
  subscriptionPlans?: SubscriptionPlan[];
  registeredUsersCount?: number;
  remoteConfig?: RemoteAppConfig | null;
  announcements?: AppAnnouncement[];
  banners?: DynamicBanner[];
  homeAdDismissed?: boolean;
  onDismissHomeAd?: () => void;
  onNavigate: (
    view: ActiveView,
    opts?: { subject?: SubjectKey; topic?: string; tab?: 'pdfs' | 'books'; bookCategory?: BookCategory }
  ) => void;
  onLaunchMock: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
  onStartRecentMistakes: () => void;
  onOpenAuthModal?: () => void;
}

interface DailyOverviewResponse {
  todayDate: string;
  completedTodayFree: boolean;
  dailyFree20?: DailyPaperSummary;
}

const DAILY_AI_EXAMS = [
  { code: 'rrb_ntpc_cbt1', label: 'RRB NTPC' },
  { code: 'ssc_cgl', label: 'SSC CGL' },
  { code: 'ssc_chsl', label: 'SSC CHSL' },
  { code: 'rrb_group_d', label: 'RRB Group D' },
  { code: 'rpf_constable', label: 'RPF Constable' },
  { code: 'up_police', label: 'UP Police' },
] as const;

export function HomeDashboard({
  lang,
  studentUser,
  studentToken,
  questions,
  attempts,
  wrongQuestions,
  bookmarks,
  mockHistory,
  subscription,
  subscriptionPlans = [],
  registeredUsersCount,
  remoteConfig,
  homeAdDismissed = false,
  onDismissHomeAd,
  onNavigate,
  onLaunchMock,
  onStartRecentMistakes,
  onOpenAuthModal,
}: HomeDashboardProps) {
  const [confettiActive, setConfettiActive] = useState(false);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);
  const [dailyOverview, setDailyOverview] = useState<DailyOverviewResponse | null>(null);
  const [dailyPyqCode, setDailyPyqCode] = useState<'rrb_ntpc_cbt1' | 'ssc_cgl'>('rrb_ntpc_cbt1');
  const [dailyMockCode, setDailyMockCode] = useState<string>('ssc_cgl');
  const [continueItems, setContinueItems] = useState<ReaderProgressItem[]>([]);
  const [latestJobs, setLatestJobs] = useState<GovtJobNotification[]>([]);
  const [selectedJobDetail, setSelectedJobDetail] = useState<GovtJobNotification | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const flags = remoteConfig?.featureFlags;
  const aiDostEnabled = flags?.aiDostEnabled !== false;
  const rankingsEnabled = flags?.rankingsEnabled !== false;
  const dailyTestsEnabled = flags?.dailyTestsEnabled !== false;
  const pyqsEnabled = flags?.pyqsEnabled !== false;
  const booksEnabled = flags?.booksEnabled !== false;
  const studyPdfsEnabled = flags?.studyPdfsEnabled !== false;
  const shortNotesEnabled = flags?.shortNotesEnabled !== false;
  const govtJobsEnabled = flags?.govtJobsEnabled !== false;
  const subscriptionsEnabled = flags?.subscriptionsEnabled !== false;

  const firstName = studentUser?.displayName?.trim().split(/\s+/)[0] || 'Aspirant';
  const streakStats = useMemo(() => computeStreakStats(attempts, mockHistory, lang), [attempts, mockHistory, lang]);
  const todayKey = toLocalDateKey(new Date());
  const todayAttempts = useMemo(
    () => attempts.filter((a) => toLocalDateKey(new Date(a.attemptedAt)) === todayKey),
    [attempts, todayKey]
  );
  const dailyTarget = 25;
  const dailyProgressPct = Math.min(100, Math.round((todayAttempts.length / dailyTarget) * 100));
  const recentMistakeIds = useMemo(
    () => getRecentMistakeQuestionIds(wrongQuestions, questions, 5),
    [wrongQuestions, questions]
  );

  useEffect(() => {
    setAvatarFailed(false);
  }, [studentUser?.id, studentUser?.avatarUrl]);

  useEffect(() => {
    let active = true;
    const isAuthenticated = Boolean(studentUser || studentToken);
    const headers: Record<string, string> = {
      'X-ExamRatio-Client': getOrCreateClientId(),
    };
    if (studentToken) headers.Authorization = `Bearer ${studentToken}`;

    if (!isAuthenticated) {
      setDailyOverview(null);
      setContinueItems([]);
    }

    const loadDashboardFeeds = async () => {
      const [dailyRes, contRes, jobsRes] = await Promise.all([
        isAuthenticated ? fetch('/api/daily-tests/overview', { headers }).catch(() => null) : Promise.resolve(null),
        isAuthenticated
          ? fetch('/api/reader/continue-reading', { headers, credentials: 'include' }).catch(() => null)
          : Promise.resolve(null),
        fetch('/api/govt-jobs?limit=6', { headers }).catch(() => null),
      ]);
      if (!active) return;
      if (dailyRes?.ok) {
        const d = (await dailyRes.json().catch(() => null)) as DailyOverviewResponse | null;
        if (d) setDailyOverview(d);
      }
      if (contRes?.ok) {
        const c = (await contRes.json().catch(() => null)) as { items?: ReaderProgressItem[] } | null;
        if (Array.isArray(c?.items)) setContinueItems(c.items.slice(0, 4));
      }
      if (jobsRes?.ok) {
        const j = (await jobsRes.json().catch(() => null)) as { jobs?: GovtJobNotification[] } | null;
        if (Array.isArray(j?.jobs)) setLatestJobs(j.jobs.slice(0, 6));
      }
    };

    void loadDashboardFeeds();
    return () => {
      active = false;
    };
  }, [studentUser, studentToken, mockHistory.length, subscription?.isPremium]);

  const handleLaunchClick = (req: Omit<MockLaunchRequest, 'nonce'>) => {
    playSoundEffect('click');
    onLaunchMock(req);
  };

  // Ordered sections from remoteConfig (excluding live_ca_preview on Home; Current Affairs stays in its dedicated view)
  const orderedSections = useMemo(() => {
    const src =
      Array.isArray(remoteConfig?.homeSections) && remoteConfig.homeSections.length > 0
        ? remoteConfig.homeSections
        : DEFAULT_HOME_SECTIONS;
    return [...src]
      .filter((s) => s.enabled && s.id !== 'live_ca_preview')
      .sort((a, b) => a.order - b.order);
  }, [remoteConfig?.homeSections]);

  // Clean 6 primary Home Grid Cards (2x3 mobile smartphone proportions, 3x2 tablet/desktop)
  const homeGridCards: Array<{
    key: string;
    title: string;
    subtitle: string;
    icon: typeof BookOpen;
    tintClass: string;
    onClick: () => void;
    visible: boolean;
  }> = [
    {
      key: 'books',
      title: lang === 'hi' ? 'बुक्स (BOOKS)' : 'BOOKS',
      subtitle: '400–450p PDFs',
      icon: BookOpen,
      tintClass: 'bg-blue-500/12 text-[#1D4ED8] dark:text-[#60A5FA]',
      visible: booksEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('books', { tab: 'books' });
      },
    },
    {
      key: 'pdf',
      title: 'STUDY PDFs',
      subtitle: 'Formula & Material',
      icon: FileSpreadsheet,
      tintClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
      visible: studyPdfsEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('study_pdfs');
      },
    },
    {
      key: 'govt_jobs',
      title: lang === 'hi' ? 'सरकारी नौकरी' : 'LATEST GOVT JOBS',
      subtitle: 'Vacancies & Dates',
      icon: Briefcase,
      tintClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
      visible: govtJobsEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('govt_jobs');
      },
    },
    {
      key: 'mocks',
      title: lang === 'hi' ? 'मॉक टेस्ट (MOCK TESTS)' : 'MOCK TESTS',
      subtitle: '50Q / 100Q CBT',
      icon: ClipboardCheck,
      tintClass: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-400',
      visible: dailyTestsEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('mocks');
      },
    },
    {
      key: 'pyq',
      title: lang === 'hi' ? 'पिछले साल के पेपर' : 'PREVIOUS YEAR PAPERS',
      subtitle: 'Full Papers + Keys',
      icon: FileText,
      tintClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-400',
      visible: pyqsEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('pyqs', { tab: 'pdfs' });
      },
    },
    {
      key: 'short_notes',
      title: lang === 'hi' ? 'शॉर्ट नोट्स' : 'SHORT NOTES',
      subtitle: '100–200p Subjects',
      icon: NotebookPen,
      tintClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-400',
      visible: shortNotesEnabled,
      onClick: () => {
        playSoundEffect('click');
        onNavigate('short_notes');
      },
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Flagship Redesigned Premium Advertisement (Hidden for verified Premium subscribers; X dismisses per session) */}
      {subscriptionsEnabled && !subscription?.isPremium && !homeAdDismissed && (
        <PremiumSubscriptionAd
          lang={lang}
          plans={subscriptionPlans}
          subscription={subscription}
          registeredUsersCount={registeredUsersCount}
          onUnlockPremium={() => onNavigate('subscription')}
          onClose={onDismissHomeAd}
        />
      )}

      {/* Guest Mode Strip (Visible only when browsing without an account) */}
      {!studentUser && (
        <section className="rounded-2xl border border-[#2563EB]/35 bg-blue-500/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--er-accent-text)]">
              <span className="inline-block w-2 h-2 rounded-full bg-[#2563EB]" />
              <span>
                {pickLang(lang, {
                  en: 'Guest Mode Active',
                  hi: 'गेस्ट मोड सक्रिय',
                  bn: 'গেস্ট মোড চালু',
                  ta: 'விருந்தினர் பயன்முறை',
                })}
              </span>
            </div>
            <p className="text-xs text-[var(--er-text-secondary)]">
              {pickLang(lang, {
                en: 'Browse Homepage, News & Govt Jobs freely. Sign in to unlock Mock Tests, PYQs, Books, Short Notes & Progress Sync.',
                hi: 'होमपेज, समाचार और सरकारी नौकरी देखें। मॉक टेस्ट, PYQ, बुक्स और नोट्स के लिए साइन इन करें।',
                bn: 'হোমপেজ, খবর ও সরকারি চাকরি দেখুন। মক টেস্ট, PYQ ও বইয়ের জন্য সাইন ইন করুন।',
                ta: 'முகப்பு, செய்தி & அரசு வேலைகளைப் பார்க்கலாம். மாதிரித் தேர்வு, PYQ & புத்தகங்களுக்கு உள்நுழையவும்.',
              })}
            </p>
          </div>
          {onOpenAuthModal && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onOpenAuthModal();
              }}
              className="er-btn-primary min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'Sign In / Free Account',
                  hi: 'साइन इन / खाता बनाएं',
                  bn: 'সাইন ইন / অ্যাকাউন্ট',
                  ta: 'உள்நுழை / கணக்கு',
                })}
              </span>
            </button>
          )}
        </section>
      )}

      {/* 1. Personalized Greeting Header */}
      <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] px-4 py-4 sm:px-6 sm:py-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Open Profile"
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#1D4ED8]/12 border-2 border-[#2563EB]/35 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[#2563EB] transition-colors"
            >
              {studentUser?.avatarUrl && !avatarFailed ? (
                <img
                  key={`${studentUser.id}:${studentUser.avatarUrl}`}
                  src={studentUser.avatarUrl}
                  alt={studentUser.displayName || firstName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-lg font-extrabold text-[#1D4ED8]">
                  {(firstName || 'E').charAt(0).toUpperCase()}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)] tracking-tight truncate">
                {pickLang(lang, {
                  en: `Hello, ${firstName}`,
                  hi: `नमस्ते, ${firstName}`,
                  bn: `নমস্কার, ${firstName}`,
                  ta: `வணக்கம், ${firstName}`,
                })}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--er-text-secondary)] mt-0.5">
                <span>
                  {(studentUser?.selectedExams && studentUser.selectedExams.length > 0
                    ? studentUser.selectedExams.slice(0, 2).join(' · ')
                    : 'SSC CGL · RRB NTPC')}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('exam_select')}
                  className="font-semibold text-[var(--er-accent-text)] hover:underline cursor-pointer"
                >
                  Change Goal
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(rankingsEnabled ? 'rankings' : 'analytics')}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-mono-num inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span className="font-bold text-[var(--er-text)]">{streakStats.currentStreak}d</span>
            </button>

            {subscriptionsEnabled && (
              <button
                type="button"
                onClick={() => onNavigate('subscription')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  subscription?.isPremium
                    ? 'bg-[var(--er-card-alt)] border border-[#2563EB]/60 text-[var(--er-accent-text)]'
                    : 'er-btn-primary'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{subscription?.isPremium ? 'PRO Active' : 'Get Pass'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Daily Target Meter */}
        <div className="mt-3.5 pt-3 border-t border-[var(--er-border)] flex items-center gap-3">
          <span className="text-[11px] font-semibold text-[var(--er-text-secondary)] whitespace-nowrap">
            Today: <strong className="font-mono-num text-[var(--er-text)]">{todayAttempts.length}/{dailyTarget} Qs</strong>
          </span>
          <div className="flex-1 h-2 rounded-full bg-[var(--er-track)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${dailyProgressPct}%` }}
            />
          </div>
          <span className="text-[11px] font-mono-num font-bold text-[var(--er-accent-text)]">
            {dailyProgressPct}%
          </span>
        </div>
      </section>

      {/* 2. CORE 6-CARD HOME FEATURE GRID (2x3 mobile smartphone, 3x2 desktop) */}
      <section aria-label="Main Study Sections" className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {homeGridCards.map((card) => {
            const Icon = card.icon;
            if (!card.visible) {
              return (
                <div
                  key={card.key}
                  aria-disabled="true"
                  className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)] opacity-55 p-3.5 sm:p-5 flex flex-col items-center justify-center text-center min-h-[112px] sm:min-h-[144px]"
                >
                  <Icon className="w-6 h-6 text-[var(--er-text-muted)] mb-2" />
                  <div className="text-xs sm:text-sm font-extrabold text-[var(--er-text-muted)] leading-tight">
                    {card.title}
                  </div>
                  <div className="text-[10px] text-[var(--er-text-muted)] mt-1">Disabled</div>
                </div>
              );
            }
            const isGuestLocked = !studentUser && card.key !== 'govt_jobs';
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.onClick}
                data-home-card={card.key}
                className="relative er-press-card group rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] p-3.5 sm:p-5 flex flex-col items-center justify-center text-center gap-2 sm:gap-2.5 shadow-xs min-h-[112px] sm:min-h-[144px] cursor-pointer transition-all"
              >
                {isGuestLocked && (
                  <span
                    aria-label="Login required"
                    title="Sign in required"
                    className="absolute top-2.5 right-2.5 text-[var(--er-text-muted)] group-hover:text-[var(--er-accent-text)] transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                )}
                <div
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${card.tintClass}`}
                >
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="min-w-0 w-full space-y-0.5">
                  <div className="font-display text-xs sm:text-sm font-extrabold text-[var(--er-text)] group-hover:text-[var(--er-accent-text)] leading-tight tracking-tight">
                    {card.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[var(--er-text-muted)] truncate">
                    {card.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. DYNAMIC SUPER-ADMIN ORDERED HOMEPAGE SECTIONS */}
      {orderedSections.map((section) => {
        if (section.id === 'continue_reading' && continueItems.length > 0) {
          return (
            <section key={section.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)] inline-flex items-center gap-2">
                  <BookMarked className="w-5 h-5 text-[var(--er-accent-text)]" />
                  <span>Continue Reading</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('downloads')}
                  className="text-xs font-bold text-[var(--er-accent-text)] hover:underline cursor-pointer"
                >
                  Open Vault
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {continueItems.map((item) => {
                  const pct = Math.min(100, Math.round((item.lastPage / Math.max(1, item.totalPages)) * 100));
                  return (
                    <button
                      key={`${item.itemType}:${item.itemId}`}
                      type="button"
                      onClick={() => {
                        if (item.itemType === 'book') onNavigate('books', { tab: 'books' });
                        else if (item.itemType === 'short_note') onNavigate('short_notes');
                        else if (item.itemType === 'study_pdf') onNavigate('study_pdfs');
                        else onNavigate('pyqs', { tab: 'pdfs' });
                      }}
                      className="text-left p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] space-y-2 cursor-pointer"
                    >
                      <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                        {item.itemType.replace('_', ' ')}
                      </div>
                      <div className="text-xs font-bold text-[var(--er-text)] line-clamp-1">
                        {item.title}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--er-text-muted)]">
                        <span>Page {item.lastPage}/{item.totalPages}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--er-track)] overflow-hidden">
                        <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        }

        if (section.id === 'daily_practice' && dailyTestsEnabled) {
          return (
            <section key={section.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)]">
                  Daily Practice &amp; Quick Mock Tests
                </h2>
                <span className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                  {dailyOverview?.todayDate || todayKey}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="p-4 sm:p-5 rounded-2xl border border-[#2563EB]/45 bg-[var(--er-card)] flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-emerald-600 dark:text-emerald-400 uppercase">
                        FREE DAILY PRACTICE
                      </span>
                      <span className="font-mono-num text-[var(--er-text-muted)]">20 Qs · 15 min</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--er-text)]">
                      {t(lang, 'startDailyPractice')}
                    </h3>
                    <p className="text-xs text-[var(--er-text-secondary)]">
                      Daily mixed Maths, Reasoning, GK, Science &amp; English drill.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchClick({ mode: 'daily_free_20', examCode: 'daily_free_20' })}
                    className="er-btn-primary min-h-[42px] w-full rounded-xl text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>{dailyOverview?.completedTodayFree ? 'Retake Daily 20Q' : 'Start Free 20Q Test'}</span>
                  </button>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[var(--er-accent-text)] uppercase">VERIFIED PYQ PAPER</span>
                      <span className="font-mono-num text-[var(--er-text-muted)]">100 Qs · Daily Set</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--er-text)]">
                      Daily Previous Year Paper
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                      {(
                        [
                          ['rrb_ntpc_cbt1', 'RRB NTPC'],
                          ['ssc_cgl', 'SSC CGL'],
                        ] as const
                      ).map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setDailyPyqCode(code)}
                          className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            dailyPyqCode === code
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[var(--er-text-secondary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchClick({ mode: 'daily_pyq', examCode: dailyPyqCode })}
                    className="er-press-btn min-h-[42px] w-full rounded-xl border border-[#2563EB] bg-[var(--er-card-alt)] hover:bg-[#2563EB] hover:text-white text-[var(--er-accent-text)] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Launch Daily PYQ Paper</span>
                  </button>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl border border-[#2563EB]/45 bg-[var(--er-card)] flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[var(--er-accent-text)] uppercase">DAILY AI MOCK TEST</span>
                      <span className="font-mono-num text-[var(--er-text-muted)]">
                        {subscription?.isPremium ? '2 × 100 Qs Daily' : 'Free 50 Qs Daily'}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--er-text)]">
                      Automated Daily AI Exam Mocks
                    </h3>
                    <div className="grid grid-cols-3 gap-1.5">
                      {DAILY_AI_EXAMS.map((ex) => (
                        <button
                          key={ex.code}
                          type="button"
                          onClick={() => setDailyMockCode(ex.code)}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer truncate ${
                            dailyMockCode === ex.code
                              ? 'bg-[#2563EB] border-[#2563EB] text-white'
                              : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                          }`}
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleLaunchClick({ mode: 'daily_mock', examCode: dailyMockCode, setNumber: 1 })
                        }
                        className="er-btn-primary min-h-[38px] rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Set 1 ({subscription?.isPremium ? '100Q' : '50Q'})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!subscription?.isPremium) {
                            onNavigate('subscription');
                            return;
                          }
                          handleLaunchClick({ mode: 'daily_mock', examCode: dailyMockCode, setNumber: 2 });
                        }}
                        className={`min-h-[38px] rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          subscription?.isPremium
                            ? 'border-[#2563EB] bg-[var(--er-card-alt)] text-[var(--er-accent-text)] hover:bg-[#2563EB] hover:text-white'
                            : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)] hover:border-[#2563EB]'
                        }`}
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>{subscription?.isPremium ? 'Set 2 (100Q)' : 'Set 2 · Pro'}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleLaunchClick({
                          mode: 'daily_mock',
                          examCode: dailyMockCode,
                          openDailyHistory: true,
                        })
                      }
                      className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-[var(--er-accent-text)] hover:underline inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Browse 365-Day Daily Test History</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ExamCategoryIcon kind="railway" size="md" />
                    <div className="min-w-0">
                      <h3 className="font-display text-sm sm:text-base font-bold text-[var(--er-text)]">
                        RRB NTPC &amp; Group D
                      </h3>
                      <p className="text-xs text-[var(--er-text-muted)]">Official CBT-1 &amp; CBT-2 Mocks</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchClick({ mode: 'official', examCode: 'rrb_ntpc_cbt1' })}
                    className="er-btn-primary min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    NTPC CBT-1
                  </button>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ExamCategoryIcon kind="ssc" size="md" />
                    <div className="min-w-0">
                      <h3 className="font-display text-sm sm:text-base font-bold text-[var(--er-text)]">
                        SSC CGL, CHSL &amp; Police
                      </h3>
                      <p className="text-xs text-[var(--er-text-muted)]">Full-Length Tier I &amp; II Mocks</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLaunchClick({ mode: 'official', examCode: 'ssc_cgl' })}
                    className="er-btn-primary min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    SSC CGL
                  </button>
                </div>
              </div>
            </section>
          );
        }

        return null;
      })}

      {/* 5. LATEST GOVERNMENT JOBS SECTION */}
      {govtJobsEnabled && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)] inline-flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[var(--er-accent-text)]" />
                <span>
                  {pickLang(lang, {
                    en: 'Latest Government Jobs',
                    hi: 'नवीनतम सरकारी नौकरियाँ',
                    bn: 'সর্বশেষ সরকারি চাকরি',
                    ta: 'சமீபத்திய அரசு வேலைகள்',
                  })}
                </span>
              </h2>
              <p className="text-[11px] text-[var(--er-text-muted)]">
                Central &amp; State vacancies, admit cards, results &amp; official links
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onNavigate('govt_jobs');
              }}
              className="text-xs font-bold text-[var(--er-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>View All Govt Jobs</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {latestJobs.length === 0 ? (
            <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--er-text-secondary)]">
                Explore verified Central &amp; State government recruitments, exam dates, and official portal links.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('govt_jobs')}
                className="er-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Open Govt Jobs Portal
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {latestJobs.slice(0, 6).map((job) => (
                <div
                  key={job.id}
                  className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 overflow-hidden flex flex-col justify-between transition-colors shadow-xs"
                >
                  <div>
                    <GovtJobPosterBanner job={job} />
                    <div className="p-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          setSelectedJobDetail(job);
                        }}
                        className="text-left block w-full cursor-pointer group"
                      >
                        <h3 className="text-xs sm:text-sm font-extrabold text-[var(--er-text)] group-hover:text-[var(--er-accent-text)] line-clamp-2 leading-snug">
                          {job.title}
                        </h3>
                      </button>
                      <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num text-[var(--er-text-muted)]">
                        <span className="truncate">
                          Posts: <strong className="text-emerald-600 dark:text-emerald-400">{job.vacanciesCount || 'Not Released Yet'}</strong>
                        </span>
                        <span className="truncate">
                          Last: <strong className="text-[var(--er-text)]">{job.lastDate || 'Expected'}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="px-4 pb-3.5 pt-2 border-t border-[var(--er-border)] flex items-center justify-between gap-2">
                    <a
                      href={job.applyUrl || job.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-[var(--er-accent-text)] hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Official Link</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('click');
                        setSelectedJobDetail(job);
                      }}
                      className="text-[11px] font-bold text-[var(--er-text-secondary)] hover:text-[var(--er-accent-text)] cursor-pointer"
                    >
                      12-Section Details →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Quick Study Tools Row */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {aiDostEnabled && (
          <button
            type="button"
            onClick={() => onNavigate('ai_dost')}
            className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] flex items-center gap-2.5 text-left cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
            <span className="text-xs font-bold text-[var(--er-text)] truncate">{t(lang, 'navAiDost')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate('topic_practice')}
          className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] flex items-center gap-2.5 text-left cursor-pointer"
        >
          <Target className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
          <span className="text-xs font-bold text-[var(--er-text)] truncate">Topic Practice</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('wrong')}
          className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <RotateCcw className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
            <span className="text-xs font-bold text-[var(--er-text)] truncate">Wrong Bank</span>
          </span>
          <span className="text-xs font-mono-num font-bold text-[var(--er-accent-text)]">
            {wrongQuestions.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] flex items-center gap-2.5 text-left cursor-pointer"
        >
          <BarChart3 className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
          <span className="text-xs font-bold text-[var(--er-text)] truncate">{t(lang, 'navAnalytics')}</span>
        </button>
      </section>

      {/* Floating Review Recent Mistakes Button */}
      {typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            onClick={onStartRecentMistakes}
            aria-label={t(lang, 'reviewRecentMistakes')}
            className="er-btn-primary fixed bottom-[68px] left-3.5 md:bottom-6 md:left-6 z-30 min-h-[42px] md:min-h-[48px] px-3.5 sm:px-4 md:px-5 py-2 rounded-full shadow-2xl inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="sm:hidden text-xs font-extrabold">Mistakes</span>
            <span className="hidden sm:inline text-xs sm:text-sm">{t(lang, 'reviewRecentMistakes')}</span>
            {recentMistakeIds.length > 0 && (
              <span className="font-mono-num font-extrabold">({recentMistakeIds.length})</span>
            )}
          </button>,
          document.body
        )}

      <StreakConfetti
        active={confettiActive}
        burstKey={confettiBurstKey}
        onComplete={() => setConfettiActive(false)}
      />

      <GovtJobDetailsModal
        job={selectedJobDetail}
        onClose={() => setSelectedJobDetail(null)}
        onLaunchMock={onLaunchMock}
      />
    </div>
  );
}
