import {
  getQuestionExplanation,
  getQuestionOptions,
  getQuestionText,
} from '../data/i18n.ts';
import { getCachedFirebaseIdToken } from '../lib/firebase.ts';
import type {
  AiChatMessage,
  AiExplainMode,
  AiQuestionContext,
  AiQuotaInfo,
  Language,
  MockBoard,
  PdfToMockConfig,
  PdfToMockDiagnostics,
  PdfToMockQuestion,
  PdfToMockQuota,
  Question,
  VinodAiProposedAction,
} from '../types/exam.ts';

const CLIENT_ID_STORAGE_KEY = 'examratio_client_id_v1';

export class AiApiError extends Error {
  status: number;
  code?: string;
  quota?: AiQuotaInfo;

  constructor(message: string, status: number, code?: string, quota?: AiQuotaInfo) {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
    this.code = code;
    this.quota = quota;
  }
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `er_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'er_session_guest';
  }
}

function buildAuthHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-ExamRatio-Client': getOrCreateClientId(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const fbToken = getCachedFirebaseIdToken();
  if (fbToken) {
    headers['X-Firebase-Id-Token'] = fbToken;
  }
  return headers;
}

export function buildQuestionContext(
  q: Question,
  lang: Language,
  selectedIndex?: number | null
): AiQuestionContext {
  return {
    questionId: q.id,
    subject: q.subject,
    topic: q.topic,
    examName: q.examName || undefined,
    examYear: q.examYear > 0 ? q.examYear : undefined,
    questionText: getQuestionText(q, lang),
    options: getQuestionOptions(q, lang),
    correctIndex: q.correctIndex,
    selectedIndex: selectedIndex ?? null,
    existingExplanation: getQuestionExplanation(q, lang),
  };
}

export async function fetchAiStatus(
  token?: string | null
): Promise<{ quota: AiQuotaInfo; modelConfigured: boolean }> {
  const res = await fetch('/api/ai/status', {
    headers: buildAuthHeaders(token),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new AiApiError(data?.error || 'Failed to load AI status.', res.status, data?.code);
  }
  return data as { quota: AiQuotaInfo; modelConfigured: boolean };
}

export async function updateMembershipPlan(
  plan: 'free' | 'premium',
  token?: string | null
): Promise<{ isPremium: boolean; quota: AiQuotaInfo }> {
  const res = await fetch('/api/membership/plan', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({ plan }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new AiApiError(data?.error || 'Failed to update membership plan.', res.status, data?.code);
  }
  return data as { isPremium: boolean; quota: AiQuotaInfo };
}

export interface StreamAiCallbacks {
  onChunk: (delta: string) => void;
  onDone?: (quota: AiQuotaInfo) => void;
}

function serializeMessagesForAi(messages: AiChatMessage[], mode: AiExplainMode) {
  // Keep only the last 8 turns, max 1 recent image, and deduplicate questionContext
  const sliced = messages.slice(-8);
  let imageBudget = 1;
  const seenQuestionIds = new Set<string>();

  return [...sliced]
    .reverse()
    .map((m) => {
      let imageDataUrl: string | undefined;
      if (m.imageDataUrl && imageBudget > 0) {
        imageDataUrl = m.imageDataUrl;
        imageBudget--;
      }

      let questionContext = m.questionContext;
      if (questionContext) {
        if (questionContext.questionId && seenQuestionIds.has(questionContext.questionId)) {
          questionContext = undefined;
        } else {
          if (questionContext.questionId) {
            seenQuestionIds.add(questionContext.questionId);
          }
          if (mode !== 'detailed' && questionContext.existingExplanation) {
            const { existingExplanation: _omitExp, ...compactCtx } = questionContext;
            questionContext = compactCtx;
          }
        }
      }

      return {
        role: m.role,
        text: m.text,
        imageDataUrl,
        questionContext,
      };
    })
    .reverse();
}

export async function streamAiExplanation(
  params: {
    messages: AiChatMessage[];
    mode: AiExplainMode;
    lang: Language;
    preferHinglish: boolean;
  },
  callbacks: StreamAiCallbacks,
  token?: string | null,
  signal?: AbortSignal
): Promise<{ reply: string; quota: AiQuotaInfo | null }> {
  const serialized = serializeMessagesForAi(params.messages, params.mode);

  const res = await fetch('/api/ai/explain-stream', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    signal,
    body: JSON.stringify({
      messages: serialized,
      mode: params.mode,
      lang: params.lang,
      preferHinglish: params.preferHinglish,
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Unable to reach VEDA AI.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
      data?.quota as AiQuotaInfo | undefined
    );
  }

  if (!res.body) {
    throw new AiApiError('Streaming not supported by browser response.', 500, 'STREAM_UNSUPPORTED');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullReply = '';
  let finalQuota: AiQuotaInfo | null = null;

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;
      const evt = JSON.parse(rawJson) as {
        type: 'status' | 'chunk' | 'done' | 'error';
        phase?: string;
        text?: string;
        quota?: AiQuotaInfo;
        error?: string;
        code?: string;
      };
      if (evt.type === 'status') {
        continue;
      } else if (evt.type === 'chunk' && typeof evt.text === 'string' && evt.text.length > 0) {
        fullReply += evt.text;
        callbacks.onChunk(evt.text);
      } else if (evt.type === 'done') {
        if (evt.quota) {
          finalQuota = evt.quota;
          callbacks.onDone?.(evt.quota);
        }
      } else if (evt.type === 'error') {
        throw new AiApiError(
          evt.error || 'VEDA AI encountered an error while generating.',
          500,
          evt.code,
          evt.quota
        );
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let splitIdx = buffer.indexOf('\n\n');
    while (splitIdx !== -1) {
      const frame = buffer.slice(0, splitIdx);
      buffer = buffer.slice(splitIdx + 2);
      if (frame.trim()) {
        processFrame(frame);
      }
      splitIdx = buffer.indexOf('\n\n');
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    processFrame(buffer);
  }

  return { reply: fullReply, quota: finalQuota };
}

export async function requestAiExplanation(
  params: {
    messages: AiChatMessage[];
    mode: AiExplainMode;
    lang: Language;
    preferHinglish: boolean;
  },
  token?: string | null
): Promise<{ reply: string; quota: AiQuotaInfo }> {
  const serialized = serializeMessagesForAi(params.messages, params.mode);

  const res = await fetch('/api/ai/explain', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify({
      messages: serialized,
      mode: params.mode,
      lang: params.lang,
      preferHinglish: params.preferHinglish,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Unable to reach VEDA AI.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined,
      data?.quota as AiQuotaInfo | undefined
    );
  }

  return data as { reply: string; quota: AiQuotaInfo };
}

// ===================== VEDA AI ADMIN MODE (STREAMING + EXECUTION) =====================

export async function streamVedaAdminChat(
  params: {
    prompt: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
  },
  callbacks: {
    onChunk: (delta: string) => void;
    onDone?: (result: {
      actionId: string;
      proposedAction: VinodAiProposedAction | null;
      reply: string;
    }) => void;
  },
  adminToken: string,
  signal?: AbortSignal
): Promise<{ actionId: string; proposedAction: VinodAiProposedAction | null; reply: string }> {
  const res = await fetch('/api/ai/admin-stream', {
    method: 'POST',
    headers: buildAuthHeaders(adminToken),
    signal,
    body: JSON.stringify({
      prompt: params.prompt,
      history: params.history.slice(-6),
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Unable to reach Veda AI Admin Mode.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }

  if (!res.body) {
    throw new AiApiError('Streaming not supported by browser response.', 500, 'STREAM_UNSUPPORTED');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullReply = '';
  let finalResult: {
    actionId: string;
    proposedAction: VinodAiProposedAction | null;
    reply: string;
  } = { actionId: '', proposedAction: null, reply: '' };

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;
      const evt = JSON.parse(rawJson) as {
        type: 'status' | 'chunk' | 'done' | 'error';
        phase?: string;
        text?: string;
        actionId?: string;
        proposedAction?: VinodAiProposedAction | null;
        reply?: string;
        error?: string;
      };
      if (evt.type === 'status') {
        continue;
      } else if (evt.type === 'chunk' && typeof evt.text === 'string' && evt.text.length > 0) {
        fullReply += evt.text;
        callbacks.onChunk(evt.text);
      } else if (evt.type === 'done') {
        finalResult = {
          actionId: evt.actionId || '',
          proposedAction: evt.proposedAction ?? null,
          reply: evt.reply || fullReply,
        };
        callbacks.onDone?.(finalResult);
      } else if (evt.type === 'error') {
        throw new AiApiError(evt.error || 'Veda AI Admin Mode failed to generate.', 500);
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let splitIdx = buffer.indexOf('\n\n');
    while (splitIdx !== -1) {
      const frame = buffer.slice(0, splitIdx);
      buffer = buffer.slice(splitIdx + 2);
      if (frame.trim()) {
        processFrame(frame);
      }
      splitIdx = buffer.indexOf('\n\n');
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    processFrame(buffer);
  }

  if (!finalResult.reply) {
    finalResult.reply = fullReply;
  }
  return finalResult;
}

export async function executeVedaAdminAction(
  params: {
    actionId?: string;
    confirmed: boolean;
    proposedAction?: VinodAiProposedAction;
  },
  adminToken: string
): Promise<{ ok: boolean; message: string; rollbackSnapshotId?: string }> {
  const res = await fetch('/api/ai/admin-execute', {
    method: 'POST',
    headers: buildAuthHeaders(adminToken),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Failed to execute Veda AI Admin command.',
      res.status
    );
  }
  return data as { ok: boolean; message: string; rollbackSnapshotId?: string };
}

export async function rollbackVedaAdminAction(
  actionId: string,
  adminToken: string
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`/api/admin/vinod-ai/rollback/${encodeURIComponent(actionId)}`, {
    method: 'POST',
    headers: buildAuthHeaders(adminToken),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Failed to roll back action.',
      res.status
    );
  }
  return data as { ok: boolean; message: string };
}

// ===================== PDF-TO-MOCK CONVERTER & HD OCR API =====================

export async function fetchPdfToMockQuota(token?: string | null): Promise<PdfToMockQuota> {
  const res = await fetch('/api/pdf-to-mock/quota', {
    headers: buildAuthHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(data?.error || 'Unable to load PDF-to-Mock quota.', res.status);
  }
  return data as PdfToMockQuota;
}

export async function convertPyqPdfToMock(
  paperId: string,
  token?: string | null
): Promise<{
  sourceType: 'pyq_pdf';
  paperId: string;
  title: string;
  examCode: string;
  board: MockBoard;
  suggestedDurationMinutes: number;
  questions: PdfToMockQuestion[];
}> {
  const res = await fetch(`/api/pyq-pdfs/${encodeURIComponent(paperId)}/convert-mock`, {
    method: 'POST',
    headers: buildAuthHeaders(token),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Unable to extract mock test from this PYQ PDF.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }
  return data as {
    sourceType: 'pyq_pdf';
    paperId: string;
    title: string;
    examCode: string;
    board: MockBoard;
    suggestedDurationMinutes: number;
    questions: PdfToMockQuestion[];
  };
}

export async function publishPyqMockToArena(
  paperId: string,
  payload: {
    title: string;
    durationMinutes: number;
    marksPerCorrect: number;
    negativeMarks: number;
    questions: PdfToMockQuestion[];
  },
  adminToken: string
): Promise<{ ok: boolean; managedPaperId: string; title: string; questionCount: number }> {
  const res = await fetch(`/api/admin/pyq-pdfs/${encodeURIComponent(paperId)}/publish-mock`, {
    method: 'POST',
    headers: buildAuthHeaders(adminToken),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Failed to publish mock test.',
      res.status
    );
  }
  return data as { ok: boolean; managedPaperId: string; title: string; questionCount: number };
}

export async function extractUploadedPdfToMock(
  payload: {
    fileName: string;
    pdfBase64?: string;
    extractedText?: string;
    pageImages?: string[];
    pagesProcessed?: number;
  },
  token?: string | null
): Promise<{
  fileName: string;
  pdfPageCount: number;
  methodUsed: 'gemini_ai' | 'ocr_vision' | 'parser_fallback';
  quota: PdfToMockQuota;
  diagnostics?: PdfToMockDiagnostics;
  questions: PdfToMockQuestion[];
}> {
  const res = await fetch('/api/pdf-to-mock/extract', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Failed to extract questions from PDF.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }
  return data as {
    fileName: string;
    pdfPageCount: number;
    methodUsed: 'gemini_ai' | 'ocr_vision' | 'parser_fallback';
    quota: PdfToMockQuota;
    diagnostics?: PdfToMockDiagnostics;
    questions: PdfToMockQuestion[];
  };
}

export async function startUserPdfMock(
  payload: {
    config: Partial<PdfToMockConfig>;
    questions: PdfToMockQuestion[];
  },
  token?: string | null
): Promise<{
  ok: boolean;
  conversionId: string;
  quota: PdfToMockQuota;
  testPayload: {
    title: string;
    examCode: string;
    board: MockBoard;
    durationMinutes: number;
    marksPerCorrect: number;
    negativeMarks: number;
    language: Language;
    paperType: 'pdf_mock';
    originTag: 'pyq';
    pool: Question[];
  };
}> {
  const res = await fetch('/api/pdf-to-mock/start', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'Failed to create PDF mock test.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }
  return data as {
    ok: boolean;
    conversionId: string;
    quota: PdfToMockQuota;
    testPayload: {
      title: string;
      examCode: string;
      board: MockBoard;
      durationMinutes: number;
      marksPerCorrect: number;
      negativeMarks: number;
      language: Language;
      paperType: 'pdf_mock';
      originTag: 'pyq';
      pool: Question[];
    };
  };
}

export async function ocrPdfPage(
  payload: {
    imageDataUrl: string;
    pageNumber?: number;
    paperTitle?: string;
  },
  token?: string | null
): Promise<{ ok: boolean; ocrText: string }> {
  const res = await fetch('/api/pdf/ocr', {
    method: 'POST',
    headers: buildAuthHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AiApiError(
      typeof data?.error === 'string' ? data.error : 'OCR processing failed.',
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }
  return data as { ok: boolean; ocrText: string };
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not read the selected photo.'));
      image.src = objectUrl;
    });

    const maxDim = 1280;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      throw new Error('Invalid image dimensions.');
    }

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to process image in this browser.');
    }

    // White background ensures transparent PNGs stay readable for math/text OCR
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('Failed to encode photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

