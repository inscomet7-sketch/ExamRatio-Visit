import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Newspaper,
  NotebookPen,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { EXAM_OPTIONS, SUBJECTS, getSubjectLabel } from '../data/topics.ts';
import type {
  AdminAuditLogEntry,
  AdminConfigSnapshot,
  AdminNotificationBroadcast,
  AdminReminderSchedulePreset,
  AppAnnouncement,
  AuthorizedDevice,
  CaAutomationConfig,
  CaFeedRecord,
  ControlCenterAnalytics,
  CurrentAffairNote,
  CurrentAffairsCategory,
  DailyPaperSummary,
  DeveloperIntegrationsState,
  DifficultyLevel,
  ExamCategory,
  ExamConfig,
  ExamSectionRule,
  GovtJobCategory,
  GovtJobDateStatus,
  GovtJobDateStatuses,
  GovtJobNotification,
  GovtJobStatusBadge,
  GovtJobUpdateType,
  Language,
  LiveCurrentAffairArticle,
  ManagedLanguage,
  ManagedPaper,
  MembershipHistoryEntry,
  NotificationCategory,
  PaymentGatewayStatus,
  PaymentOrderStatus,
  PopupSettings,
  Question,
  RemoteAppConfig,
  StudentUser,
  SubjectKey,
  SubscriptionPlanExtended,
  SubscriptionPlanId,
  ThemeTokens,
  UpiAppId,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import {
  AdminAiAutomationPanel,
  AdminBackupsPanel,
  AdminBatchesPanel,
  AdminLayoutAndCapabilitiesPanel,
  AdminStudyMaterialsPanel,
} from './AdminExpansionPanels.tsx';
import {
  BannersAdminPanel,
  NewsAdminPanel,
  PdfPapersAdminPanel,
  VinodAiAdminPanel,
} from './AdminUpgradePanels.tsx';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';

interface DeveloperControlCenterProps {
  lang: Language;
  questions: Question[];
  currentAffairs: CurrentAffairNote[];
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onQuestionsChanged: () => Promise<void>;
  onCurrentAffairsChanged: () => Promise<void>;
  onAppSettingsUpdated?: () => Promise<void>;
  onExitControlCenter?: () => void;
}

type SectionTab =
  | 'analytics'
  | 'users'
  | 'batches'
  | 'materials'
  | 'papers'
  | 'vinod_ai'
  | 'pdf_papers'
  | 'banners'
  | 'news'
  | 'plans'
  | 'payments'
  | 'notifications'
  | 'announcements'
  | 'layout_modules'
  | 'ai_automation'
  | 'govt_jobs'
  | 'integrations'
  | 'backups'
  | 'app_settings'
  | 'security';

interface AdminUserRow extends StudentUser {
  premiumPlanId: SubscriptionPlanId | null;
  premiumExpiresAt: string | null;
  subscriptionStatus: string;
  lastLoginAt: string | null;
  blocked: boolean;
  suspendedUntil: string | null;
  adminNotes: string;
  mockCount: number;
  bestScore: number;
  avgScore: number;
  verifiedPaymentCount: number;
}

interface AdminPaymentRow {
  orderId: string;
  actorId: string;
  userId: string | null;
  username: string | null;
  displayName: string | null;
  email: string | null;
  planId: SubscriptionPlanId;
  planName: string;
  amountPaise: number;
  currency: string;
  status: PaymentOrderStatus;
  paymentId: string | null;
  upiApp: UpiAppId | null;
  failureReason: string | null;
  refundStatus: string;
  refundAmountPaise: number;
  refundId: string | null;
  refundedAt: string | null;
  webhookVerified: boolean;
  createdAt: string;
  paidAt: string | null;
}

function formatInr(paise: number): string {
  const rupees = Math.round((Number(paise) || 0) / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function SimpleSvgBarChart({
  title,
  items,
  valueFormatter = (v) => String(v),
  barColor = '#2563EB',
}: {
  title: string;
  items: Array<{ label: string; value: number }>;
  valueFormatter?: (v: number) => string;
  barColor?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const totalVal = items.reduce((s, i) => s + i.value, 0);

  return (
    <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200">{title}</span>
        <span className="text-xs font-mono-num font-bold text-[#38BDF8]">
          Total: {valueFormatter(totalVal)}
        </span>
      </div>
      {items.length === 0 ? (
        <div className="h-32 flex items-center justify-center text-xs text-slate-400">
          No activity recorded in this window.
        </div>
      ) : (
        <div className="space-y-2">
          <svg
            viewBox={`0 0 ${Math.max(280, items.length * 24)} 110`}
            className="w-full h-32 overflow-visible"
            role="img"
            aria-label={title}
          >
            {items.map((item, idx) => {
              const barW = 14;
              const gap = 10;
              const x = idx * (barW + gap) + 4;
              const h = Math.max(3, Math.round((item.value / maxVal) * 84));
              const y = 92 - h;
              return (
                <g key={item.label + idx}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={3}
                    fill={item.value > 0 ? barColor : '#1E335E'}
                  >
                    <title>{`${item.label}: ${valueFormatter(item.value)}`}</title>
                  </rect>
                  {(idx % Math.max(1, Math.floor(items.length / 6)) === 0 ||
                    idx === items.length - 1) && (
                    <text
                      x={x + barW / 2}
                      y={106}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#94A3B8"
                    >
                      {item.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

export function DeveloperControlCenter({
  lang,
  questions,
  currentAffairs,
  adminToken,
  onAdminTokenChange,
  onQuestionsChanged,
  onCurrentAffairsChanged,
  onAppSettingsUpdated,
  onExitControlCenter,
}: DeveloperControlCenterProps) {
  // Two-step auth state
  const [step, setStep] = useState<1 | 2>(1);
  const [step1Token, setStep1Token] = useState<string | null>(null);
  const [step1Password, setStep1Password] = useState('');
  const [step2Password, setStep2Password] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockoutTimerSec, setLockoutTimerSec] = useState(0);

  // Active tab & status
  const [activeTab, setActiveTab] = useState<SectionTab>('analytics');
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // 1. Live Analytics state
  const [analytics, setAnalytics] = useState<ControlCenterAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  // 2. Users state
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'subscribed' | 'free' | 'blocked' | 'suspended'>('all');
  const [selectedUserDetail, setSelectedUserDetail] = useState<{
    user: AdminUserRow;
    stats: { testsAttempted: number; avgScore: number; questionsAttempted: number; questionsCorrect: number };
    mocks: Array<Record<string, unknown>>;
    payments: Array<Record<string, unknown>>;
  } | null>(null);
  const [userDevices, setUserDevices] = useState<AuthorizedDevice[]>([]);
  const [userDevicesLoading, setUserDevicesLoading] = useState(false);
  const [membershipHistory, setMembershipHistory] = useState<MembershipHistoryEntry[]>([]);
  const [grantUserPlanId, setGrantUserPlanId] = useState<SubscriptionPlanId>('plan_6m');
  const [freeGrantForm, setFreeGrantForm] = useState<{
    durationKey: '7d' | '30d' | '90d' | '180d' | '365d' | 'lifetime';
    action: 'grant' | 'extend' | 'revoke';
    planId: SubscriptionPlanId;
    notes: string;
    busy: boolean;
  }>({
    durationKey: '30d',
    action: 'grant',
    planId: 'plan_1m',
    notes: '',
    busy: false,
  });
  const [userNotesDraft, setUserNotesDraft] = useState('');
  const [suspendDaysDraft, setSuspendDaysDraft] = useState(7);

  // 3. Papers & Content state
  const [paperSubTab, setPaperSubTab] = useState<'managed' | 'questions' | 'bulk' | 'exams' | 'daily' | 'ca'>('managed');
  const [managedPapers, setManagedPapers] = useState<ManagedPaper[]>([]);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [paperForm, setPaperForm] = useState<{
    title: string;
    paperType: 'pyq' | 'mock';
    examCode: string;
    examName: string;
    examYear: number;
    subject: string;
    chapter: string;
    durationMinutes: number;
    marksPerCorrect: number;
    negativeMarks: number;
    status: 'draft' | 'scheduled' | 'published';
    scheduledAt: string;
    questions: Question[];
  }>({
    title: '',
    paperType: 'mock',
    examCode: 'ssc_cgl',
    examName: 'SSC CGL',
    examYear: new Date().getFullYear(),
    subject: 'ALL',
    chapter: 'Full Paper',
    durationMinutes: 60,
    marksPerCorrect: 2,
    negativeMarks: 0.5,
    status: 'draft',
    scheduledAt: '',
    questions: [],
  });
  const [paperManualQ, setPaperManualQ] = useState({
    subject: 'maths' as SubjectKey,
    topic: 'Percentage',
    difficulty: 'Medium' as DifficultyLevel,
    questionEn: '',
    questionHi: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
    explanationEn: '',
  });
  const [paperPreviewOpen, setPaperPreviewOpen] = useState(false);

  // Question Bank CRUD state (existing endpoints preserved)
  const [qForm, setQForm] = useState({
    subject: 'maths' as SubjectKey,
    topic: 'Percentage',
    examCategory: 'SSC' as ExamCategory,
    examName: 'SSC CGL',
    examYear: new Date().getFullYear(),
    examShift: '',
    difficulty: 'Medium' as DifficultyLevel,
    questionEn: '',
    questionHi: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
    correctIndex: 0,
    explanationEn: '',
    explanationHi: '',
  });
  const [qBulkRaw, setQBulkRaw] = useState('');
  const [qBankSearch, setQBankSearch] = useState('');

  // Exam configs & daily tests & CA
  const [examConfigs, setExamConfigs] = useState<ExamConfig[]>([]);
  const [editingExamCode, setEditingExamCode] = useState<string | null>(null);
  const [newExamCfg, setNewExamCfg] = useState<{
    name: string;
    shortName: string;
    examCode: string;
    examGroup: 'railway' | 'ssc' | 'other';
    description: string;
    totalQuestions: number;
    durationMinutes: number;
    marksPerCorrect: number;
    negativeMarks: number;
    logoUrl: string;
    sectionTimingEnabled: boolean;
    sectionRules: ExamSectionRule[];
  }>({
    name: '',
    shortName: '',
    examCode: '',
    examGroup: 'other',
    description: '',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.25,
    logoUrl: '',
    sectionTimingEnabled: false,
    sectionRules: [],
  });
  const [dailyPapers, setDailyPapers] = useState<DailyPaperSummary[]>([]);
  const [caArticles, setCaArticles] = useState<LiveCurrentAffairArticle[]>([]);
  const [caFeeds, setCaFeeds] = useState<CaFeedRecord[]>([]);
  const [caConfig, setCaConfig] = useState<CaAutomationConfig | null>(null);
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [caPdfLang, setCaPdfLang] = useState<'bilingual' | 'en' | 'hi'>('bilingual');
  const [caPdfBusy, setCaPdfBusy] = useState(false);
  const [caEditor, setCaEditor] = useState<{
    id: string;
    titleEn: string;
    titleHi: string;
    summaryEn: string;
    summaryHi: string;
    oneLinerEn: string;
    oneLinerHi: string;
    fullContentEn: string;
    category: CurrentAffairsCategory;
    sourceName: string;
    imageUrl: string;
    publishedDate: string;
    examTagsText: string;
  }>({
    id: '',
    titleEn: '',
    titleHi: '',
    summaryEn: '',
    summaryHi: '',
    oneLinerEn: '',
    oneLinerHi: '',
    fullContentEn: '',
    category: 'National',
    sourceName: 'ExamRatio Editorial Desk',
    imageUrl: '/media/news/national_policy.jpg',
    publishedDate: new Date().toISOString().slice(0, 10),
    examTagsText: 'SSC CGL, RRB NTPC, UPSC',
  });

  // 4. Subscription plans state
  const [plans, setPlans] = useState<SubscriptionPlanExtended[]>([]);
  const [planDraft, setPlanDraft] = useState<{
    id: string;
    name: string;
    durationMonths: number;
    durationDays: number;
    priceInr: number;
    savingsPercent: number;
    sortOrder: number;
    highlighted: boolean;
    enabled: boolean;
    autoRenewalEnabled: boolean;
    promoBadge: string;
    promoOfferText: string;
    paymentLinkUrl: string;
    benefitsText: string;
  }>({
    id: '',
    name: '',
    durationMonths: 6,
    durationDays: 180,
    priceInr: 499,
    savingsPercent: 16,
    sortOrder: 4,
    highlighted: true,
    enabled: true,
    autoRenewalEnabled: false,
    promoBadge: '',
    promoOfferText: '',
    paymentLinkUrl: '',
    benefitsText: '',
  });
  const [creatingNewPlan, setCreatingNewPlan] = useState(false);

  // 5. Payments state
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [gatewayStatus, setGatewayStatus] = useState<PaymentGatewayStatus | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'pending' | 'failed' | 'refunded'>('all');
  const [paymentSearch, setPaymentSearch] = useState('');

  // 6. Notifications & Daily Study Reminder Presets state
  const [broadcasts, setBroadcasts] = useState<AdminNotificationBroadcast[]>([]);
  const [notifForm, setNotifForm] = useState({
    title: '',
    body: '',
    category: 'exam_update' as NotificationCategory,
    targetAudience: 'all' as 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users',
    targetExamGroup: 'SSC CGL',
    targetUserIdsText: '',
    scheduledAt: '',
  });
  const [reminderSchedules, setReminderSchedules] = useState<AdminReminderSchedulePreset[]>([]);
  const [scheduleDraft, setScheduleDraft] = useState({
    id: '',
    label: '',
    time: '08:00',
    message: '',
    enabled: true,
    sortOrder: 1,
  });

  // 7. Announcements state
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [annForm, setAnnForm] = useState({
    id: '',
    heading: '',
    description: '',
    imageUrl: '',
    targetAudience: 'all' as 'all' | 'free' | 'subscribed' | 'exam_group',
    targetExamGroup: 'SSC CGL',
    status: 'published' as 'draft' | 'scheduled' | 'published',
    scheduledAt: '',
    sendNotification: false,
  });

  // 8. Remote App Settings & Languages state
  const [settingsSubTab, setSettingsSubTab] = useState<'branding' | 'config' | 'languages'>('branding');
  const [remoteConfig, setRemoteConfig] = useState<RemoteAppConfig | null>(null);
  const [popupConfig, setPopupConfig] = useState<PopupSettings | null>(null);
  const [defaultTheme, setDefaultTheme] = useState<'dark' | 'light'>('dark');
  const [lbSettings, setLbSettings] = useState({
    initialBaselineCount: 25008,
    includeBaselineInDisplay: true,
  });
  const [languages, setLanguages] = useState<ManagedLanguage[]>([]);
  const [newLangForm, setNewLangForm] = useState({
    code: '',
    nativeName: '',
    englishName: '',
    shortCode: '',
    sampleGreeting: '',
  });
  const [editingTranslationsLang, setEditingTranslationsLang] = useState<string>('en');
  const [translationsDraft, setTranslationsDraft] = useState<string>('{}');

  // 9. Security & Audit Log state
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState('');
  const [configHistory, setConfigHistory] = useState<AdminConfigSnapshot[]>([]);
  const [pwForm, setPwForm] = useState({
    currentStep1: '',
    currentStep2: '',
    newStep1: '',
    newStep2: '',
  });

  // 10. Developer Integrations, Govt Jobs & One-Image Theme Changer state
  const [integrations, setIntegrations] = useState<DeveloperIntegrationsState | null>(null);
  const [integrationsSaving, setIntegrationsSaving] = useState(false);
  const [integrationTestResult, setIntegrationTestResult] = useState<{
    category: string;
    ok: boolean;
    message: string;
  } | null>(null);
  const [paySecretsDraft, setPaySecretsDraft] = useState({
    keyId: '',
    keySecret: '',
    webhookSecret: '',
    merchantUpiId: 'mikeyhume1@okaxis',
    enabled: true,
  });
  const [fbSecretsDraft, setFbSecretsDraft] = useState({
    projectId: 'examratio-b0eb2',
    authDomain: 'examratio-b0eb2.firebaseapp.com',
    appId: '',
    apiKey: '',
    enabled: true,
  });
  const [ytDraft, setYtDraft] = useState({ apiKey: '', enabled: true });
  const [emailDraft, setEmailDraft] = useState({
    resendApiKey: '',
    resendFromEmail: 'ExamRatio <onboarding@resend.dev>',
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    smtpFromEmail: '',
    customNotificationWebhookUrl: '',
    customWebhookEnabled: false,
  });
  const [portabilityStatus, setPortabilityStatus] = useState<{
    environment: {
      activeFirebaseProjectId: string;
      activeFirebaseAppId: string;
      activeFirestoreDatabaseId: string;
      firebaseUsingEnvOverride: boolean;
      googleOAuthClientConfigured: boolean;
      googleOAuthClientId: string | null;
      appOrigin: string;
      emailProvider: string;
      emailConfigured: boolean;
      geminiConfigured: boolean;
      razorpayConfigured: boolean;
      sqlitePath: string;
      guideFile: string;
    };
    checks: Array<{ id: string; label: string; ok: boolean; detail: string }>;
  } | null>(null);
  const [adminGovtJobs, setAdminGovtJobs] = useState<GovtJobNotification[]>([]);
  const [jobsScanning, setJobsScanning] = useState(false);
  const [jobImageUploading, setJobImageUploading] = useState(false);
  const [provisioningJobId, setProvisioningJobId] = useState<string | null>(null);
  const [jobFormOpen, setJobFormOpen] = useState(false);
  const [jobSaving, setJobSaving] = useState(false);
  const [jobForm, setJobForm] = useState<{
    id: string;
    title: string;
    department: string;
    postName: string;
    category: GovtJobCategory;
    stateName: string;
    statusBadge: GovtJobStatusBadge;
    updateType: GovtJobUpdateType;
    imageUrl: string;
    vacanciesCount: string;
    startDate: string;
    lastDate: string;
    feePaymentDeadline: string;
    admitCardDate: string;
    examDate: string;
    resultDate: string;
    dateStatuses: GovtJobDateStatuses;
    officialUrl: string;
    applyUrl: string;
    notificationUrl: string;
    linkedExamCode: string;
    summary: string;
    eligibility: string;
    ageLimit: string;
    applicationFee: string;
    selectionProcess: string;
  }>({
    id: '',
    title: '',
    department: '',
    postName: '',
    category: 'Central',
    stateName: '',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    imageUrl: '',
    vacanciesCount: '',
    startDate: '',
    lastDate: '',
    feePaymentDeadline: '',
    admitCardDate: '',
    examDate: '',
    resultDate: '',
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'expected',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: '',
    notificationUrl: '',
    linkedExamCode: '',
    summary: '',
    eligibility: '',
    ageLimit: '',
    applicationFee: '',
    selectionProcess: '',
  });
  const [themeImgDataUrl, setThemeImgDataUrl] = useState<string | null>(null);
  const [extractedTheme, setExtractedTheme] = useState<ThemeTokens | null>(null);
  const [themeExtracting, setThemeExtracting] = useState(false);
  const [themePublishing, setThemePublishing] = useState(false);

  // Countdown for lockout
  useEffect(() => {
    if (lockoutTimerSec <= 0) return;
    const t = window.setInterval(() => {
      setLockoutTimerSec((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockoutTimerSec]);

  const adminHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (json) h['Content-Type'] = 'application/json';
      if (adminToken) h.Authorization = `Bearer ${adminToken}`;
      return h;
    },
    [adminToken]
  );

  // Verify existing admin token if present
  useEffect(() => {
    if (!adminToken) return;
    fetch('/api/admin/verify', { headers: { Authorization: `Bearer ${adminToken}` } })
      .then((r) => {
        if (!r.ok) onAdminTokenChange(null);
      })
      .catch(() => {});
  }, [adminToken, onAdminTokenChange]);

  // Data loaders
  const loadAnalytics = useCallback(async () => {
    if (!adminToken) return;
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const q = new URLSearchParams();
      if (dateStart) q.set('start', dateStart);
      if (dateEnd) q.set('end', dateEnd);
      const res = await fetch(`/api/admin/analytics?${q.toString()}`, { headers: adminHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load live analytics.');
      setAnalytics(data as ControlCenterAnalytics);
    } catch (err) {
      setAnalyticsError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [adminToken, dateStart, dateEnd, adminHeaders]);

  const loadUsers = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/users?search=${encodeURIComponent(userSearch)}`, {
      headers: adminHeaders(),
    });
    if (res.ok) {
      const d = await res.json();
      setUsers(Array.isArray(d.users) ? d.users : []);
    }
  }, [adminToken, userSearch, adminHeaders]);

  const loadPapersAndContent = useCallback(async () => {
    if (!adminToken) return;
    const [pRes, eRes, dRes, caRes, feedsRes] = await Promise.all([
      fetch('/api/admin/papers', { headers: adminHeaders() }),
      fetch('/api/admin/exam-configs', { headers: adminHeaders() }),
      fetch('/api/admin/daily-tests', { headers: adminHeaders() }),
      fetch('/api/admin/ca/status', { headers: adminHeaders() }),
      fetch('/api/admin/ca/feeds', { headers: adminHeaders() }),
    ]);
    if (pRes.ok) {
      const d = await pRes.json();
      setManagedPapers(Array.isArray(d.papers) ? d.papers : []);
    }
    if (eRes.ok) {
      const d = await eRes.json();
      setExamConfigs(Array.isArray(d.configs) ? d.configs : []);
    }
    if (dRes.ok) {
      const d = await dRes.json();
      setDailyPapers(Array.isArray(d.papers) ? d.papers : []);
    }
    if (caRes.ok) {
      const d = await caRes.json();
      setCaConfig(d.config || null);
      const artRes = await fetch('/api/live-ca?limit=40');
      if (artRes.ok) {
        const ad = await artRes.json();
        setCaArticles(Array.isArray(ad.articles) ? ad.articles : []);
      }
    }
    if (feedsRes.ok) {
      const d = await feedsRes.json();
      setCaFeeds(Array.isArray(d.feeds) ? d.feeds : []);
    }
  }, [adminToken, adminHeaders]);

  const loadPlansAndPayments = useCallback(async () => {
    if (!adminToken) return;
    const [plRes, payRes] = await Promise.all([
      fetch('/api/admin/plans', { headers: adminHeaders() }),
      fetch('/api/admin/payments', { headers: adminHeaders() }),
    ]);
    if (plRes.ok) {
      const d = await plRes.json();
      setPlans(Array.isArray(d.plans) ? d.plans : []);
    }
    if (payRes.ok) {
      const d = await payRes.json();
      setPayments(Array.isArray(d.orders) ? d.orders : []);
      setGatewayStatus(d.gatewayStatus || null);
    }
  }, [adminToken, adminHeaders]);

  const loadNotificationsAndAnnouncements = useCallback(async () => {
    if (!adminToken) return;
    const [nRes, aRes, sRes] = await Promise.all([
      fetch('/api/admin/notifications', { headers: adminHeaders() }),
      fetch('/api/admin/announcements', { headers: adminHeaders() }),
      fetch('/api/admin/notification-schedules', { headers: adminHeaders() }),
    ]);
    if (nRes.ok) {
      const d = await nRes.json();
      setBroadcasts(Array.isArray(d.notifications) ? d.notifications : []);
    }
    if (aRes.ok) {
      const d = await aRes.json();
      setAnnouncements(Array.isArray(d.announcements) ? d.announcements : []);
    }
    if (sRes.ok) {
      const d = await sRes.json();
      setReminderSchedules(Array.isArray(d.schedules) ? d.schedules : []);
    }
  }, [adminToken, adminHeaders]);

  const loadAppSettingsAndLanguages = useCallback(async () => {
    if (!adminToken) return;
    const [rcRes, sRes, lRes, lbRes] = await Promise.all([
      fetch('/api/admin/remote-config', { headers: adminHeaders() }),
      fetch('/api/admin/settings', { headers: adminHeaders() }),
      fetch('/api/admin/languages', { headers: adminHeaders() }),
      fetch('/api/admin/leaderboard-settings', { headers: adminHeaders() }),
    ]);
    if (rcRes.ok) {
      const d = await rcRes.json();
      setRemoteConfig(d.remoteConfig || null);
    }
    if (sRes.ok) {
      const d = await sRes.json();
      if (d.settings) {
        setPopupConfig(d.settings.popupConfig || null);
        setDefaultTheme(d.settings.defaultTheme === 'light' ? 'light' : 'dark');
      }
    }
    if (lRes.ok) {
      const d = await lRes.json();
      const list: ManagedLanguage[] = Array.isArray(d.languages) ? d.languages : [];
      setLanguages(list);
      const target = list.find((l) => l.code === editingTranslationsLang) || list[0];
      if (target) {
        setTranslationsDraft(JSON.stringify(target.translations || {}, null, 2));
      }
    }
    if (lbRes.ok) {
      const d = await lbRes.json();
      if (d.settings) {
        setLbSettings({
          initialBaselineCount: Number(d.settings.initialBaselineCount) || 25008,
          includeBaselineInDisplay: d.settings.includeBaselineInDisplay !== false,
        });
      }
    }
  }, [adminToken, adminHeaders, editingTranslationsLang]);

  const loadSecurityAndAudit = useCallback(async () => {
    if (!adminToken) return;
    const [aRes, hRes] = await Promise.all([
      fetch(`/api/admin/audit-logs?action=${encodeURIComponent(auditFilter)}`, {
        headers: adminHeaders(),
      }),
      fetch('/api/admin/config-history', { headers: adminHeaders() }),
    ]);
    if (aRes.ok) {
      const d = await aRes.json();
      setAuditLogs(Array.isArray(d.logs) ? d.logs : []);
    }
    if (hRes.ok) {
      const d = await hRes.json();
      setConfigHistory(Array.isArray(d.history) ? d.history : []);
    }
  }, [adminToken, auditFilter, adminHeaders]);

  const loadIntegrationsState = useCallback(async () => {
    if (!adminToken) return;
    const [res, portRes] = await Promise.all([
      fetch('/api/admin/integrations', { headers: adminHeaders() }),
      fetch('/api/admin/portability-status', { headers: adminHeaders() }),
    ]);
    if (res.ok) {
      const d = (await res.json()) as { integrations?: DeveloperIntegrationsState };
      if (d.integrations) {
        setIntegrations(d.integrations);
        setPaySecretsDraft({
          keyId: d.integrations.paymentConfig.keyId || '',
          keySecret: '',
          webhookSecret: '',
          merchantUpiId: d.integrations.paymentConfig.merchantUpiId || 'mikeyhume1@okaxis',
          enabled: d.integrations.paymentConfig.enabled !== false,
        });
        setFbSecretsDraft({
          projectId: d.integrations.firebaseConfig.projectId || 'examratio-b0eb2',
          authDomain: d.integrations.firebaseConfig.authDomain || 'examratio-b0eb2.firebaseapp.com',
          appId: d.integrations.firebaseConfig.appId || '',
          apiKey: '',
          enabled: d.integrations.firebaseConfig.enabled !== false,
        });
        setYtDraft({
          apiKey: '',
          enabled: d.integrations.youtubeConfig?.enabled !== false,
        });
        setEmailDraft({
          resendApiKey: '',
          resendFromEmail: d.integrations.otherConfig.resendFromEmail || 'ExamRatio <onboarding@resend.dev>',
          smtpHost: d.integrations.otherConfig.smtpHost || '',
          smtpPort: Number(d.integrations.otherConfig.smtpPort) || 587,
          smtpSecure: Boolean(d.integrations.otherConfig.smtpSecure),
          smtpUser: d.integrations.otherConfig.smtpUser || '',
          smtpPass: '',
          smtpFromEmail: d.integrations.otherConfig.smtpFromEmail || '',
          customNotificationWebhookUrl: d.integrations.otherConfig.customNotificationWebhookUrl || '',
          customWebhookEnabled: Boolean(d.integrations.otherConfig.customWebhookEnabled),
        });
      }
    }
    if (portRes.ok) {
      const pd = await portRes.json().catch(() => ({}));
      if (pd.ok && pd.environment) {
        setPortabilityStatus({
          environment: pd.environment,
          checks: Array.isArray(pd.checks) ? pd.checks : [],
        });
      }
    }
  }, [adminToken, adminHeaders]);

  const loadAdminGovtJobs = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch('/api/govt-jobs?limit=80', { headers: adminHeaders() });
    if (res.ok) {
      const d = (await res.json()) as { jobs?: GovtJobNotification[] };
      setAdminGovtJobs(Array.isArray(d.jobs) ? d.jobs : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    if (!adminToken) return;
    if (activeTab === 'analytics') void loadAnalytics();
    else if (activeTab === 'users') {
      void loadUsers();
      void loadPlansAndPayments();
    } else if (activeTab === 'papers') void loadPapersAndContent();
    else if (activeTab === 'plans' || activeTab === 'payments') void loadPlansAndPayments();
    else if (activeTab === 'notifications' || activeTab === 'announcements')
      void loadNotificationsAndAnnouncements();
    else if (activeTab === 'app_settings' || activeTab === 'layout_modules')
      void loadAppSettingsAndLanguages();
    else if (activeTab === 'integrations') void loadIntegrationsState();
    else if (activeTab === 'govt_jobs') void loadAdminGovtJobs();
    else if (activeTab === 'security') void loadSecurityAndAudit();
  }, [
    adminToken,
    activeTab,
    loadAnalytics,
    loadUsers,
    loadPapersAndContent,
    loadPlansAndPayments,
    loadNotificationsAndAnnouncements,
    loadAppSettingsAndLanguages,
    loadIntegrationsState,
    loadAdminGovtJobs,
    loadSecurityAndAudit,
  ]);

  useEffect(() => {
    if (!adminToken || !autoRefresh || activeTab !== 'analytics') return;
    const id = window.setInterval(() => void loadAnalytics(), 30000);
    return () => window.clearInterval(id);
  }, [adminToken, autoRefresh, activeTab, loadAnalytics]);

  // Two-Step Login Handlers
  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login/step1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: step1Password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.retryAfterSec) setLockoutTimerSec(Number(data.retryAfterSec));
        setAuthError(data.error || 'First step verification failed.');
        playSoundEffect('wrong');
        return;
      }
      playSoundEffect('correct');
      setStep1Token(data.step1Token);
      setStep1Password('');
      setStep(2);
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!step1Token) {
      setStep(1);
      return;
    }
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login/step2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step1Token, password: step2Password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.retryAfterSec) setLockoutTimerSec(Number(data.retryAfterSec));
        setAuthError(data.error || 'Second step verification failed.');
        playSoundEffect('wrong');
        return;
      }
      playSoundEffect('unlock');
      setStep2Password('');
      setStep1Token(null);
      setStep(1);
      onAdminTokenChange(data.token);
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter === 'subscribed' && !u.isPremium) return false;
      if (userFilter === 'free' && u.isPremium) return false;
      if (userFilter === 'blocked' && !u.blocked) return false;
      if (userFilter === 'suspended' && !u.isSuspended) return false;
      return true;
    });
  }, [users, userFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (paymentFilter === 'refunded' && p.refundStatus !== 'refunded') return false;
      if (['paid', 'pending', 'failed'].includes(paymentFilter) && p.status !== paymentFilter) return false;
      if (!q) return true;
      return (
        p.orderId.toLowerCase().includes(q) ||
        (p.paymentId || '').toLowerCase().includes(q) ||
        (p.username || '').toLowerCase().includes(q) ||
        (p.userId || '').toLowerCase().includes(q)
      );
    });
  }, [payments, paymentFilter, paymentSearch]);

  const filteredBankQuestions = useMemo(() => {
    const q = qBankSearch.trim().toLowerCase();
    if (!q) return questions.slice(0, 60);
    return questions
      .filter(
        (item) =>
          item.questionEn.toLowerCase().includes(q) ||
          item.topic.toLowerCase().includes(q) ||
          item.examName.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [questions, qBankSearch]);

  const notify = (type: 'ok' | 'err', text: string) => {
    setStatusBanner({ type, text });
    playSoundEffect(type === 'ok' ? 'correct' : 'wrong');
  };

  const askConfirm = (title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void>) => {
    setConfirmDialog({ title, message, confirmLabel, onConfirm });
  };

  const downloadCsvFromEndpoint = async (endpoint: string, filename: string) => {
    const res = await fetch(endpoint, { headers: adminHeaders() });
    if (!res.ok) {
      notify('err', 'Unable to export CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportAnalyticsCsv = () => {
    if (!analytics) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Registered Users', analytics.users.totalRegistered],
      ['New Users Today', analytics.users.newToday],
      ['New Users Yesterday', analytics.users.newYesterday],
      ['New Users This Week', analytics.users.newThisWeek],
      ['New Users This Month', analytics.users.newThisMonth],
      ['New Users This Year', analytics.users.newThisYear],
      ['Daily Active Users', analytics.users.dailyActiveUsers],
      ['Monthly Active Users', analytics.users.monthlyActiveUsers],
      ['Inactive Users', analytics.users.inactiveUsers],
      ['Total Subscribed Users', analytics.subscriptions.totalSubscribedUsers],
      ['Total Free Users', analytics.subscriptions.totalFreeUsers],
      ['Active Subscriptions', analytics.subscriptions.activeSubscriptions],
      ['Expired Subscriptions', analytics.subscriptions.expiredSubscriptions],
      ['Cancelled Subscriptions', analytics.subscriptions.cancelledSubscriptions],
      ['Total Verified Revenue INR', Math.round(analytics.revenue.totalVerifiedRevenuePaise / 100)],
      ['Net Revenue INR', Math.round(analytics.revenue.netRevenuePaise / 100)],
      ['Successful Payments', analytics.revenue.successfulPayments],
      ['Failed Payments', analytics.revenue.failedPayments],
      ['Refunds Count', analytics.revenue.refundCount],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `examratio-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ===================== TWO-STEP LOGIN GATE =====================
  if (!adminToken) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#060D1E] border border-[#1E335E] p-6 sm:p-8 text-slate-100 shadow-2xl space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Terminal className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  EXAMRATIO CONTROL CENTER
                </h1>
                <p className="text-xs text-slate-400">
                  Step {step} of 2 · Owner Security Verification
                </p>
              </div>
            </div>
            {onExitControlCenter && (
              <button
                type="button"
                onClick={onExitControlCenter}
                className="p-2 rounded-lg border border-[#1E335E] text-slate-400 hover:text-white cursor-pointer"
                aria-label="Back to ExamRatio"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                step === 1
                  ? 'border-[#38BDF8] bg-[#2563EB]/15 text-[#38BDF8]'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>1. Primary Key</span>
            </div>
            <div
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                step === 2
                  ? 'border-[#38BDF8] bg-[#2563EB]/15 text-[#38BDF8]'
                  : 'border-[#1E335E] bg-[#0B1630] text-slate-400'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>2. Secondary Key</span>
            </div>
          </div>

          {step === 1 ? (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 block">
                  Step 1 Developer Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={step1Password}
                    onChange={(e) => setStep1Password(e.target.value)}
                    required
                    autoFocus
                    disabled={lockoutTimerSec > 0}
                    placeholder="Enter Step 1 password"
                    className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-[#0B1630] border border-[#1E335E] focus:border-[#38BDF8] text-sm text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Toggle visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {authError}
                  {lockoutTimerSec > 0 && (
                    <span className="block mt-1 font-mono-num">
                      Retry in {Math.floor(lockoutTimerSec / 60)}m {lockoutTimerSec % 60}s
                    </span>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy || lockoutTimerSec > 0}
                className="w-full min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'Verifying...' : 'Verify Step 1 →'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStep2Submit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 block">
                  Step 2 Final Developer Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={step2Password}
                    onChange={(e) => setStep2Password(e.target.value)}
                    required
                    autoFocus
                    disabled={lockoutTimerSec > 0}
                    placeholder="Enter Step 2 password"
                    className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl bg-[#0B1630] border border-[#1E335E] focus:border-[#38BDF8] text-sm text-white placeholder:text-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Toggle visibility"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                  {authError}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setStep1Token(null);
                    setStep2Password('');
                    setAuthError('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#1E335E] bg-[#0B1630] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Restart
                </button>
                <button
                  type="submit"
                  disabled={authBusy || lockoutTimerSec > 0}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {authBusy ? 'Unlocking...' : 'Open Control Center'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ===================== MAIN CONTROL CENTER SHELL =====================
  const navItems: Array<{ id: SectionTab; label: string; Icon: typeof BarChart3 }> = [
    { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
    { id: 'users', label: 'Users & Grants', Icon: Users },
    { id: 'batches', label: 'Batches', Icon: GraduationCap },
    { id: 'materials', label: 'Books & Notes', Icon: NotebookPen },
    { id: 'pdf_papers', label: 'PYQ PDFs', Icon: FileText },
    { id: 'banners', label: 'Banners', Icon: ImageIcon },
    { id: 'news', label: 'Exam News', Icon: Newspaper },
    { id: 'papers', label: 'Papers & Qs', Icon: Layers },
    { id: 'plans', label: 'Plans', Icon: Crown },
    { id: 'payments', label: 'Revenue', Icon: CreditCard },
    { id: 'notifications', label: 'Notifications', Icon: Bell },
    { id: 'announcements', label: 'Announcements', Icon: Megaphone },
    { id: 'layout_modules', label: 'Layout & Nav', Icon: LayoutGrid },
    { id: 'ai_automation', label: 'AI & Audit', Icon: Sparkles },
    { id: 'govt_jobs', label: 'Govt Jobs & 400p Books', Icon: Briefcase },
    { id: 'integrations', label: 'API & Gateways', Icon: Settings2 },
    { id: 'backups', label: 'Backups', Icon: Database },
    { id: 'vinod_ai', label: 'VINOD AI', Icon: Bot },
    { id: 'app_settings', label: 'App Settings', Icon: Sliders },
    { id: 'security', label: 'Security & Logs', Icon: ShieldCheck },
  ];

  return (
    <div className="rounded-2xl bg-[#060D1E] border border-[#1E335E] text-slate-100 overflow-hidden shadow-2xl">
      {/* Control Center Header */}
      <div className="px-4 sm:px-6 py-4 bg-[#0B1630] border-b border-[#1E335E] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB]/20 border border-[#38BDF8]/45 text-[#38BDF8] flex items-center justify-center shrink-0">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
              EXAMRATIO CONTROL CENTER
            </h1>
            <p className="text-xs text-slate-400">
              Live Operations, Remote Config, Papers, Plans &amp; Security Audit
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onExitControlCenter && (
            <button
              type="button"
              onClick={onExitControlCenter}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#1E335E] bg-[#060D1E] hover:border-[#38BDF8]/60 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Return to App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onAdminTokenChange(null)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Session</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Section Navigation */}
      <div className="px-4 sm:px-6 py-2.5 bg-[#081126] border-b border-[#1E335E] flex items-center gap-1.5 overflow-x-auto">
        {navItems.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-[#0B1630]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Toast */}
      {statusBanner && (
        <div
          className={`mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            statusBanner.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="p-4 sm:p-6 space-y-6">
        {/* ======================== 1. ANALYTICS ======================== */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 p-4 rounded-xl bg-[#0B1630] border border-[#1E335E]">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={dateStart}
                    onChange={(e) => setDateStart(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-slate-100 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">End Date</label>
                  <input
                    type="date"
                    value={dateEnd}
                    onChange={(e) => setDateEnd(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-slate-100 font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadAnalytics()}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-semibold text-white cursor-pointer"
                >
                  Apply Filter
                </button>
                {(dateStart || dateEnd) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateStart('');
                      setDateEnd('');
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-[#1E335E] text-xs text-slate-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRefresh((a) => !a)}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    autoRefresh
                      ? 'border-[#38BDF8] bg-[#2563EB]/20 text-[#38BDF8]'
                      : 'border-[#1E335E] bg-[#060D1E] text-slate-300'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Auto-Refresh: {autoRefresh ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadAnalytics()}
                  disabled={analyticsLoading}
                  className="min-h-[36px] px-3 rounded-lg border border-[#1E335E] bg-[#060D1E] hover:border-[#38BDF8] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={exportAnalyticsCsv}
                  disabled={!analytics}
                  className="min-h-[36px] px-3 rounded-lg border border-[#1E335E] bg-[#060D1E] hover:border-[#38BDF8] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {analyticsError && (
              <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                {analyticsError}
              </div>
            )}

            {analyticsLoading && !analytics ? (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-[#0B1630] border border-[#1E335E] animate-pulse" />
                ))}
              </div>
            ) : analytics ? (
              <>
                {/* User Analytics KPIs */}
                <section className="space-y-3">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#38BDF8]" />
                    <span>A. User Analytics (Real Database Counts)</span>
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[
                      ['Total Registered', analytics.users.totalRegistered],
                      ['New Today', analytics.users.newToday],
                      ['New Yesterday', analytics.users.newYesterday],
                      ['New This Week', analytics.users.newThisWeek],
                      ['New This Month', analytics.users.newThisMonth],
                      ['New This Year', analytics.users.newThisYear],
                      ['Returning Users', analytics.users.returningUsers],
                      ['Daily Active (DAU)', analytics.users.dailyActiveUsers],
                      ['Monthly Active (MAU)', analytics.users.monthlyActiveUsers],
                      ['Inactive (>30d)', analytics.users.inactiveUsers],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="p-3.5 rounded-xl bg-[#0B1630] border border-[#1E335E]">
                        <div className="text-[11px] text-slate-400">{label}</div>
                        <div className="text-xl font-extrabold font-mono-num tabular-nums text-white mt-1">
                          {Number(val).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Subscription & Revenue KPIs */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[#38BDF8]" />
                      <span>B. Subscription Analytics</span>
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[
                        ['Subscribed Users', analytics.subscriptions.totalSubscribedUsers],
                        ['Free Users', analytics.subscriptions.totalFreeUsers],
                        ['Active Subs', analytics.subscriptions.activeSubscriptions],
                        ['Expired Subs', analytics.subscriptions.expiredSubscriptions],
                        ['Cancelled Subs', analytics.subscriptions.cancelledSubscriptions],
                      ].map(([label, val]) => (
                        <div key={String(label)} className="p-3 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                          <div className="text-[11px] text-slate-400">{label}</div>
                          <div className="text-lg font-bold font-mono-num tabular-nums text-white mt-0.5">
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-300">Users by Plan</div>
                      <div className="divide-y divide-[#1E335E] rounded-lg border border-[#1E335E] bg-[#060D1E] text-xs">
                        {analytics.subscriptions.usersByPlan.map((p) => (
                          <div key={p.planId} className="px-3 py-2 flex items-center justify-between">
                            <span className="text-slate-200">{p.planName}</span>
                            <span className="font-mono-num tabular-nums text-[#38BDF8]">
                              {p.activeCount} active / {p.totalCount} total
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#38BDF8]" />
                        <span>C. Revenue Analytics (Verified Only)</span>
                      </h2>
                      <span
                        className={`text-[11px] font-semibold font-mono-num ${
                          analytics.revenue.gatewayConnected ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        Gateway: {analytics.revenue.gatewayConnected ? 'Connected' : 'Not Connected'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[
                        ['Total Verified', formatInr(analytics.revenue.totalVerifiedRevenuePaise)],
                        ['Net Revenue', formatInr(analytics.revenue.netRevenuePaise)],
                        ["Today's Rev", formatInr(analytics.revenue.todayRevenuePaise)],
                        ["Yesterday's Rev", formatInr(analytics.revenue.yesterdayRevenuePaise)],
                        ['Weekly Rev', formatInr(analytics.revenue.weeklyRevenuePaise)],
                        ['Monthly Rev', formatInr(analytics.revenue.monthlyRevenuePaise)],
                        ['Yearly Rev', formatInr(analytics.revenue.yearlyRevenuePaise)],
                        ['Successful / Failed', `${analytics.revenue.successfulPayments} / ${analytics.revenue.failedPayments}`],
                        ['Refunds', `${analytics.revenue.refundCount} (${formatInr(analytics.revenue.refundedPaise)})`],
                      ].map(([label, val]) => (
                        <div key={String(label)} className="p-3 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                          <div className="text-[11px] text-slate-400">{label}</div>
                          <div className="text-base font-bold font-mono-num tabular-nums text-white mt-0.5">
                            {val}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-300">Revenue by Plan</div>
                      {analytics.revenue.revenueByPlan.length === 0 ? (
                        <div className="p-3 rounded-lg border border-[#1E335E] bg-[#060D1E] text-xs text-slate-400">
                          No verified payments recorded yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#1E335E] rounded-lg border border-[#1E335E] bg-[#060D1E] text-xs">
                          {analytics.revenue.revenueByPlan.map((rp) => (
                            <div key={rp.planId} className="px-3 py-2 flex items-center justify-between">
                              <span className="text-slate-200">{rp.planName}</span>
                              <span className="font-mono-num tabular-nums text-emerald-400">
                                {formatInr(rp.revenuePaise)} ({rp.count})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Daily & Monthly Graphs */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <SimpleSvgBarChart
                    title="Daily User Registrations (Last 14–30 Days)"
                    items={analytics.users.dailyRegistrations.map((d) => ({
                      label: d.date.slice(5),
                      value: d.count,
                    }))}
                    barColor="#38BDF8"
                  />
                  <SimpleSvgBarChart
                    title="Monthly User Registrations"
                    items={analytics.users.monthlyRegistrations.map((m) => ({
                      label: m.month,
                      value: m.count,
                    }))}
                    barColor="#2563EB"
                  />
                  <SimpleSvgBarChart
                    title="Daily Verified Revenue (₹)"
                    items={analytics.revenue.dailyRevenue.map((d) => ({
                      label: d.date.slice(5),
                      value: Math.round(d.amountPaise / 100),
                    }))}
                    valueFormatter={(v) => `₹${v.toLocaleString('en-IN')}`}
                    barColor="#10B981"
                  />
                  <SimpleSvgBarChart
                    title="Monthly Verified Revenue (₹)"
                    items={analytics.revenue.monthlyRevenue.map((m) => ({
                      label: m.month,
                      value: Math.round(m.amountPaise / 100),
                    }))}
                    valueFormatter={(v) => `₹${v.toLocaleString('en-IN')}`}
                    barColor="#38BDF8"
                  />
                </section>

                {/* Upcoming Expiries */}
                <section className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <h3 className="text-sm font-bold text-white">Upcoming Subscription Renewals &amp; Expiries</h3>
                  {analytics.subscriptions.upcomingRenewalsAndExpiries.length === 0 ? (
                    <p className="text-xs text-slate-400">No active subscriptions awaiting expiry.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#1E335E] text-slate-400">
                            <th className="py-2 pr-3">User</th>
                            <th className="py-2 pr-3">Plan</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2">Expiry Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E335E]/60">
                          {analytics.subscriptions.upcomingRenewalsAndExpiries.map((s, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pr-3 font-medium text-white">{s.username}</td>
                              <td className="py-2 pr-3 text-slate-300">{s.planName}</td>
                              <td className="py-2 pr-3 text-[#38BDF8]">{s.status}</td>
                              <td className="py-2 font-mono-num text-slate-300">{formatDateTime(s.expiresAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            ) : null}
          </div>
        )}

        {/* ======================== 2. USER MANAGEMENT ======================== */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void loadUsers();
                    }}
                    placeholder="Search user ID, username, email..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#0B1630] border border-[#1E335E] text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value as typeof userFilter)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#0B1630] border border-[#1E335E] text-xs text-slate-200"
                >
                  <option value="all">All Users ({users.length})</option>
                  <option value="subscribed">Subscribed</option>
                  <option value="free">Free</option>
                  <option value="blocked">Blocked</option>
                  <option value="suspended">Suspended</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadUsers()}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white cursor-pointer"
                >
                  Search
                </button>
              </div>
              <button
                type="button"
                onClick={() => void downloadCsvFromEndpoint('/api/admin/users/export.csv', 'examratio-users.csv')}
                className="min-h-[38px] px-3.5 rounded-xl border border-[#1E335E] bg-[#0B1630] hover:border-[#38BDF8] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#1E335E] bg-[#0B1630] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E335E] text-slate-400">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Exam &amp; Registered</th>
                    <th className="py-3 px-4">Plan &amp; Status</th>
                    <th className="py-3 px-4">Tests &amp; Avg</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E335E]/60">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No users match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-[#060D1E]/50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{u.displayName}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            @{u.username} · {u.id}
                          </div>
                          {u.email && <div className="text-[11px] text-slate-400">{u.email}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-200">{u.targetExam}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            Joined {new Date(u.createdAt).toLocaleDateString()}
                          </div>
                          <div className="font-mono-num text-[11px] text-slate-500">
                            Login: {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className={u.isPremium ? 'font-bold text-[#38BDF8]' : 'text-slate-300'}>
                            {u.isPremium ? u.premiumPlanId || 'Premium' : 'Free'} · {u.subscriptionStatus}
                          </div>
                          {u.blocked && <div className="text-rose-400 font-semibold">Blocked</div>}
                          {u.isSuspended && !u.blocked && (
                            <div className="text-amber-300 font-semibold">
                              Suspended {u.suspendedUntil ? `until ${new Date(u.suspendedUntil).toLocaleDateString()}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono-num tabular-nums">
                          <div className="text-white">{u.mockCount} tests</div>
                          <div className="text-[11px] text-slate-400">Avg {u.avgScore}% · Pay {u.verifiedPaymentCount}</div>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              setUserDevices([]);
                              setMembershipHistory([]);
                              setUserDevicesLoading(true);
                              const [r, devRes, histRes] = await Promise.all([
                                fetch(`/api/admin/users/${encodeURIComponent(u.id)}/detail`, {
                                  headers: adminHeaders(),
                                }),
                                fetch(`/api/admin/users/${encodeURIComponent(u.id)}/devices`, {
                                  headers: adminHeaders(),
                                }),
                                fetch(`/api/admin/users/${encodeURIComponent(u.id)}/membership-history`, {
                                  headers: adminHeaders(),
                                }),
                              ]);
                              if (r.ok) {
                                const d = await r.json();
                                setSelectedUserDetail(d);
                                setUserNotesDraft(d.user.adminNotes || '');
                                setGrantUserPlanId(
                                  d.user.premiumPlanId && d.user.premiumPlanId !== 'plan_12m'
                                    ? d.user.premiumPlanId
                                    : 'plan_6m'
                                );
                              }
                              if (devRes.ok) {
                                const dd = await devRes.json();
                                setUserDevices(Array.isArray(dd.devices) ? dd.devices : []);
                              }
                              if (histRes.ok) {
                                const hd = await histRes.json();
                                setMembershipHistory(Array.isArray(hd.history) ? hd.history : []);
                              }
                              setUserDevicesLoading(false);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                          >
                            Manage Profile
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* User Detail Modal */}
            {selectedUserDetail && (
              <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#060D1E] border border-[#1E335E] p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3 border-b border-[#1E335E] pb-3">
                    <div>
                      <h3 className="text-base font-extrabold text-white">
                        {selectedUserDetail.user.displayName} (@{selectedUserDetail.user.username})
                      </h3>
                      <p className="text-xs font-mono-num text-slate-400">
                        ID: {selectedUserDetail.user.id} · {selectedUserDetail.user.email || 'No email'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedUserDetail(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#0B1630] border border-[#1E335E]">
                      <div className="text-slate-400">Tests Attempted</div>
                      <div className="text-base font-bold font-mono-num text-white mt-0.5">
                        {selectedUserDetail.stats.testsAttempted}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B1630] border border-[#1E335E]">
                      <div className="text-slate-400">Avg Mock Score</div>
                      <div className="text-base font-bold font-mono-num text-white mt-0.5">
                        {selectedUserDetail.stats.avgScore}%
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B1630] border border-[#1E335E]">
                      <div className="text-slate-400">Questions Solved</div>
                      <div className="text-base font-bold font-mono-num text-white mt-0.5">
                        {selectedUserDetail.stats.questionsAttempted}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B1630] border border-[#1E335E]">
                      <div className="text-slate-400">Last Login</div>
                      <div className="text-xs font-mono-num text-white mt-1">
                        {formatDateTime(selectedUserDetail.user.lastLoginAt)}
                      </div>
                    </div>
                  </div>

                  {/* Account Moderation Controls */}
                  <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                    <div className="text-xs font-bold text-white">Account Status &amp; Subscription Control</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm(
                            selectedUserDetail.user.blocked ? 'Unblock User Account' : 'Block User Account',
                            `Confirm ${selectedUserDetail.user.blocked ? 'unblocking' : 'blocking'} @${selectedUserDetail.user.username}?`,
                            selectedUserDetail.user.blocked ? 'Unblock' : 'Block User',
                            async () => {
                              const r = await fetch(`/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}`, {
                                method: 'PATCH',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ blocked: !selectedUserDetail.user.blocked }),
                              });
                              if (r.ok) {
                                notify('ok', 'User block status updated.');
                                setSelectedUserDetail(null);
                                void loadUsers();
                              }
                            }
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-300 cursor-pointer"
                      >
                        {selectedUserDetail.user.blocked ? 'Unblock User' : 'Block User'}
                      </button>

                      <div className="inline-flex items-center gap-1.5">
                        <select
                          value={suspendDaysDraft}
                          onChange={(e) => setSuspendDaysDraft(Number(e.target.value))}
                          className="min-h-[32px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-slate-200"
                        >
                          <option value={1}>Suspend 1 Day</option>
                          <option value={3}>Suspend 3 Days</option>
                          <option value={7}>Suspend 7 Days</option>
                          <option value={30}>Suspend 30 Days</option>
                          <option value={0}>Clear Suspension</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(`/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}`, {
                              method: 'PATCH',
                              headers: adminHeaders(true),
                              body: JSON.stringify({ suspendDays: suspendDaysDraft }),
                            });
                            if (r.ok) {
                              notify('ok', suspendDaysDraft > 0 ? `Suspended for ${suspendDaysDraft} days.` : 'Suspension cleared.');
                              setSelectedUserDetail(null);
                              void loadUsers();
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-200 cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>

                      <div className="inline-flex items-center gap-1.5">
                        <select
                          value={grantUserPlanId}
                          onChange={(e) => setGrantUserPlanId(e.target.value as SubscriptionPlanId)}
                          className="min-h-[32px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-slate-200"
                        >
                          <option value="plan_1m">₹99 · 1 Month</option>
                          <option value="plan_2m">₹179 · 2 Months</option>
                          <option value="plan_3m">₹299 · 3 Months</option>
                          <option value="plan_6m">₹499 · 6 Months</option>
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(`/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}`, {
                              method: 'PATCH',
                              headers: adminHeaders(true),
                              body: JSON.stringify({
                                isPremium: !selectedUserDetail.user.isPremium,
                                planId: grantUserPlanId,
                              }),
                            });
                            if (r.ok) {
                              notify('ok', 'Subscription entitlement updated.');
                              setSelectedUserDetail(null);
                              void loadUsers();
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-xs font-semibold text-white cursor-pointer"
                        >
                          {selectedUserDetail.user.isPremium ? 'Revoke Premium' : 'Grant Selected Plan'}
                        </button>
                      </div>
                    </div>

                    {/* Free Membership Grant System (zero Razorpay revenue impact) */}
                    <div className="pt-3 mt-2 border-t border-[#1E335E] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#38BDF8]">
                          Free Membership Grant / Extend / Revoke (₹0 Admin Grant)
                        </span>
                        <span className="text-[11px] font-mono-num text-slate-400">
                          Current Expiry: {formatDateTime(selectedUserDetail.user.premiumExpiresAt)}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <select
                          value={freeGrantForm.action}
                          onChange={(e) =>
                            setFreeGrantForm({
                              ...freeGrantForm,
                              action: e.target.value as 'grant' | 'extend' | 'revoke',
                            })
                          }
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                        >
                          <option value="grant">Grant Free Premium</option>
                          <option value="extend">Extend Current Expiry</option>
                          <option value="revoke">Revoke Free Membership</option>
                        </select>
                        <select
                          disabled={freeGrantForm.action === 'revoke'}
                          value={freeGrantForm.durationKey}
                          onChange={(e) =>
                            setFreeGrantForm({
                              ...freeGrantForm,
                              durationKey: e.target.value as typeof freeGrantForm.durationKey,
                            })
                          }
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white disabled:opacity-45"
                        >
                          <option value="7d">7 Days</option>
                          <option value="30d">30 Days</option>
                          <option value="90d">90 Days</option>
                          <option value="180d">180 Days</option>
                          <option value="365d">365 Days</option>
                          <option value="lifetime">Lifetime Grant</option>
                        </select>
                        <input
                          type="text"
                          value={freeGrantForm.notes}
                          onChange={(e) => setFreeGrantForm({ ...freeGrantForm, notes: e.target.value })}
                          placeholder="Reason / Note (optional)"
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={freeGrantForm.busy}
                        onClick={async () => {
                          setFreeGrantForm((f) => ({ ...f, busy: true }));
                          try {
                            const r = await fetch(
                              `/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}/grant-membership`,
                              {
                                method: 'POST',
                                headers: adminHeaders(true),
                                body: JSON.stringify({
                                  action: freeGrantForm.action,
                                  durationKey: freeGrantForm.durationKey,
                                  planId: freeGrantForm.planId,
                                  notes: freeGrantForm.notes,
                                }),
                              }
                            );
                            const d = await r.json().catch(() => ({}));
                            if (!r.ok) {
                              notify('err', d.error || 'Unable to apply membership action.');
                              return;
                            }
                            notify(
                              'ok',
                              freeGrantForm.action === 'revoke'
                                ? 'Free membership revoked.'
                                : `Granted ${freeGrantForm.durationKey} free Premium membership.`
                            );
                            const [detRes, histRes] = await Promise.all([
                              fetch(`/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}/detail`, {
                                headers: adminHeaders(),
                              }),
                              fetch(
                                `/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}/membership-history`,
                                { headers: adminHeaders() }
                              ),
                            ]);
                            if (detRes.ok) setSelectedUserDetail(await detRes.json());
                            if (histRes.ok) {
                              const hd = await histRes.json();
                              setMembershipHistory(Array.isArray(hd.history) ? hd.history : []);
                            }
                            void loadUsers();
                          } finally {
                            setFreeGrantForm((f) => ({ ...f, busy: false }));
                          }
                        }}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                      >
                        {freeGrantForm.busy
                          ? 'Applying...'
                          : freeGrantForm.action === 'revoke'
                            ? 'Revoke Membership'
                            : 'Apply Free Grant'}
                      </button>
                    </div>
                  </div>

                  {/* Authorized Devices (Max 2 Devices) */}
                  <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-white">
                        <Smartphone className="w-4 h-4 text-[#38BDF8]" />
                        <span>Authorized Devices ({userDevices.length}/2 Active)</span>
                      </div>
                      {userDevices.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(
                              `/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}/devices/all`,
                              { method: 'DELETE', headers: adminHeaders() }
                            );
                            if (r.ok) {
                              setUserDevices([]);
                              notify('ok', 'All active device sessions revoked.');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 font-semibold cursor-pointer"
                        >
                          Revoke All Devices
                        </button>
                      )}
                    </div>
                    {userDevicesLoading ? (
                      <div className="text-slate-400">Loading active sessions...</div>
                    ) : userDevices.length === 0 ? (
                      <div className="text-slate-400">No active device sessions registered.</div>
                    ) : (
                      <div className="divide-y divide-[#1E335E] rounded-lg border border-[#1E335E] bg-[#060D1E]">
                        {userDevices.map((dev) => (
                          <div key={dev.sessionId} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{dev.deviceName}</div>
                              <div className="text-[11px] font-mono-num text-slate-400">
                                Authorized Device · Last active {formatDateTime(dev.lastActiveAt)}
                                {dev.ipAddress ? ` · ${dev.ipAddress}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await fetch(
                                  `/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}/devices/${encodeURIComponent(dev.sessionId)}`,
                                  { method: 'DELETE', headers: adminHeaders() }
                                );
                                if (r.ok) {
                                  const dd = await r.json();
                                  setUserDevices(Array.isArray(dd.devices) ? dd.devices : []);
                                  notify('ok', 'Device session revoked.');
                                }
                              }}
                              className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-300 font-semibold cursor-pointer shrink-0"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Admin Notes */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-300 block">Internal Admin Notes</label>
                    <textarea
                      rows={3}
                      value={userNotesDraft}
                      onChange={(e) => setUserNotesDraft(e.target.value)}
                      placeholder="Internal support or compliance notes (never visible to student)..."
                      className="w-full p-3 rounded-xl bg-[#0B1630] border border-[#1E335E] text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/admin/users/${encodeURIComponent(selectedUserDetail.user.id)}`, {
                          method: 'PATCH',
                          headers: adminHeaders(true),
                          body: JSON.stringify({ adminNotes: userNotesDraft }),
                        });
                        if (r.ok) {
                          notify('ok', 'Internal admin notes saved.');
                          void loadUsers();
                        }
                      }}
                      className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-xs font-semibold text-white cursor-pointer"
                    >
                      Save Admin Notes
                    </button>
                  </div>

                  {/* Admin Grant & Subscription Lifecycle History */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-300">
                      Membership &amp; Free Grant History ({membershipHistory.length})
                    </div>
                    {membershipHistory.length === 0 ? (
                      <p className="text-xs text-slate-400">No admin membership grants recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#0B1630] text-xs">
                        {membershipHistory.map((mh) => (
                          <div key={mh.id} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-white">
                                {mh.planName} · <span className="uppercase text-[#38BDF8]">{mh.action}</span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {mh.source} · {mh.durationDays}d{mh.notes ? ` · ${mh.notes}` : ''}
                              </div>
                            </div>
                            <div className="font-mono-num text-right text-[11px] text-slate-300">
                              <div>Exp: {formatDateTime(mh.expiresAt)}</div>
                              <div className="text-slate-500">{formatDateTime(mh.createdAt)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Verified Payment History */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-300">Verified Razorpay Payment History</div>
                    {selectedUserDetail.payments.length === 0 ? (
                      <p className="text-xs text-slate-400">No payments recorded for this account.</p>
                    ) : (
                      <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#0B1630] text-xs">
                        {selectedUserDetail.payments.map((p) => (
                          <div key={String(p.order_id)} className="px-3 py-2 flex items-center justify-between">
                            <div>
                              <div className="font-mono-num text-white">{String(p.order_id)}</div>
                              <div className="text-slate-400">{formatDateTime(String(p.paid_at || p.created_at))}</div>
                            </div>
                            <div className="font-mono-num text-right">
                              <div className="text-white">{formatInr(Number(p.amount_paise))}</div>
                              <div className="text-[#38BDF8]">{String(p.status)} · refund: {String(p.refund_status || 'none')}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================== 3. PAPER MANAGEMENT & CONTENT ======================== */}
        {activeTab === 'papers' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['managed', 'PYQ & Mock Papers'],
                  ['questions', 'Question Bank'],
                  ['bulk', 'Bulk Import (CSV/JSON)'],
                  ['exams', 'Exam Patterns'],
                  ['daily', 'Daily AI Mocks'],
                  ['ca', 'Current Affairs RSS'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaperSubTab(id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    paperSubTab === id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#0B1630] border border-[#1E335E] text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {paperSubTab === 'managed' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Create / Edit Paper Form */}
                <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-white">
                      {editingPaperId ? 'Edit Managed Paper' : 'Create New PYQ or Full Mock Paper'}
                    </h2>
                    {editingPaperId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPaperId(null);
                          setPaperForm({ ...paperForm, title: '', questions: [] });
                        }}
                        className="text-xs text-[#38BDF8] cursor-pointer"
                      >
                        Reset Form
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      type="text"
                      value={paperForm.title}
                      onChange={(e) => setPaperForm({ ...paperForm, title: e.target.value })}
                      placeholder="Paper Title (e.g. SSC CGL 2024 Tier-1 Shift 2)"
                      className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <select
                      value={paperForm.paperType}
                      onChange={(e) => setPaperForm({ ...paperForm, paperType: e.target.value as 'pyq' | 'mock' })}
                      className="min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white"
                    >
                      <option value="mock">Full Mock Test</option>
                      <option value="pyq">Previous Year Paper (PYQ)</option>
                    </select>
                    <input
                      type="text"
                      value={paperForm.examName}
                      onChange={(e) => setPaperForm({ ...paperForm, examName: e.target.value })}
                      placeholder="Examination (e.g. SSC CGL / RRB NTPC)"
                      className="min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="number"
                      value={paperForm.examYear}
                      onChange={(e) => setPaperForm({ ...paperForm, examYear: Number(e.target.value) })}
                      placeholder="Exam Year"
                      className="min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="text"
                      value={paperForm.subject}
                      onChange={(e) => setPaperForm({ ...paperForm, subject: e.target.value })}
                      placeholder="Subject (ALL / Maths / Reasoning)"
                      className="min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={paperForm.chapter}
                      onChange={(e) => setPaperForm({ ...paperForm, chapter: e.target.value })}
                      placeholder="Chapter / Shift"
                      className="min-h-[40px] px-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400">Minutes</label>
                        <input
                          type="number"
                          value={paperForm.durationMinutes}
                          onChange={(e) => setPaperForm({ ...paperForm, durationMinutes: Number(e.target.value) })}
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">+Marks</label>
                        <input
                          type="number"
                          step="0.5"
                          value={paperForm.marksPerCorrect}
                          onChange={(e) => setPaperForm({ ...paperForm, marksPerCorrect: Number(e.target.value) })}
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400">-Negative</label>
                        <input
                          type="number"
                          step="0.05"
                          value={paperForm.negativeMarks}
                          onChange={(e) => setPaperForm({ ...paperForm, negativeMarks: Number(e.target.value) })}
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Add Manual Question to Paper */}
                  <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#38BDF8]">
                        Add Question to Paper ({paperForm.questions.length} added)
                      </span>
                      <label className="text-[11px] text-slate-300 underline cursor-pointer">
                        Import JSON File
                        <input
                          type="file"
                          accept=".json"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const parsed = JSON.parse(await f.text());
                              const list = Array.isArray(parsed) ? parsed : parsed.questions;
                              if (Array.isArray(list)) {
                                setPaperForm((prev) => ({
                                  ...prev,
                                  questions: [...prev.questions, ...list],
                                }));
                                notify('ok', `Added ${list.length} questions from file.`);
                              }
                            } catch {
                              notify('err', 'Invalid JSON question file.');
                            }
                          }}
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={paperManualQ.questionEn}
                      onChange={(e) => setPaperManualQ({ ...paperManualQ, questionEn: e.target.value })}
                      placeholder="Question text (English)"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={paperManualQ.optA}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, optA: e.target.value })}
                        placeholder="Option A"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={paperManualQ.optB}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, optB: e.target.value })}
                        placeholder="Option B"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={paperManualQ.optC}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, optC: e.target.value })}
                        placeholder="Option C"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={paperManualQ.optD}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, optD: e.target.value })}
                        placeholder="Option D"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={paperManualQ.correctIndex}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, correctIndex: Number(e.target.value) })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      >
                        <option value={0}>Correct: Option A</option>
                        <option value={1}>Correct: Option B</option>
                        <option value={2}>Correct: Option C</option>
                        <option value={3}>Correct: Option D</option>
                      </select>
                      <input
                        type="text"
                        value={paperManualQ.explanationEn}
                        onChange={(e) => setPaperManualQ({ ...paperManualQ, explanationEn: e.target.value })}
                        placeholder="Explanation / Solution"
                        className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!paperManualQ.questionEn.trim() || !paperManualQ.optA.trim() || !paperManualQ.optB.trim()) {
                          notify('err', 'Question text and options A–D are required.');
                          return;
                        }
                        const newQ: Question = {
                          id: `pq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                          subject: paperManualQ.subject,
                          topic: paperManualQ.topic || 'Mixed',
                          examCategory: paperForm.paperType === 'pyq' ? 'SSC' : 'Practice',
                          examName: paperForm.examName,
                          examYear: paperForm.examYear,
                          difficulty: paperManualQ.difficulty,
                          questionEn: paperManualQ.questionEn.trim(),
                          questionHi: paperManualQ.questionHi.trim() || paperManualQ.questionEn.trim(),
                          optionsEn: [
                            paperManualQ.optA.trim(),
                            paperManualQ.optB.trim(),
                            paperManualQ.optC.trim() || 'None of these',
                            paperManualQ.optD.trim() || 'Cannot be determined',
                          ],
                          optionsHi: [
                            paperManualQ.optA.trim(),
                            paperManualQ.optB.trim(),
                            paperManualQ.optC.trim() || 'None of these',
                            paperManualQ.optD.trim() || 'Cannot be determined',
                          ],
                          correctIndex: paperManualQ.correctIndex,
                          explanationEn: paperManualQ.explanationEn.trim() || 'Detailed solution verified.',
                          explanationHi: paperManualQ.explanationEn.trim() || 'Detailed solution verified.',
                          source: 'admin',
                          createdAt: new Date().toISOString(),
                        };
                        setPaperForm((p) => ({ ...p, questions: [...p.questions, newQ] }));
                        setPaperManualQ({
                          ...paperManualQ,
                          questionEn: '',
                          questionHi: '',
                          optA: '',
                          optB: '',
                          optC: '',
                          optD: '',
                          explanationEn: '',
                        });
                      }}
                      className="min-h-[36px] px-3.5 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-xs font-semibold text-[#38BDF8] cursor-pointer"
                    >
                      + Append Question to Paper
                    </button>
                  </div>

                  {/* Schedule / Publish Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E335E]">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={paperForm.status}
                        onChange={(e) =>
                          setPaperForm({ ...paperForm, status: e.target.value as 'draft' | 'scheduled' | 'published' })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      >
                        <option value="draft">Save as Draft</option>
                        <option value="scheduled">Schedule Publish</option>
                        <option value="published">Publish Immediately</option>
                      </select>
                      {paperForm.status === 'scheduled' && (
                        <input
                          type="datetime-local"
                          value={paperForm.scheduledAt}
                          onChange={(e) => setPaperForm({ ...paperForm, scheduledAt: e.target.value })}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                        />
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPaperPreviewOpen(true)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#1E335E] bg-[#060D1E] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
                        <span>Preview &amp; Validate</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const url = editingPaperId ? `/api/admin/papers/${editingPaperId}` : '/api/admin/papers';
                          const method = editingPaperId ? 'PUT' : 'POST';
                          const res = await fetch(url, {
                            method,
                            headers: adminHeaders(true),
                            body: JSON.stringify({
                              ...paperForm,
                              totalQuestions: paperForm.questions.length,
                              scheduledAt: paperForm.scheduledAt ? new Date(paperForm.scheduledAt).toISOString() : null,
                            }),
                          });
                          const d = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            notify('err', d.error || 'Failed to save paper.');
                            return;
                          }
                          notify('ok', `Paper ${paperForm.status === 'published' ? 'published' : 'saved'} successfully.`);
                          setEditingPaperId(null);
                          setPaperForm({ ...paperForm, title: '', questions: [] });
                          void loadPapersAndContent();
                        }}
                        className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white cursor-pointer"
                      >
                        {editingPaperId ? 'Update Paper' : 'Save Paper'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Existing Managed Papers List */}
                <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <h3 className="text-sm font-bold text-white">Managed Papers ({managedPapers.length})</h3>
                  {managedPapers.length === 0 ? (
                    <p className="text-xs text-slate-400">No managed papers created yet.</p>
                  ) : (
                    <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                      {managedPapers.map((p) => (
                        <div key={p.id} className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-white">{p.title}</div>
                              <div className="text-slate-400 font-mono-num">
                                {p.paperType.toUpperCase()} · {p.examName} ({p.examYear}) · {p.questions.length} Qs ·{' '}
                                {p.durationMinutes}m
                              </div>
                            </div>
                            <span
                              className={`font-bold uppercase text-[10px] ${
                                p.status === 'published'
                                  ? 'text-emerald-400'
                                  : p.status === 'scheduled'
                                  ? 'text-[#38BDF8]'
                                  : 'text-slate-400'
                              }`}
                            >
                              {p.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPaperId(p.id);
                                setPaperForm({
                                  title: p.title,
                                  paperType: p.paperType,
                                  examCode: p.examCode,
                                  examName: p.examName,
                                  examYear: p.examYear,
                                  subject: p.subject,
                                  chapter: p.chapter,
                                  durationMinutes: p.durationMinutes,
                                  marksPerCorrect: p.marksPerCorrect,
                                  negativeMarks: p.negativeMarks,
                                  status: p.status,
                                  scheduledAt: p.scheduledAt ? p.scheduledAt.slice(0, 16) : '',
                                  questions: p.questions,
                                });
                              }}
                              className="text-[#38BDF8] font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                askConfirm('Delete Paper', `Delete "${p.title}" permanently?`, 'Delete', async () => {
                                  const r = await fetch(`/api/admin/papers/${p.id}`, {
                                    method: 'DELETE',
                                    headers: adminHeaders(),
                                  });
                                  if (r.ok) {
                                    notify('ok', 'Paper deleted.');
                                    void loadPapersAndContent();
                                  }
                                })
                              }
                              className="text-rose-400 font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {paperSubTab === 'questions' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
                  <h2 className="text-sm font-bold text-white">Add Question to Unified Bank</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={qForm.subject}
                      onChange={(e) => setQForm({ ...qForm, subject: e.target.value as SubjectKey })}
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    >
                      {SUBJECTS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {getSubjectLabel(s.key, 'en')}
                        </option>
                      ))}
                    </select>
                    <select
                      value={qForm.examCategory}
                      onChange={(e) => setQForm({ ...qForm, examCategory: e.target.value as ExamCategory })}
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    >
                      <option value="SSC">SSC PYQ</option>
                      <option value="Railway">Railway PYQ</option>
                      <option value="Practice">Practice</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      type="text"
                      value={qForm.topic}
                      onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
                      placeholder="Topic"
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={qForm.examName}
                      onChange={(e) => setQForm({ ...qForm, examName: e.target.value })}
                      placeholder="Exam Name"
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={qForm.questionEn}
                    onChange={(e) => setQForm({ ...qForm, questionEn: e.target.value })}
                    placeholder="Question text (English)"
                    className="w-full p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={qForm.optA}
                      onChange={(e) => setQForm({ ...qForm, optA: e.target.value })}
                      placeholder="Option A"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={qForm.optB}
                      onChange={(e) => setQForm({ ...qForm, optB: e.target.value })}
                      placeholder="Option B"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={qForm.optC}
                      onChange={(e) => setQForm({ ...qForm, optC: e.target.value })}
                      placeholder="Option C"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={qForm.optD}
                      onChange={(e) => setQForm({ ...qForm, optD: e.target.value })}
                      placeholder="Option D"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                  </div>
                  <select
                    value={qForm.correctIndex}
                    onChange={(e) => setQForm({ ...qForm, correctIndex: Number(e.target.value) })}
                    className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value={0}>Correct: Option A</option>
                    <option value={1}>Correct: Option B</option>
                    <option value={2}>Correct: Option C</option>
                    <option value={3}>Correct: Option D</option>
                  </select>
                  <textarea
                    rows={2}
                    value={qForm.explanationEn}
                    onChange={(e) => setQForm({ ...qForm, explanationEn: e.target.value })}
                    placeholder="Detailed explanation"
                    className="w-full p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/questions', {
                        method: 'POST',
                        headers: adminHeaders(true),
                        body: JSON.stringify({
                          ...qForm,
                          optionsEn: [qForm.optA, qForm.optB, qForm.optC, qForm.optD],
                          metadataVerified: Boolean(qForm.examShift),
                        }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        notify('err', d.error || 'Failed to add question.');
                        return;
                      }
                      notify('ok', 'Question saved to bank.');
                      setQForm({ ...qForm, questionEn: '', optA: '', optB: '', optC: '', optD: '', explanationEn: '' });
                      await onQuestionsChanged();
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                  >
                    Add Question
                  </button>
                </div>

                <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Question Bank ({questions.length})</h3>
                    <input
                      type="text"
                      value={qBankSearch}
                      onChange={(e) => setQBankSearch(e.target.value)}
                      placeholder="Filter questions..."
                      className="min-h-[34px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                  </div>
                  <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-[480px] overflow-y-auto">
                    {filteredBankQuestions.map((item) => (
                      <div key={item.id} className="p-3 flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-white font-medium line-clamp-2">{item.questionEn}</div>
                          <div className="text-[11px] text-slate-400 font-mono-num">
                            {item.subject} · {item.topic} · {item.examName} ({item.examYear})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Delete Question', 'Remove this question from the question bank?', 'Delete', async () => {
                              const r = await fetch(`/api/admin/questions/${encodeURIComponent(item.id)}`, {
                                method: 'DELETE',
                                headers: adminHeaders(),
                              });
                              if (r.ok) {
                                notify('ok', 'Question deleted.');
                                await onQuestionsChanged();
                              }
                            })
                          }
                          className="text-rose-400 hover:text-rose-300 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {paperSubTab === 'bulk' && (
              <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
                <h2 className="text-sm font-bold text-white">Bulk Import Questions (JSON Array)</h2>
                <textarea
                  rows={8}
                  value={qBulkRaw}
                  onChange={(e) => setQBulkRaw(e.target.value)}
                  placeholder='[{"subject":"maths","topic":"Percentage","examCategory":"SSC","examName":"SSC CGL","examYear":2024,"difficulty":"Medium","questionEn":"...","optionsEn":["A","B","C","D"],"correctIndex":0,"explanationEn":"..."}]'
                  className="w-full p-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const arr = JSON.parse(qBulkRaw);
                      const res = await fetch('/api/admin/questions/bulk', {
                        method: 'POST',
                        headers: adminHeaders(true),
                        body: JSON.stringify({ questions: Array.isArray(arr) ? arr : [] }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        notify('err', d.error || 'Bulk import failed.');
                        return;
                      }
                      notify('ok', `Imported ${d.insertedCount || 0} questions.`);
                      setQBulkRaw('');
                      await onQuestionsChanged();
                    } catch {
                      notify('err', 'Invalid JSON format.');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  Import JSON Batch
                </button>
              </div>
            )}

            {paperSubTab === 'exams' && (
              <div className="space-y-5 text-xs">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newExamCfg.name.trim()) return;
                    const payload = {
                      name: newExamCfg.name,
                      shortName: newExamCfg.shortName,
                      examCode: editingExamCode || newExamCfg.examCode,
                      examGroup: newExamCfg.examGroup,
                      description: newExamCfg.description,
                      totalQuestions: newExamCfg.totalQuestions,
                      durationMinutes: newExamCfg.durationMinutes,
                      marksPerCorrect: newExamCfg.marksPerCorrect,
                      negativeMarks: newExamCfg.negativeMarks,
                      logoUrl: newExamCfg.logoUrl.trim() || null,
                      sectionTimingEnabled: newExamCfg.sectionTimingEnabled,
                      sectionRules: newExamCfg.sectionRules,
                    };
                    const r = editingExamCode
                      ? await fetch(`/api/admin/exam-configs/${encodeURIComponent(editingExamCode)}`, {
                          method: 'PUT',
                          headers: adminHeaders(true),
                          body: JSON.stringify(payload),
                        })
                      : await fetch('/api/admin/exam-configs', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify(payload),
                        });
                    const d = await r.json();
                    if (!r.ok) {
                      notify('err', d?.error || 'Could not save exam pattern.');
                      return;
                    }
                    notify(
                      'ok',
                      editingExamCode
                        ? `Updated exam pattern ${d.config?.name || newExamCfg.name}.`
                        : `Added exam pattern ${d.config?.name || newExamCfg.name}.`
                    );
                    setEditingExamCode(null);
                    setNewExamCfg({
                      name: '',
                      shortName: '',
                      examCode: '',
                      examGroup: 'other',
                      description: '',
                      totalQuestions: 100,
                      durationMinutes: 90,
                      marksPerCorrect: 1,
                      negativeMarks: 0.25,
                      logoUrl: '',
                      sectionTimingEnabled: false,
                      sectionRules: [],
                    });
                    await loadPapersAndContent();
                  }}
                  className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">
                      {editingExamCode
                        ? `Edit Exam Pattern (${editingExamCode})`
                        : `Create Exam Pattern (${examConfigs.length})`}
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        Appears in Official Mock CBT &amp; Leaderboard Filters
                      </span>
                      {editingExamCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExamCode(null);
                            setNewExamCfg({
                              name: '',
                              shortName: '',
                              examCode: '',
                              examGroup: 'other',
                              description: '',
                              totalQuestions: 100,
                              durationMinutes: 90,
                              marksPerCorrect: 1,
                              negativeMarks: 0.25,
                              logoUrl: '',
                              sectionTimingEnabled: false,
                              sectionRules: [],
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      required
                      value={newExamCfg.name}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, name: e.target.value })}
                      placeholder="Exam Name (e.g. UP Police Constable)"
                      className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={newExamCfg.shortName}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, shortName: e.target.value })}
                      placeholder="Short Name (e.g. UP Police)"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <select
                      value={newExamCfg.examGroup}
                      onChange={(e) =>
                        setNewExamCfg({ ...newExamCfg, examGroup: e.target.value as 'railway' | 'ssc' | 'other' })
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    >
                      <option value="railway">Railway (RRB/RPF)</option>
                      <option value="ssc">SSC</option>
                      <option value="other">State Police / UPSSSC / Bank</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <input
                      type="text"
                      disabled={Boolean(editingExamCode)}
                      value={newExamCfg.examCode}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, examCode: e.target.value })}
                      placeholder="Code (auto if blank)"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num disabled:opacity-60"
                    />
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={newExamCfg.totalQuestions}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, totalQuestions: Number(e.target.value) || 100 })}
                      placeholder="Questions"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="number"
                      min={5}
                      max={240}
                      value={newExamCfg.durationMinutes}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, durationMinutes: Number(e.target.value) || 90 })}
                      placeholder="Minutes"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="number"
                      step="0.25"
                      min={0.5}
                      max={10}
                      value={newExamCfg.marksPerCorrect}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, marksPerCorrect: Number(e.target.value) || 1 })}
                      placeholder="+Marks"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      max={5}
                      value={newExamCfg.negativeMarks}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, negativeMarks: Number(e.target.value) || 0 })}
                      placeholder="-Negative"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={newExamCfg.logoUrl}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, logoUrl: e.target.value })}
                      placeholder="Custom Exam Logo URL (optional — blank uses official crest)"
                      className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <label className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-slate-200 flex items-center justify-between cursor-pointer">
                      <span>Enable Sectional Rules &amp; Breakdown</span>
                      <input
                        type="checkbox"
                        checked={newExamCfg.sectionTimingEnabled}
                        onChange={(e) =>
                          setNewExamCfg({ ...newExamCfg, sectionTimingEnabled: e.target.checked })
                        }
                      />
                    </label>
                  </div>

                  {/* Section Rules Builder */}
                  <div className="p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">
                        Section-Wise Rules ({newExamCfg.sectionRules.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNewExamCfg((prev) => ({
                            ...prev,
                            sectionRules: [
                              ...prev.sectionRules,
                              {
                                id: `sec_${Date.now().toString(36)}`,
                                label: 'General Awareness',
                                subject: 'gk',
                                questionCount: 25,
                                marksPerCorrect: prev.marksPerCorrect,
                                negativeMarks: prev.negativeMarks,
                                durationMinutes: 15,
                              },
                            ],
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Section</span>
                      </button>
                    </div>
                    {newExamCfg.sectionRules.map((sec, idx) => (
                      <div key={(sec.id || sec.key || 'sec') + idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                        <input
                          type="text"
                          value={sec.label}
                          onChange={(e) => {
                            const next = [...newExamCfg.sectionRules];
                            next[idx] = { ...sec, label: e.target.value };
                            setNewExamCfg({ ...newExamCfg, sectionRules: next });
                          }}
                          placeholder="Section Label"
                          className="sm:col-span-2 min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                        />
                        <select
                          value={sec.subject || sec.key || 'gk'}
                          onChange={(e) => {
                            const next = [...newExamCfg.sectionRules];
                            next[idx] = { ...sec, subject: e.target.value as SubjectKey, key: e.target.value as SubjectKey };
                            setNewExamCfg({ ...newExamCfg, sectionRules: next });
                          }}
                          className="min-h-[34px] px-2 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                        >
                          {SUBJECTS.map((s) => (
                            <option key={s.key} value={s.key}>
                              {getSubjectLabel(s.key, 'en')}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={sec.questionCount}
                          onChange={(e) => {
                            const next = [...newExamCfg.sectionRules];
                            next[idx] = { ...sec, questionCount: Math.max(1, Number(e.target.value) || 25) };
                            setNewExamCfg({ ...newExamCfg, sectionRules: next });
                          }}
                          placeholder="Qs"
                          className="min-h-[34px] px-2 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                        />
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={sec.durationMinutes || 0}
                          onChange={(e) => {
                            const next = [...newExamCfg.sectionRules];
                            next[idx] = { ...sec, durationMinutes: Math.max(0, Number(e.target.value) || 0) };
                            setNewExamCfg({ ...newExamCfg, sectionRules: next });
                          }}
                          placeholder="Min"
                          className="min-h-[34px] px-2 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setNewExamCfg({
                              ...newExamCfg,
                              sectionRules: newExamCfg.sectionRules.filter((_, i) => i !== idx),
                            })
                          }
                          className="min-h-[34px] px-2 rounded-lg border border-rose-500/30 text-rose-300 cursor-pointer inline-flex items-center justify-center"
                          aria-label="Remove section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={newExamCfg.description}
                      onChange={(e) => setNewExamCfg({ ...newExamCfg, description: e.target.value })}
                      placeholder="Short syllabus / pattern description..."
                      className="flex-1 min-w-[220px] min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{editingExamCode ? 'Save Exam Pattern' : 'Add Exam Pattern'}</span>
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {examConfigs.map((cfg) => (
                    <div key={cfg.examCode} className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ExamCategoryIcon
                            examCode={cfg.examCode}
                            name={cfg.name}
                            board={cfg.examGroup}
                            logoUrl={cfg.logoUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white text-sm truncate">{cfg.name}</div>
                            <div className="text-slate-400 font-mono-num text-[11px]">{cfg.examCode}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExamCode(cfg.examCode);
                              setNewExamCfg({
                                name: cfg.name,
                                shortName: cfg.shortName,
                                examCode: cfg.examCode,
                                examGroup: cfg.examGroup,
                                description: cfg.description,
                                totalQuestions: cfg.totalQuestions,
                                durationMinutes: cfg.durationMinutes,
                                marksPerCorrect: cfg.marksPerCorrect,
                                negativeMarks: cfg.negativeMarks,
                                logoUrl: cfg.logoUrl || '',
                                sectionTimingEnabled: Boolean(cfg.sectionTimingEnabled),
                                sectionRules: Array.isArray(cfg.sectionRules) ? cfg.sectionRules : [],
                              });
                            }}
                            className="p-1.5 rounded-lg border border-[#1E335E] text-slate-200 hover:border-[#38BDF8] cursor-pointer"
                            aria-label={`Edit ${cfg.name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch(`/api/admin/exam-configs/${encodeURIComponent(cfg.examCode)}`, {
                                method: 'PUT',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ enabled: !cfg.enabled }),
                              });
                              if (r.ok) {
                                notify('ok', `${cfg.shortName} updated.`);
                                void loadPapersAndContent();
                              }
                            }}
                            className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                              cfg.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {cfg.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              askConfirm(
                                'Delete Exam Pattern',
                                `Remove exam pattern "${cfg.name}" (${cfg.examCode})?`,
                                'Delete',
                                async () => {
                                  const r = await fetch(
                                    `/api/admin/exam-configs/${encodeURIComponent(cfg.examCode)}`,
                                    { method: 'DELETE', headers: adminHeaders() }
                                  );
                                  if (r.ok) {
                                    notify('ok', `Deleted ${cfg.shortName}.`);
                                    await loadPapersAndContent();
                                  } else {
                                    notify('err', 'Failed to delete exam pattern.');
                                  }
                                }
                              )
                            }
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                            aria-label={`Delete ${cfg.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="font-mono-num text-slate-300">
                        {cfg.totalQuestions} Qs · {cfg.durationMinutes} min · +{cfg.marksPerCorrect} / -{cfg.negativeMarks}
                        {cfg.sectionTimingEnabled ? ' · Section Rules' : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {paperSubTab === 'daily' && (
              <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">Daily Generated Papers ({dailyPapers.length})</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/daily-tests/generate', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify({ examCode: 'ssc_cgl', batchSize: 20 }),
                        });
                        if (r.ok) {
                          notify('ok', 'Generated Daily SSC CGL Mock.');
                          void loadPapersAndContent();
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                    >
                      Generate SSC Mock
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/daily-tests/generate', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify({ examCode: 'rrb_ntpc_cbt1', batchSize: 20 }),
                        });
                        if (r.ok) {
                          notify('ok', 'Generated Daily RRB NTPC Mock.');
                          void loadPapersAndContent();
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                    >
                      Generate NTPC Mock
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                  {dailyPapers.slice(0, 20).map((dp) => (
                    <div key={dp.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-white">{dp.title}</div>
                        <div className="font-mono-num text-slate-400">
                          {dp.paperDate} · {dp.paperType} · {dp.totalQuestions} Qs
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch(`/api/admin/daily-tests/${encodeURIComponent(dp.id)}`, {
                            method: 'PATCH',
                            headers: adminHeaders(true),
                            body: JSON.stringify({ published: !dp.published }),
                          });
                          if (r.ok) void loadPapersAndContent();
                        }}
                        className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                          dp.published ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {dp.published ? 'Published' : 'Unpublished'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {paperSubTab === 'ca' && (
              <div className="space-y-4 text-xs">
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Live Current Affairs RSS, Auto-Sync &amp; 4-Period PDFs ({caFeeds.length} feeds)
                      </h3>
                      {caConfig && (
                        <p className="text-slate-400">
                          Auto-Refresh: {caConfig.autoRefreshEnabled ? 'Active' : 'Paused'} · Every{' '}
                          {caConfig.refreshIntervalMinutes} min · Last Run: {formatDateTime(caConfig.lastRunAt)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {caConfig && (
                        <>
                          <select
                            value={caConfig.refreshIntervalMinutes}
                            onChange={async (e) => {
                              const mins = Number(e.target.value) || 8;
                              const r = await fetch('/api/admin/ca/config', {
                                method: 'PUT',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ ...caConfig, refreshIntervalMinutes: mins }),
                              });
                              if (r.ok) {
                                const d = await r.json();
                                if (d.config) setCaConfig(d.config);
                                notify('ok', `Auto-refresh schedule updated to every ${mins} minutes.`);
                              }
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                          >
                            <option value={5}>Every 5 min</option>
                            <option value={8}>Every 8 min</option>
                            <option value={10}>Every 10 min</option>
                            <option value={15}>Every 15 min</option>
                            <option value={30}>Every 30 min</option>
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch('/api/admin/ca/config', {
                                method: 'PUT',
                                headers: adminHeaders(true),
                                body: JSON.stringify({
                                  ...caConfig,
                                  autoRefreshEnabled: !caConfig.autoRefreshEnabled,
                                }),
                              });
                              if (r.ok) {
                                const d = await r.json();
                                if (d.config) setCaConfig(d.config);
                                notify('ok', `Auto-refresh ${!caConfig.autoRefreshEnabled ? 'enabled' : 'paused'}.`);
                              }
                            }}
                            className={`min-h-[34px] px-3 rounded-lg font-bold cursor-pointer ${
                              caConfig.autoRefreshEnabled
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-300 border border-[#1E335E]'
                            }`}
                          >
                            {caConfig.autoRefreshEnabled ? 'Auto-Sync ON' : 'Auto-Sync OFF'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/admin/ca/refresh', { method: 'POST', headers: adminHeaders() });
                          if (r.ok) {
                            notify('ok', 'Current Affairs ingestion triggered.');
                            await onCurrentAffairsChanged();
                            void loadPapersAndContent();
                          }
                        }}
                        className="min-h-[34px] px-3.5 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                      >
                        Refresh Feeds Now
                      </button>
                    </div>
                  </div>

                  {/* 4 Current Affairs PDF Generator */}
                  <div className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-white">Regenerate 4 Current Affairs PDF Editions</div>
                      <div className="text-[11px] text-slate-400">
                        Rebuilds Daily, Weekly, Monthly &amp; Last 6 Months PDFs immediately after edits.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={caPdfLang}
                        onChange={(e) => setCaPdfLang(e.target.value as 'bilingual' | 'en' | 'hi')}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      >
                        <option value="bilingual">Bilingual (EN + HI)</option>
                        <option value="en">English Only</option>
                        <option value="hi">Hindi Only</option>
                      </select>
                      <button
                        type="button"
                        disabled={caPdfBusy}
                        onClick={async () => {
                          setCaPdfBusy(true);
                          try {
                            const r = await fetch('/api/admin/ca/generate-pdfs', {
                              method: 'POST',
                              headers: adminHeaders(true),
                              body: JSON.stringify({ lang: caPdfLang }),
                            });
                            const d = await r.json().catch(() => ({}));
                            if (!r.ok) {
                              notify('err', d.error || 'Could not rebuild CA PDFs.');
                            } else {
                              notify('ok', `Rebuilt ${d.metas?.length || 4} Current Affairs PDFs (${caPdfLang}).`);
                            }
                          } finally {
                            setCaPdfBusy(false);
                          }
                        }}
                        className="min-h-[34px] px-3.5 rounded-lg bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{caPdfBusy ? 'Building PDFs...' : 'Rebuild All 4 CA PDFs'}</span>
                      </button>
                    </div>
                  </div>

                  {/* RSS Feed Creator */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newFeedName}
                      onChange={(e) => setNewFeedName(e.target.value)}
                      placeholder="Source Name (e.g. PIB India)"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="url"
                      value={newFeedUrl}
                      onChange={(e) => setNewFeedUrl(e.target.value)}
                      placeholder="https://..."
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/ca/feeds', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify({ sourceName: newFeedName, url: newFeedUrl, defaultCategory: 'National' }),
                        });
                        if (r.ok) {
                          setNewFeedName('');
                          setNewFeedUrl('');
                          notify('ok', 'Feed added.');
                          void loadPapersAndContent();
                        }
                      }}
                      className="min-h-[36px] rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                    >
                      Add RSS Feed
                    </button>
                  </div>

                  {/* Manual CA Article Creator / Editor */}
                  <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        {caEditor.id ? 'Edit Current Affairs Article' : 'Publish Manual Current Affairs Article'}
                      </span>
                      {caEditor.id && (
                        <button
                          type="button"
                          onClick={() =>
                            setCaEditor({
                              id: '',
                              titleEn: '',
                              titleHi: '',
                              summaryEn: '',
                              summaryHi: '',
                              oneLinerEn: '',
                              oneLinerHi: '',
                              fullContentEn: '',
                              category: 'National',
                              sourceName: 'ExamRatio Editorial Desk',
                              imageUrl: '/media/news/national_policy.jpg',
                              publishedDate: new Date().toISOString().slice(0, 10),
                              examTagsText: 'SSC CGL, RRB NTPC, UPSC',
                            })
                          }
                          className="text-[#38BDF8] underline cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={caEditor.titleEn}
                        onChange={(e) => setCaEditor({ ...caEditor, titleEn: e.target.value })}
                        placeholder="Headline (English) *"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={caEditor.titleHi}
                        onChange={(e) => setCaEditor({ ...caEditor, titleHi: e.target.value })}
                        placeholder="शीर्षक (हिंदी)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <textarea
                        rows={2}
                        value={caEditor.summaryEn}
                        onChange={(e) => setCaEditor({ ...caEditor, summaryEn: e.target.value })}
                        placeholder="Exam Short Notes (English) *"
                        className="p-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <textarea
                        rows={2}
                        value={caEditor.summaryHi}
                        onChange={(e) => setCaEditor({ ...caEditor, summaryHi: e.target.value })}
                        placeholder="परीक्षा संक्षिप्त नोट्स (हिंदी)"
                        className="p-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={caEditor.oneLinerEn}
                        onChange={(e) => setCaEditor({ ...caEditor, oneLinerEn: e.target.value })}
                        placeholder="Key One-Liner (English)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={caEditor.oneLinerHi}
                        onChange={(e) => setCaEditor({ ...caEditor, oneLinerHi: e.target.value })}
                        placeholder="महत्वपूर्ण वन-लाइनर (हिंदी)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={caEditor.fullContentEn}
                      onChange={(e) => setCaEditor({ ...caEditor, fullContentEn: e.target.value })}
                      placeholder="Complete In-App Article Body (for full reading without leaving ExamRatio)"
                      className="w-full p-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={caEditor.category}
                        onChange={(e) => setCaEditor({ ...caEditor, category: e.target.value as CurrentAffairsCategory })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      >
                        <option value="National">National</option>
                        <option value="International">International</option>
                        <option value="Economy">Economy</option>
                        <option value="Science and Technology">Science and Technology</option>
                        <option value="Defence">Defence</option>
                        <option value="Sports">Sports</option>
                        <option value="Awards">Awards</option>
                        <option value="Appointments">Appointments</option>
                        <option value="Government Schemes">Government Schemes</option>
                        <option value="Important Reports and Indexes">Important Reports and Indexes</option>
                      </select>
                      <select
                        value={caEditor.imageUrl}
                        onChange={(e) => setCaEditor({ ...caEditor, imageUrl: e.target.value })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                      >
                        <option value="/media/news/national_policy.jpg">National Policy Image</option>
                        <option value="/media/news/economy_rbi.jpg">Economy &amp; RBI Image</option>
                        <option value="/media/news/science_space.jpg">Science &amp; Space Image</option>
                        <option value="/media/news/defence_tech.jpg">Defence &amp; Tech Image</option>
                        <option value="/media/news/sports_awards.jpg">Sports &amp; Awards Image</option>
                        <option value="/media/news/governance_brief.jpg">Governance Brief Image</option>
                        <option value="/media/news/govt_updates.jpg">Govt Updates Image</option>
                      </select>
                      <input
                        type="date"
                        value={caEditor.publishedDate}
                        onChange={(e) => setCaEditor({ ...caEditor, publishedDate: e.target.value })}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!caEditor.titleEn.trim() || !caEditor.summaryEn.trim()) {
                            notify('err', 'English headline and exam summary are required.');
                            return;
                          }
                          const url = caEditor.id
                            ? `/api/admin/ca/${encodeURIComponent(caEditor.id)}`
                            : '/api/admin/ca/manual';
                          const method = caEditor.id ? 'PUT' : 'POST';
                          const r = await fetch(url, {
                            method,
                            headers: adminHeaders(true),
                            body: JSON.stringify({
                              titleEn: caEditor.titleEn,
                              titleHi: caEditor.titleHi || undefined,
                              summaryEn: caEditor.summaryEn,
                              summaryHi: caEditor.summaryHi || undefined,
                              oneLinerEn: caEditor.oneLinerEn || undefined,
                              oneLinerHi: caEditor.oneLinerHi || undefined,
                              fullContentEn: caEditor.fullContentEn || undefined,
                              category: caEditor.category,
                              sourceName: caEditor.sourceName || 'ExamRatio Editorial Desk',
                              imageUrl: caEditor.imageUrl,
                              publishedDate: caEditor.publishedDate,
                              examTags: caEditor.examTagsText
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }),
                          });
                          const d = await r.json().catch(() => ({}));
                          if (!r.ok) {
                            notify('err', d.error || 'Could not save Current Affairs article.');
                            return;
                          }
                          notify('ok', caEditor.id ? 'Current Affairs article updated.' : 'Current Affairs article published.');
                          setCaEditor({
                            id: '',
                            titleEn: '',
                            titleHi: '',
                            summaryEn: '',
                            summaryHi: '',
                            oneLinerEn: '',
                            oneLinerHi: '',
                            fullContentEn: '',
                            category: 'National',
                            sourceName: 'ExamRatio Editorial Desk',
                            imageUrl: '/media/news/national_policy.jpg',
                            publishedDate: new Date().toISOString().slice(0, 10),
                            examTagsText: 'SSC CGL, RRB NTPC, UPSC',
                          });
                          await onCurrentAffairsChanged();
                          void loadPapersAndContent();
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
                      >
                        {caEditor.id ? 'Update Article' : 'Publish Article'}
                      </button>
                    </div>
                  </div>

                  {/* Published CA Articles List */}
                  <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                    {caArticles.slice(0, 20).map((art) => (
                      <div key={art.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-white font-semibold truncate">{art.titleEn}</div>
                          <div className="text-slate-400">
                            {art.sourceName} · {art.category} · {art.publishedDate}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setCaEditor({
                                id: art.id,
                                titleEn: art.titleEn,
                                titleHi: art.titleHi,
                                summaryEn: art.summaryEn,
                                summaryHi: art.summaryHi,
                                oneLinerEn: art.oneLinerEn || '',
                                oneLinerHi: art.oneLinerHi || '',
                                fullContentEn: art.fullContentEn || '',
                                category: art.category,
                                sourceName: art.sourceName,
                                imageUrl: art.imageUrl || '/media/news/national_policy.jpg',
                                publishedDate: art.publishedDate,
                                examTagsText: (art.examTags || []).join(', '),
                              })
                            }
                            className="text-[#38BDF8] font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/ca/${encodeURIComponent(art.id)}`, {
                                method: 'DELETE',
                                headers: adminHeaders(),
                              });
                              void loadPapersAndContent();
                            }}
                            className="text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================== 4. SUBSCRIPTION PLANS ======================== */}
        {activeTab === 'plans' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">
                  Active &amp; Configured Plans (₹99 / 1M · ₹179 / 2M · ₹249 / 3M · ₹499 / 6M · ₹799 / 12M)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNewPlan(true);
                    setPlanDraft({
                      id: '',
                      name: 'New Custom Pass',
                      durationMonths: 6,
                      durationDays: 180,
                      priceInr: 499,
                      savingsPercent: 45,
                      sortOrder: 6,
                      highlighted: false,
                      enabled: true,
                      autoRenewalEnabled: false,
                      promoBadge: '',
                      promoOfferText: '',
                      paymentLinkUrl: '',
                      benefitsText: 'Unlimited SSC & Railway Mocks\nFull PYQ Question Bank',
                    });
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#2563EB] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Plan</span>
                </button>
              </div>

              <div className="space-y-3">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 rounded-xl border bg-[#0B1630] flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      p.highlighted ? 'border-[#38BDF8]' : 'border-[#1E335E]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        <span className="font-mono-num text-xs text-[#38BDF8] font-bold">
                          ₹{p.priceInr} / {p.durationDays}d
                        </span>
                        {!p.enabled && <span className="text-[11px] text-rose-400">(Disabled)</span>}
                        {p.autoRenewalEnabled && (
                          <span className="text-[10px] text-emerald-400 font-semibold">(Auto-Renew)</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        ID: {p.id} · Order #{p.sortOrder} · Active Subscribers: {p.subscriberCount ?? 0}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingNewPlan(false);
                          setPlanDraft({
                            id: p.id,
                            name: p.name,
                            durationMonths: p.durationMonths,
                            durationDays: p.durationDays,
                            priceInr: p.priceInr,
                            savingsPercent: p.savingsPercent,
                            sortOrder: p.sortOrder,
                            highlighted: Boolean(p.highlighted),
                            enabled: p.enabled,
                            autoRenewalEnabled: Boolean(p.autoRenewalEnabled),
                            promoBadge: p.promoBadge || '',
                            promoOfferText: p.promoOfferText || '',
                            paymentLinkUrl: p.paymentLinkUrl || '',
                            benefitsText: (p.benefits || []).join('\n'),
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-xs font-semibold text-[#38BDF8] cursor-pointer"
                      >
                        Edit Plan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
              <h3 className="text-sm font-bold text-white">
                {creatingNewPlan ? 'Create Subscription Plan' : planDraft.id ? `Edit Plan: ${planDraft.id}` : 'Select a Plan to Edit'}
              </h3>
              {(creatingNewPlan || planDraft.id) && (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={planDraft.name}
                    onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })}
                    placeholder="Plan Name"
                    className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400">Price (₹ INR)</label>
                      <input
                        type="number"
                        value={planDraft.priceInr}
                        onChange={(e) => setPlanDraft({ ...planDraft, priceInr: Number(e.target.value) })}
                        className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Display Order (1 = First)</label>
                      <input
                        type="number"
                        value={planDraft.sortOrder}
                        onChange={(e) => setPlanDraft({ ...planDraft, sortOrder: Number(e.target.value) })}
                        className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Duration Months</label>
                      <input
                        type="number"
                        value={planDraft.durationMonths}
                        onChange={(e) => setPlanDraft({ ...planDraft, durationMonths: Number(e.target.value) })}
                        className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Duration Days</label>
                      <input
                        type="number"
                        value={planDraft.durationDays}
                        onChange={(e) => setPlanDraft({ ...planDraft, durationDays: Number(e.target.value) })}
                        className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={planDraft.promoBadge}
                    onChange={(e) => setPlanDraft({ ...planDraft, promoBadge: e.target.value })}
                    placeholder="Promo Badge (e.g. Best Value · 1 Year)"
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={planDraft.promoOfferText}
                    onChange={(e) => setPlanDraft({ ...planDraft, promoOfferText: e.target.value })}
                    placeholder="Promo Offer Note"
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="url"
                    value={planDraft.paymentLinkUrl}
                    onChange={(e) => setPlanDraft({ ...planDraft, paymentLinkUrl: e.target.value })}
                    placeholder="Razorpay Payment Link URL (e.g. https://rzp.io/rzp/...)"
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                  <textarea
                    rows={3}
                    value={planDraft.benefitsText}
                    onChange={(e) => setPlanDraft({ ...planDraft, benefitsText: e.target.value })}
                    placeholder="Benefits (one per line)"
                    className="w-full p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planDraft.highlighted}
                        onChange={(e) => setPlanDraft({ ...planDraft, highlighted: e.target.checked })}
                      />
                      <span>Highlighted</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planDraft.enabled}
                        onChange={(e) => setPlanDraft({ ...planDraft, enabled: e.target.checked })}
                      />
                      <span>Enabled</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planDraft.autoRenewalEnabled}
                        onChange={(e) =>
                          setPlanDraft({ ...planDraft, autoRenewalEnabled: e.target.checked })
                        }
                      />
                      <span>Auto-Renewal Metadata</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm(
                        'Save Subscription Plan',
                        `Apply price ₹${planDraft.priceInr} (${planDraft.durationDays} days) to ${planDraft.name}? Existing purchased subscriptions remain untouched.`,
                        'Save Plan',
                        async () => {
                          const url = creatingNewPlan
                            ? '/api/admin/plans'
                            : `/api/admin/plans/${encodeURIComponent(planDraft.id)}`;
                          const method = creatingNewPlan ? 'POST' : 'PUT';
                          const r = await fetch(url, {
                            method,
                            headers: adminHeaders(true),
                            body: JSON.stringify({
                              ...planDraft,
                              benefits: planDraft.benefitsText
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }),
                          });
                          if (r.ok) {
                            notify('ok', 'Subscription plan saved & synced.');
                            setCreatingNewPlan(false);
                            void loadPlansAndPayments();
                          }
                        }
                      )
                    }
                    className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                  >
                    Save Plan Changes
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================== 5. PAYMENTS & REVENUE ======================== */}
        {activeTab === 'payments' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400">Payment Gateway Status</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  Razorpay UPI:{' '}
                  <span className={gatewayStatus?.configured ? 'text-emerald-400' : 'text-amber-300'}>
                    {gatewayStatus?.configured ? 'Connected' : 'Not Connected'}
                  </span>{' '}
                  · Webhook:{' '}
                  <span className={gatewayStatus?.webhookConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                    {gatewayStatus?.webhookConfigured ? 'Verified' : 'Missing Secret'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder="Search order / user..."
                  className="min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-white"
                />
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as typeof paymentFilter)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-xs text-slate-200"
                >
                  <option value="all">All Orders</option>
                  <option value="paid">Verified Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-[#1E335E] bg-[#0B1630] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E335E] text-slate-400">
                    <th className="py-3 px-4">Transaction / Order ID</th>
                    <th className="py-3 px-4">User &amp; Plan</th>
                    <th className="py-3 px-4">Amount &amp; Date</th>
                    <th className="py-3 px-4">Status &amp; Refund</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E335E]/60">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No payment transactions match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((o) => (
                      <tr key={o.orderId}>
                        <td className="py-3 px-4 font-mono-num">
                          <div className="text-white font-semibold">{o.paymentId || o.orderId}</div>
                          <div className="text-[11px] text-slate-400">{o.orderId}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-white font-medium">{o.username || o.userId || o.actorId}</div>
                          <div className="text-[11px] text-slate-400">{o.planName}</div>
                        </td>
                        <td className="py-3 px-4 font-mono-num tabular-nums">
                          <div className="text-white font-bold">{formatInr(o.amountPaise)}</div>
                          <div className="text-[11px] text-slate-400">{formatDateTime(o.paidAt || o.createdAt)}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div
                            className={`font-semibold uppercase text-[11px] ${
                              o.status === 'paid'
                                ? 'text-emerald-400'
                                : o.status === 'failed'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                            }`}
                          >
                            {o.status}
                          </div>
                          {o.refundStatus !== 'none' && (
                            <div className="text-[11px] text-[#38BDF8]">
                              Refund: {o.refundStatus} ({formatInr(o.refundAmountPaise)})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {o.status === 'paid' && o.refundStatus !== 'refunded' && (
                            <button
                              type="button"
                              onClick={() =>
                                askConfirm(
                                  'Mark Transaction Refunded',
                                  `Record refund for ${o.orderId} (${formatInr(o.amountPaise)})? This updates Net Revenue metrics immediately.`,
                                  'Mark Refunded',
                                  async () => {
                                    const r = await fetch(`/api/admin/payments/${encodeURIComponent(o.orderId)}/refund`, {
                                      method: 'POST',
                                      headers: adminHeaders(true),
                                      body: JSON.stringify({ refundStatus: 'refunded', revokeSubscription: true }),
                                    });
                                    if (r.ok) {
                                      notify('ok', 'Refund status recorded.');
                                      void loadPlansAndPayments();
                                    }
                                  }
                                )
                              }
                              className="px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 font-semibold cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================== 6. NOTIFICATIONS ======================== */}
        {activeTab === 'notifications' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#38BDF8]" />
                  <span>Send or Schedule Broadcast</span>
                </h2>
                <input
                  type="text"
                  value={notifForm.title}
                  onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                  placeholder="Notification Heading"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <textarea
                  rows={3}
                  value={notifForm.body}
                  onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })}
                  placeholder="Message to opted-in students..."
                  className="w-full p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={notifForm.category}
                    onChange={(e) => setNotifForm({ ...notifForm, category: e.target.value as NotificationCategory })}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value="exam_update">Exam Updates</option>
                    <option value="new_paper">New Paper Alerts</option>
                    <option value="subscription">Subscription Announcements</option>
                    <option value="app_update">App Updates</option>
                    <option value="general">General</option>
                  </select>
                  <select
                    value={notifForm.targetAudience}
                    onChange={(e) =>
                      setNotifForm({
                        ...notifForm,
                        targetAudience: e.target.value as
                          | 'all'
                          | 'exam_group'
                          | 'free'
                          | 'subscribed'
                          | 'selected_users',
                      })
                    }
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value="all">All Opted-In Users</option>
                    <option value="exam_group">Selected Exam Group</option>
                    <option value="free">Free Users Only</option>
                    <option value="subscribed">Subscribed Users Only</option>
                    <option value="selected_users">Specific User IDs</option>
                  </select>
                </div>
                {notifForm.targetAudience === 'exam_group' && (
                  <input
                    type="text"
                    value={notifForm.targetExamGroup}
                    onChange={(e) => setNotifForm({ ...notifForm, targetExamGroup: e.target.value })}
                    placeholder="Exam Group (e.g. SSC CGL, RRB NTPC)"
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                )}
                {notifForm.targetAudience === 'selected_users' && (
                  <input
                    type="text"
                    value={notifForm.targetUserIdsText}
                    onChange={(e) => setNotifForm({ ...notifForm, targetUserIdsText: e.target.value })}
                    placeholder="Comma-separated User IDs (e.g. usr_abc, usr_xyz)"
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                )}
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Optional Schedule (leave blank to send immediately)
                  </label>
                  <input
                    type="datetime-local"
                    value={notifForm.scheduledAt}
                    onChange={(e) => setNotifForm({ ...notifForm, scheduledAt: e.target.value })}
                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const targetUserIds = notifForm.targetUserIdsText
                      .split(/[\s,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const res = await fetch('/api/admin/notifications', {
                      method: 'POST',
                      headers: adminHeaders(true),
                      body: JSON.stringify({
                        title: notifForm.title,
                        body: notifForm.body,
                        category: notifForm.category,
                        targetAudience: notifForm.targetAudience,
                        targetExamGroup: notifForm.targetExamGroup,
                        targetUserIds,
                        scheduledAt: notifForm.scheduledAt ? new Date(notifForm.scheduledAt).toISOString() : null,
                      }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      notify('err', d.error || 'Failed to dispatch notification.');
                      return;
                    }
                    notify('ok', `Notification ${d.notification?.status === 'scheduled' ? 'scheduled' : 'sent'}.`);
                    setNotifForm({ ...notifForm, title: '', body: '', targetUserIdsText: '', scheduledAt: '' });
                    void loadNotificationsAndAnnouncements();
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  {notifForm.scheduledAt ? 'Schedule Notification' : 'Send Now'}
                </button>
              </div>

              <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
                <h3 className="text-sm font-bold text-white">Delivery History &amp; Statistics ({broadcasts.length})</h3>
                <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                  {broadcasts.length === 0 ? (
                    <div className="p-6 text-center text-slate-400">No notification broadcasts sent yet.</div>
                  ) : (
                    broadcasts.map((b) => (
                      <div key={b.id} className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{b.title}</span>
                          <span className="font-mono-num text-[#38BDF8] uppercase text-[10px]">{b.status}</span>
                        </div>
                        <p className="text-slate-300">{b.body}</p>
                        <div className="text-[11px] font-mono-num text-slate-400 flex flex-wrap gap-x-4">
                          <span>Category: {b.category}</span>
                          <span>Audience: {b.targetAudience}</span>
                          <span>
                            Delivered: {b.deliveredCount} / {b.totalTargeted} (Opt-out/Failed: {b.failedCount})
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Daily Study Reminder Schedule Presets (4-5/day defaults) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await fetch('/api/admin/notification-schedules', {
                    method: 'POST',
                    headers: adminHeaders(true),
                    body: JSON.stringify(scheduleDraft),
                  });
                  const d = await r.json().catch(() => ({}));
                  if (!r.ok) {
                    notify('err', d.error || 'Could not save reminder preset.');
                    return;
                  }
                  if (Array.isArray(d.schedules)) setReminderSchedules(d.schedules);
                  notify('ok', scheduleDraft.id ? 'Updated daily reminder schedule.' : 'Added daily reminder schedule.');
                  setScheduleDraft({
                    id: '',
                    label: '',
                    time: '08:00',
                    message: '',
                    enabled: true,
                    sortOrder: reminderSchedules.length + 1,
                  });
                }}
                className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[#38BDF8]" />
                    <span>
                      {scheduleDraft.id ? 'Edit Daily Reminder Preset' : 'Daily Study Reminder Presets (5/day)'}
                    </span>
                  </h3>
                  {scheduleDraft.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleDraft({
                          id: '',
                          label: '',
                          time: '08:00',
                          message: '',
                          enabled: true,
                          sortOrder: reminderSchedules.length + 1,
                        })
                      }
                      className="px-2 py-1 rounded border border-[#1E335E] text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={scheduleDraft.label}
                    onChange={(e) => setScheduleDraft({ ...scheduleDraft, label: e.target.value })}
                    placeholder="Slot Label (e.g. Morning Current Affairs)"
                    className="col-span-2 min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="time"
                    value={scheduleDraft.time}
                    onChange={(e) => setScheduleDraft({ ...scheduleDraft, time: e.target.value })}
                    className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={scheduleDraft.message}
                  onChange={(e) => setScheduleDraft({ ...scheduleDraft, message: e.target.value })}
                  placeholder="Motivational & exam-focused study reminder message..."
                  className="w-full p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scheduleDraft.enabled}
                      onChange={(e) => setScheduleDraft({ ...scheduleDraft, enabled: e.target.checked })}
                    />
                    <span>Enabled for new student sessions</span>
                  </label>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer"
                  >
                    {scheduleDraft.id ? 'Save Preset' : 'Add Preset'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    Active Daily Study Schedules ({reminderSchedules.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">Synced cleanly without duplicates</span>
                </div>
                <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                  {reminderSchedules.length === 0 ? (
                    <div className="p-6 text-center text-slate-400">No daily reminder presets configured yet.</div>
                  ) : (
                    reminderSchedules.map((sch) => (
                      <div key={sch.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num px-2 py-0.5 rounded bg-[#2563EB]/20 text-[#38BDF8] font-bold">
                              {sch.time}
                            </span>
                            <span className="font-bold text-white truncate">{sch.label}</span>
                            {!sch.enabled && (
                              <span className="text-[10px] font-bold text-slate-400 uppercase">DISABLED</span>
                            )}
                          </div>
                          <p className="text-slate-300">{sch.message}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch('/api/admin/notification-schedules', {
                                method: 'POST',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ ...sch, enabled: !sch.enabled }),
                              });
                              if (r.ok) {
                                const d = await r.json();
                                if (Array.isArray(d.schedules)) setReminderSchedules(d.schedules);
                                notify('ok', `${sch.label} ${sch.enabled ? 'disabled' : 'enabled'}.`);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                              sch.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {sch.enabled ? 'Active' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setScheduleDraft({
                                id: sch.id,
                                label: sch.label,
                                time: sch.time,
                                message: sch.message,
                                enabled: sch.enabled,
                                sortOrder: 1,
                              })
                            }
                            className="p-1.5 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                            aria-label={`Edit ${sch.label}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              askConfirm(
                                'Delete Reminder Preset',
                                `Remove "${sch.label}" (${sch.time})?`,
                                'Delete',
                                async () => {
                                  const r = await fetch(
                                    `/api/admin/notification-schedules/${encodeURIComponent(sch.id)}`,
                                    { method: 'DELETE', headers: adminHeaders() }
                                  );
                                  if (r.ok) {
                                    notify('ok', 'Reminder preset deleted.');
                                    void loadNotificationsAndAnnouncements();
                                  }
                                }
                              )
                            }
                            className="p-1.5 rounded-lg border border-rose-500/30 text-rose-300 cursor-pointer"
                            aria-label={`Delete ${sch.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================== 7. ANNOUNCEMENTS ======================== */}
        {activeTab === 'announcements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
              <h2 className="text-sm font-bold text-white">
                {annForm.id ? 'Edit Announcement' : 'Create Home Announcement'}
              </h2>
              <input
                type="text"
                value={annForm.heading}
                onChange={(e) => setAnnForm({ ...annForm, heading: e.target.value })}
                placeholder="Heading"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <textarea
                rows={3}
                value={annForm.description}
                onChange={(e) => setAnnForm({ ...annForm, description: e.target.value })}
                placeholder="Announcement description..."
                className="w-full p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <input
                type="url"
                value={annForm.imageUrl}
                onChange={(e) => setAnnForm({ ...annForm, imageUrl: e.target.value })}
                placeholder="Optional Image URL (https://...)"
                className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={annForm.targetAudience}
                  onChange={(e) =>
                    setAnnForm({
                      ...annForm,
                      targetAudience: e.target.value as 'all' | 'free' | 'subscribed' | 'exam_group',
                    })
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  <option value="all">All Users</option>
                  <option value="free">Free Users</option>
                  <option value="subscribed">Subscribed Users</option>
                  <option value="exam_group">Exam Group</option>
                </select>
                <select
                  value={annForm.status}
                  onChange={(e) =>
                    setAnnForm({ ...annForm, status: e.target.value as 'draft' | 'scheduled' | 'published' })
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  <option value="published">Publish Now</option>
                  <option value="scheduled">Schedule</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              {annForm.status === 'scheduled' && (
                <input
                  type="datetime-local"
                  value={annForm.scheduledAt}
                  onChange={(e) => setAnnForm({ ...annForm, scheduledAt: e.target.value })}
                  className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              )}
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annForm.sendNotification}
                  onChange={(e) => setAnnForm({ ...annForm, sendNotification: e.target.checked })}
                />
                <span>Also push notification to opted-in users</span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  const url = annForm.id ? `/api/admin/announcements/${annForm.id}` : '/api/admin/announcements';
                  const method = annForm.id ? 'PUT' : 'POST';
                  const res = await fetch(url, {
                    method,
                    headers: adminHeaders(true),
                    body: JSON.stringify({
                      ...annForm,
                      scheduledAt: annForm.scheduledAt ? new Date(annForm.scheduledAt).toISOString() : null,
                    }),
                  });
                  if (res.ok) {
                    notify('ok', 'Announcement saved.');
                    setAnnForm({
                      id: '',
                      heading: '',
                      description: '',
                      imageUrl: '',
                      targetAudience: 'all',
                      targetExamGroup: 'SSC CGL',
                      status: 'published',
                      scheduledAt: '',
                      sendNotification: false,
                    });
                    void loadNotificationsAndAnnouncements();
                    await onAppSettingsUpdated?.();
                  }
                }}
                className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
              >
                {annForm.id ? 'Update Announcement' : 'Publish Announcement'}
              </button>
            </div>

            <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
              <h3 className="text-sm font-bold text-white">Published &amp; Scheduled Announcements ({announcements.length})</h3>
              <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                {announcements.length === 0 ? (
                  <div className="p-6 text-center text-slate-400">No announcements configured.</div>
                ) : (
                  announcements.map((a) => (
                    <div key={a.id} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{a.heading}</span>
                        <span className="font-mono-num text-[#38BDF8] uppercase text-[10px]">{a.status}</span>
                      </div>
                      <p className="text-slate-300">{a.description}</p>
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setAnnForm({
                              id: a.id,
                              heading: a.heading,
                              description: a.description,
                              imageUrl: a.imageUrl || '',
                              targetAudience: a.targetAudience,
                              targetExamGroup: a.targetExamGroup || 'SSC CGL',
                              status: a.status,
                              scheduledAt: a.scheduledAt ? a.scheduledAt.slice(0, 16) : '',
                              sendNotification: a.sendNotification,
                            })
                          }
                          className="text-[#38BDF8] font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Delete Announcement', `Delete "${a.heading}"?`, 'Delete', async () => {
                              await fetch(`/api/admin/announcements/${a.id}`, {
                                method: 'DELETE',
                                headers: adminHeaders(),
                              });
                              notify('ok', 'Announcement deleted.');
                              void loadNotificationsAndAnnouncements();
                              await onAppSettingsUpdated?.();
                            })
                          }
                          className="text-rose-400 font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================== 8. APP SETTINGS & LANGUAGES ======================== */}
        {activeTab === 'app_settings' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['branding', 'Branding & Themes'],
                  ['config', 'Remote App Config & Flags'],
                  ['languages', 'Language Management'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSettingsSubTab(id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    settingsSubTab === id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#0B1630] border border-[#1E335E] text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {settingsSubTab === 'branding' && remoteConfig && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <h2 className="text-sm font-bold text-white">Remote Branding, Themes &amp; Splash Screen</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-400">App Display Name</label>
                      <input
                        type="text"
                        value={remoteConfig.branding.appName}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, appName: e.target.value },
                          })
                        }
                        className="w-full min-h-[38px] px-3 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Tagline</label>
                      <input
                        type="text"
                        value={remoteConfig.branding.tagline}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, tagline: e.target.value },
                          })
                        }
                        className="w-full min-h-[38px] px-3 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Primary Color</label>
                      <input
                        type="color"
                        value={remoteConfig.branding.primaryColor}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, primaryColor: e.target.value },
                          })
                        }
                        className="w-full h-[38px] mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Secondary Color</label>
                      <input
                        type="color"
                        value={remoteConfig.branding.secondaryColor}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, secondaryColor: e.target.value },
                          })
                        }
                        className="w-full h-[38px] mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Splash Background Color</label>
                      <input
                        type="color"
                        value={remoteConfig.branding.splashBgColor}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, splashBgColor: e.target.value },
                          })
                        }
                        className="w-full h-[38px] mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400">Default Theme &amp; Font Preset</label>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        <select
                          value={defaultTheme}
                          onChange={(e) => setDefaultTheme(e.target.value as 'dark' | 'light')}
                          className="min-h-[38px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                        >
                          <option value="dark">Dark Mode</option>
                          <option value="light">Light Mode</option>
                        </select>
                        <select
                          value={remoteConfig.branding.fontPreset}
                          onChange={(e) =>
                            setRemoteConfig({
                              ...remoteConfig,
                              branding: {
                                ...remoteConfig.branding,
                                fontPreset: e.target.value as RemoteAppConfig['branding']['fontPreset'],
                              },
                            })
                          }
                          className="min-h-[38px] px-2 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                        >
                          <option value="outfit_jakarta">Outfit + Jakarta</option>
                          <option value="manrope_dmsans">Manrope + DM</option>
                          <option value="system">System UI</option>
                        </select>
                      </div>
                    </div>
                    <input
                      type="url"
                      value={remoteConfig.branding.logoUrl}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          branding: { ...remoteConfig.branding, logoUrl: e.target.value },
                        })
                      }
                      placeholder="Custom Header Logo URL (optional)"
                      className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <input
                      type="url"
                      value={remoteConfig.branding.splashLogoUrl}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          branding: { ...remoteConfig.branding, splashLogoUrl: e.target.value },
                        })
                      }
                      placeholder="Custom Splash Logo URL (optional)"
                      className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    />
                    <label className="sm:col-span-2 flex items-center justify-between p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-slate-200 cursor-pointer">
                      <span>Brand Logo Approved (controls geometric ExamRatio mark across Splash &amp; Header)</span>
                      <input
                        type="checkbox"
                        checked={remoteConfig.branding.logoApproved !== false}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            branding: { ...remoteConfig.branding, logoApproved: e.target.checked },
                          })
                        }
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/admin/settings', {
                        method: 'PUT',
                        headers: adminHeaders(true),
                        body: JSON.stringify({ defaultTheme }),
                      });
                      const res = await fetch('/api/admin/remote-config', {
                        method: 'PUT',
                        headers: adminHeaders(true),
                        body: JSON.stringify(remoteConfig),
                      });
                      if (res.ok) {
                        notify('ok', 'Branding & remote config published live.');
                        await onAppSettingsUpdated?.();
                      }
                    }}
                    className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                  >
                    Publish Branding Live
                  </button>

                  {/* One-Image Global Theme Changer */}
                  <div className="mt-4 pt-4 border-t border-[#1E335E] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Palette className="w-4 h-4 text-[#38BDF8]" />
                          <span>One-Image Global Theme Changer</span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Upload 1 UI screenshot (PNG/JPEG/WebP) to extract palette tokens, preview swatches, publish globally, or rollback.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3.5 py-2 rounded-xl bg-[#060D1E] border border-[#38BDF8]/45 text-xs font-bold text-[#38BDF8] cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Theme Screenshot</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                setThemeImgDataUrl(reader.result);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={!themeImgDataUrl || themeExtracting}
                        onClick={async () => {
                          if (!themeImgDataUrl) return;
                          setThemeExtracting(true);
                          try {
                            const r = await fetch('/api/admin/theme/extract-from-image', {
                              method: 'POST',
                              headers: adminHeaders(true),
                              body: JSON.stringify({ imageDataUrl: themeImgDataUrl }),
                            });
                            const d = (await r.json().catch(() => ({}))) as {
                              ok?: boolean;
                              themeTokens?: ThemeTokens;
                              error?: string;
                            };
                            if (!r.ok || !d.themeTokens) {
                              notify('err', d.error || 'Could not extract theme tokens.');
                              return;
                            }
                            setExtractedTheme(d.themeTokens);
                            notify('ok', 'Theme palette extracted from screenshot. Preview below.');
                          } finally {
                            setThemeExtracting(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        {themeExtracting ? 'Extracting Palette...' : 'Extract Palette (AI)'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/admin/theme/rollback', {
                            method: 'POST',
                            headers: adminHeaders(true),
                            body: JSON.stringify({ resetDefault: false }),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.remoteConfig) setRemoteConfig(d.remoteConfig);
                            notify('ok', 'Rolled back to previous published theme.');
                            await onAppSettingsUpdated?.();
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-[#1E335E] text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Rollback Previous
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/admin/theme/rollback', {
                            method: 'POST',
                            headers: adminHeaders(true),
                            body: JSON.stringify({ resetDefault: true }),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.remoteConfig) setRemoteConfig(d.remoteConfig);
                            setExtractedTheme(null);
                            notify('ok', 'Reset theme to default Royal Blue palette.');
                            await onAppSettingsUpdated?.();
                          }
                        }}
                        className="px-3 py-2 rounded-xl border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer"
                      >
                        Reset Default
                      </button>
                    </div>

                    {(extractedTheme || remoteConfig.branding.themeTokens) && (
                      <div className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-3">
                        <div className="text-[11px] font-bold text-slate-200">
                          {extractedTheme ? 'Extracted Swatches (Ready to Publish)' : 'Currently Active Theme Tokens'}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              ['Primary', (extractedTheme || remoteConfig.branding.themeTokens)?.primaryColor],
                              ['Secondary', (extractedTheme || remoteConfig.branding.themeTokens)?.secondaryColor],
                              ['Accent', (extractedTheme || remoteConfig.branding.themeTokens)?.accentColor],
                              ['Background', (extractedTheme || remoteConfig.branding.themeTokens)?.backgroundColor],
                              ['Surface', (extractedTheme || remoteConfig.branding.themeTokens)?.surfaceColor],
                              ['Text', (extractedTheme || remoteConfig.branding.themeTokens)?.textPrimary],
                              ['Border', (extractedTheme || remoteConfig.branding.themeTokens)?.cardBorderColor],
                            ] as const
                          ).map(([label, hex]) =>
                            hex ? (
                              <div key={label} className="flex items-center gap-2 p-1.5 rounded-lg border border-[#1E335E]">
                                <span className="w-5 h-5 rounded-md border border-white/20 shrink-0" style={{ backgroundColor: hex }} />
                                <div className="min-w-0">
                                  <div className="text-[10px] text-slate-400">{label}</div>
                                  <div className="font-mono-num text-[10px] text-white truncate">{hex}</div>
                                </div>
                              </div>
                            ) : null
                          )}
                        </div>
                        {extractedTheme && (
                          <button
                            type="button"
                            disabled={themePublishing}
                            onClick={async () => {
                              setThemePublishing(true);
                              try {
                                const r = await fetch('/api/admin/theme/publish', {
                                  method: 'POST',
                                  headers: adminHeaders(true),
                                  body: JSON.stringify({ themeTokens: extractedTheme }),
                                });
                                if (r.ok) {
                                  const d = await r.json();
                                  if (d.remoteConfig) setRemoteConfig(d.remoteConfig);
                                  notify('ok', 'Extracted theme published globally across the app!');
                                  await onAppSettingsUpdated?.();
                                }
                              } finally {
                                setThemePublishing(false);
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                          >
                            {themePublishing ? 'Publishing...' : 'Publish Theme Globally'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <h3 className="text-sm font-bold text-white">Live Remote Preview</h3>
                  <div
                    className="p-5 rounded-2xl border border-[#1E335E] space-y-4"
                    style={{ backgroundColor: remoteConfig.branding.splashBgColor }}
                  >
                    <div className="flex items-center gap-3">
                      {remoteConfig.branding.logoUrl ? (
                        <img
                          src={remoteConfig.branding.logoUrl}
                          alt="Preview Logo"
                          className="w-10 h-10 rounded-xl object-contain bg-black/40"
                        />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-black"
                          style={{ backgroundColor: remoteConfig.branding.primaryColor }}
                        >
                          ER
                        </div>
                      )}
                      <div>
                        <div className="text-base font-extrabold text-white">
                          {remoteConfig.branding.appName}
                        </div>
                        <div className="text-[11px] text-slate-300">{remoteConfig.branding.tagline}</div>
                      </div>
                    </div>
                    {remoteConfig.homeAnnouncementBanner.enabled && remoteConfig.homeAnnouncementBanner.text && (
                      <div
                        className="p-2.5 rounded-lg text-[11px] font-semibold text-black"
                        style={{ backgroundColor: remoteConfig.branding.primaryColor }}
                      >
                        {remoteConfig.homeAnnouncementBanner.text}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Remote branding updates apply immediately to active web &amp; PWA users without a new APK.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {settingsSubTab === 'config' && remoteConfig && (
              <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-5 text-xs">
                <h2 className="text-sm font-bold text-white">
                  Home Banner, Maintenance Mode, Feature Flags &amp; APK Updates
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-2.5">
                    <label className="flex items-center justify-between font-bold text-white">
                      <span>Home Announcement Banner</span>
                      <input
                        type="checkbox"
                        checked={remoteConfig.homeAnnouncementBanner.enabled}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            homeAnnouncementBanner: {
                              ...remoteConfig.homeAnnouncementBanner,
                              enabled: e.target.checked,
                            },
                          })
                        }
                      />
                    </label>
                    <input
                      type="text"
                      value={remoteConfig.homeAnnouncementBanner.text}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          homeAnnouncementBanner: {
                            ...remoteConfig.homeAnnouncementBanner,
                            text: e.target.value,
                          },
                        })
                      }
                      placeholder="Banner text shown at top of Home Dashboard"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-2.5">
                    <label className="flex items-center justify-between font-bold text-white">
                      <span>Maintenance Mode Gate</span>
                      <input
                        type="checkbox"
                        checked={remoteConfig.maintenanceMode.enabled}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            maintenanceMode: {
                              ...remoteConfig.maintenanceMode,
                              enabled: e.target.checked,
                            },
                          })
                        }
                      />
                    </label>
                    <input
                      type="text"
                      value={remoteConfig.maintenanceMode.message}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          maintenanceMode: {
                            ...remoteConfig.maintenanceMode,
                            message: e.target.value,
                          },
                        })
                      }
                      placeholder="Maintenance notice displayed to students"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                    />
                  </div>
                </div>

                {/* App Update & Native APK Flag */}
                <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-white">App Update Message &amp; APK Requirement Flag</span>
                    {remoteConfig.appUpdate.newApkRequired && (
                      <span className="px-2.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
                        New APK Update Required
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={remoteConfig.appUpdate.message}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          appUpdate: { ...remoteConfig.appUpdate, message: e.target.value },
                        })
                      }
                      placeholder="Update message (e.g. Version 2.6 adds offline mock sync)"
                      className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                    />
                    <input
                      type="text"
                      value={remoteConfig.appUpdate.minApkVersion}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          appUpdate: { ...remoteConfig.appUpdate, minApkVersion: e.target.value },
                        })
                      }
                      placeholder="Min Version (2.5.0)"
                      className="min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remoteConfig.appUpdate.newApkRequired}
                      onChange={(e) =>
                        setRemoteConfig({
                          ...remoteConfig,
                          appUpdate: { ...remoteConfig.appUpdate, newApkRequired: e.target.checked },
                        })
                      }
                    />
                    <span>Flag change as &ldquo;New APK Update Required&rdquo; for installed native builds</span>
                  </label>
                </div>

                {/* Feature Flags */}
                <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-3">
                  <div className="font-bold text-white">Feature Enable / Disable Controls</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(
                      [
                        ['aiDostEnabled', 'VEDA AI Tutor'],
                        ['currentAffairsEnabled', 'Live Current Affairs'],
                        ['rankingsEnabled', 'Live Rankings & Badges'],
                        ['dailyTestsEnabled', 'Daily 20Q & Daily Mocks'],
                        ['pyqsEnabled', 'Previous Year Papers'],
                        ['subscriptionsEnabled', 'Subscriptions Store'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={remoteConfig.featureFlags[key]}
                          onChange={(e) =>
                            setRemoteConfig({
                              ...remoteConfig,
                              featureFlags: { ...remoteConfig.featureFlags, [key]: e.target.checked },
                            })
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={remoteConfig.featureFlags.promotionalBannersEnabled === true}
                        onChange={(e) =>
                          setRemoteConfig({
                            ...remoteConfig,
                            featureFlags: {
                              ...remoteConfig.featureFlags,
                              promotionalBannersEnabled: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>Promotional Banners &amp; Home Ads</span>
                    </label>
                  </div>
                  {popupConfig && (
                    <div className="pt-2 border-t border-[#1E335E] flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={popupConfig.enabled}
                          onChange={(e) =>
                            setPopupConfig({ ...popupConfig, enabled: e.target.checked })
                          }
                        />
                        <span>Startup Promotional Popup Modal (Off by default)</span>
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch('/api/admin/settings', {
                            method: 'PUT',
                            headers: adminHeaders(true),
                            body: JSON.stringify({ popupConfig }),
                          });
                          if (r.ok) {
                            notify('ok', `Startup promotional popup ${popupConfig.enabled ? 'enabled' : 'disabled'}.`);
                            await onAppSettingsUpdated?.();
                          }
                        }}
                        className="min-h-[32px] px-3 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-bold cursor-pointer"
                      >
                        Save Popup Setting
                      </button>
                    </div>
                  )}
                </div>

                {/* Leaderboard Baseline & Ranking Settings */}
                <div className="p-4 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-white">
                      <Trophy className="w-4 h-4 text-[#2563EB]" />
                      <span>Leaderboard Baseline &amp; Ranking Rules</span>
                    </div>
                    <span className="text-[11px] font-mono-num text-[#38BDF8]">
                      Sort Order: Score → Accuracy → Avg Time
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Initial Leaderboard Baseline Aspirant Pool
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000000}
                        value={lbSettings.initialBaselineCount}
                        onChange={(e) =>
                          setLbSettings({
                            ...lbSettings,
                            initialBaselineCount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[38px] px-3 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div className="flex flex-col gap-2 pt-3 sm:pt-5">
                      <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lbSettings.includeBaselineInDisplay}
                          onChange={(e) =>
                            setLbSettings({ ...lbSettings, includeBaselineInDisplay: e.target.checked })
                          }
                        />
                        <span>Include baseline pool in displayed participant counts &amp; percentiles</span>
                      </label>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch('/api/admin/leaderboard-settings', {
                        method: 'PUT',
                        headers: adminHeaders(true),
                        body: JSON.stringify(lbSettings),
                      });
                      if (r.ok) {
                        notify(
                          'ok',
                          `Leaderboard baseline saved (${lbSettings.initialBaselineCount.toLocaleString()}).`
                        );
                        await onAppSettingsUpdated?.();
                      } else {
                        notify('err', 'Failed to update leaderboard settings.');
                      }
                    }}
                    className="min-h-[36px] px-4 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-bold cursor-pointer"
                  >
                    Save Leaderboard Baseline
                  </button>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/remote-config', {
                      method: 'PUT',
                      headers: adminHeaders(true),
                      body: JSON.stringify(remoteConfig),
                    });
                    if (res.ok) {
                      notify('ok', 'Remote app configuration updated live.');
                      await onAppSettingsUpdated?.();
                    }
                  }}
                  className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  Publish Remote Configuration
                </button>
              </div>
            )}

            {settingsSubTab === 'languages' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                <div className="lg:col-span-6 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
                  <h2 className="text-sm font-bold text-white">Manage Languages ({languages.length})</h2>
                  <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
                    {languages.map((l) => (
                      <div key={l.code} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-white">
                            {l.nativeName} ({l.englishName})
                            {l.isDefault && <span className="ml-2 text-[#38BDF8] text-[10px]">DEFAULT</span>}
                          </div>
                          <div className="font-mono-num text-slate-400">Code: {l.code}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/languages/${encodeURIComponent(l.code)}`, {
                                method: 'PUT',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ isDefault: true, enabled: true }),
                              });
                              notify('ok', `${l.englishName} set as default language.`);
                              void loadAppSettingsAndLanguages();
                              await onAppSettingsUpdated?.();
                            }}
                            className="px-2.5 py-1 rounded border border-[#1E335E] text-slate-200 cursor-pointer"
                          >
                            Set Default
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/languages/${encodeURIComponent(l.code)}`, {
                                method: 'PUT',
                                headers: adminHeaders(true),
                                body: JSON.stringify({ enabled: !l.enabled }),
                              });
                              void loadAppSettingsAndLanguages();
                              await onAppSettingsUpdated?.();
                            }}
                            className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                              l.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {l.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add New Language */}
                  <div className="pt-2 border-t border-[#1E335E] space-y-2">
                    <div className="font-bold text-white">Add New Language Pack</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newLangForm.code}
                        onChange={(e) => setNewLangForm({ ...newLangForm, code: e.target.value })}
                        placeholder="ISO Code (e.g. mr, te)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={newLangForm.shortCode}
                        onChange={(e) => setNewLangForm({ ...newLangForm, shortCode: e.target.value })}
                        placeholder="Badge (e.g. मराठी)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={newLangForm.nativeName}
                        onChange={(e) => setNewLangForm({ ...newLangForm, nativeName: e.target.value })}
                        placeholder="Native Name (मराठी)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                      <input
                        type="text"
                        value={newLangForm.englishName}
                        onChange={(e) => setNewLangForm({ ...newLangForm, englishName: e.target.value })}
                        placeholder="English Name (Marathi)"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/languages', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify(newLangForm),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (!r.ok) {
                          notify('err', d.error || 'Failed to add language.');
                          return;
                        }
                        notify('ok', 'Language added.');
                        setNewLangForm({ code: '', nativeName: '', englishName: '', shortCode: '', sampleGreeting: '' });
                        void loadAppSettingsAndLanguages();
                        await onAppSettingsUpdated?.();
                      }}
                      className="px-4 py-2 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Add Language
                    </button>
                  </div>
                </div>

                {/* Edit Translations */}
                <div className="lg:col-span-6 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Edit Remote Translation Overrides</h3>
                    <select
                      value={editingTranslationsLang}
                      onChange={(e) => {
                        const code = e.target.value;
                        setEditingTranslationsLang(code);
                        const match = languages.find((l) => l.code === code);
                        setTranslationsDraft(JSON.stringify(match?.translations || {}, null, 2));
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                    >
                      {languages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.englishName} ({l.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-slate-400">
                    Override any UI translation key (e.g. <code className="text-[#38BDF8]">welcomeTitle</code>,{' '}
                    <code className="text-[#38BDF8]">tagline</code>, <code className="text-[#38BDF8]">navMocks</code>) as JSON:
                  </p>
                  <textarea
                    rows={10}
                    value={translationsDraft}
                    onChange={(e) => setTranslationsDraft(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const parsed = JSON.parse(translationsDraft);
                        const r = await fetch(`/api/admin/languages/${encodeURIComponent(editingTranslationsLang)}`, {
                          method: 'PUT',
                          headers: adminHeaders(true),
                          body: JSON.stringify({ translations: parsed }),
                        });
                        if (r.ok) {
                          notify('ok', 'Translation overrides saved live.');
                          void loadAppSettingsAndLanguages();
                          await onAppSettingsUpdated?.();
                        }
                      } catch {
                        notify('err', 'Invalid JSON object for translations.');
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                  >
                    Save Translation Overrides
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================== 9. SECURITY, PASSWORDS & AUDIT LOG ======================== */}
        {activeTab === 'security' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Rotate Step 1 & Step 2 Passwords */}
              <div className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#38BDF8]" />
                  <span>Change Two-Step Admin Passwords</span>
                </h2>
                <input
                  type="password"
                  value={pwForm.currentStep1}
                  onChange={(e) => setPwForm({ ...pwForm, currentStep1: e.target.value })}
                  placeholder="Current Step 1 Password"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <input
                  type="password"
                  value={pwForm.currentStep2}
                  onChange={(e) => setPwForm({ ...pwForm, currentStep2: e.target.value })}
                  placeholder="Current Step 2 Password"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <input
                  type="password"
                  value={pwForm.newStep1}
                  onChange={(e) => setPwForm({ ...pwForm, newStep1: e.target.value })}
                  placeholder="New Step 1 Password (leave blank to keep)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <input
                  type="password"
                  value={pwForm.newStep2}
                  onChange={(e) => setPwForm({ ...pwForm, newStep2: e.target.value })}
                  placeholder="New Step 2 Password (leave blank to keep)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    askConfirm(
                      'Update Developer Passwords',
                      'This updates your hashed Step 1 / Step 2 developer credentials on the server immediately.',
                      'Update Passwords',
                      async () => {
                        const r = await fetch('/api/admin/security/change-passwords', {
                          method: 'POST',
                          headers: adminHeaders(true),
                          body: JSON.stringify(pwForm),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (!r.ok) {
                          notify('err', d.error || 'Failed to update passwords.');
                          return;
                        }
                        notify('ok', 'Two-step developer passwords updated & hashed securely.');
                        setPwForm({ currentStep1: '', currentStep2: '', newStep1: '', newStep2: '' });
                        void loadSecurityAndAudit();
                      }
                    )
                  }
                  className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  Save New Passwords
                </button>
              </div>

              {/* Config Rollback History */}
              <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-[#38BDF8]" />
                  <span>Configuration Snapshots &amp; Rollback ({configHistory.length})</span>
                </h3>
                <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-72 overflow-y-auto">
                  {configHistory.length === 0 ? (
                    <div className="p-5 text-center text-slate-400">
                      Snapshots are captured automatically whenever you edit branding, plans, or languages.
                    </div>
                  ) : (
                    configHistory.map((snap) => (
                      <div key={snap.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-white">{snap.summary}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">
                            {snap.configKey} · {formatDateTime(snap.createdAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm(
                              'Rollback Configuration',
                              `Restore "${snap.summary}" from ${formatDateTime(snap.createdAt)}?`,
                              'Rollback Now',
                              async () => {
                                const r = await fetch(`/api/admin/config-history/${encodeURIComponent(snap.id)}/rollback`, {
                                  method: 'POST',
                                  headers: adminHeaders(),
                                });
                                if (r.ok) {
                                  notify('ok', 'Configuration rolled back.');
                                  void loadSecurityAndAudit();
                                  await onAppSettingsUpdated?.();
                                }
                              }
                            )
                          }
                          className="px-3 py-1 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-semibold cursor-pointer"
                        >
                          Rollback
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Admin Audit Log */}
            <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">Security &amp; Admin Audit Log ({auditLogs.length})</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    placeholder="Filter by action..."
                    className="min-h-[34px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void loadSecurityAndAudit()}
                    className="min-h-[34px] px-3 rounded-lg bg-[#2563EB] text-white font-semibold cursor-pointer"
                  >
                    Filter
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#1E335E] bg-[#060D1E]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1E335E] text-slate-400">
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-3">IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E335E]/60">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-3 font-mono-num text-slate-300">{formatDateTime(log.createdAt)}</td>
                        <td className="py-2 px-3 font-mono-num font-bold text-[#38BDF8]">{log.action}</td>
                        <td className="py-2 px-3 font-mono-num text-slate-300">
                          {log.targetType ? `${log.targetType}:${log.targetId || ''}` : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono-num text-slate-400">{log.ipAddress || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================== 10. VINOD AI DEVELOPER ASSISTANT ======================== */}
        {activeTab === 'vinod_ai' && (
          <VinodAiAdminPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 10B. DEVELOPER API & GATEWAY CONTROL CENTER ======================== */}
        {activeTab === 'integrations' && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Developer API &amp; Payment Gateway Control Center
                </h2>
                <p className="text-slate-400">
                  Manage AI runtime model/budgets, Firebase config, Razorpay Keys &amp; Webhook secrets, and automated RSS schedulers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadIntegrationsState()}
                className="px-3.5 py-2 rounded-xl border border-[#1E335E] bg-[#0B1630] text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Status</span>
              </button>
            </div>

            {integrationTestResult && (
              <div
                className={`p-3 rounded-xl border font-semibold ${
                  integrationTestResult.ok
                    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/12 border-rose-500/40 text-rose-300'
                }`}
              >
                [{integrationTestResult.category.toUpperCase()}] {integrationTestResult.message}
              </div>
            )}

            {integrations && (() => {
              const renderVerificationBadge = (
                category: 'ai' | 'payment' | 'firebase' | 'youtube' | 'email',
                configuredNow: boolean
              ) => {
                const check = integrations.verifiedChecks?.[category];
                if (check?.ok) {
                  return (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                      ACTIVE · VERIFIED
                    </span>
                  );
                }
                if (configuredNow) {
                  return (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300">
                      CONFIGURED · UNVERIFIED
                    </span>
                  );
                }
                return (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 border border-rose-500/40 text-rose-300">
                    NOT CONFIGURED
                  </span>
                );
              };

              return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. AI Configuration (Server Env Managed Key — never expose raw key input) */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">AI Runtime &amp; Speed Settings</h3>
                    {renderVerificationBadge('ai', integrations.aiConfig.geminiEnvConfigured)}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Gemini credentials are secured via server environment configuration and never edited in browser forms.
                  </p>
                  {integrations.verifiedChecks?.ai?.message && (
                    <div className="text-[11px] font-mono-num text-slate-300 bg-[#060D1E] px-2.5 py-1.5 rounded-lg border border-[#1E335E]">
                      {integrations.verifiedChecks.ai.message}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400">Fast Streaming Model</label>
                      <select
                        value={integrations.aiConfig.modelName}
                        onChange={(e) =>
                          setIntegrations({
                            ...integrations,
                            aiConfig: { ...integrations.aiConfig, modelName: e.target.value },
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      >
                        <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                        <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Thinking Level</label>
                      <select
                        value={integrations.aiConfig.thinkingLevel}
                        onChange={(e) =>
                          setIntegrations({
                            ...integrations,
                            aiConfig: {
                              ...integrations.aiConfig,
                              thinkingLevel: e.target.value === 'LOW' ? 'LOW' : 'MINIMAL',
                            },
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                      >
                        <option value="MINIMAL">MINIMAL (Lowest Latency)</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Daily Token Cap</label>
                      <input
                        type="number"
                        value={integrations.aiConfig.dailyTokenCap}
                        onChange={(e) =>
                          setIntegrations({
                            ...integrations,
                            aiConfig: { ...integrations.aiConfig, dailyTokenCap: Number(e.target.value) },
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Daily USD Budget</label>
                      <input
                        type="number"
                        step="0.25"
                        value={integrations.aiConfig.dailyUsdBudget}
                        onChange={(e) =>
                          setIntegrations({
                            ...integrations,
                            aiConfig: { ...integrations.aiConfig, dailyUsdBudget: Number(e.target.value) },
                          })
                        }
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={integrations.aiConfig.cacheEnabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          aiConfig: { ...integrations.aiConfig, cacheEnabled: e.target.checked },
                        })
                      }
                    />
                    <span>Enable In-Memory LRU Response Caching</span>
                  </label>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={integrationsSaving}
                      onClick={async () => {
                        setIntegrationsSaving(true);
                        try {
                          const r = await fetch('/api/admin/integrations/ai', {
                            method: 'PUT',
                            headers: adminHeaders(true),
                            body: JSON.stringify(integrations.aiConfig),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.integrations) setIntegrations(d.integrations);
                            notify('ok', 'AI runtime settings saved.');
                          }
                        } finally {
                          setIntegrationsSaving(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save AI Config
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/test/ai', {
                          method: 'POST',
                          headers: adminHeaders(),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (d.integrations) setIntegrations(d.integrations);
                        else void loadIntegrationsState();
                        setIntegrationTestResult({
                          category: 'ai',
                          ok: Boolean(d.ok),
                          message: d.message || 'Test completed.',
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                    >
                      Test Live
                    </button>
                  </div>
                </div>

                {/* 2. Razorpay Payment Gateway */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Razorpay Gateway &amp; Webhooks</h3>
                    {renderVerificationBadge('payment', integrations.paymentConfig.configured)}
                  </div>
                  {integrations.verifiedChecks?.payment?.message && (
                    <div className="text-[11px] font-mono-num text-slate-300 bg-[#060D1E] px-2.5 py-1.5 rounded-lg border border-[#1E335E]">
                      {integrations.verifiedChecks.payment.message}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400">Razorpay Key ID</label>
                      <input
                        type="text"
                        value={paySecretsDraft.keyId}
                        onChange={(e) => setPaySecretsDraft({ ...paySecretsDraft, keyId: e.target.value })}
                        placeholder="rzp_live_..."
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Merchant UPI ID</label>
                      <input
                        type="text"
                        value={paySecretsDraft.merchantUpiId}
                        onChange={(e) => setPaySecretsDraft({ ...paySecretsDraft, merchantUpiId: e.target.value })}
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">
                        Key Secret ({integrations.paymentConfig.keySecretMasked || 'not set'})
                      </label>
                      <input
                        type="password"
                        value={paySecretsDraft.keySecret}
                        onChange={(e) => setPaySecretsDraft({ ...paySecretsDraft, keySecret: e.target.value })}
                        placeholder="Leave blank to keep stored secret"
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">
                        Webhook Secret ({integrations.paymentConfig.webhookSecretMasked || 'not set'})
                      </label>
                      <input
                        type="password"
                        value={paySecretsDraft.webhookSecret}
                        onChange={(e) => setPaySecretsDraft({ ...paySecretsDraft, webhookSecret: e.target.value })}
                        placeholder="Leave blank to keep stored secret"
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={integrationsSaving}
                      onClick={async () => {
                        setIntegrationsSaving(true);
                        try {
                          const r = await fetch('/api/admin/integrations/payment', {
                            method: 'PUT',
                            headers: adminHeaders(true),
                            body: JSON.stringify(paySecretsDraft),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.integrations) setIntegrations(d.integrations);
                            setPaySecretsDraft((p) => ({ ...p, keySecret: '', webhookSecret: '' }));
                            notify('ok', 'Razorpay credentials encrypted & saved. Run Test Razorpay Live to verify.');
                          }
                        } finally {
                          setIntegrationsSaving(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save Payment Gateway
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/test/payment', {
                          method: 'POST',
                          headers: adminHeaders(),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (d.integrations) setIntegrations(d.integrations);
                        else void loadIntegrationsState();
                        setIntegrationTestResult({
                          category: 'payment',
                          ok: Boolean(d.ok),
                          message: d.message || 'Test completed.',
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                    >
                      Test Razorpay Live
                    </button>
                  </div>
                </div>

                {/* 3. Firebase Configuration */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">Firebase Auth &amp; Cloud Sync</h3>
                    {renderVerificationBadge('firebase', integrations.firebaseConfig.configured)}
                  </div>
                  {integrations.verifiedChecks?.firebase?.message && (
                    <div className="text-[11px] font-mono-num text-slate-300 bg-[#060D1E] px-2.5 py-1.5 rounded-lg border border-[#1E335E]">
                      {integrations.verifiedChecks.firebase.message}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={fbSecretsDraft.projectId}
                      onChange={(e) => setFbSecretsDraft({ ...fbSecretsDraft, projectId: e.target.value })}
                      placeholder="Project ID"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="text"
                      value={fbSecretsDraft.authDomain}
                      onChange={(e) => setFbSecretsDraft({ ...fbSecretsDraft, authDomain: e.target.value })}
                      placeholder="Auth Domain"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="text"
                      value={fbSecretsDraft.appId}
                      onChange={(e) => setFbSecretsDraft({ ...fbSecretsDraft, appId: e.target.value })}
                      placeholder="Firebase App ID"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                    <input
                      type="password"
                      value={fbSecretsDraft.apiKey}
                      onChange={(e) => setFbSecretsDraft({ ...fbSecretsDraft, apiKey: e.target.value })}
                      placeholder={`Web API Key (${integrations.firebaseConfig.apiKeyMasked || 'optional override'})`}
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/firebase', {
                          method: 'PUT',
                          headers: adminHeaders(true),
                          body: JSON.stringify(fbSecretsDraft),
                        });
                        if (r.ok) {
                          const d = await r.json();
                          if (d.integrations) setIntegrations(d.integrations);
                          setFbSecretsDraft((f) => ({ ...f, apiKey: '' }));
                          notify('ok', 'Firebase integration saved.');
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save Firebase
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/test/firebase', {
                          method: 'POST',
                          headers: adminHeaders(),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (d.integrations) setIntegrations(d.integrations);
                        else void loadIntegrationsState();
                        setIntegrationTestResult({
                          category: 'firebase',
                          ok: Boolean(d.ok),
                          message: d.message || 'Checked.',
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                    >
                      Test Firebase
                    </button>
                  </div>
                </div>

                {/* 4. YouTube Data API v3 (Courses & Live Streams Verification) */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-[#38BDF8]" />
                      <span>YouTube Data API v3</span>
                    </h3>
                    {renderVerificationBadge('youtube', Boolean(integrations.youtubeConfig?.configured))}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Used to validate Free Course playlists, teacher video availability &amp; live class embed status.
                  </p>
                  {integrations.verifiedChecks?.youtube?.message && (
                    <div className="text-[11px] font-mono-num text-slate-300 bg-[#060D1E] px-2.5 py-1.5 rounded-lg border border-[#1E335E]">
                      {integrations.verifiedChecks.youtube.message}
                    </div>
                  )}
                  <div className="space-y-2">
                    <label className="text-[10px] text-slate-400">
                      YouTube API Key ({integrations.youtubeConfig?.apiKeyMasked || 'not set'})
                    </label>
                    <input
                      type="password"
                      value={ytDraft.apiKey}
                      onChange={(e) => setYtDraft({ ...ytDraft, apiKey: e.target.value })}
                      placeholder="AIza... (Leave blank to keep stored key)"
                      className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={integrationsSaving}
                      onClick={async () => {
                        setIntegrationsSaving(true);
                        try {
                          const r = await fetch('/api/admin/integrations/youtube', {
                            method: 'PUT',
                            headers: adminHeaders(true),
                            body: JSON.stringify(ytDraft),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.integrations) setIntegrations(d.integrations);
                            setYtDraft((y) => ({ ...y, apiKey: '' }));
                            notify('ok', 'YouTube Data API credentials saved. Run Test YouTube Live to verify.');
                          }
                        } finally {
                          setIntegrationsSaving(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save YouTube Key
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/test/youtube', {
                          method: 'POST',
                          headers: adminHeaders(),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (d.integrations) setIntegrations(d.integrations);
                        else void loadIntegrationsState();
                        setIntegrationTestResult({
                          category: 'youtube',
                          ok: Boolean(d.ok),
                          message: d.message || 'Checked.',
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                    >
                      Test YouTube Live
                    </button>
                  </div>
                </div>

                {/* 5. Email OTP Delivery (Resend & SMTP / Gmail) & Webhooks */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-[#38BDF8]" />
                      <span>
                        Email OTP Delivery ({(integrations.otherConfig.emailProviderActive || 'none').toUpperCase()})
                      </span>
                    </h3>
                    {renderVerificationBadge(
                      'email',
                      Boolean(
                        integrations.otherConfig.resendConfigured ||
                          integrations.otherConfig.smtpConfigured
                      )
                    )}
                  </div>
                  {integrations.verifiedChecks?.email?.message && (
                    <div className="text-[11px] font-mono-num text-slate-300 bg-[#060D1E] px-2.5 py-1.5 rounded-lg border border-[#1E335E]">
                      {integrations.verifiedChecks.email.message}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400">
                        Resend API Key ({integrations.otherConfig.resendKeyMasked || 'not set'})
                      </label>
                      <input
                        type="password"
                        value={emailDraft.resendApiKey}
                        onChange={(e) => setEmailDraft({ ...emailDraft, resendApiKey: e.target.value })}
                        placeholder="re_... (blank keeps stored)"
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Resend Sender From Email</label>
                      <input
                        type="text"
                        value={emailDraft.resendFromEmail}
                        onChange={(e) => setEmailDraft({ ...emailDraft, resendFromEmail: e.target.value })}
                        className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                  </div>

                  {/* SMTP / Gmail Fallback Configuration */}
                  <div className="p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-200">
                        SMTP / Gmail Relay (Optional Fallback)
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          integrations.otherConfig.smtpConfigured ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {integrations.otherConfig.smtpConfigured ? 'SMTP CONFIGURED' : 'NOT SET'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={emailDraft.smtpHost}
                        onChange={(e) => setEmailDraft({ ...emailDraft, smtpHost: e.target.value })}
                        placeholder="SMTP Host (smtp.gmail.com)"
                        className="sm:col-span-2 min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                      <input
                        type="number"
                        min={1}
                        max={65535}
                        value={emailDraft.smtpPort}
                        onChange={(e) =>
                          setEmailDraft({ ...emailDraft, smtpPort: Number(e.target.value) || 587 })
                        }
                        placeholder="Port (587)"
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={emailDraft.smtpUser}
                        onChange={(e) => setEmailDraft({ ...emailDraft, smtpUser: e.target.value })}
                        placeholder="SMTP Username / Gmail"
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                      <input
                        type="password"
                        value={emailDraft.smtpPass}
                        onChange={(e) => setEmailDraft({ ...emailDraft, smtpPass: e.target.value })}
                        placeholder={`App Password (${integrations.otherConfig.smtpPassMasked || 'not set'})`}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={emailDraft.smtpFromEmail}
                        onChange={(e) => setEmailDraft({ ...emailDraft, smtpFromEmail: e.target.value })}
                        placeholder="SMTP From Email"
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={emailDraft.smtpSecure}
                        onChange={(e) => setEmailDraft({ ...emailDraft, smtpSecure: e.target.checked })}
                      />
                      <span>Use SSL/TLS (Port 465)</span>
                    </label>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400">Custom Notification Webhook URL</label>
                    <input
                      type="url"
                      value={emailDraft.customNotificationWebhookUrl}
                      onChange={(e) =>
                        setEmailDraft({ ...emailDraft, customNotificationWebhookUrl: e.target.value })
                      }
                      placeholder="https://hooks.example.com/examratio"
                      className="w-full min-h-[36px] px-2.5 mt-1 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={integrationsSaving}
                      onClick={async () => {
                        setIntegrationsSaving(true);
                        try {
                          const r = await fetch('/api/admin/integrations/email', {
                            method: 'PUT',
                            headers: adminHeaders(true),
                            body: JSON.stringify(emailDraft),
                          });
                          if (r.ok) {
                            const d = await r.json();
                            if (d.integrations) setIntegrations(d.integrations);
                            setEmailDraft((em) => ({ ...em, resendApiKey: '', smtpPass: '' }));
                            notify('ok', 'Email (Resend/SMTP) & webhook settings saved.');
                            void loadIntegrationsState();
                          }
                        } finally {
                          setIntegrationsSaving(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save Email Config
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/test/email', {
                          method: 'POST',
                          headers: adminHeaders(),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (d.integrations) setIntegrations(d.integrations);
                        else void loadIntegrationsState();
                        setIntegrationTestResult({
                          category: 'email',
                          ok: Boolean(d.ok),
                          message: d.message || 'Checked.',
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl border border-[#38BDF8]/40 text-[#38BDF8] font-semibold cursor-pointer"
                    >
                      Test Email Service Live
                    </button>
                  </div>
                </div>

                {/* 6. Automation Schedulers */}
                <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                  <h3 className="text-sm font-bold text-white">Automation Schedulers</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        ['dailyMockAutoEnabled', 'Daily AI Mock Generator'],
                        ['caAutoEnabled', 'Current Affairs RSS Auto'],
                        ['govtJobsAutoEnabled', 'Govt Jobs Live RSS Scanner'],
                        ['yearlyPyqAuditEnabled', 'Yearly PYQ Audit Check'],
                      ] as const
                    ).map(([k, label]) => (
                      <label
                        key={k}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-slate-200 cursor-pointer"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={integrations.automationConfig[k]}
                          onChange={(e) =>
                            setIntegrations({
                              ...integrations,
                              automationConfig: {
                                ...integrations.automationConfig,
                                [k]: e.target.checked,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch('/api/admin/integrations/automation', {
                          method: 'PUT',
                          headers: adminHeaders(true),
                          body: JSON.stringify(integrations.automationConfig),
                        });
                        if (r.ok) {
                          notify('ok', 'Automation schedules updated.');
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                    >
                      Save Schedulers
                    </button>
                  </div>
                </div>

                {/* 7. Multi-Account / Multi-Device Import & Portability Diagnostics */}
                {portabilityStatus && (
                  <div className="lg:col-span-2 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Globe className="w-4 h-4 text-[#38BDF8]" />
                          <span>Multi-Account Import &amp; Environment Portability Diagnostics</span>
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Prevents &quot;Contact owner&quot; OAuth/Firebase lock-in when importing into another Google / AI Studio account. Full steps documented in{' '}
                          <span className="font-mono-num text-[#38BDF8]">
                            {portabilityStatus.environment.guideFile}
                          </span>
                          .
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          portabilityStatus.environment.firebaseUsingEnvOverride
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#2563EB]/20 border-[#38BDF8]/40 text-[#38BDF8]'
                        }`}
                      >
                        {portabilityStatus.environment.firebaseUsingEnvOverride
                          ? 'ENV OVERRIDE ACTIVE'
                          : 'BUNDLED CONFIG ACTIVE'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                        <div className="text-[10px] text-slate-400">Firebase Project</div>
                        <div className="font-mono-num font-bold text-white truncate">
                          {portabilityStatus.environment.activeFirebaseProjectId || 'Unset'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                        <div className="text-[10px] text-slate-400">OAuth Client</div>
                        <div className="font-mono-num font-bold text-white truncate">
                          {portabilityStatus.environment.googleOAuthClientConfigured
                            ? portabilityStatus.environment.googleOAuthClientId
                            : 'Firebase Default'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                        <div className="text-[10px] text-slate-400">Active Origin</div>
                        <div className="font-mono-num font-bold text-white truncate">
                          {portabilityStatus.environment.appOrigin}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E]">
                        <div className="text-[10px] text-slate-400">Email / Gemini / Razorpay</div>
                        <div className="font-mono-num font-bold text-white truncate">
                          {portabilityStatus.environment.emailProvider.toUpperCase()} ·{' '}
                          {portabilityStatus.environment.geminiConfigured ? 'AI OK' : 'No AI'} ·{' '}
                          {portabilityStatus.environment.razorpayConfigured ? 'RZP OK' : 'No RZP'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {portabilityStatus.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className="p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] flex items-start gap-2.5"
                        >
                          {chk.ok ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-white">{chk.label}</div>
                            <div className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                              {chk.detail}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              );
            })()}
          </div>
        )}

        {/* ======================== 10C. ALL-INDIA GOVT JOBS & AUTO 400P BOOK PROVISIONING ======================== */}
        {activeTab === 'govt_jobs' && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  All-India Govt Jobs RSS Scanner &amp; 12-Section Notification Manager
                </h2>
                <p className="text-slate-400">
                  Publish/edit Central &amp; State Govt Jobs with honest status badges, scan official RSS feeds, or generate an Exam Pattern + &gt;=400-page Book.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setJobForm({
                      id: '',
                      title: '',
                      department: '',
                      postName: '',
                      category: 'Central',
                      stateName: '',
                      statusBadge: 'Active',
                      updateType: 'new_vacancy',
                      imageUrl: '',
                      vacanciesCount: '',
                      startDate: '',
                      lastDate: '',
                      feePaymentDeadline: '',
                      admitCardDate: '',
                      examDate: '',
                      resultDate: '',
                      dateStatuses: {
                        startDate: 'official',
                        lastDate: 'official',
                        examDate: 'expected',
                        admitCardDate: 'not_announced',
                        resultDate: 'not_announced',
                      },
                      officialUrl: 'https://ssc.gov.in/',
                      applyUrl: '',
                      notificationUrl: '',
                      linkedExamCode: '',
                      summary: '',
                      eligibility: '',
                      ageLimit: '',
                      applicationFee: '',
                      selectionProcess: '',
                    });
                    setJobFormOpen((v) => !v);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#38BDF8]/45 bg-[#0B1630] text-[#38BDF8] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{jobFormOpen ? 'Close Form' : 'Add Govt Job'}</span>
                </button>
                <button
                  type="button"
                  disabled={jobsScanning}
                  onClick={async () => {
                    setJobsScanning(true);
                    try {
                      const r = await fetch('/api/admin/govt-jobs/scan', {
                        method: 'POST',
                        headers: adminHeaders(),
                      });
                      const d = await r.json().catch(() => ({}));
                      if (r.ok) {
                        if (Array.isArray(d.jobs)) setAdminGovtJobs(d.jobs);
                        notify('ok', `RSS Scan complete: ${d.added ?? 0} added, ${d.updated ?? 0} checked (${d.checkedFeeds ?? 0} feeds).`);
                      } else {
                        notify('err', d.error || 'RSS scan failed.');
                      }
                    } finally {
                      setJobsScanning(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Rss className="w-3.5 h-3.5" />
                  <span>{jobsScanning ? 'Scanning Feeds...' : 'Scan Live RSS Feeds Now'}</span>
                </button>
              </div>
            </div>

            {jobFormOpen && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!jobForm.title.trim() || !jobForm.department.trim()) return;
                  setJobSaving(true);
                  try {
                    const existingDetails = jobForm.id
                      ? adminGovtJobs.find((j) => j.id === jobForm.id)?.details
                      : undefined;
                    const detailsPayload: Record<string, unknown> = {};
                    if (jobForm.eligibility.trim()) {
                      detailsPayload.eligibility = {
                        qualification: jobForm.eligibility.trim(),
                        nationality: existingDetails?.eligibility?.nationality || 'Indian Citizen',
                        additionalRequirements:
                          existingDetails?.eligibility?.additionalRequirements || 'Refer official notification PDF.',
                      };
                    }
                    if (jobForm.ageLimit.trim()) {
                      detailsPayload.ageLimit = {
                        minimumAge: existingDetails?.ageLimit?.minimumAge || '18 Years',
                        maximumAge: jobForm.ageLimit.trim(),
                        ageRelaxation:
                          existingDetails?.ageLimit?.ageRelaxation || 'SC/ST: 5 Years, OBC: 3 Years, PwBD: 10 Years',
                        referenceDate:
                          existingDetails?.ageLimit?.referenceDate || 'As per official notification',
                      };
                    }
                    if (jobForm.applicationFee.trim()) {
                      detailsPayload.applicationFee = {
                        generalObcEws: jobForm.applicationFee.trim(),
                        scStPwdFemale:
                          existingDetails?.applicationFee?.scStPwdFemale || 'Exempted / Refer official notice',
                        paymentMode:
                          existingDetails?.applicationFee?.paymentMode ||
                          'Online (UPI / Net Banking / Debit-Credit Card)',
                      };
                    }
                    if (jobForm.selectionProcess.trim()) {
                      detailsPayload.selectionProcess = jobForm.selectionProcess
                        .split(/\s*(?:->|→|,|\n)\s*/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                    }
                    const payload = {
                      title: jobForm.title.trim(),
                      department: jobForm.department.trim(),
                      postName: jobForm.postName.trim() || null,
                      category: jobForm.category,
                      stateName: jobForm.category === 'State' ? jobForm.stateName.trim() || null : null,
                      statusBadge: jobForm.statusBadge,
                      updateType: jobForm.updateType,
                      imageUrl: jobForm.imageUrl.trim() || undefined,
                      vacanciesCount: jobForm.vacanciesCount.trim() || null,
                      startDate: jobForm.startDate.trim() || null,
                      lastDate: jobForm.lastDate.trim() || null,
                      feePaymentDeadline: jobForm.feePaymentDeadline.trim() || null,
                      admitCardDate: jobForm.admitCardDate.trim() || null,
                      examDate: jobForm.examDate.trim() || null,
                      resultDate: jobForm.resultDate.trim() || null,
                      dateStatuses: jobForm.dateStatuses,
                      officialUrl: jobForm.officialUrl.trim() || 'https://ssc.gov.in/',
                      applyUrl: jobForm.applyUrl.trim() || null,
                      notificationUrl: jobForm.notificationUrl.trim() || null,
                      linkedExamCode: jobForm.linkedExamCode.trim() || null,
                      summary: jobForm.summary.trim(),
                      details: detailsPayload,
                    };
                    const isEdit = Boolean(jobForm.id);
                    const url = isEdit
                      ? `/api/admin/govt-jobs/${encodeURIComponent(jobForm.id)}`
                      : '/api/admin/govt-jobs';
                    const r = await fetch(url, {
                      method: isEdit ? 'PUT' : 'POST',
                      headers: adminHeaders(true),
                      body: JSON.stringify(payload),
                    });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok) {
                      notify('err', d.error || 'Could not save Govt Job notification.');
                      return;
                    }
                    notify('ok', isEdit ? 'Govt Job updated.' : 'Govt Job notification published.');
                    setJobFormOpen(false);
                    await loadAdminGovtJobs();
                  } finally {
                    setJobSaving(false);
                  }
                }}
                className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    {jobForm.id ? 'Edit Govt Job Notification' : 'Publish New Govt Job Notification'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setJobFormOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                    placeholder="Notification Title (e.g. SSC CGL 2026)"
                    className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    required
                    value={jobForm.department}
                    onChange={(e) => setJobForm({ ...jobForm, department: e.target.value })}
                    placeholder="Department (e.g. SSC, RRB)"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <select
                    value={jobForm.statusBadge}
                    onChange={(e) => setJobForm({ ...jobForm, statusBadge: e.target.value as GovtJobStatusBadge })}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value="Active">Status: Active</option>
                    <option value="Upcoming">Status: Upcoming</option>
                    <option value="Expected">Status: Expected</option>
                    <option value="Closed">Status: Closed (Previous)</option>
                  </select>
                  <select
                    value={jobForm.updateType}
                    onChange={(e) => setJobForm({ ...jobForm, updateType: e.target.value as GovtJobUpdateType })}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value="new_vacancy">Type: New Vacancy</option>
                    <option value="admit_card">Type: Admit Card</option>
                    <option value="result">Type: Result</option>
                    <option value="date_extended">Type: Date Extended</option>
                    <option value="corrigendum">Type: Corrigendum</option>
                  </select>
                  <select
                    value={jobForm.category}
                    onChange={(e) => setJobForm({ ...jobForm, category: e.target.value as GovtJobCategory })}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  >
                    <option value="Central">Central Govt</option>
                    <option value="State">State Govt</option>
                  </select>
                  <input
                    type="text"
                    value={jobForm.stateName}
                    onChange={(e) => setJobForm({ ...jobForm, stateName: e.target.value })}
                    placeholder="State (if State Govt)"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.vacanciesCount}
                    onChange={(e) => setJobForm({ ...jobForm, vacanciesCount: e.target.value })}
                    placeholder="Vacancies (e.g. 14,500 Posts)"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.linkedExamCode}
                    onChange={(e) => setJobForm({ ...jobForm, linkedExamCode: e.target.value })}
                    placeholder="Linked Exam Code (e.g. SSC_CGL)"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                  />
                  <input
                    type="text"
                    value={jobForm.postName}
                    onChange={(e) => setJobForm({ ...jobForm, postName: e.target.value })}
                    placeholder="Post Name (e.g. ASO / Sub-Inspector / Station Master)"
                    className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.feePaymentDeadline}
                    onChange={(e) => setJobForm({ ...jobForm, feePaymentDeadline: e.target.value })}
                    placeholder="Fee Payment Last Date"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />

                  {/* Official Recruitment Image Upload & URL */}
                  <div className="sm:col-span-2 lg:col-span-4 p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] flex flex-wrap items-center gap-3">
                    {jobForm.imageUrl ? (
                      <img
                        src={jobForm.imageUrl}
                        alt="Recruitment thumbnail preview"
                        className="w-20 h-12 rounded-md object-cover border border-[#1E335E] bg-slate-900 shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-12 rounded-md border border-dashed border-[#1E335E] flex items-center justify-center text-slate-500 shrink-0">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )}
                    <input
                      type="text"
                      value={jobForm.imageUrl}
                      onChange={(e) => setJobForm({ ...jobForm, imageUrl: e.target.value })}
                      placeholder="Official Board Image URL (leave blank for automatic board SVG graphic)"
                      className="flex-1 min-w-[200px] min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white text-xs"
                    />
                    <label className="min-h-[36px] px-3 rounded-lg bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{jobImageUploading ? 'Uploading...' : 'Upload Official Image'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={jobImageUploading}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setJobImageUploading(true);
                          try {
                            const dataUrl = await new Promise<string>((resolve, reject) => {
                              const rdr = new FileReader();
                              rdr.onload = () => resolve(String(rdr.result || ''));
                              rdr.onerror = () => reject(new Error('Failed to read image file.'));
                              rdr.readAsDataURL(file);
                            });
                            const r = await fetch('/api/admin/upload-media', {
                              method: 'POST',
                              headers: adminHeaders(true),
                              body: JSON.stringify({ folder: 'jobs', imageDataUrl: dataUrl }),
                            });
                            const d = await r.json().catch(() => ({}));
                            if (r.ok && d.imageUrl) {
                              setJobForm((prev) => ({ ...prev, imageUrl: String(d.imageUrl) }));
                              notify('ok', 'Official recruitment image uploaded.');
                            } else {
                              notify('err', d.error || 'Could not upload recruitment image.');
                            }
                          } finally {
                            setJobImageUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* All 5 Dates + Per-Date Status Controls (Official / Expected / Not Announced) */}
                  {(
                    [
                      ['startDate', 'Application Start Date'],
                      ['lastDate', 'Application Last Date'],
                      ['examDate', 'Examination Date'],
                      ['admitCardDate', 'Admit Card Release Date'],
                      ['resultDate', 'Result Date'],
                    ] as const
                  ).map(([fieldKey, labelText]) => (
                    <div key={fieldKey} className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] space-y-1.5">
                      <div className="text-[10px] font-bold uppercase text-slate-400">{labelText}</div>
                      <input
                        type="text"
                        value={jobForm[fieldKey]}
                        onChange={(e) => setJobForm({ ...jobForm, [fieldKey]: e.target.value })}
                        placeholder="Date or leave blank"
                        className="w-full min-h-[32px] px-2 rounded bg-[#0B1630] border border-[#1E335E] text-white text-xs"
                      />
                      <select
                        value={jobForm.dateStatuses[fieldKey]}
                        onChange={(e) =>
                          setJobForm({
                            ...jobForm,
                            dateStatuses: {
                              ...jobForm.dateStatuses,
                              [fieldKey]: e.target.value as GovtJobDateStatus,
                            },
                          })
                        }
                        className="w-full min-h-[30px] px-2 rounded bg-[#0B1630] border border-[#1E335E] text-xs text-slate-200"
                      >
                        <option value="official">Status: OFFICIAL</option>
                        <option value="expected">Status: EXPECTED (Tentative)</option>
                        <option value="not_announced">Status: NOT ANNOUNCED</option>
                      </select>
                    </div>
                  ))}

                  <input
                    type="url"
                    value={jobForm.officialUrl}
                    onChange={(e) => setJobForm({ ...jobForm, officialUrl: e.target.value })}
                    placeholder="Official Website URL"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="url"
                    value={jobForm.applyUrl}
                    onChange={(e) => setJobForm({ ...jobForm, applyUrl: e.target.value })}
                    placeholder="Apply Online URL"
                    className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="url"
                    value={jobForm.notificationUrl}
                    onChange={(e) => setJobForm({ ...jobForm, notificationUrl: e.target.value })}
                    placeholder="Official Notification PDF URL"
                    className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.eligibility}
                    onChange={(e) => setJobForm({ ...jobForm, eligibility: e.target.value })}
                    placeholder="Eligibility / Qualification"
                    className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.ageLimit}
                    onChange={(e) => setJobForm({ ...jobForm, ageLimit: e.target.value })}
                    placeholder="Age Limit"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <input
                    type="text"
                    value={jobForm.applicationFee}
                    onChange={(e) => setJobForm({ ...jobForm, applicationFee: e.target.value })}
                    placeholder="Application Fee"
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <textarea
                    rows={2}
                    value={jobForm.summary}
                    onChange={(e) => setJobForm({ ...jobForm, summary: e.target.value })}
                    placeholder="Summary & key post highlights..."
                    className="sm:col-span-2 p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                  <textarea
                    rows={2}
                    value={jobForm.selectionProcess}
                    onChange={(e) => setJobForm({ ...jobForm, selectionProcess: e.target.value })}
                    placeholder="Selection Process (Tier-1 -> Tier-2 -> DV)..."
                    className="sm:col-span-2 p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={jobSaving}
                    className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {jobSaving ? 'Saving...' : jobForm.id ? 'Update Govt Job' : 'Publish Govt Job'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-xl border border-[#1E335E] bg-[#060D1E]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E335E] text-slate-400">
                    <th className="py-2.5 px-3">Status &amp; Category</th>
                    <th className="py-2.5 px-3">Notification Title</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Last Date</th>
                    <th className="py-2.5 px-3">Linked Exam / 400p Book</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E335E]/60">
                  {adminGovtJobs.map((job) => (
                    <tr key={job.id}>
                      <td className="py-2.5 px-3 font-bold">
                        <div className="text-[10px] uppercase text-amber-300">{job.statusBadge || 'Active'}</div>
                        <div className="text-[#38BDF8]">
                          {job.category}
                          {job.stateName ? ` · ${job.stateName}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-white font-semibold max-w-xs truncate">{job.title}</td>
                      <td className="py-2.5 px-3 text-slate-300">{job.department}</td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-300">{job.lastDate || 'Not Released Yet'}</td>
                      <td className="py-2.5 px-3 font-mono-num">
                        {job.linkedBookId ? (
                          <span className="text-emerald-400 font-bold">
                            {job.linkedExamCode} · Book Ready
                          </span>
                        ) : (
                          <span className="text-slate-400">{job.linkedExamCode || 'Pending'}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setJobForm({
                                id: job.id,
                                title: job.title,
                                department: job.department,
                                postName: job.postName || '',
                                category: job.category,
                                stateName: job.stateName || '',
                                statusBadge: job.statusBadge || 'Active',
                                updateType: job.updateType || 'new_vacancy',
                                imageUrl: job.imageUrl || '',
                                vacanciesCount: job.vacanciesCount || '',
                                startDate: job.startDate || '',
                                lastDate: job.lastDate || '',
                                feePaymentDeadline: job.feePaymentDeadline || '',
                                admitCardDate: job.admitCardDate || '',
                                examDate: job.examDate || '',
                                resultDate: job.resultDate || '',
                                dateStatuses: job.dateStatuses || {
                                  startDate: 'official',
                                  lastDate: 'official',
                                  examDate: 'expected',
                                  admitCardDate: 'not_announced',
                                  resultDate: 'not_announced',
                                },
                                officialUrl: job.officialUrl || 'https://ssc.gov.in/',
                                applyUrl: job.applyUrl || '',
                                notificationUrl: job.notificationUrl || '',
                                linkedExamCode: job.linkedExamCode || '',
                                summary: job.summary || '',
                                eligibility: job.details?.eligibility?.qualification || '',
                                ageLimit:
                                  job.details?.ageLimit?.maximumAge || job.details?.ageLimit?.minimumAge || '',
                                applicationFee: job.details?.applicationFee?.generalObcEws || '',
                                selectionProcess: Array.isArray(job.details?.selectionProcess)
                                  ? job.details.selectionProcess.join(' -> ')
                                  : '',
                              });
                              setJobFormOpen(true);
                            }}
                            className="px-2 py-1.5 rounded-lg border border-[#1E335E] text-slate-200 hover:text-white cursor-pointer"
                            title="Edit Notification"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={provisioningJobId === job.id}
                            onClick={async () => {
                              setProvisioningJobId(job.id);
                              try {
                                const r = await fetch(`/api/admin/govt-jobs/${encodeURIComponent(job.id)}/provision-book`, {
                                  method: 'POST',
                                  headers: adminHeaders(),
                                });
                                const d = await r.json().catch(() => ({}));
                                if (r.ok) {
                                  notify(
                                    'ok',
                                    `Provisioned ${d.examCode} & ${d.bookPageCount || 416}p PDF Book (${d.bookId}).`
                                  );
                                  void loadAdminGovtJobs();
                                } else {
                                  notify('err', d.error || 'Provisioning failed.');
                                }
                              } finally {
                                setProvisioningJobId(null);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#2563EB]/25 border border-[#38BDF8]/40 text-[#38BDF8] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {provisioningJobId === job.id
                              ? 'Generating...'
                              : job.linkedBookId
                              ? 'Rebuild Book'
                              : 'Generate 400p Book'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              askConfirm(
                                'Delete Govt Job Notification',
                                `Remove "${job.title}" permanently?`,
                                'Delete',
                                async () => {
                                  const r = await fetch(`/api/admin/govt-jobs/${encodeURIComponent(job.id)}`, {
                                    method: 'DELETE',
                                    headers: adminHeaders(),
                                  });
                                  if (r.ok) {
                                    notify('ok', 'Govt Job deleted.');
                                    await loadAdminGovtJobs();
                                  }
                                }
                              )
                            }
                            className="p-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 cursor-pointer"
                            title="Delete Notification"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {adminGovtJobs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No job alerts loaded yet. Click &quot;Scan Live RSS Feeds Now&quot; to fetch live alerts.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================== 11. PROTECTED PYQ PDF ARCHIVE & EXAM CATEGORIES ======================== */}
        {activeTab === 'pdf_papers' && (
          <PdfPapersAdminPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 12. DYNAMIC VISUAL BANNERS ======================== */}
        {activeTab === 'banners' && (
          <BannersAdminPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 13. PAID-ONLY EXAM NEWS MANAGER ======================== */}
        {activeTab === 'news' && (
          <NewsAdminPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 14. BATCHES & COURSES MANAGER ======================== */}
        {activeTab === 'batches' && (
          <AdminBatchesPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 15. SHORT NOTES, STUDY PDFs & 400p BOOKS ======================== */}
        {activeTab === 'materials' && (
          <AdminStudyMaterialsPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 16. HOME LAYOUT, NAVIGATION & CAPABILITY MATRIX ======================== */}
        {activeTab === 'layout_modules' && (
          <AdminLayoutAndCapabilitiesPanel
            remoteConfig={remoteConfig}
            onChangeRemoteConfig={setRemoteConfig}
            adminHeaders={adminHeaders}
            notify={notify}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 17. AI AUTOMATION, BUDGET CAPS & QUARTERLY REVIEW ======================== */}
        {activeTab === 'ai_automation' && (
          <AdminAiAutomationPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}

        {/* ======================== 18. SQLITE BACKUPS & FCM PUSH STATUS ======================== */}
        {activeTab === 'backups' && (
          <AdminBackupsPanel
            lang={lang}
            adminToken={adminToken}
            adminHeaders={adminHeaders}
            notify={notify}
            askConfirm={askConfirm}
            onAppSettingsUpdated={onAppSettingsUpdated}
          />
        )}
      </div>

      {/* Paper Preview Modal */}
      {paperPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-[#060D1E] border border-[#1E335E] p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#1E335E] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-white">{paperForm.title || 'Untitled Paper'}</h3>
                <p className="font-mono-num text-slate-400">
                  {paperForm.paperType.toUpperCase()} · {paperForm.examName} ({paperForm.examYear}) ·{' '}
                  {paperForm.questions.length} Qs · {paperForm.durationMinutes} min · +{paperForm.marksPerCorrect}/-
                  {paperForm.negativeMarks}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaperPreviewOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {paperForm.questions.length === 0 ? (
              <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200">
                Validation Warning: Add at least 1 question before publishing this paper.
              </div>
            ) : (
              <div className="space-y-3">
                {paperForm.questions.map((q, idx) => (
                  <div key={q.id + idx} className="p-3.5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2">
                    <div className="font-semibold text-white">
                      Q{idx + 1}. {q.questionEn}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-slate-300">
                      {q.optionsEn.map((opt, oi) => (
                        <div
                          key={oi}
                          className={`px-2.5 py-1 rounded border ${
                            oi === q.correctIndex
                              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 font-semibold'
                              : 'border-[#1E335E]'
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sensitive Action Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#060D1E] border border-[#1E335E] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-white">{confirmDialog.title}</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-xl border border-[#1E335E] text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {confirmBusy ? 'Working...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
