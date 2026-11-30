import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BookMarked,
  BookOpen,
  CalendarCheck,
  Check,
  ClipboardCheck,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  Info,
  Landmark,
  Languages,
  Loader2,
  Lock,
  LogIn,
  Menu,
  Moon,
  Newspaper,
  NotebookPen,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { AboutExamRatio } from './components/AboutExamRatio.tsx';
import { AiDostPanel, VedaAiSvgLogo } from './components/AiDostPanel.tsx';
import { CurrentAffairsHub } from './components/CurrentAffairsHub.tsx';
import { DeveloperControlCenter } from './components/DeveloperControlCenter.tsx';
import { DownloadsHub } from './components/DownloadsHub.tsx';
import { BrandLogoBadge } from './components/ExamRatioBrandLogo.tsx';
import { ExamSelectionScreen } from './components/ExamSelectionScreen.tsx';
import { GovtJobsHub } from './components/GovtJobsHub.tsx';
import { HomeDashboard, type ActiveView, type MockLaunchRequest } from './components/HomeDashboard.tsx';
import { LanguageOnboardingModal } from './components/LanguageOnboardingModal.tsx';
import { LiveRankings } from './components/LiveRankings.tsx';
import { MockTestArena } from './components/MockTestArena.tsx';
import { PerformanceAnalytics } from './components/PerformanceAnalytics.tsx';
import { PremiumIntroModal } from './components/PremiumIntroModal.tsx';
import { PremiumNewsHub } from './components/PremiumNewsHub.tsx';
import { PreviousYearPapersHub } from './components/PreviousYearPapersHub.tsx';
import { ProfileSettings } from './components/ProfileSettings.tsx';
import { RecentMistakesSession } from './components/RecentMistakesSession.tsx';
import { ResetPasswordPage } from './components/ResetPasswordPage.tsx';
import { ShortNotesHub } from './components/ShortNotesHub.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { StudentAuthModal } from './components/StudentAuthModal.tsx';
import { StudyPlan } from './components/StudyPlan.tsx';
import { StudyPdfsHub } from './components/StudyPdfsHub.tsx';
import { SubscriptionPage } from './components/SubscriptionPage.tsx';
import { TopicPracticeHub } from './components/TopicPracticeHub.tsx';
import { WrongQuestionsTracker } from './components/WrongQuestionsTracker.tsx';
import { applyRemoteLanguages, getActiveLanguages, isValidLanguage, pickLang, t } from './data/i18n.ts';
import { useDailyStreakReminder } from './hooks/useDailyStreakReminder.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import {
  consumeFirebaseGoogleRedirect,
  getCachedFirebaseIdToken,
  getFreshFirebaseIdToken,
  signOutFirebase,
  subscribeFirebaseAuth,
  syncFirebaseProfileDocs,
  syncFirebaseSubscriptionDoc,
} from './lib/firebase.ts';
import { buildQuestionContext, fetchAiStatus, getOrCreateClientId } from './utils/aiClient.ts';
import {
  authorizeMockTest,
  fetchSubscriptionStatus,
  SubscriptionApiError,
} from './utils/subscriptionClient.ts';
import { getRecentMistakeQuestionIds } from './utils/recentMistakes.ts';
import {
  configureSoundPreferences,
  playSoundEffect,
  triggerHaptic,
} from './utils/soundEffects.ts';
import { computeStreakStats } from './utils/streak.ts';
import {
  BACKDROP_VARIANTS,
  DRAWER_VARIANTS,
  NAV_INDICATOR_TRANSITION,
  NAV_TRANSITION_LOCK_MS,
  POPOVER_VARIANTS,
  prefersReducedMotion,
  SCREEN_VARIANTS,
} from './utils/navigationMotion.ts';
import type {
  AiChatThread,
  AiExplainMode,
  AiQuestionContext,
  AiQuotaInfo,
  AppAnnouncement,
  AppConfigSnapshot,
  AppTheme,
  BookCategory,
  CurrentAffairNote,
  DynamicBanner,
  Language,
  MockAttempt,
  MockBoard,
  PaymentGatewayStatus,
  PracticeMode,
  ProgressAttempt,
  Question,
  StudentAchievement,
  StudentInboxNotification,
  StudentProgressSnapshot,
  StudentUser,
  StudyGoal,
  SubjectKey,
  SubscriptionPlan,
  SubscriptionSnapshot,
  ThemePreference,
  WrongQuestionRecord,
} from './types/exam.ts';

const LOCAL_PROGRESS_KEY = 'examratio_progress_v1';
const LOCAL_LANG_KEY = 'examratio_lang_v1';
const LOCAL_THEME_KEY = 'examratio_theme_v1';
const LOCAL_SOUND_KEY = 'examratio_sound_v1';
const LOCAL_AI_THREADS_KEY = 'examratio_aidost_chats_v1';
const LOCAL_AI_HINGLISH_KEY = 'examratio_aidost_hinglish_v1';
const GUEST_MODE_KEY = 'examratio_guest_mode_v1';

const PROTECTED_VIEWS: ReadonlySet<ActiveView> = new Set<ActiveView>([
  'books',
  'short_notes',
  'study_pdfs',
  'pyqs',
  'mocks',
  'topic_practice',
  'downloads',
  'bookmarks',
  'wrong',
  'rankings',
  'analytics',
  'study_plan',
  'recent_mistakes',
  'subscription',
  'ai_dost',
  'exam_select',
]);

interface PendingAuthRedirect {
  view: ActiveView;
  opts?: { subject?: SubjectKey; topic?: string; tab?: 'pdfs' | 'books'; bookCategory?: BookCategory };
  mockReq?: Omit<MockLaunchRequest, 'nonce'>;
  recentMistakes?: boolean;
  planId?: string;
}

const VALID_URL_VIEWS: ReadonlySet<ActiveView> = new Set<ActiveView>([
  'dashboard',
  'books',
  'study_pdfs',
  'short_notes',
  'downloads',
  'pyqs',
  'topic_practice',
  'mocks',
  'govt_jobs',
  'news',
  'analytics',
  'wrong',
  'bookmarks',
  'study_plan',
  'recent_mistakes',
  'current_affairs',
  'rankings',
  'exam_select',
  'ai_dost',
  'subscription',
  'profile',
  'about',
  'admin',
]);

function parseInitialUrlView(): ActiveView | 'login' | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'resetPassword' && params.get('oobCode')) return null;

  const rawParam =
    params.get('view') ||
    params.get('tab') ||
    window.location.hash.replace(/^#\/?/, '').split('?')[0] ||
    '';
  const cleaned = rawParam.trim().toLowerCase();
  if (!cleaned) return null;

  const aliases: Record<string, ActiveView | 'login'> = {
    home: 'dashboard',
    pyq: 'pyqs',
    mock: 'mocks',
    mock_tests: 'mocks',
    ai: 'ai_dost',
    veda: 'ai_dost',
    jobs: 'govt_jobs',
    premium: 'subscription',
    settings: 'profile',
    login: 'login',
    signup: 'login',
    register: 'login',
  };
  const resolved = aliases[cleaned] ?? (cleaned as ActiveView);
  if (resolved === 'login') return 'login';
  return VALID_URL_VIEWS.has(resolved as ActiveView) ? (resolved as ActiveView) : null;
}

function getStudyAccessContextMessage(targetView: ActiveView, lang: Language): string {
  const labels: Partial<Record<ActiveView, string>> = {
    mocks: 'Mock Tests & Live CBT Arena',
    pyqs: 'Previous Year Papers & Shift Practice',
    books: 'Complete 400+ Page Reference Books',
    short_notes: 'Subject-Wise Short Notes',
    study_pdfs: 'Study PDFs & Formula Sheets',
    topic_practice: 'Topic-Wise Practice Engine',
    downloads: 'Offline Downloads & Saved Vault',
    bookmarks: 'Saved Bookmarks',
    wrong: 'Wrong Questions Tracker',
    recent_mistakes: 'Recent Mistakes Review',
    rankings: 'All-India Rankings & Badges',
    analytics: 'Performance Analytics',
    study_plan: 'Personal Study Plan & Goals',
    subscription: 'Premium Membership & Plans',
    ai_dost: 'VEDA AI Tutor',
    exam_select: 'Target Exam Preferences',
  };
  const featureName = labels[targetView] || 'ExamRatio Study Tools';
  return pickLang(lang, {
    en: `Sign in or create a free account to open ${featureName} and sync your scores & progress.`,
    hi: `${featureName} खोलने और अपना स्कोर व प्रगति सिंक करने के लिए साइन इन या नया खाता बनाएं।`,
    bn: `${featureName} খুলতে এবং আপনার স্কোর ও অগ্রগতি সেভ করতে সাইন ইন বা অ্যাকাউন্ট তৈরি করুন।`,
    ta: `${featureName} திறக்க மற்றும் உங்கள் மதிப்பெண்களைச் சேமிக்க உள்நுழையவும்.`,
  });
}

const EMPTY_PROGRESS: StudentProgressSnapshot = {
  attempts: [],
  wrongQuestions: [],
  bookmarks: [],
  mockHistory: [],
  studyGoals: [],
};

function loadSavedAiThreads(): AiChatThread[] {
  try {
    const raw = localStorage.getItem(LOCAL_AI_THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiChatThread[]) : [];
  } catch {
    return [];
  }
}

