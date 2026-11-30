import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Crown,
  Lock,
  Target,
  TrendingUp,
} from 'lucide-react';
import { getLocaleCode, pickLang, t } from '../data/i18n.ts';
import { SUBJECTS, getSubjectLabel, getTopicLabel } from '../data/topics.ts';
import type {
  Language,
  MockAttempt,
  ProgressAttempt,
  Question,
  SubjectKey,
} from '../types/exam.ts';

interface PerformanceAnalyticsProps {
  lang: Language;
  questions: Question[];
  attempts: ProgressAttempt[];
  mockHistory: MockAttempt[];
  isPremium?: boolean;
  onNavigateSubscription?: () => void;
  onPracticeTopic: (subject: SubjectKey, topic: string) => void;
}

export function PerformanceAnalytics({
  lang,
  questions,
  attempts,
  mockHistory,
  isPremium = false,
  onNavigateSubscription,
  onPracticeTopic,
}: PerformanceAnalyticsProps) {
  const [expandedMockId, setExpandedMockId] = useState<string | null>(null);

  const questionLookup = useMemo(() => {
    const map = new Map<string, Question>();
    questions.forEach((q) => map.set(q.id, q));
    return map;
  }, [questions]);

  const totalAttempted = attempts.length;
  const totalCorrect = attempts.filter((a) => a.isCorrect).length;
  const overallAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  const subjectStats = useMemo(() => {
    return SUBJECTS.map((subj) => {
      const subAttempts = attempts.filter((a) => questionLookup.get(a.questionId)?.subject === subj.key);
      const subCorrect = subAttempts.filter((a) => a.isCorrect).length;
      const acc = subAttempts.length > 0 ? Math.round((subCorrect / subAttempts.length) * 100) : 0;
      return {
        key: subj.key,
        label: getSubjectLabel(subj.key, lang),
        attempted: subAttempts.length,
        correct: subCorrect,
        accuracy: acc,
      };
    });
  }, [attempts, questionLookup, lang]);

  const weakTopics = useMemo(() => {
    const topicBuckets = new Map<
      string,
      { subject: SubjectKey; topic: string; attempted: number; correct: number }
    >();
    attempts.forEach((a) => {
      const q = questionLookup.get(a.questionId);
      if (!q) return;
      const bucketKey = `${q.subject}::${q.topic}`;
      const existing = topicBuckets.get(bucketKey) || {
        subject: q.subject,
        topic: q.topic,
        attempted: 0,
        correct: 0,
      };
      existing.attempted += 1;
      if (a.isCorrect) existing.correct += 1;
      topicBuckets.set(bucketKey, existing);
    });

    return Array.from(topicBuckets.values())
      .map((b) => ({
        ...b,
        accuracy: Math.round((b.correct / b.attempted) * 100),
        incorrect: b.attempted - b.correct,
      }))
      .filter((b) => b.accuracy < 75 || b.incorrect > 0)
      .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect)
      .slice(0, 6);
  }, [attempts, questionLookup]);

  const trendPoints = useMemo(() => {
    if (mockHistory.length > 0) {
      return [...mockHistory]
        .slice(0, 8)
        .reverse()
        .map((m, idx) => ({
          label: `M${idx + 1}`,
          value: m.accuracy,
          caption: m.title,
        }));
    }
    const byDay = new Map<string, { total: number; correct: number }>();
    attempts.forEach((a) => {
      const day = a.attemptedAt.slice(5, 10);
      const cur = byDay.get(day) || { total: 0, correct: 0 };
      cur.total += 1;
      if (a.isCorrect) cur.correct += 1;
      byDay.set(day, cur);
    });
    return Array.from(byDay.entries())
      .slice(-7)
      .map(([day, val]) => ({
        label: day,
        value: Math.round((val.correct / val.total) * 100),
        caption: `${val.correct}/${val.total}`,
      }));
  }, [mockHistory, attempts]);

  const qsShort = pickLang(lang, { en: 'Qs', hi: 'प्रश्न', bn: 'প্রশ্ন', ta: 'வினா' });
  const accWord = pickLang(lang, { en: 'accuracy', hi: 'सटीकता', bn: 'নির্ভুলতা', ta: 'துல்லியம்' });

  return (
    <div className="space-y-7">
      <div className="relative overflow-hidden rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="h-1 w-full bg-[#2563EB] absolute top-0 left-0 right-0" />
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)] tracking-tight">
              {t(lang, 'navAnalytics')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
              Track accuracy trends, subject-wise mastery, weak topics, and mock test history
            </p>
          </div>
        </div>
        <div className="text-xs font-mono-num border-t sm:border-t-0 sm:border-l border-[var(--er-border)] pt-3 sm:pt-0 sm:pl-5 shrink-0">
          <div className="text-[var(--er-text-muted)]">{t(lang, 'overallAccuracy')}</div>
          <div className="text-xl font-extrabold text-[var(--er-accent-text)]">{overallAccuracy}%</div>
        </div>
      </div>

      {/* Top Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">Total Attempted</div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-text)] mt-2">
            {totalAttempted}
          </div>
        </div>
        <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">{t(lang, 'overallAccuracy')}</div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-num text-emerald-500 mt-2">
            {overallAccuracy}%
          </div>
        </div>
        <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">Mock Tests Completed</div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-text)] mt-2">
            {mockHistory.length}
          </div>
        </div>
        <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">Weak Topics Flagged</div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-accent-text)] mt-2">
            {weakTopics.length}
          </div>
        </div>
      </section>

      {!isPremium ? (
        <div className="space-y-5">
          <section className="p-6 sm:p-8 rounded-2xl border border-[#2563EB]/35 bg-[var(--er-card)] flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Premium Benefit</span>
                </span>
                <h2 className="text-lg font-bold text-[var(--er-text)]">
                  Performance Analytics & Weak Topic Insights
                </h2>
                <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] max-w-xl leading-relaxed">
                  Unlock subject-wise accuracy bars, mock accuracy trend charts, and automatic weak-topic detection.
                </p>
              </div>
            </div>
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="er-btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 shrink-0 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Premium</span>
              </button>
            )}
          </section>

          <section className="p-6 sm:p-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[var(--er-text)]">Mock Test History</h2>
                <p className="text-xs sm:text-sm text-[var(--er-text-secondary)]">
                  {mockHistory.length > 0
                    ? `You have ${mockHistory.length} recorded mock test(s). Upgrade to ExamRatio Premium to inspect full scorecards and timing history.`
                    : 'Full mock test scorecards, accuracy history, and subject breakdown are included in ExamRatio Premium.'}
                </p>
              </div>
            </div>
            {onNavigateSubscription && (
              <button
                type="button"
                onClick={onNavigateSubscription}
                className="er-press-btn min-h-[42px] px-4 py-2 rounded-xl border border-[#2563EB]/45 bg-[var(--er-card-alt)] text-xs sm:text-sm font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock Mock History</span>
              </button>
            )}
          </section>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-5">
              <h2 className="text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>Subject-Wise Performance</span>
              </h2>
              <div className="space-y-4">
                {subjectStats.map((s) => (
                  <div key={s.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-[var(--er-text)]">{s.label}</span>
                      <span className="font-mono-num text-[var(--er-text-secondary)]">
                        {s.accuracy}% ({s.correct}/{s.attempted})
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--er-track)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          s.accuracy >= 75 ? 'bg-emerald-500' : 'bg-[#2563EB]'
                        }`}
                        style={{ width: `${s.attempted > 0 ? Math.max(4, s.accuracy) : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[var(--er-accent-text)]" />
                  <span>Accuracy Improvement Over Time</span>
                </h2>
                <span className="text-xs text-[var(--er-text-muted)]">
                  {mockHistory.length > 0 ? 'By Mock Test' : 'Daily Practice'}
                </span>
              </div>

              {trendPoints.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[var(--er-text-muted)] border border-dashed border-[var(--er-border)] bg-[var(--er-card-alt)] rounded-2xl px-4 text-center">
                  Solve Previous Year Papers or a mock test to plot your accuracy curve.
                </div>
              ) : (
                <div className="w-full pt-2">
                  <svg viewBox="0 0 400 170" className="w-full h-44 overflow-visible">
                    <defs>
                      <linearGradient id="erTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    {[0, 25, 50, 75, 100].map((val) => {
                      const y = 140 - (val / 100) * 120;
                      return (
                        <g key={val}>
                          <line x1="34" y1={y} x2="390" y2={y} stroke="var(--er-border)" strokeDasharray="3 3" />
                          <text x="28" y={y + 3} textAnchor="end" className="fill-[var(--er-text-muted)] text-[10px] font-mono-num">
                            {val}%
                          </text>
                        </g>
                      );
                    })}

                    {(() => {
                      const pts = trendPoints.map((pt, i) => {
                        const x = trendPoints.length === 1 ? 210 : 50 + (i * 320) / Math.max(1, trendPoints.length - 1);
                        const y = 140 - (pt.value / 100) * 120;
                        return { ...pt, x, y };
                      });
                      const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                      const areaD = pts.length > 1 ? `${pathD} L ${pts[pts.length - 1].x} 140 L ${pts[0].x} 140 Z` : '';
                      return (
                        <>
                          {pts.length > 1 && <path d={areaD} fill="url(#erTrendFill)" />}
                          {pts.length > 1 && (
                            <path
                              d={pathD}
                              fill="none"
                              stroke="#2563EB"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                          {pts.map((p, idx) => (
                            <g key={idx}>
                              <circle cx={p.x} cy={p.y} r="5" fill="var(--er-card)" stroke="#2563EB" strokeWidth="2.5" />
                              <text x={p.x} y={p.y - 10} textAnchor="middle" className="fill-[var(--er-text)] text-[10px] font-mono-num font-bold">
                                {p.value}%
                              </text>
                              <text x={p.x} y="162" textAnchor="middle" className="fill-[var(--er-text-muted)] text-[10px] font-mono-num">
                                {p.label}
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              )}
            </div>
          </section>

          <section className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
            <h2 className="text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>Weak Topics Needing Practice</span>
            </h2>

            {weakTopics.length === 0 ? (
              <div className="p-5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs sm:text-sm text-[var(--er-text-secondary)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  {totalAttempted === 0
                    ? 'Practice questions across topics to automatically detect weak areas.'
                    : 'Great consistency! No weak topics flagged below 75% accuracy.'}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {weakTopics.map((wt) => (
                  <div
                    key={`${wt.subject}:${wt.topic}`}
                    className="p-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[var(--er-text-muted)]">{getSubjectLabel(wt.subject, lang)}</div>
                      <div className="text-sm font-bold text-[var(--er-text)] truncate">
                        {getTopicLabel(wt.topic, lang)}
                      </div>
                      <div className="text-xs font-mono-num text-[var(--er-accent-text)] mt-0.5 font-semibold">
                        {wt.accuracy}% {accWord} · {wt.incorrect} missed
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPracticeTopic(wt.subject, wt.topic)}
                      className="er-btn-primary min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>Drill</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
            <h2 className="text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
              <Award className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>Mock Test History</span>
            </h2>

            {mockHistory.length === 0 ? (
              <p className="text-xs sm:text-sm text-[var(--er-text-muted)]">
                No mock tests recorded yet. Attempt a test in Mock Tests to see history here.
              </p>
            ) : (
              <div className="divide-y divide-[var(--er-border)]">
                {mockHistory.map((m) => {
                  const isOpen = expandedMockId === m.id;
                  return (
                    <div key={m.id} className="py-3.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-[var(--er-text)]">{m.title}</div>
                          <div className="text-xs text-[var(--er-text-muted)] font-mono-num">
                            {new Date(m.completedAt).toLocaleDateString(getLocaleCode(lang))} · {m.totalQuestions}{' '}
                            {qsShort} · {Math.floor(m.timeTakenSec / 60)}m {m.timeTakenSec % 60}s
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right font-mono-num">
                            <div className="text-sm font-bold text-[var(--er-text)]">
                              {m.score}/{m.maxScore}
                            </div>
                            <div className="text-xs text-emerald-500 font-semibold">
                              {m.accuracy}% {accWord}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedMockId(isOpen ? null : m.id)}
                            className="er-press-btn min-h-[36px] px-3.5 py-1 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] cursor-pointer"
                          >
                            {isOpen ? 'Hide' : 'Details'}
                          </button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-mono-num text-[var(--er-text-secondary)] flex flex-wrap gap-4">
                          <span>Correct: {m.correctCount}</span>
                          <span>Incorrect: {m.incorrectCount}</span>
                          <span>Skipped: {m.totalQuestions - m.attemptedCount}</span>
                          <span>Subjects: {m.subjects.map((s) => getSubjectLabel(s, lang)).join(', ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
