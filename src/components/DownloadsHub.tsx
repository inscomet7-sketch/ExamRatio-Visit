import { useCallback, useEffect, useState } from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Download,
  FileText,
  FolderDown,
  Loader2,
  Trash2,
} from 'lucide-react';
import type {
  Language,
  PremiumBook,
  PyqPdfPaper,
  ShortNoteItem,
  StudyPdfItem,
  UserDownloadRecord,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { downloadProtectedPdf } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import type { ActiveView } from './HomeDashboard.tsx';

interface DownloadsHubProps {
  lang: Language;
  studentToken: string | null;
  onNavigate: (
    view: ActiveView,
    opts?: { tab?: 'pdfs' | 'books'; bookCategory?: PremiumBook['category'] }
  ) => void;
}

export function DownloadsHub({ lang, studentToken, onNavigate }: DownloadsHubProps) {
  const [downloads, setDownloads] = useState<UserDownloadRecord[]>([]);
  const [savedBooks, setSavedBooks] = useState<PremiumBook[]>([]);
  const [savedShortNotes, setSavedShortNotes] = useState<ShortNoteItem[]>([]);
  const [savedStudyPdfs, setSavedStudyPdfs] = useState<StudyPdfItem[]>([]);
  const [savedPyqs, setSavedPyqs] = useState<PyqPdfPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const buildHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
    if (studentToken) h.Authorization = `Bearer ${studentToken}`;
    return h;
  }, [studentToken]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = buildHeaders();
      const [dlRes, pyqRes, bookRes, snRes, spRes] = await Promise.all([
        fetch('/api/downloads', { credentials: 'include', headers }).catch(() => null),
        fetch('/api/pyq-pdfs/saved', { credentials: 'include', headers }).catch(() => null),
        fetch('/api/books/saved', { credentials: 'include', headers }).catch(() => null),
        fetch('/api/short-notes', { credentials: 'include', headers }).catch(() => null),
        fetch('/api/study-pdfs', { credentials: 'include', headers }).catch(() => null),
      ]);

      if (dlRes?.ok) {
        const d = (await dlRes.json().catch(() => null)) as { downloads?: UserDownloadRecord[] } | null;
        if (Array.isArray(d?.downloads)) setDownloads(d.downloads);
      }
      if (pyqRes?.ok) {
        const d = (await pyqRes.json().catch(() => null)) as { papers?: PyqPdfPaper[] } | null;
        if (Array.isArray(d?.papers)) setSavedPyqs(d.papers);
      }
      if (bookRes?.ok) {
        const d = (await bookRes.json().catch(() => null)) as { books?: PremiumBook[] } | null;
        if (Array.isArray(d?.books)) setSavedBooks(d.books);
      }
      if (snRes?.ok) {
        const d = (await snRes.json().catch(() => null)) as { notes?: ShortNoteItem[] } | null;
        if (Array.isArray(d?.notes)) setSavedShortNotes(d.notes.filter((n) => n.saved));
      }
      if (spRes?.ok) {
        const d = (await spRes.json().catch(() => null)) as { pdfs?: StudyPdfItem[] } | null;
        if (Array.isArray(d?.pdfs)) setSavedStudyPdfs(d.pdfs.filter((p) => p.saved));
      }
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRedownload = async (rec: UserDownloadRecord) => {
    setBusyId(rec.id);
    playSoundEffect('click');
    const url =
      rec.itemType === 'book'
        ? `/api/books/${encodeURIComponent(rec.itemId)}/download`
        : rec.itemType === 'short_note'
        ? `/api/short-notes/${encodeURIComponent(rec.itemId)}/download`
        : rec.itemType === 'study_pdf'
        ? `/api/study-pdfs/${encodeURIComponent(rec.itemId)}/download`
        : `/api/pyq-pdfs/${encodeURIComponent(rec.itemId)}/download`;
    try {
      const r = await downloadProtectedPdf({
        url,
        fallbackFilename: `${rec.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`,
        token: studentToken,
      });
      setToastMsg(`Downloaded ${r.filename}`);
      window.setTimeout(() => setToastMsg(''), 3000);
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDownload = async (id: string) => {
    playSoundEffect('click');
    await fetch(`/api/downloads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(),
    });
    setDownloads((prev) => prev.filter((d) => d.id !== id));
  };

  const totalSavedCount =
    savedBooks.length + savedShortNotes.length + savedStudyPdfs.length + savedPyqs.length;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
            MY OFFLINE VAULT &amp; BOOKMARKS
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)] mt-1">
            {lang === 'hi' ? 'डाउनलोड्स और सेव्ड मटेरियल' : 'Downloads & Saved Content'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1">
            Quickly re-download or reopen your downloaded PDFs, 400+ page Books, Short Notes, and PYQs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('short_notes')}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] cursor-pointer whitespace-nowrap"
          >
            Short Notes
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pyqs', { tab: 'books' })}
            className="er-btn-primary min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Browse Books
          </button>
        </div>
      </section>

      {toastMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          {toastMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Downloaded PDFs History */}
          <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-[var(--er-text)] inline-flex items-center gap-2">
                <FolderDown className="w-5 h-5 text-[var(--er-accent-text)]" />
                <span>Downloaded PDFs ({downloads.length})</span>
              </h2>
            </div>

            {downloads.length === 0 ? (
              <p className="text-xs text-[var(--er-text-muted)] py-6 text-center">
                No downloaded PDFs recorded yet. Download any Book, Short Note, Study PDF, or PYQ to access it here anytime.
              </p>
            ) : (
              <div className="space-y-2.5">
                {downloads.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                        {rec.itemType.replace('_', ' ')} · {rec.subject}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                        {rec.title}
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                        {Math.max(1, Math.round((rec.fileSizeBytes || 0) / 1024))} KB ·{' '}
                        {new Date(rec.downloadedAt).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => void handleRedownload(rec)}
                        aria-label={`Re-download ${rec.title}`}
                        className="min-h-[36px] px-3 rounded-lg bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {busyId === rec.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteDownload(rec.id)}
                        aria-label="Remove from history"
                        className="min-h-[36px] min-w-[36px] rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-text-muted)] hover:text-rose-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Saved Bookmarks Hub */}
          <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 space-y-4">
            <h2 className="font-display text-base font-extrabold text-[var(--er-text)] inline-flex items-center gap-2">
              <BookmarkCheck className="w-5 h-5 text-emerald-500" />
              <span>Saved Library Items ({totalSavedCount})</span>
            </h2>

            {totalSavedCount === 0 ? (
              <p className="text-xs text-[var(--er-text-muted)] py-6 text-center">
                Tap the bookmark icon on Books, Short Notes, Study PDFs, or PYQ papers to pin them here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {savedShortNotes.map((sn) => (
                  <button
                    key={sn.id}
                    type="button"
                    onClick={() => onNavigate('short_notes')}
                    className="w-full text-left p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                        Short Notes · {sn.subject}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                        {sn.title}
                      </div>
                    </div>
                    <FileText className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                  </button>
                ))}
                {savedStudyPdfs.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onNavigate('study_pdfs')}
                    className="w-full text-left p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                        Study PDF · {sp.examName}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                        {sp.title}
                      </div>
                    </div>
                    <FileText className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                  </button>
                ))}
                {savedBooks.map((bk) => (
                  <button
                    key={bk.id}
                    type="button"
                    onClick={() => onNavigate('pyqs', { tab: 'books', bookCategory: bk.category })}
                    className="w-full text-left p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                        Book ({bk.pageCount}p) · {bk.category}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                        {bk.title}
                      </div>
                    </div>
                    <BookOpen className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                  </button>
                ))}
                {savedPyqs.map((pq) => (
                  <button
                    key={pq.id}
                    type="button"
                    onClick={() => onNavigate('pyqs', { tab: 'pdfs' })}
                    className="w-full text-left p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                        PYQ · {pq.examName} {pq.year}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                        {pq.title}
                      </div>
                    </div>
                    <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
