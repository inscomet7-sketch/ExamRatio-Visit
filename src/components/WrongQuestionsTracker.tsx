import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  getQuestionExplanation,
  getQuestionOptions,
  getQuestionText,
  pickLang,
  t,
} from '../data/i18n.ts';
import { SUBJECTS, getSubjectLabel, getSubjectShortLabel, getTopicLabel } from '../data/topics.ts';
import type {
  Language,
  PracticeMode,
  Question,
  SubjectKey,
  WrongQuestionRecord,
} from '../types/exam.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { QuestionVisual } from './QuestionVisual.tsx';

interface WrongQuestionsTrackerProps {
  lang: Language;
  questions: Question[];
  wrongQuestions: WrongQuestionRecord[];
  bookmarks?: string[];
  mode?: 'wrong' | 'bookmarks';
  onToggleBookmark?: (questionId: string) => void;
  onMarkMastered: (questionId: string) => void;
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

export function WrongQuestionsTracker({
  lang,
  questions,
  wrongQuestions,
  bookmarks = [],
  mode = 'wrong',
  onToggleBookmark,
  onMarkMastered,
  onRecordAttempt,
  onAskAiExplain,
}: WrongQuestionsTrackerProps) {
  const [subjectFilter, setSubjectFilter] = useState<SubjectKey | 'ALL'>('ALL');
  const [retryMode, setRetryMode] = useState(false);
  const [retryIdx, setRetryIdx] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, number>>({});

  const isBookmarksMode = mode === 'bookmarks';

  const enrichedItems = useMemo(() => {
    if (isBookmarksMode) {
      return bookmarks
        .map((id) => {
          const question = questions.find((q) => q.id === id);
          if (!question) return null;
          const wrongRec = wrongQuestions.find((w) => w.questionId === id) || {
            questionId: id,
            wrongCount: 0,
            lastWrongAt: '',
          };
          return { record: wrongRec, question };
        })
        .filter((item): item is { record: WrongQuestionRecord; question: Question } => {
          if (!item) return false;
          if (subjectFilter !== 'ALL' && item.question.subject !== subjectFilter) return false;
          return true;
        });
    }

    return wrongQuestions
      .map((rec) => ({
        record: rec,
        question: questions.find((q) => q.id === rec.questionId),
      }))
      .filter((item): item is { record: WrongQuestionRecord; question: Question } => {
        if (!item.question) return false;
        if (subjectFilter !== 'ALL' && item.question.subject !== subjectFilter) return false;
        return true;
      });
  }, [isBookmarksMode, bookmarks, wrongQuestions, questions, subjectFilter]);

  const startRetrySession = () => {
    if (enrichedItems.length === 0) return;
    playSoundEffect('click');
    setSelectedMap({});
    setRetryIdx(0);
    setRetryMode(true);
  };

  if (retryMode && enrichedItems.length > 0) {
    const safeIdx = Math.min(retryIdx, enrichedItems.length - 1);
    const current = enrichedItems[safeIdx];
    const q = current.question;
    const sel = selectedMap[q.id];
    const answered = sel !== undefined;
    const isCorrect = answered && sel === q.correctIndex;

    return (
      <div key="wrong-retry-drill" className="animate-section-enter space-y-6">
        <div className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-[2px] bg-[#2563EB]" />
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Wrong Questions Retry Drill',
                hi: 'गलत प्रश्नों का पुनः अभ्यास',
                bn: 'ভুল প্রশ্নের পুনরায় অনুশীলন',
                ta: 'தவறான வினாக்கள் மறுபயிற்சி',
              })}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5 font-mono-num">
              {safeIdx + 1} / {enrichedItems.length} · {getSubjectLabel(q.subject, lang)} ·{' '}
              {getTopicLabel(q.topic, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRetryMode(false)}
            className="er-press-btn min-h-[42px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs sm:text-sm font-semibold text-[var(--er-text)] cursor-pointer"
          >
            {pickLang(lang, {
              en: 'Back to List',
              hi: 'सूची पर लौटें',
              bn: 'তালিকায় ফিরে যান',
              ta: 'பட்டியலுக்குத் திரும்பு',
            })}
          </button>
        </div>

        <div className="p-5 sm:p-7 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] space-y-5">
          <div className="text-xs text-[var(--er-accent-text)] font-bold font-mono-num">
            {pickLang(lang, {
              en: `Previously missed ${current.record.wrongCount}×`,
              hi: `पहले ${current.record.wrongCount} बार गलत हुआ`,
              bn: `পূর্বে ${current.record.wrongCount} বার ভুল হয়েছে`,
              ta: `முன்பு ${current.record.wrongCount} முறை தவறியது`,
            })}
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
                  disabled={answered}
                  onClick={() => {
                    const correct = idx === q.correctIndex;
                    playSoundEffect(correct ? 'correct' : 'wrong');
                    triggerHaptic(correct ? 12 : 18);
                    setSelectedMap((prev) => ({ ...prev, [q.id]: idx }));
                    onRecordAttempt(q.id, idx, correct, 'wrong_retry', 15);
                  }}
                  className={`min-h-[50px] p-3.5 rounded-2xl border text-left text-sm font-medium flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default transition-all ${cls}`}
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
            <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-3">
              <div className="text-xs sm:text-sm text-[var(--er-text-secondary)] flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                <span>{getQuestionExplanation(q, lang)}</span>
              </div>
              {isCorrect && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--er-border)]">
                  <span className="text-xs font-semibold text-[#22C55E]">
                    {pickLang(lang, {
                      en: 'Answered correctly! Remove from Wrong Tracker?',
                      hi: 'सही उत्तर! क्या इस प्रश्न को सूची से हटाएं?',
                      bn: 'সঠিক উত্তর! এটি ভুল প্রশ্নের তালিকা থেকে সরাবেন?',
                      ta: 'சரியான விடை! தவறான வினாப் பட்டியலிலிருந்து நீக்கவா?',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('unlock');
                      onMarkMastered(q.id);
                      if (safeIdx >= enrichedItems.length - 1) {
                        setRetryIdx(Math.max(0, safeIdx - 1));
                      }
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#16A34A] hover:opacity-90 text-white text-xs font-bold cursor-pointer"
                  >
                    {pickLang(lang, {
                      en: 'Mark Mastered & Remove',
                      hi: 'मास्टर्ड (हटाएं)',
                      bn: 'আয়ত্ত হয়েছে (সরান)',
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
              onClick={() => setRetryIdx((i) => Math.max(0, i - 1))}
              disabled={safeIdx === 0}
              className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{t(lang, 'prevQuestion')}</span>
            </button>
            <button
              type="button"
              onClick={() => setRetryIdx((i) => Math.min(enrichedItems.length - 1, i + 1))}
              disabled={safeIdx >= enrichedItems.length - 1}
              className="er-press-btn min-h-[44px] px-4 py-2 rounded-xl er-btn-primary text-xs sm:text-sm font-bold disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t(lang, 'nextQuestion')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#2563EB]"
        />
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
              {isBookmarksMode ? t(lang, 'bookmarksTitle') : t(lang, 'wrongTrackerTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
              {isBookmarksMode ? t(lang, 'bookmarksSub') : t(lang, 'wrongTrackerSub')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={startRetrySession}
          disabled={enrichedItems.length === 0}
          className="er-press-btn min-h-[44px] px-5 py-2.5 rounded-xl er-btn-primary text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Play className="w-4 h-4" />
          <span>
            {isBookmarksMode
              ? pickLang(lang, {
                  en: `Revise Bookmarked Questions (${enrichedItems.length})`,
                  hi: `बुकमार्क किए प्रश्न हल करें (${enrichedItems.length})`,
                  bn: `বুকমার্ক করা প্রশ্ন অনুশীলন (${enrichedItems.length})`,
                  ta: `சேமித்த வினாக்களைப் பயிற்சி செய் (${enrichedItems.length})`,
                })
              : pickLang(lang, {
                  en: `Practice Wrong Questions Only (${enrichedItems.length})`,
                  hi: `केवल गलत प्रश्न हल करें (${enrichedItems.length})`,
                  bn: `শুধু ভুল প্রশ্ন অনুশীলন করুন (${enrichedItems.length})`,
                  ta: `தவறான வினாக்களை மட்டும் பயிற்சி செய் (${enrichedItems.length})`,
                })}
          </span>
        </button>
      </div>

      {/* Subject Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubjectFilter('ALL')}
          className={`er-press-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            subjectFilter === 'ALL'
              ? 'bg-[#2563EB] border-[#2563EB] text-white'
              : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
          }`}
        >
          {pickLang(lang, {
            en: 'All Subjects',
            hi: 'सभी विषय',
            bn: 'সকল বিষয়',
            ta: 'அனைத்துப் பாடங்கள்',
          })}{' '}
          ({wrongQuestions.length})
        </button>
        {SUBJECTS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSubjectFilter(s.key)}
            className={`er-press-btn min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subjectFilter === s.key
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
            }`}
          >
            {getSubjectShortLabel(s.key, lang)}
          </button>
        ))}
      </div>

      {/* Wrong Questions List */}
      {enrichedItems.length === 0 ? (
        <div className="p-10 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-2">
          <RotateCcw className="w-8 h-8 text-[#22C55E] mx-auto opacity-85" />
          <p className="text-sm font-semibold text-[var(--er-text)]">
            {pickLang(lang, {
              en: 'Your Wrong Questions Tracker is clear!',
              hi: 'कोई गलत प्रश्न लंबित नहीं है!',
              bn: 'আপনার ভুল প্রশ্নের তালিকা সম্পূর্ণ পরিষ্কার!',
              ta: 'உங்கள் தவறான வினாக்கள் பட்டியல் காலியாக உள்ளது!',
            })}
          </p>
          <p className="text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Any questions answered incorrectly in Practice, PYQs, or Mock Tests will appear here automatically.',
              hi: 'अभ्यास या मॉक टेस्ट में गलत होने वाले प्रश्न यहाँ स्वतः सहेजे जाएंगे।',
              bn: 'অনুশীলন, বিগত বছরের প্রশ্ন বা মক টেস্টে ভুল হওয়া প্রশ্ন এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।',
              ta: 'பயிற்சி, முந்தைய வினாக்கள் அல்லது மாதிரித் தேர்வுகளில் தவறவிட்ட வினாக்கள் இங்கே தானாகச் சேரும்.',
            })}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {enrichedItems.map(({ record, question }) => (
            <div
              key={question.id}
              className="p-4 sm:p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--er-text-muted)]">
                  <span className="font-bold text-[var(--er-accent-text)]">
                    {getSubjectLabel(question.subject, lang)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="text-[var(--er-text-secondary)]">
                    {getTopicLabel(question.topic, lang)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono-num text-[#EF4444] font-semibold">
                    {pickLang(lang, {
                      en: `Missed ${record.wrongCount}×`,
                      hi: `${record.wrongCount} बार गलत`,
                      bn: `${record.wrongCount} বার ভুল`,
                      ta: `${record.wrongCount} முறை தவறு`,
                    })}
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-[var(--er-text)]">
                  {getQuestionText(question, lang)}
                </p>
                <div className="text-xs text-[#22C55E] font-medium">
                  {pickLang(lang, {
                    en: 'Correct Answer:',
                    hi: 'सही उत्तर:',
                    bn: 'সঠিক উত্তর:',
                    ta: 'சரியான விடை:',
                  })}{' '}
                  {getQuestionOptions(question, lang)[question.correctIndex]}
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-2 shrink-0">
                {onAskAiExplain && (
                  <button
                    type="button"
                    onClick={() => onAskAiExplain(question, null)}
                    className="er-press-btn min-h-[40px] px-3.5 py-2 rounded-xl border border-[#2563EB]/45 bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t(lang, 'aiExplainBtn')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    if (isBookmarksMode && onToggleBookmark) {
                      onToggleBookmark(question.id);
                    } else {
                      onMarkMastered(question.id);
                    }
                  }}
                  className="er-press-btn min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#22C55E] hover:text-[#22C55E] text-xs font-semibold text-[var(--er-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {isBookmarksMode
                      ? pickLang(lang, {
                          en: 'Remove Bookmark',
                          hi: 'बुकमार्क हटाएं',
                          bn: 'বুকমার্ক সরান',
                          ta: 'புக்மார்க் நீக்கு',
                        })
                      : pickLang(lang, {
                          en: 'Mark Mastered',
                          hi: 'मास्टर्ड (हटाएं)',
                          bn: 'আয়ত্ত হয়েছে',
                          ta: 'கற்றுக்கொண்டேன்',
                        })}
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
