import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Crown,
  Download,
  Eye,
  FileText,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Language, StudentUser, StudyPdfItem } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { fuzzyMatchesQuery, useRemoteLibrarySearch } from '../utils/fuzzySearch.ts';
import { downloadProtectedPdf, PdfDownloadError } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import type { ActiveView } from './HomeDashboard.tsx';
import { InAppPdfReader } from './InAppPdfReader.tsx';

interface StudyPdfsHubProps {
  lang: Language;
  studentToken: string | null;
  studentUser: StudentUser | null;
  isPremium: boolean;
  onNavigateSubscription: () => void;
  onNavigate?: (view: ActiveView) => void;
}

export function StudyPdfsHub({
  lang,
  studentToken,
  studentUser,
  isPremium,
  onNavigateSubscription,
  onNavigate,
}: StudyPdfsHubProps) {
  const [pdfs, setPdfs] = useState<StudyPdfItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [readerPdf, setReaderPdf] = useState<StudyPdfItem | null>(null);

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
    if (studentToken) h.Authorization = `Bearer ${studentToken}`;
    return h;
  }, [studentToken]);

  const loadStudyPdfs = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/study-pdfs', {
        credentials: 'include',
        headers: buildHeaders(),
      });
      const data = (await res.json().catch(() => null)) as {
        pdfs?: StudyPdfItem[];
        categories?: string[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || 'Failed to load study PDFs.');
      setPdfs(Array.isArray(data?.pdfs) ? data.pdfs : []);
      setCategories(Array.isArray(data?.categories) ? data.categories : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load study PDFs.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    void loadStudyPdfs();
  }, [loadStudyPdfs, isPremium]);

  const { results: smartMatches, searching: smartSearching } = useRemoteLibrarySearch(searchQuery);

  const filteredPdfs = useMemo(() => {
    const q = searchQuery.trim();
    return pdfs.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return fuzzyMatchesQuery(`${p.title} ${p.category} ${p.examName} ${p.description}`, q);
    });
  }, [pdfs, selectedCategory, searchQuery]);

  const handleToggleSave = async (item: StudyPdfItem) => {
    if (savingId) return;
    if (!item.isFree && !isPremium) {
      onNavigateSubscription();
      return;
    }
    playSoundEffect('click');
    setSavingId(item.id);
    try {
      const method = item.saved ? 'DELETE' : 'POST';
      const res = await fetch(`/api/study-pdfs/${encodeURIComponent(item.id)}/save`, {
        method,
        credentials: 'include',
        headers: buildHeaders(),
      });
      if (res.status === 403) {
        onNavigateSubscription();
        return;
      }
      if (res.ok) {
        setPdfs((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, saved: !item.saved } : x))
        );
        setToastMsg(item.saved ? 'Removed from Saved Hub' : `Saved "${item.title}"`);
        window.setTimeout(() => setToastMsg(''), 3000);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleDownload = async (item: StudyPdfItem) => {
    if (downloadingId) return;
    if (!item.isFree && !isPremium) {
      onNavigateSubscription();
      return;
    }
    playSoundEffect('click');
    setDownloadingId(item.id);
    setToastMsg('');
    try {
      const res = await downloadProtectedPdf({
        url: `/api/study-pdfs/${encodeURIComponent(item.id)}/download`,
        fallbackFilename: `${item.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`,
        token: studentToken,
      });
      playSoundEffect('complete');
      setToastMsg(`Downloaded ${res.filename} (${Math.max(1, Math.round(res.bytes / 1024))} KB)`);
      window.setTimeout(() => setToastMsg(''), 3500);
    } catch (err) {
      if (err instanceof PdfDownloadError && err.isPremiumRequired) {
        onNavigateSubscription();
      } else {
        setToastMsg(err instanceof Error ? err.message : 'PDF download failed.');
        window.setTimeout(() => setToastMsg(''), 4000);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
              EXAM-WISE STUDY MATERIAL PDFS
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)] mt-1">
              {lang === 'hi' ? 'अध्ययन सामग्री PDF लाइब्रेरी' : 'Exam Study Material PDFs'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1">
              Curated formula sheets, Constitutional Articles, Railway Science one-liners, and SSC/Police capsules.
            </p>
          </div>
          {!isPremium && (
            <button
              type="button"
              onClick={onNavigateSubscription}
              className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>Unlock All PDFs</span>
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search study material PDFs by exam, topic, or category..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs sm:text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['ALL', ...categories].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setSelectedCategory(cat);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {cat === 'ALL' ? `All PDFs (${pdfs.length})` : cat}
              </button>
            );
          })}
        </div>

        {toastMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {toastMsg}
          </div>
        )}
        {searchQuery.trim().length >= 2 && (smartSearching || smartMatches.length > 0) && (
          <div className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/30 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--er-accent-text)]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Smart Cross-Library Matches for &quot;{searchQuery.trim()}&quot;</span>
              </span>
              {smartSearching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            </div>
            {smartMatches.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {smartMatches.map((m) => (
                  <button
                    key={`${m.type}:${m.id}`}
                    type="button"
                    onClick={() => {
                      const localMatch = pdfs.find((p) => p.id === m.id);
                      if (localMatch) {
                        const locked = !localMatch.isFree && !isPremium;
                        if (locked) onNavigateSubscription();
                        else setReaderPdf(localMatch);
                      } else if (onNavigate) {
                        onNavigate((m.targetView as ActiveView) || 'books');
                      }
                    }}
                    className="p-2.5 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)] hover:border-[#2563EB] text-left cursor-pointer"
                  >
                    <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">{m.badge}</div>
                    <div className="text-xs font-bold text-[var(--er-text)] truncate">{m.title}</div>
                    <div className="text-[10px] text-[var(--er-text-muted)] truncate">{m.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="p-6 rounded-2xl border border-rose-500/40 bg-[var(--er-card)] text-center space-y-3">
          <p className="text-sm font-semibold text-rose-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadStudyPdfs()}
            className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredPdfs.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center text-sm text-[var(--er-text-secondary)]">
          No study PDFs match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPdfs.map((item) => {
            const locked = !item.isFree && !isPremium;
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-4 flex flex-col justify-between gap-4 hover:border-[#2563EB]/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-[#2563EB]/30 text-[#2563EB] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase">
                      <span className="text-[var(--er-text-muted)]">{item.examName}</span>
                      <span className={item.isFree ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--er-accent-text)]'}>
                        {item.isFree ? 'FREE' : 'PREMIUM'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-[var(--er-accent-text)]">
                      {item.category}
                    </div>
                    <h2 className="text-sm font-bold text-[var(--er-text)] leading-snug line-clamp-2 mt-0.5">
                      {item.title}
                    </h2>
                    <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2 mt-1">
                      {item.description}
                    </p>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-mono-num text-[var(--er-text-muted)]">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{item.pageCount} Pages</span>
                    </span>
                    <span>·</span>
                    <span>{item.language}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--er-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      if (locked) {
                        onNavigateSubscription();
                        return;
                      }
                      playSoundEffect('click');
                      setReaderPdf(item);
                    }}
                    className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      locked
                        ? 'bg-[var(--er-card-alt)] border border-[#2563EB]/50 text-[var(--er-accent-text)]'
                        : 'er-btn-primary'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{locked ? 'Unlock PDF' : 'Read PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === item.id}
                    onClick={() => void handleDownload(item)}
                    className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {downloadingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--er-accent-text)]" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    )}
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingId === item.id}
                    onClick={() => void handleToggleSave(item)}
                    aria-label={item.saved ? 'Remove bookmark' : 'Save PDF'}
                    className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${
                      item.saved
                        ? 'bg-[#2563EB]/12 border-[#2563EB] text-[#2563EB]'
                        : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)]'
                    }`}
                  >
                    {item.saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <InAppPdfReader
        open={Boolean(readerPdf)}
        itemType="study_pdf"
        customItem={
          readerPdf
            ? {
                id: readerPdf.id,
                title: readerPdf.title,
                subtitle: `${readerPdf.category} · ${readerPdf.examName} · ${readerPdf.pageCount} Pages`,
                isFree: readerPdf.isFree,
                streamUrl: `/api/study-pdfs/${encodeURIComponent(readerPdf.id)}/stream`,
                downloadUrl: `/api/study-pdfs/${encodeURIComponent(readerPdf.id)}/download`,
              }
            : null
        }
        studentUser={studentUser}
        lang={lang}
        authToken={studentToken}
        isSaved={Boolean(readerPdf?.saved)}
        onToggleSave={() => {
          if (readerPdf) void handleToggleSave(readerPdf);
        }}
        onUpgradeToPremium={() => {
          setReaderPdf(null);
          onNavigateSubscription();
        }}
        onProgressSaved={() => void loadStudyPdfs()}
        onClose={() => setReaderPdf(null)}
      />
    </div>
  );
}
