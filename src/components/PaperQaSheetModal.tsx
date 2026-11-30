import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Crown,
  Download,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type { Language, PracticeMode, ProgressAttempt, PyqPaperQuestion, PyqPdfPaper } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { downloadProtectedPdf, PdfDownloadError } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';

interface PaperQaSheetModalProps {
  open: boolean;
  paper: PyqPdfPaper | null;
  lang: Language;
  authToken?: string | null;
  isAdminMode?: boolean;
  attempts?: ProgressAttempt[];
  onRecordAttempt?: (
    questionId: string,
    selectedIndex: number,
    isCorrect: boolean,
    mode: PracticeMode,
    timeSpentSec: number
  ) => void;
  onUpgradeToPremium?: () => void;
  onOpenPdf?: (paper: PyqPdfPaper) => void;
  onClose: () => void;
}

type SheetLangMode = 'both' | 'en' | 'hi';

export function PaperQaSheetModal({
  open,
  paper,
  lang,
  authToken,
  isAdminMode = false,
  attempts = [],
  onRecordAttempt,
  onUpgradeToPremium,
  onOpenPdf,
  onClose,
}: PaperQaSheetModalProps) {
  const [loading, setLoading] = useState(false);
  const [lockedRequired, setLockedRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [questions, setQuestions] = useState<PyqPaperQuestion[]>([]);
  const [resolvedPaper, setResolvedPaper] = useState<PyqPdfPaper | null>(null);
  const [localSelections, setLocalSelections] = useState<Record<number, number>>({});

  const [sheetLang, setSheetLang] = useState<SheetLangMode>(() => (lang === 'hi' ? 'hi' : 'both'));
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSolutions, setShowSolutions] = useState(true);
  const [downloadingKeyPct, setDownloadingKeyPct] = useState<number | null>(null);

  const handleDownloadAnswerKeyPdf = async () => {
    if (!paper || downloadingKeyPct !== null) return;
    setDownloadingKeyPct(10);
    try {
      await downloadProtectedPdf({
        url: `/api/pyq-pdfs/${encodeURIComponent(paper.id)}/answer-key-pdf`,
        fallbackFilename: `${paper.title || paper.id}_Answer_Key.pdf`,
        token: authToken,
        onProgress: (pct) => setDownloadingKeyPct(pct),
      });
      playSoundEffect('complete');
    } catch (err) {
      if (err instanceof PdfDownloadError && err.isPremiumRequired) {
        onClose();
        onUpgradeToPremium?.();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to download Answer Key PDF.');
      }
    } finally {
      setDownloadingKeyPct(null);
    }
  };

  const loadQuestions = useCallback(async () => {
    if (!open || !paper) return;
    setLoading(true);
    setErrorMsg('');
    setLockedRequired(false);

    try {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const endpoint = isAdminMode
        ? `/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}/qa`
        : `/api/pyq-pdfs/${encodeURIComponent(paper.id)}/qa`;

      const res = await fetch(endpoint, {
        method: 'GET',
        credentials: 'include',
        headers,
      });
      const data = (await res.json().catch(() => null)) as {
        paper?: PyqPdfPaper;
        questions?: PyqPaperQuestion[];
        error?: string;
        code?: string;
      } | null;

      if (!res.ok) {
        if (res.status === 403 && data?.code === 'PREMIUM_REQUIRED') {
          setLockedRequired(true);
          setErrorMsg(
            data.error ||
              'ExamRatio Premium membership is required to access complete Bilingual Questions & Solutions.'
          );
          return;
        }
        throw new Error(data?.error || `Failed to load Questions & Answers (${res.status}).`);
      }

      setResolvedPaper(data?.paper ?? paper);
      setQuestions(Array.isArray(data?.questions) ? data.questions : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load paper questions.');
    } finally {
      setLoading(false);
    }
  }, [open, paper, authToken, isAdminMode]);

  useEffect(() => {
    if (!open) return;
    setSubjectFilter('ALL');
    setSearchQuery('');
    void loadQuestions();
  }, [open, loadQuestions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const activePaper = resolvedPaper || paper;

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      if (q.subject) set.add(q.subject);
    }
    return ['ALL', ...Array.from(set)];
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (subjectFilter !== 'ALL' && q.subject !== subjectFilter) return false;
      if (!qLower) return true;
      const haystack = [
        q.questionEn,
        q.questionHi,
        q.topic,
        q.subject,
        q.explanationEn,
        q.explanationHi,
        q.mathStepsEn || '',
        ...(q.optionsEn || []),
        ...(q.optionsHi || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(qLower);
    });
  }, [questions, subjectFilter, searchQuery]);

  if (!open || !paper) return null;

  const isVerifiedComplete =
    activePaper?.completenessStatus === 'complete' && Boolean(activePaper?.qcVerified);
  const totalCount = questions.length > 0 ? questions.length : (activePaper?.actualQuestions || 0);
  const expectedCount = activePaper?.expectedQuestions || totalCount;

  // Compute unique attempted question numbers from persisted attempts + current modal clicks
  const attemptedSet = new Set<number>();
  const prefix = `${paper.id}_q`;
  for (const a of attempts) {
    if (a.questionId.startsWith(prefix)) {
      const qNum = Number(a.questionId.slice(prefix.length));
      if (Number.isFinite(qNum) && qNum > 0) attemptedSet.add(qNum);
    }
  }
  for (const k of Object.keys(localSelections)) {
    const qNum = Number(k);
    if (Number.isFinite(qNum) && qNum > 0) attemptedSet.add(qNum);
  }
  const attemptedCount = Math.min(totalCount, Math.max(activePaper?.attemptedQuestions ?? 0, attemptedSet.size));
  const remainingCount = Math.max(0, totalCount - attemptedCount);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${paper.title} Complete Bilingual Questions and Solutions`}
    >
      <div className="w-full max-w-5xl h-full sm:h-[92vh] sm:rounded-[18px] bg-[var(--er-bg)] border border-[var(--er-border)] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-[var(--er-card)] border-b border-[var(--er-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--er-accent-text)]">
                {activePaper?.examName} · {activePaper?.year}
              </span>
              {isVerifiedComplete ? (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-500 text-[10px] font-bold inline-flex items-center gap-1 font-mono-num">
                  <ShieldCheck className="w-3 h-3" />
                  <span>
                    COMPLETE ({totalCount}/{expectedCount} Qs)
                  </span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[10px] font-bold inline-flex items-center gap-1 font-mono-num">
                  <AlertTriangle className="w-3 h-3" />
                  <span>
                    Incomplete ({totalCount}/{expectedCount} Qs)
                  </span>
                </span>
              )}
              {totalCount > 0 && (
                <span className="text-[11px] font-mono-num text-[var(--er-text-secondary)]">
                  Total: <strong className="text-[var(--er-text)]">{totalCount}</strong> · Attempted:{' '}
                  <strong className="text-emerald-400">{attemptedCount}</strong> · Remaining:{' '}
                  <strong className="text-[var(--er-accent-text)]">{remainingCount}</strong>
                </span>
              )}
            </div>
            <h2 className="font-display text-sm sm:text-base font-bold text-[var(--er-text)] truncate">
              {activePaper?.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!lockedRequired && (
              <button
                type="button"
                disabled={downloadingKeyPct !== null}
                onClick={() => void handleDownloadAnswerKeyPdf()}
                className="min-h-[36px] px-3 rounded-xl border border-emerald-500/45 bg-emerald-500/12 hover:bg-emerald-500/20 text-xs font-bold text-emerald-500 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {downloadingKeyPct !== null ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{downloadingKeyPct !== null ? `${downloadingKeyPct}%` : 'Answer Key PDF'}</span>
              </button>
            )}
            {onOpenPdf && !lockedRequired && (
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onClose();
                  onOpenPdf(paper);
                }}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                <span>Open PDF View</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bilingual Q&A Sheet"
              className="min-h-[36px] min-w-[36px] rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:bg-rose-500/15 hover:text-rose-400 text-[var(--er-text)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        {!loading && !lockedRequired && !errorMsg && questions.length > 0 && (
          <div className="px-4 sm:px-6 py-3 bg-[var(--er-card-alt)] border-b border-[var(--er-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] p-0.5 text-[11px] font-bold">
                {(
                  [
                    ['both', 'EN + हिन्दी'],
                    ['en', 'English'],
                    ['hi', 'हिन्दी'],
                  ] as const
                ).map(([modeKey, label]) => (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => setSheetLang(modeKey)}
                    className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      sheetLang === modeKey
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                    }`}
                  >
                    <Languages className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowSolutions((s) => !s)}
                className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  showSolutions
                    ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-500'
                    : 'border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-text-secondary)]'
                }`}
              >
                {showSolutions ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showSolutions ? 'Solutions & Key Shown' : 'Show Answer Key & Solutions'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-52">
                <Search className="w-3.5 h-3.5 text-[var(--er-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search question, formula..."
                  className="w-full min-h-[34px] pl-8 pr-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
                className="min-h-[34px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs font-semibold text-[var(--er-text)]"
              >
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub === 'ALL' ? `All Subjects (${questions.length})` : sub}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center gap-3 text-[var(--er-text-secondary)]">
              <div className="w-9 h-9 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
              <p className="text-xs sm:text-sm font-medium">
                {pickLang(lang, {
                  en: 'Loading complete verified questions & solutions...',
                  hi: 'सत्यापित पूर्ण प्रश्न और हल लोड हो रहे हैं...',
                  bn: 'যাচাইকৃত প্রশ্ন ও সমাধান লোড হচ্ছে...',
                  ta: 'சரிபார்க்கப்பட்ட வினாக்கள் & தீர்வுகள் ஏற்றப்படுகின்றன...',
                })}
              </p>
            </div>
          ) : lockedRequired ? (
            <div className="my-10 max-w-md mx-auto p-6 rounded-2xl bg-[var(--er-card)] border border-[#2563EB]/45 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2563EB]/12 border border-[#2563EB]/45 text-[var(--er-accent-text)] flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-[var(--er-text)]">Premium Membership Required</h3>
                <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">{errorMsg}</p>
              </div>
              {onUpgradeToPremium && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUpgradeToPremium();
                  }}
                  className="er-btn-primary min-h-[42px] px-5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>Unlock Full PYQ Library &amp; Solutions</span>
                </button>
              )}
            </div>
          ) : errorMsg ? (
            <div className="my-10 max-w-md mx-auto p-6 rounded-2xl bg-[var(--er-card)] border border-rose-500/40 text-center space-y-3">
              <p className="text-xs sm:text-sm font-semibold text-rose-400">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadQuestions()}
                className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : questions.length === 0 ? (
            <div className="my-10 max-w-lg mx-auto p-6 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <h3 className="text-sm font-bold text-[var(--er-text)]">Structured Q&amp;A Dataset Not Uploaded Yet</h3>
              <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
                This PDF has not been linked with verified structured Q&amp;A entries yet, so it is not labeled Complete.
                You can still inspect the raw PDF pages in the Protected Reader.
              </p>
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--er-text-muted)]">
              No questions matched your filter criteria.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredQuestions.map((q) => {
                const showEn = sheetLang === 'both' || sheetLang === 'en';
                const showHi = (sheetLang === 'both' || sheetLang === 'hi') && Boolean(q.questionHi?.trim());
                const optLabels = ['A', 'B', 'C', 'D'];
                const hasMathSteps = Boolean(q.mathStepsEn?.trim() || q.mathStepsHi?.trim());

                return (
                  <article
                    key={q.id || q.questionNo}
                    className="p-4 sm:p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--er-border)]">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-num font-extrabold text-[var(--er-accent-text)]">
                          Q{q.questionNo}
                        </span>
                        <span className="text-[var(--er-text-muted)]">·</span>
                        <span className="font-semibold text-[var(--er-text)]">{q.subject}</span>
                        {q.topic && (
                          <>
                            <span className="text-[var(--er-text-muted)]">·</span>
                            <span className="text-[var(--er-text-secondary)]">{q.topic}</span>
                          </>
                        )}
                      </div>
                      {q.difficulty && (
                        <span className="text-[10px] font-mono-num uppercase font-bold text-[var(--er-text-muted)]">
                          {q.difficulty}
                        </span>
                      )}
                    </div>

                    {/* Question Statements */}
                    <div className="space-y-1.5">
                      {showEn && (
                        <p className="text-sm sm:text-[15px] font-semibold text-[var(--er-text)] leading-relaxed">
                          {q.questionEn}
                        </p>
                      )}
                      {showHi && (
                        <p className="text-sm sm:text-[15px] font-medium text-[var(--er-text-secondary)] leading-relaxed">
                          {q.questionHi}
                        </p>
                      )}
                    </div>

                    {/* 4 Interactive Options (Tap any option to mark attempted & check accuracy) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[0, 1, 2, 3].map((idx) => {
                        const selectedIdx = localSelections[q.questionNo];
                        const isPicked = selectedIdx === idx;
                        const isCorrect = (showSolutions || selectedIdx !== undefined) && q.correctIndex === idx;
                        const isWrongPicked = isPicked && q.correctIndex !== idx;
                        const optEn = q.optionsEn?.[idx] || '';
                        const optHi = q.optionsHi?.[idx] || '';
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setLocalSelections((prev) => ({ ...prev, [q.questionNo]: idx }));
                              const correct = idx === q.correctIndex;
                              playSoundEffect(correct ? 'correct' : 'wrong');
                              if (onRecordAttempt && paper) {
                                onRecordAttempt(`${paper.id}_q${q.questionNo}`, idx, correct, 'pyq', 15);
                              }
                            }}
                            className={`text-left p-3 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                              isWrongPicked
                                ? 'border-rose-500/60 bg-rose-500/12 text-[var(--er-text)]'
                                : isCorrect
                                  ? 'border-emerald-500/60 bg-emerald-500/12 text-[var(--er-text)]'
                                  : isPicked
                                    ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-text)]'
                                    : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50 text-[var(--er-text-secondary)]'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                isWrongPicked
                                  ? 'bg-rose-500 text-white'
                                  : isCorrect
                                    ? 'bg-emerald-500 text-black'
                                    : 'bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-text)]'
                              }`}
                            >
                              {optLabels[idx]}
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                              {showEn && <div className="font-medium leading-snug">{optEn}</div>}
                              {showHi && optHi && optHi !== optEn && (
                                <div className="text-[11px] opacity-85 leading-snug">{optHi}</div>
                              )}
                            </div>
                            {isCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Correct Answer Explanation + Maths Calculation Breakdown */}
                    {showSolutions && (
                      <div className="space-y-2.5 pt-1">
                        <div className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/30 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-emerald-500 inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                Correct Option ({optLabels[q.correctIndex] || 'A'}) — Detailed Explanation
                              </span>
                            </span>
                          </div>
                          {showEn && (
                            <p className="text-[var(--er-text)] leading-relaxed">{q.explanationEn}</p>
                          )}
                          {showHi && q.explanationHi && (
                            <p className="text-[var(--er-text-secondary)] leading-relaxed">{q.explanationHi}</p>
                          )}
                        </div>

                        {hasMathSteps && (
                          <div className="p-3.5 rounded-xl bg-[#2563EB]/8 border border-[#2563EB]/30 space-y-1.5 text-xs">
                            <div className="font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5">
                              <Calculator className="w-3.5 h-3.5" />
                              <span>Step-by-Step Maths Calculation</span>
                            </div>
                            {showEn && q.mathStepsEn && (
                              <p className="font-mono-num text-[var(--er-text)] whitespace-pre-line leading-relaxed">
                                {q.mathStepsEn}
                              </p>
                            )}
                            {showHi && q.mathStepsHi && (
                              <p className="text-[var(--er-text-secondary)] whitespace-pre-line leading-relaxed">
                                {q.mathStepsHi}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
