import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Bot,
  ClipboardCheck,
  Crown,
  FileCheck2,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type { Language, SubscriptionPlan, SubscriptionSnapshot } from '../types/exam.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

interface PremiumSubscriptionAdProps {
  lang: Language;
  plans?: SubscriptionPlan[];
  subscription?: SubscriptionSnapshot | null;
  registeredUsersCount?: number;
  onUnlockPremium: () => void;
  onClose?: () => void;
}

const FALLBACK_ACTUAL_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan_1m',
    name: 'Basic (1 Month)',
    durationMonths: 1,
    durationDays: 30,
    priceInr: 99,
    amountPaise: 9900,
    monthlyEquivalentInr: 99,
    savingsPercent: 0,
    highlighted: false,
    enabled: true,
    sortOrder: 1,
    paymentLinkUrl: 'https://rzp.io/rzp/1901p21B',
    benefits: [
      '2 Daily AI Mock Tests (100Q Each)',
      '100-Question Verified PYQ PDFs & Keys',
      '16-Subject Digital Book Library + CA PDFs',
      'Up to 2 Authorized Devices per Account',
    ],
  },
  {
    id: 'plan_2m',
    name: 'Standard (2 Months)',
    durationMonths: 2,
    durationDays: 60,
    priceInr: 179,
    amountPaise: 17900,
    monthlyEquivalentInr: 90,
    savingsPercent: 10,
    highlighted: false,
    enabled: true,
    sortOrder: 2,
    promoBadge: 'Save 10%',
    paymentLinkUrl: 'https://rzp.io/rzp/UFR9M5H',
    benefits: [
      '2 Daily AI Mock Tests (100Q Each)',
      '100-Question Verified PYQ PDFs & Keys',
      '16-Subject Digital Book Library + CA PDFs',
      'Up to 2 Authorized Devices per Account',
    ],
  },
  {
    id: 'plan_3m',
    name: 'Popular (3 Months)',
    durationMonths: 3,
    durationDays: 90,
    priceInr: 249,
    amountPaise: 24900,
    monthlyEquivalentInr: 83,
    savingsPercent: 16,
    highlighted: true,
    enabled: true,
    sortOrder: 3,
    promoBadge: 'Popular · ₹249',
    paymentLinkUrl: 'https://rzp.io/rzp/1fv7fpV1',
    benefits: [
      '2 Daily AI Mock Tests (100Q Each)',
      '100-Question Verified PYQ PDFs & Keys',
      '16-Subject Digital Book Library + VEDA AI',
      'Up to 2 Authorized Devices per Account',
    ],
  },
  {
    id: 'plan_6m',
    name: 'Premium (6 Months)',
    durationMonths: 6,
    durationDays: 180,
    priceInr: 499,
    amountPaise: 49900,
    monthlyEquivalentInr: 83,
    savingsPercent: 16,
    highlighted: false,
    enabled: true,
    sortOrder: 4,
    promoBadge: 'Best Value · 6M',
    paymentLinkUrl: 'https://rzp.io/rzp/OiHfzoiY',
    benefits: [
      '2 Daily AI Mock Tests (100Q Each)',
      '100-Question Verified PYQ PDFs & Keys',
      '16-Subject Digital Book Library + VEDA AI',
      'Up to 2 Authorized Devices per Account',
    ],
  },
  {
    id: 'plan_12m',
    name: 'Ultimate (12 Months)',
    durationMonths: 12,
    durationDays: 365,
    priceInr: 799,
    amountPaise: 79900,
    monthlyEquivalentInr: 67,
    savingsPercent: 33,
    highlighted: false,
    enabled: true,
    sortOrder: 5,
    promoBadge: '1 Year Pass',
    paymentLinkUrl: 'https://rzp.io/rzp/QCme7b33',
    benefits: [
      '2 Daily AI Mock Tests (100Q Each)',
      '100-Question Verified PYQ PDFs & Keys',
      '16-Subject Digital Book Library + VEDA AI',
      'Up to 2 Authorized Devices per Account',
    ],
  },
];

