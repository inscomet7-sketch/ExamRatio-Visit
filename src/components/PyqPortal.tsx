import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Lightbulb,
  Lock,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrainFront,
  XCircle,
} from 'lucide-react';
import {
  getQuestionExplanation,
  getQuestionOptions,
  getQuestionText,
  pickLang,
  t,
} from '../data/i18n.ts';
import { getDifficultyLabel, getSubjectLabel, getTopicLabel } from '../data/topics.ts';
import type { Language, PracticeMode, Question, SubjectKey } from '../types/exam.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { QuestionVisual } from './QuestionVisual.tsx';

interface PyqPortalProps {
  lang: Language;
  questions: Question[];
  isPremium?: boolean;
  onNavigateSubscription?: () => void;
  onSolvingActiveChange?: (active: boolean) => void;
  onRecordAttempt: (
    questionId: string,
    selectedIndex: number,
    isCorrect: boolean,
    mode: PracticeMode,
    timeSpentSec: number
  ) => void;
  onAskAiExplain?: (question: Question, selectedIndex?: number | null) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const FREE_PYQ_SAMPLE_LIMIT = 3;

export function PyqPortal({
  lang,
  questions,
  isPremium = false,
  onNavigateSubscription,
  onSolvingActiveChange,
  onRecordAttempt,
  onAskAiExplain,
}: PyqPortalProps) {
  const [board, setBoard] = useState<'SSC' | 'Railway'>('SSC');
  const [selectedExam, setSelectedExam] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<SubjectKey | 'ALL'>('ALL');

  const [paperMode, setPaperMode] = useState(false);
  const [paperSubmitted, setPaperSubmitted] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    onSolvingActiveChange?.(paperMode);
    return () => onSolvingActiveChange?.(false);
  }, [paperMode, onSolvingActiveChange]);

  const [paperPool, setPaperPool] = useState<Question[] | null>(null);

  const isValidQ = (q: Question) => {
    if (!q || !q.questionEn || q.questionEn.trim().length < 5) return false;
    if (!Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
    const opts = q.optionsEn.map((o) => String(o || '').trim());
    if (opts.some((o) => !o) || new Set(opts.map((o) => o.toLowerCase())).size < 4) return false;
    return Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3;
  };

  const boardQuestions = useMemo(() => {
    const seen = new Set<string>();
    const out: Question[] = [];
    for (const q of questions) {
      if (q.examCategory !== board || !isValidQ(q)) continue;
      const pk = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(q.id) || seen.has(pk)) continue;
      seen.add(q.id);
      seen.add(pk);
      out.push(q);
    }
    return out;
  }, [questions, board]);

  const examNames = useMemo(
    () => Array.from(new Set(boardQuestions.map((q) => q.examName).filter(Boolean))).sort(),
    [boardQuestions]
  );

  const examYears = useMemo(
    () =>
      Array.from(new Set(boardQuestions.map((q) => q.examYear).filter((y) => y > 0))).sort(
        (a, b) => b - a
      ),
    [boardQuestions]
  );

  const filteredPyqs = useMemo(() => {
    return boardQuestions.filter((q) => {
      if (selectedExam !== 'ALL' && q.examName !== selectedExam) return false;
      if (selectedYear !== 'ALL' && String(q.examYear) !== selectedYear) return false;
      if (selectedSubject !== 'ALL' && q.subject !== selectedSubject) return false;
      return true;
    });
  }, [boardQuestions, selectedExam, selectedYear, selectedSubject]);

  const visiblePyqs = useMemo(() => {
    if (paperMode && paperPool && paperPool.length > 0) return paperPool;
    return isPremium ? filteredPyqs : filteredPyqs.slice(0, FREE_PYQ_SAMPLE_LIMIT);
  }, [paperMode, paperPool, filteredPyqs, isPremium]);

  const lockedPyqPreviews = useMemo(
    () => (isPremium ? [] : filteredPyqs.slice(FREE_PYQ_SAMPLE_LIMIT, FREE_PYQ_SAMPLE_LIMIT + 4)),
    [filteredPyqs, isPremium]
  );

  const lockedPyqCount = isPremium
    ? 0
    : Math.max(0, filteredPyqs.length - visiblePyqs.length);

  const startCompletePaper = () => {
    if (!isPremium) {
      onNavigateSubscription?.();
      return;
    }
    if (filteredPyqs.length === 0) return;

    const seenKeys = new Set<string>();
    const full100: Question[] = [];
    const addUnique = (q: Question) => {
      if (!isValidQ(q) || full100.length >= 100) return;
      const pk = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seenKeys.has(q.id) || seenKeys.has(pk)) return;
      seenKeys.add(q.id);
      seenKeys.add(pk);
      full100.push(q);
    };

    for (const q of filteredPyqs) addUnique(q);
    for (const q of boardQuestions) addUnique(q);
    for (const q of questions) addUnique(q);

    playSoundEffect('click');
    setPaperPool(full100);
    setAnswers({});
    setCurrentIdx(0);
    setPaperSubmitted(false);
    setPaperMode(true);
  };

  const handleSelectOption = (q: Question, idx: number) => {
    if (paperMode) {
      if (paperSubmitted) return;
      playSoundEffect('click');
      triggerHaptic(8);
      setAnswers((prev) => ({ ...prev, [q.id]: idx }));
    } else {
      if (answers[q.id] !== undefined) return;
      const isCorrect = idx === q.correctIndex;
      playSoundEffect(isCorrect ? 'correct' : 'wrong');
      triggerHaptic(isCorrect ? 12 : 20);
      setAnswers((prev) => ({ ...prev, [q.id]: idx }));
      onRecordAttempt(q.id, idx, isCorrect, 'pyq', 20);
    }
  };

  const handleSubmitPaper = () => {
    setPaperSubmitted(true);
    playSoundEffect('complete');
    triggerHaptic(18);
    visiblePyqs.forEach((q) => {
      const sel = answers[q.id];
      if (sel !== undefined) {
        onRecordAttempt(q.id, sel, sel === q.correctIndex, 'pyq', 25);
      }
    });
  };

  const paperCorrect = visiblePyqs.filter((q) => answers[q.id] === q.correctIndex).length;
  const paperAttempted = visiblePyqs.filter((q) => answers[q.id] !== undefined).length;
  const paperAccuracy = paperAttempted > 0 ? Math.round((paperCorrect / paperAttempted) * 100) : 0;

  const renderPyqMetaBadges = (q: Question) => {
    const hasVerifiedShift = Boolean(q.metadataVerified && q.examShift && q.examShift.trim());
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="px-2 py-0.5 rounded-lg bg-[#2563EB]/12 border border-[#2563EB]/35 font-semibold text-[var(--er-accent-text)]">
          {q.examName || (board === 'SSC' ? 'SSC PYQ' : 'Railway PYQ')}{' '}
          {q.examYear > 0
            ? `· ${q.examYear}`
            : `· ${pickLang(lang, {
                en: 'Year Unverified',
                hi: 'वर्ष असत्यापित',
                bn: 'সাল অযাচাইকৃত',
                ta: 'ஆண்டு சரிபார்க்கப்படாதது',
              })}`}
        </span>
        {hasVerifiedShift ? (
          <span className="px-2 py-0.5 rounded-lg bg-[#22C55E]/12 border border-[#22C55E]/40 text-[#22C55E] font-semibold inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            <span>{q.examShift}</span>
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-secondary)] inline-flex items-center gap-1">
            <ShieldAlert className="w-3 h-3 text-[var(--er-accent-text)]" />
            <span>
              {pickLang(lang, {
                en: 'Shift Unverified · Curated Pattern',
                hi: 'शिफ्ट असत्यापित · आधारित पैटर्न',
                bn: 'শিফট অযাচাইকৃত · প্যাটার্ন প্রশ্ন',
                ta: 'ஷிப்ட் சரிபார்க்கப்படாதது · மாதிரி',
              })}
            </span>
          </span>
        )}
        <span className="px-2 py-0.5 rounded-lg bg-[var(--er-bg)] border border-[var(--er-border)] text-[var(--er-text-secondary)]">
          {getSubjectLabel(q.subject, lang)} · {getTopicLabel(q.topic, lang)}
        </span>
        <span className="px-2 py-0.5 rounded-lg bg-[var(--er-bg)] border border-[var(--er-border)] text-[var(--er-text-muted)]">
          {getDifficultyLabel(q.difficulty, lang)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#2563EB]"
        />
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)] tracking-tight">
            {t(lang, 'previousYearTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1">
            {t(lang, 'previousYearSub')}
          </p>
        </div>

        {/* SSC vs Railway Section Switch */}
        <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              playSoundEffect('click');
              setBoard('SSC');
              setSelectedExam('ALL');
              setSelectedYear('ALL');
              setCurrentIdx(0);
              setPaperMode(false);
            }}
            className={`er-press-btn min-h-[38px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              board === 'SSC'
                ? 'bg-[#2563EB] text-white'
                : 'text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                en: 'SSC PYQs',
                hi: 'SSC पेपर',
                bn: 'SSC প্রশ্নপত্র',
                ta: 'SSC வினாக்கள்',
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              playSoundEffect('click');
              setBoard('Railway');
              setSelectedExam('ALL');
              setSelectedYear('ALL');
              setCurrentIdx(0);
              setPaperMode(false);
            }}
            className={`er-press-btn min-h-[38px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              board === 'Railway'
                ? 'bg-[#2563EB] text-white'
                : 'text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
            }`}
          >
            <TrainFront className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                en: 'Railway PYQs',
                hi: 'रेलवे पेपर',
                bn: 'রেলওয়ে প্রশ্নপত্র',
                ta: 'ரயில்வே வினாக்கள்',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Filters + Complete Paper Launch */}
      <div className="p-4 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select Exam"
            value={selectedExam}
            onChange={(e) => {
              setSelectedExam(e.target.value);
              setCurrentIdx(0);
            }}
            className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm text-[var(--er-text)]"
          >
            <option value="ALL">
              {pickLang(lang, {
                en: 'All Exams',
                hi: 'सभी परीक्षाएं',
                bn: 'সকল পরীক্ষা',
                ta: 'அனைத்துத் தேர்வுகள்',
              })}
            </option>
            {examNames.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Year"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(e.target.value);
              setCurrentIdx(0);
            }}
            className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm text-[var(--er-text)] font-mono-num"
          >
            <option value="ALL">
              {pickLang(lang, {
                en: 'All Years',
                hi: 'सभी वर्ष',
                bn: 'সকল বছর',
                ta: 'அனைத்து ஆண்டுகள்',
              })}
            </option>
            {examYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Subject"
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value as SubjectKey | 'ALL');
              setCurrentIdx(0);
            }}
            className="min-h-[42px] px-3 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm text-[var(--er-text)]"
          >
            <option value="ALL">
              {pickLang(lang, {
                en: 'All Subjects',
                hi: 'सभी विषय',
                bn: 'সকল বিষয়',
                ta: 'அனைத்துப் பாடங்கள்',
              })}
            </option>
            {(['maths', 'reasoning', 'gk', 'science', 'english'] as const).map((s) => (
              <option key={s} value={s}>
                {getSubjectLabel(s, lang)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3">
          <span className="text-xs font-mono-num text-[var(--er-text-muted)]">
            {isPremium
              ? `${filteredPyqs.length} PYQs`
              : `${visiblePyqs.length}/${filteredPyqs.length} PYQs`}
          </span>
          {!paperMode ? (
            <button
              type="button"
              onClick={startCompletePaper}
              disabled={isPremium && visiblePyqs.length === 0}
              className={`er-press-btn min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                isPremium
                  ? 'er-btn-primary'
                  : 'border border-[#2563EB]/45 bg-[var(--er-card-alt)] hover:border-[#2563EB] text-[var(--er-accent-text)]'
              }`}
            >
              {isPremium ? <Play className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>
                {isPremium
                  ? pickLang(lang, {
                      en: 'Attempt Complete Paper',
                      hi: 'पूर्ण पेपर हल करें',
                      bn: 'সম্পূর্ণ প্রশ্নপত্র সমাধান করুন',
                      ta: 'முழு வினாத்தாளைத் தீர்க்கவும்',
                    })
                  : pickLang(lang, {
                      en: 'Complete Paper (Premium)',
                      hi: 'पूर्ण पेपर (प्रीमियम)',
                      bn: 'সম্পূর্ণ প্রশ্নপত্র (প্রিমিয়াম)',
                      ta: 'முழு வினாத்தாள் (பிரீமியம்)',
                    })}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPaperMode(false);
                setPaperSubmitted(false);
              }}
              className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] cursor-pointer"
            >
              {pickLang(lang, {
                en: 'Exit Paper Mode',
                hi: 'अभ्यास मोड पर लौटें',
                bn: 'পেপার মোড থেকে বের হন',
                ta: 'தாள் முறையிலிருந்து வெளியேறு',
              })}
            </button>
          )}
        </div>
      </div>

      {/* Free Tier PYQ Sample Notice */}
      {!isPremium && (
        <div className="p-4 rounded-[18px] bg-[var(--er-card)] border border-[#2563EB]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Free PYQ Sample Mode',
                  hi: 'निःशुल्क PYQ सैंपल मोड',
                  bn: 'ফ্রি PYQ স্যাম্পল মোড',
                  ta: 'இலவச PYQ மாதிரி முறை',
                })}
              </div>
              <p className="text-xs text-[var(--er-text-secondary)] mt-0.5">
                {lockedPyqCount > 0
                  ? pickLang(lang, {
                      en: `Showing ${visiblePyqs.length} free sample questions. Upgrade to unlock all ${filteredPyqs.length} PYQs, Complete Paper Mode, and detailed explanations.`,
                      hi: `${visiblePyqs.length} निःशुल्क सैंपल प्रश्न उपलब्ध हैं। सभी ${filteredPyqs.length} PYQs, पूर्ण पेपर मोड और विस्तृत समाधान के लिए प्रीमियम लें।`,
                      bn: `${visiblePyqs.length}টি ফ্রি স্যাম্পল প্রশ্ন দেখানো হচ্ছে। সব ${filteredPyqs.length}টি PYQ, সম্পূর্ণ পেপার ও ব্যাখ্যার জন্য প্রিমিয়াম নিন।`,
                      ta: `${visiblePyqs.length} இலவச மாதிரி வினாக்கள் காட்டப்படுகின்றன. அனைத்து ${filteredPyqs.length} PYQs, முழுத் தாள் மற்றும் விளக்கங்களுக்கு பிரீமியம் பெறுங்கள்.`,
                    })
                  : pickLang(lang, {
                      en: 'Sample PYQs are free to solve. Upgrade to unlock the complete SSC & Railway PYQ question bank and detailed explanations.',
                      hi: 'सैंपल PYQs निःशुल्क हैं। पूर्ण SSC और रेलवे PYQ बैंक व विस्तृत समाधान के लिए प्रीमियम लें।',
                      bn: 'স্যাম্পল PYQ ফ্রি। সম্পূর্ণ SSC ও রেলওয়ে PYQ ব্যাংক ও ব্যাখ্যার জন্য প্রিমিয়াম নিন।',
                      ta: 'மாதிரி PYQs இலவசம். முழு SSC & ரயில்வே வினா வங்கி மற்றும் விளக்கங்களுக்கு பிரீமியம் பெறுங்கள்.',
                    })}
              </p>
            </div>
          </div>
          {onNavigateSubscription && (
            <button
              type="button"
              onClick={onNavigateSubscription}
              className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl er-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'Unlock Full PYQ Bank',
                  hi: 'पूर्ण PYQ बैंक अनलॉक करें',
                  bn: 'সম্পূর্ণ PYQ ব্যাংক আনলক করুন',
                  ta: 'முழு PYQ வங்கியைத் திற',
                })}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Complete Paper Mode vs Instant PYQ Practice */}
      {visiblePyqs.length === 0 ? (
        <div className="p-10 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] text-center text-sm text-[var(--er-text-muted)]">
          {pickLang(lang, {
            en: 'No previous year questions match this exam/year filter.',
            hi: 'इस संयोजन के लिए कोई पिछले वर्ष का प्रश्न नहीं मिला।',
            bn: 'এই পরীক্ষা বা বছরের ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।',
            ta: 'இந்தத் தேர்வு/ஆண்டு வடிப்பானுக்கு முந்தைய வினாக்கள் இல்லை.',
          })}
        </div>
      ) : paperMode ? (
        <div key={`pyq-paper-${board}`} className="animate-section-enter space-y-6">
          {paperSubmitted && (
            <div className="p-6 rounded-[18px] border border-[#2563EB]/45 bg-[var(--er-card)] grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-[var(--er-accent-text)] flex items-center gap-1 font-semibold">
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {pickLang(lang, { en: 'Score', hi: 'स्कोर', bn: 'স্কোর', ta: 'மதிப்பெண்' })}
                  </span>
                </div>
                <div className="text-2xl font-bold font-mono-num text-[var(--er-text)] mt-1">
                  {paperCorrect} / {visiblePyqs.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--er-text-muted)]">
                  {pickLang(lang, { en: 'Accuracy', hi: 'सटीकता', bn: 'নির্ভুলতা', ta: 'துல்லியம்' })}
                </div>
                <div className="text-2xl font-bold font-mono-num text-[var(--er-accent-text)] mt-1">
                  {paperAccuracy}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--er-text-muted)]">{t(lang, 'correct')}</div>
                <div className="text-2xl font-bold font-mono-num text-[#22C55E] mt-1">
                  {paperCorrect}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--er-text-muted)]">{t(lang, 'incorrect')}</div>
                <div className="text-2xl font-bold font-mono-num text-[#EF4444] mt-1">
                  {paperAttempted - paperCorrect}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {visiblePyqs.map((q, qIdx) => {
              const sel = answers[q.id];
              return (
                <div
                  key={q.id}
                  className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold text-[var(--er-accent-text)]">
                      Q{qIdx + 1}
                    </span>
                    {renderPyqMetaBadges(q)}
                  </div>
                  <p className="text-sm sm:text-base font-medium text-[var(--er-text)]">
                    {getQuestionText(q, lang)}
                  </p>
                  <QuestionVisual visualType={q.visualType} lang={lang} />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {getQuestionOptions(q, lang).map((opt, oIdx) => {
                      const isSel = sel === oIdx;
                      const isCorr = oIdx === q.correctIndex;
                      let cls =
                        'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)]';
                      if (paperSubmitted) {
                        if (isCorr) cls = 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]';
                        else if (isSel) cls = 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
                      } else if (isSel) {
                        cls = 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]';
                      }
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectOption(q, oIdx)}
                          disabled={paperSubmitted}
                          className={`min-h-[48px] p-3 rounded-2xl border text-left text-xs sm:text-sm font-medium flex items-center gap-2.5 cursor-pointer disabled:cursor-default ${cls}`}
                        >
                          <span className="font-mono-num font-bold">{OPTION_LETTERS[oIdx]}.</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {paperSubmitted && (
                    <div className="space-y-2.5">
                      <div className="px-3.5 py-2 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 text-xs font-semibold text-[#22C55E]">
                        {pickLang(lang, {
                          en: 'Correct Answer:',
                          hi: 'सही उत्तर:',
                          bn: 'সঠিক উত্তর:',
                          ta: 'சரியான விடை:',
                        })}{' '}
                        {OPTION_LETTERS[q.correctIndex]}. {getQuestionOptions(q, lang)[q.correctIndex]}
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs text-[var(--er-text-secondary)] flex items-start gap-2">
                        <Lightbulb className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                        <span>{getQuestionExplanation(q, lang)}</span>
                      </div>
                    </div>
                  )}
                  {onAskAiExplain && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => onAskAiExplain(q, sel ?? null)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#2563EB]/40 bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t(lang, 'aiExplainBtn')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!paperSubmitted && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmitPaper}
                className="min-h-[48px] px-6 py-3 rounded-xl er-btn-primary text-sm font-bold cursor-pointer"
              >
                {t(lang, 'submitTest')} ({paperAttempted}/{visiblePyqs.length})
              </button>
            </div>
          )}
        </div>
      ) : (
        (() => {
          const safeIdx = Math.min(currentIdx, visiblePyqs.length - 1);
          const q = visiblePyqs[safeIdx] || visiblePyqs[0];
          const sel = answers[q.id];
          const answered = sel !== undefined;
          return (
            <div
              key={`pyq-single-${board}`}
              className="animate-section-enter rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-7 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[var(--er-border)]">
                <span className="font-mono-num text-xs font-bold text-[var(--er-text)] shrink-0">
                  Q{safeIdx + 1}/{visiblePyqs.length}
                </span>
                {renderPyqMetaBadges(q)}
              </div>

              <p className="text-base sm:text-lg font-medium text-[var(--er-text)] leading-relaxed">
                {getQuestionText(q, lang)}
              </p>
              <QuestionVisual visualType={q.visualType} lang={lang} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {getQuestionOptions(q, lang).map((opt, idx) => {
                  const isSel = sel === idx;
                  const isCorr = idx === q.correctIndex;
                  let cls =
                    'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/70 text-[var(--er-text)]';
                  if (answered) {
                    if (isCorr) cls = 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]';
                    else if (isSel) cls = 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
                    else cls = 'border-[var(--er-border)] bg-[var(--er-card-alt)]/50 text-[var(--er-text-muted)]';
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectOption(q, idx)}
                      disabled={answered}
                      className={`min-h-[52px] p-3.5 rounded-2xl border text-left text-sm font-medium flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default transition-all active:scale-[0.99] ${cls}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-lg border border-current/25 flex items-center justify-center text-xs font-mono-num font-bold shrink-0">
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span>{opt}</span>
                      </div>
                      {answered && isCorr && <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0" />}
                      {answered && isSel && !isCorr && <XCircle className="w-5 h-5 text-[#EF4444] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {answered && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 text-xs sm:text-sm font-semibold text-[#22C55E]">
                  {pickLang(lang, {
                    en: 'Correct Answer:',
                    hi: 'सही उत्तर:',
                    bn: 'সঠিক উত্তর:',
                    ta: 'சரியான விடை:',
                  })}{' '}
                  {OPTION_LETTERS[q.correctIndex]}. {getQuestionOptions(q, lang)[q.correctIndex]}
                </div>
              )}

              {answered &&
                (isPremium ? (
                  <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs sm:text-sm text-[var(--er-text-secondary)] flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-[var(--er-text)] mr-1">
                        {t(lang, 'explanation')}:
                      </span>
                      {getQuestionExplanation(q, lang)}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-[var(--er-text-secondary)]">
                      <Lock className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[var(--er-text)]">
                          {pickLang(lang, {
                            en: 'Detailed PYQ Explanations (Premium)',
                            hi: 'विस्तृत PYQ समाधान (प्रीमियम)',
                            bn: 'বিস্তারিত PYQ ব্যাখ্যা (প্রিমিয়াম)',
                            ta: 'விரிவான PYQ விளக்கங்கள் (பிரீமியம்)',
                          })}
                        </span>
                        <p className="text-[11px] text-[var(--er-text-muted)] mt-0.5">
                          {pickLang(lang, {
                            en: 'Upgrade to ExamRatio Premium to view step-by-step explanations.',
                            hi: 'चरण-दर-चरण व्याख्या देखने के लिए प्रीमियम अनलॉक करें।',
                            bn: 'ধাপে ধাপে সমাধান দেখতে প্রিমিয়াম আনলক করুন।',
                            ta: 'படிப்படியான விளக்கங்களைக் காண பிரீமியத்தைத் திறக்கவும்.',
                          })}
                        </p>
                      </div>
                    </div>
                    {onNavigateSubscription && (
                      <button
                        type="button"
                        onClick={onNavigateSubscription}
                        className="er-press-btn min-h-[36px] px-3.5 py-1.5 rounded-xl er-btn-primary text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {pickLang(lang, {
                          en: 'Upgrade',
                          hi: 'अपग्रेड',
                          bn: 'আপগ্রেড',
                          ta: 'மேம்படுத்து',
                        })}
                      </button>
                    )}
                  </div>
                ))}

              {onAskAiExplain && (
                <div>
                  <button
                    type="button"
                    onClick={() => onAskAiExplain(q, sel ?? null)}
                    className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[#2563EB]/45 bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs sm:text-sm font-bold text-[var(--er-accent-text)] inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t(lang, 'aiExplainBtn')}</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[var(--er-border)]">
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setCurrentIdx((i) => Math.max(0, i - 1));
                  }}
                  disabled={safeIdx === 0}
                  className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{t(lang, 'prevQuestion')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setCurrentIdx((i) => Math.min(visiblePyqs.length - 1, i + 1));
                  }}
                  disabled={safeIdx >= visiblePyqs.length - 1}
                  className="er-press-btn min-h-[44px] px-5 py-2 rounded-xl er-btn-primary text-xs sm:text-sm font-bold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{t(lang, 'nextQuestion')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })()
      )}

      {/* Locked PYQ Previews for Free Tier */}
      {!isPremium && lockedPyqPreviews.length > 0 && !paperMode && (
        <section className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--er-text)] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>
                  {pickLang(lang, {
                    en: `Locked ${board} PYQ Bank Previews (+${lockedPyqCount} more)`,
                    hi: `लॉक्ड ${board} PYQ बैंक पूर्वावलोकन (+${lockedPyqCount} और)`,
                    bn: `লকড ${board} PYQ প্রিভিউ (+${lockedPyqCount}টি আরও)`,
                    ta: `பூட்டப்பட்ட ${board} PYQ முன்னோட்டங்கள் (+${lockedPyqCount})`,
                  })}
                </span>
              </h2>
              <p className="text-xs text-[var(--er-text-muted)] mt-0.5">
                {pickLang(lang, {
                  en: 'Upgrade to ExamRatio Premium to unlock every PYQ, Complete Paper Mode, and step-by-step solutions.',
                  hi: 'सभी PYQs, पूर्ण पेपर मोड और विस्तृत समाधान अनलॉक करने के लिए प्रीमियम लें।',
                  bn: 'সকল PYQ, সম্পূর্ণ পেপার মোড ও ধাপে ধাপে সমাধান আনলক করতে প্রিমিয়াম নিন।',
                  ta: 'அனைத்து PYQகள், முழுத் தாள் மற்றும் விளக்கங்களைத் திறக்க பிரீமியம் பெறுங்கள்.',
                })}
              </p>
            </div>
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl er-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, {
                    en: 'Upgrade Now',
                    hi: 'अभी अपग्रेड करें',
                    bn: 'এখনই আপগ্রেড করুন',
                    ta: 'இப்போதே மேம்படுத்து',
                  })}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {lockedPyqPreviews.map((lq) => (
              <div
                key={lq.id}
                className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  {renderPyqMetaBadges(lq)}
                  <p className="text-xs sm:text-sm font-medium text-[var(--er-text-secondary)] line-clamp-2">
                    {getQuestionText(lq, lang)}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--er-border)]">
                  <span className="text-[11px] font-semibold text-[var(--er-text-muted)] inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[var(--er-accent-text)]" />
                    <span>
                      {pickLang(lang, {
                        en: 'Answer & Explanation Locked',
                        hi: 'उत्तर व व्याख्या लॉक है',
                        bn: 'উত্তর ও ব্যাখ্যা লক করা',
                        ta: 'விடை & விளக்கம் பூட்டப்பட்டது',
                      })}
                    </span>
                  </span>
                  {onNavigateSubscription && (
                    <button
                      type="button"
                      onClick={onNavigateSubscription}
                      className="er-press-btn text-[11px] font-bold text-[var(--er-accent-text)] hover:underline cursor-pointer"
                    >
                      {pickLang(lang, {
                        en: 'Unlock →',
                        hi: 'अनलॉक →',
                        bn: 'আনলক →',
                        ta: 'திற →',
                      })}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
