import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flag,
  Grid,
  History,
  Languages,
  Lightbulb,
  Lock,
  Play,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  getQuestionExplanation,
  getQuestionOptions,
  getQuestionText,
  pickLang,
  SUPPORTED_LANGUAGES,
  t,
} from '../data/i18n.ts';
import {
  SUBJECTS,
  getDifficultyLabel,
  getSubjectLabel,
  getSubjectShortLabel,
  getTopicLabel,
} from '../data/topics.ts';
import type {
  DailyPaperPayload,
  DailyPaperSummary,
  ExamConfig,
  Language,
  MockAttempt,
  MockAttemptQuestionDetail,
  MockBoard,
  Question,
  StudentAchievement,
  SubjectKey,
  SubscriptionSnapshot,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { QuestionVisual } from './QuestionVisual.tsx';
import { StreakConfetti } from './StreakConfetti.tsx';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';
import type { MockLaunchRequest } from './HomeDashboard.tsx';

interface MockTestArenaProps {
  lang: Language;
  studentToken: string | null;
  questions: Question[];
  bookmarks: string[];
  quickLaunchTrigger?: number;
  launchRequest?: MockLaunchRequest | null;
  subscription?: SubscriptionSnapshot | null;
  onAuthorizeMock?: (board: MockBoard) => Promise<{ allowed: boolean; mockToken?: string }>;
  onActiveTestChange?: (active: boolean) => void;
  onNavigateSubscription?: () => void;
  onToggleBookmark: (questionId: string) => void;
  onCompleteMock: (
    attempt: MockAttempt
  ) => Promise<{
    newlyUnlockedAchievements?: StudentAchievement[];
    leaderboardRank?: number | null;
    previousRank?: number | null;
    rankImprovement?: number;
    normalizedScore?: number;
  } | void> | void;
  onAskAiExplain?: (question: Question, selectedIndex?: number | null) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

type ScoringScheme = 'ssc' | 'rrb' | 'none';

interface PendingTestPlan {
  paperId?: string;
  examCode?: string;
  paperType: NonNullable<MockAttempt['paperType']>;
  title: string;
  board: MockBoard;
  pool: Question[];
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  originTag: 'pyq' | 'mock_ai' | 'mixed';
  mockToken?: string;
  notice?: string | null;
  config?: ExamConfig;
}

export function MockTestArena({
  lang,
  studentToken,
  questions,
  bookmarks,
  quickLaunchTrigger = 0,
  launchRequest = null,
  subscription,
  onAuthorizeMock,
  onActiveTestChange,
  onNavigateSubscription,
  onToggleBookmark,
  onCompleteMock,
  onAskAiExplain,
}: MockTestArenaProps) {
  // Official Exam Configs & Participant Counts
  const [examConfigs, setExamConfigs] = useState<ExamConfig[]>([]);
  const [participantCounts, setParticipantCounts] = useState<{
    totalAttempts: number;
    byExamCode: Record<string, number>;
    byPaperType: Record<string, number>;
  }>({ totalAttempts: 0, byExamCode: {}, byPaperType: {} });
  const [selectedGroupTab, setSelectedGroupTab] = useState<'railway' | 'ssc' | 'other'>('railway');

  // Custom Mock Builder state
  const [selectedSubjects, setSelectedSubjects] = useState<SubjectKey[]>([
    'maths',
    'reasoning',
    'gk',
    'science',
    'english',
  ]);
  const [questionCount, setQuestionCount] = useState<number>(100);
  const [durationMin, setDurationMin] = useState<number>(60);
  const [scoringScheme, setScoringScheme] = useState<ScoringScheme>('ssc');
  const [customBoard, setCustomBoard] = useState<MockBoard>('ssc');
  const [launching, setLaunching] = useState<boolean>(false);
  const [quotaError, setQuotaError] = useState<string>('');

  // Active CBT State
  const [phase, setPhase] = useState<'setup' | 'instructions' | 'running' | 'result'>('setup');
  const [pendingPlan, setPendingPlan] = useState<PendingTestPlan | null>(null);
  const [testLang, setTestLang] = useState<Language>(lang);
  const [testQuestions, setTestQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [visitedFlags, setVisitedFlags] = useState<Record<string, boolean>>({});
  const [perQuestionSec, setPerQuestionSec] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [totalDurationSec, setTotalDurationSec] = useState<number>(0);
  const [showPaletteMobile, setShowPaletteMobile] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Result & Celebration State
  const [lastResult, setLastResult] = useState<MockAttempt | null>(null);
  const [animatedScore, setAnimatedScore] = useState<number>(0);
  const [celebrationConfetti, setCelebrationConfetti] = useState(false);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);
  const [unlockedAchievements, setUnlockedAchievements] = useState<StudentAchievement[]>([]);
  const [latestRank, setLatestRank] = useState<number | null>(null);
  const [latestRankImprovement, setLatestRankImprovement] = useState<number>(0);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'correct' | 'unattempted'>('all');

  // Daily AI Mock & 365-Day Test History state
  const [dailyAiExamCode, setDailyAiExamCode] = useState<string>('ssc_cgl');
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [historyExamFilter, setHistoryExamFilter] = useState<string>('all');
  const [historyDateFilter, setHistoryDateFilter] = useState<string>('');
  const [historyItems, setHistoryItems] = useState<DailyPaperSummary[]>([]);
  const [historyTotal, setHistoryTotal] = useState<number>(0);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const historySectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setTestLang(lang);
  }, [lang]);

  useEffect(() => {
    onActiveTestChange?.(phase === 'running');
    return () => onActiveTestChange?.(false);
  }, [phase, onActiveTestChange]);

  useEffect(() => {
    let active = true;
    const loadConfigs = async () => {
      try {
        const [cfgRes, cntRes] = await Promise.all([
          fetch('/api/exam-configs', {
            headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
          }),
          fetch('/api/tests/participant-counts', {
            headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
          }),
        ]);
        const data = await cfgRes.json().catch(() => null);
        if (active && cfgRes.ok && Array.isArray(data?.configs)) {
          setExamConfigs(data.configs as ExamConfig[]);
        }
        const cntData = await cntRes.json().catch(() => null);
        if (active && cntRes.ok && cntData) {
          setParticipantCounts({
            totalAttempts: Number(cntData.totalAttempts || 0),
            byExamCode: cntData.byExamCode || {},
            byPaperType: cntData.byPaperType || {},
          });
        }
      } catch {
        // fallback cleanly
      }
    };
    void loadConfigs();
    return () => {
      active = false;
    };
  }, []);

  const loadDailyHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const params = new URLSearchParams({ limit: '60' });
      if (historyExamFilter !== 'all') params.set('examCode', historyExamFilter);
      if (historyDateFilter) params.set('date', historyDateFilter);
      const res = await fetch(`/api/daily-tests/history?${params.toString()}`, { headers });
      const data = (await res.json().catch(() => ({}))) as {
        total?: number;
        items?: DailyPaperSummary[];
      };
      if (res.ok) {
        setHistoryItems(Array.isArray(data.items) ? data.items : []);
        setHistoryTotal(Number(data.total || 0));
      }
    } catch {
      // ignore
    } finally {
      setHistoryLoading(false);
    }
  }, [studentToken, historyExamFilter, historyDateFilter]);

  useEffect(() => {
    if (historyOpen) {
      void loadDailyHistory();
    }
  }, [historyOpen, loadDailyHistory]);

  const availablePool = useMemo(
    () => questions.filter((q) => selectedSubjects.includes(q.subject)),
    [questions, selectedSubjects]
  );

  const isPremium = Boolean(subscription?.isPremium);
  const freeSscRemaining = Math.max(0, (subscription?.freeSscLimit ?? 1) - (subscription?.freeSscUsed ?? 0));
  const freeRailwayRemaining = Math.max(
    0,
    (subscription?.freeRailwayLimit ?? 1) - (subscription?.freeRailwayUsed ?? 0)
  );

  const isBoardAllowed = useCallback(
    (board: MockBoard, skipQuotaCheck = false) => {
      if (skipQuotaCheck || isPremium) return true;
      if (board === 'ssc') return freeSscRemaining > 0;
      if (board === 'railway') return freeRailwayRemaining > 0;
      return freeSscRemaining > 0 || freeRailwayRemaining > 0;
    },
    [isPremium, freeSscRemaining, freeRailwayRemaining]
  );

  const prepareInstructions = useCallback(
    async (planInput: Omit<PendingTestPlan, 'mockToken'>, skipQuota = false) => {
      if (planInput.pool.length === 0 || launching) {
        if (planInput.pool.length === 0) {
          setQuotaError('No questions available in this category yet.');
        }
        return;
      }
      setQuotaError('');

      if (!isBoardAllowed(planInput.board, skipQuota)) {
        onNavigateSubscription?.();
        return;
      }

      let grantedToken: string | undefined;
      if (!skipQuota && onAuthorizeMock) {
        setLaunching(true);
        try {
          const authRes = await onAuthorizeMock(planInput.board);
          if (!authRes.allowed) {
            setQuotaError(
              'Free mock test quota reached for this category. Upgrade to ExamRatio Premium for unlimited CBT mocks.'
            );
            return;
          }
          grantedToken = authRes.mockToken;
        } finally {
          setLaunching(false);
        }
      }

      playSoundEffect('click');
      setPendingPlan({ ...planInput, mockToken: grantedToken });
      setPhase('instructions');
    },
    [launching, isBoardAllowed, onNavigateSubscription, onAuthorizeMock]
  );

  const launchDailyPaper = useCallback(
    async (
      type: 'daily_free_20' | 'daily_pyq' | 'daily_mock',
      examCode = 'rrb_ntpc_cbt1',
      opts?: { setNumber?: 1 | 2; requestedDate?: string }
    ) => {
      if (launching) return;
      setQuotaError('');
      setLaunching(true);
      try {
        const headers: Record<string, string> = {
          'X-ExamRatio-Client': getOrCreateClientId(),
        };
        if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
        const qs = new URLSearchParams();
        if (opts?.setNumber) qs.set('set', String(opts.setNumber));
        if (opts?.requestedDate) qs.set('date', opts.requestedDate);
        const qSuffix = qs.toString() ? `?${qs.toString()}` : '';
        const res = await fetch(
          `/api/daily-tests/paper/${encodeURIComponent(type)}/${encodeURIComponent(examCode)}${qSuffix}`,
          { headers }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.paper) {
          setQuotaError(data?.error || 'Could not load daily paper.');
          return;
        }
        const paper = data.paper as DailyPaperPayload;
        const board: MockBoard =
          examCode.startsWith('rrb') || examCode.startsWith('rpf')
            ? 'railway'
            : examCode === 'up_police'
            ? 'other'
            : 'ssc';
        const skipQuotaForDaily = type === 'daily_free_20' || type === 'daily_mock';
        setLaunching(false);
        await prepareInstructions(
          {
            paperId: paper.id,
            examCode: paper.examCode,
            paperType: type,
            title: paper.title,
            board,
            pool: paper.questions,
            durationMinutes: paper.durationMinutes,
            marksPerCorrect: paper.marksPerCorrect,
            negativeMarks: paper.negativeMarks,
            originTag: paper.questionOrigin === 'mock_ai' ? 'mock_ai' : 'pyq',
            notice: data.notice || null,
          },
          skipQuotaForDaily
        );
      } catch {
        setQuotaError('Network error while loading daily paper.');
      } finally {
        setLaunching(false);
      }
    },
    [launching, studentToken, prepareInstructions]
  );

  const launchOfficialConfig = useCallback(
    async (cfg: ExamConfig) => {
      const isValidQ = (q: Question): boolean => {
        if (!q || !q.questionEn || q.questionEn.trim().length < 5) return false;
        if (!Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
        const opts = q.optionsEn.map((o) => String(o || '').trim());
        if (opts.some((o) => !o) || new Set(opts.map((o) => o.toLowerCase())).size < 4) return false;
        return Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3;
      };
      const normKey = (q: Question) => q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');

      const board: MockBoard = cfg.examGroup === 'railway' ? 'railway' : cfg.examGroup === 'ssc' ? 'ssc' : 'other';
      const targetSubjects = Object.keys(cfg.subjectDistribution || {}) as SubjectKey[];
      const targetCount = Math.max(100, Number(cfg.totalQuestions || 100));
      let pool = questions.filter((q) => targetSubjects.includes(q.subject) && isValidQ(q));
      if (pool.length === 0) pool = questions.filter(isValidQ);

      // Distribute proportionally across target subjects, deduplicating strictly by ID & prompt
      const selected: Question[] = [];
      const usedIds = new Set<string>();
      const usedPrompts = new Set<string>();

      const pushUnique = (q: Question): boolean => {
        if (!isValidQ(q)) return false;
        const pk = normKey(q);
        if (usedIds.has(q.id) || usedPrompts.has(pk)) return false;
        usedIds.add(q.id);
        usedPrompts.add(pk);
        selected.push(q);
        return true;
      };

      for (const subj of targetSubjects) {
        const desired = Number(cfg.subjectDistribution[subj] || 0);
        const subjQs = pool.filter((q) => q.subject === subj).sort(() => Math.random() - 0.5);
        let pickedForSubj = 0;
        for (const q of subjQs) {
          if (pickedForSubj >= desired || selected.length >= targetCount) break;
          if (pushUnique(q)) pickedForSubj++;
        }
      }

      if (selected.length < targetCount) {
        for (const q of [...pool].sort(() => Math.random() - 0.5)) {
          if (selected.length >= targetCount) break;
          pushUnique(q);
        }
      }

      if (selected.length < targetCount) {
        for (const q of [...questions].filter(isValidQ).sort(() => Math.random() - 0.5)) {
          if (selected.length >= targetCount) break;
          pushUnique(q);
        }
      }

      await prepareInstructions({
        examCode: cfg.examCode,
        paperType: 'official_mock',
        title: `${cfg.name} (${cfg.shortName})`,
        board,
        pool: selected,
        durationMinutes: cfg.durationMinutes,
        marksPerCorrect: cfg.marksPerCorrect,
        negativeMarks: cfg.negativeMarks,
        originTag: 'mixed',
        config: cfg,
      });
    },
    [questions, prepareInstructions]
  );

  // Handle external launchRequest from HomeDashboard or PreviousYearPapersHub (PDF -> Mock)
  const prevLaunchNonce = useRef<number>(0);
  useEffect(() => {
    if (!launchRequest || launchRequest.nonce === prevLaunchNonce.current) return;
    prevLaunchNonce.current = launchRequest.nonce;
    if (phase !== 'setup') setPhase('setup');

    if (launchRequest.openDailyHistory) {
      if (launchRequest.examCode) setHistoryExamFilter(launchRequest.examCode);
      setHistoryOpen(true);
      window.setTimeout(() => {
        historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 160);
      return;
    }

    if (launchRequest.mode === 'custom_pdf' && launchRequest.customTest) {
      const ct = launchRequest.customTest;
      if (ct.language) {
        setTestLang(ct.language);
      }
      void prepareInstructions(
        {
          examCode: ct.examCode || 'pdf_mock',
          paperType: ct.paperType || 'pdf_mock',
          title: ct.title,
          board: ct.board || 'other',
          pool: ct.pool,
          durationMinutes: ct.durationMinutes,
          marksPerCorrect: ct.marksPerCorrect,
          negativeMarks: ct.negativeMarks,
          originTag: ct.originTag || 'pyq',
        },
        true
      );
    } else if (
      launchRequest.mode === 'daily_free_20' ||
      launchRequest.mode === 'daily_pyq' ||
      launchRequest.mode === 'daily_mock'
    ) {
      void launchDailyPaper(launchRequest.mode, launchRequest.examCode || 'rrb_ntpc_cbt1', {
        setNumber: launchRequest.setNumber,
        requestedDate: launchRequest.requestedDate,
      });
    } else if (launchRequest.mode === 'official' && launchRequest.examCode) {
      const cfg = examConfigs.find((c) => c.examCode === launchRequest.examCode);
      if (cfg) {
        void launchOfficialConfig(cfg);
      } else {
        void launchDailyPaper('daily_pyq', launchRequest.examCode);
      }
    }
  }, [launchRequest, phase, examConfigs, launchDailyPaper, launchOfficialConfig, prepareInstructions]);

  // Handle Quick Mock trigger
  const prevQuickTrigger = useRef(quickLaunchTrigger);
  useEffect(() => {
    if (quickLaunchTrigger > prevQuickTrigger.current && questions.length > 0 && phase === 'setup') {
      prevQuickTrigger.current = quickLaunchTrigger;
      const fallbackBoard: MockBoard = isBoardAllowed('ssc') ? 'ssc' : 'railway';
      const seenIds = new Set<string>();
      const seenPrompts = new Set<string>();
      const validUnique = [...questions]
        .sort(() => Math.random() - 0.5)
        .filter((q) => {
          if (!q || !q.questionEn || q.questionEn.trim().length < 5) return false;
          if (!Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
          const opts = q.optionsEn.map((o) => String(o || '').trim());
          if (opts.some((o) => !o) || new Set(opts.map((o) => o.toLowerCase())).size < 4) return false;
          if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return false;
          const pk = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
          if (seenIds.has(q.id) || seenPrompts.has(pk)) return false;
          seenIds.add(q.id);
          seenPrompts.add(pk);
          return true;
        });
      const drawn = validUnique.slice(0, Math.min(100, validUnique.length));
      void prepareInstructions({
        paperType: 'custom_mock',
        title: 'Quick All-Subject CBT Mock',
        board: fallbackBoard,
        pool: drawn,
        durationMinutes: 60,
        marksPerCorrect: 2,
        negativeMarks: 0.5,
        originTag: 'mixed',
      });
    }
  }, [quickLaunchTrigger, questions, phase, isBoardAllowed, prepareInstructions]);

  const beginLiveCbtTest = () => {
    if (!pendingPlan || pendingPlan.pool.length === 0) return;
    playSoundEffect('complete');
    triggerHaptic(15);
    const durSec = pendingPlan.durationMinutes * 60;
    setTestQuestions(pendingPlan.pool);
    setCurrentIdx(0);
    setAnswers({});
    setReviewFlags({});
    setVisitedFlags({ [pendingPlan.pool[0].id]: true });
    setPerQuestionSec({});
    setTotalDurationSec(durSec);
    setSecondsLeft(durSec);
    setShowSubmitConfirm(false);
    setShowPaletteMobile(false);
    setPhase('running');
  };

  const submitMock = useCallback(async () => {
    if (testQuestions.length === 0 || !pendingPlan) return;

    const posMark = pendingPlan.marksPerCorrect;
    const negMark = pendingPlan.negativeMarks;

    let correctCount = 0;
    let incorrectCount = 0;
    let attemptedCount = 0;

    const details: MockAttemptQuestionDetail[] = testQuestions.map((q) => {
      const sel = answers[q.id] ?? null;
      const isCorrect = sel !== null && sel === q.correctIndex;
      if (sel !== null) {
        attemptedCount++;
        if (isCorrect) correctCount++;
        else incorrectCount++;
      }
      return {
        questionId: q.id,
        selectedIndex: sel,
        correctIndex: q.correctIndex,
        isCorrect,
        markedForReview: Boolean(reviewFlags[q.id]),
        subject: q.subject,
        timeSpentSec: perQuestionSec[q.id] || 0,
      };
    });

    const rawScore = Number((correctCount * posMark - incorrectCount * negMark).toFixed(2));
    const maxScore = Number((testQuestions.length * posMark).toFixed(2));
    const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const timeTakenSec = Math.max(1, totalDurationSec - secondsLeft);

    const attempt: MockAttempt = {
      id: pendingPlan.paperId || `mock-${Date.now()}`,
      title: pendingPlan.title,
      examCode: pendingPlan.examCode,
      paperType: pendingPlan.paperType,
      subjects: Array.from(new Set(testQuestions.map((q) => q.subject))),
      totalQuestions: testQuestions.length,
      attemptedCount,
      correctCount,
      incorrectCount,
      score: rawScore,
      maxScore,
      accuracy,
      durationSec: totalDurationSec,
      timeTakenSec,
      details,
      completedAt: new Date().toISOString(),
      mockToken: pendingPlan.mockToken,
      board: pendingPlan.board,
    };

    playSoundEffect('complete');
    triggerHaptic(25);
    setLastResult(attempt);
    setAnimatedScore(0);
    setUnlockedAchievements([]);
    setLatestRank(null);
    setLatestRankImprovement(0);
    setPhase('result');
    setShowSubmitConfirm(false);
    setReviewFilter('all');
    setConfettiBurstKey((k) => k + 1);
    setCelebrationConfetti(true);

    const res = await onCompleteMock(attempt);
    if (res && typeof res === 'object') {
      if (Array.isArray(res.newlyUnlockedAchievements)) {
        setUnlockedAchievements(res.newlyUnlockedAchievements);
      }
      if (typeof res.leaderboardRank === 'number') {
        setLatestRank(res.leaderboardRank);
      }
      if (typeof res.rankImprovement === 'number') {
        setLatestRankImprovement(res.rankImprovement);
      }
    }
  }, [
    testQuestions,
    pendingPlan,
    answers,
    reviewFlags,
    perQuestionSec,
    totalDurationSec,
    secondsLeft,
    onCompleteMock,
  ]);

  // Countdown + per-question time tracker
  useEffect(() => {
    if (phase !== 'running') return;
    if (secondsLeft <= 0) {
      void submitMock();
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
      const q = testQuestions[currentIdx];
      if (q) {
        setPerQuestionSec((prev) => ({
          ...prev,
          [q.id]: (prev[q.id] || 0) + 1,
        }));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, secondsLeft, submitMock, testQuestions, currentIdx]);

  // Score count-up animation on completion
  useEffect(() => {
    if (phase !== 'result' || !lastResult) return;
    const target = lastResult.score;
    const start = performance.now();
    const duration = 680;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Number((target * eased).toFixed(2)));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, lastResult]);

  const toggleSubject = (key: SubjectKey) => {
    setSelectedSubjects((prev) => {
      if (prev.includes(key)) return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      return [...prev, key];
    });
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const navigateTo = (idx: number) => {
    if (idx < 0 || idx >= testQuestions.length) return;
    playSoundEffect('click');
    setCurrentIdx(idx);
    const q = testQuestions[idx];
    if (q) setVisitedFlags((prev) => ({ ...prev, [q.id]: true }));
  };

  // ===================== PHASE 1: MOCK LOBBY =====================
  if (phase === 'setup') {
    const filteredConfigs = examConfigs.filter((c) => c.examGroup === selectedGroupTab);
    const bothFreeMocksUsed = !isPremium && freeSscRemaining === 0 && freeRailwayRemaining === 0;

    return (
      <div className="space-y-7">
        {/* Header */}
        <section className="relative overflow-hidden rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA] absolute top-0 left-0 right-0" />
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
                {t(lang, 'mockTestsTitle')}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">{t(lang, 'mockTestsSub')}</p>
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs font-mono-num border-t sm:border-t-0 sm:border-l border-[var(--er-border)] pt-3 sm:pt-0 sm:pl-5 shrink-0">
            <div>
              <div className="text-[var(--er-text-muted)]">Question Bank</div>
              <div className="text-base font-bold text-[var(--er-accent-text)]">{questions.length} Qs</div>
            </div>
            <div>
              <div className="text-[var(--er-text-muted)]">Access</div>
              <div className="text-base font-bold text-[var(--er-text)]">
                {isPremium ? 'Unlimited' : `${freeSscRemaining + freeRailwayRemaining}/2 Free`}
              </div>
            </div>
          </div>
        </section>

        {/* Free Quota Notice */}
        {!isPremium && (
          <section className="p-5 rounded-2xl border border-[#2563EB]/45 bg-[var(--er-card)] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/45 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                {bothFreeMocksUsed ? <Lock className="w-5 h-5" /> : <Crown className="w-5 h-5" />}
              </div>
              <div className="space-y-1.5">
                <div className="text-sm font-bold text-[var(--er-text)]">
                  {bothFreeMocksUsed
                    ? 'Free Official Mock Quota Used (2/2) · Daily 20Q Practice Still Free'
                    : 'Free Membership: 2 Full Mock Tests (1 SSC + 1 Railway) + Daily 20Q Free Drill'}
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-mono-num">
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-secondary)]">
                    SSC Free Left: <strong className="text-[var(--er-accent-text)]">{freeSscRemaining}/1</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-secondary)]">
                    Railway Free Left:{' '}
                    <strong className="text-[var(--er-accent-text)]">{freeRailwayRemaining}/1</strong>
                  </span>
                </div>
              </div>
            </div>
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Unlock Unlimited Mocks</span>
              </button>
            )}
          </section>
        )}

        {quotaError && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs sm:text-sm text-rose-400 flex flex-wrap items-center justify-between gap-3">
            <span>{quotaError}</span>
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="er-btn-primary px-3.5 py-1.5 rounded-lg text-xs cursor-pointer"
              >
                Upgrade Now
              </button>
            )}
          </div>
        )}

        {/* Daily Tests Quick Row */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            disabled={launching}
            onClick={() => void launchDailyPaper('daily_free_20', 'daily_free_20')}
            className="er-press-card text-left p-5 rounded-2xl border border-[#2563EB]/50 bg-[var(--er-card)] space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold uppercase">
                Free Daily Practice
              </span>
              <span className="text-[11px] font-mono-num text-[var(--er-text-muted)] inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[var(--er-accent-text)]" />
                {participantCounts.byPaperType['daily_free_20'] || 0} attempts
              </span>
            </div>
            <h3 className="font-display text-base font-bold text-[var(--er-text)]">Daily 20Q Practice Test</h3>
            <p className="text-xs text-[var(--er-text-secondary)]">20 Questions · 15 Min · Always Free</p>
          </button>

          <button
            type="button"
            disabled={launching}
            onClick={() => void launchDailyPaper('daily_pyq', 'rrb_ntpc_cbt1')}
            className="er-press-card text-left p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded bg-[#2563EB]/12 text-[var(--er-accent-text)] text-[10px] font-bold uppercase">
                Verified PYQs
              </span>
              <span className="text-[11px] font-mono-num text-[var(--er-text-muted)] inline-flex items-center gap-1">
                <Users className="w-3 h-3 text-[var(--er-accent-text)]" />
                {participantCounts.byPaperType['daily_pyq'] || 0} attempts
              </span>
            </div>
            <h3 className="font-display text-base font-bold text-[var(--er-text)]">Today&apos;s PYQ Paper</h3>
            <p className="text-xs text-[var(--er-text-secondary)]">Authentic RRB NTPC / SSC Shift Questions</p>
          </button>
        </section>

        {/* Automated Daily AI Mock Tests (Free 50Q / Premium 2×100Q) + 365-Day Test History */}
        <section
          ref={historySectionRef}
          className="p-5 sm:p-6 rounded-2xl border border-[#2563EB]/45 bg-[var(--er-card)] space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-500 text-[10px] font-bold uppercase">
                  DAILY AI MOCKS
                </span>
                <span className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                  {isPremium
                    ? 'Premium: 2 Distinct Tests Daily (2 × 100 Qs)'
                    : 'Free: 1 Daily Test (50 Qs) · Pro: 2 × 100 Qs/day'}
                </span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)] mt-1">
                Today&apos;s AI Exam Mock Sets (Fresh Questions Daily)
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen((o) => !o)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#2563EB]/50 bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <History className="w-4 h-4" />
              <span>{historyOpen ? 'Hide 365-Day History' : '365-Day Test History'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ssc_cgl', 'SSC CGL'],
                ['rrb_ntpc_cbt1', 'RRB NTPC'],
                ['ssc_chsl', 'SSC CHSL'],
                ['rrb_group_d', 'RRB Group D'],
                ['rpf_constable', 'RPF Constable'],
                ['up_police', 'UP Police'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setDailyAiExamCode(code)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  dailyAiExamCode === code
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-emerald-500 uppercase">
                  Today Set 1 · {isPremium ? '100 Questions' : '50 Questions (Free)'}
                </div>
                <div className="text-sm font-bold text-[var(--er-text)] mt-0.5">
                  Daily Mock Set 1 ({dailyAiExamCode.replace(/_/g, ' ').toUpperCase()})
                </div>
              </div>
              <button
                type="button"
                disabled={launching}
                onClick={() => void launchDailyPaper('daily_mock', dailyAiExamCode, { setNumber: 1 })}
                className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start Set 1</span>
              </button>
            </div>

            <div className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#38BDF8] uppercase">
                  Today Set 2 · 100 Questions (Distinct Pool)
                </div>
                <div className="text-sm font-bold text-[var(--er-text)] mt-0.5">
                  Daily Mock Set 2 ({dailyAiExamCode.replace(/_/g, ' ').toUpperCase()})
                </div>
              </div>
              {isPremium ? (
                <button
                  type="button"
                  disabled={launching}
                  onClick={() => void launchDailyPaper('daily_mock', dailyAiExamCode, { setNumber: 2 })}
                  className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Start Set 2</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateSubscription?.()}
                  className="min-h-[40px] px-4 rounded-xl border border-[#2563EB]/60 bg-[var(--er-card)] text-[var(--er-accent-text)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Unlock Set 2</span>
                </button>
              )}
            </div>
          </div>

          {historyOpen && (
            <div className="pt-3 border-t border-[var(--er-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--er-text)]">
                  <Calendar className="w-4 h-4 text-[var(--er-accent-text)]" />
                  <span>1-Year Daily AI Test Archive ({historyTotal} saved tests)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={historyExamFilter}
                    onChange={(e) => setHistoryExamFilter(e.target.value)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)]"
                  >
                    <option value="all">All Exams</option>
                    <option value="ssc_cgl">SSC CGL</option>
                    <option value="rrb_ntpc_cbt1">RRB NTPC</option>
                    <option value="ssc_chsl">SSC CHSL</option>
                    <option value="rrb_group_d">RRB Group D</option>
                    <option value="rpf_constable">RPF Constable</option>
                    <option value="up_police">UP Police</option>
                  </select>
                  <input
                    type="date"
                    value={historyDateFilter}
                    onChange={(e) => setHistoryDateFilter(e.target.value)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] font-mono-num"
                  />
                  {historyDateFilter && (
                    <button
                      type="button"
                      onClick={() => setHistoryDateFilter('')}
                      className="text-[11px] font-semibold text-[var(--er-accent-text)] cursor-pointer"
                    >
                      Clear Date
                    </button>
                  )}
                </div>
              </div>

              {historyLoading ? (
                <div className="py-6 text-center text-xs text-[var(--er-text-muted)]">
                  Loading 365-day daily test history...
                </div>
              ) : historyItems.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--er-text-muted)]">
                  No archived daily tests found for this filter yet. Launch Today&apos;s Set 1 above to generate immediately.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
                  {historyItems.map((item) => {
                    const setN = item.setNumber === 2 ? 2 : 1;
                    const lockedSet = setN === 2 && !isPremium;
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex flex-col justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 font-mono-num text-[10px]">
                            <span className="font-bold text-[var(--er-accent-text)]">{item.paperDate}</span>
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[var(--er-accent-text)] font-bold">
                              Set {setN} · {isPremium ? item.totalQuestions : Math.min(50, item.totalQuestions)}Q
                            </span>
                          </div>
                          <div className="font-bold text-[var(--er-text)] mt-1 line-clamp-1">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[var(--er-text-muted)]">
                            {item.examName} · +{item.marksPerCorrect}/-{item.negativeMarks}
                          </div>
                        </div>
                        {lockedSet ? (
                          <button
                            type="button"
                            onClick={() => onNavigateSubscription?.()}
                            className="py-1.5 rounded-lg border border-[#2563EB]/50 text-[11px] font-bold text-[var(--er-accent-text)] inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Upgrade for Set 2</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={launching}
                            onClick={() =>
                              void launchDailyPaper('daily_mock', item.examCode, {
                                setNumber: setN,
                                requestedDate: item.paperDate,
                              })
                            }
                            className="er-btn-primary py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Attempt Paper</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Official Exam Patterns */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--er-text)]">
              Official CBT Exam Patterns
            </h2>
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)] self-start">
              {(
                [
                  ['railway', 'Railway (RRB)'],
                  ['ssc', 'SSC Exams'],
                  ['other', 'Police & State'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedGroupTab(tab)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    selectedGroupTab === tab
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[var(--er-text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredConfigs.map((cfg, cfgIdx) => {
              const board: MockBoard =
                cfg.examGroup === 'railway' ? 'railway' : cfg.examGroup === 'ssc' ? 'ssc' : 'other';
              const allowed = isBoardAllowed(board);
              const attemptsForExam = participantCounts.byExamCode[cfg.examCode] || 0;
              return (
                <div
                  key={cfg.examCode || `cfg_${cfgIdx}`}
                  className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col justify-between gap-4 hover:border-[#2563EB]/60 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                      <div className="flex items-center gap-2 min-w-0">
                        <ExamCategoryIcon
                          examCode={cfg.examCode}
                          name={cfg.name}
                          board={cfg.examGroup}
                          logoUrl={cfg.logoUrl}
                          size="xs"
                        />
                        <span className="font-bold text-[var(--er-accent-text)] truncate">
                          {cfg.shortName}
                        </span>
                      </div>
                      <span className="text-[var(--er-text-muted)] shrink-0">
                        {cfg.totalQuestions} Qs · {cfg.durationMinutes} min
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--er-text)]">{cfg.name}</h3>
                    <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">{cfg.description}</p>
                    {cfg.sectionRules && cfg.sectionRules.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {cfg.sectionTimingEnabled && (
                          <span className="px-2 py-0.5 rounded bg-sky-500/12 border border-sky-500/35 text-[10px] font-bold text-sky-400">
                            Sectional Timing
                          </span>
                        )}
                        {cfg.sectionRules.slice(0, 2).map((sr, srIdx) => (
                          <span
                            key={sr.id || sr.key || `${cfg.examCode}_${sr.label}_${srIdx}`}
                            className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px] font-mono-num text-[var(--er-text-secondary)]"
                          >
                            {sr.label}: {sr.questionCount}Q ({sr.negativeMarks === 0 ? '0 Neg' : `-${sr.negativeMarks}`})
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--er-text-muted)]">
                      <span>Marking: +{cfg.marksPerCorrect} / -{cfg.negativeMarks}</span>
                      <span className="inline-flex items-center gap-1 text-[var(--er-text-secondary)]">
                        <Users className="w-3 h-3 text-[var(--er-accent-text)]" />
                        {attemptsForExam.toLocaleString('en-IN')} attempts
                      </span>
                    </div>
                  </div>

                  {allowed ? (
                    <button
                      type="button"
                      disabled={launching || questions.length === 0}
                      onClick={() => void launchOfficialConfig(cfg)}
                      className="er-btn-primary min-h-[44px] w-full rounded-xl text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                    >
                      <Play className="w-4 h-4" />
                      <span>Start {cfg.shortName} CBT</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateSubscription?.()}
                      className="er-press-btn min-h-[44px] w-full rounded-xl border border-[#2563EB]/60 bg-[var(--er-card-alt)] text-[var(--er-accent-text)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-4 h-4" />
                      <span>Upgrade to Unlock</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Custom Mock Builder */}
        <section className="p-5 sm:p-7 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--er-text)]">
                Custom Mock Test Builder
              </h2>
              <p className="text-xs text-[var(--er-text-muted)]">
                Choose subjects, question count, time duration, and negative marking scheme
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-[var(--er-text-secondary)] block">Select Subjects</label>
              <div className="grid grid-cols-2 gap-2.5">
                {SUBJECTS.map((s) => {
                  const active = selectedSubjects.includes(s.key);
                  const countInSub = questions.filter((q) => q.subject === s.key).length;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleSubject(s.key)}
                      className={`min-h-[46px] px-3.5 py-2 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                      }`}
                    >
                      <span>{getSubjectShortLabel(s.key, lang)}</span>
                      <span className="font-mono-num text-xs opacity-85">{countInSub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--er-text-secondary)] block">Questions</label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="min-h-[46px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm font-mono-num text-[var(--er-text)]"
                >
                  {[5, 10, 15, 20, 30, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n} Qs
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--er-text-secondary)] block">Duration</label>
                <select
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="min-h-[46px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm font-mono-num text-[var(--er-text)]"
                >
                  {[5, 10, 15, 20, 30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--er-text-secondary)] block">Marking</label>
                <select
                  value={scoringScheme}
                  onChange={(e) => {
                    const next = e.target.value as ScoringScheme;
                    setScoringScheme(next);
                    if (next === 'ssc') setCustomBoard('ssc');
                    if (next === 'rrb') setCustomBoard('railway');
                  }}
                  className="min-h-[46px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm text-[var(--er-text)]"
                >
                  <option value="ssc">SSC (+2 / -0.5)</option>
                  <option value="rrb">RRB (+1 / -0.33)</option>
                  <option value="none">No Negative (+1 / 0)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--er-border)]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                {(['ssc', 'railway'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setCustomBoard(b)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      customBoard === b ? 'bg-[#2563EB] text-white' : 'text-[var(--er-text-secondary)]'
                    }`}
                  >
                    {b === 'ssc' ? 'SSC Track' : 'Railway Track'}
                  </button>
                ))}
              </div>
              <span className="text-xs text-[var(--er-text-muted)] font-mono-num">
                Pool: <strong className="text-[var(--er-text)]">{availablePool.length}</strong> Qs
              </span>
            </div>

            {isBoardAllowed(customBoard) ? (
              <button
                type="button"
                disabled={availablePool.length === 0 || launching}
                onClick={() => {
                  const seenKeys = new Set<string>();
                  const validUnique = [...availablePool]
                    .filter((q) => {
                      if (!q || !q.questionEn?.trim() || !Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
                      const k = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
                      if (seenKeys.has(k)) return false;
                      seenKeys.add(k);
                      return true;
                    })
                    .sort(() => Math.random() - 0.5);
                  if (validUnique.length < questionCount) {
                    for (const extra of [...questions].sort(() => Math.random() - 0.5)) {
                      if (validUnique.length >= questionCount) break;
                      if (!extra || !extra.questionEn?.trim() || !Array.isArray(extra.optionsEn) || extra.optionsEn.length !== 4) continue;
                      const k = extra.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
                      if (seenKeys.has(k)) continue;
                      seenKeys.add(k);
                      validUnique.push(extra);
                    }
                  }
                  const drawn = validUnique.slice(0, Math.min(questionCount, validUnique.length));
                  void prepareInstructions({
                    paperType: 'custom_mock',
                    title: `Custom ${customBoard === 'ssc' ? 'SSC' : 'Railway'} Mock Test`,
                    board: customBoard,
                    pool: drawn,
                    durationMinutes: durationMin,
                    marksPerCorrect: scoringScheme === 'ssc' ? 2 : 1,
                    negativeMarks: scoringScheme === 'ssc' ? 0.5 : scoringScheme === 'rrb' ? 0.33 : 0,
                    originTag: 'mixed',
                  });
                }}
                className="er-btn-primary min-h-[46px] px-6 rounded-xl text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Play className="w-4 h-4" />
                <span>Configure & Review Instructions</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateSubscription?.()}
                className="er-press-btn min-h-[46px] px-6 rounded-xl border border-[#2563EB]/60 bg-[var(--er-card-alt)] text-[var(--er-accent-text)] text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>Unlock Custom Mocks</span>
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // ===================== PHASE 2: PRE-TEST INSTRUCTIONS =====================
  if (phase === 'instructions' && pendingPlan) {
    return (
      <div className="animate-section-enter max-w-3xl mx-auto rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]" />
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-extrabold uppercase">
                  Official CBT Instructions
                </span>
                {pendingPlan.originTag === 'mock_ai' && (
                  <span className="px-2.5 py-0.5 rounded bg-sky-500/15 text-sky-500 text-[10px] font-bold uppercase">
                    MOCK QUESTIONS
                  </span>
                )}
                {pendingPlan.originTag === 'pyq' && (
                  <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold uppercase">
                    VERIFIED PYQs
                  </span>
                )}
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)]">
                {pendingPlan.title}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="er-press-btn px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          </div>

          {pendingPlan.notice && (
            <div className="p-3 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/35 text-xs text-[var(--er-accent-text)] font-medium">
              {pendingPlan.notice}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center font-mono-num">
            <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
              <div className="text-[11px] text-[var(--er-text-muted)]">Total Questions</div>
              <div className="text-xl font-extrabold text-[var(--er-text)] mt-1">{pendingPlan.pool.length}</div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
              <div className="text-[11px] text-[var(--er-text-muted)]">Total Marks</div>
              <div className="text-xl font-extrabold text-sky-400 mt-1">
                {Math.round(pendingPlan.pool.length * pendingPlan.marksPerCorrect * 100) / 100}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
              <div className="text-[11px] text-[var(--er-text-muted)]">Duration</div>
              <div className="text-xl font-extrabold text-[var(--er-accent-text)] mt-1">
                {pendingPlan.durationMinutes} min
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
              <div className="text-[11px] text-[var(--er-text-muted)]">Negative Marking</div>
              <div className="text-base sm:text-lg font-extrabold text-emerald-500 mt-1">
                +{pendingPlan.marksPerCorrect} / -{pendingPlan.negativeMarks}
              </div>
            </div>
          </div>

          {pendingPlan.config?.sectionRules && pendingPlan.config.sectionRules.length > 0 && (
            <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                <span>Official Section Rules &amp; Marking Breakdown</span>
                {pendingPlan.config.sectionTimingEnabled && (
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px]">
                    Sectional Timing Active
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {pendingPlan.config.sectionRules.map((sr, idx) => (
                  <div
                    key={sr.id || sr.key || `${sr.label}_${idx}`}
                    className="p-2.5 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-[var(--er-text)] truncate">{sr.label}</span>
                    <span className="font-mono-num text-[11px] text-[var(--er-text-secondary)] shrink-0">
                      {sr.questionCount}Q · +{sr.marksPerCorrect}/{sr.negativeMarks === 0 ? '0' : `-${sr.negativeMarks}`}
                      {sr.durationMinutes ? ` · ${sr.durationMinutes}m` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--er-text)]">
              CBT Question Palette Legend
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[var(--er-text-secondary)]">
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded bg-emerald-500 text-white font-bold flex items-center justify-center text-[10px]">
                  1
                </span>
                <span>Answered (counted in evaluation)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded bg-rose-500/25 border border-rose-500 text-rose-400 font-bold flex items-center justify-center text-[10px]">
                  2
                </span>
                <span>Visited &amp; Not Answered</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded bg-purple-500/25 border border-purple-500 text-purple-300 font-bold flex items-center justify-center text-[10px]">
                  3
                </span>
                <span>Marked for Review (unanswered)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="relative w-5 h-5 rounded bg-purple-600 text-white font-bold flex items-center justify-center text-[10px]">
                  4
                  <span className="w-2 h-2 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5" />
                </span>
                <span>Answered &amp; Marked for Review (considered for evaluation)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-text-muted)] font-bold flex items-center justify-center text-[10px]">
                  5
                </span>
                <span>Not Visited Yet</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--er-text)]">
              General SSC &amp; Railway Examination Instructions
            </div>
            <ul className="text-xs text-[var(--er-text-secondary)] space-y-1.5 list-disc pl-5">
              <li>Read each question carefully. Only one option out of A, B, C, D is correct.</li>
              <li>Click <strong>Save &amp; Next</strong> to save your answer and advance, or <strong>Mark for Review &amp; Next</strong> to revisit later.</li>
              <li>Use <strong>Clear Response</strong> anytime to deselect your chosen option on the current question.</li>
              <li>You can switch between English, Hindi, Bengali, and Tamil mid-exam without losing progress.</li>
              <li>The countdown clock warns in red during the last 5 minutes and auto-submits when time reaches 00:00.</li>
            </ul>
          </div>

          {/* Pre-Test Language Selection */}
          <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Languages className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
              <div>
                <div className="text-xs font-bold text-[var(--er-text)]">Choose Your Default Paper Language</div>
                <div className="text-[11px] text-[var(--er-text-muted)]">
                  Questions &amp; options will open in this language (can switch anytime during test)
                </div>
              </div>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setTestLang(l.code)}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                    testLang === l.code
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                  }`}
                >
                  {l.nativeName}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={beginLiveCbtTest}
            className="er-btn-primary min-h-[50px] w-full rounded-xl text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5" />
            <span>Start CBT Examination Now</span>
          </button>
        </div>
      </div>
    );
  }

  // ===================== PHASE 3: LIVE CBT ENGINE =====================
  if (phase === 'running') {
    const activeQ = testQuestions[currentIdx];
    const sel = activeQ ? answers[activeQ.id] : undefined;
    const isMarked = activeQ ? Boolean(reviewFlags[activeQ.id]) : false;

    const answeredCount = testQuestions.filter((q) => answers[q.id] !== undefined).length;
    const markedCount = testQuestions.filter((q) => reviewFlags[q.id]).length;
    const isFiveMinWarning = secondsLeft <= 300;
    const progressPct = Math.round(((currentIdx + 1) / Math.max(1, testQuestions.length)) * 100);

    const PaletteContent = (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--er-border)]">
          <h3 className="text-sm font-bold text-[var(--er-text)]">Question Palette</h3>
          <span className="text-xs font-mono-num font-bold text-[var(--er-accent-text)]">
            {answeredCount}/{testQuestions.length} Answered
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2 max-h-[46vh] overflow-y-auto pr-1">
          {testQuestions.map((q, idx) => {
            const hasAns = answers[q.id] !== undefined;
            const hasMark = Boolean(reviewFlags[q.id]);
            const isCurr = idx === currentIdx;
            const isVisited = Boolean(visitedFlags[q.id]);

            let cellCls = 'bg-[var(--er-card-alt)] text-[var(--er-text-muted)] border-[var(--er-border)]';
            if (hasAns && hasMark) {
              cellCls = 'bg-purple-600 text-white border-purple-400';
            } else if (hasAns) {
              cellCls = 'bg-emerald-500 text-white border-emerald-400';
            } else if (hasMark) {
              cellCls = 'bg-purple-500/20 text-purple-300 border-purple-400';
            } else if (isVisited) {
              cellCls = 'bg-rose-500/20 text-rose-400 border-rose-500/60';
            }

            return (
              <button
                key={`${q.id || 'q'}_${idx}`}
                type="button"
                onClick={() => {
                  navigateTo(idx);
                  setShowPaletteMobile(false);
                }}
                className={`relative h-10 rounded-xl border text-xs font-mono-num font-bold transition-all cursor-pointer ${cellCls} ${
                  isCurr ? 'ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[var(--er-card)]' : ''
                }`}
              >
                {idx + 1}
                {hasAns && hasMark && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[var(--er-border)] text-[11px] text-[var(--er-text-secondary)]">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500 shrink-0" />
            <span>Answered ({answeredCount})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-purple-500 shrink-0" />
            <span>Marked ({markedCount})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-rose-500/35 border border-rose-500 shrink-0" />
            <span>Not Answered</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] shrink-0" />
            <span>Not Visited</span>
          </div>
        </div>
      </div>
    );

    return (
      <div className="animate-section-enter space-y-4">
        {/* Sticky Exam Hall Bar */}
        <div className="rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-lg overflow-hidden">
          <div className="p-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--er-accent-text)] truncate">
                <span>{pendingPlan?.title}</span>
                {activeQ?.questionOrigin === 'mock_ai' && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[9px]">MOCK QUESTION</span>
                )}
              </div>
              <div className="text-sm sm:text-base font-extrabold font-mono-num text-[var(--er-text)] mt-0.5">
                Question {currentIdx + 1} / {testQuestions.length}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Bilingual Switcher inside CBT */}
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)]">
                <Languages className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                <select
                  aria-label="Test question language"
                  value={testLang}
                  onChange={(e) => setTestLang(e.target.value as Language)}
                  className="bg-transparent text-xs font-bold text-[var(--er-text)] focus:outline-none cursor-pointer"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#151515] text-white">
                      {l.shortCode}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className={`px-3.5 py-2 rounded-xl border font-mono-num text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 ${
                  isFiveMinWarning
                    ? 'border-rose-500 bg-rose-500/15 text-rose-400 animate-pulse'
                    : 'border-[#2563EB]/60 bg-[var(--er-card-alt)] text-[var(--er-accent-text)]'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatTimer(secondsLeft)}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowPaletteMobile(true)}
                className="lg:hidden min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Grid className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>Grid</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                {t(lang, 'submitTest')}
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full bg-[var(--er-track)]">
            <div className="h-full bg-[#2563EB] transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>

          {/* Official Subject-Wise Section Navigation Tabs */}
          {(() => {
            const presentSubjects = SUBJECTS.filter((s) => testQuestions.some((q) => q.subject === s.key));
            if (presentSubjects.length <= 1) return null;
            return (
              <div className="px-3.5 py-2.5 border-t border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center gap-2 overflow-x-auto">
                {presentSubjects.map((subj) => {
                  const subjQs = testQuestions.filter((q) => q.subject === subj.key);
                  const answeredSubj = subjQs.filter((q) => answers[q.id] !== undefined).length;
                  const firstIdx = testQuestions.findIndex((q) => q.subject === subj.key);
                  const isActiveSubj = activeQ?.subject === subj.key;
                  return (
                    <button
                      key={subj.key}
                      type="button"
                      onClick={() => {
                        if (firstIdx >= 0) navigateTo(firstIdx);
                      }}
                      className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isActiveSubj
                          ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-xs'
                          : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:border-[#2563EB] hover:text-[var(--er-text)]'
                      }`}
                    >
                      <span>{getSubjectShortLabel(subj.key, testLang)}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono-num text-[10px] font-extrabold ${
                          isActiveSubj ? 'bg-white/20 text-white' : 'bg-[var(--er-card-alt)] text-[var(--er-accent-text)]'
                        }`}
                      >
                        {answeredSubj}/{subjQs.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* Main 2-Column CBT Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-7 space-y-6">
            {activeQ && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--er-border)] text-xs text-[var(--er-text-muted)]">
                  <div className="font-semibold flex flex-wrap items-center gap-1.5">
                    <span className="text-[var(--er-accent-text)]">{getSubjectLabel(activeQ.subject, testLang)}</span>
                    <span>•</span>
                    <span className="text-[var(--er-text-secondary)]">{getTopicLabel(activeQ.topic, testLang)}</span>
                    <span>•</span>
                    <span>{getDifficultyLabel(activeQ.difficulty, testLang)}</span>
                  </div>
                  {isMarked && (
                    <span className="text-purple-400 font-bold inline-flex items-center gap-1">
                      <Flag className="w-3.5 h-3.5 fill-current" />
                      <span>Marked for Review</span>
                    </span>
                  )}
                </div>

                <p className="text-base sm:text-lg font-medium text-[var(--er-text)] leading-relaxed">
                  {getQuestionText(activeQ, testLang)}
                </p>
                <QuestionVisual visualType={activeQ.visualType} lang={testLang} />

                <div className="space-y-2.5">
                  {getQuestionOptions(activeQ, testLang).map((opt, idx) => {
                    const isSel = sel === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          triggerHaptic(8);
                          setAnswers((prev) => ({ ...prev, [activeQ.id]: idx }));
                        }}
                        className={`min-h-[52px] w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all active:scale-[0.99] flex items-center gap-3.5 cursor-pointer ${
                          isSel
                            ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-text)]'
                            : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/55 text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs font-mono-num font-bold shrink-0 ${
                            isSel
                              ? 'bg-[#2563EB] border-[#2563EB] text-white'
                              : 'border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-text-secondary)]'
                          }`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="text-sm font-medium">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {/* CBT Controls */}
                <div className="pt-4 border-t border-[var(--er-border)] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playSoundEffect('click');
                        setReviewFlags((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }));
                        if (currentIdx < testQuestions.length - 1) navigateTo(currentIdx + 1);
                      }}
                      className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        isMarked
                          ? 'border-purple-500 bg-purple-500/15 text-purple-300'
                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Mark for Review &amp; Next</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => {
                          const copy = { ...prev };
                          delete copy[activeQ.id];
                          return copy;
                        })
                      }
                      className="min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                    >
                      Clear Response
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigateTo(currentIdx - 1)}
                      disabled={currentIdx === 0}
                      className="er-press-btn min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>

                    {currentIdx < testQuestions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => navigateTo(currentIdx + 1)}
                        className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs sm:text-sm inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Save & Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowSubmitConfirm(true)}
                        className="er-press-btn min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold cursor-pointer"
                      >
                        Submit Test
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <aside className="hidden lg:block lg:col-span-4 p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] sticky top-20">
            {PaletteContent}
          </aside>
        </div>

        {/* Mobile Palette Drawer */}
        {showPaletteMobile && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--er-card)] p-5 border border-[var(--er-border)] max-h-[82vh] overflow-y-auto">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setShowPaletteMobile(false)}
                  className="p-2 rounded-lg text-[var(--er-text-muted)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {PaletteContent}
            </div>
          </div>
        )}

        {/* Submit Confirmation Modal */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--er-text)]">Submit Examination?</h3>
                  <p className="text-xs text-[var(--er-text-secondary)] font-mono-num mt-1">
                    Answered: {answeredCount}/{testQuestions.length} · Marked: {markedCount}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => void submitMock()}
                  className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs cursor-pointer"
                >
                  Confirm & Finish
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===================== PHASE 4: CELEBRATION & REAL DIAGNOSTIC INSIGHTS =====================
  if (!lastResult) return null;

  const skippedCount = lastResult.totalQuestions - lastResult.attemptedCount;
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, lastResult.accuracy)) / 100);

  const subjectBreakdown = SUBJECTS.map((subj) => {
    const qIds = new Set(testQuestions.filter((q) => q.subject === subj.key).map((q) => q.id));
    const subDetails = lastResult.details.filter((d) => qIds.has(d.questionId));
    if (subDetails.length === 0) return null;
    const correct = subDetails.filter((d) => d.isCorrect).length;
    const incorrect = subDetails.filter((d) => d.selectedIndex !== null && !d.isCorrect).length;
    const skipped = subDetails.filter((d) => d.selectedIndex === null).length;
    const attempted = subDetails.length - skipped;
    const acc = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const avgTime =
      subDetails.length > 0
        ? Math.round(subDetails.reduce((s, d) => s + (d.timeSpentSec || 0), 0) / subDetails.length)
        : 0;
    return {
      key: subj.key,
      label: getSubjectShortLabel(subj.key, lang),
      total: subDetails.length,
      correct,
      incorrect,
      skipped,
      attempted,
      accuracy: acc,
      avgTime,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  // Real-data-only actionable diagnostic insights
  const realImprovements: string[] = [];
  for (const sub of subjectBreakdown) {
    if (sub.incorrect > 0 && sub.accuracy < 65) {
      realImprovements.push(
        `${sub.label}: ${sub.accuracy}% accuracy (${sub.incorrect} wrong out of ${sub.attempted} attempted) — avoid blind guesses & revise core topics.`
      );
    } else if (sub.skipped > Math.ceil(sub.total / 2)) {
      realImprovements.push(
        `${sub.label}: ${sub.skipped} of ${sub.total} questions skipped — practice timed topic drills to improve attempt speed.`
      );
    } else if (sub.avgTime > 55) {
      realImprovements.push(
        `${sub.label}: averaging ${sub.avgTime}s/question — practice calculation shortcuts to save CBT time.`
      );
    }
  }
  const wrongTopicCounts = new Map<string, number>();
  lastResult.details.forEach((d) => {
    if (d.selectedIndex !== null && !d.isCorrect) {
      const q = testQuestions.find((item) => item.id === d.questionId);
      if (q) wrongTopicCounts.set(q.topic, (wrongTopicCounts.get(q.topic) || 0) + 1);
    }
  });
  const topMissedTopic = Array.from(wrongTopicCounts.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topMissedTopic) {
    realImprovements.unshift(
      `Focus on "${topMissedTopic[0]}" — ${topMissedTopic[1]} incorrect answer(s) came from this topic.`
    );
  }
  if (realImprovements.length === 0) {
    realImprovements.push(
      `Clean execution with ${lastResult.accuracy}% accuracy across ${lastResult.attemptedCount} attempted questions. Challenge yourself with a higher question count next!`
    );
  }

  const filteredReview = lastResult.details.filter((d) => {
    if (reviewFilter === 'incorrect') return d.selectedIndex !== null && !d.isCorrect;
    if (reviewFilter === 'correct') return d.isCorrect;
    if (reviewFilter === 'unattempted') return d.selectedIndex === null;
    return true;
  });

  return (
    <div className="animate-section-enter space-y-6">
      <StreakConfetti
        active={celebrationConfetti}
        burstKey={confettiBurstKey}
        onComplete={() => setCelebrationConfetti(false)}
      />

      {/* Celebration Banner + Count-Up Scorecard */}
      <section className="relative overflow-hidden rounded-2xl bg-[var(--er-card)] border border-[#2563EB]/50 p-6 sm:p-8 shadow-2xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA] absolute top-0 left-0 right-0" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            {/* Circular SVG Gauge */}
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center animate-pop-in">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 112 112">
                <circle cx="56" cy="56" r={ringRadius} fill="none" stroke="var(--er-track)" strokeWidth="9" />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={lastResult.accuracy >= 70 ? '#22C55E' : '#2563EB'}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold font-mono-num text-[var(--er-text)]">
                  {lastResult.accuracy}%
                </span>
                <span className="text-[10px] uppercase tracking-wider text-[var(--er-text-muted)]">Accuracy</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#2563EB] text-white text-xs font-extrabold uppercase tracking-wider animate-pop-in">
                <Trophy className="w-3.5 h-3.5" />
                <span>TEST COMPLETED!</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-extrabold font-mono-num text-[var(--er-text)]">
                {animatedScore}{' '}
                <span className="text-base sm:text-lg font-normal text-[var(--er-text-secondary)]">
                  / {lastResult.maxScore} marks
                </span>
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-500 font-bold">
                  {((lastResult.score / Math.max(1, lastResult.maxScore)) * 100).toFixed(1)} / 100 Normalized
                </span>
                {latestRank && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#2563EB]/12 border border-[#2563EB]/35 text-[var(--er-accent-text)] font-bold">
                    Rank #{latestRank}
                  </span>
                )}
                {latestRankImprovement > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 font-bold">
                    ↑ +{latestRankImprovement} Rank Improved
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] font-mono-num">
                {lastResult.title} · {formatTimer(lastResult.timeTakenSec)} taken
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="er-btn-primary min-h-[46px] px-5 rounded-xl text-sm cursor-pointer self-start lg:self-center shrink-0"
          >
            Take Another Mock
          </button>
        </div>

        {/* Sub-Metrics */}
        <div className="relative z-10 mt-6 pt-5 border-t border-[var(--er-border)] grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">Correct</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-500 mt-0.5">
              {lastResult.correctCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">Incorrect</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-rose-500 mt-0.5">
              {lastResult.incorrectCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">Skipped</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-text-secondary)] mt-0.5">
              {skippedCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">Attempted</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-accent-text)] mt-0.5">
              {lastResult.attemptedCount}/{lastResult.totalQuestions}
            </div>
          </div>
        </div>
      </section>

      {/* Newly Unlocked Achievements */}
      {unlockedAchievements.length > 0 && (
        <section className="p-5 rounded-2xl border border-[#2563EB] bg-[#2563EB]/10 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--er-accent-text)] inline-flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>Achievements Unlocked!</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unlockedAchievements.map((ach, achIdx) => (
              <div
                key={ach.code || `ach_${achIdx}`}
                className="p-3.5 rounded-xl bg-[var(--er-card)] border border-[#2563EB]/45 flex items-center gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--er-text)]">{ach.title}</div>
                  <div className="text-xs text-[var(--er-text-secondary)]">{ach.description}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* WHAT TO IMPROVE IN YOUR NEXT TEST (Real Computed Insights Only) */}
      <section className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-3">
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-[var(--er-accent-text)]" />
          <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-[var(--er-text)]">
            What to Improve in Your Next Test
          </h2>
        </div>
        <ul className="space-y-2 text-xs sm:text-sm text-[var(--er-text-secondary)]">
          {realImprovements.map((line, i) => (
            <li key={i} className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-md bg-[#2563EB] text-white font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Subject-Wise Breakdown */}
      {subjectBreakdown.length > 0 && (
        <section className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
          <h2 className="font-display text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--er-accent-text)]" />
            <span>Subject-Wise Breakdown</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subjectBreakdown.map((sub) => (
              <div
                key={sub.key}
                className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] space-y-2"
              >
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-bold text-[var(--er-text)]">{sub.label}</span>
                  <span className="font-mono-num text-[var(--er-text-secondary)]">
                    {sub.correct}/{sub.total} ({sub.accuracy}%) · {sub.avgTime}s/Q
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--er-track)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${sub.accuracy >= 75 ? 'bg-emerald-500' : 'bg-[#2563EB]'}`}
                    style={{ width: `${sub.attempted > 0 ? Math.max(6, sub.accuracy) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Question Review */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base sm:text-lg font-bold text-[var(--er-text)]">
          Detailed Answer Review
        </h2>
        <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
          {(
            [
              ['all', 'All'],
              ['incorrect', 'Incorrect'],
              ['correct', 'Correct'],
              ['unattempted', 'Skipped'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setReviewFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                reviewFilter === key ? 'bg-[#2563EB] text-white' : 'text-[var(--er-text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filteredReview.map((detail, detailIdx) => {
          const q = testQuestions.find((item) => item.id === detail.questionId);
          if (!q) return null;
          const isBookmarked = bookmarks.includes(q.id);
          return (
            <div
              key={`${detail.questionId || q.id}_${detailIdx}`}
              className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--er-text-muted)]">
                <div className="flex flex-wrap items-center gap-2">
                  {detail.isCorrect ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-500">
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </span>
                  ) : detail.selectedIndex !== null ? (
                    <span className="inline-flex items-center gap-1 font-bold text-rose-500">
                      <XCircle className="w-4 h-4" />
                      Incorrect
                    </span>
                  ) : (
                    <span className="font-bold">Unattempted</span>
                  )}
                  <span>•</span>
                  <span>{getSubjectLabel(q.subject, testLang)}</span>
                  <span>•</span>
                  <span>{getTopicLabel(q.topic, testLang)}</span>
                  {q.questionOrigin === 'mock_ai' && (
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-bold">
                      MOCK QUESTION
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleBookmark(q.id)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    isBookmarked
                      ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                  <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                </button>
              </div>

              <p className="text-sm sm:text-base font-medium text-[var(--er-text)] leading-relaxed">
                {getQuestionText(q, testLang)}
              </p>
              <QuestionVisual visualType={q.visualType} lang={testLang} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                {getQuestionOptions(q, testLang).map((opt, idx) => {
                  const isCorr = idx === q.correctIndex;
                  const isSel = idx === detail.selectedIndex;
                  let cls = 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]';
                  if (isCorr) cls = 'border-emerald-500 bg-emerald-500/12 text-emerald-500 font-semibold';
                  else if (isSel) cls = 'border-rose-500/70 bg-rose-500/12 text-rose-400';
                  return (
                    <div key={idx} className={`p-3 rounded-xl border ${cls}`}>
                      <span className="font-mono-num font-bold mr-2">{OPTION_LETTERS[idx]}.</span>
                      <span>{opt}</span>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs sm:text-sm text-[var(--er-text-secondary)] flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                <div>{getQuestionExplanation(q, testLang)}</div>
              </div>

              {onAskAiExplain && (
                <div>
                  <button
                    type="button"
                    onClick={() => onAskAiExplain(q, detail.selectedIndex)}
                    className="er-press-btn min-h-[40px] px-4 rounded-xl border border-[#2563EB]/55 bg-[var(--er-card-alt)] text-xs sm:text-sm font-bold text-[var(--er-accent-text)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t(lang, 'aiExplainBtn')}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
