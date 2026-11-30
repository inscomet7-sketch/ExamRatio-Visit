import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Edit3,
  FileText,
  Languages,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Language,
  PdfToMockConfig,
  PdfToMockDiagnostics,
  PdfToMockQuestion,
  PdfToMockQuota,
  PyqPdfPaper,
  Question,
  SubjectKey,
} from '../types/exam.ts';
import {
  AiApiError,
  convertPyqPdfToMock,
  extractUploadedPdfToMock,
  fetchPdfToMockQuota,
  publishPyqMockToArena,
  startUserPdfMock,
} from '../utils/aiClient.ts';
import type { MockLaunchRequest } from './HomeDashboard.tsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfToMockModalProps {
  open: boolean;
  mode: 'pyq_pdf' | 'user_upload';
  initialPaper?: PyqPdfPaper | null;
  studentToken: string | null;
  adminToken?: string | null;
  defaultLanguage: Language;
  onClose: () => void;
  onStartMockTest: (req: Omit<MockLaunchRequest, 'nonce'>) => void;
  onOpenSubscription: () => void;
  onPublishedToArena?: (message: string) => void;
}

const SUBJECT_OPTIONS: Array<{ value: SubjectKey; label: string }> = [
  { value: 'maths', label: 'Mathematics' },
  { value: 'reasoning', label: 'Reasoning' },
  { value: 'gk', label: 'General Awareness' },
  { value: 'science', label: 'General Science' },
  { value: 'english', label: 'English / Hindi' },
];

