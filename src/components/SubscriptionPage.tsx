import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  History,
  Layers,
  Lightbulb,
  Lock,
  Mail,
  Receipt,
  RefreshCw,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getLocaleCode, pickLang } from '../data/i18n.ts';
import type {
  AiQuotaInfo,
  AuthorizedDevice,
  Language,
  PaymentGatewayStatus,
  PaymentOrderStatus,
  StudentUser,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionSnapshot,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import {
  cancelSubscription,
  fetchOrderStatus,
  fetchSubscriptionStatus,
  verifyPaymentLinkPayment,
} from '../utils/subscriptionClient.ts';

interface SubscriptionPageProps {
  lang: Language;
  studentToken: string | null;
  studentUser: StudentUser | null;
  subscription: SubscriptionSnapshot | null;
  plans: SubscriptionPlan[];
  paymentGateway: PaymentGatewayStatus;
  initialSelectedPlanId?: string | null;
  onSubscriptionUpdated: (sub: SubscriptionSnapshot, quota?: AiQuotaInfo) => void;
  onPaymentSuccessRedirect?: () => void;
  onOpenAuthModal: () => void;
  onNavigatePractice: () => void;
  onNavigateMocks: () => void;
}

const CANONICAL_PAYMENT_LINKS: Record<SubscriptionPlanId, string> = {
  plan_1m: 'https://rzp.io/rzp/1901p21B',
  plan_2m: 'https://rzp.io/rzp/UFR9M5H',
  plan_3m: 'https://rzp.io/rzp/1fv7fpV1',
  plan_6m: 'https://rzp.io/rzp/OiHfzoiY',
  plan_12m: 'https://rzp.io/rzp/QCme7b33',
};

function getPlanPaymentLink(plan: SubscriptionPlan): string {
  const fromPlan = typeof plan.paymentLinkUrl === 'string' ? plan.paymentLinkUrl.trim() : '';
  if (fromPlan.startsWith('https://')) return fromPlan;
  return CANONICAL_PAYMENT_LINKS[plan.id] || CANONICAL_PAYMENT_LINKS.plan_3m;
}

const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_1m',
    name: 'Basic',
    durationMonths: 1,
    durationDays: 30,
    priceInr: 99,
    amountPaise: 9900,
    monthlyEquivalentInr: 99,
    savingsPercent: 0,
    highlighted: false,
    sortOrder: 1,
    paymentLinkUrl: 'https://rzp.io/rzp/1901p21B',
  },
  {
    id: 'plan_2m',
    name: 'Standard',
    durationMonths: 2,
    durationDays: 60,
    priceInr: 179,
    amountPaise: 17900,
    monthlyEquivalentInr: 90,
    savingsPercent: 10,
    highlighted: false,
    sortOrder: 2,
    promoBadge: 'Save 10%',
    paymentLinkUrl: 'https://rzp.io/rzp/UFR9M5H',
  },
  {
    id: 'plan_3m',
    name: 'Popular',
    durationMonths: 3,
    durationDays: 90,
    priceInr: 249,
    amountPaise: 24900,
    monthlyEquivalentInr: 83,
    savingsPercent: 16,
    highlighted: true,
    sortOrder: 3,
    promoBadge: 'Popular · ₹249 / 3M',
    paymentLinkUrl: 'https://rzp.io/rzp/1fv7fpV1',
  },
  {
    id: 'plan_6m',
    name: 'Premium',
    durationMonths: 6,
    durationDays: 180,
    priceInr: 499,
    amountPaise: 49900,
    monthlyEquivalentInr: 83,
    savingsPercent: 16,
    highlighted: false,
    sortOrder: 4,
    promoBadge: 'Best Value · 6M',
    paymentLinkUrl: 'https://rzp.io/rzp/OiHfzoiY',
  },
  {
    id: 'plan_12m',
    name: 'Ultimate',
    durationMonths: 12,
    durationDays: 365,
    priceInr: 799,
    amountPaise: 79900,
    monthlyEquivalentInr: 67,
    savingsPercent: 33,
    highlighted: false,
    sortOrder: 5,
    promoBadge: '12 Months · Max Save',
    paymentLinkUrl: 'https://rzp.io/rzp/QCme7b33',
  },
];

function getPlanLocalizedTitle(plan: SubscriptionPlan, lang: Language): string {
  if (plan.name && !plan.name.endsWith('Pass')) return plan.name;
  if (plan.durationMonths === 1) {
    return pickLang(lang, {
      en: 'Basic · 1 Month',
      hi: 'बेसिक · 1 महीना',
      bn: 'বেসিক · ১ মাস',
      ta: 'அடிப்படை · 1 மாதம்',
    });
  }
  if (plan.durationMonths === 2) {
    return pickLang(lang, {
      en: 'Standard · 2 Months',
      hi: 'स्टैंडर्ड · 2 महीने',
      bn: 'স্ট্যান্ডার্ড · ২ মাস',
      ta: 'ஸ்டாண்டர்ட் · 2 மாதங்கள்',
    });
  }
  if (plan.durationMonths === 3) {
    return pickLang(lang, {
      en: 'Popular · 3 Months',
      hi: 'पॉपुलर · 3 महीने',
      bn: 'পপুলার · ৩ মাস',
      ta: 'பிரபலம் · 3 மாதங்கள்',
    });
  }
  if (plan.durationMonths === 6) {
    return pickLang(lang, {
      en: 'Premium · 6 Months',
      hi: 'प्रीमियम · 6 महीने',
      bn: 'প্রিমিয়াম · ৬ মাস',
      ta: 'பிரீமியம் · 6 மாதங்கள்',
    });
  }
  if (plan.durationMonths === 12) {
    return pickLang(lang, {
      en: 'Ultimate · 12 Months',
      hi: 'अल्टीमेट · 12 महीने',
      bn: 'আল্টিমেট · ১২ মাস',
      ta: 'அல்டிமேட் · 12 மாதங்கள்',
    });
  }
  return `${plan.durationMonths} Months`;
}

