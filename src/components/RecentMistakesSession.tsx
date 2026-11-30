import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  getQuestionExplanation,
  getQuestionOptions,
  getQuestionText,
  pickLang,
  t,
} from '../data/i18n.ts';
import { getSubjectLabel, getTopicLabel } from '../data/topics.ts';
import type {
  Language,
  PracticeMode,
  Question,
  WrongQuestionRecord,
} from '../types/exam.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { QuestionVisual } from './QuestionVisual.tsx';

interface RecentMistakesSessionProps {
  lang: Language;
  questions: Question[];
  wrongQuestions: WrongQuestionRecord[];
  sessionQuestionIds: string[];
  bookmarks: string[];
  onToggleBookmark: (questionId: string) => void;
  onMarkMastered: (questionId: string) => void;
  onRecordAttempt: (
    questionId: string,
    selectedIndex: number,
    isCorrect: boolean,
    mode: PracticeMode,
    timeSpentSec: number
  ) => void;
  onBackToDashboard: () => void;
  onStartPractice: () => void;
  onRefreshSession: () => void;
  onAskAiExplain?: (question: Question, selectedIndex?: number | null) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function RecentMistakesSession({
  lang,
  questions,
  wrongQuestions,
  sessionQuestionIds,
  bookmarks,
  onToggleBookmark,
  onMarkMastered,
  onRecordAttempt,
  onBackToDashboard,
  onStartPractice,
  onRefreshSession,
  onAskAiExplain,
}: RecentMistakesSessionProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, number>>({});
  const [masteredInSession, setMasteredInSession] = useState<Record<string, boolean>>({});
  const [questionStartTime, setQuestionStartTime] = useState<number>(() => Date.now());

  const sessionItems = useMemo(() => {
    const qMap = new Map(questions.map((q) => [q.id, q]));
    const wMap = new Map(wrongQuestions.map((w) => [w.questionId, w]));
    return sessionQuestionIds
      .map((id) => ({
        question: qMap.get(id),
        wrongRecord: wMap.get(id),
      }))
      .filter((item): item is { question: Question; wrongRecord: WrongQuestionRecord | undefined } =>
        Boolean(item.question)
      );
  }, [questions, wrongQuestions, sessionQuestionIds]);

  const answeredCount = sessionItems.filter((item) => selectedMap[item.question.id] !== undefined).length;
  const correctCount = sessionItems.filter(
    (item) => selectedMap[item.question.id] === item.question.correctIndex
  ).length;
  const allAnswered = sessionItems.length > 0 && answeredCount === sessionItems.length;
  const sessionAccuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  if (sessionItems.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
              {t(lang, 'recentMistakesTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
              {t(lang, 'recentMistakesSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs sm:text-sm font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {pickLang(lang, {
                en: 'Back to Dashboard',
                hi: 'डैशबोर्ड पर लौटें',
                bn: 'ড্যাশবোর্ডে ফিরুন',
                ta: 'டாஷ்போர்டுக்குத் திரும்பு',
              })}
            </span>
          </button>
        </div>

        <div className="p-8 sm:p-10 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-[#22C55E] mx-auto" />
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'No recent mistakes to review yet',
                hi: 'कोई हाल की गलती लंबित नहीं है',
                bn: 'পুনরালোচনার জন্য সাম্প্রতিক কোনো ভুল নেই',
                ta: 'சமீபத்திய தவறுகள் எதுவும் இல்லை',
              })}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--er-text-muted)] max-w-md mx-auto">
              {pickLang(lang, {
                en: 'Questions you miss during Previous Year Papers or Mock Tests automatically appear here as a quick 5-question review drill.',
                hi: 'पिछले वर्ष के पेपर या मॉक टेस्ट में जो प्रश्न गलत होंगे, उनमें से नवीनतम 5 प्रश्न स्वतः यहाँ जुड़ जाएंगे।',
                bn: 'বিগত বছরের প্রশ্ন বা মক টেস্টে ভুল হওয়া সর্বশেষ ৫টি প্রশ্ন স্বয়ংক্রিয়ভাবে এখানে যুক্ত হবে।',
                ta: 'முந்தைய வினாக்கள் அல்லது மாதிரித் தேர்வுகளில் தவறவிட்ட கடைசி 5 வினாக்கள் தானாகவே இங்கே தோன்றும்.',
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onStartPractice}
              className="er-press-btn min-h-[44px] px-5 py-2.5 rounded-xl er-btn-primary text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>{t(lang, 'navPyqs')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="er-press-btn min-h-[44px] px-5 py-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] cursor-pointer"
            >
              {t(lang, 'navDashboard')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const safeIdx = Math.min(currentIndex, sessionItems.length - 1);
  const activeItem = sessionItems[safeIdx];
  const q = activeItem.question;
  const selectedIdx = selectedMap[q.id];
  const answered = selectedIdx !== undefined;
  const isCorrect = answered && selectedIdx === q.correctIndex;
  const isBookmarked = bookmarks.includes(q.id);
  const isMastered = Boolean(masteredInSession[q.id]) || !activeItem.wrongRecord;

  const handleSelectOption = (idx: number) => {
    if (answered) return;
    const elapsed = Math.max(1, Math.round((Date.now() - questionStartTime) / 1000));
    const correct = idx === q.correctIndex;
    playSoundEffect(correct ? 'correct' : 'wrong');
    triggerHaptic(correct ? 12 : 18);
    setSelectedMap((prev) => ({ ...prev, [q.id]: idx }));
    onRecordAttempt(q.id, idx, correct, 'wrong_retry', elapsed);
  };

  const handleRestartMiniDrill = () => {
    playSoundEffect('click');
    setSelectedMap({});
    setMasteredInSession({});
    setCurrentIndex(0);
    setQuestionStartTime(Date.now());
    onRefreshSession();
  };

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]"
        />
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
            {t(lang, 'recentMistakesTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--er-accent-text)] mt-0.5 font-mono-num">
            {safeIdx + 1} / {sessionItems.length} ·{' '}
            {pickLang(lang, {
              en: 'Answered',
              hi: 'हल किए गए',
              bn: 'উত্তরিত',
              ta: 'பதிலளித்தவை',
            })}
            : {answeredCount}/{sessionItems.length} ·{' '}
            {pickLang(lang, {
              en: 'Accuracy',
              hi: 'सटीकता',
              bn: 'নির্ভুলতা',
              ta: 'துல்லியம்',
            })}
            : {sessionAccuracy}%
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs sm:text-sm font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {pickLang(lang, {
              en: 'Back to Dashboard',
              hi: 'डैशबोर्ड पर लौटें',
              bn: 'ড্যাশবোর্ডে ফিরুন',
              ta: 'டாஷ்போர்டுக்குத் திரும்பு',
            })}
          </span>
        </button>
      </div>

      {/* Quick Step Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {sessionItems.map((item, idx) => {
          const itemSel = selectedMap[item.question.id];
          const itemDone = itemSel !== undefined;
          const itemCorrect = itemDone && itemSel === item.question.correctIndex;
          const isCurrent = idx === safeIdx;
          return (
            <button
              key={item.question.id}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                setQuestionStartTime(Date.now());
              }}
              className={`er-press-btn min-h-[40px] min-w-[44px] px-3 py-1.5 rounded-xl border text-xs font-mono-num font-bold transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : itemDone
                  ? itemCorrect
                    ? 'border-[#22C55E]/60 bg-[#22C55E]/15 text-[#22C55E]'
                    : 'border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]'
                  : 'border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-text-secondary)]'
              }`}
            >
              Q{idx + 1}
            </button>
          );
        })}
      </div>

      {allAnswered && (
        <div className="p-5 rounded-[18px] border border-[#22C55E]/50 bg-[var(--er-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Mini-Practice Session Complete',
                hi: 'मिनी-अभ्यास सत्र पूर्ण!',
                bn: 'মিনি-অনুশীলন সেশন সম্পন্ন!',
                ta: 'சிறு பயிற்சி அமர்வு நிறைவடைந்தது!',
              })}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] font-mono-num">
              {pickLang(lang, { en: 'Score', hi: 'स्कोर', bn: 'স্কোর', ta: 'மதிப்பெண்' })}:{' '}
              {correctCount} / {sessionItems.length} ·{' '}
              {pickLang(lang, { en: 'Accuracy', hi: 'सटीकता', bn: 'নির্ভুলতা', ta: 'துல்லியம்' })}:{' '}
              {sessionAccuracy}%
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRestartMiniDrill}
              className="min-h-[40px] px-4 py-2 rounded-xl er-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'New 5-Question Set',
                  hi: 'नया 5-प्रश्न सेट',
                  bn: 'নতুন ৫টি প্রশ্নের সেট',
                  ta: 'புதிய 5-வினா தொகுப்பு',
                })}
              </span>
            </button>
            <button
              type="button"
              onClick={onBackToDashboard}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] cursor-pointer"
            >
              {pickLang(lang, { en: 'Done', hi: 'डैशबोर्ड पर जाएं', bn: 'সম্পন্ন', ta: 'முடிந்தது' })}
            </button>
          </div>
        </div>
      )}

      {/* Active Question Card */}
      <div className="p-5 sm:p-7 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--er-border)]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--er-text-muted)]">
            <span className="font-mono-num font-bold text-[var(--er-accent-text)]">
              Q{safeIdx + 1}/{sessionItems.length}
            </span>
            <span aria-hidden="true">•</span>
            <span className="text-[var(--er-text-secondary)]">
              {getSubjectLabel(q.subject, lang)}
            </span>
            <span aria-hidden="true">•</span>
            <span>{getTopicLabel(q.topic, lang)}</span>
            {activeItem.wrongRecord && (
              <>
                <span aria-hidden="true">•</span>
                <span className="font-mono-num text-[var(--er-accent-text)] font-bold">
                  {pickLang(lang, {
                    en: `Missed ${activeItem.wrongRecord.wrongCount}×`,
                    hi: `${activeItem.wrongRecord.wrongCount} बार गलत`,
                    bn: `${activeItem.wrongRecord.wrongCount} বার ভুল`,
                    ta: `${activeItem.wrongRecord.wrongCount} முறை தவறு`,
                  })}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(q.id)}
            className={`er-press-icon min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isBookmarked
                ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            <span>{isBookmarked ? t(lang, 'bookmarked') : t(lang, 'bookmark')}</span>
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-base sm:text-lg font-medium text-[var(--er-text)] leading-relaxed">
            {getQuestionText(q, lang)}
          </p>
          <QuestionVisual visualType={q.visualType} lang={lang} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {getQuestionOptions(q, lang).map((opt, idx) => {
            const isSel = selectedIdx === idx;
            const isCorr = idx === q.correctIndex;
            let cls =
              'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/65 text-[var(--er-text)]';
            if (answered) {
              if (isCorr) cls = 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]';
              else if (isSel) cls = 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
              else cls = 'border-[var(--er-border)] bg-[var(--er-card-alt)]/50 text-[var(--er-text-muted)]';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={answered}
                onClick={() => handleSelectOption(idx)}
                className={`er-press-btn min-h-[52px] w-full text-left p-3.5 rounded-2xl border transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${cls}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg border border-current/25 flex items-center justify-center text-xs font-mono-num font-bold shrink-0">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="text-sm font-medium break-words">{opt}</span>
                </div>
                {answered && isCorr && <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0" />}
                {answered && isSel && !isCorr && <XCircle className="w-5 h-5 text-[#EF4444] shrink-0" />}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-3">
            <div className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--er-text)] mr-1.5">
                  {t(lang, 'explanation')}:
                </span>
                {getQuestionExplanation(q, lang)}
              </div>
            </div>

            {isCorrect && !isMastered && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--er-border)]">
                <span className="text-xs font-semibold text-[#22C55E]">
                  {pickLang(lang, {
                    en: 'Solved correctly! Remove this question from Wrong Bank?',
                    hi: 'सही उत्तर! इसे गलत प्रश्न सूची से हटाएं?',
                    bn: 'সঠিক উত্তর! এটি ভুল প্রশ্নের তালিকা থেকে সরাবেন?',
                    ta: 'சரியாகத் தீர்த்தீர்கள்! தவறான வினாக்களிலிருந்து நீக்கவா?',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('unlock');
                    onMarkMastered(q.id);
                    setMasteredInSession((prev) => ({ ...prev, [q.id]: true }));
                  }}
                  className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  {pickLang(lang, {
                    en: 'Mark Mastered & Remove',
                    hi: 'मास्टर्ड चिह्नित करें',
                    bn: 'আয়ত্ত হিসেবে চিহ্নিত করুন',
                    ta: 'கற்றுக்கொண்டதாகக் குறி & நீக்கு',
                  })}
                </button>
              </div>
            )}
          </div>
        )}

        {onAskAiExplain && (
          <div>
            <button
              type="button"
              onClick={() => onAskAiExplain(q, selectedIdx ?? null)}
              className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[#2563EB]/55 bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs sm:text-sm font-bold text-[var(--er-accent-text)] inline-flex items-center gap-2 cursor-pointer transition-colors"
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
              setCurrentIndex((i) => Math.max(0, i - 1));
              setQuestionStartTime(Date.now());
            }}
            disabled={safeIdx === 0}
            className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t(lang, 'prevQuestion')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCurrentIndex((i) => Math.min(sessionItems.length - 1, i + 1));
              setQuestionStartTime(Date.now());
            }}
            disabled={safeIdx >= sessionItems.length - 1}
            className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl er-btn-primary text-xs sm:text-sm font-bold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>{t(lang, 'nextQuestion')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
