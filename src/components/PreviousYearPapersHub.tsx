import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Crown,
  Download,
  Eye,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { pickLang, t } from '../data/i18n.ts';
import type {
  BookCategory,
  DynamicBanner,
  ExamCategoryItem,
  Language,
  PracticeMode,
  PremiumBook,
  ProgressAttempt,
  PyqPdfPaper,
  Question,
  ReaderProgressItem,
  StudentUser,
  UserDownloadRecord,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { fuzzyMatchesQuery, useRemoteLibrarySearch } from '../utils/fuzzySearch.ts';
import { downloadProtectedPdf, PdfDownloadError } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import { ExamCategoryIcon, resolveExamIconKind } from './ExamCategoryIcon.tsx';
import type { MockLaunchRequest } from './HomeDashboard.tsx';
import { InAppPdfReader } from './InAppPdfReader.tsx';
import { PaperQaSheetModal } from './PaperQaSheetModal.tsx';
import { PdfToMockModal } from './PdfToMockModal.tsx';
import { PyqPortal } from './PyqPortal.tsx';

interface PreviousYearPapersHubProps {
  lang: Language;
  questions: Question[];
  attempts?: ProgressAttempt[];
  studentToken: string | null;
  studentUser?: StudentUser | null;
  adminToken?: string | null;
  isPremium: boolean;
  booksOnly?: boolean;
  initialTabRequest?: { tab: 'pdfs' | 'books'; bookCategory?: BookCategory; nonce: number } | null;
  banners?: DynamicBanner[];
  onNavigateBanner?: (targetView?: string | null, targetUrl?: string | null) => void;
  onNavigateSubscription: () => void;
  onLaunchMock?: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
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

type HubTab = 'pdfs' | 'books' | 'saved' | 'mcqs';

const BOOK_CATEGORIES: readonly BookCategory[] = [
  'Mathematics',
  'General Intelligence & Reasoning',
  'General Awareness',
  'Indian History',
  'Indian Geography',
  'Indian Polity',
  'Indian Economy',
  'General Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Knowledge',
  'English',
  'Hindi',
  'Static GK',
  'Current Affairs',
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function PreviousYearPapersHub({
  lang,
  questions,
  attempts = [],
  studentToken,
  studentUser = null,
  adminToken = null,
  isPremium,
  booksOnly = false,
  initialTabRequest = null,
  onNavigateSubscription,
  onLaunchMock,
  onSolvingActiveChange,
  onRecordAttempt,
  onAskAiExplain,
}: PreviousYearPapersHubProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(
    booksOnly ? 'books' : initialTabRequest?.tab ?? 'pdfs'
  );
  const [exams, setExams] = useState<ExamCategoryItem[]>([]);
  const [papers, setPapers] = useState<PyqPdfPaper[]>([]);
  const [savedPapers, setSavedPapers] = useState<PyqPdfPaper[]>([]);
  const [books, setBooks] = useState<PremiumBook[]>([]);
  const [savedBooks, setSavedBooks] = useState<PremiumBook[]>([]);
  const [continueItems, setContinueItems] = useState<ReaderProgressItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (booksOnly) {
      setActiveTab('books');
      if (initialTabRequest?.bookCategory) {
        setBookCategoryFilter(initialTabRequest.bookCategory);
      }
      return;
    }
    if (initialTabRequest?.tab) {
      setActiveTab(initialTabRequest.tab);
      if (initialTabRequest.tab === 'books') {
        setBookCategoryFilter(initialTabRequest.bookCategory || 'ALL');
      }
    }
  }, [booksOnly, initialTabRequest]);

  // Simplified 4 Filters for PYQs: Exam, Year, Subject, Language (+ clean search)
  const [selectedExamSlug, setSelectedExamSlug] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [languageFilter, setLanguageFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [displayLimit, setDisplayLimit] = useState(24);

  // Filters for Books (Exam, Subject, Language + search)
  const [bookCategoryFilter, setBookCategoryFilter] = useState<BookCategory | 'ALL'>('ALL');
  const [bookExamFilter, setBookExamFilter] = useState<string>('ALL');
  const [bookLangFilter, setBookLangFilter] = useState<string>('ALL');
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [downloads, setDownloads] = useState<UserDownloadRecord[]>([]);
  const [downloadPctById, setDownloadPctById] = useState<Record<string, number>>({});

  // Active modals
  const [readerState, setReaderState] = useState<{
    itemType: 'pyq' | 'book';
    paper?: PyqPdfPaper | null;
    book?: PremiumBook | null;
    initialPage?: number;
  } | null>(null);
  const [qaModalPaper, setQaModalPaper] = useState<PyqPdfPaper | null>(null);
  const [pdfToMockModal, setPdfToMockModal] = useState<{
    open: boolean;
    mode: 'pyq_pdf' | 'user_upload';
    paper?: PyqPdfPaper | null;
  }>({ open: false, mode: 'user_upload', paper: null });
  const [upgradePrompt, setUpgradePrompt] = useState<{ title: string; subtitle: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [brokenCoverIds, setBrokenCoverIds] = useState<Record<string, boolean>>({});

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
    if (studentToken) h.Authorization = `Bearer ${studentToken}`;
    return h;
  }, [studentToken]);

  const loadContinueReading = useCallback(async () => {
    try {
      const res = await fetch('/api/reader/continue-reading', {
        headers: buildHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const d = (await res.json()) as { items?: ReaderProgressItem[] };
        setContinueItems(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      // ignore transient error
    }
  }, [buildHeaders]);

  const loadDownloads = useCallback(async () => {
    try {
      const res = await fetch('/api/downloads', {
        headers: buildHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const d = (await res.json()) as { downloads?: UserDownloadRecord[] };
        setDownloads(Array.isArray(d.downloads) ? d.downloads : []);
      }
    } catch {
      // ignore
    }
  }, [buildHeaders]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = buildHeaders();
      const [exRes, pdfRes, savRes, bookRes, savBookRes, contRes, dlRes] = await Promise.all([
        fetch('/api/pyq-pdfs/exams', { headers, credentials: 'include' }),
        fetch('/api/pyq-pdfs', { headers, credentials: 'include' }),
        fetch('/api/pyq-pdfs/saved', { headers, credentials: 'include' }),
        fetch('/api/books', { headers, credentials: 'include' }),
        fetch('/api/books/saved', { headers, credentials: 'include' }),
        fetch('/api/reader/continue-reading', { headers, credentials: 'include' }),
        fetch('/api/downloads', { headers, credentials: 'include' }),
      ]);
      if (exRes.ok) {
        const d = (await exRes.json()) as { exams?: ExamCategoryItem[] };
        setExams(Array.isArray(d.exams) ? d.exams : []);
      }
      if (pdfRes.ok) {
        const d = (await pdfRes.json()) as { papers?: PyqPdfPaper[] };
        setPapers(Array.isArray(d.papers) ? d.papers : []);
      }
      if (savRes.ok) {
        const d = (await savRes.json()) as { papers?: PyqPdfPaper[] };
        setSavedPapers(Array.isArray(d.papers) ? d.papers : []);
      }
      if (bookRes.ok) {
        const d = (await bookRes.json()) as { books?: PremiumBook[] };
        setBooks(Array.isArray(d.books) ? d.books : []);
      }
      if (savBookRes.ok) {
        const d = (await savBookRes.json()) as { books?: PremiumBook[] };
        setSavedBooks(Array.isArray(d.books) ? d.books : []);
      }
      if (contRes.ok) {
        const d = (await contRes.json()) as { items?: ReaderProgressItem[] };
        setContinueItems(Array.isArray(d.items) ? d.items : []);
      }
      if (dlRes.ok) {
        const d = (await dlRes.json()) as { downloads?: UserDownloadRecord[] };
        setDownloads(Array.isArray(d.downloads) ? d.downloads : []);
      }
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    void loadData();
  }, [loadData, isPremium]);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const p of papers) {
      if (p.year > 0) set.add(p.year);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [papers]);

  const availableSubjects = useMemo(() => {
    const base = ['General Awareness', 'Mathematics', 'Reasoning', 'English', 'General Science', 'Hindi'];
    const set = new Set<string>(base);
    for (const p of papers) {
      if (p.subject && p.subject !== 'Complete Unsplit Paper') set.add(p.subject);
    }
    return Array.from(set);
  }, [papers]);

  const localAttemptedByPaper = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of attempts) {
      if (!a.questionId.startsWith('pdf_')) continue;
      const idx = a.questionId.lastIndexOf('_q');
      if (idx <= 0) continue;
      const paperId = a.questionId.slice(0, idx);
      let set = map.get(paperId);
      if (!set) {
        set = new Set<string>();
        map.set(paperId, set);
      }
      set.add(a.questionId);
    }
    return map;
  }, [attempts]);

  const { results: smartBookMatches, searching: smartBookSearching } = useRemoteLibrarySearch(
    activeTab === 'books' ? bookSearchQuery : searchQuery
  );

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim();
    const list = papers.filter((p) => {
      if (selectedExamSlug !== 'ALL' && p.examSlug !== selectedExamSlug) return false;
      if (yearFilter > 0 && p.year !== yearFilter) return false;
      if (subjectFilter !== 'ALL') {
        const subNeedle = subjectFilter.toLowerCase();
        const haySub = `${p.subject || ''} ${p.sectionsSummary || ''}`.toLowerCase();
        if (!haySub.includes(subNeedle)) return false;
      }
      if (languageFilter === 'Bilingual' && !p.hasHindi) return false;
      if (languageFilter === 'Hindi' && !p.hasHindi) return false;
      if (languageFilter === 'English' && p.hasHindi && p.language.toLowerCase() === 'hindi') return false;
      if (q) {
        const hay = `${p.examName} ${p.title} ${p.description} ${p.year} ${p.shift || ''} ${p.subject || ''} ${p.sectionsSummary || ''}`;
        if (!fuzzyMatchesQuery(hay, q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return b.year - a.year;
    });
  }, [
    papers,
    selectedExamSlug,
    yearFilter,
    subjectFilter,
    languageFilter,
    searchQuery,
  ]);

  useEffect(() => {
    setDisplayLimit(24);
  }, [selectedExamSlug, yearFilter, subjectFilter, languageFilter, searchQuery]);

  const visiblePapers = useMemo(() => filteredPapers.slice(0, displayLimit), [filteredPapers, displayLimit]);

  const availableBookExams = useMemo(() => {
    const s = new Set<string>();
    for (const b of books) if (b.examFocus) s.add(b.examFocus);
    return Array.from(s).sort();
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = bookSearchQuery.trim();
    return books.filter((b) => {
      if (bookCategoryFilter !== 'ALL' && b.category !== bookCategoryFilter) return false;
      if (bookExamFilter !== 'ALL' && b.examFocus !== bookExamFilter) return false;
      if (bookLangFilter !== 'ALL' && !b.language.toLowerCase().includes(bookLangFilter.toLowerCase())) return false;
      if (q) {
        const hay = `${b.title} ${b.author} ${b.publisher} ${b.category} ${b.examFocus} ${b.topic || ''} ${b.description}`;
        if (!fuzzyMatchesQuery(hay, q)) return false;
      }
      return true;
    });
  }, [books, bookCategoryFilter, bookExamFilter, bookLangFilter, bookSearchQuery]);

  const freeLibraryBooks = useMemo(() => filteredBooks.filter((b) => b.isFree), [filteredBooks]);
  const premiumLibraryBooks = useMemo(() => filteredBooks.filter((b) => !b.isFree), [filteredBooks]);

  const downloadsBySubject = useMemo(() => {
    const grouped: Record<string, UserDownloadRecord[]> = {};
    for (const dl of downloads) {
      const key = dl.subject || 'General';
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(dl);
    }
    return Object.entries(grouped);
  }, [downloads]);

  const downloadedItemIds = useMemo(() => new Set(downloads.map((d) => d.itemId)), [downloads]);

  const promptUpgrade = (title: string, subtitle: string) => {
    playSoundEffect('click');
    setUpgradePrompt({ title, subtitle });
  };

  const handleDownloadItem = async (itemType: 'pyq' | 'book', item: PyqPdfPaper | PremiumBook) => {
    const isLocked = Boolean(item.locked && !isPremium);
    if (isLocked) {
      promptUpgrade(
        item.title,
        itemType === 'pyq'
          ? 'Free users can download 1 complete sample paper per exam. Upgrade to ExamRatio Premium for all complete PYQ PDFs.'
          : 'Upgrade to ExamRatio Premium to download all books in the Digital Library.'
      );
      return;
    }
    if (downloadPctById[item.id] !== undefined) return;
    setFeedbackMsg('');
    setDownloadPctById((prev) => ({ ...prev, [item.id]: 5 }));
    const url =
      itemType === 'pyq'
        ? `/api/pyq-pdfs/${encodeURIComponent(item.id)}/download`
        : `/api/books/${encodeURIComponent(item.id)}/download`;
    try {
      const res = await downloadProtectedPdf({
        url,
        fallbackFilename: `${item.title}.pdf`,
        token: studentToken,
        onProgress: (pct) => setDownloadPctById((prev) => ({ ...prev, [item.id]: pct })),
      });
      playSoundEffect('complete');
      setFeedbackMsg(`Download complete: ${res.filename} (${formatBytes(res.bytes)})`);
      await loadDownloads();
    } catch (err) {
      if (err instanceof PdfDownloadError && err.isPremiumRequired) {
        promptUpgrade(item.title, err.message);
      } else {
        setFeedbackMsg(err instanceof Error ? err.message : 'PDF download failed.');
      }
    } finally {
      setDownloadPctById((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const handleDownloadAnswerKeyPdf = async (paper: PyqPdfPaper) => {
    if (paper.locked && !isPremium) {
      promptUpgrade(
        `${paper.title} · Answer Key PDF`,
        'Unlock official Answer Key & Step-by-Step Solution PDFs across all complete PYQ papers.'
      );
      return;
    }
    const keyTrackId = `ak_${paper.id}`;
    if (downloadPctById[keyTrackId] !== undefined) return;
    setFeedbackMsg('');
    setDownloadPctById((prev) => ({ ...prev, [keyTrackId]: 10 }));
    try {
      const res = await downloadProtectedPdf({
        url: `/api/pyq-pdfs/${encodeURIComponent(paper.id)}/answer-key-pdf`,
        fallbackFilename: `${paper.title}_Answer_Key.pdf`,
        token: studentToken,
        onProgress: (pct) => setDownloadPctById((prev) => ({ ...prev, [keyTrackId]: pct })),
      });
      playSoundEffect('complete');
      setFeedbackMsg(`Answer Key PDF ready: ${res.filename} (${formatBytes(res.bytes)})`);
    } catch (err) {
      if (err instanceof PdfDownloadError && err.isPremiumRequired) {
        promptUpgrade(paper.title, err.message);
      } else {
        setFeedbackMsg(err instanceof Error ? err.message : 'Answer Key PDF download failed.');
      }
    } finally {
      setDownloadPctById((prev) => {
        const next = { ...prev };
        delete next[keyTrackId];
        return next;
      });
    }
  };

  const handleToggleSavePaper = async (paper: PyqPdfPaper) => {
    const isLocked = Boolean(paper.locked && !isPremium);
    if (isLocked) {
      promptUpgrade(paper.title, 'Save PYQ papers for quick offline-safe in-app access with ExamRatio Premium.');
      return;
    }
    setSavingId(paper.id);
    setFeedbackMsg('');
    try {
      const headers = buildHeaders();
      const method = paper.saved ? 'DELETE' : 'POST';
      const res = await fetch(`/api/pyq-pdfs/${encodeURIComponent(paper.id)}/save`, {
        method,
        credentials: 'include',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'PREMIUM_REQUIRED') {
          promptUpgrade(paper.title, data.error || 'Premium membership required.');
          return;
        }
        setFeedbackMsg(data.error || 'Unable to update saved paper.');
        return;
      }
      const nextSaved = Boolean(data.saved);
      setPapers((prev) => prev.map((item) => (item.id === paper.id ? { ...item, saved: nextSaved } : item)));
      setReaderState((prev) =>
        prev && prev.itemType === 'pyq' && prev.paper?.id === paper.id
          ? { ...prev, paper: { ...prev.paper, saved: nextSaved } }
          : prev
      );
      const savRes = await fetch('/api/pyq-pdfs/saved', { headers, credentials: 'include' });
      if (savRes.ok) {
        const sd = (await savRes.json()) as { papers?: PyqPdfPaper[] };
        setSavedPapers(Array.isArray(sd.papers) ? sd.papers : []);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleSaveBook = async (book: PremiumBook) => {
    const isLocked = Boolean(book.locked && !isPremium);
    if (isLocked) {
      promptUpgrade(book.title, 'Save authorized SSC & Railway study books with ExamRatio Premium.');
      return;
    }
    setSavingId(book.id);
    setFeedbackMsg('');
    try {
      const headers = buildHeaders();
      const method = book.saved ? 'DELETE' : 'POST';
      const res = await fetch(`/api/books/${encodeURIComponent(book.id)}/save`, {
        method,
        credentials: 'include',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'PREMIUM_REQUIRED') {
          promptUpgrade(book.title, data.error || 'Premium membership required.');
          return;
        }
        setFeedbackMsg(data.error || 'Unable to update saved book.');
        return;
      }
      const nextSaved = Boolean(data.saved);
      setBooks((prev) => prev.map((item) => (item.id === book.id ? { ...item, saved: nextSaved } : item)));
      setReaderState((prev) =>
        prev && prev.itemType === 'book' && prev.book?.id === book.id
          ? { ...prev, book: { ...prev.book, saved: nextSaved } }
          : prev
      );
      const savRes = await fetch('/api/books/saved', { headers, credentials: 'include' });
      if (savRes.ok) {
        const sd = (await savRes.json()) as { books?: PremiumBook[] };
        setSavedBooks(Array.isArray(sd.books) ? sd.books : []);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleOpenPaper = (paper: PyqPdfPaper, resumePage?: number) => {
    playSoundEffect('click');
    if (paper.locked && !isPremium) {
      promptUpgrade(
        paper.title,
        'All PYQ Papers across 14 SSC & Railway exams include complete verified questions, answer keys & step-by-step Maths solutions with ExamRatio Premium.'
      );
      return;
    }
    setReaderState({ itemType: 'pyq', paper, initialPage: resumePage });
  };

  const handleOpenQaSheet = (paper: PyqPdfPaper) => {
    playSoundEffect('click');
    if (paper.locked && !isPremium) {
      const qCount = paper.expectedQuestions || paper.actualQuestions || 100;
      promptUpgrade(
        `${paper.examName} — Complete Bilingual Q&A`,
        `Unlock all ${qCount} complete bilingual questions, options, marked keys & step-by-step solutions with ExamRatio Premium.`
      );
      return;
    }
    setQaModalPaper(paper);
  };

  const handleOpenBook = (book: PremiumBook, resumePage?: number) => {
    playSoundEffect('click');
    if (book.locked && !isPremium) {
      promptUpgrade(
        book.title,
        `Unlock ${book.category} and all authorized SSC & Railway study books inside the protected in-app PDF reader.`
      );
      return;
    }
    setReaderState({ itemType: 'book', book, initialPage: resumePage });
  };

  const handleResumeItem = (item: ReaderProgressItem) => {
    if (item.locked && !isPremium) {
      promptUpgrade(
        item.title,
        'Your subscription expired or is not active. Renew ExamRatio Premium to continue reading from page ' +
          item.lastPage +
          '.'
      );
      return;
    }
    if (item.itemType === 'pyq') {
      const found = papers.find((p) => p.id === item.itemId);
      if (found) handleOpenPaper(found, item.lastPage);
    } else {
      const found = books.find((b) => b.id === item.itemId);
      if (found) handleOpenBook(found, item.lastPage);
    }
  };

  return (
    <div className="space-y-6">

      {/* Header + 4-Tab Bar */}
      <section className="relative overflow-hidden rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] p-5 sm:p-6 space-y-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]"
        />
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              {booksOnly ? <BookMarked className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
                  {booksOnly
                    ? pickLang(lang, {
                        en: 'Complete Digital Book Library',
                        hi: 'संपूर्ण डिजिटल पुस्तक लाइब्रेरी',
                        bn: 'সম্পূর্ণ ডিজিটাল বুক লাইব্রেরি',
                        ta: 'முழுமையான டிஜிட்டல் நூலகம்',
                      })
                    : t(lang, 'navPyqs')}
                </h1>
                {!isPremium && (
                  <span className="px-2 py-0.5 rounded bg-[#2563EB]/12 border border-[#2563EB]/35 text-[10px] font-extrabold uppercase tracking-wider text-[var(--er-accent-text)] inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    <span>PREMIUM LIBRARY</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
                {booksOnly
                  ? `16 Subject Textbooks · 400–450 Structured Pages per Book · Free Samples + Complete Offline PDFs`
                  : pickLang(lang, {
                      en: `${exams.length} Official Exams (${papers.length} PYQ PDFs, 2021–2025) · 1 Free Sample Paper per Exam + Separate Answer Key PDFs`,
                      hi: `${exams.length} आधिकारिक परीक्षाएं (${papers.length} PYQ PDFs, 2021–2025) · प्रति परीक्षा 1 निःशुल्क सैंपल पेपर + उत्तर कुंजी PDF`,
                      bn: `${exams.length}টি সরকারি পরীক্ষা (${papers.length}টি PYQ PDF, ২০২১–২০২৫) · প্রতি পরীক্ষায় ১টি ফ্রি পেপার`,
                      ta: `${exams.length} அரசுத் தேர்வுகள் (${papers.length} PYQ PDFs, 2021–2025) · தேர்வுக்கு 1 இலவச தாள்`,
                    })}
              </p>
            </div>
          </div>

          {!booksOnly && (
            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  ['pdfs', FileText, `Complete PYQs (${papers.length})`],
                  ['books', BookMarked, `Digital Library (${books.length})`],
                  ['saved', BookmarkCheck, `Saved & Downloads (${savedPapers.length + savedBooks.length + downloads.length})`],
                  ['mcqs', Layers, 'Interactive MCQs'],
                ] as const
              ).map(([tabId, Icon, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setActiveTab(tabId);
                  }}
                  className={`er-press-btn min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === tabId
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upload Any PDF -> Convert into Interactive Mock Test Banner (PYQ hub only) */}
        {!booksOnly && (
          <div className="p-3.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start sm:items-center gap-2.5 text-[var(--er-text)]">
              <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong className="text-indigo-400">Upload Your Own PDF → Mock Test:</strong> Convert any SSC, Railway, UPSSSC or Police question PDF (Hindi / English / Scanned) into a real CBT mock test.{' '}
                <strong className="text-emerald-400">First custom PDF mock test is FREE!</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setPdfToMockModal({ open: true, mode: 'user_upload', paper: null });
              }}
              className="min-h-[36px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload PDF → Mock Test</span>
            </button>
          </div>
        )}

        {/* Unpaid Membership Preview Notice */}
        {!isPremium && (
          <div className="p-3.5 rounded-xl border border-[#2563EB]/35 bg-[#2563EB]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start sm:items-center gap-2.5 text-[var(--er-text)]">
              <Crown className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5 sm:mt-0" />
              <span>
                {booksOnly ? (
                  <>
                    <strong className="text-[var(--er-accent-text)]">Free Sample Books Included:</strong> Read free complete 400+ page volumes right away, or unlock all 16 subject books with{' '}
                    <strong>ExamRatio Premium</strong>.
                  </>
                ) : (
                  <>
                    <strong className="text-[var(--er-accent-text)]">1 Free Paper Per Exam:</strong> Open 1 verified sample paper FREE in every exam ({exams.length} free papers total). Unlock all remaining {Math.max(0, papers.length - exams.length)}+ papers with{' '}
                    <strong>ExamRatio Premium</strong>.
                  </>
                )}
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

      {/* Continue Reading Shelf */}
      {continueItems.length > 0 && activeTab !== 'mcqs' && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-[var(--er-text)] inline-flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
              <span>Continue Reading From Last Page</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {continueItems.slice(0, 3).map((item) => {
              const pct = Math.min(100, Math.round((item.lastPage / Math.max(1, item.totalPages)) * 100));
              const isLocked = item.locked && !isPremium;
              return (
                <button
                  key={`${item.itemType}:${item.itemId}`}
                  type="button"
                  onClick={() => handleResumeItem(item)}
                  className="text-left p-3.5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 space-y-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[var(--er-accent-text)] truncate">{item.subtitle}</span>
                    {isLocked ? (
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <span className="font-mono-num text-emerald-500 font-bold shrink-0">
                        p.{item.lastPage}/{item.totalPages}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[var(--er-text)] truncate">{item.title}</div>
                  <div className="h-1.5 rounded bg-[var(--er-card-alt)] overflow-hidden">
                    <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-300">
          {feedbackMsg}
        </div>
      )}

      {/* TAB 1: COMPLETE 14-EXAM SSC & RAILWAY PYQ LIBRARY */}
      {activeTab === 'pdfs' && (
        <div className="space-y-5">
          {/* Simplified 4-Filter Controls: Exam, Year, Subject, Language + Search */}
          <div className="p-4 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                value={selectedExamSlug}
                onChange={(e) => setSelectedExamSlug(e.target.value)}
                aria-label="Filter by Exam"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
              >
                <option value="ALL">All Exams ({exams.length})</option>
                {exams.map((ex) => (
                  <option key={ex.slug} value={ex.slug}>
                    {ex.shortName} ({ex.paperCount ?? 0})
                  </option>
                ))}
              </select>

              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(Number(e.target.value))}
                aria-label="Filter by Year"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
              >
                <option value={0}>All Years (2021–2025)</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} Papers
                  </option>
                ))}
              </select>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by Subject"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
              >
                <option value="ALL">All Subjects (Complete Papers)</option>
                {availableSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                aria-label="Filter by Language"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
              >
                <option value="ALL">All Languages</option>
                <option value="Bilingual">Bilingual (EN + हिन्दी)</option>
                <option value="English">English</option>
                <option value="Hindi">हिन्दी (Hindi)</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search paper title, exam, shift, or subject..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {(selectedExamSlug !== 'ALL' ||
                yearFilter !== 0 ||
                subjectFilter !== 'ALL' ||
                languageFilter !== 'ALL' ||
                searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedExamSlug('ALL');
                    setYearFilter(0);
                    setSubjectFilter('ALL');
                    setLanguageFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs font-bold text-[var(--er-accent-text)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--er-text-secondary)]">
            <span className="font-mono-num">
              Showing {visiblePapers.length} of {filteredPapers.length} papers
            </span>
          </div>

          {/* Paper Cards */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-44 rounded-2xl er-skeleton border border-[var(--er-border)]" />
              ))}
            </div>
          ) : filteredPapers.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-2">
              <FileText className="w-8 h-8 text-[var(--er-text-muted)] mx-auto" />
              <p className="text-sm font-semibold text-[var(--er-text)]">No matching PYQ papers found.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visiblePapers.map((paper) => {
                  const isLocked = Boolean(paper.locked && !isPremium);
                  const isComplete = paper.completenessStatus === 'complete' && Boolean(paper.qcVerified);
                  const totalQ = paper.actualQuestions || 0;
                  const expectedQ = paper.expectedQuestions || totalQ;
                  const localSet = localAttemptedByPaper.get(paper.id);
                  const attemptedQ = Math.min(totalQ, Math.max(paper.attemptedQuestions ?? 0, localSet ? localSet.size : 0));
                  const remainingQ = Math.max(0, totalQ - attemptedQ);
                  const iconKind = resolveExamIconKind({
                    slug: paper.examSlug,
                    board: paper.board,
                    name: paper.examName,
                  });
                  return (
                    <article
                      key={paper.id}
                      className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ExamCategoryIcon kind={iconKind} size="sm" />
                            <span className="text-xs font-bold text-[var(--er-accent-text)] truncate">
                              {paper.examName}
                            </span>
                            <span className="text-[var(--er-text-muted)]">·</span>
                            <span className="text-xs font-mono-num text-[var(--er-text-muted)]">{paper.year}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider shrink-0 inline-flex items-center gap-1 ${
                              paper.isFree
                                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/40'
                                : 'bg-[#2563EB]/12 text-[var(--er-accent-text)] border border-[#2563EB]/35'
                            }`}
                          >
                            {!paper.isFree && <Crown className="w-3 h-3" />}
                            <span>{paper.isFree ? 'FREE SAMPLE' : 'PREMIUM'}</span>
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-[var(--er-text)] leading-snug">
                          {paper.title}
                        </h3>

                        {paper.description && (
                          <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2 leading-relaxed">
                            {paper.description}
                          </p>
                        )}

                        {/* Metadata & Honest Completeness Line */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] text-[var(--er-text-secondary)]">
                          {paper.examDate && <span className="font-mono-num font-semibold text-[var(--er-text)]">{paper.examDate}</span>}
                          {paper.shift && <span>· {paper.shift}</span>}
                          {paper.hasHindi && <span>· EN + हिन्दी</span>}
                          {paper.markingScheme && <span className="font-mono-num">· {paper.markingScheme}</span>}
                          {isComplete ? (
                            <span className="text-emerald-500 font-bold inline-flex items-center gap-1 font-mono-num">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Complete ({totalQ}/{expectedQ} Qs)</span>
                            </span>
                          ) : (
                            <span className="text-amber-400 font-bold inline-flex items-center gap-1 font-mono-num">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Incomplete ({totalQ}/{expectedQ} Qs)</span>
                            </span>
                          )}
                        </div>

                        {/* Total / Attempted / Remaining Progress Strip */}
                        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                          <div className="px-2 py-1.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                            <div className="text-[10px] uppercase font-bold text-[var(--er-text-muted)]">Total</div>
                            <div className="text-xs font-extrabold font-mono-num text-[var(--er-text)]">{totalQ} Qs</div>
                          </div>
                          <div className="px-2 py-1.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                            <div className="text-[10px] uppercase font-bold text-[var(--er-text-muted)]">Attempted</div>
                            <div className="text-xs font-extrabold font-mono-num text-emerald-400">{attemptedQ}</div>
                          </div>
                          <div className="px-2 py-1.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                            <div className="text-[10px] uppercase font-bold text-[var(--er-text-muted)]">Remaining</div>
                            <div className="text-xs font-extrabold font-mono-num text-[var(--er-accent-text)]">{remainingQ}</div>
                          </div>
                        </div>

                        {paper.sectionsSummary && (
                          <div className="text-[11px] text-[var(--er-text-secondary)] truncate">
                            <strong>Sections:</strong> {paper.sectionsSummary}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono-num text-[var(--er-text-muted)]">
                          <span>{paper.pageCount} pages</span>
                          <span>·</span>
                          <span>{formatBytes(paper.fileSizeBytes)}</span>
                          {paper.lastReadPage && paper.lastReadPage > 1 && (
                            <>
                              <span>·</span>
                              <span className="text-sky-400 font-bold">Last read p.{paper.lastReadPage}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Action Row */}
                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--er-border)]">
                        {isLocked ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenPaper(paper)}
                              className="er-btn-primary min-h-[40px] flex-1 px-3.5 py-2 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Unlock to Read PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenQaSheet(paper)}
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                              <span>Q&amp;A Key</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenPaper(paper, paper.lastReadPage)}
                              className="er-btn-primary min-h-[40px] flex-1 px-3 py-2 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>
                                {paper.lastReadPage && paper.lastReadPage > 1
                                  ? `Resume p.${paper.lastReadPage}`
                                  : 'Open HD PDF'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playSoundEffect('click');
                                setPdfToMockModal({ open: true, mode: 'pyq_pdf', paper });
                              }}
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-indigo-500/45 bg-indigo-500/15 hover:bg-indigo-500/25 text-xs font-bold text-indigo-300 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Convert PDF into Mock Test</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenQaSheet(paper)}
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-[#2563EB]/40 bg-[#2563EB]/10 hover:bg-[#2563EB]/20 text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                              <span>Q&amp;A</span>
                            </button>
                            <button
                              type="button"
                              disabled={downloadPctById[paper.id] !== undefined}
                              onClick={() => void handleDownloadItem('pyq', paper)}
                              title="Download Complete PYQ PDF"
                              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                                downloadedItemIds.has(paper.id)
                                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-400'
                                  : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] hover:border-[#2563EB]'
                              }`}
                            >
                              {downloadPctById[paper.id] !== undefined ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                              )}
                              <span className="font-mono-num">
                                {downloadPctById[paper.id] !== undefined
                                  ? `${downloadPctById[paper.id]}%`
                                  : downloadedItemIds.has(paper.id)
                                    ? 'Saved PDF'
                                    : 'Download'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={downloadPctById[`ak_${paper.id}`] !== undefined}
                              onClick={() => void handleDownloadAnswerKeyPdf(paper)}
                              title="Download Separate Answer Key & Solutions PDF"
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-bold text-emerald-500 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {downloadPctById[`ak_${paper.id}`] !== undefined ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span className="font-mono-num">
                                {downloadPctById[`ak_${paper.id}`] !== undefined
                                  ? `${downloadPctById[`ak_${paper.id}`]}%`
                                  : 'Answer Key PDF'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={savingId === paper.id}
                              onClick={() => void handleToggleSavePaper(paper)}
                              aria-label={paper.saved ? 'Saved in-app' : 'Save paper'}
                              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                paper.saved
                                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-500'
                                  : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                              }`}
                            >
                              {paper.saved ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Bookmark className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {visiblePapers.length < filteredPapers.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setDisplayLimit((n) => n + 24)}
                    className="min-h-[42px] px-6 rounded-xl border border-[#2563EB]/45 bg-[#2563EB]/10 hover:bg-[#2563EB]/20 text-xs font-extrabold text-[var(--er-accent-text)] cursor-pointer"
                  >
                    Load More Papers ({filteredPapers.length - visiblePapers.length} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EXAMRATIO DIGITAL LIBRARY (16 SUBJECTS · FREE & PREMIUM SHELVES) */}
      {activeTab === 'books' && (
        <div className="space-y-5">
          {/* Library Header & Multi-Filter Bar */}
          <div className="p-4 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <div className="font-bold text-[var(--er-text)]">
                    ExamRatio Digital Library · 16 Subjects (Free + Premium Shelves)
                  </div>
                  <p className="text-[var(--er-text-secondary)] mt-0.5">
                    Structured chapter-wise volumes with formulas, solved examples &amp; offline PDF download.
                  </p>
                </div>
              </div>
              <div className="relative sm:w-60 shrink-0">
                <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bookSearchQuery}
                  onChange={(e) => setBookSearchQuery(e.target.value)}
                  placeholder="Search book, topic, subject..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--er-border)]">
              <select
                value={bookExamFilter}
                onChange={(e) => setBookExamFilter(e.target.value)}
                aria-label="Filter library by exam"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)]"
              >
                <option value="ALL">All Exams</option>
                {availableBookExams.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>

              <select
                value={bookCategoryFilter}
                onChange={(e) => setBookCategoryFilter(e.target.value as BookCategory | 'ALL')}
                aria-label="Filter library by subject"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)]"
              >
                <option value="ALL">All 16 Subjects ({books.length})</option>
                {BOOK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={bookLangFilter}
                onChange={(e) => setBookLangFilter(e.target.value)}
                aria-label="Filter library by language"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)]"
              >
                <option value="ALL">All Languages</option>
                <option value="Bilingual">Bilingual (EN + हिन्दी)</option>
                <option value="English">English</option>
                <option value="Hindi">हिन्दी (Hindi)</option>
              </select>
            </div>

            {bookSearchQuery.trim().length >= 2 && (smartBookSearching || smartBookMatches.length > 0) && (
              <div className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/30 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-[var(--er-accent-text)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Smart Library Matches for &quot;{bookSearchQuery.trim()}&quot;</span>
                  </span>
                  {smartBookSearching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </div>
                {smartBookMatches.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {smartBookMatches.map((m) => (
                      <button
                        key={`${m.type}:${m.id}`}
                        type="button"
                        onClick={() => {
                          const foundBook = books.find((b) => b.id === m.id);
                          const foundPaper = papers.find((p) => p.id === m.id);
                          if (foundBook) handleOpenBook(foundBook, foundBook.lastReadPage);
                          else if (foundPaper) handleOpenPaper(foundPaper, foundPaper.lastReadPage);
                        }}
                        className="p-2 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)] hover:border-[#2563EB] text-left cursor-pointer"
                      >
                        <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">{m.badge}</div>
                        <div className="text-xs font-bold text-[var(--er-text)] truncate">{m.title}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 16 Subject Categories Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setBookCategoryFilter('ALL')}
              className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
                bookCategoryFilter === 'ALL'
                  ? 'bg-[#2563EB] border-[#2563EB] text-white'
                  : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
              }`}
            >
              All 16 Subjects ({books.length})
            </button>
            {BOOK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setBookCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
                  bookCategoryFilter === cat
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Books Shelves: FREE LIBRARY & PREMIUM LIBRARY */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-64 rounded-2xl er-skeleton border border-[var(--er-border)]" />
              ))}
            </div>
          ) : filteredBooks.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-2">
              <BookOpen className="w-8 h-8 text-[var(--er-text-muted)] mx-auto" />
              <p className="text-sm font-semibold text-[var(--er-text)]">No matching books for these filters.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {(
                [
                  {
                    key: 'free',
                    heading: `Free Digital Library (${freeLibraryBooks.length})`,
                    subheading: 'Open to all students — read in HD viewer or download PDF for offline study.',
                    items: freeLibraryBooks,
                  },
                  {
                    key: 'premium',
                    heading: `Premium Digital Library (${premiumLibraryBooks.length})`,
                    subheading: 'Complete chapter-wise compendiums, shortcut notes & question banks for Premium subscribers.',
                    items: premiumLibraryBooks,
                  },
                ] as const
              )
                .filter((shelf) => shelf.items.length > 0)
                .map((shelf) => (
                  <div key={shelf.key} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
                          {shelf.key === 'free' ? (
                            <BookOpen className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <Crown className="w-4 h-4 text-[var(--er-accent-text)]" />
                          )}
                          <span>{shelf.heading}</span>
                        </h2>
                        <p className="text-xs text-[var(--er-text-muted)]">{shelf.subheading}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {shelf.items.map((book) => {
                        const isLocked = Boolean(book.locked && !isPremium);
                        const imgBroken = Boolean(brokenCoverIds[book.id]);
                        return (
                          <article
                            key={book.id}
                            className="p-4 sm:p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col sm:flex-row gap-4"
                          >
                            <div className="w-28 sm:w-32 aspect-[3/4] rounded-xl overflow-hidden border border-[var(--er-border)] bg-[var(--er-card-alt)] shrink-0 self-center sm:self-start relative">
                              {!imgBroken && book.coverImageUrl ? (
                                <img
                                  src={book.coverImageUrl}
                                  alt={book.title}
                                  onError={() =>
                                    setBrokenCoverIds((prev) => ({ ...prev, [book.id]: true }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-[#1E3A8A] to-[#0F172A] flex flex-col items-center justify-center p-2 text-center">
                                  <BookMarked className="w-7 h-7 text-[#60A5FA] mb-1.5" />
                                  <span className="text-[10px] font-bold text-white leading-tight line-clamp-3">
                                    {book.category}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-[var(--er-accent-text)] truncate">
                                    {book.category}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 inline-flex items-center gap-1 ${
                                      book.isFree
                                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/40'
                                        : 'bg-[#2563EB]/12 text-[var(--er-accent-text)] border border-[#2563EB]/35'
                                    }`}
                                  >
                                    {!book.isFree && <Crown className="w-3 h-3" />}
                                    <span>{book.isFree ? 'FREE' : 'PREMIUM'}</span>
                                  </span>
                                </div>

                                <h3 className="text-sm sm:text-base font-bold text-[var(--er-text)] leading-snug">
                                  {book.title}
                                </h3>

                                <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2 leading-relaxed">
                                  {book.description}
                                </p>

                                <div className="text-[11px] text-[var(--er-text-muted)] space-y-0.5 pt-0.5">
                                  <div className="flex flex-wrap gap-1.5 pb-0.5">
                                    {book.difficulty && (
                                      <span className="px-1.5 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px] font-semibold">
                                        {book.difficulty}
                                      </span>
                                    )}
                                    {book.version && (
                                      <span className="px-1.5 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px] font-mono-num">
                                        {book.version}
                                      </span>
                                    )}
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px]">
                                      {book.language}
                                    </span>
                                  </div>
                                  <div>
                                    <strong className="text-[var(--er-text-secondary)]">Author:</strong> {book.author}
                                  </div>
                                  <div className="font-mono-num">
                                    {book.pageCount} pages · {formatBytes(book.fileSizeBytes)} · {book.examFocus}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--er-border)]">
                                {isLocked ? (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenBook(book)}
                                    className="er-btn-primary min-h-[38px] flex-1 px-3.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>Unlock Book</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenBook(book, book.lastReadPage)}
                                      className="er-btn-primary min-h-[38px] flex-1 px-3.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                      <span>
                                        {book.lastReadPage && book.lastReadPage > 1
                                          ? `Resume p.${book.lastReadPage}`
                                          : 'Read Book'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={downloadPctById[book.id] !== undefined}
                                      onClick={() => void handleDownloadItem('book', book)}
                                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                                        downloadedItemIds.has(book.id)
                                          ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-400'
                                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] hover:border-[#2563EB]'
                                      }`}
                                    >
                                      {downloadPctById[book.id] !== undefined ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                                      )}
                                      <span className="font-mono-num">
                                        {downloadPctById[book.id] !== undefined
                                          ? `${downloadPctById[book.id]}%`
                                          : downloadedItemIds.has(book.id)
                                            ? 'Saved'
                                            : 'Download'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingId === book.id}
                                      onClick={() => void handleToggleSaveBook(book)}
                                      aria-label={book.saved ? 'Saved book' : 'Save book'}
                                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                        book.saved
                                          ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-500'
                                          : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                                      }`}
                                    >
                                      {book.saved ? (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      ) : (
                                        <Bookmark className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SAVED PAPERS, BOOKS & DOWNLOADS (GROUPED BY SUBJECT) */}
      {activeTab === 'saved' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] flex items-center gap-3 text-xs text-[var(--er-text-secondary)]">
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
            <span>
              Your bookmarked PYQs, Digital Library volumes &amp; downloaded PDFs organized neatly by subject. Last-read page numbers sync automatically across sessions.
            </span>
          </div>

          {downloadsBySubject.length > 0 && (
            <div className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[var(--er-text)] inline-flex items-center gap-2">
                  <Download className="w-4 h-4 text-[var(--er-accent-text)]" />
                  <span>Downloaded PDFs Organized by Subject ({downloads.length})</span>
                </h3>
              </div>
              <div className="space-y-4">
                {downloadsBySubject.map(([subjectLabel, items]) => (
                  <div key={subjectLabel} className="space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                      {subjectLabel} ({items.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {items.map((dl) => (
                        <div
                          key={dl.id}
                          className="p-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--er-text)] truncate">{dl.title}</div>
                            <div className="text-[11px] text-[var(--er-text-muted)] font-mono-num">
                              {dl.examName} · {formatBytes(dl.fileSizeBytes)} · {new Date(dl.downloadedAt).toLocaleDateString()}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold shrink-0">
                            {dl.itemType === 'book' ? 'BOOK' : 'PYQ'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {savedPapers.length === 0 && savedBooks.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center space-y-3">
              <Bookmark className="w-8 h-8 text-[var(--er-accent-text)] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--er-text)]">No Saved Papers or Books yet</p>
                <p className="text-xs text-[var(--er-text-muted)]">
                  Tap Save on any accessible PYQ Paper PDF or Authorized Book to keep it here for quick reading.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('pdfs')}
                  className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs cursor-pointer"
                >
                  Browse PYQ Papers
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('books')}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
                >
                  Browse Books Library
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedPapers.map((paper) => {
                const isLocked = Boolean(paper.locked && !isPremium);
                return (
                  <div
                    key={paper.id}
                    className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--er-accent-text)]">
                          PYQ · {paper.examName} · {paper.year}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            paper.isFree
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                          }`}
                        >
                          {paper.isFree ? 'FREE' : 'PREMIUM'}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[var(--er-text)]">{paper.title}</h3>
                      <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                        {paper.pageCount} pages · {formatBytes(paper.fileSizeBytes)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-[var(--er-border)]">
                      {isLocked ? (
                        <button
                          type="button"
                          onClick={onNavigateSubscription}
                          className="er-btn-primary min-h-[40px] flex-1 px-4 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>Renew Premium to Open</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenPaper(paper, paper.lastReadPage)}
                            className="er-btn-primary min-h-[40px] flex-1 px-4 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Open Reader</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenQaSheet(paper)}
                            className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
                          >
                            Q&amp;A
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={savingId === paper.id}
                        onClick={() => void handleToggleSavePaper({ ...paper, saved: true })}
                        aria-label="Remove saved paper"
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-rose-400 hover:border-rose-500/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {savedBooks.map((book) => {
                const isLocked = Boolean(book.locked && !isPremium);
                return (
                  <div
                    key={book.id}
                    className="p-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-sky-400">BOOK · {book.category}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            book.isFree
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                          }`}
                        >
                          {book.isFree ? 'FREE' : 'PREMIUM'}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[var(--er-text)]">{book.title}</h3>
                      <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                        {book.author} · {book.pageCount} pages
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-[var(--er-border)]">
                      {isLocked ? (
                        <button
                          type="button"
                          onClick={onNavigateSubscription}
                          className="er-btn-primary min-h-[40px] flex-1 px-4 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          <span>Renew Premium to Open</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenBook(book, book.lastReadPage)}
                          className="er-btn-primary min-h-[40px] flex-1 px-4 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4" />
                          <span>Read Book</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingId === book.id}
                        onClick={() => void handleToggleSaveBook({ ...book, saved: true })}
                        aria-label="Remove saved book"
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-rose-400 hover:border-rose-500/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INTERACTIVE PYQ MCQS */}
      {activeTab === 'mcqs' && (
        <PyqPortal
          lang={lang}
          questions={questions}
          isPremium={isPremium}
          onNavigateSubscription={onNavigateSubscription}
          onSolvingActiveChange={onSolvingActiveChange}
          onRecordAttempt={onRecordAttempt}
          onAskAiExplain={onAskAiExplain}
        />
      )}

      {/* Protected In-App PDF Reader Modal (PYQs + Books) */}
      <InAppPdfReader
        open={Boolean(readerState)}
        itemType={readerState?.itemType}
        paper={readerState?.paper ?? null}
        book={readerState?.book ?? null}
        studentUser={studentUser}
        lang={lang}
        authToken={studentToken}
        initialPage={readerState?.initialPage}
        isSaved={
          readerState?.itemType === 'book'
            ? Boolean(readerState.book?.saved)
            : Boolean(readerState?.paper?.saved)
        }
        savingItem={Boolean(
          readerState && savingId === (readerState.book?.id || readerState.paper?.id)
        )}
        onToggleSave={() => {
          if (readerState?.itemType === 'book' && readerState.book) {
            void handleToggleSaveBook(readerState.book);
          } else if (readerState?.paper) {
            void handleToggleSavePaper(readerState.paper);
          }
        }}
        onOpenQaSheet={(p) => setQaModalPaper(p)}
        onConvertToMock={(p) => setPdfToMockModal({ open: true, mode: 'pyq_pdf', paper: p })}
        onProgressSaved={() => void loadContinueReading()}
        onUpgradeToPremium={onNavigateSubscription}
        onClose={() => setReaderState(null)}
      />

      {/* PDF -> Interactive Mock Test Modal (PYQ PDF & User Uploaded PDF) */}
      <PdfToMockModal
        open={pdfToMockModal.open}
        mode={pdfToMockModal.mode}
        initialPaper={pdfToMockModal.paper ?? null}
        studentToken={studentToken}
        adminToken={adminToken}
        defaultLanguage={lang}
        onClose={() => setPdfToMockModal((m) => ({ ...m, open: false }))}
        onStartMockTest={(req) => {
          onLaunchMock?.(req);
        }}
        onOpenSubscription={onNavigateSubscription}
        onPublishedToArena={(title) => setFeedbackMsg(`Published "${title}" to Exam Arena.`)}
      />

      {/* Complete Bilingual Questions & Maths Solutions Sheet */}
      <PaperQaSheetModal
        open={Boolean(qaModalPaper)}
        paper={qaModalPaper}
        lang={lang}
        authToken={studentToken}
        attempts={attempts}
        onRecordAttempt={onRecordAttempt}
        onOpenPdf={(p) => handleOpenPaper(p, p.lastReadPage)}
        onUpgradeToPremium={onNavigateSubscription}
        onClose={() => setQaModalPaper(null)}
      />

      {/* Premium Subscription Upgrade Modal */}
      {upgradePrompt && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Premium Subscription Required"
        >
          <div className="w-full max-w-md rounded-[18px] bg-[var(--er-card)] border border-[#2563EB]/45 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/12 border border-[#2563EB]/40 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <Crown className="w-6 h-6" />
              </div>
              <button
                type="button"
                onClick={() => setUpgradePrompt(null)}
                aria-label="Close upgrade prompt"
                className="p-2 rounded-xl border border-[var(--er-border)] text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                ExamRatio Premium Only
              </div>
              <h3 className="font-display text-lg font-bold text-[var(--er-text)] leading-snug">
                {upgradePrompt.title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                {upgradePrompt.subtitle}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-2 text-xs text-[var(--er-text-secondary)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>All 14 SSC &amp; Railway Exams · Last 2 Years Complete Papers</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>100% Bilingual Q&amp;As + Step-by-Step Maths Solutions</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Authorized SSC &amp; Railway Books Library (7 Categories)</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                <span>VEDA AI Floating Doubt Tutor + Unlimited CBT Mocks</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setUpgradePrompt(null);
                  onNavigateSubscription();
                }}
                className="er-btn-primary min-h-[42px] flex-1 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>View Premium Plans</span>
              </button>
              <button
                type="button"
                onClick={() => setUpgradePrompt(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text-secondary)] cursor-pointer"
              >
                Back to Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