export function SubscriptionPage({
  lang,
  studentToken,
  studentUser,
  subscription,
  plans,
  paymentGateway: _paymentGateway,
  initialSelectedPlanId,
  onSubscriptionUpdated,
  onPaymentSuccessRedirect,
  onOpenAuthModal,
  onNavigatePractice,
  onNavigateMocks,
}: SubscriptionPageProps) {
  const effectivePlans = useMemo(() => {
    const source = plans.length > 0 ? plans : DEFAULT_PLANS;
    return source
      .filter((p) => p.enabled !== false)
      .slice()
      .sort((a, b) => {
        if (a.durationMonths !== b.durationMonths) return a.durationMonths - b.durationMonths;
        return (a.sortOrder ?? 99) - (b.sortOrder ?? 99);
      });
  }, [plans]);
  const plansSectionRef = useRef<HTMLElement | null>(null);
  const manageSectionRef = useRef<HTMLElement | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  const [focusedPlanId, setFocusedPlanId] = useState<string | null>(initialSelectedPlanId || null);
  const [awaitingLinkPlan, setAwaitingLinkPlan] = useState<SubscriptionPlan | null>(null);
  const [checkingLinkStatus, setCheckingLinkStatus] = useState(false);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);
  const [activeOrderState, setActiveOrderState] = useState<{
    orderId: string;
    planName: string;
    amountPaise: number;
    status: PaymentOrderStatus;
    paymentMethodLabel?: string;
    failureReason?: string | null;
  } | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [devices, setDevices] = useState<AuthorizedDevice[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [linkVerifyOpen, setLinkVerifyOpen] = useState(false);
  const [linkPaymentId, setLinkPaymentId] = useState('');
  const [linkPlanId, setLinkPlanId] = useState<SubscriptionPlanId | ''>('');
  const [linkEmail, setLinkEmail] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const scheduleDashboardRedirect = () => {
    if (!onPaymentSuccessRedirect) return;
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
    }
    redirectTimerRef.current = window.setTimeout(() => {
      redirectTimerRef.current = null;
      onPaymentSuccessRedirect();
    }, 650);
  };

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initialSelectedPlanId) {
      setFocusedPlanId(initialSelectedPlanId);
      window.setTimeout(() => {
        plansSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [initialSelectedPlanId]);

  useEffect(() => {
    if (!studentUser) {
      setDevices([]);
      return;
    }
    let active = true;
    const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
    if (studentToken) h.Authorization = `Bearer ${studentToken}`;
    fetch('/api/auth/devices', { headers: h, credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { devices?: AuthorizedDevice[] } | null) => {
        if (active && d && Array.isArray(d.devices)) setDevices(d.devices);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [studentUser, studentToken]);

  // Automatic activation polling + window-focus check while awaiting Razorpay Payment Link confirmation
  useEffect(() => {
    if (!awaitingLinkPlan) return;
    let active = true;
    const startedAtMs = Date.now();
    const initialPaidCount = (subscription?.paymentHistory || []).filter((p) => p.status === 'paid').length;
    const wasAlreadyPremium = Boolean(subscription?.isPremium);

    const checkActivation = async () => {
      if (!active) return;
      if (Date.now() - startedAtMs > 90_000) {
        setAwaitingLinkPlan(null);
        return;
      }
      setCheckingLinkStatus(true);
      try {
        const res = await fetchSubscriptionStatus(studentToken);
        if (!active) return;
        const nextPaidCount = (res.subscription.paymentHistory || []).filter((p) => p.status === 'paid').length;
        const activatedNow =
          (res.subscription.isPremium && !wasAlreadyPremium) || nextPaidCount > initialPaidCount;
        if (activatedNow) {
          onSubscriptionUpdated(res.subscription);
          setAwaitingLinkPlan(null);
          playSoundEffect('unlock');
          triggerHaptic(18);
          setFeedback({
            type: 'success',
            message: pickLang(lang, {
              en: 'Payment verified! Redirecting to your Premium Dashboard...',
              hi: 'भुगतान सत्यापित! आपके प्रीमियम डैशबोर्ड पर जा रहे हैं...',
              bn: 'পেমেন্ট যাচাই হয়েছে! ড্যাশবোর্ডে নেওয়া হচ্ছে...',
              ta: 'கட்டணம் உறுதிப்படுத்தப்பட்டது! டாஷ்போர்டுக்குச் செல்கிறது...',
            }),
          });
          scheduleDashboardRedirect();
        }
      } catch {
        // ignore transient network check error
      } finally {
        if (active) setCheckingLinkStatus(false);
      }
    };

    const intervalId = window.setInterval(() => {
      void checkActivation();
    }, 4000);
    const onFocus = () => {
      void checkActivation();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [awaitingLinkPlan, studentToken, lang]);

  const handleRevokeDevice = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    try {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (studentToken) h.Authorization = `Bearer ${studentToken}`;
      const res = await fetch(`/api/auth/devices/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: h,
        credentials: 'include',
      });
      if (res.ok) {
        setDevices((prev) => prev.filter((d) => d.sessionId !== sessionId));
      }
    } finally {
      setRevokingSessionId(null);
    }
  };

  const isPremium = Boolean(subscription?.isPremium);
  const freeSscRemaining = Math.max(
    0,
    (subscription?.freeSscLimit ?? 1) - (subscription?.freeSscUsed ?? 0)
  );
  const freeRailwayRemaining = Math.max(
    0,
    (subscription?.freeRailwayLimit ?? 1) - (subscription?.freeRailwayUsed ?? 0)
  );
  const totalFreeMocksRemaining = freeSscRemaining + freeRailwayRemaining;

  const formattedExpiry = useMemo(() => {
    if (!subscription?.expiresAt) return null;
    const dt = new Date(subscription.expiresAt);
    if (Number.isNaN(dt.getTime())) return null;
    const daysLeft =
      typeof subscription.daysRemaining === 'number'
        ? subscription.daysRemaining
        : Math.max(0, Math.ceil((dt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
    return {
      dateStr: dt.toLocaleDateString(getLocaleCode(lang), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      daysLeft,
    };
  }, [subscription?.expiresAt, subscription?.daysRemaining, lang]);

  const premiumBenefits = [
    {
      Icon: ClipboardCheck,
      title: pickLang(lang, {
        en: 'Unlimited SSC Mock Tests',
        hi: 'असीमित SSC मॉक टेस्ट',
        bn: 'আনলিমিটেড SSC মক টেস্ট',
        ta: 'வரம்பற்ற SSC மாதிரித் தேர்வுகள்',
      }),
      desc: pickLang(lang, {
        en: 'CGL, CHSL, MTS & CPO timed CBT simulations without limits',
        hi: 'CGL, CHSL, MTS और CPO के असीमित समयबद्ध CBT टेस्ट',
        bn: 'CGL, CHSL, MTS ও CPO-র আনলিমিটেড সময়বদ্ধ CBT টেস্ট',
        ta: 'CGL, CHSL, MTS & CPO வரம்பற்ற CBT தேர்வுகள்',
      }),
    },
    {
      Icon: ClipboardCheck,
      title: pickLang(lang, {
        en: 'Unlimited Railway Mock Tests',
        hi: 'असीमित रेलवे मॉक टेस्ट',
        bn: 'আনলিমিটেড রেলওয়ে মক টেস্ট',
        ta: 'வரம்பற்ற ரயில்வே மாதிரித் தேர்வுகள்',
      }),
      desc: pickLang(lang, {
        en: 'RRB NTPC, Group D & ALP full-length and speed mock tests',
        hi: 'RRB NTPC, Group D और ALP के असीमित मॉक टेस्ट',
        bn: 'RRB NTPC, Group D ও ALP-র আনলিমিটেড মক টেস্ট',
        ta: 'RRB NTPC, Group D & ALP வரம்பற்ற மாதிரித் தேர்வுகள்',
      }),
    },
    {
      Icon: Layers,
      title: pickLang(lang, {
        en: 'Premium PYQ Question Bank',
        hi: 'प्रीमियम PYQ प्रश्न बैंक',
        bn: 'প্রিমিয়াম PYQ প্রশ্ন ব্যাংক',
        ta: 'பிரீமியம் PYQ வினா வங்கி',
      }),
      desc: pickLang(lang, {
        en: 'Full access to all SSC & Railway previous year papers & complete paper mode',
        hi: 'सभी SSC और रेलवे पिछले वर्षों के प्रश्नपत्र व पूर्ण पेपर मोड',
        bn: 'সকল SSC ও রেলওয়ে বিগত বছরের প্রশ্নপত্র এবং পূর্ণ পেপার মোড',
        ta: 'அனைத்து SSC & ரயில்வே முந்தைய ஆண்டு வினாத்தாள்கள்',
      }),
    },
    {
      Icon: Lightbulb,
      title: pickLang(lang, {
        en: 'Detailed Explanations',
        hi: 'विस्तृत चरण-दर-चरण व्याख्या',
        bn: 'বিস্তারিত ধাপে ধাপে ব্যাখ্যা',
        ta: 'விரிவான படிப்படியான விளக்கங்கள்',
      }),
      desc: pickLang(lang, {
        en: 'Step-by-step solutions across PYQ papers and mock test reviews',
        hi: 'अभ्यास, PYQs और मॉक टेस्ट समीक्षा में पूर्ण स्टेप-बाय-स्टेप हल',
        bn: 'অনুশীলন, PYQs ও মক টেস্ট রিভিউতে সম্পূর্ণ ধাপে ধাপে সমাধান',
        ta: 'பயிற்சி, PYQs & மாதிரித் தேர்வுகளில் முழுமையான தீர்வுகள்',
      }),
    },
    {
      Icon: BarChart3,
      title: pickLang(lang, {
        en: 'Performance Analytics',
        hi: 'प्रदर्शन विश्लेषण',
        bn: 'পারফরম্যান্স অ্যানালিটিক্স',
        ta: 'செயல்திறன் பகுப்பாய்வு',
      }),
      desc: pickLang(lang, {
        en: 'Accuracy improvement curves, subject mastery bars & weak topic detection',
        hi: 'सटीकता ट्रेंड ग्राफ, विषयवार स्कोर और कमजोर विषयों की पहचान',
        bn: 'নির্ভুলতার গ্রাফ, বিষয়ভিত্তিক দক্ষতা ও দুর্বল অধ্যায় বিশ্লেষণ',
        ta: 'துல்லியப் போக்கு வரைபடம், பாடத் திறன் & பலவீனத் தலைப்புகள்',
      }),
    },
    {
      Icon: History,
      title: pickLang(lang, {
        en: 'Mock Test History',
        hi: 'मॉक टेस्ट इतिहास',
        bn: 'মক টেস্টের ইতিহাস',
        ta: 'மாதிரித் தேர்வு வரலாறு',
      }),
      desc: pickLang(lang, {
        en: 'Complete archive of all mock scorecards, subject breakdowns & time stats',
        hi: 'सभी मॉक टेस्ट स्कोरकार्ड, सटीकता और समय का पूरा इतिहास',
        bn: 'সকল মক টেস্টের স্কোরকার্ড ও সময়ের সম্পূর্ণ রেকর্ড',
        ta: 'அனைத்து மாதிரித் தேர்வு மதிப்பெண் அட்டைகள் மற்றும் நேர விவரம்',
      }),
    },
  ];

  const handleCheckOrderStatus = async (orderId: string) => {
    setCheckingOrderId(orderId);
    try {
      const res = await fetchOrderStatus(orderId, studentToken);
      onSubscriptionUpdated(res.subscription, res.quota);
      setActiveOrderState((prev) =>
        prev && prev.orderId === orderId
          ? {
              ...prev,
              status: res.status,
              failureReason: res.failureReason,
            }
          : prev
      );
      if (res.status === 'paid') {
        playSoundEffect('unlock');
        triggerHaptic(18);
        setFeedback({
          type: 'success',
          message: pickLang(lang, {
            en: 'Payment confirmed by the server! Redirecting to your Premium Dashboard...',
            hi: 'सर्वर द्वारा भुगतान की पुष्टि हो गई! प्रीमियम डैशबोर्ड पर जा रहे हैं...',
            bn: 'সার্ভার থেকে পেমেন্ট নিশ্চিত হয়েছে! ড্যাশবোর্ডে নেওয়া হচ্ছে...',
            ta: 'சர்வர் கட்டணத்தை உறுதிப்படுத்தியது! டாஷ்போர்டுக்குச் செல்கிறது...',
          }),
        });
        if (res.subscription.isPremium) {
          scheduleDashboardRedirect();
        }
      } else if (res.status === 'failed') {
        playSoundEffect('wrong');
        setFeedback({
          type: 'error',
          message:
            res.failureReason ||
            pickLang(lang, {
              en: 'Payment failed. Your subscription was not activated; please retry.',
              hi: 'भुगतान विफल रहा। कृपया पुनः प्रयास करें।',
              bn: 'পেমেন্ট ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
              ta: 'கட்டணம் தோல்வியடைந்தது. மீண்டும் முயற்சிக்கவும்.',
            }),
        });
      } else {
        setFeedback({
          type: 'info',
          message: pickLang(lang, {
            en: 'Payment is still pending confirmation from your bank or payment app. Premium unlocks only after server verification.',
            hi: 'भुगतान अभी आपके बैंक या पेमेंट ऐप से पुष्टि की प्रतीक्षा में है। सर्वर सत्यापन के बाद ही प्रीमियम खुलेगा।',
            bn: 'পেমেন্ট এখনো আপনার ব্যাংক বা পেমেন্ট অ্যাপের নিশ্চিতকরণের অপেক্ষায় আছে।',
            ta: 'உங்கள் வங்கி அல்லது கட்டணச் செயலியின் உறுதிப்படுத்தலுக்காகக் காத்திருக்கிறது.',
          }),
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to check order status.',
      });
    } finally {
      setCheckingOrderId(null);
    }
  };

  const handlePayNowClick = (plan: SubscriptionPlan) => {
    playSoundEffect('click');
    triggerHaptic(12);
    setFocusedPlanId(plan.id);
    setAwaitingLinkPlan(plan);
    setLinkPlanId(plan.id);
    setFeedback({
      type: 'info',
      message: pickLang(lang, {
        en: `Razorpay payment link opened for ${plan.name} (₹${plan.priceInr}). Complete payment — your Premium Dashboard activates automatically upon webhook verification.`,
        hi: `${plan.name} (₹${plan.priceInr}) के लिए Razorpay पेमेंट पेज खुला है। भुगतान पूरा होने पर आपका प्रीमियम डैशबोर्ड स्वतः सक्रिय हो जाएगा।`,
        bn: `${plan.name} (₹${plan.priceInr}) এর Razorpay পেমেন্ট লিংক খোলা হয়েছে। পেমেন্ট সফল হলে স্বয়ংক্রিয়ভাবে প্রিমিয়াম চালু হবে।`,
        ta: `${plan.name} (₹${plan.priceInr}) க்கான Razorpay பக்கம் திறக்கப்பட்டது. கட்டணம் முடிந்தவுடன் பிரீமியம் தானாக செயல்படும்.`,
      }),
    });
  };

  const handleVerifyPaymentLinkId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPayId = linkPaymentId.trim();
    if (!cleanPayId) {
      setFeedback({ type: 'error', message: 'Please enter a valid Razorpay Payment ID (e.g. pay_...).' });
      return;
    }
    setLinkBusy(true);
    setFeedback(null);
    try {
      const res = await verifyPaymentLinkPayment(
        {
          paymentId: cleanPayId,
          planId: linkPlanId || undefined,
          email: linkEmail.trim() || studentUser?.email || undefined,
        },
        studentToken
      );
      onSubscriptionUpdated(res.subscription, res.quota);
      setAwaitingLinkPlan(null);
      playSoundEffect('unlock');
      triggerHaptic(18);
      setLinkPaymentId('');
      setLinkVerifyOpen(false);
      setFeedback({
        type: 'success',
        message:
          res.message ||
          pickLang(lang, {
            en: 'Payment ID verified! Redirecting to your Premium Dashboard...',
            hi: 'पेमेंट आईडी सत्यापित हो गई! आपके प्रीमियम डैशबोर्ड पर जा रहे हैं...',
            bn: 'পেমেন্ট আইডি যাচাই হয়েছে! ড্যাশবোর্ডে নেওয়া হচ্ছে...',
            ta: 'கட்டண ஐடி சரிபார்க்கப்பட்டது! டாஷ்போர்டுக்குச் செல்கிறது...',
          }),
      });
      if (res.subscription.isPremium) {
        scheduleDashboardRedirect();
      }
    } catch (err) {
      playSoundEffect('wrong');
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to verify Razorpay Payment ID.',
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handleCancelRenewal = async () => {
    setCancelling(true);
    setFeedback(null);
    try {
      const res = await cancelSubscription(studentToken);
      onSubscriptionUpdated(res.subscription, res.quota);
      setConfirmCancelOpen(false);
      playSoundEffect('click');
      setFeedback({
        type: 'info',
        message: pickLang(lang, {
          en: 'Auto-renewal cancelled. Your Premium benefits remain active until your expiry date.',
          hi: 'ऑटो-रिन्यूअल रद्द कर दिया गया है। समाप्ति तिथि तक प्रीमियम सुविधाएं सक्रिय रहेंगी।',
          bn: 'অটো-রিনিউয়াল বাতিল করা হয়েছে। মেয়াদ শেষ না হওয়া পর্যন্ত প্রিমিয়াম সুবিধা চালু থাকবে।',
          ta: 'தானியங்கி புதுப்பித்தல் ரத்து செய்யப்பட்டது. காலாவதி தேதி வரை பிரீமியம் சலுகைகள் தொடரும்.',
        }),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not update subscription.',
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* 1. Hero Header + Current Membership Status & Expiry Date */}
      <section className="relative overflow-hidden rounded-[22px] bg-[var(--er-card)] er-diagonal-pattern border border-[var(--er-border)] p-6 sm:p-8 shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#2563EB] via-[#3B82F6]/50 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#2563EB]/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-blue-500/12 border border-blue-500/35 text-xs font-bold text-[var(--er-accent-text)]">
              <Crown className="w-3.5 h-3.5" />
              <span>
                {pickLang(lang, {
                  en: 'ExamRatio Premium Membership',
                  hi: 'ExamRatio प्रीमियम सदस्यता',
                  bn: 'ExamRatio প্রিমিয়াম মেম্বারশিপ',
                  ta: 'ExamRatio பிரீமியம் உறுப்பினர் திட்டம்',
                })}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--er-text)] tracking-tight">
              {pickLang(lang, {
                en: 'Unlock Unlimited SSC & Railway Preparation',
                hi: 'असीमित SSC और रेलवे परीक्षा तैयारी अनलॉक करें',
                bn: 'আনলিমিটেড SSC ও রেলওয়ে পরীক্ষার প্রস্তুতি আনলক করুন',
                ta: 'வரம்பற்ற SSC & ரயில்வே தேர்வுத் தயாரிப்பைத் திறக்கவும்',
              })}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
              {pickLang(lang, {
                en: 'Get unlimited SSC & Railway mock tests, the complete PYQ question bank, step-by-step detailed explanations, performance analytics, and full mock test history.',
                hi: 'असीमित SSC और रेलवे मॉक टेस्ट, संपूर्ण PYQ प्रश्न बैंक, विस्तृत समाधान, प्रदर्शन विश्लेषण और मॉक टेस्ट इतिहास प्राप्त करें।',
                bn: 'আনলিমিটেড SSC ও রেলওয়ে মক টেস্ট, সম্পূর্ণ PYQ প্রশ্ন ব্যাংক, বিস্তারিত ব্যাখ্যা, পারফরম্যান্স অ্যানালিটিক্স এবং মক টেস্টের ইতিহাস পান।',
                ta: 'வரம்பற்ற SSC & ரயில்வே மாதிரித் தேர்வுகள், முழு PYQ வினா வங்கி, விரிவான விளக்கங்கள், செயல்திறன் பகுப்பாய்வு மற்றும் தேர்வு வரலாற்றைப் பெறுங்கள்.',
              })}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!isPremium ? (
              <button
                type="button"
                onClick={() => plansSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="er-btn-primary min-h-[46px] px-5 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>
                  {pickLang(lang, {
                    en: 'Upgrade to Premium',
                    hi: 'प्रीमियम अपग्रेड करें',
                    bn: 'প্রিমিয়াম আপগ্রেড করুন',
                    ta: 'பிரீமியத்திற்கு மேம்படுத்து',
                  })}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setManageOpen((prev) => !prev);
                  setTimeout(() => {
                    manageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 50);
                }}
                className="er-press-btn min-h-[46px] px-5 py-2.5 rounded-xl bg-[var(--er-card-alt)] hover:border-[#2563EB] border border-blue-500/45 text-[var(--er-accent-text)] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Settings2 className="w-4 h-4" />
                <span>
                  {pickLang(lang, {
                    en: 'Manage Subscription',
                    hi: 'सदस्यता प्रबंधित करें',
                    bn: 'সাবস্ক্রিপশন পরিচালনা',
                    ta: 'சந்தாவை நிர்வகி',
                  })}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setManageOpen((prev) => !prev);
                setTimeout(() => {
                  manageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 50);
              }}
              className="er-press-btn min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50 text-xs sm:text-sm font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>
                {pickLang(lang, {
                  en: 'Billing & History',
                  hi: 'सदस्यता विवरण',
                  bn: 'সাবস্ক্রিপশন তথ্য',
                  ta: 'சந்தா விவரம்',
                })}
              </span>
            </button>
          </div>
        </div>

        {/* Status & Expiry Strip */}
        <div className="relative z-10 mt-6 pt-5 border-t border-[var(--er-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
            <div className="text-[11px] text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Current Membership',
                hi: 'वर्तमान सदस्यता',
                bn: 'বর্তমান মেম্বারশিপ',
                ta: 'தற்போதைய உறுப்பினர் நிலை',
              })}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span
                className={`text-sm sm:text-base font-bold ${
                  isPremium ? 'text-[var(--er-accent-text)]' : 'text-[var(--er-text)]'
                }`}
              >
                {isPremium
                  ? `PREMIUM PLAN · ${subscription?.planName || 'Active'}`
                  : 'FREE PLAN'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                  isPremium && subscription?.status === 'active'
                    ? 'bg-[var(--er-success)]/15 border-[var(--er-success)]/40 text-[var(--er-success)]'
                    : isPremium && subscription?.status === 'cancelled'
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-300'
                    : subscription?.status === 'expired'
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                    : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                }`}
              >
                {isPremium && subscription?.status === 'active'
                  ? pickLang(lang, { en: 'Active', hi: 'सक्रिय', bn: 'সক্রিয়', ta: 'செயலில்' })
                  : isPremium && subscription?.status === 'cancelled'
                  ? pickLang(lang, { en: 'Cancelled', hi: 'रद्द', bn: 'বাতিল', ta: 'ரத்து' })
                  : subscription?.status === 'expired'
                  ? pickLang(lang, { en: 'Expired', hi: 'समाप्त', bn: 'মেয়াদোত্তীর্ণ', ta: 'காலாவதியானது' })
                  : 'FREE PLAN'}
              </span>
            </div>
            {isPremium && subscription?.startedAt && (
              <div className="mt-1.5 text-[11px] font-mono-num text-[var(--er-text-secondary)]">
                Purchased:{' '}
                {new Date(subscription.startedAt).toLocaleDateString(getLocaleCode(lang), {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
                {(() => {
                  const matchedPlan = effectivePlans.find((p) => p.id === subscription.planId);
                  return matchedPlan?.durationMonths ? ` · ${matchedPlan.durationMonths}M Validity` : '';
                })()}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
            <div className="text-[11px] text-[var(--er-text-muted)] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
              <span>
                {pickLang(lang, {
                  en: 'Expiry Date & Remaining',
                  hi: 'समाप्ति तिथि व शेष दिन',
                  bn: 'মেয়াদ ও বাকি দিন',
                  ta: 'காலாவதி & மீதமுள்ள நாட்கள்',
                })}
              </span>
            </div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono-num text-[var(--er-text)]">
              {isPremium && formattedExpiry ? (
                <>
                  {formattedExpiry.dateStr}{' '}
                  <span className="text-xs font-semibold text-[var(--er-success)]">
                    ({formattedExpiry.daysLeft} days left)
                  </span>
                </>
              ) : subscription?.status === 'expired' && formattedExpiry ? (
                <span className="text-rose-500">Expired on {formattedExpiry.dateStr}</span>
              ) : (
                <span className="text-[var(--er-text-secondary)] font-sans text-xs sm:text-sm font-medium">
                  {pickLang(lang, {
                    en: 'No active paid plan (Free tier)',
                    hi: 'कोई सक्रिय पेड प्लान नहीं (फ्री प्लान)',
                    bn: 'কোনো সক্রিয় পেইড প্ল্যান নেই (ফ্রি প্ল্যান)',
                    ta: 'கட்டணத் திட்டம் இல்லை (இலவசத் திட்டம்)',
                  })}
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
            <div className="text-[11px] text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Free SSC Mock Quota',
                hi: 'निःशुल्क SSC मॉक कोटा',
                bn: 'ফ্রি SSC মক কোটা',
                ta: 'இலவச SSC தேர்வு ஒதுக்கீடு',
              })}
            </div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono-num">
              {isPremium ? (
                <span className="text-[var(--er-success)]">
                  {pickLang(lang, { en: 'Unlimited', hi: 'असीमित', bn: 'আনলিমিটেড', ta: 'வரம்பற்றது' })}
                </span>
              ) : freeSscRemaining > 0 ? (
                <span className="text-[var(--er-success)]">
                  1 / 1 {pickLang(lang, { en: 'Available', hi: 'उपलब्ध', bn: 'উপলব্ধ', ta: 'கிடைக்கிறது' })}
                </span>
              ) : (
                <span className="text-[var(--er-accent-text)] inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    0 / 1 {pickLang(lang, { en: 'Used', hi: 'पूर्ण', bn: 'ব্যবহৃত', ta: 'பயன்படுத்தப்பட்டது' })}
                  </span>
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
            <div className="text-[11px] text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Free Railway Mock Quota',
                hi: 'निःशुल्क रेलवे मॉक कोटा',
                bn: 'ফ্রি রেলওয়ে মক কোটা',
                ta: 'இலவச ரயில்வே தேர்வு ஒதுக்கீடு',
              })}
            </div>
            <div className="mt-1 text-sm sm:text-base font-bold font-mono-num">
              {isPremium ? (
                <span className="text-[var(--er-success)]">
                  {pickLang(lang, { en: 'Unlimited', hi: 'असीमित', bn: 'আনলিমিটেড', ta: 'வரம்பற்றது' })}
                </span>
              ) : freeRailwayRemaining > 0 ? (
                <span className="text-[var(--er-success)]">
                  1 / 1 {pickLang(lang, { en: 'Available', hi: 'उपलब्ध', bn: 'উপলব্ধ', ta: 'கிடைக்கிறது' })}
                </span>
              ) : (
                <span className="text-[var(--er-accent-text)] inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    0 / 1 {pickLang(lang, { en: 'Used', hi: 'पूर्ण', bn: 'ব্যবহৃত', ta: 'பயன்படுத்தப்பட்டது' })}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-[18px] border flex items-start justify-between gap-3 text-xs sm:text-sm ${
            feedback.type === 'success'
              ? 'border-[var(--er-success)]/50 bg-[var(--er-success)]/10 text-[var(--er-success)]'
              : feedback.type === 'error'
              ? 'border-rose-500/50 bg-rose-500/10 text-rose-500'
              : 'border-blue-500/45 bg-blue-500/10 text-[var(--er-accent-text)]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Order Status Card */}
      {activeOrderState && (
        <section
          className={`p-4 sm:p-5 rounded-[18px] border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            activeOrderState.status === 'paid'
              ? 'border-[var(--er-success)]/50 bg-[var(--er-success)]/10'
              : activeOrderState.status === 'failed'
              ? 'border-rose-500/50 bg-rose-500/10'
              : 'border-blue-500/45 bg-[var(--er-card)]'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-center shrink-0">
              {activeOrderState.status === 'paid' ? (
                <CheckCircle2 className="w-5 h-5 text-[var(--er-success)]" />
              ) : activeOrderState.status === 'failed' ? (
                <AlertCircle className="w-5 h-5 text-rose-500" />
              ) : (
                <Clock className="w-5 h-5 text-[var(--er-accent-text)] animate-pulse" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[var(--er-text)]">
                  {activeOrderState.planName} · ₹{Math.round(activeOrderState.amountPaise / 100)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                    activeOrderState.status === 'paid'
                      ? 'bg-[var(--er-success)]/15 border-[var(--er-success)]/40 text-[var(--er-success)]'
                      : activeOrderState.status === 'failed'
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                      : 'bg-blue-500/15 border-blue-500/45 text-[var(--er-accent-text)]'
                  }`}
                >
                  {activeOrderState.status === 'paid'
                    ? pickLang(lang, { en: 'Successful', hi: 'सफल', bn: 'সফল', ta: 'வெற்றி' })
                    : activeOrderState.status === 'failed'
                    ? pickLang(lang, { en: 'Failed', hi: 'विफल', bn: 'ব্যর্থ', ta: 'தோல்வி' })
                    : pickLang(lang, { en: 'Pending Confirmation', hi: 'पुष्टि लंबित', bn: 'অপেক্ষমান', ta: 'நிலுவையில்' })}
                </span>
              </div>
              <p className="text-xs text-[var(--er-text-secondary)] font-mono-num">
                Order: {activeOrderState.orderId} · {activeOrderState.paymentMethodLabel || 'Razorpay Checkout'}
                {activeOrderState.failureReason ? ` · ${activeOrderState.failureReason}` : ''}
              </p>
            </div>
          </div>

          {activeOrderState.status === 'pending' && (
            <button
              type="button"
              disabled={checkingOrderId === activeOrderState.orderId}
              onClick={() => void handleCheckOrderStatus(activeOrderState.orderId)}
              className="er-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  checkingOrderId === activeOrderState.orderId ? 'animate-spin' : ''
                }`}
              />
              <span>
                {pickLang(lang, {
                  en: 'Check Payment Status',
                  hi: 'भुगतान स्थिति जांचें',
                  bn: 'পেমেন্ট অবস্থা দেখুন',
                  ta: 'கட்டண நிலையைச் சரிபார்',
                })}
              </span>
            </button>
          )}
        </section>
      )}

      {/* Awaiting Payment Link Webhook Confirmation Strip */}
      {awaitingLinkPlan && (
        <section className="p-4 sm:p-5 rounded-[18px] border border-blue-500/45 bg-[var(--er-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <RefreshCw className={`w-5 h-5 ${checkingLinkStatus ? 'animate-spin' : ''}`} />
            </div>
            <div className="space-y-0.5 text-xs">
              <div className="font-bold text-[var(--er-text)]">
                Awaiting confirmation for {awaitingLinkPlan.name} (₹{awaitingLinkPlan.priceInr})
              </div>
              <p className="text-[var(--er-text-secondary)]">
                Complete your Razorpay payment in the opened tab. Once verified, you will be redirected to your Premium Dashboard automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLinkVerifyOpen(true)}
            className="min-h-[38px] px-3.5 rounded-xl border border-blue-500/45 bg-blue-500/10 text-xs font-bold text-[var(--er-accent-text)] cursor-pointer shrink-0"
          >
            Enter Payment ID (pay_...)
          </button>
        </section>
      )}

      {/* Razorpay Multi-Method Checkout Overview & Gateway Verification */}
      <section className="p-5 rounded-[18px] border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-500/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Razorpay Secure Checkout — All Payment Methods',
                    hi: 'Razorpay सुरक्षित भुगतान — सभी पेमेंट विकल्प',
                    bn: 'Razorpay সুরক্ষিত চেকআউট — সকল পেমেন্ট পদ্ধতি',
                    ta: 'Razorpay பாதுகாப்பான கட்டணம் — அனைத்து முறைகளும்',
                  })}
                </h2>
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/35 text-[11px] font-semibold text-[var(--er-success)]">
                  HMAC + Webhook Verified
                </span>
              </div>
              <p className="text-xs text-[var(--er-text-secondary)] mt-1">
                {pickLang(lang, {
                  en: 'Pay seamlessly via Razorpay UPI, Debit/Credit Cards, Net Banking, or Wallets. Subscriptions activate automatically after server webhook verification.',
                  hi: 'UPI, डेबिट/क्रेडिट कार्ड, नेट बैंकिंग या वॉलेट से सुरक्षित भुगतान करें। सदस्यता केवल सर्वर और वेबहुक सत्यापन के बाद सक्रिय होती है।',
                  bn: 'UPI, ডেবিট/ক্রেডিট কার্ড, নেট ব্যাংকিং বা ওয়ালেট দিয়ে পেমেন্ট করুন। সার্ভার যাচাইয়ের পর স্বয়ংক্রিয়ভাবে সক্রিয় হয়।',
                  ta: 'UPI, டெபிட்/கிரெடிட் கார்டு, நெட் பேங்கிங் அல்லது வாலட் மூலம் செலுத்துங்கள். சர்வர் சரிபார்ப்புக்குப் பிறகே சந்தா செயல்படும்.',
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {['UPI & QR', 'Debit Cards', 'Credit Cards', 'Net Banking', 'Wallets'].map((methodLabel) => (
              <span
                key={methodLabel}
                className="px-3 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[11px] font-bold text-[var(--er-text)] whitespace-nowrap"
              >
                {methodLabel}
              </span>
            ))}
            {!studentUser && (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[#2563EB]/45 bg-blue-500/10 hover:bg-blue-500/20 text-xs font-bold text-[var(--er-accent-text)] shrink-0 cursor-pointer transition-colors"
              >
                {pickLang(lang, {
                  en: 'Sign In to Sync Account',
                  hi: 'खाता सिंक के लिए साइन इन करें',
                  bn: 'অ্যাকাউন্ট সিঙ্ক করতে সাইন ইন করুন',
                  ta: 'கணக்கை ஒத்திசைக்க உள்நுழையவும்',
                })}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Four Subscription Plan Cards */}
      <section ref={plansSectionRef} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)] tracking-tight">
              {pickLang(lang, {
                en: 'Choose Your Premium Plan',
                hi: 'अपना प्रीमियम प्लान चुनें',
                bn: 'আপনার প্রিমিয়াম প্ল্যান বেছে নিন',
                ta: 'உங்கள் பிரீமியம் திட்டத்தைத் தேர்ந்தெடுக்கவும்',
              })}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--er-text-muted)] mt-0.5">
              {pickLang(lang, {
                en: 'All plans include full access to every Premium benefit · Verified INR checkout',
                hi: 'सभी प्लान में पूर्ण प्रीमियम सुविधाएं शामिल हैं · सुरक्षित INR भुगतान',
                bn: 'সব প্ল্যানেই সম্পূর্ণ প্রিমিয়াম সুবিধা অন্তর্ভুক্ত · সুরক্ষিত INR চেকআউট',
                ta: 'அனைத்துத் திட்டங்களிலும் முழு பிரீமியம் சலுகைகள் அடங்கும்',
              })}
            </p>
          </div>
          {!studentUser && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="text-xs font-semibold text-[var(--er-accent-text)] hover:underline self-start sm:self-auto cursor-pointer"
            >
              {pickLang(lang, {
                en: 'Sign in first to link subscription across devices →',
                hi: 'सभी डिवाइस पर सिंक के लिए पहले साइन इन करें →',
                bn: 'সব ডিভাইসে সিঙ্ক করতে আগে সাইন ইন করুন →',
                ta: 'சாதனங்களில் ஒத்திசைக்க முதலில் உள்நுழையவும் →',
              })}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 items-stretch">
          {effectivePlans.map((plan) => {
            const highlighted = Boolean(
              focusedPlanId ? plan.id === focusedPlanId : plan.highlighted || plan.id === 'plan_3m'
            );
            const isCurrentActivePlan = isPremium && subscription?.planId === plan.id;
            const paymentLinkHref = getPlanPaymentLink(plan);
            const defaultFeatureList = [
              pickLang(lang, {
                en: 'Daily 2×100Q AI Mock Tests',
                hi: 'दैनिक 2×100Q AI मॉक टेस्ट',
                bn: 'দৈনিক ২×১০০Q AI মক টেস্ট',
                ta: 'தினசரி 2×100Q AI தேர்வுகள்',
              }),
              pickLang(lang, {
                en: '100-Question Verified PYQ PDFs & Books',
                hi: '100-प्रश्नों वाले PYQ PDF व डिजिटल बुक्स',
                bn: '১০০-প্রশ্নের PYQ PDF ও ডিজিটাল বই',
                ta: '100-வினா PYQ PDFகள் & டிஜிட்டல் நூலகம்',
              }),
              pickLang(lang, {
                en: 'CA PDFs (Daily, Weekly, Monthly, 6M)',
                hi: 'करंट अफेयर्स PDF (दैनिक से 6 माह)',
                bn: 'কারেন্ট অ্যাফেয়ার্স PDF',
                ta: 'நடப்பு நிகழ்வுகள் PDF பதிவிறக்கம்',
              }),
              pickLang(lang, {
                en: 'Valid on Up to 2 Authorized Devices',
                hi: 'अधिकतम 2 अधिकृत डिवाइस पर मान्य',
                bn: 'সর্বোচ্চ ২টি অনুমোদিত ডিভাইসে সক্রিয়',
                ta: 'அதிகபட்சம் 2 சாதனங்களில் பயன்படுத்தலாம்',
              }),
            ];
            const benefitRows =
              plan.benefits && plan.benefits.length > 0 ? plan.benefits : defaultFeatureList;

            return (
              <div
                key={plan.id}
                className={`relative rounded-[20px] p-5 flex flex-col justify-between gap-4 transition-all ${
                  highlighted
                    ? 'bg-[var(--er-card)] er-diagonal-pattern border-2 border-[#2563EB] shadow-[0_18px_46px_rgba(37,99,235,0.16)] lg:-translate-y-1'
                    : 'bg-[var(--er-card)] border border-[var(--er-border)] hover:border-[#2563EB]/60 shadow-lg'
                }`}
              >
                {(highlighted || plan.promoBadge) && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#1D4ED8] text-white text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap shadow-md">
                    {plan.promoBadge ||
                      pickLang(lang, {
                        en: `Popular · Save ${plan.savingsPercent || 16}%`,
                        hi: `लोकप्रिय · ${plan.savingsPercent || 16}% बचत`,
                        bn: `জনপ্রিয় · ${plan.savingsPercent || 16}% সাশ্রয়`,
                        ta: `சிறந்த மதிப்பு · ${plan.savingsPercent || 16}% சேமிப்பு`,
                      })}
                  </div>
                )}

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <h3 className="text-base font-extrabold text-[var(--er-text)]">
                      {getPlanLocalizedTitle(plan, lang)}
                    </h3>
                    {plan.savingsPercent > 0 && !highlighted && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--er-success)]/15 border border-[var(--er-success)]/35 text-[10px] font-semibold text-[var(--er-success)]">
                        {pickLang(lang, {
                          en: `Save ${plan.savingsPercent}%`,
                          hi: `${plan.savingsPercent}% बचत`,
                          bn: `${plan.savingsPercent}% সাশ্রয়`,
                          ta: `${plan.savingsPercent}% சேமிப்பு`,
                        })}
                      </span>
                    )}
                    {isCurrentActivePlan && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/45 text-[10px] font-bold text-[var(--er-accent-text)]">
                        {pickLang(lang, { en: 'Current', hi: 'वर्तमान', bn: 'বর্তমান', ta: 'தற்போதைய' })}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold font-mono-num text-[var(--er-text)]">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs font-bold text-[var(--er-text-muted)]">
                        {`/ ${plan.durationMonths} ${
                          plan.durationMonths === 1
                            ? pickLang(lang, { en: 'month', hi: 'माह', bn: 'মাস', ta: 'மாதம்' })
                            : pickLang(lang, { en: 'months', hi: 'माह', bn: 'মাস', ta: 'மாதங்கள்' })
                        }`}
                      </span>
                    </div>
                    <div className="text-xs font-mono-num text-[var(--er-accent-text)] mt-1 font-semibold">
                      ≈ ₹{plan.monthlyEquivalentInr} /{' '}
                      {pickLang(lang, { en: 'month', hi: 'माह', bn: 'মাস', ta: 'மாதம்' })} ·{' '}
                      {plan.durationDays}{' '}
                      {pickLang(lang, { en: 'days', hi: 'दिन', bn: 'দিন', ta: 'நாட்கள்' })}
                    </div>
                    {plan.promoOfferText && (
                      <div className="mt-1.5 text-[11px] font-semibold text-emerald-500">
                        {plan.promoOfferText}
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2 pt-3 border-t border-[var(--er-border)] text-xs text-[var(--er-text-secondary)]">
                    {benefitRows.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[var(--er-success)] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Single Clean PAY NOW Button Directly Wired to Plan's Official Razorpay Payment Link */}
                <a
                  href={studentUser ? paymentLinkHref : '#login-required'}
                  target={studentUser ? '_blank' : undefined}
                  rel={studentUser ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (!studentUser) {
                      e.preventDefault();
                      playSoundEffect('click');
                      onOpenAuthModal();
                      return;
                    }
                    handlePayNowClick(plan);
                  }}
                  className={`min-h-[46px] w-full px-4 py-2.5 rounded-xl text-xs font-extrabold tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    highlighted
                      ? 'er-btn-primary shadow-[0_10px_24px_rgba(37,99,235,0.28)]'
                      : 'bg-[#1D4ED8] hover:bg-[#2563EB] text-white shadow-sm'
                  }`}
                >
                  <span>
                    {isCurrentActivePlan
                      ? `PAY NOW · EXTEND ₹${plan.priceInr}`
                      : `PAY NOW · ₹${plan.priceInr}`}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            );
          })}
        </div>

        {/* Payment Link Verification Helper + Support Notice */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-[var(--er-text)]">
                Already paid via Razorpay Payment Link?
              </div>
              <button
                type="button"
                onClick={() => setLinkVerifyOpen((v) => !v)}
                className="min-h-[34px] px-3 rounded-lg border border-blue-500/45 bg-blue-500/10 text-xs font-bold text-[var(--er-accent-text)] cursor-pointer"
              >
                {linkVerifyOpen ? 'Hide Verification Form' : 'Verify Payment ID (pay_...)'}
              </button>
            </div>
            {!linkVerifyOpen ? (
              <p className="text-xs text-[var(--er-text-secondary)]">
                Payments via official Razorpay Links activate automatically via webhook. If yours hasn&apos;t synced yet, click &ldquo;Verify Payment ID&rdquo; to activate instantly via server API verification.
              </p>
            ) : (
              <form onSubmit={handleVerifyPaymentLinkId} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <input
                  type="text"
                  required
                  value={linkPaymentId}
                  onChange={(e) => setLinkPaymentId(e.target.value)}
                  placeholder="pay_XXXXXXXXXXXXXX"
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] font-mono-num text-xs text-[var(--er-text)]"
                />
                <select
                  value={linkPlanId}
                  onChange={(e) => setLinkPlanId(e.target.value as SubscriptionPlanId | '')}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)]"
                >
                  <option value="">Auto-detect Plan from Amount</option>
                  {effectivePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (₹{p.priceInr})
                    </option>
                  ))}
                </select>
                {!studentUser?.email && (
                  <input
                    type="email"
                    value={linkEmail}
                    onChange={(e) => setLinkEmail(e.target.value)}
                    placeholder="Account email (optional)"
                    className="min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)]"
                  />
                )}
                <button
                  type="submit"
                  disabled={linkBusy}
                  className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 sm:col-span-3 sm:w-auto sm:justify-self-start"
                >
                  {linkBusy ? 'Verifying with Razorpay...' : 'Verify & Activate Membership'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/12 border border-blue-500/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="space-y-1 text-xs">
              <div className="font-bold text-[var(--er-text)]">Billing &amp; Activation Support</div>
              <p className="text-[var(--er-text-secondary)] leading-relaxed">
                Payment completed? If your membership is not activated, please contact{' '}
                <a
                  href="mailto:jihaha909@gmail.com?subject=ExamRatio%20Membership%20Activation%20Support"
                  className="font-bold text-[var(--er-accent-text)] hover:underline"
                >
                  jihaha909@gmail.com
                </a>{' '}
                with your payment ID.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Premium Benefits & Free Membership Comparison */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--er-text)] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[var(--er-accent-text)]" />
              <span>
                {pickLang(lang, {
                  en: 'What You Get With ExamRatio Premium',
                  hi: 'ExamRatio प्रीमियम के लाभ',
                  bn: 'ExamRatio প্রিমিয়ামের সুবিধাসমূহ',
                  ta: 'ExamRatio பிரீமியத்தில் கிடைக்கும் சலுகைகள்',
                })}
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {premiumBenefits.map((b, idx) => {
              const Icon = b.Icon;
              return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-start gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-500/12 border border-blue-500/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[var(--er-text)]">{b.title}</div>
                    <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">{b.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Free Membership',
                  hi: 'निःशुल्क सदस्यता',
                  bn: 'ফ্রি মেম্বারশিপ',
                  ta: 'இலவச உறுப்பினர் திட்டம்',
                })}
              </h2>
              <span className="px-2.5 py-0.5 rounded-md bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[11px] font-semibold text-[var(--er-text-secondary)]">
                ₹0
              </span>
            </div>

            <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
              {pickLang(lang, {
                en: 'Start preparing right away with 1 free Previous Year Paper PDF per exam and 2 complimentary full mock tests (1 SSC + 1 Railway).',
                hi: 'प्रत्येक परीक्षा के 1 निःशुल्क पिछले वर्ष के पेपर और 2 निःशुल्क मॉक टेस्ट (1 SSC + 1 रेलवे) के साथ तुरंत तैयारी शुरू करें।',
                bn: 'প্রতিটি পরীক্ষার ১টি ফ্রি বিগত বছরের প্রশ্নপত্র ও ২টি ফ্রি মক টেস্ট দিয়ে এখনই শুরু করুন।',
                ta: 'ஒவ்வொரு தேர்வுக்கும் 1 இலவச முந்தைய ஆண்டு வினாத்தாள் மற்றும் 2 இலவச மாதிரித் தேர்வுகளுடன் உடனே தொடங்குங்கள்.',
              })}
            </p>

            <ul className="space-y-2.5 text-xs text-[var(--er-text-secondary)]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--er-success)] shrink-0 mt-0.5" />
                <span>
                  {pickLang(lang, {
                    en: '1 Free SSC Mock Test + 1 Free Railway Mock Test (2 total)',
                    hi: '1 निःशुल्क SSC मॉक + 1 निःशुल्क रेलवे मॉक (कुल 2)',
                    bn: '১টি ফ্রি SSC মক + ১টি ফ্রি রেলওয়ে মক (মোট ২টি)',
                    ta: '1 இலவச SSC தேர்வு + 1 இலவச ரயில்வே தேர்வு (மொத்தம் 2)',
                  })}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--er-success)] shrink-0 mt-0.5" />
                <span>
                  {pickLang(lang, {
                    en: '1 Free Previous Year Paper PDF across all competitive exams',
                    hi: 'सभी प्रतियोगी परीक्षाओं के लिए 1 निःशुल्क पिछले वर्ष का पेपर PDF',
                    bn: 'প্রতিটি পরীক্ষার ১টি ফ্রি বিগত বছরের প্রশ্নপত্র PDF',
                    ta: 'அனைத்துப் போட்டித் தேர்வுகளுக்கும் 1 இலவச முந்தைய ஆண்டு வினாத்தாள் PDF',
                  })}
                </span>
              </li>
              <li className="flex items-start gap-2 text-[var(--er-text-muted)]">
                <Lock className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
                <span>
                  {pickLang(lang, {
                    en: 'Additional PYQ PDFs, VEDA AI Assistant & full analytics require Premium',
                    hi: 'अतिरिक्त PYQ PDF, VEDA AI असिस्टेंट और विश्लेषण प्रीमियम में शामिल हैं',
                    bn: 'অতিরিক্ত PYQ PDF, VEDA AI ও অ্যানালিটিক্স প্রিমিয়ামে',
                    ta: 'கூடுதல் PYQ PDF, VEDA AI & பகுப்பாய்வு பிரீமியத்தில்',
                  })}
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--er-border)]">
            <button
              type="button"
              onClick={onNavigatePractice}
              className="er-press-btn min-h-[42px] w-full px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-text)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <BookOpen className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>
                {pickLang(lang, {
                  en: 'Open Previous Year Papers',
                  hi: 'पिछले वर्ष के पेपर खोलें',
                  bn: 'বিগত বছরের প্রশ্নপত্র দেখুন',
                  ta: 'முந்தைய ஆண்டு வினாத்தாள்களைத் திற',
                })}
              </span>
            </button>
            <button
              type="button"
              onClick={onNavigateMocks}
              className="er-press-btn min-h-[42px] w-full px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-bg)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-accent-text)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>
                {isPremium
                  ? pickLang(lang, {
                      en: 'Open Mock Test Arena',
                      hi: 'मॉक टेस्ट खोलें',
                      bn: 'মক টেস্ট দেখুন',
                      ta: 'மாதிரித் தேர்வைத் திற',
                    })
                  : pickLang(lang, {
                      en: `Go to Mock Tests (${totalFreeMocksRemaining}/2 free left)`,
                      hi: `मॉक टेस्ट पर जाएं (${totalFreeMocksRemaining}/2 शेष)`,
                      bn: `মক টেস্টে যান (${totalFreeMocksRemaining}/২ বাকি)`,
                      ta: `தேர்வுகளுக்குச் செல் (${totalFreeMocksRemaining}/2 மீதி)`,
                    })}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 4. Manage Subscription & Billing History Section */}
      <section
        ref={manageSectionRef}
        className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Manage Subscription',
                  hi: 'सदस्यता प्रबंधन',
                  bn: 'সাবস্ক্রিপশন পরিচালনা',
                  ta: 'சந்தா மேலாண்மை',
                })}
              </h2>
              <p className="text-xs text-[var(--er-text-muted)]">
                {pickLang(lang, {
                  en: 'Review your active plan, expiry date, and verified payment history',
                  hi: 'अपना सक्रिय प्लान, समाप्ति तिथि और सत्यापित भुगतान इतिहास देखें',
                  bn: 'আপনার সক্রিয় প্ল্যান, মেয়াদ ও যাচাইকৃত পেমেন্ট ইতিহাস দেখুন',
                  ta: 'உங்கள் செயலில் உள்ள திட்டம், காலாவதி தேதி மற்றும் கட்டண வரலாற்றைப் பார்க்கவும்',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setManageOpen((o) => !o)}
            className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer self-start sm:self-auto"
          >
            {manageOpen
              ? pickLang(lang, { en: 'Hide Details', hi: 'छुपाएं', bn: 'লুকান', ta: 'மறை' })
              : pickLang(lang, { en: 'Show Details', hi: 'विवरण देखें', bn: 'বিস্তারিত দেখুন', ta: 'விவரங்களைக் காட்டு' })}
          </button>
        </div>

        {(manageOpen || isPremium) && (
          <div className="space-y-4 pt-3 border-t border-[var(--er-border)]">
            <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-[var(--er-text-muted)]">
                  {pickLang(lang, {
                    en: 'Plan Status',
                    hi: 'प्लान स्थिति',
                    bn: 'প্ল্যানের অবস্থা',
                    ta: 'திட்ட நிலை',
                  })}
                </div>
                <div className="text-sm font-bold text-[var(--er-text)]">
                  {isPremium
                    ? `${subscription?.planName || 'ExamRatio Premium'} · ${
                        subscription?.status === 'cancelled'
                          ? pickLang(lang, {
                              en: 'Renewal Cancelled',
                              hi: 'नवीनीकरण रद्द',
                              bn: 'রিনিউয়াল বাতিল',
                              ta: 'புதுப்பித்தல் ரத்து',
                            })
                          : pickLang(lang, {
                              en: 'Active',
                              hi: 'सक्रिय',
                              bn: 'সক্রিয়',
                              ta: 'செயலில்',
                            })
                      }`
                    : pickLang(lang, {
                        en: 'Free Membership (2 Free Mock Tests: 1 SSC + 1 Railway)',
                        hi: 'निःशुल्क सदस्यता (2 फ्री मॉक: 1 SSC + 1 रेलवे)',
                        bn: 'ফ্রি মেম্বারশিপ (২টি ফ্রি মক: ১টি SSC + ১টি রেলওয়ে)',
                        ta: 'இலவச திட்டம் (2 இலவச தேர்வுகள்: 1 SSC + 1 ரயில்வே)',
                      })}
                </div>
                {formattedExpiry && (
                  <div className="text-xs font-mono-num text-[var(--er-text-secondary)]">
                    {isPremium
                      ? pickLang(lang, {
                          en: `Valid until ${formattedExpiry.dateStr} (${formattedExpiry.daysLeft} days left)`,
                          hi: `${formattedExpiry.dateStr} तक वैध (${formattedExpiry.daysLeft} दिन शेष)`,
                          bn: `${formattedExpiry.dateStr} পর্যন্ত বৈধ (${formattedExpiry.daysLeft} দিন বাকি)`,
                          ta: `${formattedExpiry.dateStr} வரை செல்லுபடியாகும் (${formattedExpiry.daysLeft} நாட்கள் மீதி)`,
                        })
                      : `${pickLang(lang, {
                          en: 'Expired on',
                          hi: 'समाप्ति तिथि:',
                          bn: 'মেয়াদ শেষ:',
                          ta: 'காலாவதியான தேதி:',
                        })} ${formattedExpiry.dateStr}`}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isPremium ? (
                  <button
                    type="button"
                    onClick={() => plansSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="er-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs cursor-pointer"
                  >
                    {pickLang(lang, {
                      en: 'Upgrade Plan',
                      hi: 'प्लान अपग्रेड करें',
                      bn: 'প্ল্যান আপগ্রেড করুন',
                      ta: 'திட்டத்தை மேம்படுத்து',
                    })}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => plansSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                      className="er-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs cursor-pointer"
                    >
                      {pickLang(lang, {
                        en: 'Extend / Switch Plan',
                        hi: 'अवधि बढ़ाएं / बदलें',
                        bn: 'মেয়াদ বাড়ান / পরিবর্তন',
                        ta: 'திட்டத்தை நீட்டிக்கவும்',
                      })}
                    </button>
                    {subscription?.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelOpen(true)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-400 cursor-pointer"
                      >
                        {pickLang(lang, {
                          en: 'Cancel Renewal',
                          hi: 'रिन्यूअल रद्द करें',
                          bn: 'রিনিউয়াল বাতিল করুন',
                          ta: 'புதுப்பித்தலை ரத்து செய்',
                        })}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Subscription History */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[var(--er-text-secondary)]">
                {pickLang(lang, {
                  en: 'Subscription History',
                  hi: 'सदस्यता इतिहास',
                  bn: 'সাবস্ক্রিপশন ইতিহাস',
                  ta: 'சந்தா வரலாறு',
                })}
              </div>
              {!subscription ||
              !subscription.subscriptionHistory ||
              subscription.subscriptionHistory.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[var(--er-bg)] border border-[var(--er-border)] text-xs text-[var(--er-text-muted)]">
                  {pickLang(lang, {
                    en: 'No past or active subscriptions yet.',
                    hi: 'अभी तक कोई सदस्यता इतिहास दर्ज नहीं है।',
                    bn: 'এখনো কোনো সাবস্ক্রিপশন ইতিহাস নেই।',
                    ta: 'சந்தா வரலாறு எதுவும் இன்னும் இல்லை.',
                  })}
                </div>
              ) : (
                <div className="divide-y divide-[var(--er-border)] rounded-2xl bg-[var(--er-bg)] border border-[var(--er-border)]">
                  {subscription.subscriptionHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--er-text)]">{item.planName}</div>
                        <div className="font-mono-num text-[var(--er-text-muted)]">
                          {new Date(item.startedAt).toLocaleDateString(getLocaleCode(lang))} →{' '}
                          {new Date(item.expiresAt).toLocaleDateString(getLocaleCode(lang))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 font-mono-num">
                        <span className="font-bold text-[var(--er-accent-text)]">
                          ₹{Math.round(item.amountPaise / 100)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border uppercase ${
                            item.status === 'active'
                              ? 'bg-[var(--er-success)]/15 border-[var(--er-success)]/40 text-[var(--er-success)]'
                              : item.status === 'cancelled'
                              ? 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-300'
                              : 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                          }`}
                        >
                          {item.status === 'active'
                            ? pickLang(lang, { en: 'Active', hi: 'सक्रिय', bn: 'সক্রিয়', ta: 'செயலில்' })
                            : item.status === 'cancelled'
                            ? pickLang(lang, { en: 'Cancelled', hi: 'रद्द', bn: 'বাতিল', ta: 'ரத்து' })
                            : pickLang(lang, { en: 'Expired', hi: 'समाप्त', bn: 'মেয়াদোত্তীর্ণ', ta: 'காலாவதியானது' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payment Attempts & Verification History */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[var(--er-text-secondary)]">
                {pickLang(lang, {
                  en: 'Razorpay Payment & Verification History',
                  hi: 'Razorpay भुगतान सत्यापन इतिहास',
                  bn: 'Razorpay পেমেন্ট যাচাই ইতিহাস',
                  ta: 'Razorpay கட்டணச் சரிபார்ப்பு வரலாறு',
                })}
              </div>
              {(() => {
                const list =
                  subscription?.paymentHistory && subscription.paymentHistory.length > 0
                    ? subscription.paymentHistory
                    : subscription?.recentPayments || [];
                if (list.length === 0) {
                  return (
                    <div className="p-4 rounded-2xl bg-[var(--er-bg)] border border-[var(--er-border)] text-xs text-[var(--er-text-muted)]">
                      {pickLang(lang, {
                        en: 'No payment attempts recorded yet.',
                        hi: 'अभी तक कोई भुगतान प्रयास दर्ज नहीं है।',
                        bn: 'এখনো কোনো পেমেন্ট প্রচেষ্টা রেকর্ড নেই।',
                        ta: 'கட்டண முயற்சி எதுவும் இன்னும் பதிவாகவில்லை.',
                      })}
                    </div>
                  );
                }
                return (
                  <div className="divide-y divide-[var(--er-border)] rounded-2xl bg-[var(--er-bg)] border border-[var(--er-border)]">
                    {list.map((p) => (
                      <div
                        key={p.orderId}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-[var(--er-text)]">
                            {p.planName}{' '}
                            {p.upiApp && p.upiApp !== 'other' && (
                              <span className="ml-1.5 text-[10px] font-mono-num uppercase text-[var(--er-accent-text)]">
                                · {p.upiApp}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-num text-[var(--er-text-muted)]">
                            {p.paymentId || p.orderId} ·{' '}
                            {new Date(p.paidAt || p.createdAt || Date.now()).toLocaleDateString(
                              getLocaleCode(lang)
                            )}
                          </div>
                          {p.failureReason && (
                            <div className="text-[11px] text-rose-500">{p.failureReason}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono-num shrink-0">
                          <span className="font-bold text-[var(--er-accent-text)]">
                            ₹{Math.round(p.amountPaise / 100)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border uppercase ${
                              p.status === 'paid'
                                ? 'bg-[var(--er-success)]/15 border-[var(--er-success)]/40 text-[var(--er-success)]'
                                : p.status === 'failed'
                                ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                                : 'bg-blue-500/15 border-blue-500/45 text-[var(--er-accent-text)]'
                            }`}
                          >
                            {p.status === 'paid'
                              ? pickLang(lang, {
                                  en: 'Verified',
                                  hi: 'सत्यापित',
                                  bn: 'যাচাইকৃত',
                                  ta: 'சரிபார்க்கப்பட்டது',
                                })
                              : p.status === 'failed'
                              ? pickLang(lang, {
                                  en: 'Failed',
                                  hi: 'विफल',
                                  bn: 'ব্যর্থ',
                                  ta: 'தோல்வி',
                                })
                              : pickLang(lang, {
                                  en: 'Pending',
                                  hi: 'लंबित',
                                  bn: 'অপেক্ষমান',
                                  ta: 'நிலுவையில்',
                                })}
                          </span>
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              disabled={checkingOrderId === p.orderId}
                              onClick={() => void handleCheckOrderStatus(p.orderId)}
                              className="px-2 py-0.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB] text-[10px] text-[var(--er-text)] cursor-pointer"
                            >
                              {checkingOrderId === p.orderId ? '...' : 'Sync'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </section>

      {/* 5. Authorized Devices (Up to 2 Devices) & Subscription Terms */}
      <section className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--er-text)]">
                Subscription Account Limits &amp; Authorized Devices (Max 2 Devices)
              </h2>
              <p className="text-xs text-[var(--er-text-muted)]">
                Each ExamRatio subscription account supports a maximum of 2 authorized devices/users at a time.
              </p>
            </div>
          </div>
          {studentUser && (
            <span className="font-mono-num text-xs font-bold text-[var(--er-accent-text)]">
              {devices.length} / 2 Devices Active
            </span>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs text-[var(--er-text-secondary)] space-y-1.5">
          <div className="font-bold text-[var(--er-text)]">Subscription Terms</div>
          <ul className="list-disc pl-4 space-y-1">
            <li>Plans activate instantly after verified Razorpay checkout (UPI, Cards, Net Banking, Wallets).</li>
            <li>Up to 2 authorized devices/users may access a single subscription account simultaneously.</li>
            <li>You can sign out any authorized device below or from Profile Settings before adding a new device.</li>
          </ul>
        </div>

        {studentUser && devices.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {devices.map((dev) => (
              <div
                key={dev.sessionId}
                className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-bg)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--er-text)]">
                    <span className="truncate">{dev.deviceName}</span>
                    {dev.isCurrent && (
                      <span className="text-[10px] font-bold text-emerald-500">· Current</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--er-text-muted)] mt-0.5">
                    Last active: {new Date(dev.lastActiveAt).toLocaleString()}
                  </div>
                </div>
                {!dev.isCurrent && (
                  <button
                    type="button"
                    disabled={revokingSessionId === dev.sessionId}
                    onClick={() => void handleRevokeDevice(dev.sessionId)}
                    className="min-h-[34px] px-3 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-bold text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cancel Renewal Confirmation Modal */}
      {confirmCancelOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-section-enter w-full max-w-sm rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Cancel Auto-Renewal?',
                hi: 'ऑटो-रिन्यूअल रद्द करें?',
                bn: 'অটো-রিনিউয়াল বাতিল করবেন?',
                ta: 'தானியங்கி புதுப்பித்தலை ரத்து செய்யவா?',
              })}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
              {pickLang(lang, {
                en: 'Your current Premium membership will stay active until its expiry date, and will not renew automatically.',
                hi: 'आपकी वर्तमान प्रीमियम सदस्यता समाप्ति तिथि तक सक्रिय रहेगी और स्वतः नवीनीकृत नहीं होगी।',
                bn: 'আপনার বর্তমান প্রিমিয়াম মেম্বারশিপ মেয়াদ শেষ হওয়া পর্যন্ত সক্রিয় থাকবে।',
                ta: 'உங்கள் தற்போதைய பிரீமியம் உறுப்பினர் திட்டம் காலாவதி தேதி வரை செயலில் இருக்கும்.',
              })}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] cursor-pointer"
              >
                {pickLang(lang, { en: 'Keep Active', hi: 'जारी रखें', bn: 'চালু রাখুন', ta: 'தொடரவும்' })}
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleCancelRenewal()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {cancelling
                  ? '...'
                  : pickLang(lang, {
                      en: 'Confirm Cancel',
                      hi: 'रद्द करें',
                      bn: 'বাতিল নিশ্চিত করুন',
                      ta: 'ரத்து செய்',
                    })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
