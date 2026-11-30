import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Crown,
  History,
  ImagePlus,
  KeyRound,
  Lightbulb,
  ListOrdered,
  Loader2,
  Lock,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { pickLang, t } from '../data/i18n.ts';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import type {
  AiChatMessage,
  AiChatThread,
  AiExplainMode,
  AiQuestionContext,
  AiQuotaInfo,
  Language,
  VinodAiHistoryEntry,
  VinodAiProposedAction,
} from '../types/exam.ts';
import {
  AiApiError,
  compressImageToDataUrl,
  executeVedaAdminAction,
  getOrCreateClientId,
  requestAiExplanation,
  rollbackVedaAdminAction,
  streamAiExplanation,
  streamVedaAdminChat,
} from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

export function VedaAiSvgLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="veda-logo-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B1E49" />
          <stop offset="55%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="veda-logo-gold" x1="12" y1="10" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#veda-logo-bg)" />
      <rect x="1" y="1" width="46" height="46" rx="11" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="16" stroke="rgba(245,158,11,0.38)" strokeWidth="1" strokeDasharray="3 3" />
      <path
        d="M14.5 14L24 34L33.5 14"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 9.5L26.2 14.5L31.2 16.7L26.2 18.9L24 23.9L21.8 18.9L16.8 16.7L21.8 14.5L24 9.5Z"
        fill="url(#veda-logo-gold)"
      />
    </svg>
  );
}

interface AiDostPanelProps {
  lang: Language;
  studentToken: string | null;
  quota: AiQuotaInfo | null;
  onQuotaChange: (q: AiQuotaInfo) => void;
  onUpgradeToPremium: () => Promise<void>;
  upgradingPlan?: boolean;
  variant?: 'page' | 'drawer';
  pendingQuestion?: { context: AiQuestionContext; nonce: number } | null;
  onPendingConsumed?: () => void;
  onCloseDrawer?: () => void;
  onBackToHome?: () => void;
  threads: AiChatThread[];
  activeThreadId: string | null;
  onThreadsChange: React.Dispatch<React.SetStateAction<AiChatThread[]>>;
  onActiveThreadChange: (id: string | null) => void;
  mode: AiExplainMode;
  onModeChange: (m: AiExplainMode) => void;
  preferHinglish: boolean;
  onPreferHinglishChange: (v: boolean) => void;
  adminToken?: string | null;
  onAdminTokenChange?: (token: string | null) => void;
  onAppConfigRefresh?: () => Promise<void> | void;
}

interface AdminTurnItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionId?: string;
  proposedAction?: VinodAiProposedAction | null;
  executed?: boolean;
  rolledBack?: boolean;
  cancelled?: boolean;
  statusMessage?: string;
}

const ADMIN_QUICK_COMMANDS = [
  'Change app theme primary color to #10B981 Emerald & update tagline',
  'Update 12-Month subscription plan price to ₹399',
  'Add new exam SSC JE Civil with 100 questions and 60 minutes',
  'Send notification: New 2025 RRB & SSC PYQ Mock Series live',
  'Update leaderboard initial baseline pool to 25008',
  'Diagnose system health & PYQ library count',
];

const MODE_OPTIONS: Array<{
  id: AiExplainMode;
  icon: typeof Lightbulb;
  labelKey: string;
}> = [
  { id: 'beginner', icon: Lightbulb, labelKey: 'aiModeBeginner' },
  { id: 'trick', icon: Zap, labelKey: 'aiModeTrick' },
  { id: 'detailed', icon: BookOpen, labelKey: 'aiModeDetailed' },
  { id: 'step_by_step', icon: ListOrdered, labelKey: 'aiModeStepByStep' },
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--er-text)]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-[var(--er-bg)] border border-[var(--er-border)] font-mono-num text-[12px] text-[var(--er-accent-text)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function FormattedAiText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5 text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" aria-hidden="true" />;
        }

        if (line.startsWith('### ') || line.startsWith('## ')) {
          const clean = line.replace(/^#{2,3}\s+/, '');
          return (
            <div key={idx} className="pt-1 font-bold text-[var(--er-accent-text)] text-xs sm:text-sm">
              {renderInlineMarkdown(clean)}
            </div>
          );
        }

        if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
          const clean = line.slice(2).trim();
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0" />
              <div className="flex-1">{renderInlineMarkdown(clean)}</div>
            </div>
          );
        }

        const stepMatch = /^(\d+[.)]|Step\s*\d+[:.]?)\s+(.*)$/i.exec(line);
        if (stepMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="font-mono-num font-bold text-[var(--er-accent-text)] shrink-0">
                {stepMatch[1]}
              </span>
              <div className="flex-1">{renderInlineMarkdown(stepMatch[2])}</div>
            </div>
          );
        }

        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

function makeThreadTitle(text: string, hasImage: boolean, lang: Language): string {
  const trimmed = text.trim();
  if (trimmed) {
    return trimmed.length > 42 ? `${trimmed.slice(0, 42)}…` : trimmed;
  }
  if (hasImage) {
    return pickLang(lang, {
      en: 'Photo Question Doubt',
      hi: 'फोटो प्रश्न समाधान',
      bn: 'ছবির প্রশ্নের সমাধান',
      ta: 'புகைப்பட வினா தீர்வு',
    });
  }
  return pickLang(lang, {
    en: 'New Study Doubt',
    hi: 'नया अध्ययन प्रश्न',
    bn: 'নতুন প্রশ্ন',
    ta: 'புதிய சந்தேகம்',
  });
}

