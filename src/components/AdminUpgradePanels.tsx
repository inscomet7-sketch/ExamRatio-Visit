import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookMarked,
  BookOpen,
  Bot,
  CheckCircle2,
  Crown,
  Edit3,
  Eye,
  FileText,
  History,
  Image as ImageIcon,
  ListChecks,
  Newspaper,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import type {
  BookCategory,
  BookLicenseType,
  DifficultyLevel,
  DynamicBanner,
  DynamicBannerCategory,
  ExamBoardGroup,
  ExamCategoryItem,
  Language,
  PdfQualityCheckReport,
  PremiumBook,
  PremiumNewsArticle,
  PremiumNewsCategory,
  PyqPdfPaper,
  VinodAiHistoryEntry,
  VinodAiProposedAction,
  VinodPerformanceMetrics,
} from '../types/exam.ts';
import { compressImageToDataUrl } from '../utils/aiClient.ts';
import { DynamicBannerCarousel } from './DynamicBannerCarousel.tsx';
import { InAppPdfReader } from './InAppPdfReader.tsx';
import { PaperQaSheetModal } from './PaperQaSheetModal.tsx';

export interface AdminPanelSharedProps {
  lang: Language;
  adminToken: string | null;
  adminHeaders: (json?: boolean) => Record<string, string>;
  notify: (type: 'ok' | 'err', text: string) => void;
  askConfirm: (
    title: string,
    message: string,
    confirmLabel: string,
    onConfirm: () => Promise<void>
  ) => void;
  onAppSettingsUpdated?: () => Promise<void>;
}

interface VinodChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionId?: string;
  proposedAction?: VinodAiProposedAction | null;
  executed?: boolean;
  cancelled?: boolean;
  firstChunkMs?: number;
  totalMs?: number;
  cacheHit?: boolean;
  streaming?: boolean;
}

const VINOD_STARTER_PROMPTS = [
  'App ka primary color electric blue (#38BDF8) aur tagline upgrade suggest karo',
  'RPF SI exam category add karo Railway board ke andar',
  'Latest 2025 PYQ Papers launch ke liye ek dynamic banner banao',
  'System health check karo aur user/payment/PDF status batao',
  'Free aur paid students ke liye exam reminder notification bhejo',
];

