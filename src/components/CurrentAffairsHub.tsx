import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileDown,
  HelpCircle,
  History,
  Layers,
  ListChecks,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { pickLang, t } from '../data/i18n.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { downloadProtectedPdf } from '../utils/pdfDownload.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import type {
  CaAutomationConfig,
  CurrentAffairMcq,
  CurrentAffairsCategory,
  CurrentAffairsPdfPeriod,
  Language,
  LiveCurrentAffairArticle,
  Question,
} from '../types/exam.ts';

interface CurrentAffairsHubProps {
  lang: Language;
  studentToken: string | null;
}

type HubViewMode =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | '6months'
  | 'oneliners'
  | 'notes'
  | 'topics'
  | 'quiz'
  | 'pyq_ca';

const ALL_CA_CATEGORIES: CurrentAffairsCategory[] = [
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

const CATEGORY_LABELS: Record<CurrentAffairsCategory, Record<Language, string>> = {
  National: { en: 'National', hi: 'राष्ट्रीय', bn: 'জাতীয়', ta: 'தேசியம்' },
  International: { en: 'International', hi: 'अंतर्राष्ट्रीय', bn: 'আন্তর্জাতিক', ta: 'சர்வதேசம்' },
  Economy: { en: 'Economy', hi: 'अर्थव्यवस्था', bn: 'অর্থনীতি', ta: 'பொருளாதாரம்' },
  'Science and Technology': {
    en: 'Science & Tech',
    hi: 'विज्ञान व तकनीक',
    bn: 'বিজ্ঞান ও প্রযুক্তি',
    ta: 'அறிவியல் & தொழில்நுட்பம்',
  },
  Defence: { en: 'Defence', hi: 'रक्षा', bn: 'প্রতিরক্ষা', ta: 'பாதுகாப்பு' },
  Sports: { en: 'Sports', hi: 'खेल', bn: 'খেলাধুলা', ta: 'விளையாட்டு' },
  Awards: { en: 'Awards', hi: 'पुरस्कार', bn: 'পুরস্কার', ta: 'விருதுகள்' },
  Appointments: { en: 'Appointments', hi: 'नियुक्तियाँ', bn: 'নিয়োগ', ta: 'நியமனங்கள்' },
  'Government Schemes': {
    en: 'Govt Schemes',
    hi: 'सरकारी योजनाएँ',
    bn: 'সরকারি প্রকল্প',
    ta: 'அரசுத் திட்டங்கள்',
  },
  'Important Reports and Indexes': {
    en: 'Reports & Indexes',
    hi: 'रिपोर्ट व सूचकांक',
    bn: 'রিপোর্ট ও সূচক',
    ta: 'அறிக்கைகள் & குறியீடுகள்',
  },
};

const PDF_DOWNLOAD_OPTIONS: Array<{
  period: CurrentAffairsPdfPeriod;
  titleEn: string;
  titleHi: string;
  subEn: string;
}> = [
  {
    period: 'daily',
    titleEn: 'Daily Current Affairs PDF',
    titleHi: 'दैनिक करंट अफेयर्स PDF',
    subEn: 'Latest 24-48h Briefs & MCQs',
  },
  {
    period: 'weekly',
    titleEn: 'Weekly Current Affairs PDF',
    titleHi: 'साप्ताहिक करंट अफेयर्स PDF',
    subEn: '7-Day Topic Digest & Facts',
  },
  {
    period: 'monthly',
    titleEn: 'Monthly Current Affairs PDF',
    titleHi: 'मासिक करंट अफेयर्स PDF',
    subEn: '30-Day Compendium + Quiz',
  },
  {
    period: '6months',
    titleEn: 'Last 6 Months CA PDF',
    titleHi: 'पिछले 6 महीने CA PDF',
    subEn: 'Half-Yearly Revision Pack',
  },
];

function daysAgoIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  return dt.toISOString().slice(0, 10);
}

