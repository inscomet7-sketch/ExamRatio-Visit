import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Languages,
  Newspaper,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type { Language, PremiumNewsArticle, PremiumNewsCategory } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';

interface PremiumNewsHubProps {
  lang: Language;
  studentToken: string | null;
  isPremium: boolean;
  onNavigateSubscription: () => void;
}

const FALLBACK_NEWS_IMG = '/media/news/govt_updates.jpg';

const NEWS_CATEGORIES_ORDER: PremiumNewsCategory[] = [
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
  'Daily Current Affairs',
  'Govt Job Notifications',
  'Admit Cards',
  'Results',
  'Exam Dates',
  'Answer Keys',
  'Govt Announcements',
];

function formatDateTimeDisplay(publishedDate: string, publishedAt?: string): string {
  const source = publishedAt || publishedDate;
  if (!source) return '';
  const dt = new Date(source);
  if (Number.isNaN(dt.getTime())) return publishedDate;
  const datePart = dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  if (publishedAt && source.includes('T')) {
    const timePart = dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return `${datePart} · ${timePart}`;
  }
  return datePart;
}

export function PremiumNewsHub({ lang, studentToken }: PremiumNewsHubProps) {
  const [articles, setArticles] = useState<PremiumNewsArticle[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [contentLang, setContentLang] = useState<'en' | 'hi'>(lang === 'hi' ? 'hi' : 'en');
  const [activeArticle, setActiveArticle] = useState<PremiumNewsArticle | null>(null);
  const [imgFallbacks, setImgFallbacks] = useState<Record<string, boolean>>({});
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

  const fetchNews = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/news?limit=80', { credentials: 'include', headers });
      const data = (await res.json().catch(() => ({}))) as {
        news?: PremiumNewsArticle[];
        lastUpdatedAt?: string | null;
      };
      if (res.ok) {
        const list = Array.isArray(data.news) ? data.news : [];
        setArticles(list);
        if (data.lastUpdatedAt) {
          const dt = new Date(data.lastUpdatedAt);
          if (!Number.isNaN(dt.getTime())) {
            setLastUpdatedLabel(
              dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
            );
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [studentToken]);

  useEffect(() => {
    void fetchNews();
    // Auto-refresh live feed every 5 minutes inside ExamRatio
    const timer = window.setInterval(() => {
      void fetchNews();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [fetchNews]);

  const categories = useMemo(() => {
    const present = Array.from(new Set(articles.map((a) => a.category)));
    const ordered = NEWS_CATEGORIES_ORDER.filter((c) => present.includes(c));
    const extras = present.filter((c) => !NEWS_CATEGORIES_ORDER.includes(c));
    return [...ordered, ...extras];
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((a) => {
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      if (q) {
        const hay = `${a.headline} ${a.headlineHi || ''} ${a.summary} ${a.summaryHi || ''} ${a.category} ${a.sourceName} ${a.examTags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, categoryFilter, searchQuery]);

  const openArticleReader = async (art: PremiumNewsArticle) => {
    playSoundEffect('click');
    setActiveArticle(art);
    try {
      const headers: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch(`/api/news/${encodeURIComponent(art.id)}`, {
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        const d = (await res.json()) as { article?: PremiumNewsArticle };
        if (d.article) setActiveArticle(d.article);
      }
    } catch {
      // Keep summary-backed full article already opened
    }
  };

  const resolveCardTitle = (a: PremiumNewsArticle) =>
    contentLang === 'hi' && a.headlineHi ? a.headlineHi : a.headline;

  const resolveCardSummary = (a: PremiumNewsArticle) =>
    contentLang === 'hi' && a.summaryHi ? a.summaryHi : a.summary;

  const resolveModalContent = (a: PremiumNewsArticle) =>
    contentLang === 'hi' && a.contentHi ? a.contentHi : a.content;

  return (
    <div className="space-y-6">
      {/* Dark Editorial News Header */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0B1220] border border-slate-800 p-5 sm:p-6 shadow-xl text-slate-100">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-600/25">
              <Newspaper className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#60A5FA]">
                <span>ExamRatio News Desk</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-emerald-400">In-App Full Reader</span>
                {lastUpdatedLabel && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono-num text-slate-400 normal-case">
                      Synced {lastUpdatedLabel}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-1">
                {pickLang(lang, {
                  en: 'Latest Current Affairs & Competitive Exam News',
                  hi: 'नवीनतम करंट अफेयर्स व प्रतियोगी परीक्षा समाचार',
                  bn: 'সাম্প্রতিক কারেন্ট অ্যাফেয়ার্স ও পরীক্ষার খবর',
                  ta: 'சமீபத்திய நடப்பு நிகழ்வுகள் & தேர்வு செய்திகள்',
                })}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                {pickLang(lang, {
                  en: 'Verified National, International, Economy, Science, Defence, Sports, Awards, Govt Schemes & Official Exam Updates — read complete articles inside ExamRatio.',
                  hi: 'राष्ट्रीय, अंतर्राष्ट्रीय, अर्थव्यवस्था, विज्ञान, रक्षा, खेल, पुरस्कार, सरकारी योजनाएँ और परीक्षा सूचनाएँ — पूरा लेख सीधे ऐप में पढ़ें।',
                  bn: 'জাতীয়, আন্তর্জাতিক, অর্থনীতি, বিজ্ঞান, প্রতিরক্ষা, ক্রীড়া ও সরকারি পরীক্ষার সম্পূর্ণ খবর অ্যাপের ভেতরেই পড়ুন।',
                  ta: 'தேசிய, சர்வதேச, பொருளாதாரம், அறிவியல், பாதுகாப்பு மற்றும் அரசுத் தேர்வு செய்திகளை செயலியிலேயே முழுமையாகப் படிக்கவும்.',
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex rounded-xl bg-slate-900 border border-slate-700 p-1">
              <button
                type="button"
                onClick={() => setContentLang('en')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  contentLang === 'en' ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setContentLang('hi')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  contentLang === 'hi' ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                हिन्दी
              </button>
            </div>

            <button
              type="button"
              onClick={() => void fetchNews()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-blue-500/70 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#60A5FA] ${loading ? 'animate-spin' : ''}`} />
              <span>{lang === 'hi' ? 'अपडेट करें' : 'Refresh News'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Dark News Feed Workspace */}
      <section className="rounded-2xl bg-[#0B1220] border border-slate-800 p-4 sm:p-6 space-y-5 text-slate-100">
        {/* Category Filters & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                categoryFilter === 'ALL'
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-[#111827] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              All Updates ({articles.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#111827] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={contentLang === 'hi' ? 'समाचार या परीक्षा खोजें...' : 'Search headline, topic, source...'}
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-800 bg-[#111827] text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        {/* Cards Grid */}
        {loading && articles.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-80 rounded-2xl bg-[#111827] border border-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="p-10 rounded-2xl border border-slate-800 bg-[#111827] text-center text-sm text-slate-400">
            No verified news updates match this category or search query.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredArticles.map((art) => {
              const imgSrc =
                imgFallbacks[art.id] || !art.imageUrl ? FALLBACK_NEWS_IMG : art.imageUrl;
              const dateTimeLabel = formatDateTimeDisplay(art.publishedDate, art.publishedAt);
              return (
                <article
                  key={art.id}
                  onClick={() => void openArticleReader(art)}
                  className="group rounded-2xl border border-slate-800 bg-[#111827] hover:border-[#3B82F6]/70 transition-all overflow-hidden flex flex-col justify-between shadow-lg cursor-pointer"
                >
                  <div>
                    {/* High-quality Image on Top with Small Source Badge in Corner */}
                    <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
                      <img
                        src={imgSrc}
                        alt={resolveCardTitle(art)}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setImgFallbacks((prev) => ({ ...prev, [art.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#111827]/85 via-transparent to-transparent"
                      />
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 backdrop-blur-xs border border-white/10 text-[11px] font-semibold text-slate-100 max-w-[65%] truncate">
                        {art.sourceName}
                      </span>
                    </div>

                    {/* Headline & Short Description Below */}
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-semibold">
                        <span className="text-[#60A5FA] uppercase tracking-wider">{art.category}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono-num text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{dateTimeLabel}</span>
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-white leading-snug line-clamp-2 group-hover:text-[#93C5FD] transition-colors">
                        {resolveCardTitle(art)}
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                        {resolveCardSummary(art)}
                      </p>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-5 pb-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">
                      {art.examTags.slice(0, 2).join(' · ') || 'Competitive Exams'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openArticleReader(art);
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{contentLang === 'hi' ? 'पूरा लेख पढ़ें' : 'Read Article'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Complete In-App Article Reader Modal (ZERO external redirect) */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={resolveCardTitle(activeArticle)}
          onClick={() => setActiveArticle(null)}
        >
          <div
            className="animate-section-enter w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0F172A] border border-slate-700 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Photo + Corner Source Label + Close */}
            <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
              <img
                src={
                  imgFallbacks[activeArticle.id] || !activeArticle.imageUrl
                    ? FALLBACK_NEWS_IMG
                    : activeArticle.imageUrl
                }
                alt={resolveCardTitle(activeArticle)}
                referrerPolicy="no-referrer"
                onError={() =>
                  setImgFallbacks((prev) => ({ ...prev, [activeArticle.id]: true }))
                }
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-transparent to-black/30"
              />
              <span className="absolute bottom-3 left-4 px-2.5 py-1 rounded-md bg-black/75 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{activeArticle.sourceName}</span>
              </span>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="absolute top-3 right-3 w-10 h-10 rounded-xl bg-black/75 hover:bg-black text-white border border-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-7 space-y-5">
              {/* Top Meta + Bilingual Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#60A5FA]">
                    {activeArticle.category}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono-num text-slate-300">
                    {formatDateTimeDisplay(activeArticle.publishedDate, activeArticle.publishedAt)}
                  </span>
                </div>

                {(activeArticle.headlineHi || activeArticle.contentHi) && (
                  <button
                    type="button"
                    onClick={() => setContentLang((l) => (l === 'en' ? 'hi' : 'en'))}
                    className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Languages className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>{contentLang === 'en' ? 'हिन्दी में पढ़ें' : 'Read in English'}</span>
                  </button>
                )}
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
                {resolveCardTitle(activeArticle)}
              </h2>

              {activeArticle.examTags.length > 0 && (
                <p className="text-xs font-medium text-slate-400">
                  Relevant Exams: {activeArticle.examTags.join(' · ')}
                </p>
              )}

              {/* Full Article Body */}
              <div className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line border-t border-slate-800 pt-4 max-w-prose">
                {resolveModalContent(activeArticle)}
              </div>

              {/* Key Exam Points */}
              {activeArticle.facts && activeArticle.facts.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#60A5FA]">
                    {contentLang === 'hi' ? 'प्रमुख परीक्षा तथ्य (Key Facts)' : 'Key Exam Takeaways'}
                  </h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200 list-disc pl-4">
                    {activeArticle.facts.map((fact, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {fact}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Why It Matters */}
              {(activeArticle.whyItMattersEn || activeArticle.whyItMattersHi) && (
                <div className="p-4 rounded-xl bg-blue-950/35 border border-blue-800/50 space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
                    {contentLang === 'hi' ? 'परीक्षा के लिए महत्व' : 'Exam Relevance'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {contentLang === 'hi' && activeArticle.whyItMattersHi
                      ? activeArticle.whyItMattersHi
                      : activeArticle.whyItMattersEn}
                  </p>
                </div>
              )}

              {/* Interactive MCQs Right Inside Article */}
              {activeArticle.mcqs && activeArticle.mcqs.length > 0 && (
                <div className="space-y-3 border-t border-slate-800 pt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    {contentLang === 'hi'
                      ? `इस समाचार पर आधारित परीक्षा प्रश्न (${activeArticle.mcqs.length} MCQs)`
                      : `Exam Practice MCQs (${activeArticle.mcqs.length})`}
                  </h3>
                  {activeArticle.mcqs.map((mcq, mIdx) => {
                    const picked = mcqAnswers[mcq.id];
                    const answered = typeof picked === 'number';
                    const qText = contentLang === 'hi' ? mcq.questionHi : mcq.questionEn;
                    const opts = contentLang === 'hi' ? mcq.optionsHi : mcq.optionsEn;
                    const exp = contentLang === 'hi' ? mcq.explanationHi : mcq.explanationEn;
                    return (
                      <div
                        key={mcq.id}
                        className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
                      >
                        <p className="text-sm font-semibold text-white">
                          <span className="font-mono-num text-[#60A5FA] mr-1.5">Q{mIdx + 1}.</span>
                          {qText}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {opts.map((opt, idx) => {
                            const isPicked = picked === idx;
                            const isKey = idx === mcq.correctIndex;
                            let cls =
                              'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-blue-500';
                            if (answered) {
                              if (isKey) {
                                cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-300';
                              } else if (isPicked && !isKey) {
                                cls = 'border-rose-500 bg-rose-500/15 text-rose-300';
                              } else {
                                cls = 'border-slate-800 bg-slate-900/60 text-slate-500';
                              }
                            }
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  playSoundEffect(idx === mcq.correctIndex ? 'correct' : 'wrong');
                                  setMcqAnswers((prev) => ({ ...prev, [mcq.id]: idx }));
                                }}
                                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 cursor-pointer ${cls}`}
                              >
                                <span>
                                  <strong className="font-mono-num mr-1.5">
                                    {['A', 'B', 'C', 'D'][idx]}.
                                  </strong>
                                  {opt}
                                </span>
                                {answered && isKey && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                )}
                                {answered && isPicked && !isKey && (
                                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {answered && exp && (
                          <p className="text-xs text-slate-300 bg-slate-800/60 rounded-lg p-3 leading-relaxed">
                            <strong className="text-[#60A5FA] mr-1">
                              {contentLang === 'hi' ? 'व्याख्या:' : 'Explanation:'}
                            </strong>
                            {exp}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* In-App Attribution Footer (No External Link) */}
              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  Verified Source: <strong className="text-white">{activeArticle.sourceName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {contentLang === 'hi' ? 'समाचार फ़ीड पर वापस जाएं' : 'Back to News Feed'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
