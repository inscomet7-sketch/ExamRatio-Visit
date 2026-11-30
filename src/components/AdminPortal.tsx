import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MailCheck,
  Newspaper,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  getCurrentAffairSummary,
  getCurrentAffairTitle,
  getQuestionText,
  pickLang,
} from '../data/i18n.ts';
import {
  EXAM_OPTIONS,
  SUBJECTS,
  SUBJECT_MAP,
  getDifficultyLabel,
  getSubjectLabel,
  getTopicLabel,
} from '../data/topics.ts';
import type {
  AppTheme,
  AuthorizedDevice,
  CaAutomationConfig,
  CaFeedRecord,
  CaIngestRunLog,
  CurrentAffairNote,
  CurrentAffairsCategory,
  DailyPaperPayload,
  DailyPaperSummary,
  DifficultyLevel,
  ExamCategory,
  ExamConfig,
  Language,
  LiveCurrentAffairArticle,
  PaymentGatewayStatus,
  PaymentOrderStatus,
  PopupSettings,
  Question,
  StudentUser,
  SubjectKey,
  SubscriptionPlanId,
  UpiAppId,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

interface AdminPortalProps {
  lang: Language;
  questions: Question[];
  currentAffairs: CurrentAffairNote[];
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onQuestionsChanged: () => Promise<void>;
  onCurrentAffairsChanged: () => Promise<void>;
  onAppSettingsUpdated?: () => Promise<void>;
}

type AdminTab =
  | 'questions'
  | 'exam_configs'
  | 'daily_tests'
  | 'users'
  | 'payments'
  | 'current_affairs'
  | 'settings';

type QuestionSubTab = 'manual' | 'bulk' | 'bank';

interface AdminUserRecord extends StudentUser {
  premiumPlanId: SubscriptionPlanId | null;
  premiumExpiresAt: string | null;
  subscriptionStatus: string;
  mockCount: number;
  bestScore: number;
}

interface AdminPaymentOrder {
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
  createdAt: string;
  paidAt: string | null;
}

interface ApiUsageBreakdownRow {
  feature: string;
  model: string;
  calls: number;
  tokens: number;
  cost: number;
}

interface ApiUsageLogRow {
  feature: string;
  model: string;
  tokens_est: number;
  cost_usd_est: number;
  created_at: string;
}

interface AdminSettingsPayload {
  popupConfig: PopupSettings;
  defaultTheme: AppTheme;
  defaultLanguage: Language;
  dailyMockAutoEnabled: boolean;
  caAutoEnabled: boolean;
  googleClientId: string | null;
  emailServiceConfigured: boolean;
}

interface QuestionFormState {
  subject: SubjectKey;
  topic: string;
  examCategory: ExamCategory;
  examName: string;
  examYear: number;
  examShift: string;
  metadataVerified: boolean;
  difficulty: DifficultyLevel;
  questionEn: string;
  questionHi: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
}

const DEFAULT_FORM: QuestionFormState = {
  subject: 'maths',
  topic: 'Percentage',
  examCategory: 'Practice',
  examName: '',
  examYear: 0,
  examShift: '',
  metadataVerified: false,
  difficulty: 'Medium',
  questionEn: '',
  questionHi: '',
  optionsEn: ['', '', '', ''],
  optionsHi: ['', '', '', ''],
  correctIndex: 0,
  explanationEn: '',
  explanationHi: '',
};

const CA_CATEGORY_LIST: CurrentAffairsCategory[] = [
  'National',
  'International',
  'Economy',
  'Science and Technology',
  'Defence',
  'Sports',
  'Awards',
  'Appointments',
  'Government Schemes',
  'Important Reports and Indexes',
];

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function AdminPortal({
  lang,
  questions,
  currentAffairs,
  adminToken,
  onAdminTokenChange,
  onQuestionsChanged,
  onCurrentAffairsChanged,
  onAppSettingsUpdated,
}: AdminPortalProps) {
  const [adminStatus, setAdminStatus] = useState<'loading' | 'unclaimed' | 'configured'>('loading');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('questions');
  const [questionSubTab, setQuestionSubTab] = useState<QuestionSubTab>('manual');

  // Question CRUD State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<QuestionFormState>(DEFAULT_FORM);
  const [formStatus, setFormStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [bankSearch, setBankSearch] = useState('');
  const [bankSourceFilter, setBankSourceFilter] = useState<'all' | 'sample' | 'admin'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [bulkPreview, setBulkPreview] = useState<Record<string, unknown>[]>([]);
  const [bulkError, setBulkError] = useState('');
  const [bulkSuccess, setBulkSuccess] = useState('');
  const [bulkUploading, setBulkUploading] = useState(false);

  // Exam Configs State
  const [examConfigs, setExamConfigs] = useState<ExamConfig[]>([]);
  const [selectedConfigCode, setSelectedConfigCode] = useState<string>('');
  const [configDraft, setConfigDraft] = useState<ExamConfig | null>(null);
  const [configBusy, setConfigBusy] = useState(false);
  const [configNotice, setConfigNotice] = useState('');

  // Daily Tests State
  const [dailyPapers, setDailyPapers] = useState<DailyPaperSummary[]>([]);
  const [genExamCode, setGenExamCode] = useState<string>('rrb_ntpc_cbt1');
  const [genBatchSize, setGenBatchSize] = useState<number>(20);
  const [dailyBusy, setDailyBusy] = useState(false);
  const [dailyNotice, setDailyNotice] = useState('');
  const [inspectPaper, setInspectPaper] = useState<DailyPaperPayload | null>(null);

  // Users Management State
  const [userSearch, setUserSearch] = useState('');
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [usersBusy, setUsersBusy] = useState(false);
  const [usersNotice, setUsersNotice] = useState('');
  const [grantPlanByUser, setGrantPlanByUser] = useState<Record<string, SubscriptionPlanId>>({});
  const [devicesByUser, setDevicesByUser] = useState<Record<string, AuthorizedDevice[] | undefined>>({});

  // Payments Ledger State
  const [ordersList, setOrdersList] = useState<AdminPaymentOrder[]>([]);
  const [totalRevenuePaise, setTotalRevenuePaise] = useState(0);
  const [paidCount, setPaidCount] = useState(0);
  const [gatewayStatus, setGatewayStatus] = useState<PaymentGatewayStatus | null>(null);
  const [paymentsBusy, setPaymentsBusy] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | PaymentOrderStatus>('all');

  // Current Affairs (Live RSS + Manual Quick Brief)
  const [caTitleEn, setCaTitleEn] = useState('');
  const [caTitleHi, setCaTitleHi] = useState('');
  const [caSummaryEn, setCaSummaryEn] = useState('');
  const [caSummaryHi, setCaSummaryHi] = useState('');
  const [caCategory, setCaCategory] = useState('National');
  const [caMsg, setCaMsg] = useState('');

  const [liveCaArticles, setLiveCaArticles] = useState<LiveCurrentAffairArticle[]>([]);
  const [liveCaRuns, setLiveCaRuns] = useState<CaIngestRunLog[]>([]);
  const [liveCaConfig, setLiveCaConfig] = useState<CaAutomationConfig | null>(null);
  const [liveCaCategories, setLiveCaCategories] = useState<CurrentAffairsCategory[]>(CA_CATEGORY_LIST);
  const [caFeeds, setCaFeeds] = useState<CaFeedRecord[]>([]);
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [newFeedCat, setNewFeedCat] = useState<CurrentAffairsCategory>('National');
  const [newFeedPriority, setNewFeedPriority] = useState(false);
  const [liveCaBusy, setLiveCaBusy] = useState(false);
  const [liveCaNotice, setLiveCaNotice] = useState('');

  // App Settings & API Usage State
  const [appSettings, setAppSettings] = useState<AdminSettingsPayload | null>(null);
  const [apiUsage, setApiUsage] = useState<{
    totalCalls: number;
    totalTokens: number;
    totalCostUsd: number;
    breakdown: ApiUsageBreakdownRow[];
    recentLogs: ApiUsageLogRow[];
  } | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');

  const adminHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (json) h['Content-Type'] = 'application/json';
      if (adminToken) h.Authorization = `Bearer ${adminToken}`;
      return h;
    },
    [adminToken]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setAdminStatus(data.configured ? 'configured' : 'unclaimed');
      })
      .catch(() => {
        if (active) setAdminStatus('configured');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnauthorizedCheck = (status: number) => {
    if (status === 401) {
      onAdminTokenChange(null);
      setAuthError('Admin session expired. Please sign in again.');
      return true;
    }
    return false;
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 6) {
      setAuthError(
        pickLang(lang, {
          en: 'Passcode must be at least 6 characters.',
          hi: 'पासकोड कम से कम 6 अक्षरों का होना चाहिए।',
          bn: 'পাসকোড কমপক্ষে ৬ অক্ষরের হতে হবে।',
          ta: 'கடவுக்குறியீடு குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.',
        })
      );
      return;
    }
    if (passcodeInput.trim() !== confirmPasscodeInput.trim()) {
      setAuthError(
        pickLang(lang, {
          en: 'Passcodes do not match.',
          hi: 'पासकोड मेल नहीं खाते।',
          bn: 'পাসকোড দুটি মিলছে না।',
          ta: 'கடவுக்குறியீடுகள் பொருந்தவில்லை.',
        })
      );
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ExamRatio-Client': getOrCreateClientId() },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Failed to claim admin passcode.');
        return;
      }
      playSoundEffect('unlock');
      setAdminStatus('configured');
      onAdminTokenChange(data.token);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Network error while setting up administrator.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-ExamRatio-Client': getOrCreateClientId() },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        playSoundEffect('wrong');
        setAuthError(data.error || 'Invalid administrator passcode.');
        return;
      }
      playSoundEffect('unlock');
      onAdminTokenChange(data.token);
      setPasscodeInput('');
    } catch {
      setAuthError('Network error while verifying passcode.');
    } finally {
      setAuthBusy(false);
    }
  };

  // ===================== QUESTIONS HANDLERS =====================
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setFormStatus(null);
    setSaving(true);
    try {
      const url = editingId ? `/api/admin/questions/${editingId}` : '/api/admin/questions';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: adminHeaders(true),
        body: JSON.stringify(form),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        playSoundEffect('wrong');
        setFormStatus({ type: 'err', msg: data.error || 'Could not save question.' });
        return;
      }
      playSoundEffect('correct');
      await onQuestionsChanged();
      setFormStatus({
        type: 'ok',
        msg: editingId
          ? pickLang(lang, {
              en: 'Question updated in unified bank.',
              hi: 'प्रश्न साझा बैंक में अपडेट किया गया।',
              bn: 'সমন্বিত ব্যাংকে প্রশ্ন আপডেট করা হয়েছে।',
              ta: 'ஒருங்கிணைந்த வங்கியில் வினா புதுப்பிக்கப்பட்டது.',
            })
          : pickLang(lang, {
              en: 'Question added to unified bank.',
              hi: 'प्रश्न साझा बैंक में जोड़ा गया।',
              bn: 'সমন্বিত ব্যাংকে প্রশ্ন যোগ করা হয়েছে।',
              ta: 'ஒருங்கிணைந்த வங்கியில் வினா சேர்க்கப்பட்டது.',
            }),
      });
      setEditingId(null);
      setForm({ ...DEFAULT_FORM, subject: form.subject, topic: form.topic });
    } catch {
      setFormStatus({ type: 'err', msg: 'Network error while saving question.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/questions/${id}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      if (res.ok) {
        playSoundEffect('click');
        setConfirmDeleteId(null);
        await onQuestionsChanged();
      }
    } catch {
      // ignore
    }
  };

  const handleStartEdit = (q: Question) => {
    setEditingId(q.id);
    setForm({
      subject: q.subject,
      topic: q.topic,
      examCategory: q.examCategory,
      examName: q.examName,
      examYear: q.examYear,
      examShift: q.examShift || '',
      metadataVerified: Boolean(q.metadataVerified),
      difficulty: q.difficulty,
      questionEn: q.questionEn,
      questionHi: q.questionHi,
      optionsEn: [...q.optionsEn] as [string, string, string, string],
      optionsHi: [...q.optionsHi] as [string, string, string, string],
      correctIndex: q.correctIndex,
      explanationEn: q.explanationEn,
      explanationHi: q.explanationHi,
    });
    setFormStatus(null);
    setQuestionSubTab('manual');
  };

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkError('');
    setBulkSuccess('');
    setBulkPreview([]);

    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : parsed.questions;
        if (!Array.isArray(list) || list.length === 0) {
          setBulkError('JSON file must contain an array of question objects.');
          return;
        }
        setBulkPreview(list);
      } else {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length < 2) {
          setBulkError('CSV file must include a header row and at least one question row.');
          return;
        }
        const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
        const rows: Record<string, unknown>[] = [];
        for (let i = 1; i < lines.length; i++) {
          const cols = parseCsvLine(lines[i]);
          const getCol = (name: string, fallbackIdx: number) => {
            const idx = headers.indexOf(name.toLowerCase());
            return idx >= 0 ? cols[idx] ?? '' : cols[fallbackIdx] ?? '';
          };
          const optA = getCol('optiona', 8);
          const optB = getCol('optionb', 9);
          const optC = getCol('optionc', 10);
          const optD = getCol('optiond', 11);
          const examShiftVal = getCol('examshift', 15);
          const verifiedRaw = getCol('metadataverified', 16).toLowerCase();
          rows.push({
            subject: getCol('subject', 0) || 'maths',
            topic: getCol('topic', 1) || 'Percentage',
            examCategory: getCol('examcategory', 2) || 'Practice',
            examName: getCol('examname', 3) || '',
            examYear: Number(getCol('examyear', 4)) || 0,
            examShift: examShiftVal || null,
            metadataVerified: verifiedRaw === 'true' || verifiedRaw === '1',
            difficulty: getCol('difficulty', 5) || 'Medium',
            questionEn: getCol('questionen', 6),
            questionHi: getCol('questionhi', 7) || getCol('questionen', 6),
            optionsEn: [optA, optB, optC, optD],
            optionsHi: [optA, optB, optC, optD],
            correctIndex: Number(getCol('correctindex', 12)) || 0,
            explanationEn: getCol('explanationen', 13),
            explanationHi: getCol('explanationhi', 14) || getCol('explanationen', 13),
          });
        }
        setBulkPreview(rows);
      }
    } catch {
      setBulkError('Failed to parse file. Please check JSON or CSV formatting.');
    }
  };

  const handleBulkImportCommit = async () => {
    if (!adminToken || bulkPreview.length === 0) return;
    setBulkError('');
    setBulkSuccess('');
    setBulkUploading(true);
    try {
      const res = await fetch('/api/admin/questions/bulk', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ questions: bulkPreview }),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        setBulkError(data.error || 'Bulk import failed.');
        return;
      }
      playSoundEffect('complete');
      await onQuestionsChanged();
      setBulkSuccess(`Imported ${data.importedCount} questions into the unified question bank.`);
      setBulkPreview([]);
    } catch {
      setBulkError('Network error during bulk import.');
    } finally {
      setBulkUploading(false);
    }
  };

  const downloadTemplate = (type: 'json' | 'csv') => {
    const sampleObj = [
      {
        subject: 'maths',
        topic: 'Percentage',
        examCategory: 'SSC',
        examName: 'SSC CGL',
        examYear: 2024,
        examShift: 'Tier-1 Shift 1',
        metadataVerified: true,
        difficulty: 'Medium',
        questionEn: 'What is 15% of 400?',
        questionHi: '400 का 15% कितना होता है?',
        optionsEn: ['50', '60', '70', '80'],
        optionsHi: ['50', '60', '70', '80'],
        correctIndex: 1,
        explanationEn: '15% of 400 = (15 / 100) × 400 = 60.',
        explanationHi: '400 का 15% = (15 / 100) × 400 = 60।',
      },
    ];
    const content =
      type === 'json'
        ? JSON.stringify(sampleObj, null, 2)
        : [
            'subject,topic,examCategory,examName,examYear,difficulty,questionEn,questionHi,optionA,optionB,optionC,optionD,correctIndex,explanationEn,explanationHi,examShift,metadataVerified',
            'maths,Percentage,SSC,SSC CGL,2024,Medium,"What is 15% of 400?","400 का 15% कितना होता है?",50,60,70,80,1,"15% of 400 = (15/100)*400 = 60.","400 का 15% = 60।","Tier-1 Shift 1",true',
          ].join('\n');

    const blob = new Blob([content], {
      type: type === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `examratio_template.${type}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredBank = useMemo(() => {
    const qLower = bankSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (bankSourceFilter !== 'all' && q.source !== bankSourceFilter) return false;
      if (!qLower) return true;
      return (
        q.questionEn.toLowerCase().includes(qLower) ||
        q.questionHi.toLowerCase().includes(qLower) ||
        q.topic.toLowerCase().includes(qLower) ||
        q.examName.toLowerCase().includes(qLower)
      );
    });
  }, [questions, bankSearch, bankSourceFilter]);

  // ===================== EXAM CONFIGS HANDLERS =====================
  const loadExamConfigs = useCallback(async () => {
    if (!adminToken) return;
    setConfigBusy(true);
    try {
      const res = await fetch('/api/admin/exam-configs', { headers: adminHeaders() });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      const list = Array.isArray(data.configs) ? (data.configs as ExamConfig[]) : [];
      setExamConfigs(list);
      if (list.length > 0) {
        const target =
          list.find((c) => c.examCode === selectedConfigCode) ?? list[0];
        setSelectedConfigCode(target.examCode);
        setConfigDraft({ ...target });
      }
    } finally {
      setConfigBusy(false);
    }
  }, [adminToken, adminHeaders, selectedConfigCode]);

  const handleSaveExamConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !configDraft) return;
    setConfigBusy(true);
    setConfigNotice('');
    try {
      const res = await fetch(`/api/admin/exam-configs/${encodeURIComponent(configDraft.examCode)}`, {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify(configDraft),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        setConfigNotice(data.error || 'Could not update exam pattern.');
        return;
      }
      playSoundEffect('correct');
      if (Array.isArray(data.configs)) setExamConfigs(data.configs);
      if (data.config) setConfigDraft(data.config);
      setConfigNotice(`Saved pattern for ${configDraft.shortName}.`);
      if (onAppSettingsUpdated) await onAppSettingsUpdated();
    } finally {
      setConfigBusy(false);
    }
  };

  // ===================== DAILY TESTS HANDLERS =====================
  const loadDailyTests = useCallback(async () => {
    if (!adminToken) return;
    setDailyBusy(true);
    try {
      const [testsRes, cfgRes] = await Promise.all([
        fetch('/api/admin/daily-tests', { headers: adminHeaders() }),
        examConfigs.length === 0 ? fetch('/api/admin/exam-configs', { headers: adminHeaders() }) : Promise.resolve(null),
      ]);
      if (handleUnauthorizedCheck(testsRes.status)) return;
      const testsData = await testsRes.json();
      setDailyPapers(Array.isArray(testsData.papers) ? testsData.papers : []);
      if (cfgRes && cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (Array.isArray(cfgData.configs)) setExamConfigs(cfgData.configs);
      }
    } finally {
      setDailyBusy(false);
    }
  }, [adminToken, adminHeaders, examConfigs.length]);

  const handleGenerateDailyPaper = async () => {
    if (!adminToken) return;
    setDailyBusy(true);
    setDailyNotice('');
    try {
      const res = await fetch('/api/admin/daily-tests/generate', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ examCode: genExamCode, batchSize: genBatchSize }),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        setDailyNotice(data.error || 'Failed to generate daily test.');
        return;
      }
      playSoundEffect('complete');
      if (Array.isArray(data.papers)) setDailyPapers(data.papers);
      setDailyNotice(
        data.notice || `Generated daily mock paper (${data.aiGeneratedCount ?? 0} fresh Gemini AI questions).`
      );
    } finally {
      setDailyBusy(false);
    }
  };

  const handleToggleDailyPaper = async (id: string, published: boolean) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/daily-tests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(true),
      body: JSON.stringify({ published }),
    });
    if (handleUnauthorizedCheck(res.status)) return;
    if (res.ok) {
      const data = await res.json();
      playSoundEffect('click');
      if (Array.isArray(data.papers)) setDailyPapers(data.papers);
    }
  };

  const handleInspectPaper = async (id: string) => {
    if (!adminToken) return;
    setDailyBusy(true);
    try {
      const res = await fetch(`/api/admin/daily-tests/${encodeURIComponent(id)}`, {
        headers: adminHeaders(),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      if (res.ok) {
        const data = await res.json();
        setInspectPaper(data.paper || null);
      }
    } finally {
      setDailyBusy(false);
    }
  };

  // ===================== USERS MANAGEMENT HANDLERS =====================
  const loadUsers = useCallback(
    async (query = userSearch) => {
      if (!adminToken) return;
      setUsersBusy(true);
      try {
        const res = await fetch(`/api/admin/users?search=${encodeURIComponent(query)}`, {
          headers: adminHeaders(),
        });
        if (handleUnauthorizedCheck(res.status)) return;
        const data = await res.json();
        setUsersList(Array.isArray(data.users) ? data.users : []);
      } finally {
        setUsersBusy(false);
      }
    },
    [adminToken, adminHeaders, userSearch]
  );

  const handlePatchUser = async (
    id: string,
    payload: {
      isSuspended?: boolean;
      emailVerified?: boolean;
      isPremium?: boolean;
      planId?: SubscriptionPlanId;
    }
  ) => {
    if (!adminToken) return;
    setUsersNotice('');
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(true),
      body: JSON.stringify(payload),
    });
    if (handleUnauthorizedCheck(res.status)) return;
    const data = await res.json();
    if (res.ok && data.user) {
      playSoundEffect('click');
      setUsersNotice(`Updated student @${data.user.username}.`);
      await loadUsers(userSearch);
    } else {
      setUsersNotice(data.error || 'Could not update student.');
    }
  };

  // ===================== PAYMENTS LEDGER HANDLERS =====================
  const loadPayments = useCallback(async () => {
    if (!adminToken) return;
    setPaymentsBusy(true);
    try {
      const res = await fetch('/api/admin/payments', { headers: adminHeaders() });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      setOrdersList(Array.isArray(data.orders) ? data.orders : []);
      setTotalRevenuePaise(Number(data.totalRevenuePaise || 0));
      setPaidCount(Number(data.paidCount || 0));
      setGatewayStatus(data.gatewayStatus || null);
    } finally {
      setPaymentsBusy(false);
    }
  }, [adminToken, adminHeaders]);

  // ===================== CURRENT AFFAIRS HANDLERS =====================
  const loadLiveCaAdmin = useCallback(async () => {
    if (!adminToken) return;
    setLiveCaBusy(true);
    try {
      const [statusRes, feedsRes] = await Promise.all([
        fetch('/api/admin/ca/status', { headers: adminHeaders() }),
        fetch('/api/admin/ca/feeds', { headers: adminHeaders() }),
      ]);
      if (handleUnauthorizedCheck(statusRes.status)) return;
      if (statusRes.ok) {
        const data = await statusRes.json();
        setLiveCaArticles(Array.isArray(data.articles) ? data.articles : []);
        setLiveCaRuns(Array.isArray(data.runs) ? data.runs : []);
        if (data.config) setLiveCaConfig(data.config);
        if (Array.isArray(data.categories)) setLiveCaCategories(data.categories);
      }
      if (feedsRes.ok) {
        const fData = await feedsRes.json();
        setCaFeeds(Array.isArray(fData.feeds) ? fData.feeds : []);
      }
    } finally {
      setLiveCaBusy(false);
    }
  }, [adminToken, adminHeaders]);

  const handleTriggerLiveCaRefresh = async () => {
    if (!adminToken) return;
    setLiveCaBusy(true);
    setLiveCaNotice('');
    try {
      const res = await fetch('/api/admin/ca/refresh', {
        method: 'POST',
        headers: adminHeaders(),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        setLiveCaNotice(data.error || 'Refresh failed.');
        return;
      }
      playSoundEffect('complete');
      setLiveCaArticles(Array.isArray(data.articles) ? data.articles : []);
      setLiveCaRuns(Array.isArray(data.runs) ? data.runs : []);
      if (data.config) setLiveCaConfig(data.config);
      if (data.run) {
        setLiveCaNotice(
          `Ingested ${data.run.fetchedCount} RSS items · Filtered ${data.run.filteredOutCount} irrelevant · Published ${data.run.publishedCount} new articles.`
        );
      }
      await onCurrentAffairsChanged();
    } finally {
      setLiveCaBusy(false);
    }
  };

  const handleSaveCaConfig = async (nextConfig: CaAutomationConfig) => {
    if (!adminToken) return;
    setLiveCaBusy(true);
    try {
      const res = await fetch('/api/admin/ca/config', {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify(nextConfig),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (res.ok && data.config) {
        setLiveCaConfig(data.config);
        setLiveCaNotice('Current Affairs automation settings saved.');
      } else if (data.error) {
        setLiveCaNotice(data.error);
      }
    } finally {
      setLiveCaBusy(false);
    }
  };

  const handleAddCaFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newFeedName.trim() || !newFeedUrl.trim()) return;
    setLiveCaBusy(true);
    setLiveCaNotice('');
    try {
      const res = await fetch('/api/admin/ca/feeds', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          sourceName: newFeedName.trim(),
          url: newFeedUrl.trim(),
          defaultCategory: newFeedCat,
          priority: newFeedPriority,
        }),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (!res.ok) {
        setLiveCaNotice(data.error || 'Could not add RSS feed.');
        return;
      }
      playSoundEffect('correct');
      setCaFeeds(Array.isArray(data.feeds) ? data.feeds : []);
      setNewFeedName('');
      setNewFeedUrl('');
      setNewFeedPriority(false);
      setLiveCaNotice('Official RSS source added.');
    } finally {
      setLiveCaBusy(false);
    }
  };

  const handleToggleCaFeed = async (feed: CaFeedRecord) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/ca/feeds/${encodeURIComponent(feed.id)}`, {
      method: 'PATCH',
      headers: adminHeaders(true),
      body: JSON.stringify({ enabled: !feed.enabled }),
    });
    if (res.ok) {
      const data = await res.json();
      setCaFeeds(Array.isArray(data.feeds) ? data.feeds : []);
    }
  };

  const handleDeleteCaFeed = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/ca/feeds/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      setCaFeeds(Array.isArray(data.feeds) ? data.feeds : []);
    }
  };

  const handleToggleLiveCaArticle = async (id: string, enabled: boolean) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/ca/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(true),
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) {
      setLiveCaArticles((prev) => prev.map((a) => (a.id === id ? { ...a, enabled } : a)));
    }
  };

  const handleDeleteLiveCaArticle = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/ca/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    if (res.ok) {
      setLiveCaArticles((prev) => prev.filter((a) => a.id !== id));
      await onCurrentAffairsChanged();
    }
  };

  const handleAddCurrentAffair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setCaMsg('');
    const [res, liveRes] = await Promise.all([
      fetch('/api/admin/current-affairs', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          titleEn: caTitleEn,
          titleHi: caTitleHi,
          summaryEn: caSummaryEn,
          summaryHi: caSummaryHi,
          category: caCategory,
        }),
      }),
      fetch('/api/admin/ca/manual', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          titleEn: caTitleEn,
          titleHi: caTitleHi || undefined,
          summaryEn: caSummaryEn,
          summaryHi: caSummaryHi || undefined,
          category: caCategory,
        }),
      }),
    ]);
    if (res.ok || liveRes.ok) {
      playSoundEffect('correct');
      setCaTitleEn('');
      setCaTitleHi('');
      setCaSummaryEn('');
      setCaSummaryHi('');
      setCaMsg('Current Affairs note published across Feed, Hub & PDFs.');
      await onCurrentAffairsChanged();
      void loadLiveCaAdmin();
    }
  };

  const handleDeleteCurrentAffair = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/current-affairs/${id}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    if (res.ok) {
      await onCurrentAffairsChanged();
    }
  };

  // ===================== APP SETTINGS HANDLERS =====================
  const loadAppSettings = useCallback(async () => {
    if (!adminToken) return;
    setSettingsBusy(true);
    try {
      const res = await fetch('/api/admin/settings', { headers: adminHeaders() });
      if (handleUnauthorizedCheck(res.status)) return;
      if (res.ok) {
        const data = await res.json();
        setAppSettings(data.settings || null);
        setApiUsage(data.apiUsage || null);
      }
    } finally {
      setSettingsBusy(false);
    }
  }, [adminToken, adminHeaders]);

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !appSettings) return;
    setSettingsBusy(true);
    setSettingsNotice('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify({
          popupConfig: appSettings.popupConfig,
          defaultTheme: appSettings.defaultTheme,
          defaultLanguage: appSettings.defaultLanguage,
          dailyMockAutoEnabled: appSettings.dailyMockAutoEnabled,
          caAutoEnabled: appSettings.caAutoEnabled,
        }),
      });
      if (handleUnauthorizedCheck(res.status)) return;
      const data = await res.json();
      if (res.ok && data.settings) {
        playSoundEffect('correct');
        setAppSettings(data.settings);
        setSettingsNotice('Global app & popup settings updated.');
        if (onAppSettingsUpdated) await onAppSettingsUpdated();
      } else {
        setSettingsNotice(data.error || 'Could not save settings.');
      }
    } finally {
      setSettingsBusy(false);
    }
  };

  useEffect(() => {
    if (!adminToken) return;
    if (activeTab === 'exam_configs') void loadExamConfigs();
    else if (activeTab === 'daily_tests') void loadDailyTests();
    else if (activeTab === 'users') void loadUsers(userSearch);
    else if (activeTab === 'payments') void loadPayments();
    else if (activeTab === 'current_affairs') void loadLiveCaAdmin();
    else if (activeTab === 'settings') void loadAppSettings();
  }, [
    activeTab,
    adminToken,
    loadExamConfigs,
    loadDailyTests,
    loadUsers,
    loadPayments,
    loadLiveCaAdmin,
    loadAppSettings,
    userSearch,
  ]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return ordersList;
    return ordersList.filter((o) => o.status === orderStatusFilter);
  }, [ordersList, orderStatusFilter]);

  const inputCls =
    'min-h-[42px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]';
  const textareaCls =
    'w-full p-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]';
  const cardCls =
    'rounded-[20px] border border-[var(--er-border)] bg-[var(--er-card)] shadow-[0_12px_32px_rgba(0,0,0,0.2)]';

  // ===================== AUTH GATE =====================
  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto py-8 animate-view-enter">
        <div className={`${cardCls} p-6 sm:p-8 space-y-5 relative overflow-hidden`}>
          <div className="absolute inset-x-0 top-0 h-1 bg-[#2563EB]" />
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              {adminStatus === 'unclaimed' ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[var(--er-text)]">
                {adminStatus === 'unclaimed'
                  ? pickLang(lang, {
                      en: 'Initialize Admin Console',
                      hi: 'एडमिन कंसोल सेटअप करें',
                      bn: 'অ্যাডমিন কনসোল সেটআপ করুন',
                      ta: 'நிர்வாகப் பலகத்தை அமைக்கவும்',
                    })
                  : pickLang(lang, {
                      en: 'Admin Portal Sign-In',
                      hi: 'एडमिन पोर्टल लॉगिन',
                      bn: 'অ্যাডমিন পোর্টাল লগইন',
                      ta: 'நிர்வாகப் போர்டல் உள்நுழைவு',
                    })}
              </h1>
              <p className="text-xs text-[var(--er-text-muted)]">
                {adminStatus === 'unclaimed'
                  ? 'First-time setup: create a secure administrator passcode (min 6 chars).'
                  : 'Authorized ExamRatio content & operations team only.'}
              </p>
            </div>
          </div>

          {adminStatus === 'loading' ? (
            <div className="h-32 rounded-xl er-skeleton" />
          ) : adminStatus === 'unclaimed' ? (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1.5">
                  Create Admin Passcode
                </label>
                <input
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className={inputCls}
                  placeholder="Minimum 6 characters"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1.5">
                  Confirm Passcode
                </label>
                <input
                  type="password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  className={inputCls}
                  placeholder="Re-enter passcode"
                  required
                />
              </div>
              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-400">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="er-btn-primary w-full min-h-[46px] rounded-xl text-sm font-extrabold disabled:opacity-60 cursor-pointer"
              >
                {authBusy ? 'Setting Up...' : 'Claim & Enter Admin Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1.5">
                  Administrator Passcode
                </label>
                <input
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className={inputCls}
                  placeholder="Enter admin passcode"
                  required
                />
              </div>
              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-400">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="er-btn-primary w-full min-h-[46px] rounded-xl text-sm font-extrabold disabled:opacity-60 cursor-pointer"
              >
                {authBusy ? 'Verifying...' : 'Unlock Admin Console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: typeof Layers }[] = [
    { id: 'questions', label: `Questions (${questions.length})`, icon: Layers },
    { id: 'exam_configs', label: 'Exam Patterns', icon: Settings2 },
    { id: 'daily_tests', label: 'Daily AI Mocks', icon: CalendarClock },
    { id: 'users', label: 'Students', icon: Users },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'current_affairs', label: 'Live News & CA', icon: Newspaper },
    { id: 'settings', label: 'App & AI Cost', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Admin Top Header */}
      <div className={`${cardCls} er-diagonal-pattern p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--er-accent-text)]">
              ExamRatio Operations Center
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--er-text)]">
              Administrator Management Console
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            playSoundEffect('click');
            onAdminTokenChange(null);
          }}
          className="er-press-btn min-h-[44px] px-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-rose-500/60 text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-rose-400" />
          <span>Sign Out Admin</span>
        </button>
      </div>

      {/* Primary Tab Strip */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playSoundEffect('click');
                triggerHaptic(8);
                setActiveTab(tab.id);
              }}
              className={`er-press-btn min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer border ${
                active
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-[var(--er-card)] text-[var(--er-text-secondary)] border-[var(--er-border)] hover:text-[var(--er-text)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================== TAB 1: QUESTION BANK (MANUAL + BULK + SEARCH) ===================== */}
      {activeTab === 'questions' && (
        <div className="space-y-5 animate-section-enter">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['manual', editingId ? 'Edit Question' : 'Add Single Question', Plus],
                ['bulk', 'Bulk Import (CSV / JSON)', FileSpreadsheet],
                ['bank', `Browse Question Bank (${questions.length})`, Search],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = questionSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setQuestionSubTab(id);
                  }}
                  className={`er-press-btn min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer border ${
                    active
                      ? 'bg-[var(--er-card-alt)] text-[var(--er-accent-text)] border-[#2563EB]'
                      : 'bg-[var(--er-card)] text-[var(--er-text-muted)] border-[var(--er-border)] hover:text-[var(--er-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {questionSubTab === 'manual' && (
            <form onSubmit={handleSaveQuestion} className={`${cardCls} p-5 sm:p-6 space-y-5`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-extrabold text-[var(--er-text)]">
                  {editingId ? 'Edit Question in Unified Bank' : 'Create Verified Question'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setForm(DEFAULT_FORM);
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-semibold text-[var(--er-text-secondary)] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">Subject</label>
                  <select
                    value={form.subject}
                    onChange={(e) => {
                      const nextSub = e.target.value as SubjectKey;
                      setForm({
                        ...form,
                        subject: nextSub,
                        topic: SUBJECT_MAP[nextSub].topics[0],
                      });
                    }}
                    className={inputCls}
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {getSubjectLabel(s.key, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">Topic</label>
                  <select
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    className={inputCls}
                  >
                    {SUBJECT_MAP[form.subject].topics.map((tName) => (
                      <option key={tName} value={tName}>
                        {getTopicLabel(tName, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Exam Category
                  </label>
                  <select
                    value={form.examCategory}
                    onChange={(e) => setForm({ ...form, examCategory: e.target.value as ExamCategory })}
                    className={inputCls}
                  >
                    <option value="Practice">Practice</option>
                    <option value="SSC">SSC (PYQ)</option>
                    <option value="Railway">Railway (PYQ)</option>
                    <option value="Other">Other State / Police</option>
                    <option value="Current Affairs">Current Affairs</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Difficulty
                  </label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value as DifficultyLevel })}
                    className={inputCls}
                  >
                    <option value="Easy">{getDifficultyLabel('Easy', lang)}</option>
                    <option value="Medium">{getDifficultyLabel('Medium', lang)}</option>
                    <option value="Hard">{getDifficultyLabel('Hard', lang)}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Exam Name (optional)
                  </label>
                  <input
                    type="text"
                    list="exam-options-list"
                    value={form.examName}
                    onChange={(e) => setForm({ ...form, examName: e.target.value })}
                    placeholder="e.g. SSC CGL / RRB NTPC"
                    className={inputCls}
                  />
                  <datalist id="exam-options-list">
                    {EXAM_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Exam Year (0 if Practice)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2035}
                    value={form.examYear}
                    onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) || 0 })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Exam Shift (only if verified)
                  </label>
                  <input
                    type="text"
                    value={form.examShift}
                    onChange={(e) => setForm({ ...form, examShift: e.target.value })}
                    placeholder="e.g. Tier-1 Shift 1"
                    className={inputCls}
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="min-h-[42px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center gap-2.5 text-xs font-semibold text-[var(--er-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.metadataVerified}
                      onChange={(e) => setForm({ ...form, metadataVerified: e.target.checked })}
                      className="accent-[#2563EB] w-4 h-4"
                    />
                    <span>Verified PYQ Metadata</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Question (English) *
                  </label>
                  <textarea
                    rows={3}
                    value={form.questionEn}
                    onChange={(e) => setForm({ ...form, questionEn: e.target.value })}
                    placeholder="Enter question text in English..."
                    className={textareaCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Question (Hindi)
                  </label>
                  <textarea
                    rows={3}
                    value={form.questionHi}
                    onChange={(e) => setForm({ ...form, questionHi: e.target.value })}
                    placeholder="हिंदी में प्रश्न (खाली छोड़ने पर English उपयोग होगा)..."
                    className={textareaCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-elevated)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--er-accent-text)]">
                        Option {String.fromCharCode(65 + idx)}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--er-text)] cursor-pointer">
                        <input
                          type="radio"
                          name="correctIndex"
                          checked={form.correctIndex === idx}
                          onChange={() => setForm({ ...form, correctIndex: idx })}
                          className="accent-[#2563EB]"
                        />
                        <span>Correct Answer</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={form.optionsEn[idx]}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...form.optionsEn] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setForm({ ...form, optionsEn: next });
                      }}
                      placeholder={`Option ${String.fromCharCode(65 + idx)} (English) *`}
                      className={inputCls}
                      required
                    />
                    <input
                      type="text"
                      value={form.optionsHi[idx]}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...form.optionsHi] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setForm({ ...form, optionsHi: next });
                      }}
                      placeholder={`विकल्प ${String.fromCharCode(65 + idx)} (हिंदी)`}
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Verified Explanation (English) *
                  </label>
                  <textarea
                    rows={3}
                    value={form.explanationEn}
                    onChange={(e) => setForm({ ...form, explanationEn: e.target.value })}
                    placeholder="Step-by-step solution..."
                    className={textareaCls}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Verified Explanation (Hindi)
                  </label>
                  <textarea
                    rows={3}
                    value={form.explanationHi}
                    onChange={(e) => setForm({ ...form, explanationHi: e.target.value })}
                    placeholder="हिंदी में स्पष्टीकरण..."
                    className={textareaCls}
                  />
                </div>
              </div>

              {formStatus && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    formStatus.type === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                  }`}
                >
                  {formStatus.msg}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="er-btn-primary min-h-[46px] px-6 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{saving ? 'Saving...' : editingId ? 'Update Question' : 'Publish Question'}</span>
              </button>
            </form>
          )}

          {questionSubTab === 'bulk' && (
            <div className={`${cardCls} p-5 sm:p-6 space-y-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[var(--er-text)]">Bulk Question Upload</h2>
                  <p className="text-xs text-[var(--er-text-muted)]">
                    Import up to 250 verified questions at once via CSV or JSON.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTemplate('csv')}
                    className="er-press-btn min-h-[42px] px-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    <span>CSV Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate('json')}
                    className="er-press-btn min-h-[42px] px-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    <span>JSON Template</span>
                  </button>
                </div>
              </div>

              <label className="block p-6 rounded-2xl border-2 border-dashed border-[var(--er-border)] hover:border-[#2563EB] bg-[var(--er-elevated)] text-center cursor-pointer transition-colors">
                <Upload className="w-7 h-7 text-[var(--er-accent-text)] mx-auto mb-2" />
                <div className="text-sm font-bold text-[var(--er-text)]">
                  Select .CSV or .JSON question file
                </div>
                <div className="text-xs text-[var(--er-text-muted)] mt-1">
                  Validated server-side before inserting into SQLite question bank
                </div>
                <input
                  type="file"
                  accept=".csv,.json,application/json,text/csv"
                  onChange={handleBulkFileChange}
                  className="hidden"
                />
              </label>

              {bulkError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-400">
                  {bulkError}
                </div>
              )}
              {bulkSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-400">
                  {bulkSuccess}
                </div>
              )}

              {bulkPreview.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--er-accent-text)]">
                      Ready to import: {bulkPreview.length} questions
                    </span>
                    <button
                      type="button"
                      disabled={bulkUploading}
                      onClick={handleBulkImportCommit}
                      className="er-btn-primary min-h-[44px] px-5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{bulkUploading ? 'Uploading...' : `Import ${bulkPreview.length} Questions`}</span>
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto rounded-xl border border-[var(--er-border)] divide-y divide-[var(--er-border)]">
                    {bulkPreview.slice(0, 15).map((item, idx) => (
                      <div key={idx} className="p-3 text-xs flex items-center justify-between gap-3">
                        <div className="truncate text-[var(--er-text)] font-medium">
                          #{idx + 1}: {String(item.questionEn || 'Untitled')}
                        </div>
                        <span className="shrink-0 text-[var(--er-accent-text)] font-mono-num">
                          {String(item.subject || 'maths')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {questionSubTab === 'bank' && (
            <div className={`${cardCls} p-5 sm:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search questions by text, topic, or exam..."
                    className={`${inputCls} pl-10`}
                  />
                </div>
                <select
                  value={bankSourceFilter}
                  onChange={(e) => setBankSourceFilter(e.target.value as 'all' | 'sample' | 'admin')}
                  className={`${inputCls} w-auto min-w-[160px]`}
                >
                  <option value="all">All Sources ({questions.length})</option>
                  <option value="sample">Seed Bank</option>
                  <option value="admin">Admin Added</option>
                </select>
              </div>

              <div className="divide-y divide-[var(--er-border)] max-h-[540px] overflow-y-auto">
                {filteredBank.slice(0, 120).map((q) => (
                  <div key={q.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="text-[var(--er-accent-text)] uppercase">
                          {getSubjectLabel(q.subject, lang)}
                        </span>
                        <span className="text-[var(--er-text-muted)]">·</span>
                        <span className="text-[var(--er-text-secondary)]">{q.topic}</span>
                        {q.examName && (
                          <>
                            <span className="text-[var(--er-text-muted)]">·</span>
                            <span className="text-emerald-400">
                              {q.examName} {q.examYear > 0 ? q.examYear : ''}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--er-text)] font-medium line-clamp-2">
                        {getQuestionText(q, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(q)}
                        aria-label="Edit question"
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] text-[var(--er-text-secondary)] hover:text-[var(--er-accent-text)] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {confirmDeleteId === q.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="min-h-[38px] px-2.5 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(q.id)}
                          aria-label="Delete question"
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-rose-500/60 text-[var(--er-text-muted)] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== TAB 2: EXAM PATTERN CONFIGS ===================== */}
      {activeTab === 'exam_configs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 animate-section-enter">
          <div className={`${cardCls} p-4 space-y-2`}>
            <div className="flex items-center justify-between px-2 pb-2 border-b border-[var(--er-border)]">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                Supported Exam Blueprints
              </span>
              <button
                type="button"
                onClick={() => void loadExamConfigs()}
                className="p-1.5 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                aria-label="Refresh exam configs"
              >
                <RefreshCw className={`w-4 h-4 ${configBusy ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="space-y-1.5 max-h-[480px] overflow-y-auto">
              {examConfigs.map((cfg) => {
                const active = configDraft?.examCode === cfg.examCode;
                return (
                  <button
                    key={cfg.examCode}
                    type="button"
                    onClick={() => {
                      playSoundEffect('click');
                      setSelectedConfigCode(cfg.examCode);
                      setConfigDraft({ ...cfg });
                      setConfigNotice('');
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB]/12 border-[#2563EB] text-[var(--er-text)]'
                        : 'bg-[var(--er-elevated)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">{cfg.shortName}</span>
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          cfg.enabled ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {cfg.enabled ? 'Enabled' : 'Hidden'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--er-text-muted)] mt-0.5 font-mono-num">
                      {cfg.totalQuestions} Qs · {cfg.durationMinutes} min · +{cfg.marksPerCorrect}/-{cfg.negativeMarks}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2">
            {configDraft ? (
              <form onSubmit={handleSaveExamConfig} className={`${cardCls} p-5 sm:p-6 space-y-4`}>
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--er-border)]">
                  <div>
                    <div className="text-[11px] font-mono-num text-[var(--er-accent-text)]">
                      CODE: {configDraft.examCode} · GROUP: {configDraft.examGroup.toUpperCase()}
                    </div>
                    <h2 className="text-lg font-extrabold text-[var(--er-text)]">{configDraft.name}</h2>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={configDraft.enabled}
                      onChange={(e) => setConfigDraft({ ...configDraft, enabled: e.target.checked })}
                      className="accent-[#2563EB] w-4 h-4"
                    />
                    <span>Enabled in App</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">Full Title</label>
                    <input
                      type="text"
                      value={configDraft.name}
                      onChange={(e) => setConfigDraft({ ...configDraft, name: e.target.value })}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">Short Label</label>
                    <input
                      type="text"
                      value={configDraft.shortName}
                      onChange={(e) => setConfigDraft({ ...configDraft, shortName: e.target.value })}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                      Total Questions
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={250}
                      value={configDraft.totalQuestions}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, totalQuestions: Number(e.target.value) || 100 })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                      Duration (Minutes)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={240}
                      value={configDraft.durationMinutes}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, durationMinutes: Number(e.target.value) || 60 })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                      Marks per Correct
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min={0.5}
                      max={10}
                      value={configDraft.marksPerCorrect}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, marksPerCorrect: Number(e.target.value) || 1 })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                      Negative Marking
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={5}
                      value={configDraft.negativeMarks}
                      onChange={(e) =>
                        setConfigDraft({ ...configDraft, negativeMarks: Number(e.target.value) || 0 })
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">Description</label>
                  <input
                    type="text"
                    value={configDraft.description}
                    onChange={(e) => setConfigDraft({ ...configDraft, description: e.target.value })}
                    className={inputCls}
                  />
                </div>

                {configNotice && (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-400">
                    {configNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={configBusy}
                  className="er-btn-primary min-h-[46px] px-6 rounded-xl text-sm font-extrabold disabled:opacity-60 cursor-pointer"
                >
                  {configBusy ? 'Saving...' : 'Save Exam Blueprint'}
                </button>
              </form>
            ) : (
              <div className={`${cardCls} p-8 text-center text-xs text-[var(--er-text-muted)]`}>
                Select an exam configuration on the left to edit its pattern and marking scheme.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: DAILY AI MOCK TESTS ===================== */}
      {activeTab === 'daily_tests' && (
        <div className="space-y-5 animate-section-enter">
          <div className={`${cardCls} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--er-text)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--er-accent-text)]" />
                  <span>Generate Daily AI Practice Mock Paper</span>
                </h2>
                <p className="text-xs text-[var(--er-text-muted)] mt-0.5">
                  Synthesizes bilingual SSC/Railway questions via Gemini AI and stores them under `daily_papers`.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadDailyTests()}
                className="min-h-[40px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dailyBusy ? 'animate-spin' : ''}`} />
                <span>Refresh List</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={genExamCode}
                onChange={(e) => setGenExamCode(e.target.value)}
                className={inputCls}
              >
                {(examConfigs.length > 0
                  ? examConfigs
                  : [
                      { examCode: 'rrb_ntpc_cbt1', shortName: 'RRB NTPC CBT-1' },
                      { examCode: 'ssc_cgl', shortName: 'SSC CGL' },
                      { examCode: 'rrb_group_d', shortName: 'RRB Group D' },
                      { examCode: 'ssc_chsl', shortName: 'SSC CHSL' },
                    ]
                ).map((c) => (
                  <option key={c.examCode} value={c.examCode}>
                    {c.shortName}
                  </option>
                ))}
              </select>

              <select
                value={genBatchSize}
                onChange={(e) => setGenBatchSize(Number(e.target.value))}
                className={inputCls}
              >
                <option value={10}>10 Questions (Fast)</option>
                <option value={20}>20 Questions (Daily Batch)</option>
                <option value={25}>25 Questions (Sectional)</option>
                <option value={30}>30 Questions (Full Set)</option>
              </select>

              <button
                type="button"
                disabled={dailyBusy}
                onClick={() => void handleGenerateDailyPaper()}
                className="er-btn-primary min-h-[42px] px-5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{dailyBusy ? 'Generating...' : 'Generate Daily AI Paper'}</span>
              </button>
            </div>

            {dailyNotice && (
              <div className="p-3 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/35 text-xs font-semibold text-[var(--er-accent-text)]">
                {dailyNotice}
              </div>
            )}
          </div>

          <div className={`${cardCls} p-5 sm:p-6 space-y-3`}>
            <h3 className="text-sm font-extrabold text-[var(--er-text)]">
              Daily Papers Ledger ({dailyPapers.length})
            </h3>
            <div className="divide-y divide-[var(--er-border)]">
              {dailyPapers.map((p) => (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--er-text)]">{p.title}</span>
                      <span className="text-[10px] font-mono-num uppercase text-[var(--er-accent-text)]">
                        {p.paperDate} · {p.questionOrigin.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--er-text-muted)] font-mono-num">
                      {p.examName} · {p.totalQuestions} Qs · {p.durationMinutes} min · Generated by {p.generatedBy}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInspectPaper(p.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleDailyPaper(p.id, !p.published)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                        p.published
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)]'
                      }`}
                    >
                      {p.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{p.published ? 'Published' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>
              ))}
              {dailyPapers.length === 0 && (
                <div className="py-6 text-center text-xs text-[var(--er-text-muted)]">
                  No daily papers stored yet. Click Generate Daily AI Paper above.
                </div>
              )}
            </div>
          </div>

          {inspectPaper && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
              <div className={`${cardCls} w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden`}>
                <div className="p-4 sm:p-5 border-b border-[var(--er-border)] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono-num text-[var(--er-accent-text)]">
                      {inspectPaper.paperDate} · {inspectPaper.totalQuestions} Questions
                    </div>
                    <h3 className="text-base font-extrabold text-[var(--er-text)]">{inspectPaper.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectPaper(null)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-center text-[var(--er-text)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
                  {inspectPaper.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] space-y-1.5"
                    >
                      <div className="text-[11px] font-bold text-[var(--er-accent-text)]">
                        Q{idx + 1} · {q.subject.toUpperCase()} · {q.topic}
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--er-text)] font-medium">
                        {getQuestionText(q, lang)}
                      </p>
                      <div className="text-[11px] text-emerald-400">
                        Answer: Option {String.fromCharCode(65 + q.correctIndex)} ({q.optionsEn[q.correctIndex]})
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== TAB 4: USERS & MEMBERSHIP CONTROL ===================== */}
      {activeTab === 'users' && (
        <div className={`${cardCls} p-5 sm:p-6 space-y-4 animate-section-enter`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--er-text)]">
                Registered Students ({usersList.length})
              </h2>
              <p className="text-xs text-[var(--er-text-muted)]">
                Search accounts, verify emails, grant/revoke Premium plans, or suspend access.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Username, name, or email..."
                  className={`${inputCls} pl-9 w-60`}
                />
              </div>
              <button
                type="button"
                onClick={() => void loadUsers(userSearch)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${usersBusy ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {usersNotice && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-400">
              {usersNotice}
            </div>
          )}

          <div className="divide-y divide-[var(--er-border)]">
            {usersList.map((u) => {
              const rawPlan = grantPlanByUser[u.id] || u.premiumPlanId;
              const chosenPlan = rawPlan && rawPlan !== 'plan_12m' ? rawPlan : 'plan_6m';
              const userDevices = devicesByUser[u.id];
              return (
                <div key={u.id} className="py-4 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[var(--er-text)]">
                          {u.displayName}
                        </span>
                        <span className="text-xs font-mono-num text-[var(--er-accent-text)]">
                          {u.id}
                        </span>
                        {u.isPremium && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                            <Crown className="w-3 h-3" /> PRO ({u.premiumPlanId || 'Active'})
                          </span>
                        )}
                        {u.isSuspended && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
                            <ShieldAlert className="w-3 h-3" /> SUSPENDED
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--er-text-secondary)] flex flex-wrap items-center gap-3">
                        <span>{u.email || 'No email'}</span>
                        <span className={u.emailVerified ? 'text-emerald-400' : 'text-amber-400'}>
                          {u.emailVerified ? 'Email Verified' : 'Unverified'}
                        </span>
                        <span>Target: {u.targetExam}</span>
                        <span className="font-mono-num">
                          Mocks: {u.mockCount} · Best: {u.bestScore}
                        </span>
                      </div>
                      {u.premiumExpiresAt && (
                        <div className="text-[11px] text-[var(--er-text-muted)] font-mono-num">
                          Expires: {new Date(u.premiumExpiresAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          if (devicesByUser[u.id] !== undefined) {
                            setDevicesByUser((prev) => ({ ...prev, [u.id]: undefined }));
                            return;
                          }
                          const r = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}/devices`, {
                            headers: adminHeaders(),
                          });
                          if (r.ok) {
                            const dd = await r.json();
                            setDevicesByUser((prev) => ({
                              ...prev,
                              [u.id]: Array.isArray(dd.devices) ? dd.devices : [],
                            }));
                          }
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                        <span>{userDevices ? `Hide Devices (${userDevices.length}/2)` : 'Devices'}</span>
                      </button>
                      {!u.emailVerified && (
                        <button
                          type="button"
                          onClick={() => void handlePatchUser(u.id, { emailVerified: true })}
                          className="min-h-[38px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MailCheck className="w-3.5 h-3.5" />
                          <span>Verify Email</span>
                        </button>
                      )}
                      <select
                        value={chosenPlan}
                        onChange={(e) =>
                          setGrantPlanByUser((prev) => ({
                            ...prev,
                            [u.id]: e.target.value as SubscriptionPlanId,
                          }))
                        }
                        className="min-h-[38px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)]"
                      >
                        <option value="plan_1m">₹99 · 1 Month</option>
                        <option value="plan_2m">₹179 · 2 Months</option>
                        <option value="plan_3m">₹299 · 3 Months</option>
                        <option value="plan_6m">₹499 · 6 Months</option>
                      </select>
                      {u.isPremium ? (
                        <button
                          type="button"
                          onClick={() => void handlePatchUser(u.id, { isPremium: false })}
                          className="min-h-[38px] px-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-bold text-amber-300 cursor-pointer"
                        >
                          Revoke Pro
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchUser(u.id, { isPremium: true, planId: chosenPlan })
                          }
                          className="er-btn-primary min-h-[38px] px-3.5 rounded-xl text-xs font-extrabold cursor-pointer"
                        >
                          Grant Pro
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void handlePatchUser(u.id, { isSuspended: !u.isSuspended })
                        }
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                          u.isSuspended
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        }`}
                      >
                        {u.isSuspended ? 'Restore' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                  {userDevices && (
                    <div className="p-3 rounded-xl bg-[var(--er-elevated)] border border-[var(--er-border)] space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--er-text)]">
                          Authorized Devices ({userDevices.length}/2)
                        </span>
                        {userDevices.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}/devices/all`, {
                                method: 'DELETE',
                                headers: adminHeaders(),
                              });
                              if (r.ok) {
                                setDevicesByUser((prev) => ({ ...prev, [u.id]: [] }));
                                setUsersNotice(`Revoked all device sessions for @${u.username}.`);
                              }
                            }}
                            className="text-rose-400 font-bold cursor-pointer"
                          >
                            Revoke All
                          </button>
                        )}
                      </div>
                      {userDevices.length === 0 ? (
                        <div className="text-[var(--er-text-muted)]">No active sessions.</div>
                      ) : (
                        userDevices.map((dev) => (
                          <div
                            key={dev.sessionId}
                            className="flex items-center justify-between gap-2 py-1.5 border-t border-[var(--er-border)]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--er-text)] truncate">
                                {dev.deviceName}
                              </div>
                              <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                                {dev.ipAddress || 'Authorized Device'} · {new Date(dev.lastActiveAt).toLocaleString()}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await fetch(
                                  `/api/admin/users/${encodeURIComponent(u.id)}/devices/${encodeURIComponent(dev.sessionId)}`,
                                  { method: 'DELETE', headers: adminHeaders() }
                                );
                                if (r.ok) {
                                  const dd = await r.json();
                                  setDevicesByUser((prev) => ({
                                    ...prev,
                                    [u.id]: Array.isArray(dd.devices) ? dd.devices : [],
                                  }));
                                  setUsersNotice(`Device removed for @${u.username}.`);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-400 font-bold cursor-pointer shrink-0"
                            >
                              Revoke
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {usersList.length === 0 && (
              <div className="py-8 text-center text-xs text-[var(--er-text-muted)]">
                No matching student accounts found.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 5: PAYMENTS & REVENUE LEDGER ===================== */}
      {activeTab === 'payments' && (
        <div className="space-y-5 animate-section-enter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`${cardCls} p-5`}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                Verified Revenue
              </div>
              <div className="text-2xl font-extrabold font-mono-num text-[var(--er-accent-text)] mt-1">
                ₹{(totalRevenuePaise / 100).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-[var(--er-text-secondary)] mt-1">
                {paidCount} settled Razorpay orders
              </div>
            </div>
            <div className={`${cardCls} p-5`}>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                Payment Gateway
              </div>
              <div className="text-base font-extrabold text-[var(--er-text)] mt-1">
                {gatewayStatus?.configured ? 'Razorpay Live Ready' : 'Credentials Pending'}
              </div>
              <div className="text-xs text-[var(--er-text-secondary)] mt-1 font-mono-num">
                UPI: {gatewayStatus?.merchantUpiId || 'mikeyhume1@okaxis'}
              </div>
            </div>
            <div className={`${cardCls} p-5 flex items-center justify-between`}>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                  Webhook Verification
                </div>
                <div
                  className={`text-base font-extrabold mt-1 ${
                    gatewayStatus?.webhookConfigured ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {gatewayStatus?.webhookConfigured ? 'HMAC Secret Active' : 'Secret Not Set'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadPayments()}
                className="min-h-[42px] px-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${paymentsBusy ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className={`${cardCls} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-[var(--er-text)]">
                Payment Orders ({filteredOrders.length})
              </h2>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | PaymentOrderStatus)}
                className={`${inputCls} w-auto min-w-[160px]`}
              >
                <option value="all">All Statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="created">Created</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <div className="divide-y divide-[var(--er-border)]">
              {filteredOrders.map((o) => (
                <div key={o.orderId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--er-text)]">{o.planName}</span>
                      <span className="text-xs font-mono-num text-[var(--er-accent-text)]">
                        ₹{Math.round(o.amountPaise / 100)}
                      </span>
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          o.status === 'paid'
                            ? 'text-emerald-400'
                            : o.status === 'failed'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--er-text-secondary)]">
                      {o.username ? `@${o.username}` : o.actorId}
                      {o.email ? ` · ${o.email}` : ''}
                      {o.upiApp ? ` · ${o.upiApp.toUpperCase()}` : ''}
                    </div>
                    <div className="text-[11px] text-[var(--er-text-muted)] font-mono-num">
                      Order: {o.orderId} {o.paymentId ? `· Pay: ${o.paymentId}` : ''}
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-[var(--er-text-muted)] font-mono-num">
                    {new Date(o.paidAt || o.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
              {filteredOrders.length === 0 && (
                <div className="py-8 text-center text-xs text-[var(--er-text-muted)]">
                  No payment orders recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 6: LIVE NEWS & CURRENT AFFAIRS ===================== */}
      {activeTab === 'current_affairs' && (
        <div className="space-y-5 animate-section-enter">
          {/* Automation Controls */}
          <div className={`${cardCls} p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[var(--er-text)]">
                  Live Current Affairs RSS + Gemini Filter
                </h2>
                <p className="text-xs text-[var(--er-text-muted)]">
                  Official PIB, RBI, ISRO, MEA & UN RSS feeds filtered & summarized in bilingual exam format.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {liveCaConfig && (
                  <>
                    <select
                      value={liveCaConfig.refreshIntervalMinutes}
                      onChange={(e) =>
                        void handleSaveCaConfig({
                          ...liveCaConfig,
                          refreshIntervalMinutes: Number(e.target.value) || 8,
                        })
                      }
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)]"
                    >
                      <option value={5}>Auto-Sync: 5 min</option>
                      <option value={8}>Auto-Sync: 8 min</option>
                      <option value={10}>Auto-Sync: 10 min</option>
                      <option value={15}>Auto-Sync: 15 min</option>
                      <option value={30}>Auto-Sync: 30 min</option>
                    </select>
                    <button
                      type="button"
                      disabled={liveCaBusy}
                      onClick={() =>
                        void handleSaveCaConfig({
                          ...liveCaConfig,
                          autoRefreshEnabled: !liveCaConfig.autoRefreshEnabled,
                        })
                      }
                      className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        liveCaConfig.autoRefreshEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                      }`}
                    >
                      {liveCaConfig.autoRefreshEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{liveCaConfig.autoRefreshEnabled ? 'Auto-Sync ON' : 'Auto-Sync OFF'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={liveCaBusy}
                  onClick={async () => {
                    if (!adminToken) return;
                    setLiveCaBusy(true);
                    try {
                      const r = await fetch('/api/admin/ca/generate-pdfs', {
                        method: 'POST',
                        headers: adminHeaders(true),
                        body: JSON.stringify({ lang: 'bilingual' }),
                      });
                      const d = await r.json().catch(() => ({}));
                      setLiveCaNotice(
                        r.ok
                          ? `Rebuilt ${d.metas?.length || 4} Current Affairs PDFs (Daily, Weekly, Monthly, 6 Months).`
                          : d.error || 'Could not rebuild CA PDFs.'
                      );
                    } finally {
                      setLiveCaBusy(false);
                    }
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Rebuild 4 CA PDFs</span>
                </button>
                <button
                  type="button"
                  disabled={liveCaBusy}
                  onClick={() => void handleTriggerLiveCaRefresh()}
                  className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${liveCaBusy ? 'animate-spin' : ''}`} />
                  <span>{liveCaBusy ? 'Syncing...' : 'Sync Official RSS Now'}</span>
                </button>
              </div>
            </div>

            {liveCaNotice && (
              <div className="p-3 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/35 text-xs font-semibold text-[var(--er-accent-text)]">
                {liveCaNotice}
              </div>
            )}

            {/* Add RSS Feed */}
            <form onSubmit={handleAddCaFeed} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2">
              <input
                type="text"
                value={newFeedName}
                onChange={(e) => setNewFeedName(e.target.value)}
                placeholder="Source name (e.g. RBI Press)"
                className={`${inputCls} sm:col-span-3`}
                required
              />
              <input
                type="url"
                value={newFeedUrl}
                onChange={(e) => setNewFeedUrl(e.target.value)}
                placeholder="https://official.gov.in/rss.xml"
                className={`${inputCls} sm:col-span-4`}
                required
              />
              <select
                value={newFeedCat}
                onChange={(e) => setNewFeedCat(e.target.value as CurrentAffairsCategory)}
                className={`${inputCls} sm:col-span-3`}
              >
                {liveCaCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={liveCaBusy}
                className="er-btn-primary min-h-[42px] sm:col-span-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Rss className="w-3.5 h-3.5" />
                <span>Add Feed</span>
              </button>
            </form>

            {caFeeds.length > 0 && (
              <div className="divide-y divide-[var(--er-border)] border-t border-[var(--er-border)] pt-2">
                {caFeeds.map((f) => (
                  <div key={f.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-[var(--er-text)]">{f.sourceName}</span>
                      <span className="ml-2 text-[11px] text-[var(--er-accent-text)]">{f.defaultCategory}</span>
                      <div className="text-[11px] text-[var(--er-text-muted)] truncate max-w-md">{f.url}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleCaFeed(f)}
                        className={`min-h-[34px] px-3 rounded-lg border font-bold cursor-pointer ${
                          f.enabled
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)]'
                        }`}
                      >
                        {f.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCaFeed(f.id)}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-muted)] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        aria-label="Delete feed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live CA Articles */}
          <div className={`${cardCls} p-5 sm:p-6 space-y-3`}>
            <h3 className="text-sm font-extrabold text-[var(--er-text)]">
              Live Current Affairs Articles ({liveCaArticles.length})
            </h3>
            <div className="divide-y divide-[var(--er-border)] max-h-80 overflow-y-auto">
              {liveCaArticles.map((art) => (
                <div key={art.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="text-[var(--er-accent-text)]">{art.category}</span>
                      <span className="text-[var(--er-text-muted)]">· {art.sourceName}</span>
                      <span className="text-[var(--er-text-muted)]">· {art.publishedDate}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[var(--er-text)] mt-0.5">
                      {lang === 'hi' ? art.titleHi : art.titleEn}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleLiveCaArticle(art.id, !art.enabled)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        art.enabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)]'
                      }`}
                    >
                      {art.enabled ? 'Visible' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteLiveCaArticle(art.id)}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-muted)] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                      aria-label="Delete article"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {liveCaRuns.length > 0 && (
              <div className="pt-2 border-t border-[var(--er-border)] text-[11px] text-[var(--er-text-muted)] flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                <span>
                  Latest sync ({new Date(liveCaRuns[0].startedAt).toLocaleString()}): {liveCaRuns[0].status} ·{' '}
                  {liveCaRuns[0].publishedCount} published
                </span>
              </div>
            )}
          </div>

          {/* Manual Quick Current Affairs Brief */}
          <form onSubmit={handleAddCurrentAffair} className={`${cardCls} p-5 sm:p-6 space-y-4`}>
            <h3 className="text-sm font-extrabold text-[var(--er-text)]">Publish Manual Exam Note</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={caTitleEn}
                onChange={(e) => setCaTitleEn(e.target.value)}
                placeholder="Headline (English) *"
                className={inputCls}
                required
              />
              <input
                type="text"
                value={caTitleHi}
                onChange={(e) => setCaTitleHi(e.target.value)}
                placeholder="शीर्षक (हिंदी)"
                className={inputCls}
              />
              <textarea
                rows={2}
                value={caSummaryEn}
                onChange={(e) => setCaSummaryEn(e.target.value)}
                placeholder="Exam summary (English) *"
                className={textareaCls}
                required
              />
              <textarea
                rows={2}
                value={caSummaryHi}
                onChange={(e) => setCaSummaryHi(e.target.value)}
                placeholder="परीक्षा सारांश (हिंदी)"
                className={textareaCls}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={caCategory}
                onChange={(e) => setCaCategory(e.target.value)}
                className={`${inputCls} w-auto min-w-[200px]`}
              >
                {CA_CATEGORY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="er-btn-primary min-h-[42px] px-5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Publish Quick Note</span>
              </button>
              {caMsg && <span className="text-xs font-semibold text-emerald-400">{caMsg}</span>}
            </div>
            {currentAffairs.length > 0 && (
              <div className="divide-y divide-[var(--er-border)] pt-2">
                {currentAffairs.slice(0, 10).map((note) => (
                  <div key={note.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[var(--er-text)]">
                        {getCurrentAffairTitle(note, lang)}
                      </div>
                      <div className="text-[11px] text-[var(--er-text-secondary)]">
                        {getCurrentAffairSummary(note, lang)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCurrentAffair(note.id)}
                      className="p-2 rounded-lg text-[var(--er-text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* ===================== TAB 7: POPUP SETTINGS, DEFAULTS & API COST ===================== */}
      {activeTab === 'settings' && (
        <div className="space-y-5 animate-section-enter">
          {appSettings ? (
            <form onSubmit={handleSaveAppSettings} className={`${cardCls} p-5 sm:p-6 space-y-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-[var(--er-text)]">
                    Subscription Popup & Global App Defaults
                  </h2>
                  <p className="text-xs text-[var(--er-text-muted)]">
                    Control upgrade offer frequency, default appearance, and background workers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAppSettings()}
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${settingsBusy ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="min-h-[46px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-elevated)] flex items-center justify-between text-xs font-bold cursor-pointer">
                  <span>Popup Offer Enabled</span>
                  <input
                    type="checkbox"
                    checked={appSettings.popupConfig.enabled}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: { ...appSettings.popupConfig, enabled: e.target.checked },
                      })
                    }
                    className="accent-[#2563EB] w-4 h-4"
                  />
                </label>

                <label className="min-h-[46px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-elevated)] flex items-center justify-between text-xs font-bold cursor-pointer">
                  <span>Show Immediately After Login</span>
                  <input
                    type="checkbox"
                    checked={appSettings.popupConfig.showAfterLogin}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: { ...appSettings.popupConfig, showAfterLogin: e.target.checked },
                      })
                    }
                    className="accent-[#2563EB] w-4 h-4"
                  />
                </label>

                <label className="min-h-[46px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-elevated)] flex items-center justify-between text-xs font-bold cursor-pointer">
                  <span>Daily AI Mock Auto-Worker</span>
                  <input
                    type="checkbox"
                    checked={appSettings.dailyMockAutoEnabled}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        dailyMockAutoEnabled: e.target.checked,
                      })
                    }
                    className="accent-[#2563EB] w-4 h-4"
                  />
                </label>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Popup Cooldown (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={appSettings.popupConfig.cooldownHours}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: {
                          ...appSettings.popupConfig,
                          cooldownHours: Number(e.target.value) || 24,
                        },
                      })
                    }
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Max Popups Per Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={appSettings.popupConfig.maxPerDay}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: {
                          ...appSettings.popupConfig,
                          maxPerDay: Number(e.target.value) || 1,
                        },
                      })
                    }
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Default App Theme
                  </label>
                  <select
                    value={appSettings.defaultTheme}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        defaultTheme: e.target.value as AppTheme,
                      })
                    }
                    className={inputCls}
                  >
                    <option value="dark">Black & Yellow (Dark)</option>
                    <option value="light">Warm Daylight (Light)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Popup Headline
                  </label>
                  <input
                    type="text"
                    value={appSettings.popupConfig.headline}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: { ...appSettings.popupConfig, headline: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--er-text-secondary)] mb-1">
                    Discount / Offer Subnote
                  </label>
                  <input
                    type="text"
                    value={appSettings.popupConfig.discountNote}
                    onChange={(e) =>
                      setAppSettings({
                        ...appSettings,
                        popupConfig: { ...appSettings.popupConfig, discountNote: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Integration Status Row */}
              <div className="flex flex-wrap gap-3 text-xs pt-2 border-t border-[var(--er-border)]">
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    appSettings.googleClientId ? 'text-emerald-400' : 'text-[var(--er-text-muted)]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Google Sign-In: {appSettings.googleClientId ? 'Configured' : 'Set GOOGLE_CLIENT_ID in env'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    appSettings.emailServiceConfigured ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Email Verification Delivery:{' '}
                  {appSettings.emailServiceConfigured ? 'SMTP Configured' : 'In-App Code Preview Mode'}
                </span>
              </div>

              {settingsNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-400">
                  {settingsNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={settingsBusy}
                className="er-btn-primary min-h-[46px] px-6 rounded-xl text-sm font-extrabold disabled:opacity-60 cursor-pointer"
              >
                {settingsBusy ? 'Saving...' : 'Save Global Settings'}
              </button>
            </form>
          ) : (
            <div className={`${cardCls} p-8`}>
              <div className="h-32 rounded-xl er-skeleton" />
            </div>
          )}

          {/* Gemini API Usage & Cost Tracker */}
          {apiUsage && (
            <div className={`${cardCls} p-5 sm:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-extrabold text-[var(--er-text)]">
                  Gemini AI Usage & Estimated Cost
                </h3>
                <div className="flex flex-wrap gap-4 text-xs font-mono-num">
                  <span className="text-[var(--er-text-secondary)]">
                    Calls: <strong className="text-[var(--er-text)]">{apiUsage.totalCalls}</strong>
                  </span>
                  <span className="text-[var(--er-text-secondary)]">
                    Tokens: <strong className="text-[var(--er-text)]">{apiUsage.totalTokens.toLocaleString()}</strong>
                  </span>
                  <span className="text-[var(--er-accent-text)] font-bold">
                    Est. Cost: ${apiUsage.totalCostUsd.toFixed(4)}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[var(--er-border)]">
                {apiUsage.breakdown.map((row, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[var(--er-text)]">{row.feature}</span>
                      <span className="ml-2 text-[11px] font-mono-num text-[var(--er-text-muted)]">
                        ({row.model})
                      </span>
                    </div>
                    <div className="font-mono-num text-[var(--er-text-secondary)]">
                      {row.calls} calls · {Number(row.tokens).toLocaleString()} tok ·{' '}
                      <span className="text-[var(--er-accent-text)]">${Number(row.cost).toFixed(4)}</span>
                    </div>
                  </div>
                ))}
                {apiUsage.breakdown.length === 0 && (
                  <div className="py-5 text-center text-xs text-[var(--er-text-muted)]">
                    No Gemini API calls logged yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