export function PdfToMockModal({
  open,
  mode,
  initialPaper = null,
  studentToken,
  adminToken = null,
  defaultLanguage,
  onClose,
  onStartMockTest,
  onOpenSubscription,
  onPublishedToArena,
}: PdfToMockModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [methodUsed, setMethodUsed] = useState<string | null>(null);

  const [quota, setQuota] = useState<PdfToMockQuota | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedPageCount, setUploadedPageCount] = useState(0);
  const [extractProgress, setExtractProgress] = useState<{ label: string; pct: number } | null>(null);
  const [diagnostics, setDiagnostics] = useState<PdfToMockDiagnostics | null>(null);

  const [questions, setQuestions] = useState<PdfToMockQuestion[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);

  const [config, setConfig] = useState<PdfToMockConfig>({
    title: 'PDF Mock Test',
    examCode: 'pdf_custom_mock',
    board: 'ssc',
    durationMinutes: 30,
    marksPerCorrect: 2,
    negativeMarks: 0.5,
    questionCount: 20,
    language: defaultLanguage,
    order: 'original',
  });

  useEffect(() => {
    if (!open) return;
    setError('');
    setNotice('');
    setEditingIdx(null);

    if (mode === 'user_upload') {
      fetchPdfToMockQuota(studentToken)
        .then((q) => setQuota(q))
        .catch(() => setQuota(null));
      setQuestions([]);
      setUploadedFileName('');
      setUploadedPageCount(0);
      setExtractProgress(null);
      setDiagnostics(null);
      setMethodUsed(null);
      setConfig({
        title: 'My Uploaded PDF Mock Test',
        examCode: 'pdf_custom_mock',
        board: 'ssc',
        durationMinutes: 30,
        marksPerCorrect: 2,
        negativeMarks: 0.5,
        questionCount: 20,
        language: defaultLanguage,
        order: 'original',
      });
    } else if (mode === 'pyq_pdf' && initialPaper) {
      setLoading(true);
      convertPyqPdfToMock(initialPaper.id, studentToken)
        .then((res) => {
          setQuestions(res.questions);
          setMethodUsed('pyq_structured');
          setConfig({
            title: res.title,
            examCode: res.examCode,
            board: res.board,
            durationMinutes: res.suggestedDurationMinutes || Math.max(15, res.questions.length),
            marksPerCorrect: res.board === 'railway' ? 1 : 2,
            negativeMarks: res.board === 'railway' ? 0.33 : 0.5,
            questionCount: res.questions.length,
            language: defaultLanguage,
            order: 'original',
          });
        })
        .catch((err) => {
          if (err instanceof AiApiError && err.code === 'PREMIUM_REQUIRED') {
            setError(err.message);
          } else {
            setError(err instanceof Error ? err.message : 'Unable to extract PYQ paper.');
          }
        })
        .finally(() => setLoading(false));
    }
  }, [open, mode, initialPaper, studentToken, defaultLanguage]);

  const effectiveCount = useMemo(() => {
    if (questions.length === 0) return 0;
    return Math.max(1, Math.min(questions.length, Math.round(Number(config.questionCount) || questions.length)));
  }, [questions.length, config.questionCount]);

  const totalMarks = useMemo(() => {
    const val = effectiveCount * (Number(config.marksPerCorrect) || 1);
    return Math.round(val * 100) / 100;
  }, [effectiveCount, config.marksPerCorrect]);

  if (!open) return null;

  const handlePdfUpload = async (file: File) => {
    if (!file || (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf'))) {
      setError('Please select a valid .pdf question paper file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('PDF size must be 15 MB or smaller.');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');
    setDiagnostics(null);
    setUploadedFileName(file.name);
    setExtractProgress({ label: 'Opening PDF document...', pct: 8 });

    try {
      const arrayBuf = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);

      // Convert ArrayBuffer to base64 chunk-safely
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < uint8.length; i += chunkSize) {
        binary += String.fromCharCode(...uint8.subarray(i, i + chunkSize));
      }
      const pdfBase64 = btoa(binary);

      // Extract embedded text layer across ALL pages + scanned page images using pdfjs-dist
      let extractedText = '';
      const pageImages: string[] = [];
      let totalPages = 0;

      try {
        const loadingTask = pdfjsLib.getDocument({ data: uint8.slice() });
        const pdfDoc = await loadingTask.promise;
        totalPages = pdfDoc.numPages;
        setUploadedPageCount(totalPages);

        for (let p = 1; p <= totalPages; p++) {
          const pct = Math.min(62, Math.round(10 + (p / Math.max(1, totalPages)) * 52));
          setExtractProgress({
            label: `Reading page ${p} of ${totalPages}...`,
            pct,
          });
          const page = await pdfDoc.getPage(p);
          const textContent = await page.getTextContent();
          const pageStr = textContent.items
            .map((it) => ('str' in it ? String(it.str) : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (pageStr) {
            extractedText += `\n--- Page ${p} ---\n${pageStr}`;
          }
        }

        // If PDF appears scanned or sparse, render up to 8 high-res page images for Vision OCR
        if (extractedText.trim().length < Math.max(250, totalPages * 60)) {
          const ocrPages = Math.min(totalPages, 8);
          for (let p = 1; p <= ocrPages; p++) {
            setExtractProgress({
              label: `Preparing Vision OCR scan (${p}/${ocrPages})...`,
              pct: 64 + Math.round((p / ocrPages) * 12),
            });
            const page = await pdfDoc.getPage(p);
            const vp = page.getViewport({ scale: 1.55 });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
              pageImages.push(canvas.toDataURL('image/jpeg', 0.82));
            }
          }
        }
      } catch {
        // Fallback: server-side Gemini PDF extraction will handle raw base64 directly
      }

      setExtractProgress({
        label: `Detecting questions, options & answer key across ${totalPages || 'all'} pages...`,
        pct: 82,
      });

      const result = await extractUploadedPdfToMock(
        {
          fileName: file.name,
          pdfBase64,
          extractedText: extractedText.trim(),
          pageImages,
          pagesProcessed: totalPages,
        },
        studentToken
      );

      setQuota(result.quota);
      setMethodUsed(result.methodUsed);
      setQuestions(result.questions);
      setDiagnostics(result.diagnostics || null);
      if (result.pdfPageCount > 0) setUploadedPageCount(result.pdfPageCount);

      const baseTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      setConfig((prev) => ({
        ...prev,
        title: `${baseTitle || 'Uploaded PDF'} Mock Test`,
        questionCount: Math.max(1, result.questions.length),
        durationMinutes: Math.max(10, Math.round(result.questions.length * 1.2)),
      }));

      setExtractProgress({ label: 'Complete', pct: 100 });
      setNotice(
        `Extracted ${result.questions.length} MCQ${result.questions.length === 1 ? '' : 's'} cleanly (${
          result.methodUsed === 'ocr_vision'
            ? 'Vision OCR'
            : result.methodUsed === 'gemini_ai'
              ? 'AI Question Parser'
              : 'Bilingual Structured Parser'
        })${result.diagnostics?.answerKeyDetected ? ' · Answer Key matched' : ''}. Review or edit below before starting!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse uploaded PDF.');
    } finally {
      setLoading(false);
      setExtractProgress(null);
    }
  };

  const handleUpdateQuestion = (idx: number, patch: Partial<PdfToMockQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const handleUpdateOption = (idx: number, optIdx: number, val: string, isHi: boolean) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        const arr = [...(isHi ? q.optionsHi : q.optionsEn)] as [string, string, string, string];
        arr[optIdx] = val;
        return isHi ? { ...q, optionsHi: arr } : { ...q, optionsEn: arr };
      })
    );
  };

  const handleAddManualQuestion = () => {
    const newQ: PdfToMockQuestion = {
      id: `manual_${Date.now()}`,
      questionNo: questions.length + 1,
      subject: 'gk',
      topic: 'Custom PDF Question',
      questionEn: 'Enter question text here...',
      questionHi: 'यहाँ प्रश्न दर्ज करें...',
      optionsEn: ['Option A', 'Option B', 'Option C', 'Option D'],
      optionsHi: ['विकल्प A', 'विकल्प B', 'विकल्प C', 'विकल्प D'],
      correctIndex: 0,
      explanationEn: 'Verified solution.',
      explanationHi: 'सत्यापित हल।',
    };
    setQuestions((prev) => [...prev, newQ]);
    setEditingIdx(questions.length);
    setConfig((prev) => ({ ...prev, questionCount: questions.length + 1 }));
  };

  const handleDeleteQuestion = (idx: number) => {
    setQuestions((prev) => {
      const next = prev.filter((_, i) => i !== idx).map((q, i) => ({ ...q, questionNo: i + 1 }));
      setConfig((c) => ({ ...c, questionCount: Math.max(1, Math.min(c.questionCount, next.length)) }));
      return next;
    });
    if (editingIdx === idx) setEditingIdx(null);
  };

  const handleStartTest = async () => {
    if (questions.length === 0) {
      setError('Add or extract at least 1 question before starting the test.');
      return;
    }

    setError('');

    if (mode === 'user_upload') {
      setStarting(true);
      try {
        const res = await startUserPdfMock({ config, questions }, studentToken);
        setQuota(res.quota);
        onClose();
        onStartMockTest({
          mode: 'custom_pdf',
          examCode: res.testPayload.examCode,
          customTest: {
            title: res.testPayload.title,
            examCode: res.testPayload.examCode,
            board: res.testPayload.board,
            pool: res.testPayload.pool,
            durationMinutes: res.testPayload.durationMinutes,
            marksPerCorrect: res.testPayload.marksPerCorrect,
            negativeMarks: res.testPayload.negativeMarks,
            language: res.testPayload.language,
            paperType: 'pdf_mock',
            originTag: 'pyq',
          },
        });
      } catch (err) {
        if (err instanceof AiApiError && err.code === 'PREMIUM_REQUIRED') {
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to start PDF mock test.');
        }
      } finally {
        setStarting(false);
      }
      return;
    }

    // PYQ PDF -> Mock Test Mode
    let ordered = [...questions];
    if (config.order === 'random') {
      for (let i = ordered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
      }
    }
    ordered = ordered.slice(0, effectiveCount);

    const nowIso = new Date().toISOString();
    const resolvedCategory =
      initialPaper?.board === 'SSC' || /ssc/i.test(config.examCode || '')
        ? 'SSC'
        : initialPaper?.board === 'Railway' || /rrb|rpf|rail/i.test(config.examCode || '')
        ? 'Railway'
        : 'Other';
    const mappedPool: Question[] = ordered.map((q, i) => ({
      id: q.id || `pyq_mock_q_${i + 1}`,
      subject: q.subject,
      topic: q.topic || 'PYQ Paper',
      examCategory: resolvedCategory,
      examName: initialPaper?.examName || config.title,
      examYear: initialPaper?.year || 2025,
      difficulty: 'Medium',
      questionEn: q.questionEn,
      questionHi: q.questionHi || q.questionEn,
      optionsEn: q.optionsEn,
      optionsHi: q.optionsHi || q.optionsEn,
      correctIndex: q.correctIndex,
      explanationEn: q.explanationEn || 'Verified PYQ solution.',
      explanationHi: q.explanationHi || q.explanationEn || 'सत्यापित हल।',
      source: 'sample',
      questionOrigin: 'pyq',
      createdAt: nowIso,
    }));

    onClose();
    onStartMockTest({
      mode: 'custom_pdf',
      examCode: config.examCode,
      customTest: {
        title: config.title.trim() || `${initialPaper?.title || 'PYQ'} Mock Test`,
        examCode: config.examCode,
        board: config.board,
        pool: mappedPool,
        durationMinutes: Math.max(5, Math.round(Number(config.durationMinutes) || 20)),
        marksPerCorrect: Math.max(0.25, Number(config.marksPerCorrect) || 2),
        negativeMarks: Math.max(0, Number(config.negativeMarks) || 0),
        language: config.language,
        paperType: 'pdf_mock',
        originTag: 'pyq',
      },
    });
  };

  const handlePublishAdmin = async () => {
    if (!adminToken || !initialPaper || questions.length === 0) return;
    setPublishing(true);
    setError('');
    try {
      const res = await publishPyqMockToArena(
        initialPaper.id,
        {
          title: config.title.trim() || `${initialPaper.title} — Mock Test`,
          durationMinutes: config.durationMinutes,
          marksPerCorrect: config.marksPerCorrect,
          negativeMarks: config.negativeMarks,
          questions: questions.slice(0, effectiveCount),
        },
        adminToken
      );
      setNotice(`Published "${res.title}" (${res.questionCount} questions) to Exam Arena.`);
      onPublishedToArena?.(res.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish mock test.');
    } finally {
      setPublishing(false);
    }
  };

  const userFreeExhausted =
    mode === 'user_upload' && quota !== null && !quota.isPremium && quota.usedCount >= quota.freeLimit;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Convert PDF into Interactive Mock Test"
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                {mode === 'user_upload' ? 'Upload PDF → Interactive Mock Test' : 'Convert PYQ PDF into Mock Test'}
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {mode === 'user_upload'
                  ? 'Upload any Hindi or English exam PDF · Auto-detect MCQs & OCR correction'
                  : initialPaper?.title || 'Configure marks, negative marking, language & question order'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close converter"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quota Banner for User Upload Mode */}
          {mode === 'user_upload' && quota && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                userFreeExhausted
                  ? 'border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                  : 'border-emerald-500/35 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {quota.isPremium ? (
                  <>
                    <Crown className="h-4 w-4 text-amber-500" />
                    <span>Premium Active — Unlimited Custom PDF Mock Conversions unlocked</span>
                  </>
                ) : userFreeExhausted ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      Free Limit Used ({quota.usedCount}/{quota.freeLimit}). Upgrade to ExamRatio Premium to convert more uploaded PDFs.
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {quota.remainingFree} Free User-Uploaded PDF Mock Test available ({quota.usedCount}/{quota.freeLimit} used)
                    </span>
                  </>
                )}
              </div>
              {!quota.isPremium && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscription();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Unlock Unlimited
                </button>
              )}
            </div>
          )}

          {/* Upload Dropzone for user_upload mode */}
          {mode === 'user_upload' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) void handlePdfUpload(file);
              }}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 p-6 text-center transition hover:border-indigo-500 dark:border-indigo-500/30 dark:bg-indigo-950/20"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePdfUpload(file);
                  e.target.value = '';
                }}
              />
              <Upload className="mb-2 h-8 w-8 text-indigo-600 dark:text-indigo-400" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {uploadedFileName ? `Loaded: ${uploadedFileName}` : 'Drop your SSC / Railway / Exam PDF here'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Supports Hindi, English & Scanned PDFs (OCR + AI Equation Extraction, up to 15 MB)
                {uploadedPageCount > 0 ? ` · ${uploadedPageCount} pages` : ''}
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                {uploadedFileName ? 'Upload Another PDF' : 'Choose PDF File'}
              </button>
            </div>
          )}

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:bg-red-950/30 dark:text-red-300">
              <span>{error}</span>
              {userFreeExhausted && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscription();
                  }}
                  className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950"
                >
                  Upgrade to Premium
                </button>
              )}
            </div>
          )}

          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-600 dark:text-slate-300">
              <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
              <p className="text-sm font-semibold text-center">
                {extractProgress?.label ||
                  (mode === 'user_upload'
                    ? 'Extracting questions, options & equations from PDF...'
                    : 'Loading structured questions from PYQ PDF...')}
              </p>
              {extractProgress && (
                <div className="w-full max-w-xs h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                    style={{ width: `${extractProgress.pct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {!loading && diagnostics && (
            <div className="rounded-2xl border border-[#2563EB]/30 bg-blue-50/70 dark:bg-blue-950/25 p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
                  <span>
                    PDF Quality Check: {diagnostics.detectedCount} Qs · {diagnostics.pagesProcessed} pages scanned
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    diagnostics.answerKeyDetected
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {diagnostics.answerKeyDetected ? 'Answer Key Auto-Matched' : 'No Answer Key Found (Verify Answers)'}
                </span>
              </div>
              {diagnostics.missingQuestionNumbers.length > 0 && (
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-500/35 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Missing Question Numbers Detected:</strong>{' '}
                    {diagnostics.missingQuestionNumbers.slice(0, 20).map((n) => `Q${n}`).join(', ')}
                    {diagnostics.missingQuestionNumbers.length > 20
                      ? ` (+${diagnostics.missingQuestionNumbers.length - 20} more)`
                      : ''}
                    . Use &ldquo;+ Add Question&rdquo; below if needed.
                  </span>
                </div>
              )}
              {diagnostics.incompleteOptionQuestions.length > 0 && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                  Formatting check recommended on Q{diagnostics.incompleteOptionQuestions.join(', Q')} (auto-repaired options).
                </div>
              )}
              {diagnostics.warnings.length > 0 && diagnostics.missingQuestionNumbers.length === 0 && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {diagnostics.warnings.join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Test Pattern & Marking Configuration */}
          {!loading && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Mock Test Configuration
                </h3>
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  <span>Questions: {effectiveCount}</span>
                  <span>·</span>
                  <span className="font-mono-num">Total Marks: {totalMarks}</span>
                  {methodUsed && (
                    <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase dark:bg-indigo-500/20">
                      {methodUsed}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Test Title
                  </label>
                  <input
                    type="text"
                    value={config.title}
                    onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={config.durationMinutes}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, durationMinutes: Math.max(5, Math.min(240, Number(e.target.value) || 30)) }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Number of Questions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, questions.length)}
                    value={config.questionCount}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        questionCount: Math.max(1, Math.min(Math.max(1, questions.length), Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Marks / Question (+)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    max={10}
                    value={config.marksPerCorrect}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, marksPerCorrect: Math.max(0.25, Math.min(10, Number(e.target.value) || 1)) }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Negative Marking (-)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    max={5}
                    value={config.negativeMarks}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, negativeMarks: Math.max(0, Math.min(5, Number(e.target.value) || 0)) }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <Languages className="h-3 w-3" />
                    Test Language
                  </label>
                  <select
                    value={config.language}
                    onChange={(e) => setConfig((c) => ({ ...c, language: e.target.value as Language }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Question Order
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, order: 'original' }))}
                      className={`rounded-md py-1 text-[11px] font-bold transition ${
                        config.order === 'original'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      Original
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, order: 'random' }))}
                      className={`rounded-md py-1 text-[11px] font-bold transition ${
                        config.order === 'random'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      Random
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Review & Manual OCR Correction List */}
          {!loading && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Review & Correct Extracted Questions ({questions.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Fix any OCR typos, equations, options, or answer key before starting your exam.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddManualQuestion}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Question
                </button>
              </div>

              {questions.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  {mode === 'user_upload'
                    ? 'Upload a PDF above to auto-extract questions, or click "+ Add Question" to build manually.'
                    : 'No questions available in this paper.'}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {questions.map((q, idx) => {
                    const isEditing = editingIdx === idx;
                    return (
                      <div
                        key={q.id || idx}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono-num text-[11px] font-bold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                              Q{idx + 1}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {q.subject}
                            </span>
                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                              Ans: ({['A', 'B', 'C', 'D'][q.correctIndex] || 'A'})
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingIdx(isEditing ? null : idx)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              {isEditing ? 'Done' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(idx)}
                              className="rounded-lg p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                              aria-label="Remove question"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {!isEditing ? (
                          <div className="mt-2 space-y-1.5 text-xs">
                            <p className="font-semibold text-[#1E3A8A] dark:text-sky-200">{q.questionEn}</p>
                            {q.questionHi && q.questionHi !== q.questionEn && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">{q.questionHi}</p>
                            )}
                            <div className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-2">
                              {q.optionsEn.map((opt, oIdx) => (
                                <div
                                  key={oIdx}
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                                    oIdx === q.correctIndex
                                      ? 'border-emerald-500/40 bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                                      : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                                  }`}
                                >
                                  ({['A', 'B', 'C', 'D'][oIdx]}) {opt}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-500">Question (English)</label>
                                <textarea
                                  rows={2}
                                  value={q.questionEn}
                                  onChange={(e) => handleUpdateQuestion(idx, { questionEn: e.target.value })}
                                  className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-500">Question (Hindi)</label>
                                <textarea
                                  rows={2}
                                  value={q.questionHi}
                                  onChange={(e) => handleUpdateQuestion(idx, { questionHi: e.target.value })}
                                  className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {q.optionsEn.map((opt, oIdx) => (
                                <div key={oIdx} className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateQuestion(idx, { correctIndex: oIdx })}
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold transition ${
                                      q.correctIndex === oIdx
                                        ? 'bg-emerald-600 text-white'
                                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                                    }`}
                                    title="Mark as correct option"
                                  >
                                    {['A', 'B', 'C', 'D'][oIdx]}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => handleUpdateOption(idx, oIdx, e.target.value, false)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                  />
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={q.subject}
                                onChange={(e) => handleUpdateQuestion(idx, { subject: e.target.value as SubjectKey })}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              >
                                {SUBJECT_OPTIONS.map((s) => (
                                  <option key={s.value} value={s.value}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={q.explanationEn}
                                onChange={(e) => handleUpdateQuestion(idx, { explanationEn: e.target.value })}
                                placeholder="Solution / explanation..."
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {adminToken && mode === 'pyq_pdf' && initialPaper && questions.length > 0 && (
              <button
                type="button"
                disabled={publishing || loading}
                onClick={() => void handlePublishAdmin()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-60"
              >
                {publishing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Admin: Publish to Mock Arena
              </button>
            )}

            <button
              type="button"
              disabled={starting || loading || questions.length === 0 || userFreeExhausted}
              onClick={() => void handleStartTest()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
              Start Mock Test ({effectiveCount} Qs · {totalMarks} Marks)
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