function loadSavedHinglishPref(): boolean {
  try {
    const raw = localStorage.getItem(LOCAL_AI_HINGLISH_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function loadSavedLanguage(): Language | null {
  try {
    const raw = localStorage.getItem(LOCAL_LANG_KEY);
    return isValidLanguage(raw) ? raw : null;
  } catch {
    return null;
  }
}

function loadSavedThemePreference(): ThemePreference | null {
  try {
    const raw = localStorage.getItem(LOCAL_THEME_KEY);
    return raw === 'system' || raw === 'dark' || raw === 'light' ? raw : null;
  } catch {
    return null;
  }
}

function getSystemTheme(): AppTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function loadSavedSoundPrefs(): { enabled: boolean; volume: number } {
  try {
    const raw = localStorage.getItem(LOCAL_SOUND_KEY);
    if (!raw) return { enabled: true, volume: 0.6 };
    const parsed = JSON.parse(raw) as { enabled?: boolean; volume?: number };
    return {
      enabled: parsed.enabled !== false,
      volume: Math.max(0, Math.min(1, Number(parsed.volume ?? 0.6))),
    };
  } catch {
    return { enabled: true, volume: 0.6 };
  }
}

function loadLocalProgress(): StudentProgressSnapshot {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!raw) return EMPTY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<StudentProgressSnapshot>;
    return {
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      wrongQuestions: Array.isArray(parsed.wrongQuestions) ? parsed.wrongQuestions : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      mockHistory: Array.isArray(parsed.mockHistory) ? parsed.mockHistory : [],
      studyGoals: Array.isArray(parsed.studyGoals) ? parsed.studyGoals : [],
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export default function App() {
  const [initialUrlTarget] = useState<ActiveView | 'login' | null>(() => parseInitialUrlView());
  const [showSplash, setShowSplash] = useState(true);
  const [view, setView] = useState<ActiveView>(() =>
    initialUrlTarget && initialUrlTarget !== 'login' && !PROTECTED_VIEWS.has(initialUrlTarget)
      ? initialUrlTarget
      : 'dashboard'
  );
  const [recentMistakeSessionIds, setRecentMistakeSessionIds] = useState<string[]>([]);
  const [recentMistakeSessionKey, setRecentMistakeSessionKey] = useState<number>(0);
  const [mockLaunchRequest, setMockLaunchRequest] = useState<MockLaunchRequest | null>(null);

  const [initialSavedLang] = useState<Language | null>(() => loadSavedLanguage());
  const [lang, setLang] = useState<Language>(() => initialSavedLang ?? 'en');
  const [showLanguageOnboarding, setShowLanguageOnboarding] = useState<boolean>(
    () => initialSavedLang === null
  );

  const [themePreference, setThemePreference] = useState<ThemePreference>(
    () => loadSavedThemePreference() ?? 'system'
  );
  const [systemTheme, setSystemTheme] = useState<AppTheme>(() => getSystemTheme());
  const theme: AppTheme = themePreference === 'system' ? systemTheme : themePreference;
  const initialSound = useMemo(() => loadSavedSoundPrefs(), []);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialSound.enabled);
  const [soundVolume, setSoundVolume] = useState<number>(initialSound.volume);
  const [showStartupAd, setShowStartupAd] = useState<boolean>(false);
  const [homeAdDismissed, setHomeAdDismissed] = useState<boolean>(false);
  const [initialAdPlanId, setInitialAdPlanId] = useState<string | undefined>(undefined);
  const startupAdEvaluatedRef = useRef<boolean>(false);

  // Global app config, announcements, banners & notification inbox from backend
  const [appConfig, setAppConfig] = useState<AppConfigSnapshot | null>(null);
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [banners, setBanners] = useState<DynamicBanner[]>([]);
  const [inboxNotifications, setInboxNotifications] = useState<StudentInboxNotification[]>([]);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState<boolean>(false);
  const [dismissedNotifOffBar, setDismissedNotifOffBar] = useState<boolean>(false);
  const [notifDeniedHelpOpen, setNotifDeniedHelpOpen] = useState<boolean>(false);

  // Data fetched from SQLite backend
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentAffairs, setCurrentAffairs] = useState<CurrentAffairNote[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  // Auth state (persistent HttpOnly cookie + Firebase Auth persistence + Guest Mode)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [studentToken, setStudentToken] = useState<string | null>(null);
  const [studentUser, setStudentUser] = useState<StudentUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authSkipped, setAuthSkipped] = useState<boolean>(() => {
    if (initialUrlTarget === 'login') return false;
    if (initialUrlTarget) return true;
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(GUEST_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authInitialView, setAuthInitialView] = useState<'login' | 'register' | 'forgot_password'>('login');
  const [authPrefillEmail, setAuthPrefillEmail] = useState<string>('');
  const [authContextMessage, setAuthContextMessage] = useState<string>(() =>
    initialUrlTarget && initialUrlTarget !== 'login' && PROTECTED_VIEWS.has(initialUrlTarget)
      ? getStudyAccessContextMessage(initialUrlTarget, initialSavedLang ?? 'en')
      : ''
  );
  const [pendingAuthRedirect, setPendingAuthRedirect] = useState<PendingAuthRedirect | null>(() =>
    initialUrlTarget && initialUrlTarget !== 'login' && PROTECTED_VIEWS.has(initialUrlTarget)
      ? { view: initialUrlTarget }
      : null
  );
  const pendingAuthRedirectRef = useRef<PendingAuthRedirect | null>(pendingAuthRedirect);
  pendingAuthRedirectRef.current = pendingAuthRedirect;
  const pendingAfterOnboardingRef = useRef<PendingAuthRedirect | null>(null);
  const [resetOobCode, setResetOobCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');
    return mode === 'resetPassword' && code && code.trim() ? code.trim() : null;
  });

  // Student progress (synced with SQLite)
  const [progress, setProgress] = useState<StudentProgressSnapshot>(loadLocalProgress);

  // Header popovers, drawer, search modal & iOS install guide modal
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<
    Array<{
      id: string;
      type: string;
      title: string;
      subtitle: string;
      badge: string;
      isFree: boolean;
      targetView: string;
    }>
  >([]);
  const [showIOSInstallModal, setShowIOSInstallModal] = useState(false);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const navLockRef = useRef<boolean>(false);
  const navLockTimerRef = useRef<number | null>(null);
  const pendingScrollTopRef = useRef<boolean>(false);

  // AI Solutions Tutor state
  const [aiThreads, setAiThreads] = useState<AiChatThread[]>(loadSavedAiThreads);
  const [activeAiThreadId, setActiveAiThreadId] = useState<string | null>(
    () => loadSavedAiThreads()[0]?.id ?? null
  );
  const [aiMode, setAiMode] = useState<AiExplainMode>('step_by_step');
  const [preferHinglish, setPreferHinglish] = useState<boolean>(loadSavedHinglishPref);
  const [aiQuota, setAiQuota] = useState<AiQuotaInfo | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionSnapshot | null>(null);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [paymentGateway, setPaymentGateway] = useState<PaymentGatewayStatus>({
    configured: false,
    webhookConfigured: false,
    provider: 'razorpay',
    keyId: null,
    merchantUpiId: 'mikeyhume1@okaxis',
    supportedUpiApps: ['gpay', 'phonepe', 'paytm', 'other'],
    missingCredentials: [],
  });
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [pendingAiQuestion, setPendingAiQuestion] = useState<{
    context: AiQuestionContext;
    nonce: number;
  } | null>(null);
  const [mockRunning, setMockRunning] = useState(false);
  const [pyqPaperMode, setPyqPaperMode] = useState(false);
  const [pyqsTabRequest, setPyqsTabRequest] = useState<{
    tab: 'pdfs' | 'books';
    bookCategory?: BookCategory;
    nonce: number;
  } | null>(null);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const buildStudentHeaders = useCallback(
    (json = false, explicitToken?: string | null): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (json) headers['Content-Type'] = 'application/json';
      const tok = explicitToken !== undefined ? explicitToken : studentToken;
      if (tok) headers.Authorization = `Bearer ${tok}`;
      const fbTok = getCachedFirebaseIdToken();
      if (fbTok) headers['X-Firebase-Id-Token'] = fbTok;
      return headers;
    },
    [studentToken]
  );

  const streakStats = useMemo(
    () => computeStreakStats(progress.attempts, progress.mockHistory, lang),
    [progress.attempts, progress.mockHistory, lang]
  );
  const streakReminder = useDailyStreakReminder(
    streakStats.practicedToday,
    streakStats.currentStreak,
    lang,
    studentToken,
    studentUser?.id ?? null
  );

  // Reset header/drawer avatar fallback whenever active user or avatar URL changes
  useEffect(() => {
    setHeaderAvatarFailed(false);
  }, [studentUser?.id, studentUser?.avatarUrl]);

  // Follow OS prefers-color-scheme dynamically when set to 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Sync dark/light class & sound engine preferences
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(LOCAL_THEME_KEY, themePreference);
    } catch {
      // ignore
    }
  }, [theme, themePreference]);

  useEffect(() => {
    configureSoundPreferences(soundEnabled, soundVolume);
    try {
      localStorage.setItem(LOCAL_SOUND_KEY, JSON.stringify({ enabled: soundEnabled, volume: soundVolume }));
    } catch {
      // ignore
    }
  }, [soundEnabled, soundVolume]);

  // Persist language choice and sync <html lang="...">
  useEffect(() => {
    document.documentElement.lang = lang;
    if (!showLanguageOnboarding) {
      try {
        localStorage.setItem(LOCAL_LANG_KEY, lang);
      } catch {
        // ignore
      }
    }
  }, [lang, showLanguageOnboarding]);

  const syncServerPreferences = useCallback(
    async (next: { theme?: AppTheme; language?: Language; soundEnabled?: boolean; soundVolume?: number }) => {
      if (!studentUser) return;
      try {
        await fetch('/api/auth/preferences', {
          method: 'PUT',
          credentials: 'include',
          headers: buildStudentHeaders(true),
          body: JSON.stringify({
            theme: next.theme ?? theme,
            language: next.language ?? lang,
            soundEnabled: next.soundEnabled ?? soundEnabled,
            soundVolume: next.soundVolume ?? soundVolume,
          }),
        });
      } catch {
        // ignore offline transient errors
      }
    },
    [studentUser, theme, lang, soundEnabled, soundVolume, buildStudentHeaders]
  );

  const handleSelectLanguage = useCallback(
    (nextLang: Language) => {
      playSoundEffect('click');
      setLang(nextLang);
      setLangMenuOpen(false);
      setShowLanguageOnboarding(false);
      try {
        localStorage.setItem(LOCAL_LANG_KEY, nextLang);
      } catch {
        // ignore
      }
      void syncServerPreferences({ language: nextLang });
    },
    [syncServerPreferences]
  );

  const handleConfirmOnboardingLang = useCallback(
    (chosenLang: Language) => {
      playSoundEffect('click');
      setLang(chosenLang);
      setShowLanguageOnboarding(false);
      try {
        localStorage.setItem(LOCAL_LANG_KEY, chosenLang);
      } catch {
        // ignore
      }
      void syncServerPreferences({ language: chosenLang });
    },
    [syncServerPreferences]
  );

  const handleChangeTheme = useCallback(
    (nextTheme: ThemePreference) => {
      playSoundEffect('click');
      triggerHaptic(8);
      setThemePreference(nextTheme);
      const resolvedNext: AppTheme = nextTheme === 'system' ? getSystemTheme() : nextTheme;
      void syncServerPreferences({ theme: resolvedNext });
    },
    [syncServerPreferences]
  );

  const handleChangeSoundPrefs = useCallback(
    (enabled: boolean, volume: number) => {
      setSoundEnabled(enabled);
      setSoundVolume(volume);
      configureSoundPreferences(enabled, volume);
      if (enabled) playSoundEffect('click');
      void syncServerPreferences({ soundEnabled: enabled, soundVolume: volume });
    },
    [syncServerPreferences]
  );

  // Close popovers on outside click
  useEffect(() => {
    if (!notificationsOpen && !langMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notificationsOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (langMenuOpen && langMenuRef.current && !langMenuRef.current.contains(target)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notificationsOpen, langMenuOpen]);

  useEffect(() => {
    if (!studentUser) {
      try {
        localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
      } catch {
        // ignore
      }
    }
  }, [progress, studentUser]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        let imageCount = 0;
        const compactThreads = aiThreads.slice(0, 20).map((th) => ({
          ...th,
          messages: th.messages.slice(-20).map((m) => {
            if (m.imageDataUrl) {
              imageCount++;
              if (imageCount > 3) {
                const { imageDataUrl: _omit, ...rest } = m;
                return rest;
              }
            }
            return m;
          }),
        }));
        localStorage.setItem(LOCAL_AI_THREADS_KEY, JSON.stringify(compactThreads));
      } catch {
        // ignore storage quota errors
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [aiThreads]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_AI_HINGLISH_KEY, String(preferHinglish));
    } catch {
      // ignore
    }
  }, [preferHinglish]);

  const fetchServerProgress = useCallback(
    async (explicitToken?: string | null) => {
      try {
        const res = await fetch('/api/progress', {
          credentials: 'include',
          headers: buildStudentHeaders(false, explicitToken),
        });
        if (!res.ok) return;
        const data = (await res.json()) as Partial<StudentProgressSnapshot>;
        setProgress({
          attempts: Array.isArray(data.attempts) ? data.attempts : [],
          wrongQuestions: Array.isArray(data.wrongQuestions) ? data.wrongQuestions : [],
          bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
          mockHistory: Array.isArray(data.mockHistory) ? data.mockHistory : [],
          studyGoals: Array.isArray(data.studyGoals) ? data.studyGoals : [],
        });
      } catch {
        // ignore
      }
    },
    [buildStudentHeaders]
  );

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await fetch('/api/announcements');
      if (!res.ok) return;
      const data = (await res.json()) as { announcements?: AppAnnouncement[] };
      if (Array.isArray(data.announcements)) {
        setAnnouncements(data.announcements);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const fetchNotificationInbox = useCallback(
    async (explicitToken?: string | null) => {
      if (!studentUser && !explicitToken) return;
      try {
        const res = await fetch('/api/notifications/inbox', {
          credentials: 'include',
          headers: buildStudentHeaders(false, explicitToken),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { notifications?: StudentInboxNotification[] };
        if (Array.isArray(data.notifications)) {
          setInboxNotifications(data.notifications);
        }
      } catch {
        // ignore transient error
      }
    },
    [studentUser, buildStudentHeaders]
  );

  const handleMarkNotificationsRead = useCallback(
    async (id = 'all') => {
      const nowIso = new Date().toISOString();
      setInboxNotifications((prev) =>
        prev.map((n) => (id === 'all' || n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n))
      );
      if (!studentUser && !studentToken) return;
      try {
        await fetch('/api/notifications/read', {
          method: 'POST',
          credentials: 'include',
          headers: buildStudentHeaders(true),
          body: JSON.stringify({ id }),
        });
      } catch {
        // ignore
      }
    },
    [studentUser, studentToken, buildStudentHeaders]
  );

  const applyRemoteThemeAndBranding = useCallback((cfg: AppConfigSnapshot) => {
    applyRemoteLanguages(cfg.languages);
    const branding = cfg.remoteConfig?.branding;
    if (!branding) return;

    const appName = branding.appName?.trim() || 'ExamRatio';
    document.title = `${appName} — ${branding.tagline?.trim() || 'SSC & Railway Exam Prep'}`;

    const root = document.documentElement;
    const isHex = (v: string | undefined | null): v is string =>
      typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
    const tokens = branding.themeTokens;
    const activePrimary = tokens && isHex(tokens.primaryColor) ? tokens.primaryColor.trim() : branding.primaryColor;

    if (isHex(activePrimary)) {
      const hex = activePrimary.trim();
      root.style.setProperty('--er-accent', hex);
      root.style.setProperty('--er-accent-hover', hex);
      if (root.classList.contains('dark')) {
        root.style.setProperty('--er-accent-text', hex);
      } else {
        root.style.removeProperty('--er-accent-text');
      }
    } else {
      root.style.removeProperty('--er-accent');
      root.style.removeProperty('--er-accent-hover');
      root.style.removeProperty('--er-accent-text');
    }

    const activeNavBg =
      tokens && isHex(tokens.secondaryColor)
        ? tokens.secondaryColor.trim()
        : isHex(branding.secondaryColor)
        ? branding.secondaryColor.trim()
        : null;
    if (activeNavBg && !root.classList.contains('dark')) {
      root.style.setProperty('--er-nav-bg', activeNavBg);
    } else {
      root.style.removeProperty('--er-nav-bg');
    }

    if (tokens && !root.classList.contains('dark')) {
      if (isHex(tokens.backgroundColor)) root.style.setProperty('--er-bg', tokens.backgroundColor.trim());
      else root.style.removeProperty('--er-bg');
      if (isHex(tokens.surfaceColor)) root.style.setProperty('--er-card', tokens.surfaceColor.trim());
      else root.style.removeProperty('--er-card');
      if (isHex(tokens.textPrimary)) root.style.setProperty('--er-text', tokens.textPrimary.trim());
      else root.style.removeProperty('--er-text');
      if (isHex(tokens.textSecondary)) root.style.setProperty('--er-text-secondary', tokens.textSecondary.trim());
      else root.style.removeProperty('--er-text-secondary');
      if (isHex(tokens.cardBorderColor)) root.style.setProperty('--er-border', tokens.cardBorderColor.trim());
      else root.style.removeProperty('--er-border');
    } else {
      root.style.removeProperty('--er-bg');
      root.style.removeProperty('--er-card');
      root.style.removeProperty('--er-text');
      root.style.removeProperty('--er-text-secondary');
      root.style.removeProperty('--er-border');
    }

    if (
      branding.logoUrl &&
      (branding.logoUrl.trim().startsWith('https://') || branding.logoUrl.trim().startsWith('/'))
    ) {
      const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (iconEl) iconEl.href = branding.logoUrl.trim();
    }

    if (branding.fontPreset === 'manrope_dmsans') {
      root.style.setProperty('--font-display', '"Manrope", "Plus Jakarta Sans", system-ui, sans-serif');
      root.style.setProperty('--font-sans', '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif');
    } else if (branding.fontPreset === 'system') {
      root.style.setProperty('--font-display', 'system-ui, -apple-system, sans-serif');
      root.style.setProperty('--font-sans', 'system-ui, -apple-system, sans-serif');
    } else {
      root.style.removeProperty('--font-display');
      root.style.removeProperty('--font-sans');
    }
  }, []);

  const loadAppConfig = useCallback(async (): Promise<AppConfigSnapshot | null> => {
    try {
      const res = await fetch('/api/app/config');
      if (!res.ok) return null;
      const data = (await res.json()) as AppConfigSnapshot;
      setAppConfig(data);
      applyRemoteThemeAndBranding(data);
      if (!loadSavedThemePreference() && (data.defaultTheme === 'dark' || data.defaultTheme === 'light')) {
        setThemePreference('system');
      }
      if (!loadSavedLanguage() && isValidLanguage(data.defaultLanguage)) {
        setLang(data.defaultLanguage);
      }
      return data;
    } catch {
      return null;
    }
  }, [applyRemoteThemeAndBranding]);

  // Re-apply remote theme tokens whenever light/dark mode toggles
  useEffect(() => {
    if (appConfig) {
      applyRemoteThemeAndBranding(appConfig);
    }
  }, [theme, appConfig, applyRemoteThemeAndBranding]);

  // Boot session via persistent HttpOnly cookie or Firebase Auth persistence (incl. Google redirect)
  useEffect(() => {
    let active = true;
    const applyLoadedUser = (user: StudentUser, token: string | null) => {
      if (!active) return;
      if (token) setStudentToken(token);
      setStudentUser(user);
      setAuthSkipped(false);
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
      } catch {
        // ignore
      }
      if (user.preferences) {
        const p = user.preferences;
        if (!loadSavedThemePreference() && (p.theme === 'dark' || p.theme === 'light')) {
          setThemePreference(p.theme);
        }
        if (isValidLanguage(p.language)) {
          setLang(p.language);
          setShowLanguageOnboarding(false);
        }
        setSoundEnabled(p.soundEnabled !== false);
        setSoundVolume(Number(p.soundVolume ?? 0.6));
        configureSoundPreferences(p.soundEnabled !== false, Number(p.soundVolume ?? 0.6));
      }
      void fetchServerProgress(token);

      const pending = pendingAuthRedirectRef.current;
      if (pending) {
        pendingAuthRedirectRef.current = null;
        setPendingAuthRedirect(null);
        setAuthContextMessage('');
        if (!user.examOnboardingDone) {
          pendingAfterOnboardingRef.current = pending;
        } else {
          if (pending.view === 'books') {
            setPyqsTabRequest({ tab: 'books', bookCategory: pending.opts?.bookCategory, nonce: Date.now() });
          } else if (pending.view === 'pyqs' && pending.opts?.tab) {
            setPyqsTabRequest({ tab: pending.opts.tab, bookCategory: pending.opts.bookCategory, nonce: Date.now() });
          }
          if (pending.mockReq) setMockLaunchRequest({ ...pending.mockReq, nonce: Date.now() });
          if (pending.planId) setInitialAdPlanId(pending.planId);
          setView(pending.view);
        }
      }
    };

    const bootstrap = async () => {
      await loadAppConfig();
      let restored = false;

      try {
        const redirectAuth = await consumeFirebaseGoogleRedirect();
        if (redirectAuth?.idToken) {
          const fbRes = await fetch('/api/auth/firebase-session', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-ExamRatio-Client': getOrCreateClientId(),
            },
            body: JSON.stringify({ idToken: redirectAuth.idToken }),
          });
          if (fbRes.ok) {
            const fbData = (await fbRes.json()) as { token?: string; user?: StudentUser };
            if (fbData.user) {
              applyLoadedUser(fbData.user, fbData.token || null);
              restored = true;
            }
          }
        }
      } catch {
        // ignore redirect exchange failure
      }

      if (!restored) {
        try {
          const res = await fetch('/api/auth/me', {
            credentials: 'include',
            headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
          });
          if (res.ok) {
            const data = (await res.json()) as { user?: StudentUser };
            if (data.user) {
              applyLoadedUser(data.user, null);
              restored = true;
            }
          }
        } catch {
          // try Firebase silent rehydration below
        }
      }

      if (!restored) {
        try {
          const fbIdToken = await getFreshFirebaseIdToken();
          if (fbIdToken) {
            const fbRes = await fetch('/api/auth/firebase-session', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-ExamRatio-Client': getOrCreateClientId(),
              },
              body: JSON.stringify({ idToken: fbIdToken }),
            });
            if (fbRes.ok) {
              const fbData = (await fbRes.json()) as { token?: string; user?: StudentUser };
              if (fbData.user) {
                applyLoadedUser(fbData.user, fbData.token || null);
                restored = true;
              }
            }
          }
        } catch {
          // continue as guest
        }
      }

      if (active && !restored && pendingAuthRedirectRef.current) {
        setAuthInitialView('login');
        setAuthModalOpen(true);
      }

      if (active) setAuthChecking(false);
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [loadAppConfig, fetchServerProgress]);

  const refreshAiStatus = useCallback(async () => {
    try {
      const status = await fetchAiStatus(studentToken);
      setAiQuota(status.quota);
    } catch {
      // ignore transient error
    }
  }, [studentToken]);

  const refreshSubscriptionStatus = useCallback(async () => {
    try {
      const data = await fetchSubscriptionStatus(studentToken);
      setSubscription(data.subscription);
      setSubscriptionPlans(data.plans);
      setPaymentGateway(data.paymentGateway);
      setAiQuota((prev) =>
        prev ? { ...prev, isPremium: data.subscription.isPremium } : prev
      );
      setStudentUser((prev) =>
        prev ? { ...prev, isPremium: data.subscription.isPremium } : prev
      );
      void syncFirebaseSubscriptionDoc(data.subscription).catch(() => undefined);
    } catch {
      // ignore transient error
    }
  }, [studentToken]);

  useEffect(() => {
    void refreshAiStatus();
  }, [refreshAiStatus, studentUser?.id]);

  // Keep Firestore user profile & subscription docs synchronized when a Firebase session is active
  useEffect(() => {
    if (!studentUser) return;
    const unsub = subscribeFirebaseAuth((fbUser) => {
      if (fbUser) {
        void syncFirebaseProfileDocs(studentUser).catch(() => undefined);
        if (subscription) {
          void syncFirebaseSubscriptionDoc(subscription).catch(() => undefined);
        }
      }
    });
    return () => unsub();
  }, [studentUser, subscription]);

  useEffect(() => {
    void refreshSubscriptionStatus();
  }, [refreshSubscriptionStatus, studentUser?.id]);

  useEffect(() => {
    void fetchAnnouncements();
  }, [fetchAnnouncements]);

  useEffect(() => {
    if (studentUser) {
      void fetchNotificationInbox();
    } else {
      setInboxNotifications([]);
    }
  }, [studentUser, fetchNotificationInbox]);

  // Show Subscription Advertisement popup cleanly on fresh app open (dismissible with X)
  useEffect(() => {
    if (startupAdEvaluatedRef.current) return;
    if (showSplash || authChecking || showLanguageOnboarding) return;
    if (!studentUser || !studentUser.examOnboardingDone || view === 'admin' || view === 'ai_dost') return;

    const flags = appConfig?.remoteConfig?.featureFlags;
    const activeIsPremium = Boolean(subscription?.isPremium ?? studentUser?.isPremium);
    if (activeIsPremium || flags?.subscriptionsEnabled === false) {
      startupAdEvaluatedRef.current = true;
      return;
    }

    startupAdEvaluatedRef.current = true;
    const timer = window.setTimeout(() => {
      setShowStartupAd(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    showSplash,
    authChecking,
    showLanguageOnboarding,
    studentUser,
    view,
    appConfig,
    subscription?.isPremium,
  ]);

  const handleAuthorizeMock = useCallback(
    async (board: MockBoard): Promise<{ allowed: boolean; mockToken?: string }> => {
      try {
        const res = await authorizeMockTest(board, studentToken);
        setSubscription(res.subscription);
        return { allowed: Boolean(res.allowed), mockToken: res.mockToken };
      } catch (err) {
        if (err instanceof SubscriptionApiError && err.subscription) {
          setSubscription(err.subscription);
        } else {
          void refreshSubscriptionStatus();
        }
        return { allowed: false };
      }
    },
    [studentToken, refreshSubscriptionStatus]
  );

  const handleSubscriptionUpdated = useCallback(
    (nextSub: SubscriptionSnapshot, nextQuota?: AiQuotaInfo) => {
      setSubscription(nextSub);
      if (nextQuota) {
        setAiQuota(nextQuota);
      } else {
        setAiQuota((prev) => (prev ? { ...prev, isPremium: nextSub.isPremium } : prev));
      }
      setStudentUser((prev) => (prev ? { ...prev, isPremium: nextSub.isPremium } : prev));
      void syncFirebaseSubscriptionDoc(nextSub).catch(() => undefined);
    },
    []
  );

  const handleAskAiExplain = useCallback(
    (question: Question, selectedIndex?: number | null) => {
      playSoundEffect('click');
      const context = buildQuestionContext(question, lang, selectedIndex);
      setPendingAiQuestion({ context, nonce: Date.now() });
      setAiDrawerOpen(true);
    },
    [lang]
  );

  const fetchQuestions = useCallback(
    async (explicitToken?: string | null) => {
      const hasAuth = Boolean(studentUser || explicitToken || studentToken || adminToken);
      if (!hasAuth) {
        setQuestions([]);
        setLoadError('');
        setLoadingData(false);
        return;
      }
      try {
        const headers = buildStudentHeaders(false, explicitToken);
        if (adminToken) headers['X-Admin-Token'] = adminToken;
        const res = await fetch('/api/questions', {
          credentials: 'include',
          headers,
        });
        if (res.status === 401) {
          setQuestions([]);
          setLoadError('');
          return;
        }
        if (!res.ok) throw new Error('Failed to load question bank.');
        const data = await res.json();
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
        setLoadError('');
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to reach server.');
      } finally {
        setLoadingData(false);
      }
    },
    [studentUser, studentToken, adminToken, buildStudentHeaders]
  );

  const fetchCurrentAffairs = useCallback(async () => {
    try {
      const res = await fetch('/api/current-affairs');
      if (!res.ok) return;
      const data = await res.json();
      setCurrentAffairs(Array.isArray(data.notes) ? data.notes : []);
    } catch {
      // ignore
    }
  }, []);

  const fetchBanners = useCallback(async () => {
    try {
      const res = await fetch('/api/banners');
      if (!res.ok) return;
      const data = await res.json();
      setBanners(Array.isArray(data.banners) ? data.banners : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchQuestions();
    void fetchCurrentAffairs();
    void fetchBanners();
  }, [fetchQuestions, fetchCurrentAffairs, fetchBanners]);

  const releaseNavigationLock = useCallback(() => {
    navLockRef.current = false;
    if (navLockTimerRef.current !== null) {
      window.clearTimeout(navLockTimerRef.current);
      navLockTimerRef.current = null;
    }
  }, []);

  const acquireNavigationLock = useCallback(() => {
    navLockRef.current = true;
    if (navLockTimerRef.current !== null) {
      window.clearTimeout(navLockTimerRef.current);
    }
    const lockMs = prefersReducedMotion() ? 40 : NAV_TRANSITION_LOCK_MS;
    navLockTimerRef.current = window.setTimeout(() => {
      navLockRef.current = false;
      navLockTimerRef.current = null;
    }, lockMs);
  }, []);

  useEffect(() => {
    return () => {
      if (navLockTimerRef.current !== null) {
        window.clearTimeout(navLockTimerRef.current);
      }
    };
  }, []);

  const currentScreenKey =
    view === 'recent_mistakes'
      ? `recent_mistakes:${recentMistakeSessionKey}`
      : view;

  const executePendingRedirect = useCallback(
    (redirect: PendingAuthRedirect) => {
      if (redirect.recentMistakes) {
        const top5Ids = getRecentMistakeQuestionIds(progress.wrongQuestions, questions, 5);
        setRecentMistakeSessionIds(top5Ids);
        setRecentMistakeSessionKey((k) => k + 1);
        setView('recent_mistakes');
        return;
      }
      if (redirect.planId) {
        setInitialAdPlanId(redirect.planId);
      }
      if (redirect.mockReq) {
        setMockLaunchRequest({ ...redirect.mockReq, nonce: Date.now() });
        setView('mocks');
        return;
      }
      if (redirect.view === 'books') {
        setPyqsTabRequest({ tab: 'books', bookCategory: redirect.opts?.bookCategory, nonce: Date.now() });
      } else if (redirect.view === 'pyqs' && redirect.opts?.tab) {
        setPyqsTabRequest({ tab: redirect.opts.tab, bookCategory: redirect.opts.bookCategory, nonce: Date.now() });
      }
      setView(redirect.view);
    },
    [progress.wrongQuestions, questions]
  );

  const promptLoginForStudyFeature = useCallback(
    (redirect: PendingAuthRedirect, customMsg?: string) => {
      playSoundEffect('click');
      pendingAuthRedirectRef.current = redirect;
      setPendingAuthRedirect(redirect);
      setAuthContextMessage(customMsg || getStudyAccessContextMessage(redirect.view, lang));
      setAuthInitialView('login');
      setAuthModalOpen(true);
      setNotificationsOpen(false);
      setLangMenuOpen(false);
      setDrawerOpen(false);
      setSearchOpen(false);
    },
    [lang]
  );

  const handleNavigate = (
    nextView: ActiveView,
    opts?: { subject?: SubjectKey; topic?: string; tab?: 'pdfs' | 'books'; bookCategory?: BookCategory }
  ) => {
    if (!studentUser && PROTECTED_VIEWS.has(nextView)) {
      promptLoginForStudyFeature({ view: nextView, opts });
      return;
    }

    const nextKey = nextView;
    if (nextView === 'books') {
      setPyqsTabRequest({ tab: 'books', bookCategory: opts?.bookCategory, nonce: Date.now() });
    } else if (nextView === 'pyqs' && opts?.tab) {
      setPyqsTabRequest({ tab: opts.tab, bookCategory: opts.bookCategory, nonce: Date.now() });
    }

    if (nextKey === currentScreenKey) {
      setNotificationsOpen(false);
      setLangMenuOpen(false);
      setDrawerOpen(false);
      setSearchOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (navLockRef.current) return;
    playSoundEffect('click');
    triggerHaptic(8);
    acquireNavigationLock();
    pendingScrollTopRef.current = true;

    setView(nextView);
    setNotificationsOpen(false);
    setLangMenuOpen(false);
    setDrawerOpen(false);
    setSearchOpen(false);
  };

  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        setSearchLoading(true);
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
          const d = (await res.json().catch(() => null)) as {
            results?: Array<{
              id: string;
              type: string;
              title: string;
              subtitle: string;
              badge: string;
              isFree: boolean;
              targetView: string;
            }>;
          } | null;
          setSearchResults(
            Array.isArray(d?.results)
              ? d.results.filter((r) => r.type !== 'batch' && r.targetView !== 'batches')
              : []
          );
        } catch {
          setSearchResults([]);
        } finally {
          setSearchLoading(false);
        }
      })();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  const handleNavigateBanner = (targetView?: string | null, targetUrl?: string | null) => {
    if (targetUrl && /^https?:\/\//i.test(targetUrl.trim())) {
      const a = document.createElement('a');
      a.href = targetUrl.trim();
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }
    const allowedViews: ActiveView[] = [
      'dashboard',
      'books',
      'study_pdfs',
      'short_notes',
      'govt_jobs',
      'downloads',
      'pyqs',
      'topic_practice',
      'mocks',
      'news',
      'analytics',
      'wrong',
      'bookmarks',
      'study_plan',
      'current_affairs',
      'rankings',
      'ai_dost',
      'subscription',
      'profile',
      'about',
    ];
    if (targetView && allowedViews.includes(targetView as ActiveView)) {
      handleNavigate(targetView as ActiveView);
    } else {
      handleNavigate('pyqs');
    }
  };

  const handleLaunchMock = useCallback((req: Omit<MockLaunchRequest, 'nonce'>) => {
    if (!studentUser) {
      promptLoginForStudyFeature({ view: 'mocks', mockReq: req });
      return;
    }
    setMockLaunchRequest({ ...req, nonce: Date.now() });
    if (navLockRef.current) return;
    playSoundEffect('click');
    triggerHaptic(10);
    acquireNavigationLock();
    pendingScrollTopRef.current = true;
    setView('mocks');
    setNotificationsOpen(false);
    setLangMenuOpen(false);
  }, [studentUser, promptLoginForStudyFeature, acquireNavigationLock]);

  const handleUpgradeNavigate = useCallback(async (planId?: string) => {
    if (!studentUser) {
      promptLoginForStudyFeature({ view: 'subscription', planId });
      return;
    }
    if (planId) setInitialAdPlanId(planId);
    if (view === 'subscription') {
      setAiDrawerOpen(false);
      setNotificationsOpen(false);
      setLangMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (navLockRef.current) return;
    playSoundEffect('click');
    acquireNavigationLock();
    pendingScrollTopRef.current = true;
    setAiDrawerOpen(false);
    setView('subscription');
    setNotificationsOpen(false);
    setLangMenuOpen(false);
  }, [studentUser, promptLoginForStudyFeature, view, acquireNavigationLock]);

  const handleStartRecentMistakes = useCallback(() => {
    if (!studentUser) {
      promptLoginForStudyFeature({ view: 'recent_mistakes', recentMistakes: true });
      return;
    }
    if (navLockRef.current) return;
    playSoundEffect('click');
    acquireNavigationLock();
    pendingScrollTopRef.current = true;
    const top5Ids = getRecentMistakeQuestionIds(progress.wrongQuestions, questions, 5);
    setRecentMistakeSessionIds(top5Ids);
    setRecentMistakeSessionKey((k) => k + 1);
    setView('recent_mistakes');
    setNotificationsOpen(false);
    setLangMenuOpen(false);
  }, [studentUser, promptLoginForStudyFeature, progress.wrongQuestions, questions, acquireNavigationLock]);

  const handleRecordAttempt = useCallback(
    async (
      questionId: string,
      selectedIndex: number,
      isCorrect: boolean,
      mode: PracticeMode,
      timeSpentSec: number
    ) => {
      const attemptedAt = new Date().toISOString();
      const newAttempt: ProgressAttempt = {
        questionId,
        selectedIndex,
        isCorrect,
        mode,
        timeSpentSec,
        attemptedAt,
      };

      setProgress((prev) => {
        const nextWrong: WrongQuestionRecord[] = [...prev.wrongQuestions];
        if (!isCorrect) {
          const existingIdx = nextWrong.findIndex((w) => w.questionId === questionId);
          if (existingIdx >= 0) {
            nextWrong[existingIdx] = {
              ...nextWrong[existingIdx],
              wrongCount: nextWrong[existingIdx].wrongCount + 1,
              lastWrongAt: attemptedAt,
            };
          } else {
            nextWrong.unshift({ questionId, wrongCount: 1, lastWrongAt: attemptedAt });
          }
        }
        return {
          ...prev,
          attempts: [newAttempt, ...prev.attempts].slice(0, 1000),
          wrongQuestions: nextWrong,
        };
      });

      if (studentUser) {
        try {
          await fetch('/api/progress/attempt', {
            method: 'POST',
            credentials: 'include',
            headers: buildStudentHeaders(true),
            body: JSON.stringify({ questionId, selectedIndex, isCorrect, mode, timeSpentSec }),
          });
        } catch {
          // ignore offline transient error
        }
      }
    },
    [studentUser, buildStudentHeaders]
  );

  const handleMarkWrongMastered = useCallback(
    async (questionId: string) => {
      playSoundEffect('correct');
      setProgress((prev) => ({
        ...prev,
        wrongQuestions: prev.wrongQuestions.filter((w) => w.questionId !== questionId),
      }));

      if (studentUser) {
        try {
          await fetch(`/api/progress/wrong/${questionId}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: buildStudentHeaders(false),
          });
        } catch {
          // ignore
        }
      }
    },
    [studentUser, buildStudentHeaders]
  );

  const handleToggleBookmark = useCallback(
    async (questionId: string) => {
      playSoundEffect('click');
      const exists = progress.bookmarks.includes(questionId);
      const nextState = !exists;

      setProgress((prev) => ({
        ...prev,
        bookmarks: nextState
          ? [questionId, ...prev.bookmarks]
          : prev.bookmarks.filter((id) => id !== questionId),
      }));

      if (studentUser) {
        try {
          await fetch('/api/progress/bookmark', {
            method: 'POST',
            credentials: 'include',
            headers: buildStudentHeaders(true),
            body: JSON.stringify({ questionId, bookmarked: nextState }),
          });
        } catch {
          // ignore
        }
      }
    },
    [progress.bookmarks, studentUser, buildStudentHeaders]
  );

  const handleCompleteMock = useCallback(
    async (
      attempt: MockAttempt
    ): Promise<{
      newlyUnlockedAchievements?: StudentAchievement[];
      leaderboardRank?: number | null;
      previousRank?: number | null;
      rankImprovement?: number;
      normalizedScore?: number;
    } | void> => {
      playSoundEffect('complete');
      setProgress((prev) => {
        const nextWrong = [...prev.wrongQuestions];
        const nextAttempts = [...prev.attempts];

        attempt.details.forEach((d) => {
          if (d.selectedIndex !== null) {
            nextAttempts.unshift({
              questionId: d.questionId,
              selectedIndex: d.selectedIndex,
              isCorrect: d.isCorrect,
              mode: 'mock',
              timeSpentSec: 0,
              attemptedAt: attempt.completedAt,
            });
            if (!d.isCorrect) {
              const existingIdx = nextWrong.findIndex((w) => w.questionId === d.questionId);
              if (existingIdx >= 0) {
                nextWrong[existingIdx] = {
                  ...nextWrong[existingIdx],
                  wrongCount: nextWrong[existingIdx].wrongCount + 1,
                  lastWrongAt: attempt.completedAt,
                };
              } else {
                nextWrong.unshift({
                  questionId: d.questionId,
                  wrongCount: 1,
                  lastWrongAt: attempt.completedAt,
                });
              }
            }
          }
        });

        return {
          ...prev,
          attempts: nextAttempts.slice(0, 1000),
          wrongQuestions: nextWrong,
          mockHistory: [attempt, ...prev.mockHistory].slice(0, 100),
        };
      });

      let resultPayload: {
        newlyUnlockedAchievements?: StudentAchievement[];
        leaderboardRank?: number | null;
        previousRank?: number | null;
        rankImprovement?: number;
        normalizedScore?: number;
      } = {};

      if (studentUser) {
        try {
          const res = await fetch('/api/progress/mock', {
            method: 'POST',
            credentials: 'include',
            headers: buildStudentHeaders(true),
            body: JSON.stringify(attempt),
          });
          if (res.ok) {
            const data = await res.json();
            resultPayload = {
              newlyUnlockedAchievements: Array.isArray(data.newlyUnlockedAchievements)
                ? data.newlyUnlockedAchievements
                : undefined,
              leaderboardRank:
                typeof data.leaderboardRank === 'number' ? data.leaderboardRank : null,
              previousRank:
                typeof data.previousRank === 'number' ? data.previousRank : null,
              rankImprovement:
                typeof data.rankImprovement === 'number' ? data.rankImprovement : 0,
              normalizedScore:
                typeof data.normalizedScore === 'number' ? data.normalizedScore : undefined,
            };
          }
        } catch {
          // ignore
        }
      }
      void refreshSubscriptionStatus();
      return resultPayload;
    },
    [studentUser, buildStudentHeaders, refreshSubscriptionStatus]
  );

  const handleCreateStudyGoal = useCallback(
    async (goal: StudyGoal) => {
      playSoundEffect('correct');
      setProgress((prev) => ({
        ...prev,
        studyGoals: [goal, ...prev.studyGoals.filter((g) => g.id !== goal.id)].slice(0, 100),
      }));

      if (studentUser) {
        try {
          const res = await fetch('/api/progress/goals', {
            method: 'POST',
            credentials: 'include',
            headers: buildStudentHeaders(true),
            body: JSON.stringify(goal),
          });
          if (res.ok) {
            const data = (await res.json()) as { goal?: StudyGoal };
            if (data.goal) {
              setProgress((prev) => ({
                ...prev,
                studyGoals: [
                  data.goal!,
                  ...prev.studyGoals.filter((g) => g.id !== goal.id && g.id !== data.goal!.id),
                ].slice(0, 100),
              }));
            }
          }
        } catch {
          // ignore
        }
      }
    },
    [studentUser, buildStudentHeaders]
  );

  const handleDeleteStudyGoal = useCallback(
    async (goalId: string) => {
      playSoundEffect('click');
      setProgress((prev) => ({
        ...prev,
        studyGoals: prev.studyGoals.filter((g) => g.id !== goalId),
      }));

      if (studentUser) {
        try {
          await fetch(`/api/progress/goals/${encodeURIComponent(goalId)}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: buildStudentHeaders(false),
          });
        } catch {
          // ignore
        }
      }
    },
    [studentUser, buildStudentHeaders]
  );

  const handleAuthenticated = useCallback(
    (token: string, user: StudentUser) => {
      setStudentToken(token || null);
      setStudentUser(user);
      setAuthSkipped(false);
      try {
        sessionStorage.removeItem(GUEST_MODE_KEY);
      } catch {
        // ignore
      }
      setAuthModalOpen(false);
      setAuthContextMessage('');
      if (user.preferences) {
        if (!loadSavedThemePreference() && (user.preferences.theme === 'dark' || user.preferences.theme === 'light')) {
          setThemePreference(user.preferences.theme);
        }
        if (isValidLanguage(user.preferences.language)) {
          setLang(user.preferences.language);
          setShowLanguageOnboarding(false);
        }
        setSoundEnabled(user.preferences.soundEnabled !== false);
        setSoundVolume(Number(user.preferences.soundVolume ?? 0.6));
      }
      void fetchQuestions(token || null);
      void fetchServerProgress(token);
      void fetchNotificationInbox(token);

      const pending = pendingAuthRedirectRef.current;
      if (pending) {
        pendingAuthRedirectRef.current = null;
        setPendingAuthRedirect(null);
        if (!user.examOnboardingDone) {
          pendingAfterOnboardingRef.current = pending;
        } else {
          executePendingRedirect(pending);
        }
      }
    },
    [fetchQuestions, fetchServerProgress, fetchNotificationInbox, executePendingRedirect]
  );

  const handleStudentSignOut = useCallback(async () => {
    playSoundEffect('click');
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
      });
    } catch {
      // ignore
    }
    await signOutFirebase();
    try {
      sessionStorage.removeItem(GUEST_MODE_KEY);
    } catch {
      // ignore
    }
    pendingAuthRedirectRef.current = null;
    pendingAfterOnboardingRef.current = null;
    setPendingAuthRedirect(null);
    setAuthContextMessage('');
    setStudentToken(null);
    setStudentUser(null);
    setAuthSkipped(false);
    setQuestions([]);
    setProgress(EMPTY_PROGRESS);
    setView('dashboard');
  }, []);

  const activeLanguages = getActiveLanguages();
  const currentLangOption = activeLanguages.find((l) => l.code === lang) ?? activeLanguages[0];
  const isPremium = Boolean(subscription?.isPremium ?? aiQuota?.isPremium ?? studentUser?.isPremium);
  const unreadInboxCount = inboxNotifications.filter((n) => !n.readAt).length;
  const remoteFlags = appConfig?.remoteConfig?.featureFlags;
  const navMenuConfig = appConfig?.remoteConfig?.navMenuConfig;
  const brandSettings = appConfig?.remoteConfig?.branding;
  const brandAppName = brandSettings?.appName?.trim() || 'ExamRatio';
  const brandTagline = brandSettings?.tagline?.trim();
  const activeSessionLock =
    view === 'recent_mistakes' || mockRunning || pyqPaperMode;

  const clearResetQueryParams = useCallback(() => {
    setResetOobCode(null);
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname + window.location.hash);
    }
  }, []);

  // ===================== FIREBASE EMAIL RECOVERY LINK SCREEN =====================
  if (resetOobCode) {
    return (
      <MotionConfig reducedMotion="user">
        <ResetPasswordPage
          oobCode={resetOobCode}
          lang={lang}
          onDone={(prefillEmail) => {
            clearResetQueryParams();
            setShowSplash(false);
            if (prefillEmail) setAuthPrefillEmail(prefillEmail);
            setAuthInitialView('login');
            setStudentToken(null);
            setStudentUser(null);
          }}
          onRequestNewLink={() => {
            clearResetQueryParams();
            setShowSplash(false);
            setAuthInitialView('forgot_password');
            setStudentToken(null);
            setStudentUser(null);
          }}
        />
      </MotionConfig>
    );
  }

  // ===================== SPLASH SCREEN =====================
  if (showSplash) {
    return (
      <SplashScreen
        lang={lang}
        branding={brandSettings}
        onFinish={() => setShowSplash(false)}
      />
    );
  }

  // ===================== MAINTENANCE MODE GATE =====================
  if (appConfig?.remoteConfig?.maintenanceMode.enabled && view !== 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)] flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#2563EB]/45 bg-[var(--er-card)] p-7 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-500/12 border border-[#2563EB]/45 text-[var(--er-accent-text)] flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-extrabold text-[var(--er-text)]">
                {brandAppName} Maintenance
              </h1>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                {appConfig.remoteConfig.maintenanceMode.message ||
                  'ExamRatio is currently undergoing scheduled maintenance. Please check back shortly.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAppConfig()}
              className="er-btn-primary min-h-[42px] px-5 rounded-xl text-xs cursor-pointer"
            >
              Check Status
            </button>
          </div>
          <button
            type="button"
            onClick={() => setView('admin')}
            className="mt-8 text-[11px] text-[var(--er-text-muted)] hover:text-[var(--er-text-secondary)] cursor-pointer"
          >
            Developer Options
          </button>
        </div>
      </MotionConfig>
    );
  }

  // ===================== WELCOME AUTH SCREEN (LOGIN / SIGNUP OR CONTINUE AS GUEST) =====================
  if (!authChecking && !studentUser && !authSkipped && view !== 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)]">
          <StudentAuthModal
            lang={lang}
            open
            mode="page"
            initialView={authInitialView}
            prefillEmail={authPrefillEmail}
            googleClientId={appConfig?.googleClientId ?? null}
            branding={brandSettings}
            onSkipGuest={() => {
              playSoundEffect('click');
              setAuthSkipped(true);
              try {
                sessionStorage.setItem(GUEST_MODE_KEY, '1');
              } catch {
                // ignore
              }
              setView('dashboard');
            }}
            onOpenAdmin={() => {
              setAuthSkipped(true);
              setView('admin');
            }}
            onAuthenticated={handleAuthenticated}
          />
          <LanguageOnboardingModal
            open={showLanguageOnboarding}
            initialLang={lang}
            onConfirm={handleConfirmOnboardingLang}
          />
        </div>
      </MotionConfig>
    );
  }

  // ===================== EXAM ONBOARDING GATE (FIRST LOGIN) =====================
  if (!authChecking && studentUser && !studentUser.examOnboardingDone && view !== 'admin') {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)]">
          <ExamSelectionScreen
            lang={lang}
            studentUser={studentUser}
            studentToken={studentToken}
            isOnboarding
            onSaved={(updatedUser) => {
              setStudentUser(updatedUser);
              const postTarget = pendingAfterOnboardingRef.current;
              pendingAfterOnboardingRef.current = null;
              if (postTarget) {
                executePendingRedirect(postTarget);
              } else {
                setView('dashboard');
              }
            }}
          />
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[var(--er-bg)] text-[var(--er-text)] transition-colors duration-200">
        {/* Royal Blue Top Navigation Header (Hidden during full-screen VEDA AI Studio) */}
        {view !== 'ai_dost' && (
        <header
          style={{ backgroundColor: 'var(--er-nav-bg)' }}
          className="sticky top-0 z-30 h-[56px] md:h-[68px] text-white border-b border-white/15 shadow-[0_6px_24px_rgba(29,78,216,0.22)]"
        >
          <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
            {/* Left: Hamburger Menu + ExamRatio Brand Mark */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:flex-initial">
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setDrawerOpen(true);
                  setNotificationsOpen(false);
                  setLangMenuOpen(false);
                }}
                aria-label="Open navigation menu"
                className="er-press-icon min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('dashboard')}
                className="er-press-btn flex items-center gap-2 sm:gap-2.5 text-left min-w-0 cursor-pointer group"
              >
                <BrandLogoBadge branding={brandSettings} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-base sm:text-xl font-extrabold font-display tracking-tight text-white leading-none uppercase">
                    <span className="truncate">{brandAppName}</span>
                  </div>
                  <div className="hidden sm:block text-[9px] tracking-[0.12em] uppercase text-blue-100/90 font-semibold mt-1 truncate">
                    {brandTagline || t(lang, 'taglineUpper')}
                  </div>
                </div>
              </button>
            </div>

            {/* Center: Desktop Navigation (Govt Jobs ALWAYS in absolute last position) */}
            <nav className="hidden lg:flex items-center gap-3 text-xs xl:text-sm font-semibold text-blue-100">
              {(
                [
                  ['dashboard', t(lang, 'navHome')],
                  ...(remoteFlags?.booksEnabled !== false ? ([['books', 'Books']] as const) : []),
                  ...(remoteFlags?.shortNotesEnabled !== false ? ([['short_notes', 'Short Notes']] as const) : []),
                  ...(remoteFlags?.pyqsEnabled !== false ? ([['pyqs', 'PYQs']] as const) : []),
                  ['mocks', t(lang, 'navMocks')],
                  ['news', t(lang, 'navNews')],
                  ...(remoteFlags?.aiDostEnabled !== false
                    ? ([['ai_dost', t(lang, 'navAiDost')]] as const)
                    : []),
                  ...(remoteFlags?.subscriptionsEnabled !== false
                    ? ([['subscription', 'Premium']] as const)
                    : []),
                  ...(remoteFlags?.govtJobsEnabled !== false
                    ? ([['govt_jobs', 'Govt Jobs']] as const)
                    : []),
                ] as const
              ).map(([key, label]) => {
                const isLockedGuest = !studentUser && PROTECTED_VIEWS.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleNavigate(key)}
                    className={`er-press-icon relative py-2 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                      view === key ? 'text-white font-bold' : 'text-blue-100 hover:text-white'
                    }`}
                  >
                    {key === 'books' && <BookOpen className="w-3.5 h-3.5 text-white/90" />}
                    {key === 'short_notes' && <NotebookPen className="w-3.5 h-3.5 text-white/90" />}
                    {key === 'pyqs' && <FileText className="w-3.5 h-3.5 text-white/90" />}
                    {key === 'news' && <Newspaper className="w-3.5 h-3.5 text-white/90" />}
                    {key === 'ai_dost' && <Sparkles className="w-3.5 h-3.5 text-white/90" />}
                    {key === 'subscription' && <Crown className="w-3.5 h-3.5 text-white" />}
                    {key === 'govt_jobs' && <Landmark className="w-3.5 h-3.5 text-white/90" />}
                    <span>{label}</span>
                    {isLockedGuest && <Lock className="w-3 h-3 text-blue-200/80 shrink-0" />}
                    {view === key && (
                      <motion.span
                        layoutId="desktop-nav-underline"
                        transition={NAV_INDICATOR_TRANSITION}
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-white"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Right: Search, Download, Notification Bell, Theme Switch, Language, Profile */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {navMenuConfig?.showSearchIcon !== false && (
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setSearchOpen(true);
                  }}
                  aria-label="Global Search"
                  className="er-press-icon min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Search className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              )}

              {navMenuConfig?.showDownloadIcon !== false && (
                <button
                  type="button"
                  onClick={() => handleNavigate('downloads')}
                  aria-label="Downloads and Saved Vault"
                  className={`er-press-icon min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    view === 'downloads'
                      ? 'bg-white text-[#1D4ED8] border-white'
                      : 'bg-white/12 border-white/25 hover:bg-white/22 text-white'
                  }`}
                >
                  <Download className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              )}

              {/* Quick Mute / Sound Effects Toggle */}
              <button
                type="button"
                onClick={() => handleChangeSoundPrefs(!soundEnabled, soundVolume)}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                className="hidden md:flex er-press-icon min-h-[42px] min-w-[42px] rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white items-center justify-center cursor-pointer transition-colors"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-white" /> : <VolumeX className="w-4 h-4 text-blue-200" />}
              </button>

              {/* Quick Theme Toggle */}
              <button
                type="button"
                onClick={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="hidden sm:flex er-press-icon min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white items-center justify-center cursor-pointer transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-white" />
                ) : (
                  <Moon className="w-4 h-4 text-white" />
                )}
              </button>

              {/* Language Switcher */}
              <div className="relative hidden sm:block" ref={langMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setLangMenuOpen((o) => !o);
                    setNotificationsOpen(false);
                  }}
                  aria-label={t(lang, 'changeLanguage')}
                  className="er-press-icon min-h-[38px] sm:min-h-[42px] px-2 sm:px-3 rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors"
                >
                  <Languages className="w-4 h-4 text-white shrink-0" />
                  <span className="text-[11px] sm:text-xs font-bold">{currentLangOption.shortCode}</span>
                </button>

                <AnimatePresence>
                  {langMenuOpen && (
                    <motion.div
                      variants={POPOVER_VARIANTS}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="absolute right-0 mt-2.5 w-60 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-[0_18px_48px_rgba(0,0,0,0.28)] p-3 space-y-1.5 z-50 text-[var(--er-text)]"
                    >
                      <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                        {t(lang, 'languageLabel')}
                      </div>
                      {activeLanguages.map((opt) => {
                        const active = lang === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => handleSelectLanguage(opt.code)}
                            className={`er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-between text-xs font-bold cursor-pointer ${
                              active
                                ? 'bg-[#2563EB] text-white'
                                : 'text-[var(--er-text-secondary)] hover:bg-[var(--er-card-alt)] hover:text-[var(--er-text)]'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span>{opt.nativeName}</span>
                              {opt.nativeName !== opt.englishName && (
                                <span
                                  className={`text-[11px] font-normal ${
                                    active ? 'text-blue-100' : 'text-[var(--er-text-muted)]'
                                  }`}
                                >
                                  {opt.englishName}
                                </span>
                              )}
                            </div>
                            {active && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Notification Bell + Quick Hub */}
              {navMenuConfig?.showNotificationsIcon !== false && (
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setNotificationsOpen((o) => !o);
                    setLangMenuOpen(false);
                  }}
                  aria-label="Study alerts and quick navigation"
                  className="er-press-icon relative min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl bg-white/12 border border-white/25 hover:bg-white/22 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                  {(unreadInboxCount > 0 || !streakStats.practicedToday || progress.wrongQuestions.length > 0) && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-2 h-2 rounded-full bg-white ring-2 ring-[#1D4ED8]"
                    />
                  )}
                </button>

                <AnimatePresence>
                  {notificationsOpen && (
                    <motion.div
                      variants={POPOVER_VARIANTS}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="absolute right-0 mt-2.5 w-80 max-w-[calc(100vw-2rem)] rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-[0_18px_48px_rgba(0,0,0,0.45)] p-4 space-y-3 z-50"
                    >
                      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--er-border)]">
                        <span className="text-sm font-extrabold text-[var(--er-text)]">
                          {pickLang(lang, {
                            en: 'Study Alerts & Hub',
                            hi: 'अध्ययन सूचनाएं',
                            bn: 'স্টাডি অ্যালার্ট',
                            ta: 'படிப்பு அறிவிப்புகள்',
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          className="er-press-icon p-1 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                          aria-label="Close notifications"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-3 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {streakReminder.enabled ? (
                            <Bell className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                          ) : (
                            <BellOff className="w-4 h-4 text-[var(--er-text-muted)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--er-text)] truncate">
                              {pickLang(lang, {
                                en: '8 PM Streak Reminder',
                                hi: '8 PM स्ट्रीक रिमाइंडर',
                                bn: 'রাত ৮টা স্ট্রিক রিমাইন্ডার',
                                ta: 'இரவு 8 மணி தொடர்ச்சி நினைவூட்டல்',
                              })}
                            </div>
                            <div className="text-[11px] text-[var(--er-text-muted)]">
                              {streakStats.practicedToday
                                ? 'Today’s streak is secured'
                                : `Streak: ${streakStats.currentStreak}d`}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void streakReminder.toggleReminder()}
                          className={`er-press-btn px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                            streakReminder.enabled
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-text-secondary)]'
                          }`}
                        >
                          {streakReminder.enabled ? 'On' : 'Off'}
                        </button>
                      </div>

                      {/* Broadcast Notification Inbox */}
                      {inboxNotifications.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                              Notifications {unreadInboxCount > 0 ? `(${unreadInboxCount} new)` : ''}
                            </span>
                            {unreadInboxCount > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleMarkNotificationsRead('all')}
                                className="text-[11px] font-semibold text-[var(--er-accent-text)] hover:underline cursor-pointer"
                              >
                                Mark all read
                              </button>
                            )}
                          </div>
                          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
                            {inboxNotifications.slice(0, 5).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => void handleMarkNotificationsRead(item.id)}
                                className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                                  item.readAt
                                    ? 'bg-[var(--er-card-alt)] border-[var(--er-border)] opacity-75'
                                    : 'bg-blue-500/8 border-[#2563EB]/45'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[var(--er-text)] truncate">{item.title}</span>
                                  {!item.readAt && (
                                    <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
                                  )}
                                </div>
                                <p className="text-[11px] text-[var(--er-text-secondary)] line-clamp-2 mt-0.5">
                                  {item.body}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => handleNavigate('subscription')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 flex items-center justify-between text-xs font-bold text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Crown className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>Premium Membership</span>
                          </span>
                          <span className="text-[11px] font-mono-num text-[var(--er-accent-text)]">
                            {isPremium ? 'PRO' : '₹99+'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('rankings')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Trophy className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>Live Rankings & Badges</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('exam_select')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Target className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>Change Target Exams</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('wrong')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <RotateCcw className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>{t(lang, 'navWrongBank')}</span>
                          </span>
                          <span className="font-mono-num text-[var(--er-accent-text)] font-bold">
                            {progress.wrongQuestions.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('bookmarks')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <BookMarked className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{t(lang, 'bookmarksTitle')}</span>
                          </span>
                          <span className="font-mono-num text-emerald-400 font-bold">
                            {progress.bookmarks.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('study_plan')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <CalendarCheck className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>{t(lang, 'navStudyPlan')}</span>
                          </span>
                          <span className="font-mono-num font-bold">{progress.studyGoals.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavigate('about')}
                          className="er-press-btn w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] flex items-center justify-between text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Info className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            <span>About ExamRatio</span>
                          </span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              )}

              {/* Quick Sign In CTA for Guest Mode */}
              {!studentUser && (
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setAuthContextMessage('');
                    setAuthInitialView('login');
                    setAuthModalOpen(true);
                  }}
                  className="er-press-btn min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl bg-white text-[#1D4ED8] hover:bg-blue-50 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign In</span>
                </button>
              )}

              {/* Profile / Settings Button */}
              <button
                type="button"
                onClick={() => handleNavigate('profile')}
                aria-label={studentUser ? t(lang, 'navProfile') : 'Guest Settings'}
                className={`er-press-icon w-[38px] h-[38px] sm:w-[42px] sm:h-[42px] shrink-0 rounded-xl border flex items-center justify-center cursor-pointer overflow-hidden transition-colors ${
                  view === 'profile'
                    ? 'bg-white border-white text-[#1D4ED8]'
                    : 'bg-white/12 border-white/25 hover:bg-white/22 text-white'
                }`}
              >
                {studentUser?.avatarUrl && !headerAvatarFailed ? (
                  <img
                    key={`${studentUser.id}:${studentUser.avatarUrl}`}
                    src={studentUser.avatarUrl}
                    alt={studentUser.displayName || studentUser.email || 'Student'}
                    referrerPolicy="no-referrer"
                    onError={() => setHeaderAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        </header>
        )}

        {/* Remote App Update Notice Banner */}
        {view !== 'ai_dost' && appConfig?.remoteConfig?.appUpdate.message && !dismissedUpdateBanner && (
          <div className="bg-blue-500/10 border-b border-[#2563EB]/30 px-4 py-2 text-xs">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[var(--er-text)]">
                <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
                <span className="font-medium">{appConfig.remoteConfig.appUpdate.message}</span>
                {appConfig.remoteConfig.appUpdate.newApkRequired && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    New APK Update Required
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDismissedUpdateBanner(true)}
                aria-label="Dismiss update message"
                className="p-1 text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Offline Banner */}
        {view !== 'ai_dost' && !isOnline && (
          <div className="bg-[var(--er-card-alt)] text-[var(--er-accent-text)] border-b border-[var(--er-border)] text-xs font-bold px-4 py-1.5 text-center flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            <span>{t(lang, 'offlineNotice')}</span>
          </div>
        )}

        {/* Persistent Minimal Top Bar when Notifications are Denied */}
        {view !== 'ai_dost' && streakReminder.permission === 'denied' && !dismissedNotifOffBar && (
          <div className="bg-amber-500/12 border-b border-amber-500/35 px-4 py-2 text-xs text-[var(--er-text)]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-semibold">
                  Study reminders off – Enable notifications
                </span>
                {notifDeniedHelpOpen && (
                  <span className="text-[11px] text-[var(--er-text-secondary)]">
                    (Tap the Lock/Settings icon in your browser address bar → Notifications → Allow, then reload)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setNotifDeniedHelpOpen((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-amber-500/45 bg-amber-500/15 text-[11px] font-bold text-amber-300 cursor-pointer"
                >
                  {notifDeniedHelpOpen ? 'Hide Guide' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedNotifOffBar(true)}
                  aria-label="Dismiss reminder status bar"
                  className="p-1 text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Gentle 1-Time Post-Login Notification Prompt */}
        {view !== 'ai_dost' && streakReminder.gentlePromptOpen && (
          <div className="bg-blue-500/10 border-b border-[#2563EB]/30 px-4 py-2.5 text-xs">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--er-text)]">
                <Bell className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                <span>
                  Stay consistent! Turn on daily study reminders &amp; exam alerts (no spam, quiet hours supported).
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void streakReminder.acceptGentlePrompt()}
                  className="er-btn-primary px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer"
                >
                  Enable Reminders
                </button>
                <button
                  type="button"
                  onClick={streakReminder.dismissGentlePrompt}
                  className="px-3 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[11px] font-semibold text-[var(--er-text-secondary)] cursor-pointer"
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Daily Streak Reminder Banner */}
        {view !== 'ai_dost' && streakReminder.inAppBannerVisible && !streakStats.practicedToday && (
          <div className="bg-[var(--er-card)] text-[var(--er-text)] px-4 py-2.5 border-b border-[var(--er-border)]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-[var(--er-text-secondary)]">
                <Bell className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                <span>
                  {streakStats.currentStreak > 0
                    ? `${streakReminder.activeReminderLabel || 'Study Reminder'}: Solve 1 quick question to protect your ${streakStats.currentStreak}-day streak.`
                    : `${streakReminder.activeReminderLabel || 'Study Reminder'}: Solve 1 quick question to build your daily streak.`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    streakReminder.dismissInAppBanner();
                    handleNavigate('pyqs');
                  }}
                  className="er-btn-primary px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  Solve Now
                </button>
                <button
                  type="button"
                  onClick={streakReminder.dismissInAppBanner}
                  aria-label="Dismiss reminder"
                  className="er-press-icon p-1 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          className={
            view === 'ai_dost'
              ? 'flex-1 min-w-0 w-full p-0'
              : 'flex-1 min-w-0 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-7 pb-[84px] md:pb-12'
          }
        >
          {loadingData ? (
            <div className="space-y-5" aria-busy="true" aria-label="Loading ExamRatio">
              <div className="h-44 rounded-[18px] er-skeleton border border-[var(--er-border)]" />
              <div className="grid grid-cols-2 gap-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-36 rounded-[18px] er-skeleton border border-[var(--er-border)]"
                  />
                ))}
              </div>
            </div>
          ) : loadError && questions.length === 0 ? (
            <div className="p-8 rounded-[18px] border border-rose-500/40 bg-[var(--er-card)] text-center space-y-3">
              <p className="text-sm font-bold text-rose-400">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchQuestions()}
                className="er-btn-primary min-h-[44px] px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <AnimatePresence
              mode="wait"
              initial={false}
              onExitComplete={() => {
                if (pendingScrollTopRef.current) {
                  pendingScrollTopRef.current = false;
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }
              }}
            >
              <motion.div
                key={currentScreenKey}
                variants={SCREEN_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                onAnimationComplete={(definition) => {
                  if (definition === 'animate') {
                    releaseNavigationLock();
                  }
                }}
                style={{ transformOrigin: '50% 0%' }}
              >
                {view === 'dashboard' && (
                  <HomeDashboard
                    key={studentUser?.id || 'guest'}
                    lang={lang}
                    studentUser={studentUser}
                    studentToken={studentToken}
                    questions={questions}
                    currentAffairs={currentAffairs}
                    attempts={progress.attempts}
                    wrongQuestions={progress.wrongQuestions}
                    bookmarks={progress.bookmarks}
                    mockHistory={progress.mockHistory}
                    reminder={streakReminder}
                    subscription={subscription}
                    subscriptionPlans={subscriptionPlans}
                    remoteConfig={appConfig?.remoteConfig}
                    announcements={announcements}
                    banners={banners}
                    registeredUsersCount={appConfig?.registeredUsersCount ?? 0}
                    homeAdDismissed={homeAdDismissed}
                    onDismissHomeAd={() => setHomeAdDismissed(true)}
                    onNavigate={handleNavigate}
                    onLaunchMock={handleLaunchMock}
                    onStartRecentMistakes={handleStartRecentMistakes}
                    onOpenAuthModal={() => {
                      setAuthContextMessage('');
                      setAuthInitialView('login');
                      setAuthModalOpen(true);
                    }}
                  />
                )}

                {view === 'books' && (
                  <PreviousYearPapersHub
                    lang={lang}
                    studentToken={studentToken}
                    adminToken={adminToken}
                    studentUser={studentUser}
                    questions={questions}
                    attempts={progress.attempts}
                    banners={banners}
                    isPremium={isPremium}
                    initialTabRequest={{
                      tab: 'books',
                      bookCategory: pyqsTabRequest?.bookCategory,
                      nonce: pyqsTabRequest?.nonce || 1,
                    }}
                    booksOnly
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onNavigateBanner={handleNavigateBanner}
                    onLaunchMock={handleLaunchMock}
                    onSolvingActiveChange={setPyqPaperMode}
                    onRecordAttempt={handleRecordAttempt}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'short_notes' && (
                  <ShortNotesHub
                    lang={lang}
                    studentToken={studentToken}
                    studentUser={studentUser}
                    isPremium={isPremium}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onNavigate={handleNavigate}
                  />
                )}

                {view === 'study_pdfs' && (
                  <StudyPdfsHub
                    lang={lang}
                    studentToken={studentToken}
                    studentUser={studentUser}
                    isPremium={isPremium}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onNavigate={handleNavigate}
                  />
                )}

                {view === 'govt_jobs' && (
                  <GovtJobsHub
                    lang={lang}
                    studentToken={studentToken}
                    onLaunchMock={handleLaunchMock}
                  />
                )}

                {view === 'downloads' && (
                  <DownloadsHub
                    lang={lang}
                    studentToken={studentToken}
                    onNavigate={handleNavigate}
                  />
                )}

                {view === 'bookmarks' && (
                  <WrongQuestionsTracker
                    lang={lang}
                    questions={questions}
                    wrongQuestions={progress.wrongQuestions}
                    bookmarks={progress.bookmarks}
                    mode="bookmarks"
                    onToggleBookmark={handleToggleBookmark}
                    onMarkMastered={handleMarkWrongMastered}
                    onRecordAttempt={handleRecordAttempt}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'pyqs' && (
                  <PreviousYearPapersHub
                    lang={lang}
                    studentToken={studentToken}
                    adminToken={adminToken}
                    studentUser={studentUser}
                    questions={questions}
                    attempts={progress.attempts}
                    banners={banners}
                    isPremium={isPremium}
                    initialTabRequest={pyqsTabRequest}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onNavigateBanner={handleNavigateBanner}
                    onLaunchMock={handleLaunchMock}
                    onSolvingActiveChange={setPyqPaperMode}
                    onRecordAttempt={handleRecordAttempt}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'topic_practice' && (
                  <TopicPracticeHub
                    lang={lang}
                    studentToken={studentToken}
                    isPremium={isPremium}
                    onLaunchMock={handleLaunchMock}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                  />
                )}

                {view === 'news' && (
                  <PremiumNewsHub
                    lang={lang}
                    studentToken={studentToken}
                    isPremium={isPremium}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                  />
                )}

                {view === 'mocks' && (
                  <MockTestArena
                    lang={lang}
                    studentToken={studentToken}
                    questions={questions}
                    bookmarks={progress.bookmarks}
                    launchRequest={mockLaunchRequest}
                    subscription={subscription}
                    onAuthorizeMock={handleAuthorizeMock}
                    onActiveTestChange={setMockRunning}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onToggleBookmark={handleToggleBookmark}
                    onCompleteMock={handleCompleteMock}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'rankings' && (
                  <LiveRankings
                    lang={lang}
                    studentToken={studentToken}
                    onStartMock={() => handleNavigate('mocks')}
                  />
                )}

                {view === 'exam_select' && studentUser && (
                  <ExamSelectionScreen
                    lang={lang}
                    studentUser={studentUser}
                    studentToken={studentToken}
                    isOnboarding={false}
                    onSaved={(updatedUser) => {
                      setStudentUser(updatedUser);
                      handleNavigate('dashboard');
                    }}
                    onCancel={() => handleNavigate('profile')}
                  />
                )}

                {view === 'wrong' && (
                  <WrongQuestionsTracker
                    lang={lang}
                    questions={questions}
                    wrongQuestions={progress.wrongQuestions}
                    onMarkMastered={handleMarkWrongMastered}
                    onRecordAttempt={handleRecordAttempt}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'analytics' && (
                  <PerformanceAnalytics
                    lang={lang}
                    questions={questions}
                    attempts={progress.attempts}
                    mockHistory={progress.mockHistory}
                    isPremium={isPremium}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onPracticeTopic={() => handleNavigate('pyqs')}
                  />
                )}

                {view === 'study_plan' && (
                  <StudyPlan
                    lang={lang}
                    questions={questions}
                    attempts={progress.attempts}
                    mockHistory={progress.mockHistory}
                    studyGoals={progress.studyGoals}
                    onCreateGoal={handleCreateStudyGoal}
                    onDeleteGoal={handleDeleteStudyGoal}
                    onPracticeTopic={() => handleNavigate('pyqs')}
                    onStartMock={() => handleNavigate('mocks')}
                  />
                )}

                {view === 'recent_mistakes' && (
                  <RecentMistakesSession
                    key={recentMistakeSessionKey}
                    lang={lang}
                    questions={questions}
                    wrongQuestions={progress.wrongQuestions}
                    sessionQuestionIds={recentMistakeSessionIds}
                    bookmarks={progress.bookmarks}
                    onToggleBookmark={handleToggleBookmark}
                    onMarkMastered={handleMarkWrongMastered}
                    onRecordAttempt={handleRecordAttempt}
                    onBackToDashboard={() => handleNavigate('dashboard')}
                    onStartPractice={() => handleNavigate('pyqs')}
                    onRefreshSession={handleStartRecentMistakes}
                    onAskAiExplain={handleAskAiExplain}
                  />
                )}

                {view === 'current_affairs' && (
                  <CurrentAffairsHub lang={lang} studentToken={studentToken} />
                )}

                {view === 'ai_dost' && (
                  <AiDostPanel
                    lang={lang}
                    studentToken={studentToken}
                    adminToken={adminToken}
                    onAdminTokenChange={setAdminToken}
                    onAppConfigRefresh={async () => {
                      await loadAppConfig();
                      await fetchAnnouncements();
                      await fetchBanners();
                      await fetchQuestions();
                    }}
                    quota={aiQuota}
                    onQuotaChange={setAiQuota}
                    onUpgradeToPremium={handleUpgradeNavigate}
                    variant="page"
                    threads={aiThreads}
                    activeThreadId={activeAiThreadId}
                    onThreadsChange={setAiThreads}
                    onActiveThreadChange={setActiveAiThreadId}
                    mode={aiMode}
                    onModeChange={setAiMode}
                    preferHinglish={preferHinglish}
                    onPreferHinglishChange={setPreferHinglish}
                    onBackToHome={() => handleNavigate('dashboard')}
                  />
                )}

                {view === 'subscription' && (
                  <SubscriptionPage
                    lang={lang}
                    studentToken={studentToken}
                    studentUser={studentUser}
                    subscription={subscription}
                    plans={subscriptionPlans}
                    paymentGateway={paymentGateway}
                    initialSelectedPlanId={initialAdPlanId}
                    onSubscriptionUpdated={handleSubscriptionUpdated}
                    onPaymentSuccessRedirect={() => handleNavigate('dashboard')}
                    onOpenAuthModal={() => setAuthModalOpen(true)}
                    onNavigatePractice={() => handleNavigate('pyqs')}
                    onNavigateMocks={() => handleNavigate('mocks')}
                  />
                )}

                {view === 'profile' && (
                  <ProfileSettings
                    key={studentUser?.id || 'guest'}
                    lang={lang}
                    onChangeLang={handleSelectLanguage}
                    theme={theme}
                    themePreference={themePreference}
                    onChangeTheme={handleChangeTheme}
                    soundEnabled={soundEnabled}
                    soundVolume={soundVolume}
                    onChangeSoundPrefs={handleChangeSoundPrefs}
                    studentUser={studentUser}
                    studentToken={studentToken}
                    onProfileUpdated={(updatedUser) => setStudentUser(updatedUser)}
                    progress={progress}
                    reminder={streakReminder}
                    aiQuota={aiQuota}
                    subscription={subscription}
                    onNavigateSubscription={() => handleNavigate('subscription')}
                    onOpenExamSelector={() => handleNavigate('exam_select')}
                    isInstallable={isInstallable}
                    isInstalled={isInstalled}
                    isIOS={isIOS}
                    onInstallApp={install}
                    onShowIOSInstall={() => setShowIOSInstallModal(true)}
                    onOpenAuthModal={() => setAuthModalOpen(true)}
                    onSignOut={() => void handleStudentSignOut()}
                    onOpenStudyPlan={() => handleNavigate('study_plan')}
                    onNavigate={handleNavigate}
                    onForgotPassword={() => {
                      setAuthInitialView('forgot_password');
                      setAuthPrefillEmail(studentUser?.email || '');
                      setAuthModalOpen(true);
                    }}
                  />
                )}

                {view === 'about' && (
                  <AboutExamRatio
                    lang={lang}
                    appName={brandAppName}
                    isInstallable={isInstallable}
                    isInstalled={isInstalled}
                    isIOS={isIOS}
                    onInstallApp={install}
                    onShowIOSInstall={() => setShowIOSInstallModal(true)}
                    onBackToSettings={() => handleNavigate('profile')}
                    onOpenDeveloperOptions={() => handleNavigate('admin')}
                  />
                )}

                {view === 'admin' && (
                  <DeveloperControlCenter
                    lang={lang}
                    questions={questions}
                    currentAffairs={currentAffairs}
                    adminToken={adminToken}
                    onAdminTokenChange={setAdminToken}
                    onQuestionsChanged={() => fetchQuestions()}
                    onCurrentAffairsChanged={fetchCurrentAffairs}
                    onAppSettingsUpdated={async () => {
                      await loadAppConfig();
                      await fetchAnnouncements();
                      await fetchBanners();
                    }}
                    onExitControlCenter={() => handleNavigate(studentUser ? 'about' : 'dashboard')}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>

        {/* Clean Desktop Footer (Hidden during full-screen VEDA AI Studio) */}
        {view !== 'ai_dost' && (
        <footer className="hidden md:block border-t border-[var(--er-border)] bg-[var(--er-bg)]">
          <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-[var(--er-text-muted)]">
            <div>
              <span className="font-bold text-[var(--er-text)]">{brandAppName}</span> ·{' '}
              <span>{brandTagline || t(lang, 'tagline')}</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('rankings')}
                className="er-press-btn hover:text-[var(--er-accent-text)] cursor-pointer"
              >
                Rankings
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleNavigate('wrong')}
                className="er-press-btn hover:text-[var(--er-accent-text)] cursor-pointer"
              >
                {t(lang, 'navWrongBank')}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleNavigate('bookmarks')}
                className="er-press-btn hover:text-[var(--er-accent-text)] cursor-pointer"
              >
                {t(lang, 'bookmarksTitle')}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleNavigate('about')}
                className="er-press-btn hover:text-[var(--er-accent-text)] cursor-pointer"
              >
                About {brandAppName}
              </button>
            </div>
          </div>
        </footer>
        )}

        {/* Mobile Fixed Bottom Navigation Bar (5 Items: Home, Papers, Mocks, News, Govt Jobs) */}
        {view !== 'ai_dost' && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--er-card)]/95 backdrop-blur-md border-t border-[var(--er-border)] shadow-[0_-8px_28px_rgba(15,23,42,0.12)] pb-safe"
        >
          <div className="grid grid-cols-5 h-[58px] items-center">
            {(
              [
                ['dashboard', Home, t(lang, 'navHome'), view === 'dashboard'],
                [
                  'pyqs',
                  FileText,
                  pickLang(lang, {
                    en: 'Papers',
                    hi: 'पेपर्स',
                    bn: 'পেপারস',
                    ta: 'தாள்கள்',
                  }),
                  ['pyqs', 'books', 'short_notes', 'study_pdfs', 'downloads'].includes(view),
                ],
                [
                  'mocks',
                  ClipboardCheck,
                  t(lang, 'navMocks'),
                  ['mocks', 'topic_practice', 'wrong', 'bookmarks', 'recent_mistakes'].includes(view),
                ],
                [
                  'news',
                  Newspaper,
                  t(lang, 'navNews'),
                  ['news', 'current_affairs'].includes(view),
                ],
                [
                  'govt_jobs',
                  Landmark,
                  pickLang(lang, {
                    en: 'Govt Jobs',
                    hi: 'सरकारी नौकरी',
                    bn: 'সরকারি চাকরি',
                    ta: 'அரசு வேலை',
                  }),
                  view === 'govt_jobs',
                ],
              ] as const
            ).map(([key, Icon, label, active]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleNavigate(key)}
                className={`er-press-icon relative min-h-[44px] h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
                  active ? 'text-[var(--er-accent-text)]' : 'text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={NAV_INDICATOR_TRANSITION}
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[var(--er-accent)]"
                  />
                )}
                <Icon className={`w-5 h-5 transition-transform duration-200 ${active ? 'scale-110' : 'scale-100'}`} />
                <span className="text-[10px] font-bold tracking-tight truncate max-w-[92%]">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </nav>
        )}

        {/* Hamburger Slide-Out Navigation Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              variants={BACKDROP_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex"
              role="dialog"
              aria-modal="true"
              aria-label="ExamRatio Navigation Menu"
            >
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                onClick={(e) => e.stopPropagation()}
                className="w-80 max-w-[85vw] h-full bg-[var(--er-card)] border-r border-[var(--er-border)] flex flex-col justify-between overflow-y-auto shadow-2xl"
              >
                <div className="p-4 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--er-border)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#1D4ED8] text-white font-extrabold flex items-center justify-center shrink-0 overflow-hidden border border-[#2563EB]/30">
                        {studentUser?.avatarUrl && !headerAvatarFailed ? (
                          <img
                            key={`${studentUser.id}:${studentUser.avatarUrl}`}
                            src={studentUser.avatarUrl}
                            alt={studentUser.displayName || studentUser.email || 'Student'}
                            referrerPolicy="no-referrer"
                            onError={() => setHeaderAvatarFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          studentUser?.displayName?.charAt(0)?.toUpperCase() || 'E'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[var(--er-text)] truncate">
                          {studentUser?.displayName || 'Guest Aspirant'}
                        </div>
                        <div className="text-[11px] font-semibold text-[var(--er-accent-text)] truncate">
                          {studentUser
                            ? isPremium
                              ? 'Premium Pass Active'
                              : 'Free Plan'
                            : 'Guest Mode · Browse Free'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      aria-label="Close navigation menu"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text)] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {!studentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        setAuthContextMessage('');
                        setAuthInitialView('login');
                        setAuthModalOpen(true);
                      }}
                      className="er-btn-primary w-full min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In / Create Free Account</span>
                    </button>
                  )}

                  <div className="space-y-1">
                    {(() => {
                      const fallbackLinks = [
                        { id: 'home', label: 'Home Screen', view: 'dashboard', enabled: true },
                        { id: 'books', label: 'Books (400+ Pages)', view: 'books', enabled: true },
                        { id: 'study_pdfs', label: 'Study Material PDFs', view: 'study_pdfs', enabled: true },
                        { id: 'short_notes', label: 'Short Notes (12 Subjects)', view: 'short_notes', enabled: true },
                        { id: 'test_series', label: 'Test Series & Mocks', view: 'mocks', enabled: true },
                        { id: 'daily_ca', label: 'Daily Current Affairs', view: 'current_affairs', enabled: true },
                        { id: 'news', label: 'Latest News Feed', view: 'news', enabled: true },
                        { id: 'pyq', label: 'Previous Year Papers', view: 'pyqs', enabled: true },
                        { id: 'downloads', label: 'Downloads & Saved Vault', view: 'downloads', enabled: true },
                        { id: 'ai_dost', label: 'VEDA AI Tutor', view: 'ai_dost', enabled: true },
                        { id: 'subscription', label: 'Membership & Plans', view: 'subscription', enabled: true },
                        { id: 'profile', label: 'Profile & Settings', view: 'profile', enabled: true },
                        { id: 'govt_jobs', label: 'All-India Govt Jobs', view: 'govt_jobs', enabled: true },
                      ];
                      const rawLinks =
                        navMenuConfig?.drawerLinks && navMenuConfig.drawerLinks.length > 0
                          ? navMenuConfig.drawerLinks.filter(
                              (l) => l.enabled && l.id !== 'batches' && l.view !== 'batches'
                            )
                          : fallbackLinks;
                      const nonGovtLinks = rawLinks.filter(
                        (l) => l.id !== 'govt_jobs' && l.view !== 'govt_jobs'
                      );
                      const govtJobLinks = rawLinks.filter(
                        (l) => l.id === 'govt_jobs' || l.view === 'govt_jobs'
                      );
                      return [...nonGovtLinks, ...govtJobLinks];
                    })().map((link) => {
                      const aliasMap: Record<string, ActiveView> = {
                        home: 'dashboard',
                        mock: 'mocks',
                        pyq: 'pyqs',
                        ai: 'ai_dost',
                      };
                      const resolvedView = (aliasMap[link.view] || link.view) as ActiveView;
                      const isLockedGuest = !studentUser && PROTECTED_VIEWS.has(resolvedView);
                      return (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() => {
                            if (resolvedView === 'books') handleNavigate('books', { tab: 'books' });
                            else if (resolvedView === 'pyqs') handleNavigate('pyqs', { tab: 'pdfs' });
                            else handleNavigate(resolvedView);
                          }}
                          className={`w-full min-h-[42px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
                            view === resolvedView
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[var(--er-text)] hover:bg-[var(--er-card-alt)]'
                          }`}
                        >
                          <span className="truncate">{link.label}</span>
                          {isLockedGuest && (
                            <Lock className="w-3.5 h-3.5 text-[var(--er-text-muted)] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 border-t border-[var(--er-border)] space-y-2 bg-[var(--er-card-alt)]/50">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs font-bold text-[var(--er-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                      <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs font-bold text-[var(--er-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Settings</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('about')}
                    className="w-full min-h-[36px] px-3 rounded-xl text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>About ExamRatio &amp; Developer Control</span>
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Global Search Modal */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              variants={BACKDROP_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={() => setSearchOpen(false)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start justify-center p-3 sm:p-8 pt-12 sm:pt-16"
              role="dialog"
              aria-modal="true"
              aria-label="Search ExamRatio Library"
            >
              <motion.div
                variants={DRAWER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
              >
                <div className="p-3.5 sm:p-4 border-b border-[var(--er-border)] flex items-center gap-2.5">
                  <Search className="w-5 h-5 text-[var(--er-accent-text)] shrink-0" />
                  <input
                    autoFocus
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Books, Short Notes, Study PDFs, PYQs, Govt Jobs, Current Affairs..."
                    className="flex-1 bg-transparent text-sm text-[var(--er-text)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Close Search"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--er-card-alt)] text-[var(--er-text)] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 overflow-y-auto space-y-2">
                  {!searchQuery.trim() ? (
                    <div className="py-6 text-center space-y-3">
                      <p className="text-xs text-[var(--er-text-secondary)]">
                        Type any exam or subject keyword (e.g. Maths, Polity, SSC CGL, NTPC, History).
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {['Mathematics', 'Polity', 'SSC CGL', 'RRB NTPC', 'Biology'].map((qTerm) => (
                          <button
                            key={qTerm}
                            type="button"
                            onClick={() => setSearchQuery(qTerm)}
                            className="px-3 py-1.5 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] cursor-pointer"
                          >
                            {qTerm}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : searchLoading ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--er-text-secondary)]">
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--er-accent-text)]" />
                      <span>Searching ExamRatio catalog...</span>
                    </div>
                  ) : searchResults.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--er-text-muted)]">
                      No matching Books, Short Notes, PDFs, PYQs, or Govt Jobs found for "{searchQuery}".
                    </p>
                  ) : (
                    searchResults.map((item) => (
                      <button
                        key={`${item.type}:${item.id}`}
                        type="button"
                        onClick={() => {
                          const tv = item.targetView as ActiveView;
                          if (tv === 'books') handleNavigate('books', { tab: 'books' });
                          else if (tv === 'pyqs') handleNavigate('pyqs', { tab: 'pdfs' });
                          else handleNavigate(tv);
                        }}
                        className="w-full text-left p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                            {item.badge} {item.isFree ? '· FREE' : '· PREMIUM'}
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--er-text-muted)] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        <FileSpreadsheet className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Language Onboarding Modal */}
        <LanguageOnboardingModal
          open={showLanguageOnboarding}
          initialLang={lang}
          onConfirm={handleConfirmOnboardingLang}
        />

        {/* Platform-Aware Manual Install Guide Modal (Triggered strictly from Settings -> About) */}
        <AnimatePresence>
          {showIOSInstallModal && (
            <motion.div
              variants={BACKDROP_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <motion.div
                variants={DRAWER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-sm rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-6 space-y-4"
              >
                <h3 className="text-base font-extrabold text-[var(--er-text)]">
                  {isIOS ? 'Install ExamRatio on iPhone / iPad' : 'Install ExamRatio App'}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                  {isIOS
                    ? '1. Open ExamRatio in Safari. 2. Tap the Share icon. 3. Scroll down and tap "Add to Home Screen".'
                    : 'Open your browser menu (⋮ or Address Bar Install icon) and tap "Install ExamRatio" or "Add to Home Screen" for full-screen offline study access.'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSInstallModal(false)}
                  className="er-btn-primary min-h-[44px] w-full rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  Close
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Login-Required Popup & Study Feature Redirect Modal */}
        <StudentAuthModal
          lang={lang}
          open={authModalOpen}
          mode="modal"
          initialView={authInitialView}
          prefillEmail={authPrefillEmail}
          contextMessage={authContextMessage}
          googleClientId={appConfig?.googleClientId ?? null}
          branding={brandSettings}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthContextMessage('');
            setPendingAuthRedirect(null);
            pendingAuthRedirectRef.current = null;
          }}
          onBackToHome={() => {
            setAuthModalOpen(false);
            setAuthContextMessage('');
            setPendingAuthRedirect(null);
            pendingAuthRedirectRef.current = null;
            setView('dashboard');
          }}
          onAuthenticated={handleAuthenticated}
        />

        {/* Startup Subscription Advertisement (Dismissible with Skip / Close X) */}
        <PremiumIntroModal
          open={showStartupAd}
          lang={lang}
          popupConfig={appConfig?.popupConfig}
          plans={subscriptionPlans}
          isPremium={isPremium}
          registeredUsersCount={appConfig?.registeredUsersCount ?? 0}
          onClose={() => setShowStartupAd(false)}
          onUpgrade={(selectedPlanId) => {
            setShowStartupAd(false);
            if (selectedPlanId) setInitialAdPlanId(selectedPlanId);
            void handleUpgradeNavigate();
          }}
        />

        {/* PAID-ONLY Floating VEDA AI Launcher (Never displayed to unpaid users) */}
        <AnimatePresence>
          {isPremium &&
            !activeSessionLock &&
            view !== 'admin' &&
            view !== 'ai_dost' &&
            !aiDrawerOpen &&
            remoteFlags?.aiDostEnabled !== false && (
              <motion.button
                key="veda-ai-floating-btn"
                type="button"
                initial={{ opacity: 0, scale: 0.72, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.72, y: 14 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  playSoundEffect('click');
                  triggerHaptic(10);
                  setAiDrawerOpen(true);
                }}
                aria-label="Open VEDA AI"
                title="VEDA AI"
                className="fixed bottom-[68px] right-3.5 md:bottom-6 md:right-6 z-40 group flex items-center gap-2 p-1 rounded-full bg-[#1D4ED8] border-2 border-white shadow-[0_12px_32px_rgba(37,99,235,0.38)] cursor-pointer"
              >
                <VedaAiSvgLogo className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
                <span className="hidden sm:inline-block pr-3 text-xs font-extrabold text-white tracking-tight">
                  VEDA AI
                </span>
              </motion.button>
            )}
        </AnimatePresence>

        {/* Contextual VEDA AI Solutions Slide-Over Drawer */}
        <AnimatePresence>
          {aiDrawerOpen && (
            <motion.div
              variants={BACKDROP_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-end p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label={t(lang, 'aiDostTitle')}
            >
              <motion.div
                variants={DRAWER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full sm:max-w-2xl h-[88vh] sm:h-[85vh] rounded-t-3xl sm:rounded-[20px] border border-[var(--er-border)] bg-[var(--er-bg)] shadow-[0_24px_60px_rgba(0,0,0,0.6)] overflow-hidden flex flex-col"
              >
                <AiDostPanel
                  lang={lang}
                  studentToken={studentToken}
                  adminToken={adminToken}
                  onAdminTokenChange={setAdminToken}
                  onAppConfigRefresh={async () => {
                    await loadAppConfig();
                    await fetchAnnouncements();
                    await fetchBanners();
                    await fetchQuestions();
                  }}
                  quota={aiQuota}
                  onQuotaChange={setAiQuota}
                  onUpgradeToPremium={handleUpgradeNavigate}
                  variant="drawer"
                  pendingQuestion={pendingAiQuestion}
                  onPendingConsumed={() => setPendingAiQuestion(null)}
                  onCloseDrawer={() => setAiDrawerOpen(false)}
                  threads={aiThreads}
                  activeThreadId={activeAiThreadId}
                  onThreadsChange={setAiThreads}
                  onActiveThreadChange={setActiveAiThreadId}
                  mode={aiMode}
                  onModeChange={setAiMode}
                  preferHinglish={preferHinglish}
                  onPreferHinglishChange={setPreferHinglish}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