export function VinodAiAdminPanel({
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
  onAppSettingsUpdated,
}: AdminPanelSharedProps) {
  const [turns, setTurns] = useState<VinodChatTurn[]>([
    {
      id: 'vinod_welcome',
      role: 'assistant',
      text: 'Namaste boss! Main VINOD AI hoon — aapka ExamRatio Developer Assistant. Aap natural Hinglish me branding, colors, banners, exam categories, paid news, plans, PDF status, ya bug diagnosis bol sakte ho. Har badlav se pehle main aapko preview aur confirmation dikhaunga aur rollback backup rakhunga.',
    },
  ]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [history, setHistory] = useState<VinodAiHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [metrics, setMetrics] = useState<VinodPerformanceMetrics | null>(null);

  const loadHistory = useCallback(async () => {
    if (!adminToken) return;
    setLoadingHistory(true);
    try {
      const [histRes, metRes] = await Promise.all([
        fetch('/api/admin/vinod-ai/history', { headers: adminHeaders() }),
        fetch('/api/admin/vinod-ai/metrics', { headers: adminHeaders() }),
      ]);
      const data = await histRes.json().catch(() => ({}));
      if (histRes.ok && Array.isArray(data.history)) {
        setHistory(data.history);
      }
      const mData = await metRes.json().catch(() => ({}));
      if (metRes.ok && mData.metrics) {
        setMetrics(mData.metrics as VinodPerformanceMetrics);
      }
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const sendPrompt = async (textToSend?: string) => {
    const clean = (textToSend ?? prompt).trim();
    if (!clean || busy) return;
    const userTurn: VinodChatTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const streamAssistantId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextHistory = [...turns, userTurn];
    setTurns([
      ...nextHistory,
      {
        id: streamAssistantId,
        role: 'assistant',
        text: '',
        streaming: true,
      },
    ]);
    if (!textToSend) setPrompt('');
    setBusy(true);

    try {
      const res = await fetch('/api/ai/admin-stream', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          prompt: clean,
          history: nextHistory.slice(-4).map((t) => ({ role: t.role, text: t.text })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok && !contentType.includes('text/event-stream')) {
        const data = await res.json().catch(() => ({}));
        const errMsg = data?.error || 'VINOD AI stream request failed.';
        setTurns((prev) =>
          prev.map((item) =>
            item.id === streamAssistantId ? { ...item, text: errMsg, streaming: false } : item
          )
        );
        notify('err', errMsg);
        return;
      }

      if (!res.body) {
        throw new Error('Streaming response body unavailable.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          const line = evt.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as {
            type?: string;
            text?: string;
            reply?: string;
            actionId?: string;
            proposedAction?: VinodAiProposedAction | null;
            cacheHit?: boolean;
            firstChunkMs?: number;
            totalMs?: number;
            error?: string;
          };
          if (payload.type === 'chunk' && typeof payload.text === 'string') {
            setTurns((prev) =>
              prev.map((item) =>
                item.id === streamAssistantId
                  ? { ...item, text: item.text + payload.text }
                  : item
              )
            );
          } else if (payload.type === 'done') {
            setTurns((prev) =>
              prev.map((item) =>
                item.id === streamAssistantId
                  ? {
                      ...item,
                      text: String(payload.reply || item.text || 'Ready.'),
                      actionId: payload.actionId ? String(payload.actionId) : undefined,
                      proposedAction: payload.proposedAction || null,
                      executed: false,
                      firstChunkMs: payload.firstChunkMs,
                      totalMs: payload.totalMs,
                      cacheHit: Boolean(payload.cacheHit),
                      streaming: false,
                    }
                  : item
              )
            );
          } else if (payload.type === 'error') {
            const errMsg = payload.error || 'VINOD AI failed to respond.';
            setTurns((prev) =>
              prev.map((item) =>
                item.id === streamAssistantId ? { ...item, text: errMsg, streaming: false } : item
              )
            );
            notify('err', errMsg);
          }
        }
      }
      void loadHistory();
    } catch {
      setTurns((prev) =>
        prev.map((item) =>
          item.id === streamAssistantId
            ? { ...item, text: item.text || 'Unable to contact VINOD AI stream backend.', streaming: false }
            : item
        )
      );
      notify('err', 'Unable to contact VINOD AI backend.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmExecute = async (turn: VinodChatTurn) => {
    if (!turn.proposedAction || executingId) return;
    const doExecute = async () => {
      setExecutingId(turn.id);
      try {
        const res = await fetch('/api/admin/vinod-ai/execute', {
          method: 'POST',
          headers: adminHeaders(true),
          body: JSON.stringify({
            actionId: turn.actionId,
            confirmed: true,
            proposedAction: turn.proposedAction,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify('err', data?.error || 'Failed to apply change.');
          return;
        }
        setTurns((prev) =>
          prev.map((item) => (item.id === turn.id ? { ...item, executed: true } : item))
        );
        notify('ok', data.message || 'Change applied successfully.');
        await loadHistory();
        await onAppSettingsUpdated?.();
      } catch {
        notify('err', 'Error executing VINOD AI command.');
      } finally {
        setExecutingId(null);
      }
    };

    if (turn.proposedAction.destructive) {
      askConfirm(
        'Confirm Destructive Action',
        `VINOD AI is about to execute: "${turn.proposedAction.summary}". A pre-change backup snapshot will be saved for rollback. Proceed?`,
        'Confirm & Apply',
        doExecute
      );
    } else {
      await doExecute();
    }
  };

  const handleRollback = (entry: VinodAiHistoryEntry) => {
    askConfirm(
      'Rollback VINOD AI Change',
      `Restore app state to before "${entry.summary || entry.actionType}"?`,
      'Rollback Now',
      async () => {
        const res = await fetch(`/api/admin/vinod-ai/rollback/${encodeURIComponent(entry.id)}`, {
          method: 'POST',
          headers: adminHeaders(true),
        });
        const data = await res.json();
        if (!res.ok) {
          notify('err', data?.error || 'Rollback failed.');
          return;
        }
        notify('ok', data.message || 'Rolled back cleanly.');
        await loadHistory();
        await onAppSettingsUpdated?.();
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB]/20 border border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-center shrink-0">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-white">VINOD AI — Developer Assistant</h2>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                AUTHORIZED ONLY · SNAPSHOT BACKUP
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Natural Hinglish commands · Preview changes before applying · One-click Rollback history
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadHistory()}
          className="min-h-[36px] px-3 rounded-lg border border-[#1E335E] bg-[#060D1E] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
          <span>Refresh History</span>
        </button>
      </div>

      {/* Quick Hinglish Starter Prompts */}
      <div className="flex flex-wrap gap-2">
        {VINOD_STARTER_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={busy}
            onClick={() => void sendPrompt(chip)}
            className="px-3 py-1.5 rounded-xl bg-[#0B1630] hover:bg-[#132347] border border-[#1E335E] hover:border-[#38BDF8]/50 text-[11px] font-medium text-slate-200 cursor-pointer disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Chat & Change Preview Stream */}
      <div className="rounded-xl border border-[#1E335E] bg-[#060D1E] overflow-hidden flex flex-col">
        <div className="p-4 space-y-4 max-h-[460px] overflow-y-auto">
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-xl p-3.5 text-xs space-y-2.5 border ${
                  turn.role === 'user'
                    ? 'bg-[#1D4ED8]/25 border-[#38BDF8]/40 text-white'
                    : 'bg-[#0B1630] border-[#1E335E] text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                  <span>{turn.role === 'user' ? 'Developer' : 'VINOD AI'}</span>
                  {turn.role === 'assistant' && typeof turn.totalMs === 'number' && (
                    <span className="font-mono-num text-[10px] text-emerald-300 inline-flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      {turn.cacheHit
                        ? `Cache ${turn.totalMs}ms`
                        : `${turn.firstChunkMs ?? 0}ms first · ${turn.totalMs}ms total`}
                    </span>
                  )}
                </div>
                <p className="leading-relaxed whitespace-pre-wrap">
                  {turn.text || (turn.streaming ? 'Streaming...' : '')}
                </p>

                {turn.proposedAction && (
                  <div className="p-3 rounded-lg bg-[#060D1E] border border-[#38BDF8]/40 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#38BDF8]">
                        Preview Action: {turn.proposedAction.actionType}
                      </span>
                      {turn.proposedAction.destructive && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Destructive
                        </span>
                      )}
                    </div>
                    <div className="font-semibold text-white">{turn.proposedAction.summary}</div>
                    {turn.proposedAction.previewLines.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                        {turn.proposedAction.previewLines.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}

                    {turn.executed ? (
                      <div className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Applied &amp; Snapshot Saved</span>
                      </div>
                    ) : turn.cancelled ? (
                      <div className="text-slate-400 italic">Cancelled before applying.</div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={executingId === turn.id}
                          onClick={() => void handleConfirmExecute(turn)}
                          className="min-h-[34px] px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {executingId === turn.id ? 'Applying...' : 'Confirm & Apply'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={executingId === turn.id}
                          onClick={() =>
                            setTurns((prev) =>
                              prev.map((item) =>
                                item.id === turn.id ? { ...item, cancelled: true } : item
                              )
                            )
                          }
                          className="min-h-[34px] px-3 rounded-lg border border-[#1E335E] text-slate-300 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="text-xs text-[#38BDF8] flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-pulse" />
              <span>VINOD AI soch raha hai aur diff preview taiyaar kar raha hai...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt();
          }}
          className="p-3 bg-[#0B1630] border-t border-[#1E335E] flex items-center gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="VINOD AI ko Hinglish ya English me command do..."
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] focus:border-[#38BDF8] text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !prompt.trim()}
            className="min-h-[42px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>

      {/* Vinod AI Speed & Cache Performance Dashboard */}
      {metrics && (
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#38BDF8]" />
              <h3 className="text-sm font-bold text-white">
                VINOD AI Performance &amp; Latency Monitor
              </h3>
            </div>
            <span className="text-[11px] font-mono-num text-emerald-300">
              {metrics.backgroundJobsRunning} bg scan(s) active
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
              <div className="text-[10px] text-slate-400">Avg First Chunk</div>
              <div className="text-base font-extrabold font-mono-num text-[#38BDF8] mt-0.5">
                {metrics.avgFirstChunkMs} ms
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
              <div className="text-[10px] text-slate-400">P50 Total Latency</div>
              <div className="text-base font-extrabold font-mono-num text-white mt-0.5">
                {metrics.p50TotalMs} ms
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
              <div className="text-[10px] text-slate-400">P95 Total Latency</div>
              <div className="text-base font-extrabold font-mono-num text-amber-300 mt-0.5">
                {metrics.p95TotalMs} ms
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
              <div className="text-[10px] text-slate-400">Cache Hit Rate</div>
              <div className="text-base font-extrabold font-mono-num text-emerald-400 mt-0.5">
                {metrics.cacheHitRate}% ({metrics.cacheHits}/{metrics.totalQueries})
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
              <div className="text-[10px] text-slate-400">Avg Total Time</div>
              <div className="text-base font-extrabold font-mono-num text-white mt-0.5">
                {metrics.avgTotalMs} ms
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Change History & One-Click Rollback */}
      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#38BDF8]" />
          <h3 className="text-sm font-bold text-white">
            VINOD AI Change History &amp; Backup Rollback ({history.length})
          </h3>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-slate-400">No VINOD AI actions recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-[11px] text-[#38BDF8] font-bold">
                      {h.actionType || 'CHAT'}
                    </span>
                    {h.executed && !h.rolledBack && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                        APPLIED
                      </span>
                    )}
                    {h.rolledBack && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                        ROLLED BACK
                      </span>
                    )}
                    <span className="text-[11px] font-mono-num text-slate-400">
                      {new Date(h.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="font-semibold text-white truncate">
                    {h.summary || h.prompt}
                  </div>
                </div>
                {h.executed && !h.rolledBack && (
                  <button
                    type="button"
                    onClick={() => handleRollback(h)}
                    className="min-h-[34px] px-3 rounded-lg border border-[#38BDF8]/45 bg-[#2563EB]/20 hover:bg-[#2563EB]/30 text-[#38BDF8] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Rollback</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const BOOK_CATEGORIES_ADMIN: readonly BookCategory[] = [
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

const BOOK_LICENSES_ADMIN: readonly BookLicenseType[] = [
  'ExamRatio Authorized Edition',
  'Authorized Open Study Resource',
  'Licensed Publisher Edition',
];

const BOOK_COVER_PRESETS = [
  { label: 'Mathematics Cover', url: '/media/covers/maths_complete.jpg' },
  { label: 'Reasoning Cover', url: '/media/covers/reasoning_complete.jpg' },
  { label: 'General Awareness Cover', url: '/media/covers/ga_complete.jpg' },
  { label: 'Indian History Cover', url: '/media/covers/history_india.jpg' },
  { label: 'Indian Geography Cover', url: '/media/covers/geography_india.jpg' },
  { label: 'Indian Polity Cover', url: '/media/covers/polity_constitution.jpg' },
  { label: 'Indian Economy Cover', url: '/media/covers/economy_india.jpg' },
  { label: 'General Science Cover', url: '/media/covers/general_science.jpg' },
  { label: 'Physics Cover', url: '/media/covers/physics_mastery.jpg' },
  { label: 'Chemistry Cover', url: '/media/covers/chemistry_mastery.jpg' },
  { label: 'Biology Cover', url: '/media/covers/biology_life.jpg' },
  { label: 'Computer & IT Cover', url: '/media/covers/computer_it.jpg' },
  { label: 'English Grammar Cover', url: '/media/covers/english_grammar.jpg' },
  { label: 'Hindi Vyakaran Cover', url: '/media/covers/hindi_vyakaran.jpg' },
  { label: 'Static GK Cover', url: '/media/covers/static_gk.jpg' },
  { label: 'Current Affairs Cover', url: '/media/covers/current_affairs.jpg' },
  { label: 'PYQ Archive Cover', url: '/media/books/pyq_archive.jpg' },
];

const NEWS_IMAGE_PRESETS = [
  { label: 'Govt Exam Updates', url: '/media/news/govt_updates.jpg' },
  { label: 'National Policy', url: '/media/news/national_policy.jpg' },
  { label: 'Economy & RBI', url: '/media/news/economy_rbi.jpg' },
  { label: 'Science & Space', url: '/media/news/science_space.jpg' },
  { label: 'Defence & Tech', url: '/media/news/defence_tech.jpg' },
  { label: 'Sports & Awards', url: '/media/news/sports_awards.jpg' },
  { label: 'Governance Brief', url: '/media/news/governance_brief.jpg' },
  { label: 'Exam Preparation', url: '/media/news/exam_prep.jpg' },
];

export function PdfPapersAdminPanel({
  lang,
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
}: AdminPanelSharedProps) {
  const [subTab, setSubTab] = useState<'pyqs' | 'categories' | 'books'>('pyqs');
  const [exams, setExams] = useState<ExamCategoryItem[]>([]);
  const [papers, setPapers] = useState<PyqPdfPaper[]>([]);
  const [books, setBooks] = useState<PremiumBook[]>([]);
  const [filterExam, setFilterExam] = useState('ALL');
  const [qcFilter, setQcFilter] = useState<'ALL' | 'INCOMPLETE'>('ALL');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  // Exam Category form
  const [catForm, setCatForm] = useState({
    name: '',
    shortName: '',
    slug: '',
    board: 'Railway' as ExamBoardGroup,
    description: '',
    sortOrder: 15,
  });

  // PDF upload/edit form
  const [editingPdfId, setEditingPdfId] = useState<string | null>(null);
  const [pdfForm, setPdfForm] = useState({
    examSlug: 'ssc-cgl',
    year: 2025,
    examDate: '',
    shift: 'Shift 1 (09:00 AM)',
    subject: 'Full Paper',
    sectionsSummary: 'General Awareness · Mathematics · Reasoning · English',
    title: '',
    description: '',
    language: 'Bilingual (EN + HI)',
    expectedQuestions: 25,
    isFree: false,
    published: true,
    pdfBase64: '',
    fileNameLabel: '',
  });
  const [lastQcReport, setLastQcReport] = useState<{ title: string; report: PdfQualityCheckReport } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    itemType: 'pyq' | 'book';
    paper?: PyqPdfPaper;
    book?: PremiumBook;
  } | null>(null);
  const [qaInspectorPaper, setQaInspectorPaper] = useState<PyqPdfPaper | null>(null);

  // Famous Books Library form
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookSearch, setBookSearch] = useState('');
  const [bookForm, setBookForm] = useState({
    title: '',
    author: 'ExamRatio Editorial Board',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition' as BookLicenseType,
    category: 'Mathematics' as BookCategory,
    examFocus: 'SSC & Railway Exams',
    topic: 'Complete Syllabus',
    difficulty: 'Medium' as DifficultyLevel,
    version: 'v2.0 (2025)',
    language: 'English',
    description: '',
    coverImageUrl: '/media/covers/maths_complete.jpg',
    expectedPages: 412,
    isFree: false,
    published: true,
    pdfBase64: '',
    fileNameLabel: '',
  });

  const loadAll = useCallback(async () => {
    if (!adminToken) return;
    const [eRes, pRes, bRes] = await Promise.all([
      fetch('/api/admin/exam-categories', { headers: adminHeaders() }),
      fetch('/api/admin/pyq-pdfs', { headers: adminHeaders() }),
      fetch('/api/admin/books', { headers: adminHeaders() }),
    ]);
    if (eRes.ok) {
      const ed = await eRes.json();
      setExams(Array.isArray(ed.exams) ? ed.exams : []);
    }
    if (pRes.ok) {
      const pd = await pRes.json();
      setPapers(Array.isArray(pd.papers) ? pd.papers : []);
    }
    if (bRes.ok) {
      const bd = await bRes.json();
      setBooks(Array.isArray(bd.books) ? bd.books : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/exam-categories', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ ...catForm, enabled: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Could not save exam category.');
        return;
      }
      notify('ok', `Saved exam category ${data.exam.name}.`);
      setCatForm({ name: '', shortName: '', slug: '', board: 'Other', description: '', sortOrder: 15 });
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = (cat: ExamCategoryItem) => {
    askConfirm(
      'Delete Exam Category',
      `Remove "${cat.name}" (${cat.slug})? Papers remain stored until deleted separately.`,
      'Delete Category',
      async () => {
        const res = await fetch(`/api/admin/exam-categories/${encodeURIComponent(cat.slug)}`, {
          method: 'DELETE',
          headers: adminHeaders(),
        });
        if (!res.ok) {
          notify('err', 'Failed to delete exam category.');
          return;
        }
        notify('ok', `Deleted category ${cat.name}.`);
        await loadAll();
      }
    );
  };

  const handlePdfFileSelect = (e: React.ChangeEvent<HTMLInputElement>, target: 'pyq' | 'book') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      notify('err', 'Please select a valid .pdf document.');
      return;
    }
    const maxMb = target === 'book' ? 20 : 15;
    if (file.size > maxMb * 1024 * 1024) {
      notify('err', `PDF size must be ${maxMb} MB or under.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'pyq') {
          setPdfForm((prev) => ({
            ...prev,
            pdfBase64: reader.result as string,
            fileNameLabel: file.name,
          }));
        } else {
          setBookForm((prev) => ({
            ...prev,
            pdfBase64: reader.result as string,
            fileNameLabel: file.name,
          }));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPdfId && !pdfForm.pdfBase64) {
      notify('err', 'Select a PDF file to upload.');
      return;
    }
    setBusy(true);
    try {
      const url = editingPdfId
        ? `/api/admin/pyq-pdfs/${encodeURIComponent(editingPdfId)}`
        : '/api/admin/pyq-pdfs';
      const res = await fetch(url, {
        method: editingPdfId ? 'PUT' : 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          examSlug: pdfForm.examSlug,
          year: pdfForm.year,
          examDate: pdfForm.examDate || undefined,
          shift: pdfForm.shift,
          subject: 'Full Paper',
          sectionsSummary: pdfForm.sectionsSummary,
          title: pdfForm.title,
          description: pdfForm.description,
          language: pdfForm.language,
          expectedQuestions: pdfForm.expectedQuestions,
          isFree: pdfForm.isFree,
          published: pdfForm.published,
          pdfBase64: pdfForm.pdfBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Failed to save PDF paper.');
        return;
      }
      if (data.qcReport) {
        setLastQcReport({ title: pdfForm.title || data.paper?.title || 'Uploaded PDF', report: data.qcReport });
      }
      notify(
        data.qcReport?.verified ? 'ok' : 'err',
        data.qcReport?.verified
          ? editingPdfId
            ? 'Updated PYQ PDF & verified Complete.'
            : 'Uploaded PYQ PDF & verified Complete.'
          : 'PDF saved as PARTIAL/UNVERIFIED — missing complete Q&As/keys, so Complete label was withheld.'
      );
      setEditingPdfId(null);
      setPdfForm({
        examSlug: exams[0]?.slug || 'ssc-cgl',
        year: 2025,
        examDate: '',
        shift: 'Shift 1 (09:00 AM)',
        subject: 'Full Paper',
        sectionsSummary: 'General Awareness · Mathematics · Reasoning · English',
        title: '',
        description: '',
        language: 'Bilingual (EN + HI)',
        expectedQuestions: 25,
        isFree: false,
        published: true,
        pdfBase64: '',
        fileNameLabel: '',
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handlePublishPdfToMock = async (paper: PyqPdfPaper) => {
    setBusy(true);
    try {
      const convertRes = await fetch(`/api/pyq-pdfs/${encodeURIComponent(paper.id)}/convert-mock`, {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({}),
      });
      const convertData = convertRes.ok ? await convertRes.json() : null;
      const extracted = Array.isArray(convertData?.questions) ? convertData.questions : undefined;
      const pubRes = await fetch(`/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}/publish-mock`, {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          title: `${paper.title} (Official Mock)`,
          durationMinutes: convertData?.suggestedDurationMinutes || 30,
          marksPerCorrect: 2,
          negativeMarks: 0.5,
          questions: extracted,
        }),
      });
      const pubData = await pubRes.json();
      if (!pubRes.ok) {
        notify('err', pubData?.error || 'Could not publish PDF to Mock Arena.');
        return;
      }
      notify('ok', `Published "${paper.title}" to Official Mock Arena (${pubData.questionCount || extracted?.length || ''} Qs).`);
    } catch {
      notify('err', 'Error publishing PDF to Mock Arena.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyQc = async (paper: PyqPdfPaper) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}/verify-qc`, {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'QC verification failed.');
        return;
      }
      if (data.qcReport) {
        setLastQcReport({ title: paper.title, report: data.qcReport });
      }
      notify(
        data.qcReport?.verified ? 'ok' : 'err',
        data.qcReport?.verified
          ? `"${paper.title}" passed all 7 completeness checks (${data.qcReport.actualQuestions}/${data.qcReport.expectedQuestions} Qs).`
          : `"${paper.title}" failed completeness QC (${data.qcReport?.completenessStatus || 'partial'}). Complete label withheld.`
      );
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const quickTogglePdfField = async (
    paper: PyqPdfPaper,
    patch: { isFree?: boolean; published?: boolean }
  ) => {
    const res = await fetch(`/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}`, {
      method: 'PUT',
      headers: adminHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data?.error || 'Could not update paper.');
      return;
    }
    notify(
      'ok',
      patch.isFree !== undefined
        ? patch.isFree
          ? `Set "${paper.title}" as FREE.`
          : `Set "${paper.title}" as PAID ONLY (Premium).`
        : 'Updated paper publish status.'
    );
    await loadAll();
  };

  const handleDeletePdf = (paper: PyqPdfPaper) => {
    askConfirm(
      'Delete PYQ PDF',
      `Permanently remove "${paper.title}" (${paper.examName}) from server storage?`,
      'Delete PDF',
      async () => {
        const res = await fetch(`/api/admin/pyq-pdfs/${encodeURIComponent(paper.id)}`, {
          method: 'DELETE',
          headers: adminHeaders(),
        });
        if (!res.ok) {
          notify('err', 'Failed to delete PDF.');
          return;
        }
        notify('ok', 'PDF deleted.');
        await loadAll();
      }
    );
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBookId && !bookForm.pdfBase64) {
      notify('err', 'Select an authorized Book PDF file to upload.');
      return;
    }
    setBusy(true);
    try {
      const url = editingBookId
        ? `/api/admin/books/${encodeURIComponent(editingBookId)}`
        : '/api/admin/books';
      const res = await fetch(url, {
        method: editingBookId ? 'PUT' : 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          title: bookForm.title,
          author: bookForm.author,
          publisher: bookForm.publisher,
          licenseType: bookForm.licenseType,
          category: bookForm.category,
          examFocus: bookForm.examFocus,
          topic: bookForm.topic,
          difficulty: bookForm.difficulty,
          version: bookForm.version,
          language: bookForm.language,
          description: bookForm.description,
          coverImageUrl: bookForm.coverImageUrl,
          expectedPages: bookForm.expectedPages,
          isFree: bookForm.isFree,
          published: bookForm.published,
          pdfBase64: bookForm.pdfBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Failed to save authorized book.');
        return;
      }
      notify('ok', editingBookId ? 'Updated authorized book.' : 'Added book to Digital Study Library.');
      setEditingBookId(null);
      setBookForm({
        title: '',
        author: 'ExamRatio Editorial Board',
        publisher: 'ExamRatio Academic Press',
        licenseType: 'ExamRatio Authorized Edition',
        category: 'Mathematics',
        examFocus: 'SSC & Railway Exams',
        topic: 'Complete Syllabus',
        difficulty: 'Medium',
        version: 'v2.0 (2025)',
        language: 'English',
        description: '',
        coverImageUrl: '/media/covers/maths_complete.jpg',
        expectedPages: 412,
        isFree: false,
        published: true,
        pdfBase64: '',
        fileNameLabel: '',
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const quickToggleBookField = async (
    book: PremiumBook,
    patch: { isFree?: boolean; published?: boolean }
  ) => {
    const res = await fetch(`/api/admin/books/${encodeURIComponent(book.id)}`, {
      method: 'PUT',
      headers: adminHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      notify('err', data?.error || 'Could not update book.');
      return;
    }
    notify('ok', 'Book updated.');
    await loadAll();
  };

  const handleDeleteBook = (book: PremiumBook) => {
    askConfirm(
      'Delete Authorized Book',
      `Remove "${book.title}" (${book.category}) from Famous Books Library?`,
      'Delete Book',
      async () => {
        const res = await fetch(`/api/admin/books/${encodeURIComponent(book.id)}`, {
          method: 'DELETE',
          headers: adminHeaders(),
        });
        if (!res.ok) {
          notify('err', 'Failed to delete book.');
          return;
        }
        notify('ok', 'Book deleted.');
        await loadAll();
      }
    );
  };

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return papers.filter((p) => {
      if (filterExam !== 'ALL' && p.examSlug !== filterExam) return false;
      if (qcFilter === 'INCOMPLETE' && p.completenessStatus === 'complete' && p.qcVerified) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.examName.toLowerCase().includes(q) ||
        String(p.year).includes(q)
      );
    });
  }, [papers, filterExam, qcFilter, search]);

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (!q) return true;
      return `${b.title} ${b.author} ${b.category} ${b.publisher}`.toLowerCase().includes(q);
    });
  }, [books, bookSearch]);

  const incompleteCount = useMemo(
    () => papers.filter((p) => !(p.completenessStatus === 'complete' && p.qcVerified)).length,
    [papers]
  );

  return (
    <div className="space-y-5">
      {/* Sub-Navigation Switch */}
      <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['pyqs', FileText, `PYQ Papers & QC (${papers.length})`],
              ['books', BookMarked, `Famous Books (${books.length})`],
              ['categories', ListChecks, `Exam Categories (${exams.length})`],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                subTab === id
                  ? 'bg-[#2563EB] border-[#38BDF8] text-white'
                  : 'bg-[#060D1E] border-[#1E335E] text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="min-h-[36px] px-3 rounded-lg border border-[#1E335E] bg-[#060D1E] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Library</span>
        </button>
      </div>

      {/* Latest 7-Point QC Report Banner */}
      {lastQcReport && (
        <div
          className={`p-4 rounded-xl border text-xs space-y-2 ${
            lastQcReport.report.verified
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold flex items-center gap-1.5">
              {lastQcReport.report.verified ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              <span>
                7-Point QC Report: {lastQcReport.title} —{' '}
                {lastQcReport.report.completenessStatus.toUpperCase()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLastQcReport(null)}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-[11px]">
            <div>
              Questions: {lastQcReport.report.actualQuestions}/{lastQcReport.report.expectedQuestions}
            </div>
            <div>PDF Pages: {lastQcReport.report.actualPdfPages}</div>
            <div>Answer Keys: {lastQcReport.report.hasAnswerKey ? 'PASS' : 'MISSING'}</div>
            <div>Hindi Support: {lastQcReport.report.hasHindiSupport ? 'PASS' : 'MISSING'}</div>
            <div>All 4 Options: {lastQcReport.report.hasAllOptions ? 'PASS' : 'FAIL'}</div>
            <div>Explanations: {lastQcReport.report.hasExplanations ? 'PASS' : 'FAIL'}</div>
            <div>Maths Steps: {lastQcReport.report.hasMathSolutions ? 'PASS' : 'FAIL'}</div>
            <div>Missing Pages: {lastQcReport.report.missingPagesCount}</div>
          </div>
          {lastQcReport.report.issues.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-amber-300">
              {lastQcReport.report.issues.map((iss, idx) => (
                <li key={idx}>{iss}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* SUB-TAB 1: PYQ PAPERS & 7-POINT COMPLETENESS QC */}
      {subTab === 'pyqs' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePdf}
            className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {editingPdfId ? 'Edit / Replace PYQ PDF Paper' : 'Upload New PYQ PDF Paper'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Completeness verification runs before saving. Incomplete or unverified PDFs are automatically blocked
                  from receiving the Complete badge.
                </p>
              </div>
              {editingPdfId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPdfId(null);
                    setPdfForm((p) => ({
                      ...p,
                      title: '',
                      description: '',
                      pdfBase64: '',
                      fileNameLabel: '',
                    }));
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-slate-400 mb-1">Exam Category</label>
                <select
                  value={pdfForm.examSlug}
                  onChange={(e) => setPdfForm({ ...pdfForm, examSlug: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  {exams.map((ex) => (
                    <option key={ex.slug} value={ex.slug}>
                      {ex.name} ({ex.board})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Exam Year</label>
                <input
                  type="number"
                  min={2015}
                  max={2030}
                  value={pdfForm.year}
                  onChange={(e) => setPdfForm({ ...pdfForm, year: Number(e.target.value) || 2025 })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Shift</label>
                <input
                  type="text"
                  value={pdfForm.shift}
                  onChange={(e) => setPdfForm({ ...pdfForm, shift: e.target.value })}
                  placeholder="Shift 1 (09:00 AM)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Paper Format</label>
                <div className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#38BDF8]/30 text-[#38BDF8] font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Full Unsplit Paper</span>
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Expected Qs</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={pdfForm.expectedQuestions}
                  onChange={(e) =>
                    setPdfForm({ ...pdfForm, expectedQuestions: Math.max(1, Number(e.target.value) || 25) })
                  }
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Exam Date (Optional)</label>
                <input
                  type="date"
                  value={pdfForm.examDate}
                  onChange={(e) => setPdfForm({ ...pdfForm, examDate: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Language</label>
                <input
                  type="text"
                  value={pdfForm.language}
                  onChange={(e) => setPdfForm({ ...pdfForm, language: e.target.value })}
                  placeholder="Bilingual (EN + HI)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div className="flex items-end">
                <div className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Policy: 1 Free Complete Paper / Exam</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Original Sections Order (No Subject Splitting)</label>
              <input
                type="text"
                value={pdfForm.sectionsSummary}
                onChange={(e) => setPdfForm({ ...pdfForm, sectionsSummary: e.target.value })}
                placeholder="General Awareness · Mathematics · Reasoning · English"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Paper Title</label>
                <input
                  type="text"
                  required
                  value={pdfForm.title}
                  onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })}
                  placeholder="e.g. SSC CGL Tier-1 Shift-1 Complete Solved Paper (2025)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  {editingPdfId ? 'Replace PDF File (Optional)' : 'Upload PDF File (Max 15 MB)'}
                </label>
                <label className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-dashed border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-between gap-2 cursor-pointer">
                  <span className="truncate inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{pdfForm.fileNameLabel || 'Choose PDF document...'}</span>
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => handlePdfFileSelect(e, 'pyq')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Description</label>
              <input
                type="text"
                value={pdfForm.description}
                onChange={(e) => setPdfForm({ ...pdfForm, description: e.target.value })}
                placeholder="Shift details, syllabus coverage, Maths calculation notes & answer key status"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pdfForm.isFree}
                    onChange={(e) => setPdfForm({ ...pdfForm, isFree: e.target.checked })}
                  />
                  <span>Override as FREE Paper (Default: Premium Paid Only)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pdfForm.published}
                    onChange={(e) => setPdfForm({ ...pdfForm, published: e.target.checked })}
                  />
                  <span>Published immediately</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>{editingPdfId ? 'Save & Run QC' : 'Upload & Verify QC'}</span>
              </button>
            </div>
          </form>

          {/* Managed PDFs Table */}
          <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-white">
                Stored PYQ Library ({filteredPapers.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQcFilter((f) => (f === 'ALL' ? 'INCOMPLETE' : 'ALL'))}
                  className={`min-h-[34px] px-3 rounded-lg border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    qcFilter === 'INCOMPLETE'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-[#1E335E] bg-[#060D1E] text-slate-300'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Incomplete Only ({incompleteCount})</span>
                </button>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title or exam..."
                    className="min-h-[34px] pl-8 pr-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                  />
                </div>
                <select
                  value={filterExam}
                  onChange={(e) => setFilterExam(e.target.value)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  <option value="ALL">All Exams</option>
                  {exams.map((ex) => (
                    <option key={ex.slug} value={ex.slug}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#1E335E] bg-[#060D1E]">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#1E335E] text-slate-400">
                    <th className="py-2.5 px-3">Exam / Year</th>
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3">7-Point QC</th>
                    <th className="py-2.5 px-3">Tier</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E335E]/60">
                  {filteredPapers.map((p) => {
                    const isComplete = p.completenessStatus === 'complete' && Boolean(p.qcVerified);
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-white">{p.examName}</div>
                          <div className="text-[11px] font-mono-num text-slate-400">
                            {p.year} · {p.pageCount}p · {Math.max(1, Math.round(p.fileSizeBytes / 1024))} KB
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-100">{p.title}</div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                            {p.examDate && <span className="font-mono-num">{p.examDate}</span>}
                            {p.shift && <span>{p.examDate ? `· ${p.shift}` : p.shift}</span>}
                            <span>· {p.subject || 'Full Paper'}</span>
                            {!p.published && (
                              <span className="text-[10px] font-bold text-slate-400 uppercase">· HIDDEN</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isComplete ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px] font-mono-num inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              COMPLETE ({p.actualQuestions || 25}/{p.expectedQuestions || 25})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold text-[10px] font-mono-num inline-flex items-center gap-1 uppercase">
                              <AlertTriangle className="w-3 h-3" />
                              {p.completenessStatus || 'partial'} ({p.actualQuestions || 0}/
                              {p.expectedQuestions || 0})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {p.isFree ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px]">
                              FREE
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold text-[10px] inline-flex items-center gap-1">
                              <Crown className="w-3 h-3" />
                              PAID ONLY
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget({ itemType: 'pyq', paper: p })}
                              className="px-2.5 py-1 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setQaInspectorPaper(p)}
                              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ListChecks className="w-3 h-3" />
                              <span>Q&amp;A</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyQc(p)}
                              className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 hover:border-[#38BDF8] cursor-pointer"
                            >
                              Verify QC
                            </button>
                            <button
                              type="button"
                              onClick={() => void quickTogglePdfField(p, { isFree: !p.isFree })}
                              className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 hover:border-[#38BDF8] cursor-pointer"
                            >
                              {p.isFree ? 'Make Paid' : 'Set Free'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void quickTogglePdfField(p, { published: !p.published })}
                              className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                            >
                              {p.published ? 'Hide' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePublishPdfToMock(p)}
                              className="px-2.5 py-1 rounded-lg border border-violet-500/40 bg-violet-500/15 text-violet-300 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Convert and publish directly to Official Mock Arena"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>To Mock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPdfId(p.id);
                                setPdfForm({
                                  examSlug: p.examSlug,
                                  year: p.year,
                                  examDate: p.examDate || '',
                                  shift: p.shift || 'Shift 1 (09:00 AM)',
                                  subject: 'Full Paper',
                                  sectionsSummary:
                                    p.sectionsSummary || 'General Awareness · Mathematics · Reasoning · English',
                                  title: p.title,
                                  description: p.description,
                                  language: p.language,
                                  expectedQuestions: p.expectedQuestions || 25,
                                  isFree: p.isFree,
                                  published: p.published,
                                  pdfBase64: '',
                                  fileNameLabel: '',
                                });
                              }}
                              className="px-2 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                              aria-label="Edit PDF"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePdf(p)}
                              className="px-2 py-1 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
                              aria-label="Delete PDF"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: FAMOUS BOOKS LIBRARY CRUD (AUTHORIZED EDITIONS ONLY) */}
      {subTab === 'books' && (
        <div className="space-y-6 text-xs">
          <form
            onSubmit={handleSaveBook}
            className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {editingBookId ? 'Edit Authorized Book Volume' : 'Add Authorized Book to Library'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Upload only authorized, licensed, or ExamRatio-authored study manuals. Zero unauthorized
                  copyrighted books.
                </p>
              </div>
              {editingBookId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBookId(null);
                    setBookForm((b) => ({ ...b, title: '', description: '', pdfBase64: '', fileNameLabel: '' }));
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Book Title</label>
                <input
                  type="text"
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  placeholder="e.g. SSC Quantitative Aptitude Formula Vault"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Category</label>
                <select
                  value={bookForm.category}
                  onChange={(e) => setBookForm({ ...bookForm, category: e.target.value as BookCategory })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  {BOOK_CATEGORIES_ADMIN.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">License Attribution</label>
                <select
                  value={bookForm.licenseType}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, licenseType: e.target.value as BookLicenseType })
                  }
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  {BOOK_LICENSES_ADMIN.map((lic) => (
                    <option key={lic} value={lic}>
                      {lic}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Author</label>
                <input
                  type="text"
                  value={bookForm.author}
                  onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Publisher</label>
                <input
                  type="text"
                  value={bookForm.publisher}
                  onChange={(e) => setBookForm({ ...bookForm, publisher: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Exam Focus</label>
                <input
                  type="text"
                  value={bookForm.examFocus}
                  onChange={(e) => setBookForm({ ...bookForm, examFocus: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Cover Preset</label>
                <select
                  value={bookForm.coverImageUrl}
                  onChange={(e) => setBookForm({ ...bookForm, coverImageUrl: e.target.value })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  {BOOK_COVER_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Topic / Coverage</label>
                <input
                  type="text"
                  value={bookForm.topic}
                  onChange={(e) => setBookForm({ ...bookForm, topic: e.target.value })}
                  placeholder="e.g. Complete Syllabus / Arithmetic"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Difficulty</label>
                <select
                  value={bookForm.difficulty}
                  onChange={(e) => setBookForm({ ...bookForm, difficulty: e.target.value as DifficultyLevel })}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Edition / Version</label>
                <input
                  type="text"
                  value={bookForm.version}
                  onChange={(e) => setBookForm({ ...bookForm, version: e.target.value })}
                  placeholder="v2.0 (2025)"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Language</label>
                <input
                  type="text"
                  value={bookForm.language}
                  onChange={(e) => setBookForm({ ...bookForm, language: e.target.value })}
                  placeholder="English / Bilingual"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Book Description</label>
                <input
                  type="text"
                  value={bookForm.description}
                  onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                  placeholder="Chapters included, solved examples, shortcuts & exam coverage"
                  className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  {editingBookId ? 'Replace Authorized PDF (Optional)' : 'Upload Authorized Book PDF (Max 20 MB)'}
                </label>
                <label className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-dashed border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-between gap-2 cursor-pointer">
                  <span className="truncate inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{bookForm.fileNameLabel || 'Choose authorized PDF book...'}</span>
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => handlePdfFileSelect(e, 'book')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bookForm.isFree}
                    onChange={(e) => setBookForm({ ...bookForm, isFree: e.target.checked })}
                  />
                  <span>Free Sample (Default: Premium Paid Only)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bookForm.published}
                    onChange={(e) => setBookForm({ ...bookForm, published: e.target.checked })}
                  />
                  <span>Published</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <BookOpen className="w-4 h-4" />
                <span>{editingBookId ? 'Update Book' : 'Add Authorized Book'}</span>
              </button>
            </div>
          </form>

          {/* Books Table */}
          <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Authorized Books Library ({filteredBooks.length})</h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  placeholder="Search book title or category..."
                  className="min-h-[34px] pl-8 pr-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#1E335E] bg-[#060D1E]">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#1E335E] text-slate-400">
                    <th className="py-2.5 px-3">Book / Author</th>
                    <th className="py-2.5 px-3">Category &amp; License</th>
                    <th className="py-2.5 px-3">Pages</th>
                    <th className="py-2.5 px-3">Access</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E335E]/60">
                  {filteredBooks.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-white">{b.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {b.author} · {b.publisher}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#38BDF8]">{b.category}</div>
                        <div className="text-[11px] text-slate-400">
                          {b.topic ? `${b.topic} · ` : ''}
                          {b.difficulty || 'Medium'} · {b.version || 'v2.0'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-300">
                        {b.pageCount}p · {Math.max(1, Math.round(b.fileSizeBytes / 1024))} KB
                      </td>
                      <td className="py-2.5 px-3">
                        {b.isFree ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px]">
                            FREE
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold text-[10px]">
                            PAID ONLY
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewTarget({ itemType: 'book', book: b })}
                            className="px-2.5 py-1 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void quickToggleBookField(b, { isFree: !b.isFree })}
                            className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                          >
                            {b.isFree ? 'Make Paid' : 'Set Free'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void quickToggleBookField(b, { published: !b.published })}
                            className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                          >
                            {b.published ? 'Hide' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBookId(b.id);
                              setBookForm({
                                title: b.title,
                                author: b.author,
                                publisher: b.publisher,
                                licenseType: b.licenseType,
                                category: b.category,
                                examFocus: b.examFocus,
                                topic: b.topic || 'Complete Syllabus',
                                difficulty:
                                  b.difficulty === 'Easy' || b.difficulty === 'Hard' ? b.difficulty : 'Medium',
                                version: b.version || 'v2.0 (2025)',
                                language: b.language,
                                description: b.description,
                                coverImageUrl: b.coverImageUrl,
                                expectedPages: b.expectedPages || b.pageCount,
                                isFree: b.isFree,
                                published: b.published,
                                pdfBase64: '',
                                fileNameLabel: '',
                              });
                            }}
                            className="px-2 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                            aria-label="Edit Book"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBook(b)}
                            className="px-2 py-1 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
                            aria-label="Delete Book"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: EXAM CATEGORIES CRUD */}
      {subTab === 'categories' && (
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Competitive Exam Categories ({exams.length})
            </h2>
            <p className="text-xs text-slate-400">
              Manage SSC (7 major exams), Railway (7 major exams), and custom competitive exam categories.
            </p>
          </div>

          <form onSubmit={handleSaveCategory} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
            <input
              type="text"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              placeholder="Exam Name (e.g. SSC JE)"
              required
              className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <input
              type="text"
              value={catForm.shortName}
              onChange={(e) => setCatForm({ ...catForm, shortName: e.target.value })}
              placeholder="Short Label (e.g. JE)"
              className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <select
              value={catForm.board}
              onChange={(e) => setCatForm({ ...catForm, board: e.target.value as ExamBoardGroup })}
              className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            >
              <option value="SSC">SSC</option>
              <option value="Railway">Railway</option>
              <option value="Police">Police</option>
              <option value="Other">Other</option>
            </select>
            <input
              type="text"
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              placeholder="Short description..."
              className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[38px] px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Exam</span>
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
            {exams.map((ex) => (
              <div
                key={ex.slug}
                className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{ex.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono-num">
                    {ex.board} · {ex.paperCount ?? 0} PDFs ({ex.freePaperCount ?? 0} Free)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(ex)}
                  aria-label={`Delete ${ex.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Protected In-App PDF Reader Preview */}
      <InAppPdfReader
        open={Boolean(previewTarget)}
        itemType={previewTarget?.itemType}
        paper={previewTarget?.paper ?? null}
        book={previewTarget?.book ?? null}
        lang={lang}
        isAdminPreview
        fetchUrl={
          previewTarget?.itemType === 'book' && previewTarget.book
            ? `/api/admin/books/${encodeURIComponent(previewTarget.book.id)}/preview`
            : previewTarget?.paper
              ? `/api/admin/pyq-pdfs/${encodeURIComponent(previewTarget.paper.id)}/preview`
              : undefined
        }
        authToken={adminToken}
        onClose={() => setPreviewTarget(null)}
      />

      {/* Admin Q&A Inspector Modal */}
      <PaperQaSheetModal
        open={Boolean(qaInspectorPaper)}
        paper={qaInspectorPaper}
        lang={lang}
        authToken={adminToken}
        isAdminMode
        onClose={() => setQaInspectorPaper(null)}
      />
    </div>
  );
}

export function BannersAdminPanel({
  lang,
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
  onAppSettingsUpdated,
}: AdminPanelSharedProps) {
  const [banners, setBanners] = useState<DynamicBanner[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'exam_prep' as DynamicBannerCategory,
    imageUrl: '/media/news/exam_prep.jpg',
    targetView: 'pyqs',
    targetUrl: '',
    ctaLabel: 'Explore Now',
    startsAt: '',
    expiresAt: '',
    sortOrder: 1,
    enabled: true,
  });

  const loadBanners = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/banners', { headers: adminHeaders() });
    if (res.ok) {
      const d = await res.json();
      setBanners(Array.isArray(d.banners) ? d.banners : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadBanners();
  }, [loadBanners]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const imageDataUrl = await compressImageToDataUrl(file);
      const res = await fetch('/api/admin/upload-media', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ folder: 'banners', imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Image upload failed.');
        return;
      }
      setForm((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      notify('ok', 'Banner image uploaded.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    try {
      const url = editingId
        ? `/api/admin/banners/${encodeURIComponent(editingId)}`
        : '/api/admin/banners';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          category: form.category,
          imageUrl: form.imageUrl,
          targetView: form.targetView || null,
          targetUrl: form.targetUrl || null,
          ctaLabel: form.ctaLabel || null,
          startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
          expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
          sortOrder: form.sortOrder,
          enabled: form.enabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Could not save banner.');
        return;
      }
      notify('ok', editingId ? 'Banner updated.' : 'Banner created.');
      setEditingId(null);
      setForm({
        title: '',
        description: '',
        category: 'exam_prep',
        imageUrl: '/media/news/exam_prep.jpg',
        targetView: 'pyqs',
        targetUrl: '',
        ctaLabel: 'Explore Now',
        startsAt: '',
        expiresAt: '',
        sortOrder: banners.length + 1,
        enabled: true,
      });
      await loadBanners();
      await onAppSettingsUpdated?.();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBanner = async (b: DynamicBanner) => {
    const res = await fetch(`/api/admin/banners/${encodeURIComponent(b.id)}`, {
      method: 'PUT',
      headers: adminHeaders(true),
      body: JSON.stringify({ enabled: !b.enabled }),
    });
    if (res.ok) {
      notify('ok', `Banner ${!b.enabled ? 'enabled' : 'paused'}.`);
      await loadBanners();
      await onAppSettingsUpdated?.();
    }
  };

  const handleDeleteBanner = (b: DynamicBanner) => {
    askConfirm('Delete Banner', `Remove "${b.title}" from rotating home banners?`, 'Delete Banner', async () => {
      const res = await fetch(`/api/admin/banners/${encodeURIComponent(b.id)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      if (!res.ok) {
        notify('err', 'Failed to delete banner.');
        return;
      }
      notify('ok', 'Banner deleted.');
      await loadBanners();
      await onAppSettingsUpdated?.();
    });
  };

  const previewBanner: DynamicBanner = {
    id: editingId || 'preview_banner',
    title: form.title || 'Sample ExamRatio Dynamic Banner',
    description: form.description || 'Concise highlight shown inside the 1-hour auto-rotating visual banner carousel.',
    category: form.category,
    imageUrl: form.imageUrl,
    targetView: form.targetView || null,
    targetUrl: form.targetUrl || null,
    ctaLabel: form.ctaLabel || 'Open',
    startsAt: null,
    expiresAt: null,
    sortOrder: form.sortOrder,
    enabled: form.enabled,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-white">
              Dynamic Visual Banners (1-Hour Auto-Rotation)
            </h2>
            <p className="text-slate-400">
              Upload, schedule, reorder, and customize rotating visual banners across the app.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Heading</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Latest 2025 SSC & RRB Previous Year Papers"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as DynamicBannerCategory })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              >
                <option value="exam_prep">Exam Preparation</option>
                <option value="latest_papers">Latest Papers</option>
                <option value="premium_membership">Premium Membership</option>
                <option value="study_motivation">Study Motivation</option>
                <option value="important_updates">Important Updates</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Short Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Clean 1-2 line visual summary"
              className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Destination View</label>
              <select
                value={form.targetView}
                onChange={(e) => setForm({ ...form, targetView: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              >
                <option value="pyqs">Previous Year Papers</option>
                <option value="mocks">Mock Test Arena</option>
                <option value="subscription">Premium Plans</option>
                <option value="news">Paid Exam News</option>
                <option value="study_plan">Study Plan</option>
                <option value="current_affairs">Current Affairs</option>
                <option value="rankings">Live Rankings</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">External Link (Optional)</label>
              <input
                type="url"
                value={form.targetUrl}
                onChange={(e) => setForm({ ...form, targetUrl: e.target.value })}
                placeholder="https://..."
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Button Label</label>
              <input
                type="text"
                value={form.ctaLabel}
                onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Sort Order</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.sortOrder}
                onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) || 1 })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Upload / Replace Banner Image</label>
              <label className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-dashed border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{uploadingImg ? 'Uploading...' : 'Choose JPG/PNG/WebP'}</span>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadImage}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Schedule Start (Optional)</label>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Schedule Expiry (Optional)</label>
              <input
                type="datetime-local"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              <span>Banner Enabled</span>
            </label>
            <button
              type="submit"
              disabled={busy || uploadingImg}
              className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {editingId ? 'Save Banner Changes' : 'Add Dynamic Banner'}
            </button>
          </div>
        </form>

        {/* Live Preview */}
        <div className="space-y-1.5 pt-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
            Live Banner Preview
          </div>
          <DynamicBannerCarousel
            banners={[previewBanner]}
            lang={lang}
            onNavigateBanner={() => {}}
          />
        </div>
      </div>

      {/* Existing Banners List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {banners.map((b) => (
          <div
            key={b.id}
            className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex gap-3.5 items-start"
          >
            <img
              src={b.imageUrl}
              alt={b.title}
              className="w-24 h-20 rounded-lg object-cover border border-[#1E335E] shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-[#2563EB]/20 text-[#38BDF8] text-[10px] font-bold uppercase">
                  #{b.sortOrder} · {b.category.replace(/_/g, ' ')}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    b.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/50 text-slate-400'
                  }`}
                >
                  {b.enabled ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>
              <div className="font-bold text-white truncate">{b.title}</div>
              <p className="text-slate-400 line-clamp-2">{b.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(b.id);
                    setForm({
                      title: b.title,
                      description: b.description,
                      category: b.category,
                      imageUrl: b.imageUrl,
                      targetView: b.targetView || 'pyqs',
                      targetUrl: b.targetUrl || '',
                      ctaLabel: b.ctaLabel || 'Explore Now',
                      startsAt: b.startsAt ? b.startsAt.slice(0, 16) : '',
                      expiresAt: b.expiresAt ? b.expiresAt.slice(0, 16) : '',
                      sortOrder: b.sortOrder,
                      enabled: b.enabled,
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleBanner(b)}
                  className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
                >
                  {b.enabled ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBanner(b)}
                  className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const NEWS_CATEGORIES: PremiumNewsCategory[] = [
  'National',
  'International',
  'Economy',
  'Science and Technology',
  'Sports',
  'Awards',
  'Appointments',
  'Defence',
  'Government Schemes',
  'Important Reports and Indexes',
  'RRB Recruitment',
  'SSC Notifications',
  'Admit Card Updates',
  'Exam Dates & Results',
  'Answer Keys',
  'Vacancies',
  'Govt Job Updates',
];

export function NewsAdminPanel({
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
}: AdminPanelSharedProps) {
  const [articles, setArticles] = useState<PremiumNewsArticle[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [form, setForm] = useState({
    headline: '',
    summary: '',
    content: '',
    category: 'National' as PremiumNewsCategory,
    examTagsText: 'RRB NTPC, SSC CGL',
    imageUrl: '/media/news/govt_updates.jpg',
    sourceName: 'Official Portal',
    sourceUrl: 'https://ssc.gov.in/',
    publishedDate: new Date().toISOString().slice(0, 10),
    scheduledAt: '',
    status: 'published' as 'draft' | 'scheduled' | 'published',
  });

  const loadNews = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/news', { headers: adminHeaders() });
    if (res.ok) {
      const d = await res.json();
      setArticles(Array.isArray(d.news) ? d.news : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  const handleUploadThumb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const imageDataUrl = await compressImageToDataUrl(file);
      const res = await fetch('/api/admin/upload-media', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ folder: 'news', imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Thumbnail upload failed.');
        return;
      }
      setForm((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      notify('ok', 'News thumbnail uploaded.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to upload thumbnail.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const examTags = form.examTagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const url = editingId ? `/api/admin/news/${encodeURIComponent(editingId)}` : '/api/admin/news';
      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          headline: form.headline,
          summary: form.summary,
          content: form.content,
          category: form.category,
          examTags,
          imageUrl: form.imageUrl,
          sourceName: form.sourceName,
          sourceUrl: form.sourceUrl,
          publishedDate: form.publishedDate,
          scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
          status: form.status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data?.error || 'Failed to save news article.');
        return;
      }
      notify('ok', editingId ? 'News article updated.' : 'News article published to ExamRatio News Feed.');
      setEditingId(null);
      setForm({
        headline: '',
        summary: '',
        content: '',
        category: 'National',
        examTagsText: 'RRB NTPC, SSC CGL',
        imageUrl: '/media/news/govt_updates.jpg',
        sourceName: 'Official Portal',
        sourceUrl: 'https://ssc.gov.in/',
        publishedDate: new Date().toISOString().slice(0, 10),
        scheduledAt: '',
        status: 'published',
      });
      await loadNews();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (art: PremiumNewsArticle) => {
    askConfirm('Delete News Article', `Remove "${art.headline}"?`, 'Delete', async () => {
      const res = await fetch(`/api/admin/news/${encodeURIComponent(art.id)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      if (!res.ok) {
        notify('err', 'Failed to delete news.');
        return;
      }
      notify('ok', 'News article deleted.');
      await loadNews();
    });
  };

  const quickSetStatus = async (art: PremiumNewsArticle, status: 'published' | 'draft') => {
    const res = await fetch(`/api/admin/news/${encodeURIComponent(art.id)}`, {
      method: 'PUT',
      headers: adminHeaders(true),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      notify('ok', `Article ${status === 'published' ? 'published' : 'moved to draft'}.`);
      await loadNews();
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Newspaper className="w-4 h-4 text-[#38BDF8]" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Daily News &amp; Editorial Feed Manager
              </h2>
              <p className="text-slate-400">
                Published articles appear inside the native dark-theme ExamRatio News Feed &amp; In-App Article Reader.
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Headline</label>
              <input
                type="text"
                required
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="e.g. RRB ALP CBT-2 Admit Card Link Active"
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as PremiumNewsCategory })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              >
                {NEWS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Short Summary</label>
            <input
              type="text"
              required
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              placeholder="1-2 lines summary for article cards"
              className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Full Official Details</label>
            <textarea
              rows={4}
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Complete notification schedule, eligibility & preparation guidance..."
              className="w-full p-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Exam Tags (comma-separated)</label>
              <input
                type="text"
                value={form.examTagsText}
                onChange={(e) => setForm({ ...form, examTagsText: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Source Name</label>
              <input
                type="text"
                value={form.sourceName}
                onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Official Portal URL (https://)</label>
              <input
                type="url"
                required
                value={form.sourceUrl}
                onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="block text-slate-400 mb-1">Article Image</label>
              <select
                value={NEWS_IMAGE_PRESETS.some((p) => p.url === form.imageUrl) ? form.imageUrl : ''}
                onChange={(e) => {
                  if (e.target.value) setForm({ ...form, imageUrl: e.target.value });
                }}
                className="w-full min-h-[34px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white mb-1"
              >
                <option value="">Custom / Uploaded URL</option>
                {NEWS_IMAGE_PRESETS.map((p) => (
                  <option key={p.url} value={p.url}>
                    {p.label}
                  </option>
                ))}
              </select>
              <label className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-dashed border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-between cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{uploadingImg ? 'Uploading...' : 'Upload Image'}</span>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadThumb}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Publish Date</label>
              <input
                type="date"
                value={form.publishedDate}
                onChange={(e) => setForm({ ...form, publishedDate: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'scheduled' | 'published' })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              >
                <option value="published">Published</option>
                <option value="scheduled">Scheduled</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Schedule Time (if scheduled)</label>
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy || uploadingImg}
              className="min-h-[40px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Newspaper className="w-4 h-4" />
              <span>{editingId ? 'Save Article Changes' : 'Publish News Article'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Articles List */}
      <div className="space-y-2.5">
        {articles.map((art) => (
          <div
            key={art.id}
            className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex flex-wrap items-start justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {art.imageUrl && (
                <img
                  src={art.imageUrl}
                  alt={art.headline}
                  className="w-16 h-16 rounded-lg object-cover border border-[#1E335E] shrink-0"
                />
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#2563EB]/20 text-[#38BDF8] text-[10px] font-bold">
                    {art.category}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      art.status === 'published'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {art.status}
                  </span>
                  <span className="font-mono-num text-slate-400">{art.publishedDate}</span>
                </div>
                <div className="font-bold text-white">{art.headline}</div>
                <p className="text-slate-400 line-clamp-1">{art.summary}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingId(art.id);
                  setForm({
                    headline: art.headline,
                    summary: art.summary,
                    content: art.content,
                    category: art.category,
                    examTagsText: art.examTags.join(', '),
                    imageUrl: art.imageUrl || '/media/news/govt_updates.jpg',
                    sourceName: art.sourceName,
                    sourceUrl: art.sourceUrl,
                    publishedDate: art.publishedDate,
                    scheduledAt: art.scheduledAt ? art.scheduledAt.slice(0, 16) : '',
                    status: art.status,
                  });
                }}
                className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => void quickSetStatus(art, art.status === 'published' ? 'draft' : 'published')}
                className="px-2.5 py-1 rounded-lg border border-[#1E335E] text-slate-200 cursor-pointer"
              >
                {art.status === 'published' ? 'Unpublish' : 'Publish'}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(art)}
                className="px-2.5 py-1 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