function formatPublishedDate(publishedDate: string, publishedAt?: string): string {
  const src = publishedAt || publishedDate;
  if (!src) return '';
  const dt = new Date(src);
  if (Number.isNaN(dt.getTime())) return publishedDate;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function CurrentAffairsHub({ lang, studentToken }: CurrentAffairsHubProps) {
  const [articles, setArticles] = useState<LiveCurrentAffairArticle[]>([]);
  const [categories, setCategories] = useState<CurrentAffairsCategory[]>(ALL_CA_CATEGORIES);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<
    Record<string, { selectedIndex: number; isCorrect: boolean }>
  >({});
  const [config, setConfig] = useState<CaAutomationConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState<HubViewMode>('daily');
  const [selectedCategory, setSelectedCategory] = useState<CurrentAffairsCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [contentLang, setContentLang] = useState<'hi' | 'en'>(lang === 'en' ? 'en' : 'hi');
  const [expandedQuizArticleIds, setExpandedQuizArticleIds] = useState<Record<string, boolean>>({});
  const [readerArticle, setReaderArticle] = useState<LiveCurrentAffairArticle | null>(null);

  // 4 CA PDF download state
  const [pdfLang, setPdfLang] = useState<'en' | 'hi' | 'bilingual'>('bilingual');
  const [downloadingPdfPeriod, setDownloadingPdfPeriod] =
    useState<CurrentAffairsPdfPeriod | null>(null);
  const [pdfNotice, setPdfNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Previous CA PYQ Questions
  const [pyqCaQuestions, setPyqCaQuestions] = useState<Question[]>([]);
  const [pyqCaAttempts, setPyqCaAttempts] = useState<Record<string, number>>({});

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-ExamRatio-Client': getOrCreateClientId(),
    };
    if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
    return headers;
  }, [studentToken]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, pyqRes] = await Promise.all([
        fetch('/api/live-ca?limit=200', { headers: authHeaders() }),
        fetch('/api/questions?limit=60', { headers: authHeaders() }).catch(() => null),
      ]);
      if (!res.ok) throw new Error('Unable to load live current affairs.');
      const data = await res.json();
      setArticles(Array.isArray(data.articles) ? data.articles : []);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      setBookmarks(Array.isArray(data.bookmarks) ? data.bookmarks : []);
      setQuizAttempts(
        data.quizAttempts && typeof data.quizAttempts === 'object' ? data.quizAttempts : {}
      );
      if (data.config) setConfig(data.config);

      if (pyqRes && pyqRes.ok) {
        const qData = await pyqRes.json().catch(() => ({}));
        const allQ: Question[] = Array.isArray(qData.questions)
          ? qData.questions
          : Array.isArray(qData)
          ? qData
          : [];
        const caOnly = allQ.filter(
          (q) =>
            /current|affairs|gk|general awareness|award|scheme|policy|index|appointment|summit|budget/i.test(
              `${q.subject || ''} ${q.topic || ''} ${q.questionEn || ''}`
            )
        );
        setPyqCaQuestions(caOnly.slice(0, 30));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load current affairs.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadFeed();
    const timer = window.setInterval(() => {
      void loadFeed();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadFeed]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    articles.forEach((a) => {
      if (a.publishedDate && a.publishedDate.length >= 7) {
        set.add(a.publishedDate.slice(0, 7));
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [articles]);

  useEffect(() => {
    if (viewMode === 'monthly' && !monthFilter && availableMonths.length > 0) {
      setMonthFilter(availableMonths[0]);
    }
  }, [viewMode, monthFilter, availableMonths]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const dailyCutoff = daysAgoIso(2);
    const weeklyCutoff = daysAgoIso(7);
    const monthlyCutoff = daysAgoIso(31);
    const sixMonthCutoff = daysAgoIso(184);

    return articles.filter((a) => {
      if (selectedCategory !== 'ALL' && a.category !== selectedCategory) return false;
      if (bookmarkedOnly && !bookmarks.includes(a.id)) return false;

      if (dateFilter) {
        if (a.publishedDate !== dateFilter) return false;
      } else {
        if (viewMode === 'daily' && a.publishedDate < dailyCutoff) {
          // If dataset only has older items, show all latest rather than empty
          if (articles.some((x) => x.publishedDate >= dailyCutoff)) return false;
        }
        if (viewMode === 'weekly' && a.publishedDate < weeklyCutoff) {
          if (articles.some((x) => x.publishedDate >= weeklyCutoff)) return false;
        }
        if (viewMode === 'monthly') {
          if (monthFilter) {
            if (!a.publishedDate.startsWith(monthFilter)) return false;
          } else if (a.publishedDate < monthlyCutoff) {
            return false;
          }
        }
        if (viewMode === '6months' && a.publishedDate < sixMonthCutoff) {
          return false;
        }
      }

      if (!q) return true;
      return (
        a.titleHi.toLowerCase().includes(q) ||
        a.titleEn.toLowerCase().includes(q) ||
        a.summaryHi.toLowerCase().includes(q) ||
        a.summaryEn.toLowerCase().includes(q) ||
        a.sourceName.toLowerCase().includes(q) ||
        a.facts.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [
    articles,
    selectedCategory,
    bookmarkedOnly,
    bookmarks,
    viewMode,
    dateFilter,
    monthFilter,
    searchQuery,
  ]);

  const articlesGroupedByTopic = useMemo(() => {
    const map = new Map<CurrentAffairsCategory, LiveCurrentAffairArticle[]>();
    for (const a of filteredArticles) {
      const list = map.get(a.category) || [];
      list.push(a);
      map.set(a.category, list);
    }
    return Array.from(map.entries());
  }, [filteredArticles]);

  const dailyQuizQuestions = useMemo(() => {
    const list: Array<{ article: LiveCurrentAffairArticle; mcq: CurrentAffairMcq }> = [];
    for (const art of filteredArticles) {
      for (const mcq of art.mcqs) {
        list.push({ article: art, mcq });
      }
    }
    return list;
  }, [filteredArticles]);

  const quizScoreStats = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    for (const item of dailyQuizQuestions) {
      const att = quizAttempts[item.mcq.id];
      if (att) {
        attempted++;
        if (att.isCorrect) correct++;
      }
    }
    return { attempted, correct, total: dailyQuizQuestions.length };
  }, [dailyQuizQuestions, quizAttempts]);

  const handleDownloadCaPdf = async (period: CurrentAffairsPdfPeriod) => {
    if (downloadingPdfPeriod) return;
    playSoundEffect('click');
    setDownloadingPdfPeriod(period);
    setPdfNotice(null);
    try {
      const res = await downloadProtectedPdf({
        url: `/api/live-ca/pdf/${encodeURIComponent(period)}?lang=${encodeURIComponent(pdfLang)}&download=1`,
        fallbackFilename: `ExamRatio_CA_${period}_${pdfLang}.pdf`,
        token: studentToken,
      });
      playSoundEffect('complete');
      setPdfNotice({
        type: 'ok',
        text: `Downloaded ${res.filename} (${Math.max(1, Math.round(res.bytes / 1024))} KB)`,
      });
    } catch (err) {
      setPdfNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate Current Affairs PDF.',
      });
    } finally {
      setDownloadingPdfPeriod(null);
    }
  };

  const handleToggleBookmark = async (articleId: string) => {
    playSoundEffect('click');
    const next = !bookmarks.includes(articleId);
    setBookmarks((prev) => (next ? [articleId, ...prev] : prev.filter((id) => id !== articleId)));
    try {
      await fetch('/api/live-ca/bookmark', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ articleId, bookmarked: next }),
      });
    } catch {
      // keep optimistic UI state
    }
  };

  const handleAnswerMcq = async (
    articleId: string,
    mcq: CurrentAffairMcq,
    selectedIndex: number
  ) => {
    const isCorrect = selectedIndex === mcq.correctIndex;
    playSoundEffect(isCorrect ? 'correct' : 'wrong');
    triggerHaptic(isCorrect ? 12 : 18);
    setQuizAttempts((prev) => ({
      ...prev,
      [mcq.id]: { selectedIndex, isCorrect },
    }));
    try {
      await fetch('/api/live-ca/quiz-attempt', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          articleId,
          mcqId: mcq.id,
          selectedIndex,
          isCorrect,
        }),
      });
    } catch {
      // ignore transient error
    }
  };

  const formatMonthLabel = (ym: string) => {
    const [y, m] = ym.split('-');
    const dt = new Date(Number(y), Number(m) - 1, 1);
    if (Number.isNaN(dt.getTime())) return ym;
    return dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      month: 'long',
      year: 'numeric',
    });
  };

  const bannerArtwork =
    selectedCategory === 'Science and Technology' || selectedCategory === 'Defence'
      ? '/media/news/science_space.jpg'
      : '/media/news/governance_brief.jpg';

  return (
    <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
      {/* Header */}
      <section className="relative overflow-hidden rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-7">
        <img
          src={bannerArtwork}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 er-diagonal-pattern opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#2563EB]"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--er-accent-text)] font-bold">
              <Newspaper className="w-4 h-4" />
              <span>PIB · RBI · ISRO · MEA · DD News · Verified Feeds</span>
              {config?.lastRunAt && (
                <>
                  <span aria-hidden="true" className="text-[var(--er-text-muted)]">·</span>
                  <span className="text-[var(--er-text-secondary)] font-mono-num">
                    {pickLang(lang, { en: 'Synced', hi: 'अपडेटेड', bn: 'আপডেট', ta: 'புதுப்பிப்பு' })}{' '}
                    {new Date(config.lastRunAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)] tracking-tight">
              {t(lang, 'currentAffairsTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] max-w-2xl">
              {t(lang, 'currentAffairsSub')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] p-1">
              <button
                type="button"
                onClick={() => setContentLang('hi')}
                className={`er-press-btn px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  contentLang === 'hi'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                सरल हिन्दी
              </button>
              <button
                type="button"
                onClick={() => setContentLang('en')}
                className={`er-press-btn px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  contentLang === 'en'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadFeed()}
              className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[var(--er-accent-text)] ${loading ? 'animate-spin' : ''}`}
              />
              <span>{lang === 'hi' ? 'रीफ्रेश' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Complete Current Affairs Mode Switcher Tabs */}
        <div className="relative z-10 mt-5 flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              ['daily', 'Daily CA', 'दैनिक CA'],
              ['weekly', 'Weekly CA', 'साप्ताहिक CA'],
              ['monthly', 'Monthly CA', 'मासिक CA'],
              ['6months', 'Last 6 Months', 'पिछले 6 महीने'],
              ['oneliners', 'One-Liners', 'वन-लाइनर्स'],
              ['notes', 'Short Notes', 'संक्षिप्त नोट्स'],
              ['topics', 'Topic-Wise', 'विषयवार'],
              ['quiz', `Exam MCQs (${dailyQuizQuestions.length})`, `परीक्षा MCQs (${dailyQuizQuestions.length})`],
              ['pyq_ca', `Previous CA Qs (${pyqCaQuestions.length})`, `पिछले CA प्रश्न (${pyqCaQuestions.length})`],
            ] as Array<[HubViewMode, string, string]>
          ).map(([key, labelEn, labelHi]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setViewMode(key);
              }}
              className={`er-press-btn min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                viewMode === key
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
              }`}
            >
              {contentLang === 'hi' ? labelHi : labelEn}
            </button>
          ))}
        </div>
      </section>

      {/* 4-Category Current Affairs PDF Download Center */}
      <section className="p-4 sm:p-5 rounded-[18px] bg-[#0B1220] border border-slate-800 text-slate-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <FileDown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                {contentLang === 'hi'
                  ? 'करंट अफेयर्स PDF डाउनलोड केंद्र (ऑफलाइन पठन)'
                  : 'Current Affairs PDF Downloads (Offline Reading)'}
              </h2>
              <p className="text-xs text-slate-300">
                {contentLang === 'hi'
                  ? 'दैनिक, साप्ताहिक, मासिक और पिछले 6 महीनों की व्यवस्थित परीक्षा नोट्स व MCQ PDF डाउनलोड करें'
                  : 'Topic-wise headings, short notes, key facts, publication dates & exam MCQs in 4 separate PDFs'}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-900 border border-slate-700 p-1 self-start sm:self-auto shrink-0">
            {(
              [
                ['bilingual', 'Bilingual (EN+HI)'],
                ['en', 'English PDF'],
                ['hi', 'हिन्दी PDF'],
              ] as const
            ).map(([code, lbl]) => (
              <button
                key={code}
                type="button"
                onClick={() => setPdfLang(code)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  pdfLang === code ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PDF_DOWNLOAD_OPTIONS.map((opt) => {
            const busy = downloadingPdfPeriod === opt.period;
            return (
              <button
                key={opt.period}
                type="button"
                disabled={Boolean(downloadingPdfPeriod)}
                onClick={() => void handleDownloadCaPdf(opt.period)}
                className="p-3.5 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 hover:border-blue-500 text-left flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white truncate">
                    {contentLang === 'hi' ? opt.titleHi : opt.titleEn}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{opt.subEn}</div>
                </div>
                <span className="w-9 h-9 rounded-lg bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#93C5FD] flex items-center justify-center shrink-0">
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {pdfNotice && (
          <div
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              pdfNotice.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
            }`}
          >
            {pdfNotice.text}
          </div>
        )}
      </section>

      {/* Search, Date / Month Filter & Category Bar */}
      <section className="p-4 sm:p-5 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 min-w-0 overflow-hidden">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pickLang(lang, {
                en: 'Search headline, fact, scheme, or source (PIB, RBI, ISRO)...',
                hi: 'समाचार, तथ्य, योजना या स्रोत (PIB, RBI, ISRO) खोजें...',
                bn: 'সংবাদ, তথ্য, প্রকল্প বা উৎস (PIB, RBI, ISRO) খুঁজুন...',
                ta: 'செய்தி, தகவல், திட்டம் அல்லது ஆதாரத்தைத் தேடு...',
              })}
              className="min-h-[42px] w-full pl-10 pr-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
            />
          </div>

          {viewMode === 'monthly' ? (
            <div className="flex items-center gap-2 shrink-0">
              <Calendar className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Filter by month"
                className="min-h-[42px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)]"
              >
                <option value="">
                  {pickLang(lang, { en: 'All Months', hi: 'सभी महीने', bn: 'সকল মাস', ta: 'அனைத்து மாதங்கள்' })}
                </option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthLabel(ym)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <Calendar className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by date"
                className="min-h-[42px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] font-mono-num"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-xs text-[var(--er-accent-text)] hover:underline px-2 cursor-pointer"
                >
                  {pickLang(lang, { en: 'Clear', hi: 'हटाएं', bn: 'মুছুন', ta: 'அழி' })}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setBookmarkedOnly((b) => !b)}
            className={`er-press-btn min-h-[42px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              bookmarkedOnly
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, { en: 'Saved', hi: 'सहेजे गए', bn: 'সংরক্ষিত', ta: 'சேமித்தவை' })} ({bookmarks.length})
            </span>
          </button>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`er-press-btn min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selectedCategory === 'ALL'
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
            }`}
          >
            {pickLang(lang, { en: 'All Categories', hi: 'सभी श्रेणियाँ', bn: 'সকল বিভাগ', ta: 'அனைத்து பிரிவுகள்' })}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`er-press-btn min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
              }`}
            >
              {CATEGORY_LABELS[cat]?.[lang] ?? cat}
            </button>
          ))}
        </div>
      </section>

      {/* Main Content */}
      {loading && articles.length === 0 ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-[18px] er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-[18px] border border-[#EF4444]/40 bg-[var(--er-card)] text-center space-y-3">
          <p className="text-sm text-[#EF4444]">{error}</p>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="min-h-[40px] px-4 py-2 rounded-xl er-btn-primary text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : viewMode === 'pyq_ca' ? (
        <section key="ca-pyq" className="animate-section-enter space-y-4">
          <div className="p-4 sm:p-5 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[var(--er-text)]">
                {contentLang === 'hi'
                  ? 'पिछली परीक्षाओं के करंट अफेयर्स प्रश्न (PYQ Current Affairs)'
                  : 'Previous Exam Current Affairs & GK Questions'}
              </h2>
              <p className="text-xs text-[var(--er-text-muted)]">
                Important previously asked Current Affairs & General Awareness questions for SSC, Railway & State Police
              </p>
            </div>
          </div>

          {pyqCaQuestions.length === 0 ? (
            <div className="p-8 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] text-center text-sm text-[var(--er-text-muted)]">
              No previous current affairs questions found yet. Try the Exam MCQs tab!
            </div>
          ) : (
            <div className="space-y-4">
              {pyqCaQuestions.map((q, idx) => {
                const picked = pyqCaAttempts[q.id];
                const answered = typeof picked === 'number';
                const qText = contentLang === 'hi' ? q.questionHi || q.questionEn : q.questionEn;
                const opts =
                  contentLang === 'hi' && q.optionsHi?.length ? q.optionsHi : q.optionsEn;
                const exp =
                  contentLang === 'hi'
                    ? q.explanationHi || q.explanationEn
                    : q.explanationEn;
                return (
                  <div
                    key={q.id}
                    className="p-4 sm:p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--er-text-muted)]">
                      <span className="font-mono-num font-bold text-[var(--er-accent-text)]">
                        PYQ #{idx + 1}
                      </span>
                      <span>
                        {q.examName || q.subject} {q.examYear ? `· ${q.examYear}` : ''}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--er-text)] leading-snug">{qText}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {opts.map((opt: string, oIdx: number) => {
                        const isPicked = picked === oIdx;
                        const isKey = oIdx === q.correctIndex;
                        let cls =
                          'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] hover:border-[#2563EB]/70';
                        if (answered) {
                          if (isKey) cls = 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]';
                          else if (isPicked && !isKey)
                            cls = 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
                          else
                            cls = 'border-[var(--er-border)] bg-[var(--er-card)]/60 text-[var(--er-text-muted)]';
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => {
                              playSoundEffect(oIdx === q.correctIndex ? 'correct' : 'wrong');
                              setPyqCaAttempts((prev) => ({ ...prev, [q.id]: oIdx }));
                            }}
                            className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                          >
                            <span>
                              <strong className="font-mono-num mr-2 text-[var(--er-accent-text)]">
                                {['A', 'B', 'C', 'D'][oIdx]}.
                              </strong>
                              {opt}
                            </span>
                            {answered && isKey && <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />}
                            {answered && isPicked && !isKey && (
                              <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {answered && exp && (
                      <div className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs text-[var(--er-text-secondary)]">
                        <strong className="text-[var(--er-accent-text)] mr-1">Explanation:</strong>
                        {exp}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : viewMode === 'quiz' ? (
        <section key="ca-quiz" className="animate-section-enter space-y-4">
          <div className="p-4 sm:p-5 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Current Affairs Exam-Oriented MCQs',
                    hi: 'करंट अफेयर्स परीक्षा-उपयोगी क्विज़',
                    bn: 'সাম্প্রতিকী পরীক্ষা কুইজ',
                    ta: 'நடப்பு நிகழ்வுகள் தேர்வு வினாடி-வினா',
                  })}
                </h2>
                <p className="text-xs text-[var(--er-text-muted)]">
                  Exam MCQs generated strictly from verified current affairs updates
                </p>
              </div>
            </div>
            <div className="font-mono-num text-sm font-bold text-[var(--er-accent-text)]">
              {quizScoreStats.correct} / {quizScoreStats.attempted}{' '}
              <span className="text-xs font-normal text-[var(--er-text-muted)]">
                ({quizScoreStats.total} total)
              </span>
            </div>
          </div>

          {dailyQuizQuestions.length === 0 ? (
            <div className="p-8 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] text-center text-sm text-[var(--er-text-muted)]">
              No MCQs match the active filters.
            </div>
          ) : (
            <div className="space-y-4">
              {dailyQuizQuestions.map(({ article, mcq }, idx) => (
                <McqCard
                  key={mcq.id}
                  index={idx + 1}
                  article={article}
                  mcq={mcq}
                  contentLang={contentLang}
                  attempt={quizAttempts[mcq.id]}
                  onSelect={(optIdx) => void handleAnswerMcq(article.id, mcq, optIdx)}
                />
              ))}
            </div>
          )}
        </section>
      ) : filteredArticles.length === 0 ? (
        <div className="p-8 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] text-center space-y-2">
          <Newspaper className="w-7 h-7 text-[var(--er-text-muted)] mx-auto opacity-70" />
          <p className="text-sm font-semibold text-[var(--er-text)]">
            {pickLang(lang, {
              en: 'No matching current affairs articles found.',
              hi: 'चयनित फ़िल्टर के लिए कोई समाचार नहीं मिला।',
              bn: 'নির্বাচিত ফিল্টারের জন্য কোনো সংবাদ পাওয়া যায়নি।',
              ta: 'தேர்ந்தெடுத்த வடிப்பான்களுக்கு செய்திகள் எதுவும் இல்லை.',
            })}
          </p>
        </div>
      ) : viewMode === 'oneliners' ? (
        <section key="ca-oneliners" className="animate-section-enter rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ListChecks className="w-5 h-5 text-[var(--er-accent-text)]" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--er-text)]">
              {contentLang === 'hi'
                ? 'महत्वपूर्ण वन-लाइनर्स (Important One-Liners)'
                : 'Important Exam One-Liners Digest'}
            </h2>
          </div>
          <div className="divide-y divide-[var(--er-border)]">
            {filteredArticles.map((art, idx) => {
              const oneLiner =
                (contentLang === 'hi' ? art.oneLinerHi || art.titleHi : art.oneLinerEn || art.titleEn) ||
                art.titleEn;
              return (
                <div
                  key={art.id}
                  onClick={() => setReaderArticle(art)}
                  className="py-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-[var(--er-card-alt)]/50 px-2 rounded-lg transition-colors"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--er-text-muted)]">
                      <span className="font-mono-num text-[var(--er-accent-text)] font-bold mr-1.5">
                        #{idx + 1}
                      </span>
                      <span className="text-[var(--er-accent-text)]">{art.category}</span>
                      {' · '}
                      <span className="font-mono-num">{art.publishedDate}</span>
                      {' · '}
                      <span>{art.sourceName}</span>
                    </div>
                    <p className="text-sm font-medium text-[var(--er-text)] leading-relaxed">
                      {oneLiner}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setReaderArticle(art);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[11px] font-bold text-[var(--er-accent-text)] shrink-0 cursor-pointer"
                  >
                    Read Note
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : viewMode === 'topics' ? (
        <section key="ca-topics" className="animate-section-enter space-y-4">
          {articlesGroupedByTopic.map(([cat, list]) => (
            <div
              key={cat}
              className="p-5 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--er-border)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--er-accent-text)]" />
                  <h2 className="font-display text-base font-bold text-[var(--er-text)]">
                    {CATEGORY_LABELS[cat]?.[lang] ?? cat}
                  </h2>
                </div>
                <span className="font-mono-num text-xs font-bold text-[var(--er-text-muted)]">
                  {list.length} items
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {list.map((art) => (
                  <div
                    key={art.id}
                    onClick={() => setReaderArticle(art)}
                    className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB]/60 cursor-pointer space-y-1.5 transition-colors"
                  >
                    <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                      {art.publishedDate} · {art.sourceName}
                    </div>
                    <h3 className="text-sm font-bold text-[var(--er-text)] line-clamp-2">
                      {contentLang === 'hi' ? art.titleHi : art.titleEn}
                    </h3>
                    <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2">
                      {contentLang === 'hi' ? art.summaryHi : art.summaryEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : (
        <section key={`ca-${viewMode}`} className="animate-section-enter space-y-4">
          {filteredArticles.map((article) => {
            const isSaved = bookmarks.includes(article.id);
            const showMcqs = Boolean(expandedQuizArticleIds[article.id]);
            const headline = contentLang === 'hi' ? article.titleHi : article.titleEn;
            const altHeadline = contentLang === 'hi' ? article.titleEn : article.titleHi;
            const summary = contentLang === 'hi' ? article.summaryHi : article.summaryEn;
            const detailedNotes =
              contentLang === 'hi'
                ? article.fullContentHi || article.summaryHi
                : article.fullContentEn || article.summaryEn;
            const whyMatters =
              contentLang === 'hi' ? article.whyItMattersHi : article.whyItMattersEn;

            return (
              <article
                key={article.id}
                className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 min-w-0 break-words overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[var(--er-accent-text)]">
                      {CATEGORY_LABELS[article.category]?.[lang] ?? article.category}
                    </span>
                    <span aria-hidden="true" className="text-[var(--er-text-muted)]">·</span>
                    <span className="font-mono-num text-[var(--er-text-secondary)]">
                      {formatPublishedDate(article.publishedDate, article.publishedAt)}
                    </span>
                    <span aria-hidden="true" className="text-[var(--er-text-muted)]">·</span>
                    <span className="text-[#22C55E] inline-flex items-center gap-1 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {article.sourceName}
                    </span>
                    {article.examTags.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[var(--er-text-muted)]">·</span>
                        <span className="text-[var(--er-text-muted)] font-medium">
                          {article.examTags.join(', ')}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleBookmark(article.id)}
                    aria-label={isSaved ? 'Remove bookmark' : 'Bookmark article'}
                    className={`er-press-icon min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSaved
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                    }`}
                  >
                    {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    <span>{isSaved ? t(lang, 'bookmarked') : t(lang, 'bookmark')}</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <h2
                    onClick={() => setReaderArticle(article)}
                    className="text-base sm:text-lg font-bold text-[var(--er-text)] hover:text-[var(--er-accent-text)] leading-snug cursor-pointer transition-colors"
                  >
                    {headline}
                  </h2>
                  {altHeadline && altHeadline !== headline && (
                    <p className="text-xs text-[var(--er-text-muted)]">{altHeadline}</p>
                  )}
                  <p className="text-sm text-[var(--er-text-secondary)] leading-relaxed pt-1">
                    {viewMode === 'notes' ? detailedNotes : summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                  {article.facts.length > 0 && (
                    <div className="lg:col-span-7 p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                        {contentLang === 'hi' ? 'प्रमुख परीक्षा तथ्य (Key Facts)' : 'Key Exam Facts'}
                      </div>
                      <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--er-text-secondary)] list-disc pl-4">
                        {article.facts.map((fact, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {fact}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div
                    className={`${
                      article.facts.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
                    } p-4 rounded-xl bg-[var(--er-bg)] border border-[#2563EB]/30 space-y-1.5`}
                  >
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                      {contentLang === 'hi'
                        ? 'परीक्षा के लिए क्यों महत्वपूर्ण है?'
                        : 'Why This Matters for Exams'}
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                      {whyMatters}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setReaderArticle(article)}
                    className="er-press-btn min-h-[38px] px-3.5 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    <span>
                      {contentLang === 'hi' ? 'पूरा विवरण व नोट्स पढ़ें' : 'Read Full Brief In-App'}
                    </span>
                  </button>

                  {article.mcqs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedQuizArticleIds((prev) => ({
                          ...prev,
                          [article.id]: !prev[article.id],
                        }))
                      }
                      className="er-press-btn min-h-[38px] px-4 py-2 rounded-xl er-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>
                        {showMcqs
                          ? contentLang === 'hi'
                            ? `MCQ छुपाएँ (${article.mcqs.length})`
                            : `Hide MCQs (${article.mcqs.length})`
                          : contentLang === 'hi'
                          ? `${article.mcqs.length} परीक्षा MCQ हल करें`
                          : `Practice ${article.mcqs.length} Exam MCQs`}
                      </span>
                      {showMcqs ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {showMcqs && article.mcqs.length > 0 && (
                  <div className="pt-3 border-t border-[var(--er-border)] space-y-3">
                    {article.mcqs.map((mcq, mIdx) => (
                      <McqCard
                        key={mcq.id}
                        index={mIdx + 1}
                        article={article}
                        mcq={mcq}
                        contentLang={contentLang}
                        attempt={quizAttempts[mcq.id]}
                        onSelect={(optIdx) => void handleAnswerMcq(article.id, mcq, optIdx)}
                      />
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Full In-App Current Affairs Reader Modal (Zero External Redirects) */}
      {readerArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={contentLang === 'hi' ? readerArticle.titleHi : readerArticle.titleEn}
          onClick={() => setReaderArticle(null)}
        >
          <div
            className="animate-section-enter w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0F172A] border border-slate-700 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {readerArticle.imageUrl && (
              <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
                <img
                  src={readerArticle.imageUrl}
                  alt={contentLang === 'hi' ? readerArticle.titleHi : readerArticle.titleEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-3 left-4 px-2.5 py-1 rounded bg-black/75 border border-white/10 text-xs font-semibold text-white">
                  {readerArticle.sourceName}
                </span>
                <button
                  type="button"
                  onClick={() => setReaderArticle(null)}
                  aria-label="Close brief"
                  className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-black/75 text-white border border-white/15 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}

            <div className="p-5 sm:p-7 space-y-5">
              {!readerArticle.imageUrl && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#60A5FA]">
                    {readerArticle.category} · {readerArticle.publishedDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReaderArticle(null)}
                    aria-label="Close brief"
                    className="w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-bold text-[#60A5FA]">{readerArticle.category}</span>
                  <span>·</span>
                  <span className="font-mono-num">
                    {formatPublishedDate(readerArticle.publishedDate, readerArticle.publishedAt)}
                  </span>
                  <span>·</span>
                  <span className="text-emerald-400 font-semibold">{readerArticle.sourceName}</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
                  {contentLang === 'hi' ? readerArticle.titleHi : readerArticle.titleEn}
                </h2>
              </div>

              {(readerArticle.oneLinerEn || readerArticle.oneLinerHi) && (
                <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-800/50 text-xs sm:text-sm text-blue-100">
                  <strong className="text-[#93C5FD] inline-flex items-center gap-1 mr-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    One-Liner:
                  </strong>
                  {contentLang === 'hi'
                    ? readerArticle.oneLinerHi || readerArticle.oneLinerEn
                    : readerArticle.oneLinerEn || readerArticle.oneLinerHi}
                </div>
              )}

              <div className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line max-w-prose">
                {contentLang === 'hi'
                  ? readerArticle.fullContentHi || readerArticle.summaryHi
                  : readerArticle.fullContentEn || readerArticle.summaryEn}
              </div>

              {readerArticle.facts.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#60A5FA]">
                    {contentLang === 'hi' ? 'प्रमुख परीक्षा तथ्य' : 'Important Exam Facts'}
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200 list-disc pl-4">
                    {readerArticle.facts.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {readerArticle.mcqs.length > 0 && (
                <div className="space-y-3 border-t border-slate-800 pt-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    {contentLang === 'hi' ? 'अभ्यास MCQ' : 'Practice Exam MCQs'}
                  </div>
                  {readerArticle.mcqs.map((mcq, mIdx) => (
                    <McqCard
                      key={mcq.id}
                      index={mIdx + 1}
                      article={readerArticle}
                      mcq={mcq}
                      contentLang={contentLang}
                      attempt={quizAttempts[mcq.id]}
                      onSelect={(optIdx) => void handleAnswerMcq(readerArticle.id, mcq, optIdx)}
                    />
                  ))}
                </div>
              )}

              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  Source Attribution: <strong className="text-white">{readerArticle.sourceName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReaderArticle(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                >
                  {contentLang === 'hi' ? 'बंद करें' : 'Close Reader'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function McqCard({
  index,
  article,
  mcq,
  contentLang,
  attempt,
  onSelect,
}: {
  index: number;
  article: LiveCurrentAffairArticle;
  mcq: CurrentAffairMcq;
  contentLang: 'hi' | 'en';
  attempt?: { selectedIndex: number; isCorrect: boolean };
  onSelect: (optIdx: number) => void;
}) {
  const question = contentLang === 'hi' ? mcq.questionHi : mcq.questionEn;
  const options = contentLang === 'hi' ? mcq.optionsHi : mcq.optionsEn;
  const explanation = contentLang === 'hi' ? mcq.explanationHi : mcq.explanationEn;
  const answered = Boolean(attempt);

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--er-bg)] border border-[var(--er-border)] space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--er-text-muted)]">
        <span className="font-mono-num font-bold text-[var(--er-accent-text)]">Q{index}</span>
        <span>
          {article.category} · {article.publishedDate}
        </span>
      </div>
      <p className="text-sm font-semibold text-[var(--er-text)] leading-snug">{question}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((opt, idx) => {
          const isPicked = attempt?.selectedIndex === idx;
          const isKey = idx === mcq.correctIndex;
          let cls =
            'border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-text)] hover:border-[#2563EB]/70';
          if (answered) {
            if (isKey) {
              cls = 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]';
            } else if (isPicked && !isKey) {
              cls = 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
            } else {
              cls = 'border-[var(--er-border)] bg-[var(--er-card)]/60 text-[var(--er-text-muted)]';
            }
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelect(idx)}
              className={`er-press-btn min-h-[42px] px-3.5 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${cls}`}
            >
              <span>
                <span className="font-mono-num font-bold mr-2 text-[var(--er-accent-text)]">
                  {['A', 'B', 'C', 'D'][idx]}.
                </span>
                {opt}
              </span>
              {answered && isKey && <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />}
              {answered && isPicked && !isKey && (
                <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
              )}
            </button>
          );
        })}
      </div>
      {answered && explanation && (
        <div className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs text-[var(--er-text-secondary)] leading-relaxed">
          <span className="font-bold text-[var(--er-accent-text)] mr-1.5">
            {contentLang === 'hi' ? 'व्याख्या:' : 'Explanation:'}
          </span>
          {explanation}
        </div>
      )}
    </div>
  );
}
