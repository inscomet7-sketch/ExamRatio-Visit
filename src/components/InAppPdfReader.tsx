import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Download,
  Eye,
  FileText,
  Languages,
  List,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  RefreshCw,
  Scan,
  ScanText,
  Search,
  ShieldCheck,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type {
  Language,
  PremiumBook,
  PyqPaperQuestion,
  PyqPdfPaper,
  ReaderState,
  StudentUser,
} from '../types/exam.ts';
import { getOrCreateClientId, ocrPdfPage } from '../utils/aiClient.ts';
import { downloadProtectedPdf, PdfDownloadError } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface CustomReaderItem {
  id: string;
  title: string;
  subtitle?: string;
  isFree?: boolean;
  streamUrl: string;
  downloadUrl: string;
}

interface InAppPdfReaderProps {
  open: boolean;
  itemType?: 'pyq' | 'book' | 'short_note' | 'study_pdf';
  paper?: PyqPdfPaper | null;
  book?: PremiumBook | null;
  customItem?: CustomReaderItem | null;
  studentUser?: StudentUser | null;
  lang: Language;
  fetchUrl?: string;
  authToken?: string | null;
  isAdminPreview?: boolean;
  isSaved?: boolean;
  savingItem?: boolean;
  initialPage?: number;
  onToggleSave?: () => void;
  onUpgradeToPremium?: () => void;
  onOpenQaSheet?: (paper: PyqPdfPaper) => void;
  onConvertToMock?: (paper: PyqPdfPaper) => void;
  onProgressSaved?: () => void;
  onClose: () => void;
}

type FitMode = 'width' | 'page';
type ReaderSurfaceMode = 'pdf' | 'exam_paper';

interface SearchMatch {
  page: number;
  snippet: string;
}