export function AiDostPanel({
  lang,
  studentToken,
  quota,
  onQuotaChange,
  onUpgradeToPremium,
  upgradingPlan = false,
  variant = 'page',
  pendingQuestion = null,
  onPendingConsumed,
  onCloseDrawer,
  onBackToHome,
  threads,
  activeThreadId,
  onThreadsChange,
  onActiveThreadChange,
  mode,
  onModeChange,
  preferHinglish,
  onPreferHinglishChange,
  adminToken = null,
  onAdminTokenChange,
  onAppConfigRefresh,
}: AiDostPanelProps) {
  const [panelRole, setPanelRole] = useState<'student' | 'admin'>('student');
  const [inputText, setInputText] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingStarted, setStreamingStarted] = useState(false);
  const [apiError, setApiError] = useState<{ message: string; code?: string } | null>(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [lastFailedThreadId, setLastFailedThreadId] = useState<string | null>(null);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  // VEDA AI Admin Mode state
  const [adminAuthMode, setAdminAuthMode] = useState<'twostep' | 'passcode'>('twostep');
  const [authStep, setAuthStep] = useState<1 | 2>(1);
  const [step1Token, setStep1Token] = useState<string | null>(null);
  const [passInput, setPassInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [adminTurns, setAdminTurns] = useState<AdminTurnItem[]>([
    {
      id: 'veda_admin_intro',
      role: 'assistant',
      text: 'Authorized Admin Mode active. You can instruct me in natural language to update branding/logo/theme, add exams, adjust subscription prices, publish banners or notifications, manage leaderboard settings, or run diagnostics. Every global modification shows a preview and asks confirmation before applying.',
    },
  ]);
  const [adminInput, setAdminInput] = useState('');
  const [adminStreaming, setAdminStreaming] = useState(false);
  const [adminExecutingId, setAdminExecutingId] = useState<string | null>(null);
  const [adminLogOpen, setAdminLogOpen] = useState(false);
  const [adminHistory, setAdminHistory] = useState<VinodAiHistoryEntry[]>([]);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const handledNonceRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const adminAbortRef = useRef<AbortController | null>(null);

  const voice = useVoiceAssistant(lang);

  const loadAdminHistory = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/vinod-ai/history', {
        headers: {
          'X-ExamRatio-Client': getOrCreateClientId(),
          Authorization: `Bearer ${adminToken}`,
        },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.history)) {
        setAdminHistory(data.history as VinodAiHistoryEntry[]);
      }
    } catch {
      // ignore
    }
  }, [adminToken]);

  useEffect(() => {
    if (panelRole === 'admin' && adminToken) {
      void loadAdminHistory();
    }
  }, [panelRole, adminToken, loadAdminHistory]);

  const activeThread = threads.find((th) => th.id === activeThreadId) || null;
  const activeMessages = activeThread?.messages || [];

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      adminAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeMessages.length, loading, streamingStarted]);

  const sendMessagesToAi = useCallback(
    async (
      targetThreadId: string,
      conversationMessages: AiChatMessage[],
      explainMode: AiExplainMode
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setStreamingStarted(false);
      setApiError(null);
      setLastFailedThreadId(null);

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const streamMsgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const streamCreatedAt = new Date().toISOString();
      let accumulated = '';
      let insertedBubble = false;

      const upsertStreamingBubble = (nextText: string) => {
        onThreadsChange((prev) =>
          prev.map((th) => {
            if (th.id !== targetThreadId) return th;
            const exists = th.messages.some((m) => m.id === streamMsgId);
            if (!exists) {
              return {
                ...th,
                mode: explainMode,
                updatedAt: new Date().toISOString(),
                messages: [
                  ...th.messages,
                  {
                    id: streamMsgId,
                    role: 'model',
                    text: nextText,
                    mode: explainMode,
                    createdAt: streamCreatedAt,
                  },
                ],
              };
            }
            return {
              ...th,
              mode: explainMode,
              updatedAt: new Date().toISOString(),
              messages: th.messages.map((m) =>
                m.id === streamMsgId ? { ...m, text: nextText } : m
              ),
            };
          })
        );
      };

      try {
        try {
          const streamRes = await streamAiExplanation(
            {
              messages: conversationMessages,
              mode: explainMode,
              lang,
              preferHinglish,
            },
            {
              onChunk: (delta) => {
                accumulated += delta;
                if (!insertedBubble) {
                  insertedBubble = true;
                  setStreamingStarted(true);
                }
                upsertStreamingBubble(accumulated);
              },
              onDone: (qInfo) => {
                onQuotaChange(qInfo);
              },
            },
            studentToken,
            controller.signal
          );
          if (streamRes.quota) {
            onQuotaChange(streamRes.quota);
          }
          if (!insertedBubble && streamRes.reply) {
            upsertStreamingBubble(streamRes.reply);
          }
          playSoundEffect('correct');
          triggerHaptic(8);
        } catch (streamErr) {
          if (streamErr instanceof AiApiError && streamErr.code === 'STREAM_UNSUPPORTED') {
            const res = await requestAiExplanation(
              {
                messages: conversationMessages,
                mode: explainMode,
                lang,
                preferHinglish,
              },
              studentToken
            );
            onQuotaChange(res.quota);
            upsertStreamingBubble(res.reply);
            playSoundEffect('correct');
            triggerHaptic(8);
          } else {
            throw streamErr;
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        playSoundEffect('wrong');
        if (err instanceof AiApiError) {
          if (err.quota) onQuotaChange(err.quota);
          setApiError({ message: err.message, code: err.code });
        } else {
          setApiError({
            message:
              err instanceof Error
                ? err.message
                : 'Unable to reach VEDA AI. Please try again.',
          });
        }
        setLastFailedThreadId(targetThreadId);
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setStreamingStarted(false);
      }
    },
    [lang, preferHinglish, studentToken, onQuotaChange, onThreadsChange]
  );

  const submitPrompt = useCallback(
    async (opts: {
      text: string;
      imageDataUrl?: string | null;
      questionContext?: AiQuestionContext;
      overrideMode?: AiExplainMode;
      forceNewThread?: boolean;
    }) => {
      const cleanText = opts.text.trim();
      const imageUrl = opts.imageDataUrl || undefined;
      if (!cleanText && !imageUrl && !opts.questionContext) return;
      if (loading || inFlightRef.current) return;

      voice.stopListening();
      const chosenMode = opts.overrideMode || mode;
      const nowIso = new Date().toISOString();

      const userMsg: AiChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text:
          cleanText ||
          (imageUrl
            ? pickLang(lang, {
                en: 'Please read this photo question and explain how to solve it.',
                hi: 'कृपया इस फोटो में दिए गए प्रश्न को पढ़कर हल समझाएं।',
                bn: 'দয়া করে ছবির প্রশ্নটি পড়ে সমাধান বুঝিয়ে দিন।',
                ta: 'தயவுசெய்து இந்தப் படத்தில் உள்ள வினாவைப் படித்து தீர்வை விளக்கவும்.',
              })
            : pickLang(lang, {
                en: 'Please explain this question to me clearly.',
                hi: 'कृपया मुझे यह प्रश्न आसान भाषा में समझाएं।',
                bn: 'দয়া করে এই প্রশ্নটি সহজভাবে বুঝিয়ে দিন।',
                ta: 'தயவுசெய்து இந்த வினாவை எளிமையாக விளக்கவும்.',
              })),
        imageDataUrl: imageUrl,
        questionContext: opts.questionContext,
        mode: chosenMode,
        createdAt: nowIso,
      };

      const shouldCreateNew = opts.forceNewThread || !activeThread;
      let targetThreadId: string;
      let nextMessages: AiChatMessage[];

      if (shouldCreateNew) {
        targetThreadId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        nextMessages = [userMsg];
        const titleSource = opts.questionContext?.questionText || userMsg.text;
        const newThread: AiChatThread = {
          id: targetThreadId,
          title: makeThreadTitle(titleSource, Boolean(imageUrl), lang),
          createdAt: nowIso,
          updatedAt: nowIso,
          mode: chosenMode,
          messages: nextMessages,
        };
        onThreadsChange((prev) => [newThread, ...prev].slice(0, 30));
        onActiveThreadChange(targetThreadId);
      } else {
        targetThreadId = activeThread.id;
        nextMessages = [...activeThread.messages, userMsg];
        onThreadsChange((prev) =>
          prev.map((th) =>
            th.id === targetThreadId
              ? {
                  ...th,
                  updatedAt: nowIso,
                  mode: chosenMode,
                  messages: nextMessages,
                }
              : th
          )
        );
      }

      setInputText('');
      setPendingImageUrl(null);
      setImageError('');
      await sendMessagesToAi(targetThreadId, nextMessages, chosenMode);
    },
    [
      activeThread,
      lang,
      loading,
      mode,
      onActiveThreadChange,
      onThreadsChange,
      sendMessagesToAi,
      voice,
    ]
  );

  // Auto-trigger explanation when opened via "AI Explain" button on any question
  useEffect(() => {
    if (!pendingQuestion || pendingQuestion.nonce === handledNonceRef.current) return;
    handledNonceRef.current = pendingQuestion.nonce;

    const ctx = pendingQuestion.context;
    const modePromptMap: Record<AiExplainMode, Record<Language, string>> = {
      beginner: {
        en: 'Explain this exam question to me like a beginner from basic concepts.',
        hi: 'मुझे यह प्रश्न बिल्कुल बेसिक से आसान भाषा में समझाएं।',
        bn: 'একদম শুরু থেকে সহজ ভাষায় এই প্রশ্নটি বুঝিয়ে দাও।',
        ta: 'இந்த வினாவை அடிப்படையிலிருந்து எளிமையாக விளக்கவும்.',
      },
      trick: {
        en: 'Show me the fastest SSC/Railway exam shortcut trick for this question.',
        hi: 'इस प्रश्न को हल करने की सबसे तेज़ SSC/रेलवे शॉर्ट ट्रिक बताएं।',
        bn: 'এই প্রশ্নটি সমাধানের দ্রুততম SSC/রেলওয়ে শর্ট ট্রিক দেখাও।',
        ta: 'இந்த வினாவிற்கான விரைவான SSC/ரயில்வே குறுக்குவழித் தந்திரத்தைக் காட்டு.',
      },
      detailed: {
        en: 'Give me a complete detailed explanation with concept, formula, and common traps.',
        hi: 'इस प्रश्न की पूरी विस्तृत व्याख्या, सूत्र और मुख्य सावधानियां बताएं।',
        bn: 'সূত্র ও গুরুত্বপূর্ণ সতর্কতাসহ এই প্রশ্নের বিস্তারিত ব্যাখ্যা দাও।',
        ta: 'கருத்து, சூத்திரம் மற்றும் பொதுவான தவறுகளுடன் விரிவான விளக்கம் தாருங்கள்.',
      },
      step_by_step: {
        en: 'Solve this question step by step without skipping any calculation step.',
        hi: 'बिना कोई स्टेप छोड़े इस प्रश्न को स्टेप बाय स्टेप हल करके समझाएं।',
        bn: 'কোনো গণনার ধাপ বাদ না দিয়ে ধাপে ধাপে প্রশ্নটি সমাধান করে বোঝাও।',
        ta: 'எந்தக் கணக்கீட்டுப் படியையும் தவிர்க்காமல் படிப்படியாகத் தீர்க்கவும்.',
      },
    };

    void submitPrompt({
      text: modePromptMap[mode][lang],
      questionContext: ctx,
      overrideMode: mode,
      forceNewThread: true,
    }).finally(() => {
      onPendingConsumed?.();
    });
  }, [pendingQuestion, mode, lang, submitPrompt, onPendingConsumed]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPendingImageUrl(dataUrl);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  const handleVoiceToggle = () => {
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    const baseText = inputText.trim();
    voice.startListening((transcript) => {
      setInputText(baseText ? `${baseText} ${transcript}` : transcript);
    });
  };

  const handleRetryLast = () => {
    const targetId = lastFailedThreadId || activeThread?.id;
    const thread = threads.find((th) => th.id === targetId);
    if (!thread || thread.messages.length === 0) return;
    void sendMessagesToAi(thread.id, thread.messages, mode);
  };

  const handleQuickFollowUp = (promptText: string, switchMode?: AiExplainMode) => {
    if (switchMode) onModeChange(switchMode);
    void submitPrompt({
      text: promptText,
      overrideMode: switchMode || mode,
      forceNewThread: false,
    });
  };

  // Admin unlock handler
  const handleAdminUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passInput.trim() || authBusy) return;
    setAuthError('');
    setAuthBusy(true);
    try {
      if (adminAuthMode === 'passcode') {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: passInput.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.token) {
          setAuthError(data?.error || 'Incorrect administrator passcode.');
          playSoundEffect('wrong');
          return;
        }
        playSoundEffect('unlock');
        setPassInput('');
        onAdminTokenChange?.(String(data.token));
        return;
      }

      if (authStep === 1) {
        const res = await fetch('/api/admin/login/step1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: passInput }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.step1Token) {
          setAuthError(data?.error || 'Step 1 password rejected.');
          playSoundEffect('wrong');
          return;
        }
        playSoundEffect('correct');
        setStep1Token(String(data.step1Token));
        setPassInput('');
        setAuthStep(2);
      } else {
        const res = await fetch('/api/admin/login/step2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step1Token, password: passInput }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.token) {
          setAuthError(data?.error || 'Step 2 password rejected.');
          playSoundEffect('wrong');
          return;
        }
        playSoundEffect('unlock');
        setPassInput('');
        setStep1Token(null);
        setAuthStep(1);
        onAdminTokenChange?.(String(data.token));
      }
    } catch {
      setAuthError('Network error while verifying admin session.');
    } finally {
      setAuthBusy(false);
    }
  };

  // VEDA AI Admin Streaming Command
  const handleSendAdminCommand = async (overrideText?: string) => {
    const clean = (overrideText ?? adminInput).trim();
    if (!clean || !adminToken || adminStreaming) return;

    const userTurnId = `adm-u-${Date.now()}`;
    const assistantTurnId = `adm-a-${Date.now() + 1}`;
    const priorHistory = adminTurns.slice(-6).map((t) => ({
      role: (t.role === 'user' ? 'user' : 'model') as 'user' | 'model',
      text: t.text,
    }));

    setAdminTurns((prev) => [
      ...prev,
      { id: userTurnId, role: 'user', text: clean },
      { id: assistantTurnId, role: 'assistant', text: '' },
    ]);
    if (!overrideText) setAdminInput('');
    setAdminStreaming(true);

    adminAbortRef.current?.abort();
    const controller = new AbortController();
    adminAbortRef.current = controller;

    let acc = '';
    try {
      const done = await streamVedaAdminChat(
        { prompt: clean, history: priorHistory },
        {
          onChunk: (delta) => {
            acc += delta;
            setAdminTurns((prev) =>
              prev.map((t) => (t.id === assistantTurnId ? { ...t, text: acc } : t))
            );
          },
          onDone: (res) => {
            setAdminTurns((prev) =>
              prev.map((t) =>
                t.id === assistantTurnId
                  ? {
                      ...t,
                      text: res.reply || acc,
                      actionId: res.actionId,
                      proposedAction: res.proposedAction,
                    }
                  : t
              )
            );
          },
        },
        adminToken,
        controller.signal
      );
      setAdminTurns((prev) =>
        prev.map((t) =>
          t.id === assistantTurnId
            ? {
                ...t,
                text: done.reply || acc,
                actionId: done.actionId,
                proposedAction: done.proposedAction,
              }
            : t
        )
      );
      playSoundEffect('correct');
      void loadAdminHistory();
    } catch (err) {
      if (controller.signal.aborted) return;
      const errMsg = err instanceof Error ? err.message : 'Veda AI Admin request failed.';
      setAdminTurns((prev) =>
        prev.map((t) =>
          t.id === assistantTurnId ? { ...t, text: acc || errMsg } : t
        )
      );
      if (err instanceof AiApiError && err.status === 401) {
        onAdminTokenChange?.(null);
      }
      playSoundEffect('wrong');
    } finally {
      setAdminStreaming(false);
    }
  };

  const handleConfirmAdminAction = async (turn: AdminTurnItem) => {
    if (!adminToken || !turn.proposedAction || adminExecutingId) return;
    setAdminExecutingId(turn.id);
    try {
      const res = await executeVedaAdminAction(
        {
          actionId: turn.actionId,
          confirmed: true,
          proposedAction: turn.proposedAction,
        },
        adminToken
      );
      setAdminTurns((prev) =>
        prev.map((t) =>
          t.id === turn.id
            ? {
                ...t,
                executed: true,
                statusMessage: res.message || 'Applied globally for all users.',
              }
            : t
        )
      );
      playSoundEffect('complete');
      await onAppConfigRefresh?.();
      void loadAdminHistory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Execution failed.';
      setAdminTurns((prev) =>
        prev.map((t) => (t.id === turn.id ? { ...t, statusMessage: msg } : t))
      );
      playSoundEffect('wrong');
    } finally {
      setAdminExecutingId(null);
    }
  };

  const handleRollbackAdminAction = async (actionId: string, turnId?: string) => {
    if (!adminToken || !actionId || adminExecutingId) return;
    setAdminExecutingId(turnId || actionId);
    try {
      const res = await rollbackVedaAdminAction(actionId, adminToken);
      if (turnId) {
        setAdminTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? { ...t, rolledBack: true, statusMessage: res.message || 'Rolled back cleanly.' }
              : t
          )
        );
      }
      playSoundEffect('correct');
      await onAppConfigRefresh?.();
      void loadAdminHistory();
    } catch (err) {
      playSoundEffect('wrong');
      if (turnId) {
        setAdminTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? { ...t, statusMessage: err instanceof Error ? err.message : 'Rollback failed.' }
              : t
          )
        );
      }
    } finally {
      setAdminExecutingId(null);
    }
  };

  const starterPrompts = [
    pickLang(lang, {
      en: 'Teach me the fastest Percentage to Fraction trick for SSC CGL',
      hi: 'SSC CGL के लिए Percentage से Fraction वाली सबसे तेज़ ट्रिक सिखाओ',
      bn: 'SSC CGL-এর জন্য Percentage থেকে Fraction-এর দ্রুততম ট্রিক শেখাও',
      ta: 'SSC CGL தேர்வுக்கான சதவீதம்-பின்னம் விரைவுத் தந்திரத்தைக் கற்றுக்கொடு',
    }),
    pickLang(lang, {
      en: 'Explain Time & Work LCM method like a beginner with 1 example',
      hi: 'Time & Work का LCM तरीका बिल्कुल बेसिक से 1 उदाहरण के साथ समझाओ',
      bn: 'একটি উদাহরণসহ একদম সহজভাবে Time & Work-এর LCM পদ্ধতি বোঝাও',
      ta: 'Time & Work LCM முறையை 1 எடுத்துக்காட்டுடன் அடிப்படையிலிருந்து விளக்கு',
    }),
    pickLang(lang, {
      en: 'How to avoid traps in Syllogism "Only a few" questions?',
      hi: 'Syllogism के "Only a few" प्रश्नों में गलती से कैसे बचें?',
      bn: 'Syllogism-এর "Only a few" প্রশ্নে ভুল এড়ানোর উপায় কী?',
      ta: 'Syllogism "Only a few" வினாக்களில் தவறுகளைத் தவிர்ப்பது எப்படி?',
    }),
  ];

  const isDrawer = variant === 'drawer';
  const showSidebar = !isDrawer;
  const isFullScreenPage = !isDrawer && Boolean(onBackToHome);

  const commitRenameThread = (threadId: string) => {
    const clean = editingTitle.trim();
    if (clean) {
      onThreadsChange((prev) =>
        prev.map((item) =>
          item.id === threadId ? { ...item, title: clean, updatedAt: new Date().toISOString() } : item
        )
      );
    }
    setEditingThreadId(null);
    setEditingTitle('');
  };

  return (
    <div
      className={`flex flex-col ${
        isDrawer
          ? 'h-full max-h-[90vh] bg-[var(--er-bg)] text-[var(--er-text)]'
          : isFullScreenPage
          ? 'h-[100dvh] w-full bg-[var(--er-bg)] text-[var(--er-text)] overflow-hidden'
          : 'rounded-[20px] border border-[var(--er-border)] bg-[var(--er-card)] shadow-2xl overflow-hidden min-h-[620px] lg:h-[calc(100vh-170px)]'
      }`}
    >
      {/* Top Bar */}
      <div className="px-4 sm:px-5 py-3 bg-[var(--er-card)] border-b border-[var(--er-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {!isDrawer && onBackToHome && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onBackToHome();
              }}
              aria-label="Back to Home"
              className="er-press-btn min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span className="hidden sm:inline">Back to Home</span>
            </button>
          )}
          <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0">
            <VedaAiSvgLogo className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--er-text)] truncate">
                {t(lang, 'navAiDost')}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[var(--er-success)]/15 border border-[var(--er-success)]/40 text-[10px] font-semibold text-[var(--er-success)]">
                {pickLang(lang, {
                  en: 'AI Solutions',
                  hi: 'AI सॉल्यूशंस',
                  bn: 'AI সমাধান',
                  ta: 'AI தீர்வுகள்',
                })}
              </span>
            </div>
            <p className="text-[11px] text-[var(--er-text-muted)] truncate">
              {pickLang(lang, {
                en: 'SSC & Railway Doubts · Photo Solver · Study Companion',
                hi: 'SSC व रेलवे डाउट्स · फोटो सॉल्वर · पर्सनल ट्यूटर',
                bn: 'SSC ও রেলওয়ে সমাধান · ফটো সলভার · শর্ট ট্রিক',
                ta: 'SSC & ரயில்வே சந்தேகங்கள் · புகைப்படத் தீர்வு',
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Student / Admin Mode Switcher */}
          {onAdminTokenChange && (
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setPanelRole('student');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  panelRole === 'student'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setPanelRole('admin');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  panelRole === 'admin'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {adminToken ? <ShieldCheck className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                <span>Admin</span>
              </button>
            </div>
          )}

          {panelRole === 'student' && (lang === 'en' || lang === 'hi') && (
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                onPreferHinglishChange(!preferHinglish);
              }}
              title={pickLang(lang, {
                en: 'Toggle friendly Hinglish conversation style',
                hi: 'दोस्ताना Hinglish शैली बदलें',
                bn: 'Hinglish শৈলী পরিবর্তন করুন',
                ta: 'Hinglish நடையை மாற்று',
              })}
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                preferHinglish
                  ? 'border-[#2563EB]/50 bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                  : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
              }`}
            >
              <span>Hinglish</span>
              <span>{preferHinglish ? 'ON' : 'OFF'}</span>
            </button>
          )}

          {panelRole === 'student' && quota && (
            <div
              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-semibold font-mono-num inline-flex items-center gap-1.5 ${
                quota.isPremium
                  ? 'border-[#2563EB]/50 bg-[#2563EB]/12 text-[var(--er-accent-text)]'
                  : quota.remaining === 0
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-400'
                  : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
              }`}
            >
              {quota.isPremium ? (
                <>
                  <Crown className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                  <span>
                    {pickLang(lang, {
                      en: 'Premium · Unlimited*',
                      hi: 'प्रीमियम · असीमित*',
                      bn: 'প্রিমিয়াম · আনলিমিটেড*',
                      ta: 'பிரீமியம் · வரம்பற்ற*',
                    })}
                  </span>
                </>
              ) : (
                <span>
                  {quota.remaining}/{quota.dailyLimit}{' '}
                  {pickLang(lang, {
                    en: 'free today',
                    hi: 'आज शेष',
                    bn: 'আজ বাকি',
                    ta: 'இன்று மீதி',
                  })}
                </span>
              )}
            </div>
          )}

          {panelRole === 'student' && quota && !quota.isPremium && (
            <button
              type="button"
              onClick={() => void onUpgradeToPremium()}
              disabled={upgradingPlan}
              className="er-btn-primary min-h-[34px] px-3 py-1 rounded-xl text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>
                {upgradingPlan
                  ? '...'
                  : pickLang(lang, {
                      en: 'Go Premium',
                      hi: 'प्रीमियम लें',
                      bn: 'প্রিমিয়াম নিন',
                      ta: 'பிரீமியம் பெறு',
                    })}
              </span>
            </button>
          )}

          {panelRole === 'student' && (
            <>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setMobileHistoryOpen((o) => !o);
                }}
                className={`er-press-btn ${
                  showSidebar ? 'lg:hidden' : ''
                } min-h-[34px] px-2.5 py-1 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[11px] font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer`}
              >
                <History className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                <span>
                  {pickLang(lang, {
                    en: `History (${threads.length})`,
                    hi: `इतिहास (${threads.length})`,
                    bn: `ইতিহাস (${threads.length})`,
                    ta: `வரலாறு (${threads.length})`,
                  })}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onActiveThreadChange(null);
                  setApiError(null);
                  setMobileHistoryOpen(false);
                }}
                className="er-press-btn min-h-[34px] px-2.5 py-1 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50 text-[11px] font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                <span className="hidden sm:inline">
                  {pickLang(lang, {
                    en: 'New Chat',
                    hi: 'नई चैट',
                    bn: 'নতুন চ্যাট',
                    ta: 'புதிய உரையாடல்',
                  })}
                </span>
              </button>
            </>
          )}

          {panelRole === 'admin' && adminToken && (
            <>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setAdminLogOpen((o) => !o);
                }}
                className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#38BDF8]/45 bg-[#2563EB]/15 text-[11px] font-semibold text-[#38BDF8] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>Activity Log ({adminHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onAdminTokenChange?.(null)}
                className="min-h-[34px] px-2.5 py-1 rounded-xl border border-rose-500/40 bg-rose-500/10 text-[11px] font-semibold text-rose-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                <span>Lock Admin</span>
              </button>
            </>
          )}

          {isDrawer && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label={pickLang(lang, {
                en: 'Close VEDA AI',
                hi: 'VEDA AI बंद करें',
                bn: 'VEDA AI বন্ধ করুন',
                ta: 'VEDA AI-ஐ மூடு',
              })}
              className="er-press-icon min-h-[34px] min-w-[34px] rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ADMIN MODE WORKSPACE */}
      {panelRole === 'admin' ? (
        !adminToken ? (
          <div className="flex-1 flex items-center justify-center p-6 bg-[var(--er-bg)]">
            <form
              onSubmit={handleAdminUnlockSubmit}
              className="w-full max-w-md rounded-2xl border border-[#1E335E] bg-[#060D1E] text-slate-100 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#2563EB]/20 border border-[#38BDF8]/50 text-[#38BDF8] flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Authorize VEDA AI Admin Mode</h3>
                  <p className="text-[11px] text-slate-400">
                    Global changes require admin verification. No secrets are ever shared with the AI.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B1630] border border-[#1E335E] text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setAdminAuthMode('twostep');
                    setAuthStep(1);
                    setStep1Token(null);
                    setAuthError('');
                  }}
                  className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                    adminAuthMode === 'twostep' ? 'bg-[#2563EB] text-white' : 'text-slate-400'
                  }`}
                >
                  2-Step Key {adminAuthMode === 'twostep' ? `(Step ${authStep}/2)` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminAuthMode('passcode');
                    setAuthError('');
                  }}
                  className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                    adminAuthMode === 'passcode' ? 'bg-[#2563EB] text-white' : 'text-slate-400'
                  }`}
                >
                  Master Passcode
                </button>
              </div>

              <input
                type="password"
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                required
                placeholder={
                  adminAuthMode === 'passcode'
                    ? 'Enter admin passcode...'
                    : authStep === 1
                    ? 'Enter Step 1 developer password...'
                    : 'Enter Step 2 developer password...'
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B1630] border border-[#1E335E] focus:border-[#38BDF8] text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />

              {authError && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[42px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {authBusy
                  ? 'Verifying...'
                  : adminAuthMode === 'twostep' && authStep === 1
                  ? 'Verify Step 1 →'
                  : 'Unlock VEDA AI Admin Control'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 bg-[#060D1E] text-slate-100">
            {/* Quick Admin Action Chips */}
            <div className="px-4 py-2.5 bg-[#081126] border-b border-[#1E335E] flex items-center gap-2 overflow-x-auto shrink-0">
              {ADMIN_QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={adminStreaming}
                  onClick={() => void handleSendAdminCommand(cmd)}
                  className="px-3 py-1 rounded-lg border border-[#1E335E] hover:border-[#38BDF8]/60 bg-[#0B1630] text-[11px] font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {adminLogOpen && (
              <div className="p-3 bg-[#0B1630] border-b border-[#1E335E] max-h-48 overflow-y-auto space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#38BDF8]">Recent Admin Activity &amp; Rollbacks</span>
                  <button
                    type="button"
                    onClick={() => setAdminLogOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {adminHistory.length === 0 ? (
                  <p className="text-slate-400 text-[11px]">No global admin actions recorded yet.</p>
                ) : (
                  adminHistory.slice(0, 10).map((h) => (
                    <div
                      key={h.id}
                      className="p-2 rounded-lg bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{h.summary || h.prompt}</div>
                        <div className="text-[10px] font-mono-num text-slate-400">
                          {h.actionType || 'CHAT'} · {new Date(h.createdAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      {h.executed && !h.rolledBack && (
                        <button
                          type="button"
                          onClick={() => void handleRollbackAdminAction(h.id)}
                          className="px-2.5 py-1 rounded border border-[#38BDF8]/40 text-[#38BDF8] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Rollback
                        </button>
                      )}
                      {h.rolledBack && (
                        <span className="text-[10px] text-amber-300 font-bold shrink-0">ROLLED BACK</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Streamed Admin Conversation */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {adminTurns.map((turn) => (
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
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                      {turn.role === 'user' ? 'Authorized Admin' : 'VEDA AI Admin Controller'}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {turn.text ? (
                        turn.text
                      ) : adminStreaming ? (
                        <span className="inline-flex items-center gap-2 text-[#38BDF8] font-medium">
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Processing admin instruction...</span>
                        </span>
                      ) : (
                        ''
                      )}
                    </div>

                    {turn.proposedAction && (
                      <div className="p-3 rounded-lg bg-[#060D1E] border border-[#38BDF8]/40 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-num text-[11px] font-bold text-[#38BDF8]">
                            Action: {turn.proposedAction.actionType}
                          </span>
                          {turn.proposedAction.destructive && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Destructive / Confirmation Required
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-white">{turn.proposedAction.summary}</div>
                        {turn.proposedAction.previewLines.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-300">
                            {turn.proposedAction.previewLines.map((pl, idx) => (
                              <li key={idx}>{pl}</li>
                            ))}
                          </ul>
                        )}

                        {turn.statusMessage && (
                          <div className="text-[11px] font-semibold text-emerald-400">
                            {turn.statusMessage}
                          </div>
                        )}

                        {turn.executed && !turn.rolledBack ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Applied Globally
                            </span>
                            {turn.actionId && (
                              <button
                                type="button"
                                disabled={adminExecutingId === turn.id}
                                onClick={() => void handleRollbackAdminAction(turn.actionId!, turn.id)}
                                className="px-2.5 py-1 rounded-lg border border-amber-400/50 text-amber-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Undo Change
                              </button>
                            )}
                          </div>
                        ) : turn.rolledBack ? (
                          <span className="text-amber-300 text-[11px] font-bold">Rolled Back</span>
                        ) : turn.cancelled ? (
                          <span className="text-slate-400 italic text-[11px]">Cancelled before applying.</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={adminExecutingId === turn.id}
                              onClick={() => void handleConfirmAdminAction(turn)}
                              className="min-h-[34px] px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>
                                {adminExecutingId === turn.id ? 'Applying...' : 'Confirm & Apply Globally'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={adminExecutingId === turn.id}
                              onClick={() =>
                                setAdminTurns((prev) =>
                                  prev.map((t) => (t.id === turn.id ? { ...t, cancelled: true } : t))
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
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendAdminCommand();
              }}
              className="p-3 bg-[#0B1630] border-t border-[#1E335E] flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={adminInput}
                onChange={(e) => setAdminInput(e.target.value)}
                placeholder="Instruct VEDA AI Admin: change theme, update price, add exam, send notification..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] focus:border-[#38BDF8] text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={adminStreaming || !adminInput.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{adminStreaming ? 'Streaming...' : 'Execute'}</span>
              </button>
            </form>
          </div>
        )
      ) : (
        <>
          {/* 4 Explanation Mode Selector Strip */}
          <div className="px-4 sm:px-5 py-2.5 bg-[var(--er-elevated)] border-b border-[var(--er-border)] flex items-center gap-2 overflow-x-auto shrink-0">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onModeChange(opt.id);
                  }}
                  aria-pressed={active}
                  className={`er-press-btn min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white font-bold'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)] hover:border-[#2563EB]/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t(lang, opt.labelKey)}</span>
                </button>
              );
            })}
          </div>

          {/* Main Split: Optional Chat History Sidebar + Chat Body */}
          <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {(showSidebar || mobileHistoryOpen) && (
          <aside
            className={`${
              mobileHistoryOpen
                ? 'absolute inset-y-0 left-0 z-20 w-72 shadow-2xl'
                : 'hidden lg:flex w-64 shrink-0'
            } flex flex-col bg-[var(--er-elevated)] border-r border-[var(--er-border)]`}
          >
            <div className="p-3 border-b border-[var(--er-border)] flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                {pickLang(lang, {
                  en: 'Chat History',
                  hi: 'पिछली चैट',
                  bn: 'চ্যাট ইতিহাস',
                  ta: 'அரட்டை வரலாறு',
                })}
              </span>
              {mobileHistoryOpen && (
                <button
                  type="button"
                  onClick={() => setMobileHistoryOpen(false)}
                  className="p-1 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {threads.length === 0 ? (
                <p className="text-xs text-[var(--er-text-muted)] p-3 text-center">
                  {pickLang(lang, {
                    en: 'Your past doubts will appear here.',
                    hi: 'आपके पिछले प्रश्न यहाँ सहेजे जाएंगे।',
                    bn: 'আপনার আগের প্রশ্নগুলি এখানে সংরক্ষিত হবে।',
                    ta: 'உங்கள் முந்தைய சந்தேகங்கள் இங்கே சேமிக்கப்படும்.',
                  })}
                </p>
              ) : (
                threads.map((th) => {
                  const isActive = th.id === activeThreadId;
                  const isEditing = editingThreadId === th.id;
                  return (
                    <div
                      key={th.id}
                      className={`group rounded-xl border transition-colors flex items-center justify-between gap-1 p-2 ${
                        isActive
                          ? 'border-[#2563EB]/60 bg-[var(--er-card-alt)]'
                          : 'border-transparent hover:bg-[var(--er-card)]'
                      }`}
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRenameThread(th.id);
                          }}
                          className="flex-1 flex items-center gap-1 min-w-0"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingThreadId(null);
                                setEditingTitle('');
                              }
                            }}
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[#2563EB] bg-[var(--er-bg)] text-xs text-[var(--er-text)] focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save chat title"
                            className="p-1 rounded-lg text-emerald-500 hover:bg-emerald-500/15 cursor-pointer shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingThreadId(null);
                              setEditingTitle('');
                            }}
                            aria-label="Cancel rename"
                            className="p-1 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              playSoundEffect('click');
                              onActiveThreadChange(th.id);
                              onModeChange(th.mode);
                              setApiError(null);
                              setMobileHistoryOpen(false);
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div
                              className={`text-xs font-semibold truncate ${
                                isActive ? 'text-[var(--er-accent-text)]' : 'text-[var(--er-text)]'
                              }`}
                            >
                              {th.title}
                            </div>
                            <div className="text-[10px] text-[var(--er-text-muted)] font-mono-num mt-0.5">
                              {th.messages.length}{' '}
                              {pickLang(lang, {
                                en: 'msgs',
                                hi: 'संदेश',
                                bn: 'বার্তা',
                                ta: 'செய்திகள்',
                              })}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playSoundEffect('click');
                              setEditingThreadId(th.id);
                              setEditingTitle(th.title);
                            }}
                            aria-label="Rename chat"
                            className="p-1.5 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-accent-text)] opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playSoundEffect('click');
                              onThreadsChange((prev) => prev.filter((item) => item.id !== th.id));
                              if (activeThreadId === th.id) {
                                onActiveThreadChange(null);
                              }
                            }}
                            aria-label="Delete chat"
                            className="p-1.5 rounded-lg text-[var(--er-text-muted)] hover:text-rose-500 opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Messages + Composer Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--er-bg)]">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {activeMessages.length === 0 ? (
              <div className="max-w-xl mx-auto py-4 sm:py-6 space-y-5">
                <div className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] er-diagonal-pattern border border-[var(--er-border)] space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl overflow-hidden flex items-center justify-center shrink-0">
                      <VedaAiSvgLogo className="w-11 h-11" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[var(--er-text)]">
                        {pickLang(lang, {
                          en: 'Hey friend! I am VEDA AI.',
                          hi: 'नमस्ते दोस्त! मैं हूँ VEDA AI।',
                          bn: 'হ্যালো বন্ধু! আমি VEDA AI।',
                          ta: 'வணக்கம் நண்பா! நான் VEDA AI.',
                        })}
                      </h3>
                      <p className="text-xs font-semibold text-[var(--er-accent-text)]">
                        {pickLang(lang, {
                          en: 'AI Solutions · Personal SSC & Railway Study Companion',
                          hi: 'AI सॉल्यूशंस · SSC व रेलवे की तैयारी के लिए आपका ट्यूटर',
                          bn: 'AI সমাধান · SSC ও রেলওয়ে পরীক্ষার ব্যক্তিগত বন্ধু',
                          ta: 'AI தீர்வுகள் · SSC & ரயில்வே தேர்வு நண்பன்',
                        })}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
                    {pickLang(lang, {
                      en: 'Type any question, speak using the mic, or snap/upload a photo of a tough Maths, Reasoning, Science or GK problem. Ask follow-up questions as many times as you like until the concept clicks!',
                      hi: 'कोई भी प्रश्न लिखें, माइक से बोलें या किताब/कॉपी की फोटो अपलोड करें। जब तक कॉन्सेप्ट पूरी तरह समझ न आए, बेझिझक दोबारा पूछें!',
                      bn: 'যেকোনো প্রশ্ন লিখুন, মাইকে বলুন অথবা বইয়ের প্রশ্নের ছবি আপলোড করুন। ধারণা পুরোপুরি পরিষ্কার না হওয়া পর্যন্ত নির্দ্বিধায় ফলো-আপ প্রশ্ন করুন!',
                      ta: 'எந்த வினாவையும் தட்டச்சு செய்யலாம், மைக்கில் பேசலாம் அல்லது புத்தக வினாவின் புகைப்படத்தைப் பதிவேற்றலாம். கருத்து தெளிவாகும் வரை எத்தனை முறை வேண்டுமானாலும் கேட்கலாம்!',
                    })}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--er-text-muted)]">
                    {pickLang(lang, {
                      en: 'Try asking:',
                      hi: 'इनसे शुरुआत करें:',
                      bn: 'এগুলো জিজ্ঞাসা করে দেখুন:',
                      ta: 'இவற்றைக் கேட்டுப் பாருங்கள்:',
                    })}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {starterPrompts.map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          playSoundEffect('click');
                          void submitPrompt({ text: sp });
                        }}
                        className="text-left p-3.5 rounded-2xl bg-[var(--er-card)] hover:bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB]/60 text-xs sm:text-sm text-[var(--er-text-secondary)] hover:text-[var(--er-text)] transition-colors cursor-pointer"
                      >
                        “{sp}”
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeMessages.map((msg, mIdx) => {
                const isUser = msg.role === 'user';
                const isLastModel =
                  !isUser && mIdx === activeMessages.length - 1 && !loading;
                const isSpeaking = voice.speakingMessageId === msg.id;
                const prevUserMsg = mIdx > 0 ? activeMessages[mIdx - 1] : null;
                const hasOfficialKey =
                  !isUser &&
                  prevUserMsg?.questionContext &&
                  typeof prevUserMsg.questionContext.correctIndex === 'number';

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[82%] rounded-[18px] p-3.5 sm:p-4 space-y-2.5 border ${
                        isUser
                          ? 'bg-[var(--er-card-alt)] border-[#2563EB]/40 text-[var(--er-text)]'
                          : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                          {isUser ? (
                            <span className="text-[var(--er-accent-text)]">
                              {pickLang(lang, {
                                en: 'You',
                                hi: 'आप',
                                bn: 'আপনি',
                                ta: 'நீங்கள்',
                              })}
                            </span>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                              <span className="text-[var(--er-accent-text)]">VEDA AI</span>
                              <span className="px-2 py-0.5 rounded-md bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px] font-medium text-[var(--er-text-muted)]">
                                {pickLang(lang, {
                                  en: 'AI Explanation',
                                  hi: 'AI व्याख्या',
                                  bn: 'AI ব্যাখ্যা',
                                  ta: 'AI விளக்கம்',
                                })}
                              </span>
                              {hasOfficialKey && prevUserMsg?.questionContext?.options && (
                                <span className="px-2 py-0.5 rounded-md bg-[var(--er-success)]/12 border border-[var(--er-success)]/40 text-[10px] font-semibold text-[var(--er-success)]">
                                  {pickLang(lang, {
                                    en: `Official Key: Opt ${String.fromCharCode(65 + (prevUserMsg.questionContext.correctIndex ?? 0))}`,
                                    hi: `आधिकारिक उत्तर: विकल्प ${String.fromCharCode(65 + (prevUserMsg.questionContext.correctIndex ?? 0))}`,
                                    bn: `অফিসিয়াল উত্তর: ${String.fromCharCode(65 + (prevUserMsg.questionContext.correctIndex ?? 0))}`,
                                    ta: `அதிகாரப்பூர்வ விடை: ${String.fromCharCode(65 + (prevUserMsg.questionContext.correctIndex ?? 0))}`,
                                  })}
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        {!isUser && voice.ttsSupported && (
                          <button
                            type="button"
                            onClick={() => voice.toggleSpeakMessage(msg.id, msg.text)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              isSpeaking
                                ? 'border-[#2563EB] bg-[#2563EB] text-white font-bold'
                                : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                            }`}
                          >
                            {isSpeaking ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>
                                  {pickLang(lang, {
                                    en: 'Stop',
                                    hi: 'रोकें',
                                    bn: 'থামুন',
                                    ta: 'நிறுத்து',
                                  })}
                                </span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3" />
                                <span>
                                  {pickLang(lang, {
                                    en: 'Listen',
                                    hi: 'सुनें',
                                    bn: 'শুনুন',
                                    ta: 'கேள்',
                                  })}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {msg.questionContext && (
                        <div className="p-3 rounded-xl bg-[var(--er-bg)] border border-[var(--er-border)] text-xs space-y-1">
                          <div className="text-[11px] font-semibold text-[var(--er-accent-text)]">
                            {msg.questionContext.topic || 'Exam Question'}
                            {msg.questionContext.examName
                              ? ` · ${msg.questionContext.examName}${
                                  msg.questionContext.examYear
                                    ? ` ${msg.questionContext.examYear}`
                                    : ''
                                }`
                              : ''}
                          </div>
                          <p className="text-[var(--er-text-secondary)] line-clamp-3">
                            {msg.questionContext.questionText}
                          </p>
                        </div>
                      )}

                      {msg.imageDataUrl && (
                        <div className="overflow-hidden rounded-xl border border-[var(--er-border)] bg-[var(--er-bg)]">
                          <img
                            src={msg.imageDataUrl}
                            alt="Uploaded question"
                            className="max-h-56 w-auto object-contain mx-auto"
                          />
                        </div>
                      )}

                      {isUser ? (
                        <p className="text-xs sm:text-sm text-[var(--er-text)] leading-relaxed whitespace-pre-wrap">
                          {msg.text}
                        </p>
                      ) : (
                        <FormattedAiText text={msg.text} />
                      )}

                      {isLastModel && (
                        <div className="pt-2 border-t border-[var(--er-border)] flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickFollowUp(
                                pickLang(lang, {
                                  en: 'Can you explain this even more simply like a complete beginner?',
                                  hi: 'क्या इसे और भी आसान भाषा में बेसिक से समझा सकते हो?',
                                  bn: 'এটি কি আরও সহজ করে একদম শুরু থেকে বুঝিয়ে দিতে পারবে?',
                                  ta: 'இதை இன்னும் எளிமையாக அடிப்படையிலிருந்து விளக்க முடியுமா?',
                                }),
                                'beginner'
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] hover:border-[#2563EB]/50 border border-[var(--er-border)] text-[11px] font-medium text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
                          >
                            {pickLang(lang, {
                              en: 'Simpler please',
                              hi: 'और आसान बताओ',
                              bn: 'আরও সহজে বলো',
                              ta: 'இன்னும் எளிமையாக',
                            })}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickFollowUp(
                                pickLang(lang, {
                                  en: 'Give me the fastest 10-second SSC/Railway shortcut trick for this!',
                                  hi: 'इसके लिए SSC/रेलवे की सबसे तेज़ 10-सेकंड वाली शॉर्ट ट्रिक बताओ!',
                                  bn: 'এর জন্য SSC/রেলওয়ের দ্রুততম ১০-সেকেন্ডের শর্ট ট্রিক দেখাও!',
                                  ta: 'இதற்கான மிக விரைவான 10-வினாடி SSC/ரயில்வே குறுக்குவழியைச் சொல்லு!',
                                }),
                                'trick'
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 border border-[var(--er-border)] text-[11px] font-medium text-[var(--er-accent-text)] cursor-pointer"
                          >
                            {pickLang(lang, {
                              en: 'Show Exam Trick',
                              hi: 'एग्जाम ट्रिक दिखाओ',
                              bn: 'পরীক্ষার ট্রিক দেখাও',
                              ta: 'தேர்வு தந்திரம் காட்டு',
                            })}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickFollowUp(
                                pickLang(lang, {
                                  en: 'Give me 1 similar practice example to test if I understood!',
                                  hi: 'मुझे 1 ऐसा ही प्रैक्टिस उदाहरण दो ताकि मैं चेक कर सकूँ!',
                                  bn: 'আমি বুঝতে পেরেছি কিনা যাচাই করতে এমনই ১টি উদাহরণ দাও!',
                                  ta: 'எனக்குப் புரிந்ததா எனச் சோதிக்க இதே போன்ற 1 பயிற்சி வினா கொடு!',
                                })
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] hover:border-[var(--er-success)]/60 border border-[var(--er-border)] text-[11px] font-medium text-[var(--er-success)] cursor-pointer"
                          >
                            {pickLang(lang, {
                              en: 'Similar Example',
                              hi: 'ऐसा ही उदाहरण दो',
                              bn: 'অনুরূপ উদাহরণ দাও',
                              ta: 'இதேபோல் 1 எடுத்துக்காட்டு',
                            })}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {loading && !streamingStarted && (
              <div className="flex justify-start">
                <div className="w-full max-w-sm rounded-[18px] bg-[var(--er-card)] border border-[#2563EB]/40 p-4 space-y-2.5 shadow-sm">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--er-accent-text)]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {pickLang(lang, {
                        en: 'VEDA AI is preparing your solution...',
                        hi: 'VEDA AI आपका उत्तर तैयार कर रहा है...',
                        bn: 'VEDA AI সমাধান তৈরি করছে...',
                        ta: 'VEDA AI தீர்வைத் தயாரிக்கிறது...',
                      })}
                    </span>
                  </div>
                  <div className="space-y-1.5" aria-hidden="true">
                    <div className="h-2.5 w-11/12 rounded er-skeleton" />
                    <div className="h-2.5 w-3/4 rounded er-skeleton" />
                  </div>
                </div>
              </div>
            )}

            {loading && streamingStarted && (
              <div className="flex justify-start">
                <div className="px-3 py-1.5 rounded-xl bg-[var(--er-card)] border border-[#2563EB]/35 inline-flex items-center gap-2 text-[11px] font-semibold text-[var(--er-accent-text)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>
                    {pickLang(lang, {
                      en: 'Writing explanation...',
                      hi: 'उत्तर टाइप हो रहा है...',
                      bn: 'উত্তর লেখা হচ্ছে...',
                      ta: 'விளக்கம் எழுதப்படுகிறது...',
                    })}
                  </span>
                </div>
              </div>
            )}

            {apiError && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs sm:text-sm text-rose-400 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div className="flex-1">{apiError.message}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {apiError.code === 'FREE_QUOTA_EXCEEDED' ? (
                    <button
                      type="button"
                      onClick={() => void onUpgradeToPremium()}
                      disabled={upgradingPlan}
                      className="er-btn-primary min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>
                        {pickLang(lang, {
                          en: 'Unlock ExamRatio Premium Pass',
                          hi: 'ExamRatio प्रीमियम पास अनलॉक करें',
                          bn: 'ExamRatio প্রিমিয়াম পাস আনলক করুন',
                          ta: 'ExamRatio பிரீமியம் பாஸைத் திறக்கவும்',
                        })}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRetryLast}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 border border-[var(--er-border)] text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      <span>
                        {pickLang(lang, {
                          en: 'Retry',
                          hi: 'पुनः प्रयास करें',
                          bn: 'আবার চেষ্টা করুন',
                          ta: 'மீண்டும் முயற்சி',
                        })}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer Area */}
          <div className="p-3 sm:p-4 bg-[var(--er-card)] border-t border-[var(--er-border)] space-y-2.5 shrink-0">
            {(voice.voiceError || imageError) && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/40 text-xs text-rose-400 flex items-center justify-between gap-2">
                <span>{voice.voiceError || imageError}</span>
                <button
                  type="button"
                  onClick={() => {
                    voice.clearVoiceError();
                    setImageError('');
                  }}
                  className="text-rose-300 hover:text-[var(--er-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pendingImageUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--er-card-alt)] border border-[#2563EB]/45">
                <img
                  src={pendingImageUrl}
                  alt="Selected question preview"
                  className="w-14 h-14 rounded-xl object-cover border border-[var(--er-border)] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[var(--er-text)] flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[var(--er-success)]" />
                    <span>
                      {pickLang(lang, {
                        en: 'Question photo ready',
                        hi: 'प्रश्न की फोटो तैयार है',
                        bn: 'প্রশ্নের ছবি প্রস্তুত',
                        ta: 'வினாப் படம் தயாராக உள்ளது',
                      })}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--er-text-muted)] truncate">
                    {pickLang(lang, {
                      en: 'Add a note or tap Send to solve step by step.',
                      hi: 'कोई नोट लिखें या हल पाने के लिए Send दबाएं।',
                      bn: 'নোট লিখুন অথবা সমাধান পেতে Send চাপুন।',
                      ta: 'குறிப்பு சேர்க்கவும் அல்லது தீர்வு பெற Send-ஐத் தட்டவும்.',
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImageUrl(null)}
                  className="p-1.5 rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                  aria-label="Remove image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt({ text: inputText, imageDataUrl: pendingImageUrl });
              }}
              className="flex items-end gap-2"
            >
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handleImagePick}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImagePick}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                title={pickLang(lang, {
                  en: 'Upload question image',
                  hi: 'प्रश्न की फोटो अपलोड करें',
                  bn: 'প্রশ্নের ছবি আপলোড করুন',
                  ta: 'வினா படத்தைப் பதிவேற்று',
                })}
                className="er-press-icon min-h-[44px] min-w-[44px] rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text-secondary)] hover:text-[var(--er-accent-text)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <ImagePlus className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                title={pickLang(lang, {
                  en: 'Take photo of question',
                  hi: 'प्रश्न की फोटो खींचें',
                  bn: 'প্রশ্নের ছবি তুলুন',
                  ta: 'வினாவை புகைப்படம் எடு',
                })}
                className="er-press-icon min-h-[44px] min-w-[44px] rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text-secondary)] hover:text-[var(--er-accent-text)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Camera className="w-5 h-5" />
              </button>

              {voice.sttSupported && (
                <button
                  type="button"
                  onClick={handleVoiceToggle}
                  title={
                    voice.isListening
                      ? pickLang(lang, {
                          en: 'Stop voice input',
                          hi: 'माइक बंद करें',
                          bn: 'ভয়েস বন্ধ করুন',
                          ta: 'குரல் உள்ளீட்டை நிறுத்து',
                        })
                      : pickLang(lang, {
                          en: 'Ask by voice',
                          hi: 'बोलकर प्रश्न पूछें',
                          bn: 'কথা বলে প্রশ্ন করুন',
                          ta: 'பேசி கேள்வி கேட்கவும்',
                        })
                  }
                  className={`er-press-icon min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    voice.isListening
                      ? 'border-[#2563EB] bg-[#2563EB] text-white animate-pulse'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text-secondary)] hover:text-[var(--er-accent-text)]'
                  }`}
                >
                  {voice.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
              )}

              <textarea
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void submitPrompt({ text: inputText, imageDataUrl: pendingImageUrl });
                  }
                }}
                placeholder={pickLang(lang, {
                  en: 'Ask VEDA AI any doubt, shortcut, or follow-up...',
                  hi: 'VEDA AI से कोई भी सवाल, ट्रिक या फॉलो-अप पूछें...',
                  bn: 'VEDA AI-কে যেকোনো প্রশ্ন, শর্ট ট্রিক বা ফলো-আপ জিজ্ঞাসা করুন...',
                  ta: 'VEDA AI-இடம் எந்த சந்தேகம், குறுக்குவழி அல்லது கேள்வியையும் கேளுங்கள்...',
                })}
                className="flex-1 min-h-[44px] max-h-32 px-3.5 py-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB] resize-none"
              />

              <button
                type="submit"
                disabled={loading || (!inputText.trim() && !pendingImageUrl)}
                aria-label="Send message"
                className="er-btn-primary min-h-[44px] min-w-[44px] px-3.5 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline text-xs font-bold">
                  {pickLang(lang, {
                    en: 'Ask',
                    hi: 'पूछें',
                    bn: 'জিজ্ঞাসা',
                    ta: 'கேள்',
                  })}
                </span>
              </button>
            </form>

            {quota?.isPremium && (
              <div className="text-[10px] text-[var(--er-text-muted)] text-right">
                {pickLang(lang, {
                  en: '*Premium unlimited usage is subject to standard AI service rate limits.',
                  hi: '*प्रीमियम असीमित उपयोग मानक AI API दर सीमाओं के अधीन है।',
                  bn: '*প্রিমিয়াম আনলিমিটেড ব্যবহার স্ট্যান্ডার্ড AI API হারের সীমার অধীন।',
                  ta: '*பிரீமியம் வரம்பற்ற பயன்பாடு நிலையான AI API வரம்புகளுக்கு உட்பட்டது.',
                })}
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export const VedaAiPanel = AiDostPanel;
