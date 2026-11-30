import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Crown,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type { Language, PopupSettings, SubscriptionPlan } from '../types/exam.ts';

interface PremiumIntroModalProps {
  open: boolean;
  lang: Language;
  popupConfig?: PopupSettings;
  plans?: SubscriptionPlan[];
  isPremium?: boolean;
  registeredUsersCount?: number;
  onClose: () => void;
  onUpgrade: (selectedPlanId?: string) => void;
}

const DEFAULT_PROMO_PLANS = [
  { id: 'plan_1m', label: 'Basic · 1M', priceInr: 99, tag: null },
  { id: 'plan_2m', label: 'Standard · 2M', priceInr: 179, tag: 'Save 10%' },
  { id: 'plan_3m', label: 'Popular · 3M', priceInr: 249, tag: 'Popular' },
  { id: 'plan_6m', label: 'Premium · 6M', priceInr: 499, tag: 'Best Value' },
  { id: 'plan_12m', label: 'Ultimate · 12M', priceInr: 799, tag: '1 Year' },
];

export function PremiumIntroModal({
  open,
  lang,
  popupConfig,
  plans = [],
  isPremium = false,
  registeredUsersCount = 0,
  onClose,
  onUpgrade,
}: PremiumIntroModalProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<string>('plan_3m');

  if (!open || isPremium) return null;

  const displayPlans =
    plans.length > 0
      ? plans
          .filter((p) => p.enabled !== false)
          .slice()
          .sort((a, b) => a.durationMonths - b.durationMonths)
          .slice(0, 5)
          .map((p) => ({
            id: p.id,
            label: p.name,
            priceInr: p.priceInr,
            tag: p.promoBadge || (p.highlighted ? 'Popular' : p.durationMonths >= 12 ? '1 Year' : null),
          }))
      : DEFAULT_PROMO_PLANS;

  const customHeadline =
    popupConfig?.headline?.trim() ||
    pickLang(lang, {
      en: 'ExamRatio All-India Aspirant Pass',
      hi: 'ExamRatio ऑल-इंडिया एस्पिरेंट पास',
      bn: 'ExamRatio অল-ইন্ডিয়া প্রিমিয়াম পাস',
      ta: 'ExamRatio அனைத்து-இந்திய தேர்வு பாஸ்',
    });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="premium-campaign-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl rounded-2xl bg-[var(--er-card)] border border-[#F59E0B]/45 shadow-[0_24px_60px_rgba(11,30,73,0.58)] overflow-hidden my-auto"
      >
        {/* Geometric Navy / Royal Blue / Gold Crest Hero (Zero Student Photos) */}
        <div className="relative h-44 sm:h-48 overflow-hidden bg-gradient-to-br from-[#0B1E49] via-[#0F2557] to-[#1D4ED8]">
          <svg
            aria-hidden="true"
            viewBox="0 0 640 220"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <radialGradient id="er-modal-glow" cx="84%" cy="34%" r="52%">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.28" />
                <stop offset="55%" stopColor="#2563EB" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#0B1E49" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="er-modal-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            <rect width="640" height="220" fill="url(#er-modal-glow)" />
            <g stroke="rgba(255,255,255,0.08)" strokeWidth="1" fill="none">
              <circle cx="520" cy="110" r="145" />
              <circle cx="520" cy="110" r="105" />
              <circle cx="520" cy="110" r="66" stroke="rgba(245,158,11,0.34)" strokeDasharray="5 5" />
              <path d="M0 175 L640 70" />
              <path d="M0 205 L640 120" />
            </g>
            {/* Geometric Selection Crest */}
            <g transform="translate(476, 62)">
              <polygon
                points="44,4 82,22 82,58 44,90 6,58 6,22"
                fill="rgba(11,30,73,0.72)"
                stroke="url(#er-modal-gold)"
                strokeWidth="2.4"
              />
              <polygon
                points="44,16 68,28 68,53 44,75 20,53 20,28"
                fill="rgba(37,99,235,0.28)"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1.2"
              />
              <path
                d="M31 46 L41 56 L60 34"
                fill="none"
                stroke="#FBBF24"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>

          {/* Subtle Shimmer Sweep */}
          <motion.div
            aria-hidden="true"
            initial={{ x: '-100%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 4.5, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/12 to-transparent skew-x-12"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close advertisement"
            title="Close"
            className="er-press-icon absolute top-3 right-3 z-20 min-h-[44px] min-w-[44px] rounded-xl bg-white/95 text-[#0B1E49] border border-[#F59E0B]/50 hover:bg-white shadow-lg flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5 stroke-[2.4]" />
          </button>

          <div className="relative z-10 h-full p-5 sm:p-6 pr-16 flex flex-col justify-between">
            <div className="flex flex-wrap items-center gap-2 self-start">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F59E0B] text-[#0B1E49] text-[10px] font-black uppercase tracking-[0.14em] shadow-md">
                <Crown className="w-3.5 h-3.5" />
                <span>{isPremium ? 'PREMIUM MEMBER PASS' : 'OFFICIAL SELECTION PASS'}</span>
              </div>
              {registeredUsersCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/40 border border-white/25 text-[10px] font-bold text-blue-50 font-mono-num">
                  <span>{registeredUsersCount.toLocaleString('en-IN')} Verified Students</span>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <h2
                id="premium-campaign-title"
                className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-tight"
              >
                {customHeadline}
              </h2>
              <p className="text-xs sm:text-sm text-blue-100 max-w-lg leading-relaxed">
                {pickLang(lang, {
                  en: 'Unlock 420+ Complete Original PYQs, Daily 200Q AI Mock Tests & 16-Subject Digital Library Books.',
                  hi: '420+ पूर्ण मूल PYQ पेपर्स, डेली AI मॉक टेस्ट और 16 विषयों की डिजिटल लाइब्रेरी अनलॉक करें।',
                  bn: '৪২০+ সম্পূর্ণ আসল PYQ পেপার, দৈনিক AI মক ও ১৬টি বিষয়ের বই আনলক করুন।',
                  ta: '420+ முழு PYQ தாள்கள், தினசரி AI தேர்வுகள் & 16 பாடப் புத்தகங்களைத் திறக்கவும்.',
                })}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {popupConfig?.discountNote && (
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 dark:bg-[#2563EB]/12 border border-[#2563EB]/35 text-xs font-semibold text-[var(--er-accent-text)]">
              {popupConfig.discountNote}
            </div>
          )}

          {/* Selectable Membership Tiers (All 5 Plans) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {displayPlans.map((plan) => {
              const active = selectedPlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`relative p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#2563EB] bg-blue-50/80 dark:bg-[#2563EB]/15 ring-1 ring-[#2563EB]/50'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/45'
                  }`}
                >
                  {plan.tag && (
                    <span className="block text-[9px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5 truncate">
                      {plan.tag}
                    </span>
                  )}
                  <div className="text-[11px] font-bold text-[var(--er-text)] truncate">{plan.label}</div>
                  <div className="text-base sm:text-lg font-extrabold font-mono-num text-[var(--er-accent-text)] mt-0.5">
                    ₹{plan.priceInr}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Core Value Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              {
                icon: FileCheck2,
                text: pickLang(lang, {
                  en: 'Complete 100-Question PYQ PDFs (All 21 Exam Categories)',
                  hi: 'सभी 21 परीक्षा श्रेणियों के 100-प्रश्नों वाले संपूर्ण PYQ PDF',
                  bn: '২১টি পরীক্ষা বিভাগের ১০০-প্রশ্নের সম্পূর্ণ PYQ PDF',
                  ta: 'அனைத்து 21 தேர்வுகளின் 100-வினா முழு PYQ PDFகள்',
                }),
              },
              {
                icon: BookOpen,
                text: pickLang(lang, {
                  en: 'Full 16-Subject Digital Book Library + Downloads',
                  hi: '16 विषयों की ई-बुक लाइब्रेरी व ऑफ़लाइन डाउनलोड',
                  bn: '১৬টি বিষয়ের বই ও অফলাইন PDF ডাউনলোড',
                  ta: '16 பாடப் புத்தகங்கள் & PDF பதிவிறக்கம்',
                }),
              },
              {
                icon: Sparkles,
                text: pickLang(lang, {
                  en: 'Fast Unlimited VEDA AI Solutions & Photo Solver',
                  hi: 'तेज़ असीमित VEDA AI ट्यूटर व फोटो सॉल्वर',
                  bn: 'দ্রুত আনলিমিটেড VEDA AI সমাধান',
                  ta: 'விரைவான வரம்பற்ற VEDA AI தீர்வுகள்',
                }),
              },
              {
                icon: Check,
                text: pickLang(lang, {
                  en: 'Real-Time Rank, +2/-0.50 SSC & +1/-0.33 RRB CBT',
                  hi: 'ऑफिशियल मार्किंग (+2/-0.50 व +1/-0.33) CBT मॉक',
                  bn: 'অফিশিয়াল মার্কিং CBT মক ও র‍্যাংক',
                  ta: 'அதிகாரப்பூர்வ மதிப்பெண் CBT மாதிரித் தேர்வு',
                }),
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-start gap-2.5 text-[var(--er-text)]"
                >
                  <Icon className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span className="leading-snug font-medium">{item.text}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--er-text-muted)]">
            <ShieldCheck className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
            <span>
              {pickLang(lang, {
                en: 'Secure Razorpay verification · UPI, Cards, NetBanking & Wallets accepted',
                hi: 'सुरक्षित Razorpay भुगतान · UPI, कार्ड, नेटबैंकिंग व वॉलेट उपलब्ध',
                bn: 'নিরাপদ Razorpay পেমেন্ট · UPI, কার্ড, নেটব্যাংকিং ও ওয়ালেট',
                ta: 'பாதுகாப்பான Razorpay கட்டணம் · UPI, கார்டுகள், நெட்பேங்கிங் & வாலட்',
              })}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onUpgrade(selectedPlanId)}
              className="er-btn-primary flex-1 min-h-[46px] px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>
                {pickLang(lang, {
                  en: 'Subscribe Now',
                  hi: 'अभी सब्सक्राइब करें',
                  bn: 'এখনই সাবস্ক্রাইব করুন',
                  ta: 'இப்போதே இணையவும்',
                })}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="er-press-btn min-h-[46px] px-5 py-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/45 text-xs sm:text-sm font-semibold text-[var(--er-text)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {pickLang(lang, {
                en: 'Skip for now',
                hi: 'अभी छोड़ें',
                bn: 'এখনই এড়িয়ে যান',
                ta: 'இப்போது தவிர்',
              })}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
