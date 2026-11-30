import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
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
import type { Language, ShortNoteItem, StudentUser } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { fuzzyMatchesQuery, useRemoteLibrarySearch } from '../utils/fuzzySearch.ts';
import { downloadProtectedPdf, PdfDownloadError } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import type { ActiveView } from './HomeDashboard.tsx';
import { InAppPdfReader } from './InAppPdfReader.tsx';

interface ShortNotesHubProps {
  lang: Language;
  studentToken: string | null;
  studentUser: StudentUser | null;
  isPremium: boolean;
  onNavigateSubscription: () => void;
  onNavigate?: (view: ActiveView) => void;
}

export function ShortNotesHub({
  lang,
  studentToken,
  studentUser,
  isPremium,
  onNavigateSubscription,
  onNavigate,
}: ShortNotesHubProps) {
  const [notes, setNotes] = useState<ShortNoteItem[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [readerNote, setReaderNote] = useState<ShortNoteItem | null>(null);
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});

  const buildHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (json) h['Content-Type'] = 'application/json';
      if (studentToken) h.Authorization = `Bearer ${studentToken}`;
      return h;
    },
    [studentToken]
  );

  const loadShortNotes = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/short-notes', {
        credentials: 'include',
        headers: buildHeaders(),
      });
      const data = (await res.json().catch(() => null)) as {
        notes?: ShortNoteItem[];
        subjects?: string[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || 'Failed to load short notes.');
      setNotes(Array.isArray(data?.notes) ? data.notes : []);
      setSubjects(Array.isArray(data?.subjects) ? data.subjects : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load short notes.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    void loadShortNotes();
  }, [loadShortNotes, isPremium]);

  const { results: smartMatches, searching: smartSearching } = useRemoteLibrarySearch(searchQuery);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim();
    return notes.filter((n) => {
      if (selectedSubject !== 'ALL' && n.subject.toLowerCase() !== selectedSubject.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return fuzzyMatchesQuery(`${n.title} ${n.subject} ${n.examFocus} ${n.description}`, q);
    });
  }, [notes, selectedSubject, searchQuery]);

  const handleToggleSave = async (note: ShortNoteItem) => {
    if (savingId) return;
    if (!note.isFree && !isPremium) {
      onNavigateSubscription();
      return;
    }
    playSoundEffect('click');
    setSavingId(note.id);
    try {
      const method = note.saved ? 'DELETE' : 'POST';
      const res = await fetch(`/api/short-notes/${encodeURIComponent(note.id)}/save`, {
        method,
        credentials: 'include',
        headers: buildHeaders(),
      });
      if (res.status === 403) {
        onNavigateSubscription();
        return;
      }
      if (res.ok) {
        setNotes((prev) =>
          prev.map((item) => (item.id === note.id ? { ...item, saved: !note.saved } : item))
        );
        setToastMsg(note.saved ? 'Removed from Saved Hub' : `Saved "${note.subject}" Short Notes`);
        window.setTimeout(() => setToastMsg(''), 3000);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleDownload = async (note: ShortNoteItem) => {
    if (downloadingId) return;
    if (!note.isFree && !isPremium) {
      onNavigateSubscription();
      return;
    }
    playSoundEffect('click');
    setDownloadingId(note.id);
    setToastMsg('');
    try {
      const res = await downloadProtectedPdf({
        url: `/api/short-notes/${encodeURIComponent(note.id)}/download`,
        fallbackFilename: `${note.subject}_Short_Notes.pdf`,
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
              COMPLETE SYLLABUS REVISION VOLUMES · 100–200 PAGES PER SUBJECT
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)] mt-1">
              {lang === 'hi' ? 'शॉर्ट नोट्स लाइब्रेरी (12 विषय)' : 'Subject-Wise Short Notes Library'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1">
              Concise formulas, exam-ready facts, mind tables, and revision drills across all 12 core subjects.
            </p>
          </div>
          {!isPremium && (
            <button
              type="button"
              onClick={onNavigateSubscription}
              className="er-btn-primary min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>Unlock All Short Notes</span>
            </button>
          )}
        </div>

        {/* Search & Subject Tabs */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subject notes (Maths, Polity, Physics, History...)"
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs sm:text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['ALL', ...subjects].map((subj) => {
            const active = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setSelectedSubject(subj);
                }}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {subj === 'ALL' ? `All Subjects (${notes.length})` : subj}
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
                      const localNote = notes.find((n) => n.id === m.id);
                      if (localNote) {
                        const locked = !localNote.isFree && !isPremium;
                        if (locked) onNavigateSubscription();
                        else setReaderNote(localNote);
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
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-52 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="p-6 rounded-2xl border border-rose-500/40 bg-[var(--er-card)] text-center space-y-3">
          <p className="text-sm font-semibold text-rose-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadShortNotes()}
            className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center text-sm text-[var(--er-text-secondary)]">
          No short notes match "{searchQuery || selectedSubject}".
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((note) => {
            const locked = !note.isFree && !isPremium;
            const broken = Boolean(brokenCovers[note.id]);
            return (
              <article
                key={note.id}
                className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-4 flex flex-col justify-between gap-4 hover:border-[#2563EB]/60 transition-colors"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-20 h-28 rounded-xl overflow-hidden border border-[var(--er-border)] bg-[var(--er-card-alt)] shrink-0 relative">
                    {!broken && note.coverImageUrl ? (
                      <img
                        src={note.coverImageUrl}
                        alt={note.title}
                        onError={() => setBrokenCovers((prev) => ({ ...prev, [note.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#0F172A] text-[#60A5FA]">
                        <FileText className="w-6 h-6" />
                      </div>
                    )}
                    {locked && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <Lock className="w-5 h-5 text-white" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                      <span className="text-[var(--er-accent-text)] truncate">{note.subject}</span>
                      <span className={note.isFree ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--er-accent-text)]'}>
                        {note.isFree ? 'FREE' : 'PREMIUM'}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-[var(--er-text)] leading-snug line-clamp-2">
                      {note.title}
                    </h2>
                    <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2">
                      {note.description}
                    </p>
                    <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-mono-num text-[var(--er-text-muted)] pt-0.5">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{note.pageCount} Pages</span>
                      </span>
                      <span>·</span>
                      <span>{note.language}</span>
                      {note.lastReadPage && note.lastReadPage > 1 && (
                        <>
                          <span>·</span>
                          <span className="text-[var(--er-accent-text)] font-bold">
                            P.{note.lastReadPage}
                          </span>
                        </>
                      )}
                    </div>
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
                      setReaderNote(note);
                    }}
                    className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      locked
                        ? 'bg-[var(--er-card-alt)] border border-[#2563EB]/50 text-[var(--er-accent-text)]'
                        : 'er-btn-primary'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{locked ? 'Unlock Notes' : 'Read PDF'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingId === note.id}
                    onClick={() => void handleDownload(note)}
                    aria-label={`Download ${note.title}`}
                    className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {downloadingId === note.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--er-accent-text)]" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                    )}
                    <span>PDF</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingId === note.id}
                    onClick={() => void handleToggleSave(note)}
                    aria-label={note.saved ? 'Remove bookmark' : 'Save note'}
                    className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                      note.saved
                        ? 'bg-[#2563EB]/12 border-[#2563EB] text-[#2563EB]'
                        : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)] hover:text-[var(--er-text)]'
                    }`}
                  >
                    {note.saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Protected In-App PDF Reader */}
      <InAppPdfReader
        open={Boolean(readerNote)}
        itemType="short_note"
        customItem={
          readerNote
            ? {
                id: readerNote.id,
                title: readerNote.title,
                subtitle: `${readerNote.subject} · ${readerNote.examFocus} · ${readerNote.pageCount} Pages`,
                isFree: readerNote.isFree,
                streamUrl: `/api/short-notes/${encodeURIComponent(readerNote.id)}/stream`,
                downloadUrl: `/api/short-notes/${encodeURIComponent(readerNote.id)}/download`,
              }
            : null
        }
        studentUser={studentUser}
        lang={lang}
        authToken={studentToken}
        isSaved={Boolean(readerNote?.saved)}
        onToggleSave={() => {
          if (readerNote) void handleToggleSave(readerNote);
        }}
        onUpgradeToPremium={() => {
          setReaderNote(null);
          onNavigateSubscription();
        }}
        onProgressSaved={() => void loadShortNotes()}
        onClose={() => setReaderNote(null)}
      />

      {!isPremium && (
        <section className="rounded-2xl border border-[#2563EB]/40 bg-[var(--er-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[var(--er-text)]">
                Complete 12-Subject Short Notes Bundle
              </h3>
              <p className="text-xs text-[var(--er-text-secondary)]">
                Each volume spans 100–200 structured revision pages. Upgrade to read and download every subject PDF offline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateSubscription}
            className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>View Plans</span>
          </button>
        </section>
      )}
    </div>
  );
}
