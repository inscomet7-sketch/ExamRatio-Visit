import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  CreditCard,
  Download,
  FileCheck2,
  Info,
  Lock,
  RefreshCcw,
  Shield,
  Terminal,
} from 'lucide-react';
import { pickLang, t } from '../data/i18n.ts';
import type { Language } from '../types/exam.ts';

interface AboutExamRatioProps {
  lang: Language;
  appName?: string;
  isInstallable?: boolean;
  isInstalled?: boolean;
  isIOS?: boolean;
  onInstallApp?: () => void;
  onShowIOSInstall?: () => void;
  onBackToSettings: () => void;
  onOpenDeveloperOptions: () => void;
}

export function AboutExamRatio({
  lang,
  appName = 'ExamRatio',
  isInstallable = false,
  isInstalled = false,
  isIOS = false,
  onInstallApp,
  onShowIOSInstall,
  onBackToSettings,
  onOpenDeveloperOptions,
}: AboutExamRatioProps) {
  const sections = [
    { id: 'about-platform', label: '1. About ExamRatio' },
    { id: 'user-agreement', label: '2. User Agreement' },
    { id: 'privacy-policy', label: '3. Privacy Policy' },
    { id: 'subscription-policy', label: '4. Subscription Policy' },
    { id: 'refund-policy', label: '5. Refund Policy' },
    { id: 'disclaimer', label: '6. Disclaimer' },
  ];

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToSettings}
          className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[var(--er-accent-text)]" />
          <span>
            {pickLang(lang, {
              en: 'Back to Settings',
              hi: 'सेटिंग्स पर वापस जाएं',
              bn: 'সেটিংসে ফিরে যান',
              ta: 'அமைப்புகளுக்குத் திரும்பு',
            })}
          </span>
        </button>
        <span className="text-xs font-mono-num text-[var(--er-text-muted)]">
          {appName} · Version 2.5.0 · Legal &amp; Policy Reference
        </span>
      </div>

      {/* Header Banner */}
      <section className="p-6 sm:p-8 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#2563EB]/12 border border-[#2563EB]/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--er-text)] tracking-tight">
              About {appName} &amp; Platform Policies
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1 leading-relaxed">
              Clear overview of {appName}&apos;s mission, exam preparation ecosystem, user terms, privacy commitments,
              subscription billing rules, refund conditions, and regulatory disclaimers.
            </p>
          </div>
        </div>

        {/* Section Jump Links */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--er-border)]">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => jumpTo(sec.id)}
              className="px-3 py-1.5 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB]/60 text-xs font-medium text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer transition-colors"
            >
              {sec.label}
            </button>
          ))}
        </div>
      </section>

      {/* Section 1: About ExamRatio */}
      <article
        id="about-platform"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <BookOpen className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            1. About {appName}
          </h2>
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Platform Introduction</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          {appName} is a structured, multilingual Computer-Based Test (CBT) preparation platform engineered
          for aspirants preparing for Staff Selection Commission (SSC CGL, CHSL, MTS, CPO, GD), Indian
          Railways (RRB NTPC, Group D, ALP, Technician, JE), and State/Police recruitment examinations
          across India.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Vision &amp; Educational Mission</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Our mission is to make exam-authentic practice accessible without distractions, inflated rank
          claims, or confusing paywalls. Every question bank item, negative marking formula, and timing rule
          mirrors actual TCS iON and official recruitment exam standards.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Core Preparation Features</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Aspirants get access to official-pattern Previous Year Papers (PDF archive with an in-app protected reader),
          verified shift-wise MCQs, live full-length CBT mock examinations, daily 20-question free tests,
          mistake tracking, live student rankings based on actual completed mocks, curated Current Affairs &amp; Paid Exam News,
          and VEDA AI step-by-step doubt solving.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Regional Language Support</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          {appName} supports English, Hindi (हिन्दी), Bengali (বাংলা), Tamil (தமிழ்), and administrator-managed
          regional packs so students can switch interface and question language seamlessly at any point
          during practice or CBT simulation.
        </p>
      </article>

      {/* Section 2: User Agreement */}
      <article
        id="user-agreement"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <FileCheck2 className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            2. User Agreement
          </h2>
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Account Responsibilities</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          By creating an account on {appName}, you agree to provide accurate registration information and
          keep your sign-in credentials confidential. Accounts are strictly for individual, personal study
          and may not be shared, sold, or accessed via automated scripts.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Acceptable Usage</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          All practice content, explanations, mock test sets, and analytics visualizations remain the
          intellectual property of {appName}. Scraping, bulk downloading, redistributing paid PYQ sets, or
          attempting to bypass rate limits, authentication checks, or subscription verification is strictly
          prohibited and may result in temporary suspension or permanent account termination.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Test &amp; Ranking Rules</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Mock test scores, accuracy percentages, and leaderboard points are calculated exclusively from
          submitted test responses under the configured exam marking scheme (including negative marking where
          applicable). Manipulating submission payloads or client timers violates fair-ranking rules and
          invalidates leaderboard eligibility.
        </p>
      </article>

      {/* Section 3: Privacy Policy */}
      <article
        id="privacy-policy"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <Shield className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            3. Privacy Policy
          </h2>
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Information We Collect</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          {appName} collects only the information necessary to operate your preparation account: your chosen
          username, display name, verified email address (when provided), selected target exams, study
          attempts, wrong-question bank, bookmarks, mock scores, study goals, and notification preferences.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Storage &amp; Cryptographic Security</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Account passwords and verification codes are stored exclusively as salted cryptographic hashes —
          plain-text passwords are never stored or visible to administrators. Session authentication uses
          signed HttpOnly cookies and short-lived authorization tokens. {appName} never stores credit card,
          debit card, or UPI PIN credentials on its servers.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Data Retention &amp; Account Deletion</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Your study history remains stored to preserve progress analytics across sessions. You may request
          account and personal data deletion anytime by writing to support@examratio.in from your registered
          email address; verified payment tax records are retained only as required by applicable law.
        </p>
      </article>

      {/* Section 4: Subscription Policy */}
      <article
        id="subscription-policy"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <CreditCard className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            4. Subscription Policy
          </h2>
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Free Tier vs. Premium Plans</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Every {appName} account receives Daily 20-Question Free Practice, sample subject questions, and
          complimentary mock tests (1 SSC + 1 Railway) at no charge. Premium plans — highlighted by our
          popular 1 Year Pass (₹499 / 365 days) along with 6-month, 3-month, and 1-month passes — unlock
          unlimited CBT mock tests, complete PYQ archives, detailed analytics, and priority AI solutions.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Payment Verification &amp; Activation</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          All subscription purchases are processed in Indian Rupees (INR) through verified Razorpay
          checkout supporting UPI, Debit &amp; Credit Cards, Net Banking, and Wallets. Membership benefits
          activate automatically only after server-side cryptographic signature and gateway/webhook
          verification confirm successful capture. Pending authorizations do not unlock paid access
          until settlement completes.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Validity, Renewal &amp; Expiry</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Subscriptions remain active for the exact duration of the purchased pass and expire automatically at
          the end of the validity period. Extending an active subscription adds the new duration on top of
          your remaining expiry date. Cancelling renewal stops future billing while preserving access until
          your existing expiry timestamp.
        </p>
      </article>

      {/* Section 5: Refund Policy */}
      <article
        id="refund-policy"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <RefreshCcw className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            5. Refund Policy
          </h2>
        </div>

        <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 text-xs sm:text-sm text-[var(--er-text)] leading-relaxed font-medium">
          &ldquo;Subscription purchases are generally non-refundable after activation. Refunds may be considered
          for duplicate payments, failed transactions or other valid circumstances, subject to applicable laws
          and payment-provider rules.&rdquo;
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">How Duplicate or Failed Payments Are Handled</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          If your bank or UPI app debits an amount for a failed or incomplete order without activating
          Premium, the gateway automatically reconciles and reverses unsettled debits within 5–7 working days.
          For duplicate charges against the same plan period, email your Transaction / Order ID and registered
          User ID to support@examratio.in within 7 days of purchase for verification and reversal.
        </p>
      </article>

      {/* Section 6: Disclaimer */}
      <article
        id="disclaimer"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <Lock className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            6. Disclaimer
          </h2>
        </div>

        <h3 className="text-sm font-bold text-[var(--er-text)]">Independent Educational Platform</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          {appName} is an independent private educational and practice platform. It is not affiliated with,
          endorsed by, or officially connected to the Staff Selection Commission (SSC), Railway Recruitment
          Boards (RRB), Indian Railways, or any Government of India department or examination authority.
        </p>

        <h3 className="text-sm font-bold text-[var(--er-text)]">No Guarantee of Exam Selection</h3>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          While we carefully verify past exam questions, explanations, and marking schemes, {appName} does
          not guarantee final merit list selection, rank, cut-off qualification, or government employment.
          Official exam notifications, syllabi, dates, and final answer keys published on official government
          websites remain the sole authoritative source.
        </p>
      </article>

      {/* Section 7: Developer Information & App Install */}
      <article
        id="developer-information"
        className="p-6 sm:p-7 rounded-[20px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4 scroll-mt-24"
      >
        <div className="flex items-center gap-2.5 text-[var(--er-accent-text)]">
          <Code2 className="w-5 h-5 shrink-0" />
          <h2 className="text-lg sm:text-xl font-extrabold text-[var(--er-text)]">
            Developer Information
          </h2>
        </div>

        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
          Developed and maintained by the {appName} Engineering Team for competitive exam aspirants across India.
          Version 2.5.0 · Support: support@examratio.in
        </p>

        <div className="pt-3 border-t border-[var(--er-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--er-text)]">
              {appName} Progressive Web App
            </div>
            <div className="text-[11px] text-[var(--er-text-muted)]">
              {isInstalled
                ? 'Installed as an offline-ready app on this device.'
                : 'Install for quick launch, full-screen CBT focus, and offline readiness.'}
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-bold text-emerald-500">
              <CheckCircle2 className="w-4 h-4" />
              <span>App Installed</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isInstallable && onInstallApp && !isIOS) {
                  onInstallApp();
                } else {
                  onShowIOSInstall?.();
                }
              }}
              className="er-btn-primary min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{t(lang, 'installApp')}</span>
            </button>
          )}
        </div>
      </article>

      {/* Absolute Bottom Secret Developer Options Entry */}
      <div className="pt-4 border-t border-[var(--er-border)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--er-text-muted)]">
        <span>
          Support: support@examratio.in · © {new Date().getFullYear()} {appName}
        </span>
        <button
          type="button"
          onClick={onOpenDeveloperOptions}
          className="px-3 py-1.5 rounded-lg border border-transparent hover:border-[var(--er-border)] text-[11px] font-medium text-[var(--er-text-muted)] hover:text-[var(--er-text-secondary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Developer Options</span>
        </button>
      </div>
    </div>
  );
}
