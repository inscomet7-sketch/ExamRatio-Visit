import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type {
  DifficultyLevel,
  ExamConfig,
  Language,
  MockBoard,
  Question,
  SubjectKey,
  TopicCatalogSubject,
  TopicMockQuota,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';
import type { MockLaunchRequest } from './HomeDashboard.tsx';

interface TopicPracticeHubProps {
  lang: Language;
  studentToken: string | null;
  isPremium: boolean;
  onLaunchMock: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
  onNavigateSubscription: () => void;
}

const QUESTION_COUNT_OPTIONS = [20, 50, 100] as const;
const NEGATIVE_MARKING_OPTIONS = [0, 0.25, 0.33, 0.5, 1] as const;

export function TopicPracticeHub({
  lang,
  studentToken,
  isPremium,
  onLaunchMock,
  onNavigateSubscription,
}: TopicPracticeHubProps) {
  const [catalog, setCatalog] = useState<TopicCatalogSubject[]>([]);
  const [examConfigs, setExamConfigs] = useState<ExamConfig[]>([]);
  const [quota, setQuota] = useState<TopicMockQuota>({
    usedCount: 0,
    freeLimit: 1,
    remainingFree: isPremium ? 999 : 1,
    isPremium,
  });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  // Builder state
  const [selectedExamCode, setSelectedExamCode] = useState<string>('ssc_cgl');
  const [selectedSubject, setSelectedSubject] = useState<SubjectKey>('maths');
  const [selectedTopic, setSelectedTopic] = useState<string>('Percentage & Ratio');
  const [difficulty, setDifficulty] = useState<DifficultyLevel | 'Mixed'>('Mixed');
  const [questionCount, setQuestionCount] = useState<20 | 50 | 100>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(20);
  const [negativeMarks, setNegativeMarks] = useState<number>(0.5);

  const buildHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (json) h['Content-Type'] = 'application/json';
      if (studentToken) h.Authorization = `Bearer ${studentToken}`;
      return h;
    },
    [studentToken]
  );

  const loadHubData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = buildHeaders();
      const [catRes, cfgRes, qRes] = await Promise.all([
        fetch('/api/topics/catalog', { headers, credentials: 'include' }),
        fetch('/api/exam-configs', { headers, credentials: 'include' }),
        fetch('/api/topics/quota', { headers, credentials: 'include' }),
      ]);
      if (catRes.ok) {
        const d = (await catRes.json()) as { subjects?: TopicCatalogSubject[] };
        const list = Array.isArray(d.subjects) ? d.subjects : [];
        setCatalog(list);
        if (list.length > 0 && !list.some((s) => s.subject === selectedSubject)) {
          setSelectedSubject(list[0].subject);
          if (list[0].topics.length > 0) setSelectedTopic(list[0].topics[0].name);
        }
      }
      if (cfgRes.ok) {
        const d = (await cfgRes.json()) as { configs?: ExamConfig[] };
        const list = Array.isArray(d.configs) ? d.configs.filter((c) => c.enabled) : [];
        setExamConfigs(list);
        if (list.length > 0 && !list.some((c) => c.examCode === selectedExamCode)) {
          setSelectedExamCode(list[0].examCode);
        }
      }
      if (qRes.ok) {
        const d = (await qRes.json()) as TopicMockQuota;
        setQuota(d);
      }
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, selectedExamCode, selectedSubject]);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData, isPremium]);

  const activeSubjectObj = useMemo(
    () => catalog.find((s) => s.subject === selectedSubject) || catalog[0] || null,
    [catalog, selectedSubject]
  );

  const activeExamConfig = useMemo(
    () => examConfigs.find((c) => c.examCode === selectedExamCode) || null,
    [examConfigs, selectedExamCode]
  );

  useEffect(() => {
    if (!activeSubjectObj) return;
    if (!activeSubjectObj.topics.some((t) => t.name === selectedTopic)) {
      setSelectedTopic(activeSubjectObj.topics[0]?.name || '');
    }
  }, [activeSubjectObj, selectedTopic]);

  const handleExamChange = (code: string) => {
    setSelectedExamCode(code);
    const cfg = examConfigs.find((c) => c.examCode === code);
    if (cfg) {
      setNegativeMarks(Number(cfg.negativeMarks ?? 0.25));
    }
  };

  const handleQuestionCountChange = (count: 20 | 50 | 100) => {
    setQuestionCount(count);
    setDurationMinutes(count === 20 ? 20 : count === 50 ? 45 : 75);
  };

  const handleStartTopicMock = async () => {
    if (!selectedTopic) {
      setErrorMsg('Please select a topic first.');
      return;
    }
    setErrorMsg('');
    setGenerating(true);
    playSoundEffect('click');
    triggerHaptic(10);

    try {
      const res = await fetch('/api/topics/mock/generate', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          examCode: selectedExamCode,
          examName: activeExamConfig?.name || 'SSC & Railway',
          subject: selectedSubject,
          topic: selectedTopic,
          difficulty,
          questionCount,
          durationMinutes,
          negativeMarks,
          marksPerCorrect: activeExamConfig?.marksPerCorrect || 2,
          language: lang,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && data?.code === 'PREMIUM_REQUIRED') {
          setShowUpgradeModal(true);
          return;
        }
        setErrorMsg(data?.error || 'Could not generate topic-wise practice test.');
        return;
      }

      if (data.quota) {
        setQuota(data.quota as TopicMockQuota);
      }

      const payload = (data.testPayload && typeof data.testPayload === 'object' ? data.testPayload : data) as {
        pool?: Question[];
        questions?: Question[];
        title?: string;
        durationMinutes?: number;
        marksPerCorrect?: number;
        negativeMarks?: number;
      };
      const rawPool = Array.isArray(payload.pool)
        ? payload.pool
        : Array.isArray(payload.questions)
          ? payload.questions
          : Array.isArray(data.questions)
            ? (data.questions as Question[])
            : [];
      const seenTopicPrompts = new Set<string>();
      const pool = rawPool.filter((q) => {
        if (!q || !q.questionEn?.trim() || !Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
        const pk = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
        if (seenTopicPrompts.has(pk)) return false;
        seenTopicPrompts.add(pk);
        return true;
      });
      if (pool.length === 0) {
        setErrorMsg('No questions available for this topic yet.');
        return;
      }

      const board: MockBoard =
        activeExamConfig?.examGroup === 'railway'
          ? 'railway'
          : activeExamConfig?.examGroup === 'ssc'
            ? 'ssc'
            : 'other';

      onLaunchMock({
        mode: 'custom_pdf',
        examCode: selectedExamCode,
        customTest: {
          title:
            payload.title ||
            `${activeExamConfig?.shortName || 'Topic Practice'} — ${selectedTopic} (${pool.length} Qs)`,
          examCode: selectedExamCode,
          board,
          pool,
          durationMinutes: Number(payload.durationMinutes || durationMinutes),
          marksPerCorrect: Number(payload.marksPerCorrect || activeExamConfig?.marksPerCorrect || 2),
          negativeMarks: Number(payload.negativeMarks ?? negativeMarks),
          language: lang,
          paperType: 'custom_mock',
          originTag: 'mixed',
          mockToken: data.mockToken,
        },
      });
    } catch {
      setErrorMsg('Network error while generating your topic-wise test.');
    } finally {
      setGenerating(false);
    }
  };

  const freeTrialUsedOut = !isPremium && quota.remainingFree <= 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 space-y-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#2563EB]"
        />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Topic-Wise Practice Builder',
                    hi: 'टॉपिक-वाइज़ अभ्यास (Topic-wise Practice)',
                    bn: 'টপিক-ভিত্তিক অনুশীলন',
                    ta: 'தலைப்பு வாரியான பயிற்சி',
                  })}
                </h1>
                {isPremium ? (
                  <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-extrabold uppercase text-emerald-400 inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>UNLIMITED PRO</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded bg-[#2563EB]/12 border border-[#2563EB]/35 text-[10px] font-extrabold uppercase text-[var(--er-accent-text)] font-mono-num">
                    {quota.remainingFree > 0
                      ? `${quota.remainingFree} FREE TEST LEFT`
                      : 'FREE TRIAL USED · PRO NEEDED'}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
                {pickLang(lang, {
                  en: 'Pick Exam → Subject → Specific Topic → Difficulty → 20 / 50 / 100 Questions with custom timer & negative marking.',
                  hi: 'अपनी परीक्षा, विषय, विशिष्ट टॉपिक, कठिनाई स्तर और 20 / 50 / 100 प्रश्नों का CBT टेस्ट तुरंत शुरू करें।',
                  bn: 'পরীক্ষা, বিষয়, নির্দিষ্ট টপিক এবং ২০ / ৫০ / ১০০ প্রশ্নের কাস্টম CBT টেস্ট তৈরি করুন।',
                  ta: 'தேர்வு, பாடம், குறிப்பிட்ட தலைப்பு மற்றும் 20 / 50 / 100 கேள்விகளுடன் CBT தேர்வு எழுதுங்கள்.',
                })}
              </p>
            </div>
          </div>

          {!isPremium && (
            <button
              type="button"
              onClick={onNavigateSubscription}
              className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>Unlock Unlimited Topic Mocks</span>
            </button>
          )}
        </div>

        {freeTrialUsedOut && (
          <div className="p-3.5 rounded-xl border border-amber-500/45 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start sm:items-center gap-2 text-amber-200">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                You have completed your <strong>1 FREE Topic-wise Practice test</strong>. Upgrade to ExamRatio Premium
                for unlimited 20, 50, and 100 question topic drills across all subjects.
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateSubscription}
              className="er-btn-primary min-h-[36px] px-4 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
            >
              Upgrade Now
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs font-medium text-rose-400">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          <div className="lg:col-span-4 h-80 rounded-2xl er-skeleton border border-[var(--er-border)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 8 Cols: Step-by-Step Selectors */}
          <div className="lg:col-span-8 space-y-5">
            {/* Step 1: Select Exam */}
            <section className="p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                  Step 1 · Select Target Exam
                </span>
                <span className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                  {examConfigs.length} Exams
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {examConfigs.map((cfg) => {
                  const active = cfg.examCode === selectedExamCode;
                  return (
                    <button
                      key={cfg.examCode}
                      type="button"
                      onClick={() => handleExamChange(cfg.examCode)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB]/12'
                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/45'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <ExamCategoryIcon
                          examCode={cfg.examCode}
                          name={cfg.name}
                          board={cfg.examGroup}
                          logoUrl={cfg.logoUrl}
                          size="xs"
                        />
                        <span className="text-xs font-bold text-[var(--er-text)] truncate">{cfg.shortName}</span>
                      </div>
                      <div className="text-[10px] font-mono-num text-[var(--er-text-muted)] mt-1">
                        +{cfg.marksPerCorrect} / -{cfg.negativeMarks}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 2: Select Subject */}
            <section className="p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3">
              <span className="block text-xs font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                Step 2 · Choose Subject
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {catalog.map((sub) => {
                  const active = sub.subject === selectedSubject;
                  return (
                    <button
                      key={sub.subject}
                      type="button"
                      onClick={() => setSelectedSubject(sub.subject)}
                      className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-xs font-bold text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text)] hover:border-[#2563EB]/50'
                      }`}
                    >
                      <div className="truncate">{sub.label}</div>
                      <div
                        className={`text-[10px] font-mono-num ${
                          active ? 'text-white/85' : 'text-[var(--er-text-muted)]'
                        }`}
                      >
                        {sub.topics.length} Topics
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 3: Select Specific Topic */}
            <section className="p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                  Step 3 · Pick Specific Topic ({activeSubjectObj?.label})
                </span>
                <span className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                  Bilingual EN + हिन्दी
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {(activeSubjectObj?.topics || []).map((tp) => {
                  const active = tp.name === selectedTopic;
                  return (
                    <button
                      key={tp.name}
                      type="button"
                      onClick={() => setSelectedTopic(tp.name)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                        active
                          ? 'border-[#2563EB] bg-[#2563EB]/12'
                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--er-text)] leading-snug">{tp.name}</span>
                        {active && <CheckCircle2 className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />}
                      </div>
                      <div className="text-[10px] font-mono-num text-[var(--er-text-muted)]">
                        Supports 20 / 50 / 100 Qs
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 4 Cols: Test Configuration & Launch */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="p-5 rounded-2xl bg-[var(--er-card)] border border-[#2563EB]/30 space-y-4 sticky top-20">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--er-border)]">
                <Layers className="w-5 h-5 text-[var(--er-accent-text)] shrink-0" />
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--er-text)]">Test Configuration</h2>
                  <p className="text-[11px] text-[var(--er-text-muted)] truncate">{selectedTopic || 'Select topic'}</p>
                </div>
              </div>

              {/* Difficulty */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--er-text-secondary)]">Difficulty Level</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['Mixed', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficulty(lvl)}
                      className={`min-h-[36px] rounded-lg border text-[11px] font-bold cursor-pointer ${
                        difficulty === lvl
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question Count */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--er-text-secondary)]">
                  Number of Questions (Strictly 20 / 50 / 100)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {QUESTION_COUNT_OPTIONS.map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => handleQuestionCountChange(cnt)}
                      className={`min-h-[42px] rounded-xl border font-mono-num text-xs font-extrabold cursor-pointer ${
                        questionCount === cnt
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text)]'
                      }`}
                    >
                      {cnt} Qs
                    </button>
                  ))}
                </div>
              </div>

              {/* Timer & Negative Marking */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--er-text-secondary)] inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    <span>Timer (Min)</span>
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Math.max(5, Math.min(180, Number(e.target.value) || 20)))}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] font-mono-num text-sm font-bold text-[var(--er-text)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--er-text-secondary)]">Negative Mark</label>
                  <select
                    value={negativeMarks}
                    onChange={(e) => setNegativeMarks(Number(e.target.value))}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] font-mono-num text-xs font-bold text-[var(--er-text)]"
                  >
                    {NEGATIVE_MARKING_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? 'No Negative (0)' : `-${n}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Summary Box */}
              <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--er-text-muted)]">Exam Target</span>
                  <span className="font-bold text-[var(--er-text)]">{activeExamConfig?.shortName || 'SSC CGL'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--er-text-muted)]">Topic</span>
                  <span className="font-bold text-[var(--er-accent-text)] truncate max-w-[160px]">{selectedTopic}</span>
                </div>
                <div className="flex items-center justify-between font-mono-num">
                  <span className="text-[var(--er-text-muted)]">Pattern</span>
                  <span className="font-bold text-[var(--er-text)]">
                    {questionCount} Qs · {durationMinutes}m · -{negativeMarks}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={generating || !selectedTopic}
                onClick={() => void handleStartTopicMock()}
                className="er-btn-primary min-h-[48px] w-full rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {freeTrialUsedOut ? <Lock className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                <span>
                  {generating
                    ? 'Preparing CBT Test...'
                    : freeTrialUsedOut
                      ? 'Upgrade to Start More Topic Tests'
                      : `Start ${questionCount}Q Topic Test`}
                </span>
              </button>

              <div className="flex items-center gap-2 text-[11px] text-[var(--er-text-muted)]">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Includes live timer, question palette, bilingual toggle &amp; instant score review.</span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Free Limit Upgrade Prompt */}
      {showUpgradeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[18px] bg-[var(--er-card)] border border-[#2563EB]/40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 border border-[#2563EB]/35 text-[var(--er-accent-text)] flex items-center justify-center">
                <Crown className="w-6 h-6" />
              </div>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="p-2 rounded-xl border border-[var(--er-border)] text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                Free Topic Practice Completed
              </div>
              <h3 className="font-display text-lg font-bold text-[var(--er-text)]">
                Unlock Unlimited Topic-Wise Practice Tests
              </h3>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                Free accounts include 1 complete Topic-wise Mock Test. Upgrade to ExamRatio Premium to launch
                unlimited 20, 50, and 100 question drills across every topic in Maths, Reasoning, GK, Science &amp; English.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-2 text-xs text-[var(--er-text-secondary)]">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                <span>Unlimited 20 / 50 / 100 Qs Topic Practice Mocks</span>
              </div>
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Full PYQ Papers + 16-Category Digital Books Library</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                <span>VEDA AI Step-by-Step Solutions &amp; PDF Downloads</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowUpgradeModal(false);
                  onNavigateSubscription();
                }}
                className="er-btn-primary min-h-[42px] flex-1 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>View Premium Plans</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text-secondary)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
