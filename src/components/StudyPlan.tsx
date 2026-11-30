import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { getLocaleCode, pickLang, t } from '../data/i18n.ts';
import { getSubjectLabel, getTopicLabel, SUBJECTS, SUBJECT_MAP } from '../data/topics.ts';
import type {
  Language,
  MockAttempt,
  ProgressAttempt,
  Question,
  StudyGoal,
  StudyGoalType,
  SubjectKey,
} from '../types/exam.ts';
import { addDays, toLocalDateKey } from '../utils/streak.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

interface StudyPlanProps {
  lang: Language;
  questions: Question[];
  attempts: ProgressAttempt[];
  mockHistory: MockAttempt[];
  studyGoals: StudyGoal[];
  onCreateGoal: (goal: StudyGoal) => Promise<void> | void;
  onDeleteGoal: (goalId: string) => Promise<void> | void;
  onPracticeTopic: (subject: SubjectKey, topic: string) => void;
  onStartMock: () => void;
}

function getMondayOfWeek(baseDate: Date, weekOffset: number): Date {
  const day = baseDate.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDays(baseDate, diffToMonday + weekOffset * 7);
}

function formatWeekRangeLabel(weekStart: string, weekEnd: string, lang: Language): string {
  const [sy, sm, sd] = weekStart.split('-').map(Number);
  const [ey, em, ed] = weekEnd.split('-').map(Number);
  const startDt = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  const locale = getLocaleCode(lang);
  const fmt = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  return `${fmt(startDt)} – ${fmt(endDt)}`;
}