function getTouchDistance(
  t1: { clientX: number; clientY: number },
  t2: { clientX: number; clientY: number }
): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function InAppPdfReader({
  open,
  itemType,
  paper = null,
  book = null,
  customItem = null,
  studentUser = null,
  lang,
  fetchUrl,
  authToken,
  isAdminPreview = false,
  isSaved = false,
  savingItem = false,
  initialPage,
  onToggleSave,
  onUpgradeToPremium,
  onOpenQaSheet,
  onConvertToMock,
  onProgressSaved,
  onClose,
}: InAppPdfReaderProps) {
  const activeType: 'pyq' | 'book' | 'short_note' | 'study_pdf' =
    itemType || (customItem ? 'study_pdf' : book ? 'book' : 'pyq');
  const activeId = customItem?.id || (activeType === 'book' ? book?.id || '' : paper?.id || '');
  const activeTitle =
    customItem?.title || (activeType === 'book' ? book?.title || '' : paper?.title || '');
  const activeSubtitle =
    customItem?.subtitle ||
    (activeType === 'book'
      ? `${book?.category || 'Study Book'} · ${book?.author || ''}`
      : `${paper?.examName || ''} · ${paper?.year || ''}${paper?.examDate ? ` · ${paper.examDate}` : ''}${paper?.shift ? ` · ${paper.shift}` : ''}`);
  const isFreeItem =
    customItem !== null
      ? Boolean(customItem.isFree)
      : activeType === 'book'
        ? Boolean(book?.isFree)
        : Boolean(paper?.isFree);

  const resolvedUrl =
    fetchUrl ||
    customItem?.streamUrl ||
    (activeId
      ? activeType === 'book'
        ? `/api/books/${encodeURIComponent(activeId)}/stream`
        : activeType === 'short_note'
          ? `/api/short-notes/${encodeURIComponent(activeId)}/stream`
          : activeType === 'study_pdf'
            ? `/api/study-pdfs/${encodeURIComponent(activeId)}/stream`
            : `/api/pyq-pdfs/${encodeURIComponent(activeId)}/stream`
      : '');

  const watermarkText = useMemo(() => {
    const name = studentUser?.displayName || (isAdminPreview ? 'Admin Preview' : 'ExamRatio Student');
    const ident = studentUser?.email || studentUser?.id || 'Protected Copy';
    const dt = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return `${name} · ${ident} · ${dt}`;
  }, [studentUser, isAdminPreview]);

  // Document & loading state
  const [loading, setLoading] = useState(false);
  const [loadProgressPct, setLoadProgressPct] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockedRequired, setLockedRequired] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [privacyBlur, setPrivacyBlur] = useState(false);

  // Page & viewport state
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1.0);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [readerDarkMode, setReaderDarkMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 800, h: 640 });
  const [pageAspectRatio, setPageAspectRatio] = useState(1.414); // default A4 height/width
  const [resumedFromPage, setResumedFromPage] = useState<number | null>(null);

  // Exam Paper Visual Design Mode + Solution Mode + OCR
  const [surfaceMode, setSurfaceMode] = useState<ReaderSurfaceMode>('pdf');
  const [paperLang, setPaperLang] = useState<'en' | 'hi'>(lang === 'hi' ? 'hi' : 'en');
  const [solutionMode, setSolutionMode] = useState(false);
  const [examQuestions, setExamQuestions] = useState<PyqPaperQuestion[]>([]);
  const [examQuestionsLoading, setExamQuestionsLoading] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [downloadDoneMsg, setDownloadDoneMsg] = useState('');

  const handleDownloadCurrentPdf = async () => {
    if (!activeId || downloadPct !== null) return;
    setDownloadDoneMsg('');
    setDownloadPct(5);
    const dlUrl =
      customItem?.downloadUrl ||
      (activeType === 'book'
        ? `/api/books/${encodeURIComponent(activeId)}/download`
        : activeType === 'short_note'
          ? `/api/short-notes/${encodeURIComponent(activeId)}/download`
          : activeType === 'study_pdf'
            ? `/api/study-pdfs/${encodeURIComponent(activeId)}/download`
            : `/api/pyq-pdfs/${encodeURIComponent(activeId)}/download`);
    try {
      const res = await downloadProtectedPdf({
        url: dlUrl,
        fallbackFilename: `${activeTitle || activeId}.pdf`,
        token: authToken,
        onProgress: (pct) => setDownloadPct(pct),
      });
      playSoundEffect('complete');
      setDownloadDoneMsg(`Saved (${Math.max(1, Math.round(res.bytes / 1024))} KB)`);
      window.setTimeout(() => setDownloadDoneMsg(''), 3500);
    } catch (err) {
      if (err instanceof PdfDownloadError && err.isPremiumRequired) {
        onClose();
        onUpgradeToPremium?.();
      } else {
        setDownloadDoneMsg(err instanceof Error ? err.message : 'Download failed.');
        window.setTimeout(() => setDownloadDoneMsg(''), 4000);
      }
    } finally {
      setDownloadPct(null);
    }
  };
  const [ocrModalText, setOcrModalText] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState('');

  // Bookmarks & Search state
  const [bookmarkedPages, setBookmarkedPages] = useState<number[]>([]);
  const [bookmarksDrawerOpen, setBookmarksDrawerOpen] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingPdf, setSearchingPdf] = useState(false);
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const pageContainerRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const canvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const renderTasksRef = useRef<Record<number, { cancel: () => void }>>({});
  const renderedKeysRef = useRef<Record<number, string>>({});
  const textCacheRef = useRef<Map<number, string>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1.0);
  const progressTimerRef = useRef<number | null>(null);
  const initialJumpDoneRef = useRef(false);

  const buildHeaders = useCallback(
    (json = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (json) headers['Content-Type'] = 'application/json';
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      return headers;
    },
    [authToken]
  );

  // Block Ctrl+S / Ctrl+P / Ctrl+U / PrintScreen, plus focus-blur privacy curtain & native FLAG_SECURE hook
  useEffect(() => {
    if (!open) {
      setPrivacyBlur(false);
      return;
    }

    const nativeBridge = (
      window as unknown as { ExamRatioNativeBridge?: { setSecureFlag?: (enabled: boolean) => void } }
    ).ExamRatioNativeBridge;
    try {
      nativeBridge?.setSecureFlag?.(true);
    } catch {
      // non-native browser context
    }

    const syncVisibilityBlur = () => {
      if (isAdminPreview) {
        setPrivacyBlur(false);
        return;
      }
      const hidden = document.visibilityState !== 'visible' || !document.hasFocus();
      setPrivacyBlur(hidden);
    };

    const handleBlur = () => {
      if (!isAdminPreview) setPrivacyBlur(true);
    };
    const handleFocus = () => setPrivacyBlur(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'u'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (e.key === 'PrintScreen') {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', syncVisibilityBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', syncVisibilityBlur);
      try {
        nativeBridge?.setSecureFlag?.(false);
      } catch {
        // ignore
      }
    };
  }, [open, searchOpen, isAdminPreview, onClose]);

  // Listen to native fullscreen changes + orientation/container ResizeObserver
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      setViewportSize({
        w: Math.max(260, el.clientWidth),
        h: Math.max(280, el.clientHeight),
      });
    };
    updateSize();

    const ro = new ResizeObserver(() => updateSize());
    ro.observe(el);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', updateSize);
    };
  }, [open, isFullscreen]);

  // Load PDF document + saved reader state (resume last page + bookmarks)
  useEffect(() => {
    if (!open || !activeId || !resolvedUrl) return;

    let active = true;
    const controller = new AbortController();
    textCacheRef.current.clear();
    renderedKeysRef.current = {};
    initialJumpDoneRef.current = false;

    const loadAll = async () => {
      setLoading(true);
      setLoadProgressPct(10);
      setErrorMsg('');
      setLockedRequired(false);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setResumedFromPage(null);
      setSearchMatches([]);
      setBookmarkedPages([]);
      setSurfaceMode('pdf');
      setExamQuestions([]);
      setOcrModalText(null);
      setOcrError('');

      Object.values(renderTasksRef.current).forEach((t) => {
        try {
          t.cancel();
        } catch {
          // ignore
        }
      });
      renderTasksRef.current = {};

      if (loadingTaskRef.current) {
        await loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        await pdfDocRef.current.cleanup().catch(() => {});
        pdfDocRef.current = null;
      }

      try {
        const headers = buildHeaders();
        const statePromise = isAdminPreview
          ? Promise.resolve<ReaderState | null>(null)
          : fetch(`/api/reader/state/${activeType}/${encodeURIComponent(activeId)}`, {
              credentials: 'include',
              headers,
              signal: controller.signal,
            })
              .then((r) => (r.ok ? (r.json() as Promise<ReaderState>) : null))
              .catch(() => null);

        const pdfRes = await fetch(resolvedUrl, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers,
          signal: controller.signal,
        });

        setLoadProgressPct(45);

        if (!pdfRes.ok) {
          const payload = (await pdfRes.json().catch(() => null)) as {
            error?: string;
            code?: string;
          } | null;
          if (pdfRes.status === 403 && payload?.code === 'PREMIUM_REQUIRED') {
            if (active) {
              setLockedRequired(true);
              setErrorMsg(
                payload.error ||
                  'ExamRatio Premium membership is required to view this content.'
              );
            }
            return;
          }
          throw new Error(payload?.error || `Unable to open PDF (${pdfRes.status}).`);
        }

        const buf = await pdfRes.arrayBuffer();
        if (!active) return;
        setLoadProgressPct(75);

        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buf),
          disableAutoFetch: true,
          disableStream: true,
        });
        loadingTaskRef.current = loadingTask;
        const [doc, savedState] = await Promise.all([loadingTask.promise, statePromise]);
        if (!active) {
          await doc.cleanup().catch(() => {});
          await loadingTask.destroy().catch(() => {});
          return;
        }

        const firstPage = await doc.getPage(1);
        const vp1 = firstPage.getViewport({ scale: 1 });
        if (active && vp1.width > 0) {
          setPageAspectRatio(vp1.height / vp1.width);
        }

        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoadProgressPct(100);

        if (savedState && Array.isArray(savedState.bookmarks)) {
          setBookmarkedPages(savedState.bookmarks);
        }

        const resumeTarget = Math.max(
          1,
          Math.min(
            doc.numPages,
            initialPage || (savedState?.lastPage && savedState.lastPage > 1 ? savedState.lastPage : 1)
          )
        );
        setCurrentPage(resumeTarget);
        setPageInput(String(resumeTarget));
        if (resumeTarget > 1) {
          setResumedFromPage(resumeTarget);
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setErrorMsg(err instanceof Error ? err.message : 'Failed to open protected PDF.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAll();

    return () => {
      active = false;
      controller.abort();
      Object.values(renderTasksRef.current).forEach((t) => {
        try {
          t.cancel();
        } catch {
          // ignore
        }
      });
      renderTasksRef.current = {};
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup().catch(() => {});
        pdfDocRef.current = null;
      }
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }
    };
  }, [open, activeId, activeType, resolvedUrl, isAdminPreview, initialPage, reloadNonce, buildHeaders]);

  // Compute CSS page display size based on container dimensions, fitMode, and zoom
  const displayPageDims = useMemo(() => {
    const availW = Math.max(240, viewportSize.w - 32);
    const availH = Math.max(260, viewportSize.h - 48);

    let baseWidth: number;
    if (fitMode === 'page') {
      const widthByHeight = availH / pageAspectRatio;
      baseWidth = Math.min(availW, widthByHeight);
    } else {
      baseWidth = Math.min(920, availW);
    }

    const width = Math.max(220, Math.floor(baseWidth * zoom));
    const height = Math.max(280, Math.floor(width * pageAspectRatio));
    return { width, height };
  }, [viewportSize, fitMode, pageAspectRatio, zoom]);

  const renderSinglePage = useCallback(
    async (pageNum: number) => {
      const doc = pdfDocRef.current;
      const canvas = canvasRefs.current[pageNum];
      if (!doc || !canvas || pageNum < 1 || pageNum > doc.numPages) return;

      const renderKey = `${displayPageDims.width}x${displayPageDims.height}`;
      if (renderedKeysRef.current[pageNum] === renderKey) return;

      if (renderTasksRef.current[pageNum]) {
        try {
          renderTasksRef.current[pageNum].cancel();
        } catch {
          // ignore
        }
        delete renderTasksRef.current[pageNum];
      }

      try {
        const page = await doc.getPage(pageNum);
        const vp1 = page.getViewport({ scale: 1 });
        const scale = displayPageDims.width / Math.max(1, vp1.width);
        // Ultra-crisp HD DPR up to 3.0x so mathematical symbols & small digits stay razor-sharp
        const dpr = Math.min(3.0, Math.max(1.5, window.devicePixelRatio || 1.5));
        const viewport = page.getViewport({ scale });

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        const task = page.render({ canvas, viewport });
        renderTasksRef.current[pageNum] = task;
        await task.promise;
        renderedKeysRef.current[pageNum] = renderKey;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name !== 'RenderingCancelledException') {
          // Allow future retries
          delete renderedKeysRef.current[pageNum];
        }
      }
    },
    [displayPageDims]
  );

  // Lazy load Exam Paper Visual Design structured Q&A whenever user switches to Exam Paper View
  const handleToggleExamPaperView = async () => {
    playSoundEffect('click');
    if (surfaceMode === 'exam_paper') {
      setSurfaceMode('pdf');
      return;
    }
    setSurfaceMode('exam_paper');
    if (paper && examQuestions.length === 0 && !examQuestionsLoading) {
      setExamQuestionsLoading(true);
      try {
        const qaUrl = isAdminPreview
          ? `/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}/qa`
          : `/api/pyq-pdfs/${encodeURIComponent(paper.id)}/qa`;
        const res = await fetch(qaUrl, { headers: buildHeaders() });
        if (res.ok) {
          const data = (await res.json()) as { questions?: PyqPaperQuestion[] };
          if (Array.isArray(data.questions)) {
            setExamQuestions(data.questions);
          }
        }
      } catch {
        // silent fallback
      } finally {
        setExamQuestionsLoading(false);
      }
    }
  };

  // Run High-Resolution AI OCR on current canvas page
  const handleRunOcrCurrentPage = async () => {
    const doc = pdfDocRef.current;
    if (!doc || ocrBusy) return;
    setOcrBusy(true);
    setOcrError('');
    try {
      const page = await doc.getPage(currentPage);
      const vp = page.getViewport({ scale: 2.0 });
      const offCanvas = document.createElement('canvas');
      offCanvas.width = Math.round(vp.width);
      offCanvas.height = Math.round(vp.height);
      const ctx = offCanvas.getContext('2d');
      if (!ctx) throw new Error('Unable to capture page canvas for OCR.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, offCanvas.width, offCanvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas: offCanvas }).promise;
      const imageDataUrl = offCanvas.toDataURL('image/jpeg', 0.9);
      const res = await ocrPdfPage(
        { imageDataUrl, pageNumber: currentPage, paperTitle: activeTitle },
        authToken
      );
      setOcrModalText(res.ocrText || 'No readable text detected on this page.');
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR failed on this page.');
    } finally {
      setOcrBusy(false);
    }
  };

  // Scroll to resumed page right after initial mount of page wrappers
  useEffect(() => {
    if (loading || numPages === 0 || initialJumpDoneRef.current) return;
    initialJumpDoneRef.current = true;
    if (currentPage > 1) {
      window.requestAnimationFrame(() => {
        const el = pageContainerRefs.current[currentPage];
        el?.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [loading, numPages, currentPage]);

  // Render visible page + ±2 neighbor buffer whenever currentPage, numPages, or dimensions change
  useEffect(() => {
    if (!open || loading || numPages === 0 || lockedRequired || errorMsg) return;
    const minP = Math.max(1, currentPage - 2);
    const maxP = Math.min(numPages, currentPage + 2);
    for (let p = minP; p <= maxP; p++) {
      void renderSinglePage(p);
    }
  }, [open, loading, numPages, currentPage, lockedRequired, errorMsg, renderSinglePage]);

  // IntersectionObserver for smooth continuous scroll page tracking & lazy canvas rendering
  useEffect(() => {
    if (!open || loading || numPages === 0) return;
    const root = scrollContainerRef.current;
    if (!root) return;

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const p = Number((entry.target as HTMLElement).dataset.page || 0);
          if (p > 0) {
            ratios.set(p, entry.intersectionRatio);
            if (entry.isIntersecting) {
              void renderSinglePage(p);
            }
          }
        }
        let bestPage = 0;
        let bestRatio = 0;
        ratios.forEach((ratio, p) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestPage = p;
          }
        });
        if (bestPage > 0 && bestRatio > 0.15) {
          setCurrentPage(bestPage);
          setPageInput(String(bestPage));
        }
      },
      { root, threshold: [0.05, 0.25, 0.5, 0.75] }
    );

    for (let p = 1; p <= numPages; p++) {
      const el = pageContainerRefs.current[p];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [open, loading, numPages, renderSinglePage]);

  // Debounced Continue Reading progress sync to SQLite
  useEffect(() => {
    if (!open || loading || numPages === 0 || isAdminPreview || lockedRequired || !activeId) return;
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
    }
    progressTimerRef.current = window.setTimeout(async () => {
      try {
        await fetch(`/api/reader/progress/${activeType}/${encodeURIComponent(activeId)}`, {
          method: 'PUT',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({ lastPage: currentPage, totalPages: numPages }),
        });
        onProgressSaved?.();
      } catch {
        // ignore offline transient save error
      }
    }, 650);

    return () => {
      if (progressTimerRef.current !== null) {
        window.clearTimeout(progressTimerRef.current);
      }
    };
  }, [
    open,
    loading,
    numPages,
    currentPage,
    isAdminPreview,
    lockedRequired,
    activeId,
    activeType,
    buildHeaders,
    onProgressSaved,
  ]);

  const jumpToPage = useCallback(
    (targetPage: number, smooth = true) => {
      if (numPages === 0) return;
      const clamped = Math.max(1, Math.min(numPages, targetPage));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      const el = pageContainerRefs.current[clamped];
      if (el) {
        el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      }
    },
    [numPages]
  );

  // Fullscreen toggle (with graceful fallback in restricted iframes)
  const toggleFullscreen = async () => {
    playSoundEffect('click');
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      return;
    }
    if (rootRef.current?.requestFullscreen) {
      try {
        await rootRef.current.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // fallback if iframe disallows requestFullscreen
      }
    }
    setIsFullscreen((v) => !v);
  };

  // Toggle Bookmark on current page
  const isCurrentPageBookmarked = bookmarkedPages.includes(currentPage);

  const handleTogglePageBookmark = async () => {
    if (isAdminPreview || !activeId || bookmarkBusy) return;
    playSoundEffect('click');
    setBookmarkBusy(true);
    try {
      if (isCurrentPageBookmarked) {
        const res = await fetch(
          `/api/reader/bookmarks/${activeType}/${encodeURIComponent(activeId)}/${currentPage}`,
          {
            method: 'DELETE',
            credentials: 'include',
            headers: buildHeaders(),
          }
        );
        const data = (await res.json().catch(() => null)) as { bookmarks?: number[] } | null;
        if (res.ok && Array.isArray(data?.bookmarks)) {
          setBookmarkedPages(data.bookmarks);
        }
      } else {
        const res = await fetch(
          `/api/reader/bookmarks/${activeType}/${encodeURIComponent(activeId)}`,
          {
            method: 'POST',
            credentials: 'include',
            headers: buildHeaders(true),
            body: JSON.stringify({ pageNumber: currentPage }),
          }
        );
        const data = (await res.json().catch(() => null)) as { bookmarks?: number[] } | null;
        if (res.ok && Array.isArray(data?.bookmarks)) {
          setBookmarkedPages(data.bookmarks);
        }
      }
    } finally {
      setBookmarkBusy(false);
    }
  };

  // In-PDF Text Search across all pages
  const runPdfSearch = useCallback(
    async (queryText: string) => {
      const q = queryText.trim().toLowerCase();
      const doc = pdfDocRef.current;
      if (!doc || !q) {
        setSearchMatches([]);
        setActiveMatchIdx(0);
        return;
      }

      setSearchingPdf(true);
      try {
        const matches: SearchMatch[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          let pageText = textCacheRef.current.get(p);
          if (pageText === undefined) {
            const page = await doc.getPage(p);
            const content = await page.getTextContent();
            pageText = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .replace(/\s+/g, ' ');
            textCacheRef.current.set(p, pageText);
          }

          const lower = pageText.toLowerCase();
          const idx = lower.indexOf(q);
          if (idx >= 0) {
            const start = Math.max(0, idx - 40);
            const end = Math.min(pageText.length, idx + q.length + 70);
            const snippet = `${start > 0 ? '...' : ''}${pageText.slice(start, end)}${end < pageText.length ? '...' : ''}`;
            matches.push({ page: p, snippet });
          }
        }
        setSearchMatches(matches);
        setActiveMatchIdx(0);
        if (matches.length > 0) {
          jumpToPage(matches[0].page, true);
        }
      } finally {
        setSearchingPdf(false);
      }
    },
    [jumpToPage]
  );

  // Two-finger Pinch-to-Zoom handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartZoomRef.current = zoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / Math.max(10, pinchStartDistRef.current);
      const nextZoom = Math.max(0.5, Math.min(3.0, Number((pinchStartZoomRef.current * ratio).toFixed(2))));
      setZoom(nextZoom);
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  if (!open || !activeId) return null;

  const progressPct = numPages > 0 ? Math.round((currentPage / numPages) * 100) : 0;

  return (
    <div
      ref={rootRef}
      className={`er-protected-pdf-reader fixed inset-0 z-50 flex flex-col select-none ${
        readerDarkMode ? 'bg-[#0B1120] text-white' : 'bg-[#F4F7FB] text-slate-900'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={activeTitle}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Top Protected Reader Header — NO download, print, or share controls */}
      <header
        className={`px-3 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${
          readerDarkMode ? 'bg-[#11192E] border-white/10' : 'bg-[#1D4ED8] border-[#1E40AF] text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-xl bg-[#2563EB]/20 border border-[#60A5FA]/50 text-[#93C5FD] flex items-center justify-center shrink-0">
            {activeType === 'book' ? <BookOpen className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-bold truncate">{activeTitle}</h2>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 whitespace-nowrap ${
                  isFreeItem
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-white/20 text-white'
                }`}
              >
                {isFreeItem ? 'FREE' : 'PREMIUM'}
              </span>
            </div>
            <div
              className={`flex flex-wrap items-center gap-2 text-[11px] font-mono-num ${
                readerDarkMode ? 'text-slate-300' : 'text-blue-100'
              }`}
            >
              <span className="truncate max-w-[42vw] sm:max-w-xs">{activeSubtitle}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                <ShieldCheck className="w-3 h-3" />
                <span>In-App Protected</span>
              </span>
              {resumedFromPage && (
                <>
                  <span>·</span>
                  <span className="text-sky-400 font-semibold">Resumed p.{resumedFromPage}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Rich Reader Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Exam Paper Color-Coded Visual Mode Switcher (for PYQs) */}
          {paper && !lockedRequired && !errorMsg && (
            <button
              type="button"
              onClick={() => void handleToggleExamPaperView()}
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                surfaceMode === 'exam_paper'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : readerDarkMode
                    ? 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200'
                    : 'border-indigo-300 bg-indigo-50 text-indigo-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {surfaceMode === 'exam_paper' ? 'PDF Pages' : 'Exam Paper View'}
              </span>
            </button>
          )}

          {/* Solution Mode & Language toggle when inside Exam Paper View */}
          {surfaceMode === 'exam_paper' && paper && !lockedRequired && (
            <>
              <button
                type="button"
                onClick={() => setSolutionMode((s) => !s)}
                className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  solutionMode
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : readerDarkMode
                      ? 'border-white/15 bg-white/5 text-emerald-300'
                      : 'border-emerald-400 bg-emerald-50 text-emerald-800'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{solutionMode ? 'Solutions: ON' : 'Solutions: OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaperLang((l) => (l === 'en' ? 'hi' : 'en'))}
                className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  readerDarkMode
                    ? 'border-white/15 bg-white/5 text-amber-300'
                    : 'border-slate-300 bg-slate-100 text-slate-900'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{paperLang === 'hi' ? 'हिन्दी' : 'EN'}</span>
              </button>
            </>
          )}

          {/* Convert PDF into Mock Test Button */}
          {paper && onConvertToMock && !lockedRequired && !errorMsg && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onClose();
                onConvertToMock(paper);
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-sm"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="hidden md:inline">Convert PDF into Mock Test</span>
              <span className="md:hidden">Mock Test</span>
            </button>
          )}

          {/* Paper Q&A Quick Jump */}
          {paper && onOpenQaSheet && !lockedRequired && !errorMsg && surfaceMode === 'pdf' && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onClose();
                onOpenQaSheet(paper);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                readerDarkMode
                  ? 'border-[#60A5FA]/45 bg-[#2563EB]/20 text-[#93C5FD]'
                  : 'border-white/30 bg-white/15 text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Bilingual Q&amp;A</span>
            </button>
          )}

          {/* Scanned PDF HD OCR Button */}
          {numPages > 0 && surfaceMode === 'pdf' && !lockedRequired && (
            <button
              type="button"
              disabled={ocrBusy}
              onClick={() => void handleRunOcrCurrentPage()}
              title="Extract Hindi + English text from scanned PDF page using HD OCR"
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                readerDarkMode
                  ? 'border-sky-400/35 bg-sky-500/15 text-sky-300'
                  : 'border-sky-300 bg-sky-50 text-sky-800'
              }`}
            >
              {ocrBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanText className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">{ocrBusy ? 'OCR...' : 'OCR Page'}</span>
            </button>
          )}

          {/* Fit Mode Toggle */}
          {numPages > 0 && surfaceMode === 'pdf' && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setFitMode((m) => (m === 'width' ? 'page' : 'width'));
                setZoom(1.0);
              }}
              title="Toggle Fit to Width / Fit to Page"
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                readerDarkMode
                  ? 'border-white/15 bg-white/5 text-slate-200 hover:border-[#60A5FA]/50'
                  : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <Scan className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{fitMode === 'width' ? 'Fit Width' : 'Fit Page'}</span>
            </button>
          )}

          {/* Zoom Controls (50% - 300%) */}
          {numPages > 0 && (
            <div
              className={`flex items-center gap-0.5 rounded-lg border px-1 py-0.5 ${
                readerDarkMode ? 'border-white/15 bg-white/5' : 'border-slate-300 bg-slate-100'
              }`}
            >
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1.5 rounded hover:opacity-80 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono-num font-bold px-1 min-w-[40px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1.5 rounded hover:opacity-80 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Search Toggle */}
          {numPages > 0 && !lockedRequired && (
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search inside PDF"
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                searchOpen
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : readerDarkMode
                    ? 'border-white/15 bg-white/5 text-slate-200'
                    : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Find</span>
            </button>
          )}

          {/* Page Bookmark Toggle & Drawer */}
          {!isAdminPreview && numPages > 0 && !lockedRequired && (
            <div className="flex items-center">
              <button
                type="button"
                disabled={bookmarkBusy}
                onClick={() => void handleTogglePageBookmark()}
                aria-label="Bookmark current page"
                className={`min-h-[34px] px-2.5 rounded-l-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  isCurrentPageBookmarked
                    ? 'border-amber-400 bg-amber-400/20 text-amber-400'
                    : readerDarkMode
                      ? 'border-white/15 bg-white/5 text-neutral-200'
                      : 'border-slate-300 bg-slate-100 text-slate-800'
                }`}
              >
                {isCurrentPageBookmarked ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline font-mono-num">
                  {bookmarkedPages.length > 0 ? bookmarkedPages.length : 'Mark'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBookmarksDrawerOpen((v) => !v)}
                aria-label="View page bookmarks"
                className={`min-h-[34px] px-1.5 rounded-r-lg border-y border-r cursor-pointer ${
                  readerDarkMode
                    ? 'border-white/15 bg-white/5 text-neutral-300'
                    : 'border-slate-300 bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Save Paper / Book In-App */}
          {!isAdminPreview && !lockedRequired && onToggleSave && (
            <button
              type="button"
              disabled={savingItem}
              onClick={() => {
                playSoundEffect('click');
                onToggleSave();
              }}
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                isSaved
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                  : readerDarkMode
                    ? 'border-white/15 bg-white/5 text-neutral-200'
                    : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          )}

          {/* Download PDF */}
          {!isAdminPreview && !lockedRequired && activeId && (
            <button
              type="button"
              disabled={downloadPct !== null}
              onClick={() => void handleDownloadCurrentPdf()}
              title="Download high-resolution PDF to your device"
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                downloadDoneMsg
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                  : readerDarkMode
                    ? 'border-[#60A5FA]/45 bg-[#2563EB]/20 text-[#93C5FD]'
                    : 'border-white/30 bg-white text-[#1D4ED8]'
              }`}
            >
              {downloadPct !== null ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline font-mono-num">
                {downloadPct !== null
                  ? `${downloadPct}%`
                  : downloadDoneMsg || 'Download'}
              </span>
            </button>
          )}

          {/* Reader Dark/Light Mode */}
          <button
            type="button"
            onClick={() => {
              playSoundEffect('click');
              setReaderDarkMode((d) => !d);
            }}
            aria-label="Toggle reader dark or light mode"
            className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${
              readerDarkMode
                ? 'border-white/15 bg-white/5 text-[#60A5FA]'
                : 'border-slate-300 bg-slate-100 text-slate-800'
            }`}
          >
            {readerDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Toggle fullscreen reading"
            className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${
              readerDarkMode
                ? 'border-white/15 bg-white/5 text-neutral-200'
                : 'border-slate-300 bg-slate-100 text-slate-800'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close Reader */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF Reader"
            className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${
              readerDarkMode
                ? 'border-white/15 bg-white/5 hover:bg-rose-500/20 text-white'
                : 'border-slate-300 bg-slate-100 hover:bg-rose-100 text-slate-900'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Expandable In-PDF Search Bar */}
      {searchOpen && numPages > 0 && (
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
            readerDarkMode ? 'bg-[#16181F] border-white/10' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runPdfSearch(searchQuery);
            }}
            className="flex items-center gap-2 flex-1 min-w-[240px]"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search keyword, theorem, article or question number..."
              autoFocus
              className={`flex-1 min-h-[34px] px-3 rounded-lg border text-xs focus:outline-none focus:border-[#2563EB] ${
                readerDarkMode
                  ? 'bg-[#0B1120] border-white/15 text-white'
                  : 'bg-white border-slate-300 text-slate-900'
              }`}
            />
            <button
              type="submit"
              disabled={searchingPdf || !searchQuery.trim()}
              className="min-h-[34px] px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {searchingPdf ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchMatches.length > 0 ? (
            <div className="flex items-center gap-2 font-mono-num">
              <span className="text-emerald-400 font-bold">
                {activeMatchIdx + 1} / {searchMatches.length} (Page {searchMatches[activeMatchIdx]?.page})
              </span>
              <button
                type="button"
                onClick={() => {
                  const prevIdx = (activeMatchIdx - 1 + searchMatches.length) % searchMatches.length;
                  setActiveMatchIdx(prevIdx);
                  jumpToPage(searchMatches[prevIdx].page, true);
                }}
                className="p-1.5 rounded border border-white/15 cursor-pointer"
                aria-label="Previous search match"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (activeMatchIdx + 1) % searchMatches.length;
                  setActiveMatchIdx(nextIdx);
                  jumpToPage(searchMatches[nextIdx].page, true);
                }}
                className="p-1.5 rounded border border-white/15 cursor-pointer"
                aria-label="Next search match"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : searchQuery.trim() && !searchingPdf ? (
            <span className="text-amber-400">No text matches found inside this PDF.</span>
          ) : null}

          {searchMatches[activeMatchIdx] && (
            <div
              className={`w-full text-[11px] px-2.5 py-1.5 rounded-lg border truncate ${
                readerDarkMode
                  ? 'bg-[#0B1120] border-white/10 text-slate-300'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              Match snippet (p.{searchMatches[activeMatchIdx].page}): {searchMatches[activeMatchIdx].snippet}
            </div>
          )}
        </div>
      )}

      {/* Expandable Bookmarks Bar */}
      {bookmarksDrawerOpen && !isAdminPreview && (
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center gap-2 text-xs shrink-0 ${
            readerDarkMode ? 'bg-[#16181F] border-white/10' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <span className="font-bold text-amber-400">Page Bookmarks:</span>
          {bookmarkedPages.length === 0 ? (
            <span className="opacity-70">No pages bookmarked yet. Click Bookmark on any page.</span>
          ) : (
            bookmarkedPages.map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => {
                  jumpToPage(pg, true);
                  setBookmarksDrawerOpen(false);
                }}
                className={`px-2.5 py-1 rounded-lg border font-mono-num font-bold cursor-pointer ${
                  currentPage === pg
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : readerDarkMode
                      ? 'border-white/15 bg-white/5 text-white hover:border-[#60A5FA]/60'
                      : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                Page {pg}
              </button>
            ))
          )}
        </div>
      )}

      {/* Main Continuous Multi-Page Scroll Viewport */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`flex-1 overflow-auto p-3 sm:p-6 flex flex-col items-center justify-start gap-4 relative touch-pan-y ${
          readerDarkMode ? 'bg-[#0E0F13]' : 'bg-[#DFE3EA]'
        }`}
      >
        {loading ? (
          <div className="my-auto flex flex-col items-center gap-3 text-center max-w-xs">
            <div className="w-10 h-10 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-semibold">
                {pickLang(lang, {
                  en: 'Loading high-resolution PDF pages...',
                  hi: 'हाई-रिज़ॉल्यूशन PDF पेज लोड हो रहे हैं...',
                  bn: 'উচ্চ-রেজোলিউশন PDF পৃষ্ঠা লোড হচ্ছে...',
                  ta: 'உயர் தெளிவு PDF பக்கங்கள் ஏற்றப்படுகின்றன...',
                })}
              </p>
              <p className="text-[11px] font-mono-num text-[#2563EB] font-bold">{loadProgressPct}%</p>
            </div>
          </div>
        ) : lockedRequired ? (
          <div className="my-auto max-w-md w-full p-6 sm:p-7 rounded-2xl bg-[#11192E] border border-[#2563EB]/45 text-white text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#2563EB]/20 border border-[#60A5FA]/50 text-[#60A5FA] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold">
                {pickLang(lang, {
                  en: 'Premium Subscription Required',
                  hi: 'प्रीमियम सदस्यता आवश्यक है',
                  bn: 'প্রিমিয়াম মেম্বারশিপ প্রয়োজন',
                  ta: 'பிரீமியம் சந்தா தேவை',
                })}
              </h3>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{errorMsg}</p>
            </div>
            {onUpgradeToPremium && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onUpgradeToPremium();
                }}
                className="er-btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Unlock All PYQs &amp; Books</span>
              </button>
            )}
          </div>
        ) : errorMsg ? (
          <div className="my-auto max-w-md w-full p-6 rounded-2xl bg-[#14161D] border border-rose-500/40 text-white text-center space-y-4">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-sm font-semibold text-rose-300">{errorMsg}</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Load</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 rounded-xl bg-white/10 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          /* Exam Paper Visual Design Mode: Dark Blue Questions, Black Options, Red Instructions, Green Solution Mode */
          surfaceMode === 'exam_paper' ? (
            <div
              style={{
                maxWidth: `${Math.min(1040, Math.round(780 * Math.max(0.8, Math.min(1.5, zoom))))}px`,
              }}
              className="w-full space-y-5 rounded-2xl border border-slate-300 bg-[#FCFDFE] p-5 sm:p-8 text-slate-900 shadow-2xl"
            >
              {/* Header & Important Instructions in RED */}
              <div className="border-b-2 border-indigo-900/20 pb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-widest text-indigo-800">
                      {paper?.examName || 'COMPLETE EXAMINATION PAPER'} · {paper?.year}
                      {paper?.examDate ? ` · ${paper.examDate}` : ''}
                      {paper?.shift ? ` · ${paper.shift}` : ''}
                    </p>
                    <h3 className="text-lg sm:text-xl font-black text-slate-950">{activeTitle}</h3>
                    {paper?.sectionsSummary && (
                      <p className="text-xs font-semibold text-slate-600 mt-0.5">
                        Sections: {paper.sectionsSummary}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-teal-50 border border-teal-300 px-3 py-1 font-mono-num text-xs font-bold text-teal-800">
                      Total: {examQuestions.length} · Attempted: {Math.min(examQuestions.length, paper?.attemptedQuestions ?? 0)} · Remaining: {Math.max(0, examQuestions.length - Math.min(examQuestions.length, paper?.attemptedQuestions ?? 0))} · {paperLang === 'hi' ? 'हिन्दी माध्यम' : 'English'}
                    </span>
                    {paper && paper.completenessStatus !== 'complete' && (
                      <span className="rounded-lg bg-amber-100 border border-amber-400 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-900">
                        Incomplete ({examQuestions.length}/{paper.expectedQuestions || examQuestions.length} Qs)
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-red-300 bg-red-50/90 p-3.5">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#DC2626]">
                    {paperLang === 'hi' ? 'महत्वपूर्ण निर्देश (Important Instructions):' : 'IMPORTANT INSTRUCTIONS:'}
                  </p>
                  <ul className="mt-1.5 list-disc pl-5 text-xs font-semibold text-[#B91C1C] space-y-0.5">
                    <li>
                      {paperLang === 'hi'
                        ? 'सभी प्रश्न अनिवार्य हैं। प्रत्येक सही उत्तर के लिए पूर्ण अंक तथा गलत उत्तर के लिए नकारात्मक अंक लागू हैं।'
                        : 'All questions are compulsory. Verify numerical calculations and units carefully before marking your option.'}
                    </li>
                    <li>
                      {paperLang === 'hi'
                        ? 'उत्तर एवं चरणबद्ध व्याख्या देखने के लिए ऊपर "Solutions: ON" बटन दबाएँ।'
                        : 'Toggle "Solutions: ON" above to highlight verified answers & step-by-step solutions in green.'}
                    </li>
                  </ul>
                </div>
              </div>

              {examQuestionsLoading ? (
                <div className="py-12 flex flex-col items-center gap-2 text-indigo-900">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <p className="text-xs font-bold">Rendering crisp bilingual Exam Paper view...</p>
                </div>
              ) : examQuestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-600">
                  Structured questions are not attached for this PDF. Switch back to PDF Pages view or run OCR Page.
                </div>
              ) : (
                <div className="space-y-6">
                  {examQuestions.map((q, idx) => {
                    const qText = paperLang === 'hi' ? q.questionHi || q.questionEn : q.questionEn;
                    const opts = paperLang === 'hi' && q.optionsHi?.length === 4 ? q.optionsHi : q.optionsEn;
                    const exp = paperLang === 'hi' ? q.explanationHi || q.explanationEn : q.explanationEn;
                    return (
                      <article
                        key={q.id || idx}
                        className="border-b border-slate-200 pb-5 last:border-b-0 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-teal-700 px-2 py-0.5 font-mono-num text-xs font-extrabold text-white">
                            Q.{q.questionNo || idx + 1}
                          </span>
                          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#3730A3]">
                            {q.subject} · {q.topic}
                          </span>
                        </div>

                        {/* Complete Multi-line Highlighted Question Block */}
                        <div className="rounded-xl border-l-4 border-[#1D4ED8] bg-[#EFF6FF] px-4 py-3 shadow-xs">
                          <p className="text-[15px] sm:text-base font-bold leading-relaxed text-[#0F2D7A] whitespace-pre-line">
                            {qText}
                          </p>
                        </div>

                        {/* Options: Crisp Black with Clear Spacing */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                          {opts.map((opt, oIdx) => {
                            const isCorrect = solutionMode && oIdx === q.correctIndex;
                            return (
                              <div
                                key={oIdx}
                                className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
                                  isCorrect
                                    ? 'border-[#15803D] bg-emerald-50 text-[#15803D]'
                                    : 'border-slate-200 bg-white text-[#0A0A0A]'
                                }`}
                              >
                                <span className="font-mono-num font-extrabold mr-1.5">
                                  ({['A', 'B', 'C', 'D'][oIdx]})
                                </span>
                                {opt}
                                {isCorrect && (
                                  <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#15803D]">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Solution Mode Explanation: Green */}
                        {solutionMode && (
                          <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 text-xs font-semibold text-[#15803D] space-y-1">
                            <p className="font-extrabold">
                              Correct Option: ({['A', 'B', 'C', 'D'][q.correctIndex] || 'A'})
                            </p>
                            <p className="leading-relaxed">{exp}</p>
                            {q.mathStepsEn && (
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-emerald-900">
                                {paperLang === 'hi' ? q.mathStepsHi || q.mathStepsEn : q.mathStepsEn}
                              </pre>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => {
              const pageBookmarked = bookmarkedPages.includes(pageNum);
              return (
                <div
                  key={pageNum}
                  data-page={pageNum}
                  ref={(el) => {
                    pageContainerRefs.current[pageNum] = el;
                  }}
                  style={{
                    width: `${displayPageDims.width}px`,
                    minHeight: `${displayPageDims.height}px`,
                  }}
                  className={`relative shrink-0 rounded-lg overflow-hidden border shadow-[0_14px_40px_rgba(0,0,0,0.35)] ${
                    readerDarkMode ? 'border-white/15 bg-[#1B1D24]' : 'border-slate-300 bg-white'
                  }`}
                >
                  <canvas
                    ref={(el) => {
                      canvasRefs.current[pageNum] = el;
                    }}
                    style={
                      readerDarkMode
                        ? { filter: 'invert(0.89) hue-rotate(180deg) contrast(1.04)' }
                        : undefined
                    }
                    className="block pointer-events-none select-none"
                  />

                  {/* Subtle In-Page Index & Bookmark Indicator */}
                  <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5">
                    {pageBookmarked && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[10px] font-bold inline-flex items-center gap-0.5 shadow">
                        <BookmarkCheck className="w-3 h-3" />
                        <span>MARKED</span>
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] font-mono-num">
                      {pageNum}/{numPages}
                    </span>
                  </div>

                  {/* Dynamic Student Security Watermark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 overflow-hidden opacity-[0.065] flex flex-col items-center justify-around py-8"
                  >
                    {[0, 1, 2].map((wmIdx) => (
                      <div
                        key={wmIdx}
                        className="-rotate-24 text-slate-600 font-display text-xs sm:text-base font-black tracking-widest uppercase whitespace-nowrap"
                      >
                        {watermarkText}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )
        )}

        {/* Privacy Blur Curtain when tab/window loses focus */}
        {privacyBlur && !isAdminPreview && (
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[70] bg-slate-950/92 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center text-white space-y-3"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#1D4ED8]/30 border border-[#60A5FA]/50 text-[#93C5FD] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
              Protected Reader Paused
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
              ExamRatio concealed the document while this window lost focus. Click back inside the reader to resume studying safely.
            </p>
            <button
              type="button"
              onClick={() => setPrivacyBlur(false)}
              className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white cursor-pointer"
            >
              Resume Reading
            </button>
          </div>
        )}

        {/* Scanned PDF HD OCR Output Drawer */}
        {(ocrModalText || ocrError) && (
          <div className="fixed bottom-16 right-4 z-[60] max-w-lg w-[calc(100%-2rem)] rounded-2xl border border-sky-400/50 bg-white p-4 shadow-2xl dark:bg-slate-950 text-slate-900 dark:text-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-600 dark:text-sky-400">
                <ScanText className="w-4 h-4" />
                <span>HD OCR Result — Page {currentPage}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOcrModalText(null);
                  setOcrError('');
                }}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {ocrError ? (
              <p className="text-xs text-rose-500 font-medium">{ocrError}</p>
            ) : (
              <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs leading-relaxed font-sans border border-slate-200 dark:border-slate-800">
                {ocrModalText}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Bottom Reading Progress & Page Jump Bar */}
      {numPages > 0 && !lockedRequired && !errorMsg && (
        <footer
          className={`border-t shrink-0 ${
            readerDarkMode ? 'bg-[#111216] border-white/10' : 'bg-white border-slate-200'
          }`}
        >
          {/* Thin reading progress line */}
          <div className="h-1 w-full bg-black/20">
            <div
              className="h-full bg-[#2563EB] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`hidden md:inline text-[11px] ${
                readerDarkMode ? 'text-neutral-400' : 'text-slate-500'
              }`}
            >
              Smooth scroll · Pinch zoom · Progress auto-saved · Tap Download above to save offline
            </span>

            <div className="flex items-center gap-2 mx-auto md:mx-0">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => {
                  playSoundEffect('click');
                  jumpToPage(currentPage - 1);
                }}
                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer ${
                  readerDarkMode
                    ? 'border-white/15 bg-white/5 text-white'
                    : 'border-slate-300 bg-slate-100 text-slate-900'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) {
                    jumpToPage(parsed);
                  }
                }}
                className="flex items-center gap-1.5 text-xs font-mono-num"
              >
                <span className="opacity-75">Page</span>
                <input
                  type="number"
                  min={1}
                  max={numPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed) && parsed !== currentPage) {
                      jumpToPage(parsed);
                    } else {
                      setPageInput(String(currentPage));
                    }
                  }}
                  aria-label="Jump to page number"
                  className={`w-12 min-h-[30px] px-1.5 text-center rounded border font-bold ${
                    readerDarkMode
                      ? 'bg-[#0B1120] border-white/20 text-[#60A5FA]'
                      : 'bg-slate-50 border-slate-300 text-slate-900'
                  }`}
                />
                <span className="opacity-75">/ {numPages}</span>
              </form>

              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => {
                  playSoundEffect('click');
                  jumpToPage(currentPage + 1);
                }}
                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer ${
                  readerDarkMode
                    ? 'border-white/15 bg-white/5 text-white'
                    : 'border-slate-300 bg-slate-100 text-slate-900'
                }`}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