export function PremiumSubscriptionAd({
  lang,
  plans = [],
  subscription,
  registeredUsersCount = 0,
  onUnlockPremium,
  onClose,
}: PremiumSubscriptionAdProps) {
  const isPremium = Boolean(subscription?.isPremium);
  if (isPremium) return null;

  const activePlans = (plans.length > 0 ? plans : FALLBACK_ACTUAL_PLANS)
    .filter((p) => p.enabled !== false)
    .slice()
    .sort((a, b) => a.durationMonths - b.durationMonths);

  const lowestPlanPrice = activePlans.reduce((min, p) => Math.min(min, p.priceInr), Infinity);
  const lowestMonthlyEq = activePlans.reduce(
    (min, p) => Math.min(min, p.monthlyEquivalentInr || p.priceInr),
    Infinity
  );
  const startingPassPrice = Number.isFinite(lowestPlanPrice) ? lowestPlanPrice : 99;
  const effectiveMonthlyPrice = Number.isFinite(lowestMonthlyEq) ? lowestMonthlyEq : 67;
  const featuredPlan =
    activePlans.find((p) => p.highlighted) ??
    activePlans[2] ??
    activePlans[activePlans.length - 1] ??
    FALLBACK_ACTUAL_PLANS[2];
  const actualPlanBenefits =
    featuredPlan.benefits && featuredPlan.benefits.length > 0
      ? featuredPlan.benefits
      : FALLBACK_ACTUAL_PLANS[2].benefits ?? [];

  const benefits = [
    {
      Icon: Layers,
      label: pickLang(lang, {
        en: '100-Question Complete PYQ Papers (All 21 Exams)',
        hi: '100 प्रश्नों के संपूर्ण PYQ पेपर (सभी 21 परीक्षाएं)',
        bn: '১০০ প্রশ্নের সম্পূর্ণ PYQ পেপার (২১টি পরীক্ষা)',
        ta: '100 வினாக்கள் முழு PYQ தாள்கள் (21 தேர்வுகள்)',
      }),
    },
    {
      Icon: ClipboardCheck,
      label: pickLang(lang, {
        en: 'Unlimited 100Q Official CBT Mock Tests',
        hi: 'असीमित 100Q ऑफिशियल CBT मॉक टेस्ट',
        bn: 'সীমাহীন ১০০Q অফিসিয়াল CBT মক টেস্ট',
        ta: 'வரம்பற்ற 100Q அதிகாரப்பூர்வ மாதிரித் தேர்வுகள்',
      }),
    },
    {
      Icon: BookOpenCheck,
      label: pickLang(lang, {
        en: '400+ Page Digital Books & Short Notes',
        hi: '400+ पेज डिजिटल बुक्स व शॉर्ट नोट्स',
        bn: '৪০০+ পৃষ্ঠার ডিজিটাল বই ও শর্ট নোটস',
        ta: '400+ பக்க டிஜிட்டல் நூல்கள் & குறிப்புகள்',
      }),
    },
    {
      Icon: FileCheck2,
      label: pickLang(lang, {
        en: 'Detailed Solutions & Answer Keys',
        hi: 'विस्तृत हल और उत्तर कुंजी',
        bn: 'বিস্তারিত সমাধান ও উত্তরপত্র',
        ta: 'விரிவான தீர்வுகள் & விடைக்குறிப்புகள்',
      }),
    },
    {
      Icon: Bot,
      label: pickLang(lang, {
        en: 'AI Learning Assistant – VEDA',
        hi: 'AI लर्निंग असिस्टेंट – VEDA',
        bn: 'AI লার্নিং অ্যাসিস্ট্যান্ট – VEDA',
        ta: 'AI கற்றல் உதவியாளர் – VEDA',
      }),
    },
    {
      Icon: Award,
      label: pickLang(lang, {
        en: 'All-India Rank & Mistake Analytics',
        hi: 'ऑल-इंडिया रैंक व गलती विश्लेषण',
        bn: 'অল-ইন্ডিয়া র‍্যাংক ও ভুল বিশ্লেষণ',
        ta: 'அகில இந்திய தரவரிசை & பகுப்பாய்வு',
      }),
    },
  ];

  const handleCtaClick = () => {
    playSoundEffect('click');
    triggerHaptic(14);
    onUnlockPremium();
  };

  const handleDismiss = () => {
    playSoundEffect('click');
    triggerHaptic(8);
    onClose?.();
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-label="ExamRatio Premium Subscription Advertisement"
      className="relative overflow-hidden rounded-3xl border border-[#F59E0B]/45 bg-gradient-to-br from-[#0B1E49] via-[#0F2557] to-[#1D4ED8] text-white shadow-[0_22px_58px_rgba(11,30,73,0.38)]"
    >
      {/* Top Navy-Royal-Gold Precision Hairline */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#2563EB]"
      />

      {/* Explicit User-Triggered Close Button (Never auto-closes; stays hidden only for current session) */}
      {onClose && (
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close advertisement"
          title="Close advertisement"
          className="er-press-icon absolute top-3.5 right-3.5 z-20 min-h-[44px] min-w-[44px] rounded-xl bg-white/95 hover:bg-white text-[#0B1E49] border border-[#F59E0B]/50 shadow-lg flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-5 h-5 stroke-[2.4]" />
        </button>
      )}

      <div className="p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-stretch">
        {/* Left Column: Crisp Value Proposition + Benefits + Primary CTA */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-5">
          {/* Mobile Geometric Navy/Blue/Gold Selection Crest */}
          <div className="lg:hidden relative overflow-hidden rounded-2xl border border-[#F59E0B]/35 bg-[#0B1E49] h-28 flex items-center justify-between px-4">
            <svg
              aria-hidden="true"
              viewBox="0 0 360 112"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <circle cx="290" cy="56" r="76" fill="none" stroke="rgba(245,158,11,0.22)" strokeWidth="1.2" />
              <circle cx="290" cy="56" r="46" fill="none" stroke="rgba(37,99,235,0.45)" strokeWidth="1.2" strokeDasharray="4 4" />
            </svg>
            <div className="relative z-10 pr-12">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#FBBF24]">
                Official Aspirant Pass
              </div>
              <div className="font-display text-base font-extrabold text-white mt-0.5">
                200Q Daily AI Mocks · 420+ PYQs
              </div>
            </div>
            <Crown className="w-8 h-8 text-[#F59E0B] relative z-10 shrink-0 mr-10" />
          </div>

          <div className={`space-y-3 ${onClose ? 'pr-12 lg:pr-0' : ''}`}>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-100">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F59E0B]/18 border border-[#FBBF24]/50 text-[#FCD34D]">
                <Crown className="w-3.5 h-3.5 shrink-0 text-[#FBBF24]" />
                <span>ExamRatio Premium</span>
              </span>
              <span className="text-white font-semibold tracking-wider font-mono tabular-nums">
                {isPremium
                  ? `${subscription?.planName || 'Active Membership'}`
                  : effectiveMonthlyPrice < startingPassPrice
                  ? `From ₹${startingPassPrice} · ₹${effectiveMonthlyPrice}/mo`
                  : `From ₹${startingPassPrice}/mo`}
              </span>
              {registeredUsersCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-white/12 border border-white/25 text-[10px] font-mono tabular-nums text-white">
                  {registeredUsersCount.toLocaleString('en-IN')} Students
                </span>
              )}
            </div>

            <h2
              className="font-display text-xl sm:text-2xl lg:text-[27px] font-extrabold tracking-tight text-white leading-[1.18] max-w-2xl"
              style={{ textWrap: 'balance' }}
            >
              {pickLang(lang, {
                en: 'Crack SSC, Railway & Police Exams with ExamRatio Premium Pass',
                hi: 'ExamRatio प्रीमियम के साथ SSC, रेलवे व पुलिस परीक्षाओं की संपूर्ण तैयारी करें',
                bn: 'ExamRatio প্রিমিয়ামের সাথে SSC, রেলওয়ে ও পুলিশ পরীক্ষার সম্পূর্ণ প্রস্তুতি নিন',
                ta: 'ExamRatio பிரீமியத்துடன் SSC, ரயில்வே & காவல்துறை தேர்வுகளில் வெற்றி பெறுங்கள்',
              })}
            </h2>
          </div>

          {/* 6 Concise Core Benefits */}
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
            {benefits.map((item) => {
              const Icon = item.Icon;
              return (
                <li
                  key={item.label}
                  className="flex items-start gap-2.5 text-xs sm:text-[13px] text-blue-50 leading-snug"
                >
                  <span className="w-5 h-5 rounded-md bg-[#2563EB]/45 border border-[#F59E0B]/40 text-[#FCD34D] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-medium">{item.label}</span>
                </li>
              );
            })}
          </ul>

          {/* Primary CTA + Transparent Payment Info */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleCtaClick}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B1E49] text-sm font-black tracking-wide inline-flex items-center justify-center gap-2.5 shadow-[0_12px_30px_rgba(245,158,11,0.3)] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Crown className="w-4 h-4" />
              <span>{isPremium ? 'MANAGE PASS' : 'VIEW PLANS & PAY NOW'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-[11px] sm:text-xs text-blue-100">
              <ShieldCheck className="w-4 h-4 text-[#FBBF24] shrink-0" />
              <span>
                {isPremium
                  ? pickLang(lang, {
                      en: 'Your Premium pass is active — view billing & expiry',
                      hi: 'आपका प्रीमियम पास सक्रिय है — विवरण देखें',
                      bn: 'আপনার প্রিমিয়াম পাস সক্রিয় — বিবরণ দেখুন',
                      ta: 'உங்கள் பிரீமியம் திட்டம் செயலில் உள்ளது',
                    })
                  : pickLang(lang, {
                      en: 'Verified Razorpay UPI, Cards & NetBanking · Instant activation',
                      hi: 'सुरक्षित Razorpay UPI, कार्ड व नेटबैंकिंग · तुरंत एक्टिवेशन',
                      bn: 'সুরক্ষিত Razorpay UPI, কার্ড ও নেটব্যাংকিং · তাৎক্ষণিক সক্রিয়তা',
                      ta: 'பாதுகாப்பான Razorpay UPI & கார்டுகள் · உடனடி செயல்பாடு',
                    })}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Bespoke Geometric Crest Banner + Verified Subscription Tiers */}
        <div
          className={`lg:col-span-5 flex flex-col justify-between gap-3.5 rounded-2xl border border-white/20 bg-[#0B1E49]/65 p-3.5 sm:p-4 backdrop-blur-sm ${
            onClose ? 'lg:pt-12' : ''
          }`}
        >
          {/* Desktop Geometric Selection Shield Visual */}
          <div className="hidden lg:flex relative overflow-hidden rounded-xl border border-[#F59E0B]/35 bg-gradient-to-r from-[#0B1E49] via-[#0F2557] to-[#1D4ED8]/80 px-4 py-3.5 items-center justify-between gap-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 360 96"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <circle cx="305" cy="48" r="64" fill="none" stroke="rgba(245,158,11,0.22)" strokeWidth="1" />
              <circle cx="305" cy="48" r="40" fill="none" stroke="rgba(255,255,255,0.16)" strokeDasharray="3 4" />
            </svg>
            <div className="relative z-10 min-w-0">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#FBBF24]">
                ExamRatio Selection Crest
              </div>
              <div className="text-xs font-bold text-white mt-0.5 truncate">
                24/7 CBT Practice · 100Q Verified PYQs · 16 Books
              </div>
            </div>
            <div className="relative z-10 w-10 h-10 rounded-xl bg-[#F59E0B]/18 border border-[#F59E0B]/55 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#FBBF24]" />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white">
              Choose Your Pass
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#FCD34D] font-semibold">
              {activePlans.length} Plans
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {activePlans.map((plan) => {
              const isBest = Boolean(plan.highlighted || plan.durationMonths >= 6);
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={handleCtaClick}
                  className={`group text-left p-3 rounded-xl border transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-1.5 min-h-[76px] ${
                    isBest
                      ? 'border-[#F59E0B] bg-white text-[#0B1E49] shadow-lg'
                      : 'border-white/20 bg-white/10 text-white hover:border-[#F59E0B]/70'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div
                      className={`text-[11px] font-bold truncate ${
                        isBest ? 'text-[#0B1E49]' : 'text-blue-50'
                      }`}
                    >
                      {plan.name}
                    </div>
                    {plan.promoBadge ? (
                      <div
                        className={`text-[10px] font-bold truncate ${
                          isBest ? 'text-[#1D4ED8]' : 'text-[#FCD34D]'
                        }`}
                      >
                        {plan.promoBadge}
                      </div>
                    ) : (
                      <div
                        className={`text-[10px] truncate ${
                          isBest ? 'text-slate-600' : 'text-blue-200/80'
                        }`}
                      >
                        {plan.durationDays} Days Access
                      </div>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-1 pt-0.5">
                    <span
                      className={`font-mono tabular-nums text-lg sm:text-xl font-extrabold ${
                        isBest ? 'text-[#1D4ED8]' : 'text-white'
                      }`}
                    >
                      ₹{plan.priceInr}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[10px] ${
                        isBest ? 'text-slate-600' : 'text-blue-100'
                      }`}
                    >
                      ₹{plan.monthlyEquivalentInr}/mo
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-blue-100/95 leading-relaxed pt-1 border-t border-white/15">
            {actualPlanBenefits.join(' · ')}
          </p>
        </div>
      </div>
    </motion.section>
  );
}