export function StudyPlan({
  lang,
  questions,
  attempts,
  mockHistory,
  studyGoals,
  onCreateGoal,
  onDeleteGoal,
  onPracticeTopic,
  onStartMock,
}: StudyPlanProps) {
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [goalType, setGoalType] = useState<StudyGoalType>('topic');
  const [subject, setSubject] = useState<SubjectKey>('maths');
  const [topic, setTopic] = useState<string>(SUBJECT_MAP.maths.topics[0]);
  const [mockSubjectFocus, setMockSubjectFocus] = useState<SubjectKey | 'ALL'>('ALL');
  const [targetCount, setTargetCount] = useState<number>(20);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of questions) map.set(q.id, q);
    return map;
  }, [questions]);

  const availableTopics = useMemo(() => {
    const base = [...SUBJECT_MAP[subject].topics];
    const seen = new Set(base);
    for (const q of questions) {
      if (q.subject === subject && q.topic && !seen.has(q.topic)) {
        seen.add(q.topic);
        base.push(q.topic);
      }
    }
    return base;
  }, [subject, questions]);

  const currentMonday = useMemo(() => getMondayOfWeek(new Date(), 0), []);
  const currentWeekStart = toLocalDateKey(currentMonday);
  const currentWeekEnd = toLocalDateKey(addDays(currentMonday, 6));

  const selectedMonday = useMemo(() => getMondayOfWeek(new Date(), weekOffset), [weekOffset]);
  const selectedWeekStart = toLocalDateKey(selectedMonday);
  const selectedWeekEnd = toLocalDateKey(addDays(selectedMonday, 6));

  const handleSubjectChange = (nextSubj: SubjectKey) => {
    setSubject(nextSubj);
    const nextTopics = SUBJECT_MAP[nextSubj].topics;
    setTopic(nextTopics[0] || '');
  };

  const handleGoalTypeChange = (nextType: StudyGoalType) => {
    setGoalType(nextType);
    setTargetCount(nextType === 'topic' ? 20 : 3);
    setFormError('');
  };

  const computeGoalProgress = (goal: StudyGoal) => {
    if (goal.goalType === 'topic') {
      const matching = attempts.filter((a) => {
        const dt = new Date(a.attemptedAt);
        if (Number.isNaN(dt.getTime())) return false;
        const dayKey = toLocalDateKey(dt);
        if (dayKey < goal.weekStart || dayKey > goal.weekEnd) return false;
        const q = questionMap.get(a.questionId);
        if (!q) return false;
        if (goal.subject && q.subject !== goal.subject) return false;
        if (goal.topic && q.topic !== goal.topic) return false;
        return true;
      });
      const completed = matching.length;
      const correct = matching.filter((a) => a.isCorrect).length;
      const accuracy = completed > 0 ? Math.round((correct / completed) * 100) : null;
      const pct = Math.min(100, Math.round((completed / Math.max(1, goal.targetCount)) * 100));
      return {
        completed,
        accuracy,
        pct,
        isCompleted: completed >= goal.targetCount,
      };
    }

    const matchingMocks = mockHistory.filter((m) => {
      const dt = new Date(m.completedAt);
      if (Number.isNaN(dt.getTime())) return false;
      const dayKey = toLocalDateKey(dt);
      if (dayKey < goal.weekStart || dayKey > goal.weekEnd) return false;
      if (goal.subject && !m.subjects.includes(goal.subject)) return false;
      return true;
    });
    const completed = matchingMocks.length;
    const accuracy =
      completed > 0
        ? Math.round(matchingMocks.reduce((acc, m) => acc + m.accuracy, 0) / completed)
        : null;
    const pct = Math.min(100, Math.round((completed / Math.max(1, goal.targetCount)) * 100));
    return {
      completed,
      accuracy,
      pct,
      isCompleted: completed >= goal.targetCount,
    };
  };

  const enrichedGoals = useMemo(() => {
    return studyGoals.map((goal) => ({
      goal,
      stats: computeGoalProgress(goal),
      isCurrentWeek: goal.weekStart === currentWeekStart,
      isUpcomingWeek: goal.weekStart > currentWeekStart,
    }));
  }, [studyGoals, attempts, mockHistory, questionMap, currentWeekStart]);

  const thisWeekSummary = useMemo(() => {
    const thisWeekGoals = enrichedGoals.filter((item) => item.isCurrentWeek);
    const completedGoals = thisWeekGoals.filter((item) => item.stats.isCompleted).length;

    const weeklyAttempts = attempts.filter((a) => {
      const dt = new Date(a.attemptedAt);
      if (Number.isNaN(dt.getTime())) return false;
      const k = toLocalDateKey(dt);
      return k >= currentWeekStart && k <= currentWeekEnd;
    }).length;

    const weeklyMocks = mockHistory.filter((m) => {
      const dt = new Date(m.completedAt);
      if (Number.isNaN(dt.getTime())) return false;
      const k = toLocalDateKey(dt);
      return k >= currentWeekStart && k <= currentWeekEnd;
    }).length;

    return {
      activeCount: thisWeekGoals.length,
      completedCount: completedGoals,
      weeklyAttempts,
      weeklyMocks,
    };
  }, [enrichedGoals, attempts, mockHistory, currentWeekStart, currentWeekEnd]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const count = Math.floor(Number(targetCount));
    if (!Number.isFinite(count) || count < 1 || count > 500) {
      setFormError(
        pickLang(lang, {
          en: 'Please enter a valid target count between 1 and 500.',
          hi: 'कृपया 1 से 500 के बीच मान्य लक्ष्य संख्या दर्ज करें।',
          bn: 'অনুগ্রহ করে ১ থেকে ৫০০-এর মধ্যে একটি বৈধ লক্ষ্য সংখ্যা লিখুন।',
          ta: '1 முதல் 500 வரை சரியான இலக்கு எண்ணிக்கையை உள்ளிடவும்.',
        })
      );
      return;
    }

    if (goalType === 'topic' && !topic) {
      setFormError(
        pickLang(lang, {
          en: 'Please choose a topic.',
          hi: 'कृपया एक विषय चुनें।',
          bn: 'অনুগ্রহ করে একটি অধ্যায় নির্বাচন করুন।',
          ta: 'ஒரு தலைப்பைத் தேர்ந்தெடுக்கவும்.',
        })
      );
      return;
    }

    const topicName = getTopicLabel(topic, lang);
    const generatedTitle =
      goalType === 'topic'
        ? pickLang(lang, {
            en: `${topicName} Practice (${count} Qs)`,
            hi: `${topicName} (${count} प्रश्न)`,
            bn: `${topicName} অনুশীলন (${count} প্রশ্ন)`,
            ta: `${topicName} பயிற்சி (${count} வினாக்கள்)`,
          })
        : mockSubjectFocus === 'ALL'
        ? pickLang(lang, {
            en: `Complete ${count} Mock ${count === 1 ? 'Test' : 'Tests'}`,
            hi: `${count} फुल मॉक टेस्ट`,
            bn: `${count}টি মক টেস্ট সম্পন্ন করুন`,
            ta: `${count} மாதிரித் தேர்வுகளை முடிக்கவும்`,
          })
        : pickLang(lang, {
            en: `${getSubjectLabel(mockSubjectFocus, lang)} Mocks (${count})`,
            hi: `${getSubjectLabel(mockSubjectFocus, lang)} मॉक (${count})`,
            bn: `${getSubjectLabel(mockSubjectFocus, lang)} মক (${count})`,
            ta: `${getSubjectLabel(mockSubjectFocus, lang)} மாதிரித் தேர்வுகள் (${count})`,
          });

    const newGoal: StudyGoal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: customTitle.trim() || generatedTitle,
      goalType,
      subject:
        goalType === 'topic'
          ? subject
          : mockSubjectFocus === 'ALL'
          ? null
          : mockSubjectFocus,
      topic: goalType === 'topic' ? topic : null,
      targetCount: count,
      weekStart: selectedWeekStart,
      weekEnd: selectedWeekEnd,
      createdAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onCreateGoal(newGoal);
      playSoundEffect('correct');
      triggerHaptic(10);
      setCustomTitle('');
    } finally {
      setSaving(false);
    }
  };

  const countPresets = goalType === 'topic' ? [10, 20, 30, 50] : [1, 2, 3, 5];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-[20px] bg-[var(--er-card)] er-diagonal-pattern border border-[var(--er-border)] p-5 sm:p-7 text-[var(--er-text)] shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#2563EB] via-[#2563EB]/40 to-transparent"
        />
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 border border-[#2563EB]/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--er-text)] tracking-tight">
              {t(lang, 'studyPlanTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">{t(lang, 'studyPlanSub')}</p>
          </div>
        </div>
        <div className="text-xs font-semibold text-[var(--er-accent-text)] font-mono-num flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-[var(--er-border)] pt-3 sm:pt-0 sm:pl-5 shrink-0">
          <Calendar className="w-4 h-4" />
          <span>
            {pickLang(lang, {
              en: 'This Week',
              hi: 'वर्तमान सप्ताह',
              bn: 'এই সপ্তাহ',
              ta: 'இந்த வாரம்',
            })}
            : {formatWeekRangeLabel(currentWeekStart, currentWeekEnd, lang)}
          </span>
        </div>
      </div>

      {/* Weekly KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 sm:p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'This Week Goals',
              hi: 'सक्रिय साप्ताहिक लक्ष्य',
              bn: 'এই সপ্তাহের লক্ষ্য',
              ta: 'இந்த வார இலக்குகள்',
            })}
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-text)]">
            {thisWeekSummary.activeCount}
          </div>
          <div className="mt-1 text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Mon–Sun active cycle',
              hi: 'सोमवार–रविवार अवधि',
              bn: 'সোম–রবি সক্রিয় চক্র',
              ta: 'திங்கள்–ஞாயிறு சுழற்சி',
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Goals Completed',
              hi: 'पूर्ण किए गए लक्ष्य',
              bn: 'সম্পন্ন লক্ষ্য',
              ta: 'நிறைவடைந்த இலக்குகள்',
            })}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-success)]">
              {thisWeekSummary.completedCount}
            </span>
            <span className="text-xs font-mono-num text-[var(--er-text-muted)]">
              / {thisWeekSummary.activeCount}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Target hit this week',
              hi: 'लक्ष्य पूर्णता दर',
              bn: 'এই সপ্তাহে অর্জিত লক্ষ্য',
              ta: 'இந்த வார இலக்கு அடைவு',
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Questions This Week',
              hi: 'सप्ताह में हल प्रश्न',
              bn: 'এই সপ্তাহের প্রশ্ন',
              ta: 'இந்த வார வினாக்கள்',
            })}
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-text)]">
            {thisWeekSummary.weeklyAttempts}
          </div>
          <div className="mt-1 text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Practice & mock combined',
              hi: 'अभ्यास व मॉक सहित',
              bn: 'অনুশীলন ও মক সম্মিলিত',
              ta: 'பயிற்சி & மாதிரித் தேர்வு இணைந்து',
            })}
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)]">
          <div className="text-xs font-medium text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Mocks This Week',
              hi: 'सप्ताह में मॉक टेस्ट',
              bn: 'এই সপ্তাহের মক টেস্ট',
              ta: 'இந்த வார மாதிரித் தேர்வுகள்',
            })}
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-accent-text)]">
            {thisWeekSummary.weeklyMocks}
          </div>
          <div className="mt-1 text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Submitted mock exams',
              hi: 'सबमिट किए गए टेस्ट',
              bn: 'জমা দেওয়া মক পরীক্ষা',
              ta: 'சமர்ப்பித்த மாதிரித் தேர்வுகள்',
            })}
          </div>
        </div>
      </section>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Weekly Goal Card */}
        <section className="lg:col-span-5 p-5 sm:p-6 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Add Weekly Goal',
                hi: 'नया साप्ताहिक लक्ष्य जोड़ें',
                bn: 'সাপ্তাহিক লক্ষ্য যোগ করুন',
                ta: 'வாராந்திர இலக்கு சேர்க்கவும்',
              })}
            </h2>
            <div className="inline-flex p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setWeekOffset(0);
                }}
                className={`er-press-btn px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  weekOffset === 0
                    ? 'bg-[#2563EB] text-white font-bold'
                    : 'text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
                }`}
              >
                {pickLang(lang, {
                  en: 'This Week',
                  hi: 'यह सप्ताह',
                  bn: 'এই সপ্তাহ',
                  ta: 'இந்த வாரம்',
                })}
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setWeekOffset(1);
                }}
                className={`er-press-btn px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  weekOffset === 1
                    ? 'bg-[#2563EB] text-white font-bold'
                    : 'text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
                }`}
              >
                {pickLang(lang, {
                  en: 'Next Week',
                  hi: 'अगला सप्ताह',
                  bn: 'আগামী সপ্তাহ',
                  ta: 'அடுத்த வாரம்',
                })}
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--er-text-secondary)] block">
                {pickLang(lang, {
                  en: 'Goal Type',
                  hi: 'लक्ष्य का प्रकार',
                  bn: 'লক্ষ্যের ধরন',
                  ta: 'இலக்கு வகை',
                })}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    handleGoalTypeChange('topic');
                  }}
                  className={`er-press-btn min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    goalType === 'topic'
                      ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>
                    {pickLang(lang, {
                      en: 'Topic Practice',
                      hi: 'टॉपिक अभ्यास',
                      bn: 'অধ্যায় অনুশীলন',
                      ta: 'தலைப்புப் பயிற்சி',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    handleGoalTypeChange('mock');
                  }}
                  className={`er-press-btn min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    goalType === 'mock'
                      ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  <Target className="w-4 h-4" />
                  <span>{t(lang, 'navMocks')}</span>
                </button>
              </div>
            </div>

            {goalType === 'topic' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="sp-subject" className="text-xs font-semibold text-[var(--er-text-secondary)] block">
                    {pickLang(lang, {
                      en: 'Subject',
                      hi: 'विषय',
                      bn: 'বিষয়',
                      ta: 'பாடம்',
                    })}
                  </label>
                  <select
                    id="sp-subject"
                    value={subject}
                    onChange={(e) => handleSubjectChange(e.target.value as SubjectKey)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.key} value={s.key}>
                        {getSubjectLabel(s.key, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sp-topic" className="text-xs font-semibold text-[var(--er-text-secondary)] block">
                    {pickLang(lang, {
                      en: 'Topic',
                      hi: 'टॉपिक',
                      bn: 'অধ্যায়',
                      ta: 'தலைப்பு',
                    })}
                  </label>
                  <select
                    id="sp-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                  >
                    {availableTopics.map((tp) => (
                      <option key={tp} value={tp}>
                        {getTopicLabel(tp, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="sp-mock-focus" className="text-xs font-semibold text-[var(--er-text-secondary)] block">
                  {pickLang(lang, {
                    en: 'Mock Test Focus',
                    hi: 'मॉक टेस्ट फोकस',
                    bn: 'মক টেস্ট ফোকাস',
                    ta: 'மாதிரித் தேர்வு கவனம்',
                  })}
                </label>
                <select
                  id="sp-mock-focus"
                  value={mockSubjectFocus}
                  onChange={(e) => setMockSubjectFocus(e.target.value as SubjectKey | 'ALL')}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="ALL">
                    {pickLang(lang, {
                      en: 'Any Mock Test (Full or Custom)',
                      hi: 'कोई भी मॉक टेस्ट (फुल या कस्टम)',
                      bn: 'যেকোনো মক টেস্ট (পূর্ণ বা কাস্টম)',
                      ta: 'எந்த மாதிரித் தேர்வும் (முழு / தனிப்பயன்)',
                    })}
                  </option>
                  {SUBJECTS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {pickLang(lang, {
                        en: `Includes ${getSubjectLabel(s.key, 'en')}`,
                        hi: `${getSubjectLabel(s.key, 'hi')} शामिल मॉक`,
                        bn: `${getSubjectLabel(s.key, 'bn')} সহ মক`,
                        ta: `${getSubjectLabel(s.key, 'ta')} உட்பட`,
                      })}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="sp-target-count" className="text-xs font-semibold text-[var(--er-text-secondary)]">
                  {goalType === 'topic'
                    ? pickLang(lang, {
                        en: 'Weekly Question Target',
                        hi: 'साप्ताहिक प्रश्न लक्ष्य',
                        bn: 'সাপ্তাহিক প্রশ্ন লক্ষ্য',
                        ta: 'வாராந்திர வினா இலக்கு',
                      })
                    : pickLang(lang, {
                        en: 'Weekly Mock Test Target',
                        hi: 'साप्ताहिक मॉक टेस्ट लक्ष्य',
                        bn: 'সাপ্তাহিক মক টেস্ট লক্ষ্য',
                        ta: 'வாராந்திர மாதிரித் தேர்வு இலக்கு',
                      })}
                </label>
                <span className="text-xs font-mono-num text-[var(--er-text-muted)]">
                  {formatWeekRangeLabel(selectedWeekStart, selectedWeekEnd, lang)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {countPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      playSoundEffect('click');
                      setTargetCount(preset);
                    }}
                    className={`er-press-btn min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-mono-num font-semibold cursor-pointer transition-colors ${
                      targetCount === preset
                        ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                        : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                    }`}
                  >
                    {preset}{' '}
                    {goalType === 'topic'
                      ? pickLang(lang, {
                          en: 'Qs',
                          hi: 'प्रश्न',
                          bn: 'প্রশ্ন',
                          ta: 'வினா',
                        })
                      : pickLang(lang, {
                          en: 'Mocks',
                          hi: 'टेस्ट',
                          bn: 'মক',
                          ta: 'தேர்வு',
                        })}
                  </button>
                ))}
                <input
                  id="sp-target-count"
                  type="number"
                  min={1}
                  max={500}
                  value={targetCount}
                  onChange={(e) => setTargetCount(Number(e.target.value))}
                  className="w-24 min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm font-mono-num text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sp-custom-title" className="text-xs font-semibold text-[var(--er-text-secondary)] block">
                {pickLang(lang, {
                  en: 'Goal Label (Optional)',
                  hi: 'लक्ष्य का शीर्षक (वैकल्पिक)',
                  bn: 'লক্ষ্যের শিরোনাম (ঐচ্ছিক)',
                  ta: 'இலக்குப் பெயர் (விருப்பம்)',
                })}
              </label>
              <input
                id="sp-custom-title"
                type="text"
                maxLength={120}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={
                  goalType === 'topic'
                    ? pickLang(lang, {
                        en: `e.g., Revise ${topic} before Sunday`,
                        hi: `उदा. ${getTopicLabel(topic, 'hi')} रिवीजन`,
                        bn: `যেমন: ${getTopicLabel(topic, 'bn')} অনুশীলন`,
                        ta: `எ.கா., ${getTopicLabel(topic, 'ta')} திருப்புதல்`,
                      })
                    : pickLang(lang, {
                        en: 'e.g., Weekend SSC CGL Mock Sprint',
                        hi: 'उदा. SSC CGL टियर-1 फुल मॉक',
                        bn: 'যেমন: সপ্তাহান্তে SSC CGL মক স্প্রিন্ট',
                        ta: 'எ.கா., வார இறுதி SSC CGL தேர்வு',
                      })
                }
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {formError && <p className="text-xs font-medium text-rose-500">{formError}</p>}

            <button
              type="submit"
              disabled={saving}
              className="er-btn-primary w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>
                {saving
                  ? pickLang(lang, {
                      en: 'Saving Goal...',
                      hi: 'सहेजा जा रहा है...',
                      bn: 'সংরক্ষণ করা হচ্ছে...',
                      ta: 'சேமிக்கப்படுகிறது...',
                    })
                  : pickLang(lang, {
                      en: 'Create Weekly Goal',
                      hi: 'साप्ताहिक लक्ष्य जोड़ें',
                      bn: 'সাপ্তাহিক লক্ষ্য তৈরি করুন',
                      ta: 'வாராந்திர இலக்கை உருவாக்கு',
                    })}
              </span>
            </button>
          </form>
        </section>

        {/* Weekly Goals Tracker List */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Tracked Weekly Goals',
                hi: 'आपके साप्ताहिक लक्ष्य',
                bn: 'আপনার সাপ্তাহিক লক্ষ্যসমূহ',
                ta: 'கண்காணிக்கப்படும் வாராந்திர இலக்குகள்',
              })}
            </h2>
            <span className="text-xs font-mono-num text-[var(--er-text-muted)]">
              {enrichedGoals.length}{' '}
              {pickLang(lang, {
                en: 'total',
                hi: 'कुल लक्ष्य',
                bn: 'মোট',
                ta: 'மொத்தம்',
              })}
            </span>
          </div>

          {enrichedGoals.length === 0 ? (
            <div className="p-8 rounded-[18px] border border-dashed border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-2">
              <Calendar className="w-8 h-8 mx-auto text-[var(--er-accent-text)]" />
              <p className="text-sm font-semibold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'No weekly goals set yet',
                  hi: 'अभी तक कोई साप्ताहिक लक्ष्य नहीं बनाया गया है',
                  bn: 'এখনো কোনো সাপ্তাহিক লক্ষ্য তৈরি করা হয়নি',
                  ta: 'இதுவரை வாராந்திர இலக்குகள் எதுவும் அமைக்கப்படவில்லை',
                })}
              </p>
              <p className="text-xs text-[var(--er-text-muted)] max-w-md mx-auto">
                {pickLang(lang, {
                  en: 'Create a topic target (e.g., 20 Percentage questions) or a mock test target — progress updates automatically as you practice.',
                  hi: 'बाईं ओर से एक टॉपिक अभ्यास लक्ष्य या मॉक टेस्ट लक्ष्य जोड़ें — आपकी प्रगति स्वतः अपडेट होगी।',
                  bn: 'বাম দিক থেকে একটি অধ্যায় বা মক টেস্টের লক্ষ্য যোগ করুন — অনুশীলনের সাথে সাথে অগ্রগতি স্বয়ংক্রিয়ভাবে আপডেট হবে।',
                  ta: 'தலைப்பு அல்லது மாதிரித் தேர்வு இலக்கை உருவாக்குங்கள் — நீங்கள் பயிற்சி செய்யும்போது முன்னேற்றம் தானாகப் புதுப்பிக்கப்படும்.',
                })}
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {enrichedGoals.map(({ goal, stats, isCurrentWeek, isUpcomingWeek }) => (
                <div
                  key={goal.id}
                  className="p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--er-text-muted)]">
                        <span className="text-[var(--er-accent-text)] font-semibold">
                          {goal.goalType === 'topic'
                            ? pickLang(lang, {
                                en: 'Topic Goal',
                                hi: 'टॉपिक लक्ष्य',
                                bn: 'অধ্যায় লক্ষ্য',
                                ta: 'தலைப்பு இலக்கு',
                              })
                            : pickLang(lang, {
                                en: 'Mock Goal',
                                hi: 'मॉक टेस्ट लक्ष्य',
                                bn: 'মক টেস্ট লক্ষ্য',
                                ta: 'மாதிரித் தேர்வு இலக்கு',
                              })}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span className="text-[var(--er-text-secondary)]">
                          {goal.goalType === 'topic' && goal.subject && goal.topic
                            ? `${getSubjectLabel(goal.subject, lang)} / ${getTopicLabel(goal.topic, lang)}`
                            : goal.subject
                            ? `${getSubjectLabel(goal.subject, lang)} ${pickLang(lang, {
                                en: 'Focus',
                                hi: 'फोकस',
                                bn: 'ফোকাস',
                                ta: 'கவனம்',
                              })}`
                            : pickLang(lang, {
                                en: 'All Subjects',
                                hi: 'सभी विषय',
                                bn: 'সকল বিষয়',
                                ta: 'அனைத்துப் பாடங்கள்',
                              })}
                        </span>
                        <span aria-hidden="true">•</span>
                        <span className="font-mono-num">
                          {isCurrentWeek
                            ? pickLang(lang, {
                                en: 'This Week',
                                hi: 'यह सप्ताह',
                                bn: 'এই সপ্তাহ',
                                ta: 'இந்த வாரம்',
                              })
                            : isUpcomingWeek
                            ? pickLang(lang, {
                                en: 'Next Week',
                                hi: 'आगामी सप्ताह',
                                bn: 'আগামী সপ্তাহ',
                                ta: 'அடுத்த வாரம்',
                              })
                            : ''}{' '}
                          ({formatWeekRangeLabel(goal.weekStart, goal.weekEnd, lang)})
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--er-text)] truncate">{goal.title}</h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold inline-flex items-center gap-1 ${
                          stats.isCompleted ? 'text-[var(--er-success)]' : 'text-[var(--er-accent-text)]'
                        }`}
                      >
                        {stats.isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>
                          {stats.isCompleted
                            ? pickLang(lang, {
                                en: 'Completed',
                                hi: 'पूर्ण',
                                bn: 'সম্পন্ন',
                                ta: 'நிறைவடைந்தது',
                              })
                            : pickLang(lang, {
                                en: 'In Progress',
                                hi: 'प्रगति पर',
                                bn: 'চলমান',
                                ta: 'செயல்பாட்டில்',
                              })}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          void onDeleteGoal(goal.id);
                        }}
                        aria-label={pickLang(lang, {
                          en: 'Delete study goal',
                          hi: 'अध्ययन लक्ष्य हटाएं',
                          bn: 'লক্ষ্য মুছুন',
                          ta: 'இலக்கை நீக்கு',
                        })}
                        className="er-press-icon min-h-[36px] min-w-[36px] rounded-lg text-[var(--er-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="font-mono-num font-semibold text-[var(--er-text)]">
                        {stats.completed} / {goal.targetCount}{' '}
                        <span className="font-normal text-[var(--er-text-muted)]">
                          {goal.goalType === 'topic'
                            ? pickLang(lang, {
                                en: 'questions solved',
                                hi: 'प्रश्न हल',
                                bn: 'টি প্রশ্ন সমাধান',
                                ta: 'வினாக்கள் தீர்க்கப்பட்டன',
                              })
                            : pickLang(lang, {
                                en: 'mocks completed',
                                hi: 'मॉक पूर्ण',
                                bn: 'টি মক সম্পন্ন',
                                ta: 'தேர்வுகள் முடிந்தன',
                              })}
                        </span>
                      </div>
                      <div className="font-mono-num text-[var(--er-text-secondary)] flex items-center gap-2.5">
                        {stats.accuracy !== null && (
                          <span>
                            {pickLang(lang, {
                              en: 'Accuracy',
                              hi: 'सटीकता',
                              bn: 'নির্ভুলতা',
                              ta: 'துல்லியம்',
                            })}
                            : {stats.accuracy}%
                          </span>
                        )}
                        <span className="font-semibold text-[var(--er-accent-text)]">{stats.pct}%</span>
                      </div>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-[var(--er-track)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          stats.isCompleted ? 'bg-[var(--er-success)]' : 'bg-[#2563EB]'
                        }`}
                        style={{ width: `${stats.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--er-text-muted)] font-mono-num">
                      {stats.isCompleted
                        ? pickLang(lang, {
                            en: 'Weekly target achieved',
                            hi: 'साप्ताहिक लक्ष्य सफलतापूर्वक पूरा हुआ',
                            bn: 'সাপ্তাহিক লক্ষ্য সফলভাবে অর্জিত হয়েছে',
                            ta: 'வாராந்திர இலக்கு வெற்றிகரமாக அடையப்பட்டது',
                          })
                        : pickLang(lang, {
                            en: `Remaining: ${Math.max(0, goal.targetCount - stats.completed)}`,
                            hi: `शेष: ${Math.max(0, goal.targetCount - stats.completed)}`,
                            bn: `বাকি: ${Math.max(0, goal.targetCount - stats.completed)}`,
                            ta: `மீதம்: ${Math.max(0, goal.targetCount - stats.completed)}`,
                          })}
                    </span>

                    {goal.goalType === 'topic' && goal.subject && goal.topic ? (
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          onPracticeTopic(goal.subject!, goal.topic!);
                        }}
                        className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text)] border border-[var(--er-border)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>
                          {pickLang(lang, {
                            en: 'Practice Topic',
                            hi: 'टॉपिक अभ्यास करें',
                            bn: 'অধ্যায় অনুশীলন করুন',
                            ta: 'தலைப்பைப் பயிற்சி செய்',
                          })}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          onStartMock();
                        }}
                        className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text)] border border-[var(--er-border)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>
                          {pickLang(lang, {
                            en: 'Start Mock Test',
                            hi: 'मॉक टेस्ट शुरू करें',
                            bn: 'মক টেস্ট শুরু করুন',
                            ta: 'மாதிரித் தேர்வைத் தொடங்கு',
                          })}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
