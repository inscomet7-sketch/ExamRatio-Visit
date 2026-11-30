import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { BACKUP_DIR } from './paths.ts';
import type {
  AdminAuditLogEntry,
  AdminConfigSnapshot,
  AdminNotificationBroadcast,
  AdminReminderSchedulePreset,
  AppAnnouncement,
  BackupFileInfo,
  BrandSettings,
  ControlCenterAnalytics,
  DailyStudyReminderSlot,
  FeatureFlags,
  HomeSectionConfig,
  ManagedLanguage,
  ManagedPaper,
  MembershipHistoryEntry,
  NavMenuConfig,
  NotificationCategory,
  PaymentGatewayStatus,
  PaymentOrderStatus,
  Question,
  RemoteAppConfig,
  StudyReminderPreferences,
  SubscriptionPlanExtended,
  SubscriptionPlanId,
  UpiAppId,
} from '../src/types/exam.ts';

// Pre-computed salted scrypt hashes for initial admin two-step verification (no plaintext secrets stored)
const DEFAULT_STEP1_HASH =
  '24eaa03cf644e6c16bb91b9be05f8aeb:7dfcbf748fe4d1e89573577fff243b7b1bc67f81fdc546a93227755684ea02f0544bbb6088c671aaf0e0ed6cf59452acb28ce45e5db0ada02bc67a36332ee615';
const DEFAULT_STEP2_HASH =
  'b7b3c77218aab5b2c17501366802b947:99532690cca8339ad3e8bff1f3e85cda561a8ade27d6ae8a4e7b095249a5f35a006b8749e0a673a01dd3cff22bea651e649eec29345bd1d115566f6ac549de24';

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export const DEFAULT_BRANDING: BrandSettings = {
  appName: 'ExamRatio',
  tagline: 'Practice Smart. Crack Exams.',
  logoUrl: '',
  primaryColor: '#2563EB',
  secondaryColor: '#1D4ED8',
  fontPreset: 'outfit_jakarta',
  splashLogoUrl: '',
  splashBgColor: '#1D4ED8',
  logoApproved: false,
  themeTokens: null,
  previousThemeTokens: null,
};

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  aiDostEnabled: true,
  currentAffairsEnabled: true,
  rankingsEnabled: true,
  dailyTestsEnabled: true,
  pyqsEnabled: true,
  subscriptionsEnabled: true,
  promotionalBannersEnabled: false,
  booksEnabled: true,
  studyPdfsEnabled: true,
  shortNotesEnabled: true,
  govtJobsEnabled: true,
};

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'daily_mock_highlight', title: 'Daily AI Mock Tests (Free 50Q · Premium 2×100Q)', enabled: true, order: 1 },
  { id: 'core_grid', title: '6-Card Study Hub (Books, PDF, Test Series, CA, PYQ, Short Notes)', enabled: true, order: 2 },
  { id: 'govt_jobs_highlight', title: 'Latest Government Jobs & Vacancy Alerts', enabled: true, order: 3 },
  { id: 'books_highlight', title: 'Complete Competitive Exam Books Library', enabled: true, order: 4 },
  { id: 'continue_reading', title: 'Continue Reading & Saved PDFs', enabled: true, order: 5 },
  { id: 'live_ca_preview', title: 'Latest Daily Current Affairs & News', enabled: true, order: 6 },
  { id: 'daily_practice', title: 'Daily Practice & Speed Test Strip', enabled: true, order: 7 },
];

export const DEFAULT_NAV_MENU_CONFIG: NavMenuConfig = {
  showSearchIcon: true,
  showDownloadIcon: true,
  showNotificationsIcon: true,
  showBottomNav: true,
  drawerLinks: [
    { id: 'home', label: 'Home Dashboard', view: 'dashboard', enabled: true },
    { id: 'books', label: 'Books Library (400+ Pages)', view: 'books', enabled: true },
    { id: 'study_pdfs', label: 'Study Material PDFs', view: 'study_pdfs', enabled: true },
    { id: 'short_notes', label: 'Short Notes (12 Subjects)', view: 'short_notes', enabled: true },
    { id: 'mock', label: 'Test Series & Mocks', view: 'mocks', enabled: true },
    { id: 'daily_ca', label: 'Daily Current Affairs', view: 'current_affairs', enabled: true },
    { id: 'news', label: 'Latest News Feed', view: 'news', enabled: true },
    { id: 'pyq', label: 'Previous Year Papers', view: 'pyqs', enabled: true },
    { id: 'downloads', label: 'Saved & Downloads', view: 'downloads', enabled: true },
    { id: 'ai', label: 'AI Tutor (VEDA)', view: 'ai_dost', enabled: true },
    { id: 'subscription', label: 'Premium Membership', view: 'subscription', enabled: true },
    { id: 'govt_jobs', label: 'Latest Govt Jobs', view: 'govt_jobs', enabled: true },
  ],
};

export const DEFAULT_REMOTE_CONFIG: RemoteAppConfig = {
  branding: DEFAULT_BRANDING,
  homeAnnouncementBanner: {
    enabled: false,
    text: '',
  },
  maintenanceMode: {
    enabled: false,
    message: 'ExamRatio is undergoing scheduled maintenance. Please check back in a few minutes.',
  },
  appUpdate: {
    message: '',
    minApkVersion: '2.5.0',
    newApkRequired: false,
  },
  featureFlags: DEFAULT_FEATURE_FLAGS,
  homeSections: DEFAULT_HOME_SECTIONS,
  navMenuConfig: DEFAULT_NAV_MENU_CONFIG,
};

const DEFAULT_PLANS_SEED: Array<SubscriptionPlanExtended> = [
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
    enabled: true,
    sortOrder: 1,
    benefits: [
      '2 Daily AI Mock Tests (100 Qs each · 200 Qs/day)',
      '365-Day Full Daily Test History & Solutions',
      'Complete 400+ Page Books, Study PDFs & PYQs',
      'Up to 2 authorized devices per account',
    ],
    promoBadge: '1 Month Validity',
    promoOfferText: null,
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
    enabled: true,
    sortOrder: 2,
    benefits: [
      '2 Daily AI Mock Tests (100 Qs each · 200 Qs/day)',
      '365-Day Full Daily Test History & Solutions',
      'Complete 400+ Page Books, Study PDFs & PYQs',
      'Up to 2 authorized devices per account',
    ],
    promoBadge: '2 Months · Save 10%',
    promoOfferText: 'Ideal for Tier-1 Sprint Revision',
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
    enabled: true,
    sortOrder: 3,
    benefits: [
      '2 Daily AI Mock Tests (100 Qs each · 200 Qs/day)',
      '365-Day Full Daily Test History & Analytics',
      'Complete 400+ Page Books, Short Notes & PYQs',
      'VEDA AI Doubt Solver + 2 Authorized Devices',
    ],
    promoBadge: 'Most Popular · 3 Months',
    promoOfferText: 'Top Aspirant Pick for Full Exam Cycle',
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
    enabled: true,
    sortOrder: 4,
    benefits: [
      '2 Daily AI Mock Tests (100 Qs each · 200 Qs/day)',
      'Complete 16-Subject Book & PDF Library + PYQs',
      'Daily, Weekly, Monthly & 6-Month CA PDFs',
      'Priority VEDA AI, Full Analytics & 2 Devices',
    ],
    promoBadge: '6 Months Validity',
    promoOfferText: 'Half-Year All-Exam Access',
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
    enabled: true,
    sortOrder: 5,
    benefits: [
      'Full 12-Month Unlimited AI Mocks (2×100Q Daily)',
      'All SSC, Railway, UP Police & State PSC Modules',
      'Every 400+ Page Reference Book & Short Notes PDF',
      'Unlimited VEDA AI + 2 Authorized Devices',
    ],
    promoBadge: 'Best Value · 12 Months',
    promoOfferText: 'Save 33% — Complete 1-Year Exam Pass',
    paymentLinkUrl: 'https://rzp.io/rzp/QCme7b33',
  },
];

const DEFAULT_LANGUAGES_SEED: Array<ManagedLanguage> = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    shortCode: 'EN',
    sampleGreeting: 'Practice Smart. Crack Exams.',
    enabled: true,
    isDefault: true,
    translations: {},
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    shortCode: 'हिन्दी',
    sampleGreeting: 'स्मार्ट अभ्यास करें। परीक्षा पास करें।',
    enabled: true,
    isDefault: false,
    translations: {},
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    shortCode: 'বাংলা',
    sampleGreeting: 'স্মার্ট অনুশীলন করুন। পরীক্ষায় সফল হোন।',
    enabled: true,
    isDefault: false,
    translations: {},
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    shortCode: 'தமிழ்',
    sampleGreeting: 'புத்திசாலித்தனமாகப் பயிற்சி செய்யுங்கள். தேர்வில் வெல்லுங்கள்.',
    enabled: true,
    isDefault: false,
    translations: {},
  },
];

export const DEFAULT_REMINDER_PREFS: StudyReminderPreferences = {
  slots: [
    { id: 'slot_1', label: 'Evening Revision', time: '20:00', enabled: false },
    { id: 'slot_2', label: 'Morning Practice', time: '07:30', enabled: false },
    { id: 'slot_3', label: 'Afternoon Mock Drill', time: '14:00', enabled: false },
    { id: 'slot_4', label: 'Night Vocab & GK', time: '22:00', enabled: false },
    { id: 'slot_5', label: 'Weekend Review', time: '10:00', enabled: false },
  ],
  quietHoursEnabled: true,
  quietHoursStart: '23:00',
  quietHoursEnd: '06:00',
  timezone: 'Asia/Kolkata',
};

export interface ControlCenterDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  requireStudent: (req: Request, res: Response, next: NextFunction) => void;
  hashSecret: (secret: string) => string;
  verifySecret: (secret: string, storedHash: string) => boolean;
  signCustomToken: (sub: string, role: string, ttlSeconds: number) => string;
  verifyCustomToken: (token: string) => { sub: string; role: string; exp: number } | null;
  getPaymentGatewayStatus: () => PaymentGatewayStatus;
  getBearerToken: (req: Request) => string | null;
  mapUserRow: (row: Record<string, unknown>) => Record<string, unknown>;
}

export function initControlCenterSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_login_attempts (
      ip_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_attempt_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_config_history (
      id TEXT PRIMARY KEY,
      config_key TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      duration_months INTEGER NOT NULL,
      duration_days INTEGER NOT NULL,
      price_inr INTEGER NOT NULL,
      amount_paise INTEGER NOT NULL,
      monthly_equivalent_inr INTEGER NOT NULL,
      savings_percent INTEGER NOT NULL DEFAULT 0,
      highlighted INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 10,
      benefits_json TEXT NOT NULL DEFAULT '[]',
      promo_badge TEXT,
      promo_offer_text TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_languages (
      code TEXT PRIMARY KEY,
      native_name TEXT NOT NULL,
      english_name TEXT NOT NULL,
      short_code TEXT NOT NULL,
      sample_greeting TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      translations_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      heading TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT,
      target_audience TEXT NOT NULL DEFAULT 'all',
      target_exam_group TEXT,
      status TEXT NOT NULL DEFAULT 'published',
      scheduled_at TEXT,
      published_at TEXT,
      send_notification INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      target_audience TEXT NOT NULL DEFAULT 'all',
      target_exam_group TEXT,
      status TEXT NOT NULL DEFAULT 'sent',
      scheduled_at TEXT,
      sent_at TEXT,
      total_targeted INTEGER NOT NULL DEFAULT 0,
      delivered_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_notification_prefs (
      user_id TEXT PRIMARY KEY,
      opt_in_broadcasts INTEGER NOT NULL DEFAULT 1,
      study_reminders_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_notifications_inbox (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      notification_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_reminder_schedules (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      message TEXT NOT NULL,
      time TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS managed_papers (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      paper_type TEXT NOT NULL DEFAULT 'mock',
      exam_code TEXT NOT NULL,
      exam_name TEXT NOT NULL,
      exam_year INTEGER NOT NULL,
      subject TEXT NOT NULL DEFAULT 'ALL',
      chapter TEXT NOT NULL DEFAULT 'Full Paper',
      total_questions INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL,
      marks_per_correct REAL NOT NULL DEFAULT 1,
      negative_marks REAL NOT NULL DEFAULT 0.25,
      status TEXT NOT NULL DEFAULT 'draft',
      scheduled_at TEXT,
      published_at TEXT,
      questions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe column additions for users
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'last_login_at')) {
    db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT;');
  }
  if (!userCols.some((c) => c.name === 'blocked')) {
    db.exec('ALTER TABLE users ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0;');
  }
  if (!userCols.some((c) => c.name === 'suspended_until')) {
    db.exec('ALTER TABLE users ADD COLUMN suspended_until TEXT;');
  }
  if (!userCols.some((c) => c.name === 'admin_notes')) {
    db.exec("ALTER TABLE users ADD COLUMN admin_notes TEXT DEFAULT '';");
  }

  // Safe column additions for payment_orders
  const payCols = db.prepare('PRAGMA table_info(payment_orders)').all() as Array<{ name: string }>;
  if (!payCols.some((c) => c.name === 'refund_status')) {
    db.exec("ALTER TABLE payment_orders ADD COLUMN refund_status TEXT NOT NULL DEFAULT 'none';");
  }
  if (!payCols.some((c) => c.name === 'refund_amount_paise')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN refund_amount_paise INTEGER NOT NULL DEFAULT 0;');
  }
  if (!payCols.some((c) => c.name === 'refund_id')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN refund_id TEXT;');
  }
  if (!payCols.some((c) => c.name === 'refunded_at')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN refunded_at TEXT;');
  }
  if (!payCols.some((c) => c.name === 'webhook_verified')) {
    db.exec('ALTER TABLE payment_orders ADD COLUMN webhook_verified INTEGER NOT NULL DEFAULT 0;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS membership_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'admin_granted',
      action TEXT NOT NULL DEFAULT 'grant',
      duration_days INTEGER NOT NULL DEFAULT 30,
      amount_paise INTEGER NOT NULL DEFAULT 0,
      granted_by TEXT,
      notes TEXT,
      started_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe column additions for subscription_plans & notifications
  const planCols = db.prepare('PRAGMA table_info(subscription_plans)').all() as Array<{ name: string }>;
  if (!planCols.some((c) => c.name === 'auto_renewal_enabled')) {
    db.exec('ALTER TABLE subscription_plans ADD COLUMN auto_renewal_enabled INTEGER NOT NULL DEFAULT 1;');
  }
  if (!planCols.some((c) => c.name === 'payment_link_url')) {
    db.exec('ALTER TABLE subscription_plans ADD COLUMN payment_link_url TEXT;');
  }
  const notifCols = db.prepare('PRAGMA table_info(notifications)').all() as Array<{ name: string }>;
  if (!notifCols.some((c) => c.name === 'target_user_ids_json')) {
    db.exec("ALTER TABLE notifications ADD COLUMN target_user_ids_json TEXT DEFAULT '[]';");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_inbox_user_created ON user_notifications_inbox(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_membership_hist_user ON membership_history(user_id, created_at DESC);
  `);

  // Seed default hashed step1 and step2 admin secrets (only if not yet stored)
  db.prepare('INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)').run(
    'admin_step1_hash',
    DEFAULT_STEP1_HASH
  );
  db.prepare('INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)').run(
    'admin_step2_hash',
    DEFAULT_STEP2_HASH
  );

  // Seed default remote_config in app_settings
  db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)').run(
    'remote_config',
    JSON.stringify(DEFAULT_REMOTE_CONFIG)
  );

  // Seed subscription plans and run idempotent v3 migration to exact 5 Razorpay-linked plans
  const nowIso = new Date().toISOString();
  const insertPlan = db.prepare(`
    INSERT OR IGNORE INTO subscription_plans (
      id, name, duration_months, duration_days, price_inr, amount_paise,
      monthly_equivalent_inr, savings_percent, highlighted, enabled, sort_order,
      benefits_json, promo_badge, promo_offer_text, payment_link_url, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of DEFAULT_PLANS_SEED) {
    insertPlan.run(
      p.id,
      p.name,
      p.durationMonths,
      p.durationDays,
      p.priceInr,
      p.amountPaise,
      p.monthlyEquivalentInr,
      p.savingsPercent,
      p.highlighted ? 1 : 0,
      p.enabled ? 1 : 0,
      p.sortOrder,
      JSON.stringify(p.benefits),
      p.promoBadge || null,
      p.promoOfferText || null,
      p.paymentLinkUrl || null,
      nowIso
    );
  }

  const plansV3Flag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'plans_5tier_v3_migrated'")
    .get() as { value?: string } | undefined;
  if (!plansV3Flag) {
    const upsertV3Plan = db.prepare(`
      INSERT INTO subscription_plans (
        id, name, duration_months, duration_days, price_inr, amount_paise,
        monthly_equivalent_inr, savings_percent, highlighted, enabled, sort_order,
        benefits_json, promo_badge, promo_offer_text, payment_link_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        duration_months = excluded.duration_months,
        duration_days = excluded.duration_days,
        price_inr = excluded.price_inr,
        amount_paise = excluded.amount_paise,
        monthly_equivalent_inr = excluded.monthly_equivalent_inr,
        savings_percent = excluded.savings_percent,
        highlighted = excluded.highlighted,
        enabled = excluded.enabled,
        sort_order = excluded.sort_order,
        benefits_json = excluded.benefits_json,
        promo_badge = excluded.promo_badge,
        promo_offer_text = excluded.promo_offer_text,
        payment_link_url = excluded.payment_link_url,
        updated_at = excluded.updated_at
    `);
    for (const p of DEFAULT_PLANS_SEED) {
      upsertV3Plan.run(
        p.id,
        p.name,
        p.durationMonths,
        p.durationDays,
        p.priceInr,
        p.amountPaise,
        p.monthlyEquivalentInr,
        p.savingsPercent,
        p.highlighted ? 1 : 0,
        p.enabled ? 1 : 0,
        p.sortOrder,
        JSON.stringify(p.benefits),
        p.promoBadge || null,
        p.promoOfferText || null,
        p.paymentLinkUrl || null,
        nowIso
      );
    }
    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('plans_5tier_v3_migrated', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(nowIso);
  }

  // Seed managed languages
  const insertLang = db.prepare(`
    INSERT OR IGNORE INTO app_languages (
      code, native_name, english_name, short_code, sample_greeting,
      enabled, is_default, translations_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const l of DEFAULT_LANGUAGES_SEED) {
    insertLang.run(
      l.code,
      l.nativeName,
      l.englishName,
      l.shortCode,
      l.sampleGreeting,
      l.enabled ? 1 : 0,
      l.isDefault ? 1 : 0,
      JSON.stringify(l.translations),
      nowIso
    );
  }

  // Seed default 5 daily study reminder schedule presets
  const insSchedule = db.prepare(`
    INSERT OR IGNORE INTO admin_reminder_schedules (id, label, message, time, enabled, sort_order, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const defaultSchedules: Array<Omit<AdminReminderSchedulePreset, 'updatedAt'>> = [
    {
      id: 'sched_morning',
      label: 'Morning Concept & Current Affairs',
      message: 'Start strong! Read today’s Current Affairs brief & revise 1 book chapter.',
      time: '07:30',
      enabled: true,
      sortOrder: 1,
    },
    {
      id: 'sched_midday',
      label: 'Afternoon Topic-Wise Drill',
      message: 'Take a quick 20-question Topic-Wise Practice drill to keep speed sharp.',
      time: '13:30',
      enabled: true,
      sortOrder: 2,
    },
    {
      id: 'sched_evening',
      label: 'Evening Full Mock / PYQ Session',
      message: 'Daily CBT Hour: Solve 1 complete Previous Year Question paper.',
      time: '19:30',
      enabled: true,
      sortOrder: 3,
    },
    {
      id: 'sched_night',
      label: 'Night Formula & Error Revision',
      message: 'Review recent mistakes and key Maths/Reasoning formulas before sleep.',
      time: '21:45',
      enabled: true,
      sortOrder: 4,
    },
    {
      id: 'sched_streak',
      label: 'Daily Streak Protection Alert',
      message: 'Keep your study streak alive! Complete today’s 20Q Daily Practice.',
      time: '22:30',
      enabled: true,
      sortOrder: 5,
    },
  ];
  for (const sc of defaultSchedules) {
    insSchedule.run(sc.id, sc.label, sc.message, sc.time, sc.enabled ? 1 : 0, sc.sortOrder ?? 1, nowIso);
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || 'unknown').slice(0, 64);
}

export function recordAuditLog(
  db: DatabaseSync,
  params: {
    actor: string;
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): void {
  const id = `aud-${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO admin_audit_logs (id, actor, action, target_type, target_id, details_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.actor,
    params.action,
    params.targetType ?? null,
    params.targetId ?? null,
    JSON.stringify(params.details ?? {}),
    params.ipAddress ?? null,
    new Date().toISOString()
  );
}

export function saveConfigSnapshot(
  db: DatabaseSync,
  configKey: 'global_settings' | 'subscription_plans' | 'languages',
  snapshot: unknown,
  changedBy: string,
  summary: string
): void {
  const id = `snap-${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO admin_config_history (id, config_key, snapshot_json, changed_by, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, configKey, JSON.stringify(snapshot), changedBy, summary, new Date().toISOString());
}

function normalizeHomeSections(raw?: HomeSectionConfig[]): HomeSectionConfig[] {
  const list = Array.isArray(raw) && raw.length > 0 ? raw : DEFAULT_HOME_SECTIONS;
  const seen = new Set<string>();
  const mapped: HomeSectionConfig[] = [];
  for (let idx = 0; idx < list.length; idx++) {
    const item = list[idx];
    if (!item || typeof item.id !== 'string') continue;
    const rawId = String(item.id);
    const id = (rawId === 'batches_highlight' ? 'books_highlight' : rawId) as HomeSectionConfig['id'];
    if (seen.has(id)) continue;
    seen.add(id);
    const title =
      rawId === 'batches_highlight'
        ? 'Complete Competitive Exam Books Library'
        : String(item.title || id).slice(0, 100);
    mapped.push({
      id,
      title,
      enabled: Boolean(item.enabled),
      order: Number(item.order) || idx + 1,
    });
  }
  return mapped.length > 0 ? mapped : DEFAULT_HOME_SECTIONS;
}

function normalizeDrawerLinks(
  raw?: NavMenuConfig['drawerLinks']
): NavMenuConfig['drawerLinks'] {
  const list = Array.isArray(raw) && raw.length > 0 ? raw : DEFAULT_NAV_MENU_CONFIG.drawerLinks;
  const cleaned = list
    .filter((l) => l && l.id !== 'batches' && l.view !== 'batches')
    .map((l) => ({
      id: String(l.id),
      label: String(l.label).slice(0, 60),
      view: String(l.view),
      enabled: Boolean(l.enabled),
    }));
  const nonJobLinks = cleaned.filter((l) => l.view !== 'govt_jobs' && l.id !== 'govt_jobs');
  const jobLinks = cleaned.filter((l) => l.view === 'govt_jobs' || l.id === 'govt_jobs');
  return jobLinks.length > 0
    ? [...nonJobLinks, jobLinks[0]]
    : [...nonJobLinks, { id: 'govt_jobs', label: 'Latest Govt Jobs', view: 'govt_jobs', enabled: true }];
}

export function getRemoteAppConfig(db: DatabaseSync): RemoteAppConfig {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('remote_config') as
    | { value?: string }
    | undefined;
  if (!row?.value) return DEFAULT_REMOTE_CONFIG;
  try {
    const parsed = JSON.parse(row.value) as Partial<RemoteAppConfig> & {
      featureFlags?: Record<string, unknown>;
    };
    const mergedFlags: Record<string, unknown> = {
      ...DEFAULT_FEATURE_FLAGS,
      ...(parsed.featureFlags || {}),
    };
    delete mergedFlags.batchesEnabled;

    return {
      branding: {
        ...DEFAULT_BRANDING,
        ...(parsed.branding || {}),
      },
      homeAnnouncementBanner: {
        enabled: Boolean(parsed.homeAnnouncementBanner?.enabled),
        text: String(parsed.homeAnnouncementBanner?.text || '').slice(0, 300),
      },
      maintenanceMode: {
        enabled: Boolean(parsed.maintenanceMode?.enabled),
        message: String(
          parsed.maintenanceMode?.message || DEFAULT_REMOTE_CONFIG.maintenanceMode.message
        ).slice(0, 400),
      },
      appUpdate: {
        message: String(parsed.appUpdate?.message || '').slice(0, 300),
        minApkVersion: String(parsed.appUpdate?.minApkVersion || '2.5.0').slice(0, 32),
        newApkRequired: Boolean(parsed.appUpdate?.newApkRequired),
      },
      featureFlags: mergedFlags as unknown as FeatureFlags,
      homeSections: normalizeHomeSections(parsed.homeSections),
      navMenuConfig: parsed.navMenuConfig
        ? {
            ...DEFAULT_NAV_MENU_CONFIG,
            ...parsed.navMenuConfig,
            drawerLinks: normalizeDrawerLinks(parsed.navMenuConfig.drawerLinks),
          }
        : DEFAULT_NAV_MENU_CONFIG,
    };
  } catch {
    return DEFAULT_REMOTE_CONFIG;
  }
}

export function saveRemoteAppConfig(
  db: DatabaseSync,
  next: Partial<RemoteAppConfig>,
  actor = 'admin'
): RemoteAppConfig {
  const cur = getRemoteAppConfig(db);
  saveConfigSnapshot(db, 'global_settings', cur, actor, 'Remote config update');

  const merged: RemoteAppConfig = {
    branding: {
      appName: String(next.branding?.appName ?? cur.branding.appName).trim().slice(0, 48) || 'ExamRatio',
      tagline: String(next.branding?.tagline ?? cur.branding.tagline).trim().slice(0, 100) || DEFAULT_BRANDING.tagline,
      logoUrl: String(next.branding?.logoUrl ?? cur.branding.logoUrl).trim().slice(0, 500),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(String(next.branding?.primaryColor || ''))
        ? String(next.branding!.primaryColor)
        : cur.branding.primaryColor,
      secondaryColor: /^#[0-9a-fA-F]{6}$/.test(String(next.branding?.secondaryColor || ''))
        ? String(next.branding!.secondaryColor)
        : cur.branding.secondaryColor,
      fontPreset:
        next.branding?.fontPreset && ['outfit_jakarta', 'manrope_dmsans', 'system'].includes(next.branding.fontPreset)
          ? next.branding.fontPreset
          : cur.branding.fontPreset,
      splashLogoUrl: String(next.branding?.splashLogoUrl ?? cur.branding.splashLogoUrl).trim().slice(0, 500),
      splashBgColor: /^#[0-9a-fA-F]{6}$/.test(String(next.branding?.splashBgColor || ''))
        ? String(next.branding!.splashBgColor)
        : cur.branding.splashBgColor,
      logoApproved:
        typeof next.branding?.logoApproved === 'boolean'
          ? next.branding.logoApproved
          : Boolean(cur.branding.logoApproved),
      themeTokens:
        next.branding?.themeTokens !== undefined
          ? next.branding.themeTokens
          : cur.branding.themeTokens ?? null,
      previousThemeTokens:
        next.branding?.previousThemeTokens !== undefined
          ? next.branding.previousThemeTokens
          : cur.branding.previousThemeTokens ?? null,
    },
    homeAnnouncementBanner: {
      enabled:
        typeof next.homeAnnouncementBanner?.enabled === 'boolean'
          ? next.homeAnnouncementBanner.enabled
          : cur.homeAnnouncementBanner.enabled,
      text: String(next.homeAnnouncementBanner?.text ?? cur.homeAnnouncementBanner.text).trim().slice(0, 300),
    },
    maintenanceMode: {
      enabled:
        typeof next.maintenanceMode?.enabled === 'boolean'
          ? next.maintenanceMode.enabled
          : cur.maintenanceMode.enabled,
      message: String(next.maintenanceMode?.message ?? cur.maintenanceMode.message).trim().slice(0, 400),
    },
    appUpdate: {
      message: String(next.appUpdate?.message ?? cur.appUpdate.message).trim().slice(0, 300),
      minApkVersion: String(next.appUpdate?.minApkVersion ?? cur.appUpdate.minApkVersion).trim().slice(0, 32),
      newApkRequired:
        typeof next.appUpdate?.newApkRequired === 'boolean'
          ? next.appUpdate.newApkRequired
          : cur.appUpdate.newApkRequired,
    },
    featureFlags: (() => {
      const ff = {
        ...cur.featureFlags,
        ...(next.featureFlags || {}),
      } as Record<string, unknown>;
      delete ff.batchesEnabled;
      return ff as unknown as FeatureFlags;
    })(),
    homeSections: normalizeHomeSections(
      Array.isArray(next.homeSections) ? next.homeSections : cur.homeSections
    ),
    navMenuConfig: next.navMenuConfig
      ? {
          showSearchIcon: next.navMenuConfig.showSearchIcon !== false,
          showDownloadIcon: next.navMenuConfig.showDownloadIcon !== false,
          showNotificationsIcon: next.navMenuConfig.showNotificationsIcon !== false,
          showBottomNav: next.navMenuConfig.showBottomNav !== false,
          drawerLinks: normalizeDrawerLinks(next.navMenuConfig.drawerLinks),
        }
      : cur.navMenuConfig || DEFAULT_NAV_MENU_CONFIG,
  };

  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES ('remote_config', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(merged));

  return merged;
}

export function getSubscriptionPlans(db: DatabaseSync, includeDisabled = false): SubscriptionPlanExtended[] {
  const rows = db
    .prepare(
      includeDisabled
        ? 'SELECT * FROM subscription_plans ORDER BY sort_order ASC, price_inr DESC'
        : 'SELECT * FROM subscription_plans WHERE enabled = 1 ORDER BY sort_order ASC, price_inr DESC'
    )
    .all() as Array<Record<string, unknown>>;

  const activeCounts = db
    .prepare(
      "SELECT plan_id, COUNT(*) AS cnt FROM subscriptions WHERE status = 'active' GROUP BY plan_id"
    )
    .all() as Array<{ plan_id: string; cnt: number }>;
  const countMap = new Map(activeCounts.map((r) => [r.plan_id, Number(r.cnt || 0)]));

  return rows.map((r) => {
    let benefits: string[] = [];
    try {
      const parsed = JSON.parse(String(r.benefits_json || '[]'));
      if (Array.isArray(parsed)) benefits = parsed.map(String);
    } catch {
      benefits = [];
    }
    return {
      id: String(r.id) as SubscriptionPlanId,
      name: String(r.name),
      durationMonths: Number(r.duration_months) || 1,
      durationDays: Number(r.duration_days) || 30,
      priceInr: Number(r.price_inr) || 99,
      amountPaise: Number(r.amount_paise) || 9900,
      monthlyEquivalentInr: Number(r.monthly_equivalent_inr) || 99,
      savingsPercent: Number(r.savings_percent) || 0,
      highlighted: Number(r.highlighted) === 1,
      enabled: Number(r.enabled) === 1,
      sortOrder: Number(r.sort_order) || 10,
      benefits,
      promoBadge: r.promo_badge ? String(r.promo_badge) : null,
      promoOfferText: r.promo_offer_text ? String(r.promo_offer_text) : null,
      paymentLinkUrl: r.payment_link_url ? String(r.payment_link_url) : null,
      autoRenewalEnabled: Number(r.auto_renewal_enabled ?? 1) === 1,
      subscriberCount: countMap.get(String(r.id)) || 0,
    };
  });
}

export function getManagedLanguages(db: DatabaseSync, includeDisabled = false): ManagedLanguage[] {
  const rows = db
    .prepare(
      includeDisabled
        ? 'SELECT * FROM app_languages ORDER BY is_default DESC, code ASC'
        : 'SELECT * FROM app_languages WHERE enabled = 1 ORDER BY is_default DESC, code ASC'
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    let translations: Record<string, string> = {};
    try {
      const parsed = JSON.parse(String(r.translations_json || '{}'));
      if (parsed && typeof parsed === 'object') {
        translations = parsed as Record<string, string>;
      }
    } catch {
      translations = {};
    }
    return {
      code: String(r.code),
      nativeName: String(r.native_name),
      englishName: String(r.english_name),
      shortCode: String(r.short_code),
      sampleGreeting: String(r.sample_greeting || ''),
      enabled: Number(r.enabled) === 1,
      isDefault: Number(r.is_default) === 1,
      translations,
    };
  });
}

function processScheduledDispatches(db: DatabaseSync): void {
  const nowIso = new Date().toISOString();
  // 1. Scheduled announcements ready for publish
  const dueAnnouncements = db
    .prepare("SELECT * FROM announcements WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?")
    .all(nowIso) as Array<Record<string, unknown>>;

  for (const ann of dueAnnouncements) {
    db.prepare("UPDATE announcements SET status = 'published', published_at = ?, updated_at = ? WHERE id = ?").run(
      nowIso,
      nowIso,
      String(ann.id)
    );
    if (Number(ann.send_notification) === 1) {
      dispatchBroadcastNotification(db, {
        title: String(ann.heading),
        body: String(ann.description).slice(0, 260),
        category: 'announcement',
        targetAudience: (String(ann.target_audience || 'all') as 'all' | 'exam_group' | 'free' | 'subscribed'),
        targetExamGroup: ann.target_exam_group ? String(ann.target_exam_group) : null,
      });
    }
  }

  // 2. Scheduled notifications ready for send
  const dueNotifs = db
    .prepare("SELECT * FROM notifications WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?")
    .all(nowIso) as Array<Record<string, unknown>>;

  for (const n of dueNotifs) {
    let targetUserIds: string[] = [];
    try {
      const parsed = JSON.parse(String(n.target_user_ids_json || '[]'));
      if (Array.isArray(parsed)) targetUserIds = parsed.map(String);
    } catch {
      targetUserIds = [];
    }
    const stats = deliverNotificationToEligibleUsers(db, {
      notificationId: String(n.id),
      title: String(n.title),
      body: String(n.body),
      category: String(n.category || 'general') as NotificationCategory,
      targetAudience: String(n.target_audience || 'all') as 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users',
      targetExamGroup: n.target_exam_group ? String(n.target_exam_group) : null,
      targetUserIds,
    });
    db.prepare(
      "UPDATE notifications SET status = 'sent', sent_at = ?, total_targeted = ?, delivered_count = ?, failed_count = ? WHERE id = ?"
    ).run(nowIso, stats.totalTargeted, stats.deliveredCount, stats.failedCount, String(n.id));
  }

  // 3. Scheduled papers ready for publish
  db.prepare(
    "UPDATE managed_papers SET status = 'published', published_at = ?, updated_at = ? WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?"
  ).run(nowIso, nowIso, nowIso);
}

function deliverNotificationToEligibleUsers(
  db: DatabaseSync,
  params: {
    notificationId: string;
    title: string;
    body: string;
    category: NotificationCategory;
    targetAudience: 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users';
    targetExamGroup?: string | null;
    targetUserIds?: string[];
  }
): { totalTargeted: number; deliveredCount: number; failedCount: number } {
  const users = db
    .prepare(`
      SELECT u.id, u.is_premium, u.target_exam, u.selected_exams_json, u.blocked, u.is_suspended,
             COALESCE(p.opt_in_broadcasts, 1) AS opt_in
      FROM users u
      LEFT JOIN user_notification_prefs p ON p.user_id = u.id
    `)
    .all() as Array<Record<string, unknown>>;

  const nowIso = new Date().toISOString();
  const examFilter = (params.targetExamGroup || '').trim().toLowerCase();
  const selectedUserSet = new Set((params.targetUserIds || []).map((x) => x.trim()).filter(Boolean));
  let totalTargeted = 0;
  let deliveredCount = 0;
  let failedCount = 0;

  const insertInbox = db.prepare(`
    INSERT INTO user_notifications_inbox (id, user_id, notification_id, title, body, category, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of users) {
    if (Number(u.blocked) === 1 || Number(u.is_suspended) === 1) continue;
    const uid = String(u.id);
    const isPrem = Number(u.is_premium) === 1;
    if (params.targetAudience === 'selected_users' && !selectedUserSet.has(uid)) continue;
    if (params.targetAudience === 'free' && isPrem) continue;
    if (params.targetAudience === 'subscribed' && !isPrem) continue;
    if (params.targetAudience === 'exam_group' && examFilter) {
      const targetEx = String(u.target_exam || '').toLowerCase();
      const selectedEx = String(u.selected_exams_json || '').toLowerCase();
      if (!targetEx.includes(examFilter) && !selectedEx.includes(examFilter)) continue;
    }

    totalTargeted++;
    if (Number(u.opt_in) !== 1) {
      failedCount++;
      continue;
    }

    insertInbox.run(
      `inb-${crypto.randomUUID().slice(0, 12)}`,
      uid,
      params.notificationId,
      params.title,
      params.body,
      params.category,
      nowIso
    );
    deliveredCount++;
  }

  return { totalTargeted, deliveredCount, failedCount };
}

function dispatchBroadcastNotification(
  db: DatabaseSync,
  params: {
    title: string;
    body: string;
    category: NotificationCategory;
    targetAudience: 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users';
    targetExamGroup?: string | null;
    targetUserIds?: string[];
    scheduledAt?: string | null;
  }
): AdminNotificationBroadcast {
  const id = `ntf-${crypto.randomUUID().slice(0, 12)}`;
  const nowIso = new Date().toISOString();
  const isScheduled = Boolean(params.scheduledAt && Date.parse(params.scheduledAt) > Date.now());
  const targetUserIds = (params.targetUserIds || []).map((x) => x.trim()).filter(Boolean);

  if (isScheduled) {
    db.prepare(`
      INSERT INTO notifications (
        id, title, body, category, target_audience, target_exam_group, target_user_ids_json,
        status, scheduled_at, total_targeted, delivered_count, failed_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, 0, 0, 0, ?)
    `).run(
      id,
      params.title,
      params.body,
      params.category,
      params.targetAudience,
      params.targetExamGroup || null,
      JSON.stringify(targetUserIds),
      params.scheduledAt!,
      nowIso
    );

    return {
      id,
      title: params.title,
      body: params.body,
      category: params.category,
      targetAudience: params.targetAudience,
      targetExamGroup: params.targetExamGroup || null,
      targetUserIds,
      status: 'scheduled',
      scheduledAt: params.scheduledAt!,
      sentAt: null,
      totalTargeted: 0,
      deliveredCount: 0,
      failedCount: 0,
      createdAt: nowIso,
    };
  }

  const stats = deliverNotificationToEligibleUsers(db, {
    notificationId: id,
    title: params.title,
    body: params.body,
    category: params.category,
    targetAudience: params.targetAudience,
    targetExamGroup: params.targetExamGroup,
    targetUserIds,
  });

  db.prepare(`
    INSERT INTO notifications (
      id, title, body, category, target_audience, target_exam_group, target_user_ids_json,
      status, scheduled_at, sent_at, total_targeted, delivered_count, failed_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', NULL, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.title,
    params.body,
    params.category,
    params.targetAudience,
    params.targetExamGroup || null,
    JSON.stringify(targetUserIds),
    nowIso,
    stats.totalTargeted,
    stats.deliveredCount,
    stats.failedCount,
    nowIso
  );

  // Optional external FCM topic broadcast when FCM_SERVER_KEY is configured
  const fcmKey = process.env.FCM_SERVER_KEY?.trim();
  if (fcmKey && params.targetAudience === 'all') {
    void fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        Authorization: `key=${fcmKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: '/topics/examratio_all',
        notification: { title: params.title, body: params.body },
      }),
    }).catch(() => {});
  }

  return {
    id,
    title: params.title,
    body: params.body,
    category: params.category,
    targetAudience: params.targetAudience,
    targetExamGroup: params.targetExamGroup || null,
    targetUserIds,
    status: 'sent',
    scheduledAt: null,
    sentAt: nowIso,
    totalTargeted: stats.totalTargeted,
    deliveredCount: stats.deliveredCount,
    failedCount: stats.failedCount,
    createdAt: nowIso,
  };
}

export function computeControlCenterAnalytics(
  db: DatabaseSync,
  startDate: string | null,
  endDate: string | null,
  gateway: PaymentGatewayStatus
): ControlCenterAnalytics {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const yesterdayStr = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const weekAgoIso = new Date(now.getTime() - 7 * 86400000).toISOString();
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);
  const dauCutoffIso = new Date(now.getTime() - 24 * 3600000).toISOString();
  const mauCutoffIso = new Date(now.getTime() - 30 * 86400000).toISOString();

  const startIso = startDate ? `${startDate}T00:00:00.000Z` : null;
  const endIso = endDate ? `${endDate}T23:59:59.999Z` : null;

  const allUsers = db
    .prepare('SELECT id, username, created_at, last_login_at, is_premium, subscription_status FROM users')
    .all() as Array<{
    id: string;
    username: string;
    created_at: string;
    last_login_at: string | null;
    is_premium: number;
    subscription_status: string | null;
  }>;

  const filteredUsers = allUsers.filter((u) => {
    if (startIso && u.created_at < startIso) return false;
    if (endIso && u.created_at > endIso) return false;
    return true;
  });

  // Active users from attempts/mocks/last_login_at
  const attemptActives = db
    .prepare('SELECT user_id, MAX(attempted_at) AS last_act FROM student_attempts GROUP BY user_id')
    .all() as Array<{ user_id: string; last_act: string }>;
  const mockActives = db
    .prepare('SELECT user_id, MAX(completed_at) AS last_act FROM mock_attempts GROUP BY user_id')
    .all() as Array<{ user_id: string; last_act: string }>;

  const lastActivityMap = new Map<string, string>();
  for (const u of allUsers) {
    if (u.last_login_at) lastActivityMap.set(u.id, u.last_login_at);
  }
  for (const r of [...attemptActives, ...mockActives]) {
    const prev = lastActivityMap.get(r.user_id);
    if (!prev || r.last_act > prev) lastActivityMap.set(r.user_id, r.last_act);
  }

  let newToday = 0;
  let newYesterday = 0;
  let newThisWeek = 0;
  let newThisMonth = 0;
  let newThisYear = 0;
  let returningUsers = 0;
  let dailyActiveUsers = 0;
  let monthlyActiveUsers = 0;
  let inactiveUsers = 0;

  const dailyRegMap = new Map<string, number>();
  const monthlyRegMap = new Map<string, number>();

  // Initialize last 14 days so chart has clean continuous axis
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    dailyRegMap.set(d, 0);
  }

  for (const u of allUsers) {
    const day = (u.created_at || '').slice(0, 10);
    const mon = (u.created_at || '').slice(0, 7);
    if (day === todayStr) newToday++;
    if (day === yesterdayStr) newYesterday++;
    if (u.created_at >= weekAgoIso) newThisWeek++;
    if (mon === monthPrefix) newThisMonth++;
    if ((u.created_at || '').startsWith(yearPrefix)) newThisYear++;

    const lastAct = lastActivityMap.get(u.id) || u.last_login_at || null;
    if (lastAct && lastAct >= dauCutoffIso) dailyActiveUsers++;
    if (lastAct && lastAct >= mauCutoffIso) {
      monthlyActiveUsers++;
      if (day < todayStr && lastAct.slice(0, 10) > day) returningUsers++;
    } else {
      inactiveUsers++;
    }
  }

  for (const u of filteredUsers) {
    const day = (u.created_at || '').slice(0, 10);
    const mon = (u.created_at || '').slice(0, 7);
    if (dailyRegMap.has(day)) dailyRegMap.set(day, (dailyRegMap.get(day) || 0) + 1);
    else if (day) dailyRegMap.set(day, (dailyRegMap.get(day) || 0) + 1);
    if (mon) monthlyRegMap.set(mon, (monthlyRegMap.get(mon) || 0) + 1);
  }

  const dailyRegistrations = Array.from(dailyRegMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, count]) => ({ date, count }));
  const monthlyRegistrations = Array.from(monthlyRegMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, count]) => ({ month, count }));

  // Subscriptions
  const plans = getSubscriptionPlans(db, true);
  const planNameMap = new Map(plans.map((p) => [p.id, p.name]));

  const subRows = db
    .prepare(`
      SELECT s.*, u.username
      FROM subscriptions s
      LEFT JOIN users u ON u.id = s.user_id
      ORDER BY s.expires_at ASC
    `)
    .all() as Array<{
    id: string;
    actor_id: string;
    user_id: string | null;
    username: string | null;
    plan_id: string;
    plan_name: string;
    amount_paise: number;
    status: string;
    started_at: string;
    expires_at: string;
  }>;

  const activeSubs = subRows.filter((s) => s.status === 'active' && s.expires_at > now.toISOString());
  const expiredSubs = subRows.filter((s) => s.status === 'expired' || s.expires_at <= now.toISOString());
  const cancelledSubs = subRows.filter((s) => s.status === 'cancelled');

  const totalSubscribedUsers = allUsers.filter((u) => u.is_premium === 1).length;
  const totalFreeUsers = Math.max(0, allUsers.length - totalSubscribedUsers);

  const usersByPlanMap = new Map<string, { planId: string; planName: string; activeCount: number; totalCount: number }>();
  for (const p of plans) {
    usersByPlanMap.set(p.id, { planId: p.id, planName: p.name, activeCount: 0, totalCount: 0 });
  }
  for (const s of subRows) {
    const existing = usersByPlanMap.get(s.plan_id) || {
      planId: s.plan_id,
      planName: s.plan_name || planNameMap.get(s.plan_id as SubscriptionPlanId) || s.plan_id,
      activeCount: 0,
      totalCount: 0,
    };
    existing.totalCount++;
    if (s.status === 'active' && s.expires_at > now.toISOString()) existing.activeCount++;
    usersByPlanMap.set(s.plan_id, existing);
  }

  const upcomingRenewalsAndExpiries = activeSubs.slice(0, 15).map((s) => ({
    userId: s.user_id,
    username: s.username || s.actor_id,
    planName: s.plan_name,
    status: s.status,
    expiresAt: s.expires_at,
  }));

  // Verified revenue from real payment_orders only
  const orders = db
    .prepare('SELECT * FROM payment_orders ORDER BY created_at DESC')
    .all() as Array<{
    order_id: string;
    plan_id: string;
    amount_paise: number;
    status: string;
    created_at: string;
    paid_at: string | null;
    refund_status?: string;
    refund_amount_paise?: number;
  }>;

  const filteredOrders = orders.filter((o) => {
    const ts = o.paid_at || o.created_at;
    if (startIso && ts < startIso) return false;
    if (endIso && ts > endIso) return false;
    return true;
  });

  let totalVerifiedRevenuePaise = 0;
  let todayRevenuePaise = 0;
  let yesterdayRevenuePaise = 0;
  let weeklyRevenuePaise = 0;
  let monthlyRevenuePaise = 0;
  let yearlyRevenuePaise = 0;
  let successfulPayments = 0;
  let failedPayments = 0;
  let refundCount = 0;
  let refundedPaise = 0;

  const revByPlanMap = new Map<string, { planId: string; planName: string; revenuePaise: number; count: number }>();
  const dailyRevMap = new Map<string, number>();
  const monthlyRevMap = new Map<string, number>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    dailyRevMap.set(d, 0);
  }

  for (const o of filteredOrders) {
    if (o.status === 'failed') {
      failedPayments++;
      continue;
    }
    if (o.status !== 'paid') continue;

    successfulPayments++;
    const amt = Number(o.amount_paise) || 0;
    totalVerifiedRevenuePaise += amt;

    if (o.refund_status === 'refunded') {
      refundCount++;
      refundedPaise += Number(o.refund_amount_paise) || amt;
    }

    const paidTs = o.paid_at || o.created_at;
    const paidDay = paidTs.slice(0, 10);
    const paidMon = paidTs.slice(0, 7);

    if (paidDay === todayStr) todayRevenuePaise += amt;
    if (paidDay === yesterdayStr) yesterdayRevenuePaise += amt;
    if (paidTs >= weekAgoIso) weeklyRevenuePaise += amt;
    if (paidMon === monthPrefix) monthlyRevenuePaise += amt;
    if (paidTs.startsWith(yearPrefix)) yearlyRevenuePaise += amt;

    const pEntry = revByPlanMap.get(o.plan_id) || {
      planId: o.plan_id,
      planName: planNameMap.get(o.plan_id as SubscriptionPlanId) || o.plan_id,
      revenuePaise: 0,
      count: 0,
    };
    pEntry.revenuePaise += amt;
    pEntry.count++;
    revByPlanMap.set(o.plan_id, pEntry);

    if (paidDay) dailyRevMap.set(paidDay, (dailyRevMap.get(paidDay) || 0) + amt);
    if (paidMon) monthlyRevMap.set(paidMon, (monthlyRevMap.get(paidMon) || 0) + amt);
  }

  const netRevenuePaise = Math.max(0, totalVerifiedRevenuePaise - refundedPaise);

  const qCounts = db
    .prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN exam_category IN ('SSC','Railway') THEN 1 ELSE 0 END) AS pyqs FROM questions"
    )
    .get() as { total: number; pyqs: number };
  const mpCounts = db
    .prepare(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN status='published' THEN 1 ELSE 0 END) AS pub, SUM(CASE WHEN status='scheduled' THEN 1 ELSE 0 END) AS sched FROM managed_papers"
    )
    .get() as { total: number; pub: number; sched: number };
  const dpCount = db.prepare('SELECT COUNT(*) AS cnt FROM daily_papers').get() as { cnt: number };

  return {
    generatedAt: now.toISOString(),
    dateFilter: { start: startDate, end: endDate },
    users: {
      totalRegistered: startDate || endDate ? filteredUsers.length : allUsers.length,
      newToday,
      newYesterday,
      newThisWeek,
      newThisMonth,
      newThisYear,
      returningUsers,
      dailyActiveUsers,
      monthlyActiveUsers,
      inactiveUsers,
      dailyRegistrations,
      monthlyRegistrations,
    },
    subscriptions: {
      totalSubscribedUsers,
      totalFreeUsers,
      activeSubscriptions: activeSubs.length,
      expiredSubscriptions: expiredSubs.length,
      cancelledSubscriptions: cancelledSubs.length,
      usersByPlan: Array.from(usersByPlanMap.values()),
      upcomingRenewalsAndExpiries,
    },
    revenue: {
      gatewayConnected: gateway.configured,
      webhookConnected: gateway.webhookConfigured,
      totalVerifiedRevenuePaise,
      todayRevenuePaise,
      yesterdayRevenuePaise,
      weeklyRevenuePaise,
      monthlyRevenuePaise,
      yearlyRevenuePaise,
      successfulPayments,
      failedPayments,
      refundCount,
      refundedPaise,
      netRevenuePaise,
      revenueByPlan: Array.from(revByPlanMap.values()),
      dailyRevenue: Array.from(dailyRevMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-30)
        .map(([date, amountPaise]) => ({ date, amountPaise })),
      monthlyRevenue: Array.from(monthlyRevMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([month, amountPaise]) => ({ month, amountPaise })),
    },
    papers: {
      totalQuestions: Number(qCounts?.total || 0),
      pyqQuestions: Number(qCounts?.pyqs || 0),
      managedPapersCount: Number(mpCounts?.total || 0),
      publishedPapersCount: Number(mpCounts?.pub || 0),
      scheduledPapersCount: Number(mpCounts?.sched || 0),
      dailyPapersCount: Number(dpCount?.cnt || 0),
    },
  };
}

function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function registerControlCenterRoutes(
  app: Express,
  db: DatabaseSync,
  deps: ControlCenterDeps
): void {
  const {
    requireAdmin,
    requireStudent,
    hashSecret,
    verifySecret,
    signCustomToken,
    verifyCustomToken,
    getPaymentGatewayStatus,
    mapUserRow,
  } = deps;

  // Periodic background promotion of scheduled papers / announcements / notifications
  setInterval(() => {
    try {
      processScheduledDispatches(db);
    } catch {
      // ignore scheduler error
    }
  }, 60 * 1000);

  function checkLoginLockout(ipKey: string): { locked: boolean; retryAfterSec: number; lockedUntil: string | null } {
    const row = db
      .prepare('SELECT failed_count, locked_until FROM admin_login_attempts WHERE ip_key = ?')
      .get(ipKey) as { failed_count: number; locked_until: string | null } | undefined;

    if (!row?.locked_until) return { locked: false, retryAfterSec: 0, lockedUntil: null };
    const lockMs = Date.parse(row.locked_until);
    if (!Number.isFinite(lockMs) || lockMs <= Date.now()) {
      db.prepare('UPDATE admin_login_attempts SET failed_count = 0, locked_until = NULL WHERE ip_key = ?').run(ipKey);
      return { locked: false, retryAfterSec: 0, lockedUntil: null };
    }
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((lockMs - Date.now()) / 1000)),
      lockedUntil: row.locked_until,
    };
  }

  function recordFailedAttempt(ipKey: string): { locked: boolean; remainingAttempts: number; lockedUntil: string | null } {
    const nowIso = new Date().toISOString();
    const row = db
      .prepare('SELECT failed_count FROM admin_login_attempts WHERE ip_key = ?')
      .get(ipKey) as { failed_count: number } | undefined;
    const nextCount = Number(row?.failed_count || 0) + 1;
    const shouldLock = nextCount >= MAX_LOGIN_ATTEMPTS;
    const lockedUntil = shouldLock ? new Date(Date.now() + LOCKOUT_MS).toISOString() : null;

    db.prepare(`
      INSERT INTO admin_login_attempts (ip_key, failed_count, locked_until, last_attempt_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(ip_key) DO UPDATE SET
        failed_count = excluded.failed_count,
        locked_until = excluded.locked_until,
        last_attempt_at = excluded.last_attempt_at
    `).run(ipKey, nextCount, lockedUntil, nowIso);

    if (shouldLock) {
      recordAuditLog(db, {
        actor: 'system',
        action: 'ADMIN_LOGIN_LOCKOUT',
        targetType: 'security',
        targetId: ipKey,
        details: { failedCount: nextCount, lockedUntil },
        ipAddress: ipKey,
      });
    }

    return {
      locked: shouldLock,
      remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - nextCount),
      lockedUntil,
    };
  }

  function clearFailedAttempts(ipKey: string): void {
    db.prepare('DELETE FROM admin_login_attempts WHERE ip_key = ?').run(ipKey);
  }

  function verifyAdminStepPassword(step: 1 | 2, input: string): boolean {
    const envVar = step === 1 ? process.env.ADMIN_STEP1_PASSWORD?.trim() : process.env.ADMIN_STEP2_PASSWORD?.trim();
    if (envVar) {
      const a = crypto.createHash('sha256').update(input).digest();
      const b = crypto.createHash('sha256').update(envVar).digest();
      return crypto.timingSafeEqual(a, b);
    }
    const key = step === 1 ? 'admin_step1_hash' : 'admin_step2_hash';
    const row = db.prepare('SELECT value FROM admin_config WHERE key = ?').get(key) as
      | { value?: string }
      | undefined;
    if (!row?.value) return false;
    return verifySecret(input, row.value);
  }

  // ===================== TWO-STEP ADMIN LOGIN & SECURITY =====================
  app.post('/api/admin/login/step1', (req, res) => {
    const ip = getClientIp(req);
    const lock = checkLoginLockout(ip);
    if (lock.locked) {
      res.status(429).json({
        error: `Too many failed attempts. Developer access is locked for ${Math.ceil(lock.retryAfterSec / 60)} minutes.`,
        lockedUntil: lock.lockedUntil,
        retryAfterSec: lock.retryAfterSec,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'First step password is required.' });
      return;
    }

    if (!verifyAdminStepPassword(1, password)) {
      const fail = recordFailedAttempt(ip);
      recordAuditLog(db, {
        actor: 'anonymous',
        action: 'ADMIN_LOGIN_STEP1_FAILED',
        ipAddress: ip,
        details: { remainingAttempts: fail.remainingAttempts },
      });
      res.status(fail.locked ? 429 : 401).json({
        error: fail.locked
          ? 'Maximum login attempts reached. Locked for 15 minutes.'
          : `Incorrect first password. ${fail.remainingAttempts} attempt(s) remaining before lockout.`,
        remainingAttempts: fail.remainingAttempts,
        lockedUntil: fail.lockedUntil,
      });
      return;
    }

    const step1Token = signCustomToken('admin_step1', 'admin_step1', 60 * 5);
    recordAuditLog(db, {
      actor: 'admin_pending',
      action: 'ADMIN_LOGIN_STEP1_VERIFIED',
      ipAddress: ip,
    });
    res.json({ step1Verified: true, step1Token, expiresInSec: 300 });
  });

  app.post('/api/admin/login/step2', (req, res) => {
    const ip = getClientIp(req);
    const lock = checkLoginLockout(ip);
    if (lock.locked) {
      res.status(429).json({
        error: `Too many failed attempts. Developer access is locked for ${Math.ceil(lock.retryAfterSec / 60)} minutes.`,
        lockedUntil: lock.lockedUntil,
        retryAfterSec: lock.retryAfterSec,
      });
      return;
    }

    const step1Token = typeof req.body?.step1Token === 'string' ? req.body.step1Token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    const parsed = step1Token ? verifyCustomToken(step1Token) : null;
    if (!parsed || parsed.role !== 'admin_step1') {
      res.status(401).json({ error: 'Step 1 verification expired. Please restart Step 1 verification.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Second step password is required.' });
      return;
    }

    if (!verifyAdminStepPassword(2, password)) {
      const fail = recordFailedAttempt(ip);
      recordAuditLog(db, {
        actor: 'anonymous',
        action: 'ADMIN_LOGIN_STEP2_FAILED',
        ipAddress: ip,
        details: { remainingAttempts: fail.remainingAttempts },
      });
      res.status(fail.locked ? 429 : 401).json({
        error: fail.locked
          ? 'Maximum login attempts reached. Locked for 15 minutes.'
          : `Incorrect second password. ${fail.remainingAttempts} attempt(s) remaining before lockout.`,
        remainingAttempts: fail.remainingAttempts,
        lockedUntil: fail.lockedUntil,
      });
      return;
    }

    clearFailedAttempts(ip);
    const adminToken = signCustomToken('admin', 'admin', 60 * 60 * 8);
    recordAuditLog(db, {
      actor: 'admin',
      action: 'ADMIN_LOGIN_SUCCESS',
      ipAddress: ip,
    });
    res.json({ token: adminToken, role: 'admin', expiresInSec: 60 * 60 * 8 });
  });

  app.post('/api/admin/security/change-passwords', requireAdmin, (req, res) => {
    const currentStep1 = typeof req.body?.currentStep1 === 'string' ? req.body.currentStep1.trim() : '';
    const currentStep2 = typeof req.body?.currentStep2 === 'string' ? req.body.currentStep2.trim() : '';
    const newStep1 = typeof req.body?.newStep1 === 'string' ? req.body.newStep1.trim() : '';
    const newStep2 = typeof req.body?.newStep2 === 'string' ? req.body.newStep2.trim() : '';

    if (!verifyAdminStepPassword(1, currentStep1) || !verifyAdminStepPassword(2, currentStep2)) {
      res.status(401).json({ error: 'Current Step 1 or Step 2 password verification failed.' });
      return;
    }
    if ((newStep1 && newStep1.length < 6) || (newStep2 && newStep2.length < 6)) {
      res.status(400).json({ error: 'New passwords must be at least 6 characters long.' });
      return;
    }
    if (!newStep1 && !newStep2) {
      res.status(400).json({ error: 'Provide at least one new password to update.' });
      return;
    }

    if (newStep1) {
      db.prepare(`
        INSERT INTO admin_config (key, value) VALUES ('admin_step1_hash', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(hashSecret(newStep1));
    }
    if (newStep2) {
      db.prepare(`
        INSERT INTO admin_config (key, value) VALUES ('admin_step2_hash', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(hashSecret(newStep2));
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'ADMIN_PASSWORDS_UPDATED',
      targetType: 'security',
      details: { step1Updated: Boolean(newStep1), step2Updated: Boolean(newStep2) },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, step1Updated: Boolean(newStep1), step2Updated: Boolean(newStep2) });
  });

  // ===================== LIVE ANALYTICS =====================
  app.get('/api/admin/analytics', requireAdmin, (req, res) => {
    processScheduledDispatches(db);
    const start = typeof req.query.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start)
      ? req.query.start
      : null;
    const end = typeof req.query.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.end)
      ? req.query.end
      : null;
    res.json(computeControlCenterAnalytics(db, start, end, getPaymentGatewayStatus()));
  });

  // ===================== ENHANCED USER MANAGEMENT =====================
  app.get('/api/admin/users/export.csv', requireAdmin, (req, res) => {
    const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 2000').all() as Array<
      Record<string, unknown>
    >;
    const stats = db
      .prepare('SELECT user_id, COUNT(*) AS cnt, AVG(accuracy) AS avg_acc FROM mock_attempts GROUP BY user_id')
      .all() as Array<{ user_id: string; cnt: number; avg_acc: number }>;
    const statMap = new Map(stats.map((s) => [s.user_id, s]));

    const header = [
      'User ID',
      'Username',
      'Display Name',
      'Email',
      'Target Exam',
      'Subscription Plan',
      'Subscription Status',
      'Blocked',
      'Suspended Until',
      'Last Login',
      'Registration Date',
      'Tests Attempted',
      'Average Score %',
    ];
    const lines = [header.join(',')];
    for (const u of users) {
      const st = statMap.get(String(u.id));
      lines.push(
        [
          csvEscape(u.id),
          csvEscape(u.username),
          csvEscape(u.display_name),
          csvEscape(u.email || ''),
          csvEscape(u.target_exam || ''),
          csvEscape(u.premium_plan_id || 'free'),
          csvEscape(u.subscription_status || 'free'),
          csvEscape(Number(u.blocked) === 1 ? 'Yes' : 'No'),
          csvEscape(u.suspended_until || ''),
          csvEscape(u.last_login_at || ''),
          csvEscape(u.created_at || ''),
          csvEscape(st?.cnt || 0),
          csvEscape(st?.avg_acc ? Math.round(Number(st.avg_acc)) : 0),
        ].join(',')
      );
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'EXPORT_USERS_CSV',
      details: { rowCount: users.length },
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="examratio-users-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\n'));
  });

  app.get('/api/admin/users/:id/detail', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const mocks = db
      .prepare('SELECT id, title, exam_code, score, max_score, accuracy, completed_at FROM mock_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 25')
      .all(id) as Array<Record<string, unknown>>;
    const attemptRow = db
      .prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct FROM student_attempts WHERE user_id = ?')
      .get(id) as { total: number; correct: number };
    const payments = db
      .prepare('SELECT order_id, payment_id, plan_id, amount_paise, status, refund_status, created_at, paid_at FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(id) as Array<Record<string, unknown>>;

    const avgScore =
      mocks.length > 0
        ? Math.round(mocks.reduce((s, m) => s + Number(m.accuracy || 0), 0) / mocks.length)
        : 0;

    res.json({
      user: {
        ...mapUserRow(row),
        premiumPlanId: row.premium_plan_id || null,
        premiumExpiresAt: row.premium_expires_at || null,
        subscriptionStatus: row.subscription_status || 'free',
        lastLoginAt: row.last_login_at || null,
        blocked: Number(row.blocked) === 1,
        suspendedUntil: row.suspended_until || null,
        adminNotes: String(row.admin_notes || ''),
      },
      stats: {
        testsAttempted: mocks.length,
        avgScore,
        questionsAttempted: Number(attemptRow?.total || 0),
        questionsCorrect: Number(attemptRow?.correct || 0),
      },
      mocks,
      payments,
    });
  });

  // ===================== FREE MEMBERSHIP GRANT & HISTORY =====================
  app.get('/api/admin/users/:id/membership-history', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const rows = db
      .prepare('SELECT * FROM membership_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(id) as Array<Record<string, unknown>>;
    const history: MembershipHistoryEntry[] = rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      planId: String(r.plan_id),
      planName: String(r.plan_name),
      source: String(r.source || 'admin_granted') as MembershipHistoryEntry['source'],
      action: String(r.action || 'grant') as MembershipHistoryEntry['action'],
      durationDays: Number(r.duration_days || 0),
      amountPaise: Number(r.amount_paise || 0),
      grantedBy: r.granted_by ? String(r.granted_by) : null,
      notes: r.notes ? String(r.notes) : null,
      startedAt: String(r.started_at),
      expiresAt: String(r.expires_at),
      createdAt: String(r.created_at),
    }));
    res.json({ history });
  });

  app.post('/api/admin/users/:id/grant-membership', requireAdmin, (req, res) => {
    const userId = String(req.params.id || '').trim();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!user) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const action = (['grant', 'extend', 'upgrade', 'downgrade', 'revoke'].includes(String(req.body?.action))
      ? String(req.body.action)
      : 'grant') as 'grant' | 'extend' | 'upgrade' | 'downgrade' | 'revoke';
    const durationKey = String(req.body?.durationKey || '').trim();
    const durationMap: Record<string, number> = {
      '7d': 7,
      '30d': 30,
      '90d': 90,
      '180d': 180,
      '365d': 365,
      lifetime: 36500,
    };
    const days = durationMap[durationKey] || Math.max(1, Math.min(36500, Math.round(Number(req.body?.durationDays) || 30)));
    const planId = typeof req.body?.planId === 'string' && req.body.planId.trim() ? req.body.planId.trim() : 'plan_1m';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 280) : '';
    const planRow = db.prepare('SELECT name FROM subscription_plans WHERE id = ?').get(planId) as
      | { name?: string }
      | undefined;
    const planName =
      durationKey === 'lifetime'
        ? 'Lifetime Free Admin Grant'
        : planRow?.name || `Admin Grant (${days} Days)`;

    const now = new Date();
    const nowIso = now.toISOString();

    if (action === 'revoke') {
      db.prepare(
        "UPDATE subscriptions SET status = 'cancelled', cancelled_at = ? WHERE actor_id = ? AND status = 'active'"
      ).run(nowIso, userId);
      db.prepare(
        "UPDATE users SET is_premium = 0, subscription_status = 'cancelled', premium_expires_at = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?"
      ).run(nowIso, notes || null, userId);

      const histId = `mhist_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
      db.prepare(
        `INSERT INTO membership_history (
          id, user_id, plan_id, plan_name, source, action, duration_days, amount_paise, granted_by, notes, started_at, expires_at, created_at
        ) VALUES (?, ?, ?, ?, 'admin_granted', 'revoke', 0, 0, 'admin', ?, ?, ?, ?)`
      ).run(histId, userId, planId, planName, notes || 'Revoked by Super Admin', nowIso, nowIso, nowIso);

      recordAuditLog(db, {
        actor: 'admin',
        action: 'REVOKE_FREE_MEMBERSHIP',
        targetType: 'user',
        targetId: userId,
        details: { username: user.username, notes },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, isPremium: false, subscriptionStatus: 'cancelled', expiresAt: nowIso });
      return;
    }

    // Compute new expiry (extend from current expiry if active & action === 'extend')
    const curExpiryMs = user.premium_expires_at ? Date.parse(String(user.premium_expires_at)) : 0;
    const baseMs = action === 'extend' && Number.isFinite(curExpiryMs) && curExpiryMs > now.getTime() ? curExpiryMs : now.getTime();
    const expiresAt =
      durationKey === 'lifetime'
        ? '2099-12-31T23:59:59.000Z'
        : new Date(baseMs + days * 86400_000).toISOString();

    // Deactivate previous active records for this user cleanly before inserting new admin-granted subscription
    db.prepare("UPDATE subscriptions SET status = 'expired' WHERE actor_id = ? AND status = 'active'").run(userId);
    const subId = `sub_grant_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    db.prepare(
      `INSERT INTO subscriptions (
        id, actor_id, user_id, plan_id, status, started_at, expires_at, cancelled_at, order_id, payment_id
      ) VALUES (?, ?, ?, ?, 'active', ?, ?, NULL, NULL, NULL)`
    ).run(subId, userId, userId, planId, nowIso, expiresAt);

    db.prepare(
      `UPDATE users
       SET is_premium = 1, premium_plan_id = ?, premium_expires_at = ?, subscription_status = 'active',
           admin_notes = CASE WHEN ? != '' THEN ? ELSE admin_notes END
       WHERE id = ?`
    ).run(planId, expiresAt, notes, notes, userId);

    const histId = `mhist_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    db.prepare(
      `INSERT INTO membership_history (
        id, user_id, plan_id, plan_name, source, action, duration_days, amount_paise, granted_by, notes, started_at, expires_at, created_at
      ) VALUES (?, ?, ?, ?, 'admin_granted', ?, ?, 0, 'admin', ?, ?, ?, ?)`
    ).run(histId, userId, planId, planName, action, days, notes || null, nowIso, expiresAt, nowIso);

    recordAuditLog(db, {
      actor: 'admin',
      action: 'GRANT_FREE_MEMBERSHIP',
      targetType: 'user',
      targetId: userId,
      details: { username: user.username, action, durationDays: days, planId, expiresAt },
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      isPremium: true,
      subscriptionStatus: 'active',
      planId,
      planName,
      expiresAt,
      source: 'admin_granted',
    });
  });

  // ===================== DYNAMIC SUBSCRIPTION PLANS =====================
  app.get('/api/admin/plans', requireAdmin, (_req, res) => {
    res.json({ plans: getSubscriptionPlans(db, true) });
  });

  app.post('/api/admin/plans', requireAdmin, (req, res) => {
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') : '';
    const id = rawId || `plan_${crypto.randomUUID().slice(0, 6)}`;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
    const durationMonths = Math.max(1, Math.min(60, Number(req.body?.durationMonths) || 1));
    const durationDays = Math.max(1, Math.min(2000, Number(req.body?.durationDays) || durationMonths * 30));
    const priceInr = Math.max(1, Math.min(100000, Math.round(Number(req.body?.priceInr) || 99)));
    const amountPaise = priceInr * 100;
    const monthlyEquivalentInr = Math.max(1, Math.round(priceInr / durationMonths));
    const savingsPercent = Math.max(0, Math.min(95, Math.round(Number(req.body?.savingsPercent) || 0)));
    const highlighted = Boolean(req.body?.highlighted);
    const enabled = req.body?.enabled !== false;
    const autoRenewalEnabled = req.body?.autoRenewalEnabled !== false;
    const sortOrder = Math.max(1, Math.min(99, Math.round(Number(req.body?.sortOrder) || 5)));
    const benefits = Array.isArray(req.body?.benefits) ? req.body.benefits.map(String).slice(0, 12) : [];
    const promoBadge = typeof req.body?.promoBadge === 'string' && req.body.promoBadge.trim() ? req.body.promoBadge.trim().slice(0, 40) : null;
    const promoOfferText = typeof req.body?.promoOfferText === 'string' && req.body.promoOfferText.trim() ? req.body.promoOfferText.trim().slice(0, 120) : null;
    const paymentLinkUrl = typeof req.body?.paymentLinkUrl === 'string' && req.body.paymentLinkUrl.trim() ? req.body.paymentLinkUrl.trim().slice(0, 260) : null;

    if (!name) {
      res.status(400).json({ error: 'Plan name is required.' });
      return;
    }

    saveConfigSnapshot(db, 'subscription_plans', getSubscriptionPlans(db, true), 'admin', `Created plan ${name}`);

    db.prepare(`
      INSERT INTO subscription_plans (
        id, name, duration_months, duration_days, price_inr, amount_paise,
        monthly_equivalent_inr, savings_percent, highlighted, enabled, auto_renewal_enabled, sort_order,
        benefits_json, promo_badge, promo_offer_text, payment_link_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      durationMonths,
      durationDays,
      priceInr,
      amountPaise,
      monthlyEquivalentInr,
      savingsPercent,
      highlighted ? 1 : 0,
      enabled ? 1 : 0,
      autoRenewalEnabled ? 1 : 0,
      sortOrder,
      JSON.stringify(benefits),
      promoBadge,
      promoOfferText,
      paymentLinkUrl,
      new Date().toISOString()
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'CREATE_SUBSCRIPTION_PLAN',
      targetType: 'subscription_plan',
      targetId: id,
      details: { name, priceInr, durationDays, sortOrder, autoRenewalEnabled },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ plans: getSubscriptionPlans(db, true) });
  });

  app.put('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Subscription plan not found.' });
      return;
    }

    saveConfigSnapshot(db, 'subscription_plans', getSubscriptionPlans(db, true), 'admin', `Updated plan ${id}`);

    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 60) : String(existing.name);
    const durationMonths = req.body?.durationMonths !== undefined ? Math.max(1, Math.min(60, Number(req.body.durationMonths))) : Number(existing.duration_months);
    const durationDays = req.body?.durationDays !== undefined ? Math.max(1, Math.min(2000, Number(req.body.durationDays))) : Number(existing.duration_days);
    const priceInr = req.body?.priceInr !== undefined ? Math.max(1, Math.min(100000, Math.round(Number(req.body.priceInr)))) : Number(existing.price_inr);
    const amountPaise = priceInr * 100;
    const monthlyEquivalentInr = Math.max(1, Math.round(priceInr / durationMonths));
    const savingsPercent = req.body?.savingsPercent !== undefined ? Math.max(0, Math.min(95, Math.round(Number(req.body.savingsPercent)))) : Number(existing.savings_percent);
    const highlighted = req.body?.highlighted !== undefined ? Boolean(req.body.highlighted) : Number(existing.highlighted) === 1;
    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : Number(existing.enabled) === 1;
    const autoRenewalEnabled = req.body?.autoRenewalEnabled !== undefined ? Boolean(req.body.autoRenewalEnabled) : Number(existing.auto_renewal_enabled ?? 1) === 1;
    const sortOrder = req.body?.sortOrder !== undefined ? Math.max(1, Math.min(99, Math.round(Number(req.body.sortOrder)))) : Number(existing.sort_order);
    const benefitsJson = Array.isArray(req.body?.benefits)
      ? JSON.stringify(req.body.benefits.map(String).slice(0, 12))
      : String(existing.benefits_json || '[]');
    const promoBadge = req.body?.promoBadge !== undefined ? (req.body.promoBadge ? String(req.body.promoBadge).slice(0, 40) : null) : (existing.promo_badge ? String(existing.promo_badge) : null);
    const promoOfferText = req.body?.promoOfferText !== undefined ? (req.body.promoOfferText ? String(req.body.promoOfferText).slice(0, 120) : null) : (existing.promo_offer_text ? String(existing.promo_offer_text) : null);
    const paymentLinkUrl = req.body?.paymentLinkUrl !== undefined
      ? (req.body.paymentLinkUrl ? String(req.body.paymentLinkUrl).trim().slice(0, 260) : null)
      : (existing.payment_link_url ? String(existing.payment_link_url) : null);

    db.prepare(`
      UPDATE subscription_plans
      SET name = ?, duration_months = ?, duration_days = ?, price_inr = ?, amount_paise = ?,
          monthly_equivalent_inr = ?, savings_percent = ?, highlighted = ?, enabled = ?, auto_renewal_enabled = ?,
          sort_order = ?, benefits_json = ?, promo_badge = ?, promo_offer_text = ?, payment_link_url = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name,
      durationMonths,
      durationDays,
      priceInr,
      amountPaise,
      monthlyEquivalentInr,
      savingsPercent,
      highlighted ? 1 : 0,
      enabled ? 1 : 0,
      autoRenewalEnabled ? 1 : 0,
      sortOrder,
      benefitsJson,
      promoBadge,
      promoOfferText,
      paymentLinkUrl,
      new Date().toISOString(),
      id
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_SUBSCRIPTION_PLAN',
      targetType: 'subscription_plan',
      targetId: id,
      details: { name, priceInr, durationDays, enabled, autoRenewalEnabled, sortOrder },
      ipAddress: getClientIp(req),
    });

    res.json({ plans: getSubscriptionPlans(db, true) });
  });

  app.delete('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (['plan_1m', 'plan_2m', 'plan_3m', 'plan_6m', 'plan_12m'].includes(id)) {
      res.status(400).json({ error: 'Core default plans can be edited or disabled rather than deleted.' });
      return;
    }
    saveConfigSnapshot(db, 'subscription_plans', getSubscriptionPlans(db, true), 'admin', `Deleted plan ${id}`);
    const del = db.prepare('DELETE FROM subscription_plans WHERE id = ?').run(id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'DELETE_SUBSCRIPTION_PLAN',
      targetType: 'subscription_plan',
      targetId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ plans: getSubscriptionPlans(db, true) });
  });

  // ===================== REFUND MANAGEMENT & PAYMENT EXPORT =====================
  app.post('/api/admin/payments/:orderId/refund', requireAdmin, (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    const order = db.prepare('SELECT * FROM payment_orders WHERE order_id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    if (order.status !== 'paid') {
      res.status(400).json({ error: 'Only verified paid transactions can be marked for refund.' });
      return;
    }

    const refundStatus =
      req.body?.refundStatus && ['none', 'pending', 'refunded'].includes(String(req.body.refundStatus))
        ? String(req.body.refundStatus)
        : 'refunded';
    const refundAmountPaise =
      req.body?.refundAmountPaise !== undefined
        ? Math.max(0, Math.min(Number(order.amount_paise), Math.round(Number(req.body.refundAmountPaise))))
        : Number(order.amount_paise);
    const refundId =
      typeof req.body?.refundId === 'string' && req.body.refundId.trim()
        ? req.body.refundId.trim().slice(0, 60)
        : `rfnd_${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE payment_orders
      SET refund_status = ?, refund_amount_paise = ?, refund_id = ?, refunded_at = ?
      WHERE order_id = ?
    `).run(
      refundStatus,
      refundStatus === 'none' ? 0 : refundAmountPaise,
      refundStatus === 'none' ? null : refundId,
      refundStatus === 'refunded' ? nowIso : null,
      orderId
    );

    if (refundStatus === 'refunded' && req.body?.revokeSubscription === true && order.user_id) {
      db.prepare("UPDATE users SET is_premium = 0, subscription_status = 'cancelled' WHERE id = ?").run(
        String(order.user_id)
      );
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_PAYMENT_REFUND',
      targetType: 'payment_order',
      targetId: orderId,
      details: { refundStatus, refundAmountPaise, refundId },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, orderId, refundStatus, refundAmountPaise, refundId });
  });

  // ===================== PAPER MANAGEMENT SYSTEM =====================
  app.get('/api/admin/papers', requireAdmin, (_req, res) => {
    processScheduledDispatches(db);
    const rows = db.prepare('SELECT * FROM managed_papers ORDER BY updated_at DESC').all() as Array<
      Record<string, unknown>
    >;
    const papers: ManagedPaper[] = rows.map((r) => {
      let questions: Question[] = [];
      try {
        const parsed = JSON.parse(String(r.questions_json || '[]'));
        if (Array.isArray(parsed)) questions = parsed as Question[];
      } catch {
        questions = [];
      }
      return {
        id: String(r.id),
        title: String(r.title),
        paperType: String(r.paper_type) === 'pyq' ? 'pyq' : 'mock',
        examCode: String(r.exam_code),
        examName: String(r.exam_name),
        examYear: Number(r.exam_year) || new Date().getFullYear(),
        subject: String(r.subject || 'ALL'),
        chapter: String(r.chapter || 'Full Paper'),
        totalQuestions: Number(r.total_questions) || questions.length,
        durationMinutes: Number(r.duration_minutes) || 60,
        marksPerCorrect: Number(r.marks_per_correct) || 1,
        negativeMarks: Number(r.negative_marks) ?? 0.25,
        status: (['draft', 'scheduled', 'published'].includes(String(r.status))
          ? String(r.status)
          : 'draft') as ManagedPaper['status'],
        scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
        publishedAt: r.published_at ? String(r.published_at) : null,
        questions,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    });
    res.json({ papers });
  });

  app.post('/api/admin/papers', requireAdmin, (req, res) => {
    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const paperType = body.paperType === 'pyq' ? 'pyq' : 'mock';
    const examCode = typeof body.examCode === 'string' ? body.examCode.trim() || 'ssc_cgl' : 'ssc_cgl';
    const examName = typeof body.examName === 'string' ? body.examName.trim() || 'SSC CGL' : 'SSC CGL';
    const examYear = Math.max(1995, Math.min(2035, Number(body.examYear) || new Date().getFullYear()));
    const subject = typeof body.subject === 'string' ? body.subject.trim() || 'ALL' : 'ALL';
    const chapter = typeof body.chapter === 'string' ? body.chapter.trim() || 'Full Paper' : 'Full Paper';
    const durationMinutes = Math.max(5, Math.min(240, Number(body.durationMinutes) || 60));
    const marksPerCorrect = Math.max(0.5, Math.min(10, Number(body.marksPerCorrect) || 1));
    const negativeMarks = Math.max(0, Math.min(5, Number(body.negativeMarks ?? 0.25)));
    const status = (['draft', 'scheduled', 'published'].includes(String(body.status))
      ? String(body.status)
      : 'draft') as ManagedPaper['status'];
    const scheduledAt = typeof body.scheduledAt === 'string' && body.scheduledAt.trim() ? body.scheduledAt.trim() : null;
    const questions = Array.isArray(body.questions) ? (body.questions as Question[]) : [];

    if (!title) {
      res.status(400).json({ error: 'Paper title is required.' });
      return;
    }
    if (status === 'published' && questions.length === 0) {
      res.status(400).json({ error: 'Cannot publish a paper with 0 questions. Add at least 1 valid question.' });
      return;
    }
    if (status === 'scheduled' && !scheduledAt) {
      res.status(400).json({ error: 'Scheduled papers require a valid publish date/time.' });
      return;
    }

    const totalQuestions = Math.max(questions.length, Number(body.totalQuestions) || questions.length);
    const id = `pap-${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();
    const publishedAt = status === 'published' ? nowIso : null;

    db.prepare(`
      INSERT INTO managed_papers (
        id, title, paper_type, exam_code, exam_name, exam_year, subject, chapter,
        total_questions, duration_minutes, marks_per_correct, negative_marks,
        status, scheduled_at, published_at, questions_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title,
      paperType,
      examCode,
      examName,
      examYear,
      subject,
      chapter,
      totalQuestions,
      durationMinutes,
      marksPerCorrect,
      negativeMarks,
      status,
      scheduledAt,
      publishedAt,
      JSON.stringify(questions),
      nowIso,
      nowIso
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'CREATE_MANAGED_PAPER',
      targetType: 'managed_paper',
      targetId: id,
      details: { title, paperType, examName, status, questionCount: questions.length },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ id, ok: true });
  });

  app.put('/api/admin/papers/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM managed_papers WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }

    const body = req.body || {};
    const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : String(existing.title);
    const paperType = body.paperType === 'pyq' || body.paperType === 'mock' ? body.paperType : String(existing.paper_type);
    const examCode = typeof body.examCode === 'string' && body.examCode.trim() ? body.examCode.trim() : String(existing.exam_code);
    const examName = typeof body.examName === 'string' && body.examName.trim() ? body.examName.trim() : String(existing.exam_name);
    const examYear = body.examYear !== undefined ? Number(body.examYear) : Number(existing.exam_year);
    const subject = typeof body.subject === 'string' ? body.subject.trim() : String(existing.subject);
    const chapter = typeof body.chapter === 'string' ? body.chapter.trim() : String(existing.chapter);
    const durationMinutes = body.durationMinutes !== undefined ? Number(body.durationMinutes) : Number(existing.duration_minutes);
    const marksPerCorrect = body.marksPerCorrect !== undefined ? Number(body.marksPerCorrect) : Number(existing.marks_per_correct);
    const negativeMarks = body.negativeMarks !== undefined ? Number(body.negativeMarks) : Number(existing.negative_marks);
    const status = body.status && ['draft', 'scheduled', 'published'].includes(String(body.status))
      ? String(body.status)
      : String(existing.status);
    const scheduledAt = body.scheduledAt !== undefined ? body.scheduledAt : existing.scheduled_at;
    const questions = Array.isArray(body.questions)
      ? body.questions
      : JSON.parse(String(existing.questions_json || '[]'));

    if (status === 'published' && (!Array.isArray(questions) || questions.length === 0)) {
      res.status(400).json({ error: 'Cannot publish a paper without questions.' });
      return;
    }

    const totalQuestions = Math.max(questions.length, Number(body.totalQuestions) || questions.length);
    const nowIso = new Date().toISOString();
    const publishedAt = status === 'published' ? (existing.published_at || nowIso) : existing.published_at;

    db.prepare(`
      UPDATE managed_papers
      SET title = ?, paper_type = ?, exam_code = ?, exam_name = ?, exam_year = ?, subject = ?, chapter = ?,
          total_questions = ?, duration_minutes = ?, marks_per_correct = ?, negative_marks = ?,
          status = ?, scheduled_at = ?, published_at = ?, questions_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      title,
      paperType,
      examCode,
      examName,
      examYear,
      subject,
      chapter,
      totalQuestions,
      durationMinutes,
      marksPerCorrect,
      negativeMarks,
      status,
      scheduledAt ? String(scheduledAt) : null,
      publishedAt ? String(publishedAt) : null,
      JSON.stringify(questions),
      nowIso,
      id
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_MANAGED_PAPER',
      targetType: 'managed_paper',
      targetId: id,
      details: { title, status, questionCount: questions.length },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id });
  });

  app.delete('/api/admin/papers/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const del = db.prepare('DELETE FROM managed_papers WHERE id = ?').run(id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'DELETE_MANAGED_PAPER',
      targetType: 'managed_paper',
      targetId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ deleted: true, id });
  });

  app.get('/api/papers/published', (_req, res) => {
    processScheduledDispatches(db);
    const rows = db
      .prepare("SELECT * FROM managed_papers WHERE status = 'published' ORDER BY published_at DESC LIMIT 50")
      .all() as Array<Record<string, unknown>>;
    const papers = rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      paperType: String(r.paper_type),
      examCode: String(r.exam_code),
      examName: String(r.exam_name),
      examYear: Number(r.exam_year),
      subject: String(r.subject),
      chapter: String(r.chapter),
      totalQuestions: Number(r.total_questions),
      durationMinutes: Number(r.duration_minutes),
      marksPerCorrect: Number(r.marks_per_correct),
      negativeMarks: Number(r.negative_marks),
      publishedAt: r.published_at ? String(r.published_at) : null,
      questions: JSON.parse(String(r.questions_json || '[]')) as Question[],
    }));
    res.json({ papers });
  });

  // ===================== NOTIFICATIONS CONTROL CENTER =====================
  app.get('/api/admin/notifications', requireAdmin, (_req, res) => {
    processScheduledDispatches(db);
    const rows = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100').all() as Array<
      Record<string, unknown>
    >;
    res.json({
      fcmConfigured: Boolean(process.env.FCM_SERVER_KEY?.trim()),
      notifications: rows.map((r) => {
        let targetUserIds: string[] = [];
        try {
          const parsed = JSON.parse(String(r.target_user_ids_json || '[]'));
          if (Array.isArray(parsed)) targetUserIds = parsed.map(String);
        } catch {
          targetUserIds = [];
        }
        return {
          id: String(r.id),
          title: String(r.title),
          body: String(r.body),
          category: String(r.category) as NotificationCategory,
          targetAudience: String(r.target_audience),
          targetExamGroup: r.target_exam_group ? String(r.target_exam_group) : null,
          targetUserIds,
          status: String(r.status),
          scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
          sentAt: r.sent_at ? String(r.sent_at) : null,
          totalTargeted: Number(r.total_targeted) || 0,
          deliveredCount: Number(r.delivered_count) || 0,
          failedCount: Number(r.failed_count) || 0,
          createdAt: String(r.created_at),
        };
      }),
    });
  });

  app.post('/api/admin/notifications', requireAdmin, (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 400) : '';
    const category = (['exam_update', 'new_paper', 'subscription', 'app_update', 'announcement', 'general'].includes(
      String(req.body?.category)
    )
      ? String(req.body.category)
      : 'general') as NotificationCategory;
    const targetAudience = (['all', 'exam_group', 'free', 'subscribed', 'selected_users'].includes(String(req.body?.targetAudience))
      ? String(req.body.targetAudience)
      : 'all') as 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users';
    const targetExamGroup =
      typeof req.body?.targetExamGroup === 'string' && req.body.targetExamGroup.trim()
        ? req.body.targetExamGroup.trim().slice(0, 60)
        : null;
    const targetUserIds = Array.isArray(req.body?.targetUserIds)
      ? req.body.targetUserIds.map((u: unknown) => String(u).trim()).filter(Boolean)
      : [];
    const scheduledAt =
      typeof req.body?.scheduledAt === 'string' && req.body.scheduledAt.trim()
        ? req.body.scheduledAt.trim()
        : null;

    if (!title || !body) {
      res.status(400).json({ error: 'Notification title and message body are required.' });
      return;
    }

    const created = dispatchBroadcastNotification(db, {
      title,
      body,
      category,
      targetAudience,
      targetExamGroup,
      targetUserIds,
      scheduledAt,
    });

    recordAuditLog(db, {
      actor: 'admin',
      action: 'SEND_NOTIFICATION_BROADCAST',
      targetType: 'notification',
      targetId: created.id,
      details: {
        title,
        category,
        targetAudience,
        status: created.status,
        delivered: created.deliveredCount,
        failed: created.failedCount,
      },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ notification: created });
  });

  // Student notification inbox & reminder preferences
  app.get('/api/notifications/inbox', requireStudent, (req, res) => {
    processScheduledDispatches(db);
    const userId = (req as Request & { authPayload?: { sub: string } }).authPayload!.sub;
    const rows = db
      .prepare('SELECT * FROM user_notifications_inbox WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(userId) as Array<Record<string, unknown>>;
    const unreadCount = rows.filter((r) => !r.read_at).length;

    res.json({
      notifications: rows.map((r) => ({
        id: String(r.id),
        notificationId: String(r.notification_id),
        title: String(r.title),
        body: String(r.body),
        category: String(r.category) as NotificationCategory,
        readAt: r.read_at ? String(r.read_at) : null,
        createdAt: String(r.created_at),
      })),
      unreadCount,
    });
  });

  app.post('/api/notifications/read', requireStudent, (req, res) => {
    const userId = (req as Request & { authPayload?: { sub: string } }).authPayload!.sub;
    const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const nowIso = new Date().toISOString();
    if (id === 'all' || !id) {
      db.prepare('UPDATE user_notifications_inbox SET read_at = COALESCE(read_at, ?) WHERE user_id = ?').run(
        nowIso,
        userId
      );
    } else {
      db.prepare('UPDATE user_notifications_inbox SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?').run(
        nowIso,
        id,
        userId
      );
    }
    res.json({ ok: true });
  });

  app.get('/api/notifications/preferences', requireStudent, (req, res) => {
    const userId = (req as Request & { authPayload?: { sub: string } }).authPayload!.sub;
    const row = db
      .prepare('SELECT opt_in_broadcasts, study_reminders_json FROM user_notification_prefs WHERE user_id = ?')
      .get(userId) as { opt_in_broadcasts: number; study_reminders_json: string } | undefined;

    if (!row) {
      res.json({ optInBroadcasts: true, studyReminders: DEFAULT_REMINDER_PREFS });
      return;
    }
    let studyReminders = DEFAULT_REMINDER_PREFS;
    try {
      const parsed = JSON.parse(row.study_reminders_json) as Partial<StudyReminderPreferences>;
      studyReminders = {
        slots: Array.isArray(parsed.slots) && parsed.slots.length > 0
          ? (parsed.slots.slice(0, 5) as DailyStudyReminderSlot[])
          : DEFAULT_REMINDER_PREFS.slots,
        quietHoursEnabled: Boolean(parsed.quietHoursEnabled ?? true),
        quietHoursStart: String(parsed.quietHoursStart || '23:00'),
        quietHoursEnd: String(parsed.quietHoursEnd || '06:00'),
        timezone: String(parsed.timezone || 'Asia/Kolkata'),
      };
    } catch {
      studyReminders = DEFAULT_REMINDER_PREFS;
    }

    res.json({
      optInBroadcasts: row.opt_in_broadcasts === 1,
      studyReminders,
    });
  });

  app.put('/api/notifications/preferences', requireStudent, (req, res) => {
    const userId = (req as Request & { authPayload?: { sub: string } }).authPayload!.sub;
    const optInBroadcasts = req.body?.optInBroadcasts !== false;
    const raw = req.body?.studyReminders || DEFAULT_REMINDER_PREFS;
    const slots: DailyStudyReminderSlot[] = Array.isArray(raw.slots)
      ? raw.slots.slice(0, 5).map((s: Record<string, unknown>, idx: number) => ({
          id: String(s.id || `slot_${idx + 1}`).slice(0, 24),
          label: String(s.label || `Study Reminder ${idx + 1}`).slice(0, 48),
          time: /^\d{2}:\d{2}$/.test(String(s.time || '')) ? String(s.time) : '20:00',
          enabled: Boolean(s.enabled),
        }))
      : DEFAULT_REMINDER_PREFS.slots;

    const cleanPrefs: StudyReminderPreferences = {
      slots,
      quietHoursEnabled: Boolean(raw.quietHoursEnabled),
      quietHoursStart: /^\d{2}:\d{2}$/.test(String(raw.quietHoursStart || '')) ? String(raw.quietHoursStart) : '23:00',
      quietHoursEnd: /^\d{2}:\d{2}$/.test(String(raw.quietHoursEnd || '')) ? String(raw.quietHoursEnd) : '06:00',
      timezone: String(raw.timezone || 'Asia/Kolkata').slice(0, 60),
    };

    db.prepare(`
      INSERT INTO user_notification_prefs (user_id, opt_in_broadcasts, study_reminders_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        opt_in_broadcasts = excluded.opt_in_broadcasts,
        study_reminders_json = excluded.study_reminders_json,
        updated_at = excluded.updated_at
    `).run(userId, optInBroadcasts ? 1 : 0, JSON.stringify(cleanPrefs), new Date().toISOString());

    res.json({ optInBroadcasts, studyReminders: cleanPrefs });
  });

  app.get('/api/notifications/schedules', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM admin_reminder_schedules WHERE enabled = 1 ORDER BY sort_order ASC, time ASC')
      .all() as Array<Record<string, unknown>>;
    res.json({
      schedules: rows.map((r) => ({
        id: String(r.id),
        label: String(r.label),
        message: String(r.message),
        time: String(r.time),
        enabled: Number(r.enabled) === 1,
        sortOrder: Number(r.sort_order) || 1,
        updatedAt: String(r.updated_at),
      })),
    });
  });

  app.get('/api/admin/notification-schedules', requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM admin_reminder_schedules ORDER BY sort_order ASC, time ASC')
      .all() as Array<Record<string, unknown>>;
    res.json({
      schedules: rows.map((r) => ({
        id: String(r.id),
        label: String(r.label),
        message: String(r.message),
        time: String(r.time),
        enabled: Number(r.enabled) === 1,
        sortOrder: Number(r.sort_order) || 1,
        updatedAt: String(r.updated_at),
      })),
    });
  });

  app.post('/api/admin/notification-schedules', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 80) : '';
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 220) : '';
    const time = /^\d{2}:\d{2}$/.test(String(body?.time || '')) ? String(body?.time) : '19:00';
    const enabled = body?.enabled !== false ? 1 : 0;
    const sortOrder = Math.max(1, Math.min(20, Number(body?.sortOrder) || 5));

    if (!label || !message) {
      res.status(400).json({ error: 'Schedule label and reminder message are required.' });
      return;
    }

    const id =
      typeof body?.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 40)
        : `sched_${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO admin_reminder_schedules (id, label, message, time, enabled, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         label = excluded.label,
         message = excluded.message,
         time = excluded.time,
         enabled = excluded.enabled,
         sort_order = excluded.sort_order,
         updated_at = excluded.updated_at`
    ).run(id, label, message, time, enabled, sortOrder, nowIso);

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPSERT_REMINDER_SCHEDULE',
      targetType: 'notification_schedule',
      targetId: id,
      details: { label, time, enabled: enabled === 1 },
      ipAddress: getClientIp(req),
    });

    const rows = db
      .prepare('SELECT * FROM admin_reminder_schedules ORDER BY sort_order ASC, time ASC')
      .all() as Array<Record<string, unknown>>;
    res.json({
      schedules: rows.map((r) => ({
        id: String(r.id),
        label: String(r.label),
        message: String(r.message),
        time: String(r.time),
        enabled: Number(r.enabled) === 1,
        sortOrder: Number(r.sort_order) || 1,
        updatedAt: String(r.updated_at),
      })),
    });
  });

  app.delete('/api/admin/notification-schedules/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    db.prepare('DELETE FROM admin_reminder_schedules WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // ===================== ANNOUNCEMENTS MANAGER =====================
  function mapAnnouncementRow(r: Record<string, unknown>): AppAnnouncement {
    return {
      id: String(r.id),
      heading: String(r.heading),
      description: String(r.description),
      imageUrl: r.image_url ? String(r.image_url) : null,
      targetAudience: String(r.target_audience || 'all') as AppAnnouncement['targetAudience'],
      targetExamGroup: r.target_exam_group ? String(r.target_exam_group) : null,
      status: String(r.status || 'published') as AppAnnouncement['status'],
      scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
      publishedAt: r.published_at ? String(r.published_at) : null,
      sendNotification: Number(r.send_notification) === 1,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  app.get('/api/admin/announcements', requireAdmin, (_req, res) => {
    processScheduledDispatches(db);
    const rows = db.prepare('SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100').all() as Array<
      Record<string, unknown>
    >;
    res.json({ announcements: rows.map(mapAnnouncementRow) });
  });

  app.post('/api/admin/announcements', requireAdmin, (req, res) => {
    const heading = typeof req.body?.heading === 'string' ? req.body.heading.trim().slice(0, 120) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 600) : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim() ? req.body.imageUrl.trim().slice(0, 500) : null;
    const targetAudience = (['all', 'free', 'subscribed', 'exam_group'].includes(String(req.body?.targetAudience))
      ? String(req.body.targetAudience)
      : 'all') as AppAnnouncement['targetAudience'];
    const targetExamGroup = typeof req.body?.targetExamGroup === 'string' && req.body.targetExamGroup.trim() ? req.body.targetExamGroup.trim().slice(0, 60) : null;
    const status = (['draft', 'scheduled', 'published'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'published') as AppAnnouncement['status'];
    const scheduledAt = typeof req.body?.scheduledAt === 'string' && req.body.scheduledAt.trim() ? req.body.scheduledAt.trim() : null;
    const sendNotification = Boolean(req.body?.sendNotification);

    if (!heading || !description) {
      res.status(400).json({ error: 'Announcement heading and description are required.' });
      return;
    }

    const id = `ann-${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();
    const publishedAt = status === 'published' ? nowIso : null;

    db.prepare(`
      INSERT INTO announcements (
        id, heading, description, image_url, target_audience, target_exam_group,
        status, scheduled_at, published_at, send_notification, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      heading,
      description,
      imageUrl,
      targetAudience,
      targetExamGroup,
      status,
      scheduledAt,
      publishedAt,
      sendNotification ? 1 : 0,
      nowIso,
      nowIso
    );

    if (status === 'published' && sendNotification) {
      dispatchBroadcastNotification(db, {
        title: heading,
        body: description.slice(0, 260),
        category: 'announcement',
        targetAudience,
        targetExamGroup,
      });
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'CREATE_ANNOUNCEMENT',
      targetType: 'announcement',
      targetId: id,
      details: { heading, status, targetAudience, sendNotification },
      ipAddress: getClientIp(req),
    });

    const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ announcement: mapAnnouncementRow(row) });
  });

  app.put('/api/admin/announcements/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const heading = typeof req.body?.heading === 'string' && req.body.heading.trim() ? req.body.heading.trim().slice(0, 120) : String(existing.heading);
    const description = typeof req.body?.description === 'string' && req.body.description.trim() ? req.body.description.trim().slice(0, 600) : String(existing.description);
    const imageUrl = req.body?.imageUrl !== undefined ? (req.body.imageUrl ? String(req.body.imageUrl).slice(0, 500) : null) : existing.image_url;
    const targetAudience = req.body?.targetAudience && ['all', 'free', 'subscribed', 'exam_group'].includes(String(req.body.targetAudience))
      ? String(req.body.targetAudience)
      : String(existing.target_audience);
    const targetExamGroup = req.body?.targetExamGroup !== undefined ? (req.body.targetExamGroup ? String(req.body.targetExamGroup).slice(0, 60) : null) : existing.target_exam_group;
    const status = req.body?.status && ['draft', 'scheduled', 'published'].includes(String(req.body.status))
      ? String(req.body.status)
      : String(existing.status);
    const scheduledAt = req.body?.scheduledAt !== undefined ? req.body.scheduledAt : existing.scheduled_at;
    const sendNotification = req.body?.sendNotification !== undefined ? Boolean(req.body.sendNotification) : Number(existing.send_notification) === 1;
    const nowIso = new Date().toISOString();
    const publishedAt = status === 'published' ? (existing.published_at || nowIso) : existing.published_at;

    db.prepare(`
      UPDATE announcements
      SET heading = ?, description = ?, image_url = ?, target_audience = ?, target_exam_group = ?,
          status = ?, scheduled_at = ?, published_at = ?, send_notification = ?, updated_at = ?
      WHERE id = ?
    `).run(
      heading,
      description,
      imageUrl ? String(imageUrl) : null,
      targetAudience,
      targetExamGroup ? String(targetExamGroup) : null,
      status,
      scheduledAt ? String(scheduledAt) : null,
      publishedAt ? String(publishedAt) : null,
      sendNotification ? 1 : 0,
      nowIso,
      id
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_ANNOUNCEMENT',
      targetType: 'announcement',
      targetId: id,
      details: { heading, status },
      ipAddress: getClientIp(req),
    });

    const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ announcement: mapAnnouncementRow(row) });
  });

  app.delete('/api/admin/announcements/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const del = db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'DELETE_ANNOUNCEMENT',
      targetType: 'announcement',
      targetId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ deleted: true, id });
  });

  app.get('/api/announcements', (_req, res) => {
    processScheduledDispatches(db);
    const rows = db
      .prepare("SELECT * FROM announcements WHERE status = 'published' ORDER BY published_at DESC, created_at DESC LIMIT 20")
      .all() as Array<Record<string, unknown>>;
    res.json({ announcements: rows.map(mapAnnouncementRow) });
  });

  // ===================== REMOTE CONFIG & LANGUAGE MANAGEMENT =====================
  app.get('/api/admin/remote-config', requireAdmin, (_req, res) => {
    res.json({ remoteConfig: getRemoteAppConfig(db) });
  });

  app.put('/api/admin/remote-config', requireAdmin, (req, res) => {
    const updated = saveRemoteAppConfig(db, req.body || {}, 'admin');
    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_REMOTE_CONFIG',
      targetType: 'remote_config',
      targetId: 'global',
      details: {
        appName: updated.branding.appName,
        maintenanceEnabled: updated.maintenanceMode.enabled,
        newApkRequired: updated.appUpdate.newApkRequired,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ remoteConfig: updated });
  });

  app.get('/api/admin/languages', requireAdmin, (_req, res) => {
    res.json({ languages: getManagedLanguages(db, true) });
  });

  app.post('/api/admin/languages', requireAdmin, (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toLowerCase().slice(0, 12) : '';
    const nativeName = typeof req.body?.nativeName === 'string' ? req.body.nativeName.trim().slice(0, 40) : '';
    const englishName = typeof req.body?.englishName === 'string' ? req.body.englishName.trim().slice(0, 40) : '';
    const shortCode = typeof req.body?.shortCode === 'string' ? req.body.shortCode.trim().slice(0, 16) : code.toUpperCase();
    const sampleGreeting = typeof req.body?.sampleGreeting === 'string' ? req.body.sampleGreeting.trim().slice(0, 140) : 'Practice Smart. Crack Exams.';
    const translations = req.body?.translations && typeof req.body.translations === 'object' ? req.body.translations : {};

    if (!code || !/^[a-z]{2,8}(-[a-z]{2})?$/.test(code) || !nativeName || !englishName) {
      res.status(400).json({ error: 'Valid ISO code (e.g. mr, te), native name, and English name are required.' });
      return;
    }

    saveConfigSnapshot(db, 'languages', getManagedLanguages(db, true), 'admin', `Added language ${code}`);

    db.prepare(`
      INSERT INTO app_languages (
        code, native_name, english_name, short_code, sample_greeting, enabled, is_default, translations_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        native_name = excluded.native_name,
        english_name = excluded.english_name,
        short_code = excluded.short_code,
        sample_greeting = excluded.sample_greeting,
        translations_json = excluded.translations_json,
        updated_at = excluded.updated_at
    `).run(code, nativeName, englishName, shortCode, sampleGreeting, JSON.stringify(translations), new Date().toISOString());

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPSERT_LANGUAGE',
      targetType: 'language',
      targetId: code,
      details: { nativeName, englishName },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ languages: getManagedLanguages(db, true) });
  });

  app.put('/api/admin/languages/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code || '').trim().toLowerCase();
    const existing = db.prepare('SELECT * FROM app_languages WHERE code = ?').get(code) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Language not found.' });
      return;
    }

    saveConfigSnapshot(db, 'languages', getManagedLanguages(db, true), 'admin', `Updated language ${code}`);

    const nativeName = typeof req.body?.nativeName === 'string' && req.body.nativeName.trim() ? req.body.nativeName.trim().slice(0, 40) : String(existing.native_name);
    const englishName = typeof req.body?.englishName === 'string' && req.body.englishName.trim() ? req.body.englishName.trim().slice(0, 40) : String(existing.english_name);
    const shortCode = typeof req.body?.shortCode === 'string' && req.body.shortCode.trim() ? req.body.shortCode.trim().slice(0, 16) : String(existing.short_code);
    const sampleGreeting = typeof req.body?.sampleGreeting === 'string' ? req.body.sampleGreeting.trim().slice(0, 140) : String(existing.sample_greeting);
    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : Number(existing.enabled) === 1;
    const isDefault = req.body?.isDefault !== undefined ? Boolean(req.body.isDefault) : Number(existing.is_default) === 1;
    const translations = req.body?.translations && typeof req.body.translations === 'object'
      ? JSON.stringify(req.body.translations)
      : String(existing.translations_json || '{}');

    if (isDefault) {
      db.prepare('UPDATE app_languages SET is_default = 0').run();
    }

    db.prepare(`
      UPDATE app_languages
      SET native_name = ?, english_name = ?, short_code = ?, sample_greeting = ?,
          enabled = ?, is_default = ?, translations_json = ?, updated_at = ?
      WHERE code = ?
    `).run(nativeName, englishName, shortCode, sampleGreeting, enabled ? 1 : 0, isDefault ? 1 : 0, translations, new Date().toISOString(), code);

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_LANGUAGE',
      targetType: 'language',
      targetId: code,
      details: { enabled, isDefault },
      ipAddress: getClientIp(req),
    });

    res.json({ languages: getManagedLanguages(db, true) });
  });

  app.delete('/api/admin/languages/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code || '').trim().toLowerCase();
    if (['en', 'hi', 'bn', 'ta'].includes(code)) {
      res.status(400).json({ error: 'Core built-in languages cannot be deleted; disable them instead.' });
      return;
    }
    const del = db.prepare('DELETE FROM app_languages WHERE code = ?').run(code);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Language not found.' });
      return;
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'DELETE_LANGUAGE',
      targetType: 'language',
      targetId: code,
      ipAddress: getClientIp(req),
    });
    res.json({ languages: getManagedLanguages(db, true) });
  });

  // ===================== AUDIT LOG & CONFIG ROLLBACK =====================
  app.get('/api/admin/audit-logs', requireAdmin, (req, res) => {
    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    const rows = (
      actionFilter
        ? db
            .prepare('SELECT * FROM admin_audit_logs WHERE action LIKE ? ORDER BY created_at DESC LIMIT 200')
            .all(`%${actionFilter}%`)
        : db.prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200').all()
    ) as Array<Record<string, unknown>>;

    const logs: AdminAuditLogEntry[] = rows.map((r) => {
      let details: Record<string, unknown> = {};
      try {
        details = JSON.parse(String(r.details_json || '{}')) as Record<string, unknown>;
      } catch {
        details = {};
      }
      return {
        id: String(r.id),
        actor: String(r.actor),
        action: String(r.action),
        targetType: r.target_type ? String(r.target_type) : null,
        targetId: r.target_id ? String(r.target_id) : null,
        details,
        ipAddress: r.ip_address ? String(r.ip_address) : null,
        createdAt: String(r.created_at),
      };
    });

    res.json({ logs });
  });

  app.get('/api/admin/config-history', requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT id, config_key, changed_by, summary, created_at FROM admin_config_history ORDER BY created_at DESC LIMIT 40')
      .all() as Array<Record<string, unknown>>;
    const history: AdminConfigSnapshot[] = rows.map((r) => ({
      id: String(r.id),
      configKey: String(r.config_key) as AdminConfigSnapshot['configKey'],
      changedBy: String(r.changed_by),
      summary: String(r.summary),
      createdAt: String(r.created_at),
    }));
    res.json({ history });
  });

  app.post('/api/admin/config-history/:id/rollback', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM admin_config_history WHERE id = ?').get(id) as
      | { id: string; config_key: string; snapshot_json: string; summary: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Snapshot not found.' });
      return;
    }

    try {
      const parsed = JSON.parse(row.snapshot_json);
      if (row.config_key === 'global_settings') {
        db.prepare(`
          INSERT INTO app_settings (key, value) VALUES ('remote_config', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(JSON.stringify(parsed));
      } else if (row.config_key === 'subscription_plans' && Array.isArray(parsed)) {
        const nowIso = new Date().toISOString();
        const upsert = db.prepare(`
          INSERT INTO subscription_plans (
            id, name, duration_months, duration_days, price_inr, amount_paise,
            monthly_equivalent_inr, savings_percent, highlighted, enabled, sort_order,
            benefits_json, promo_badge, promo_offer_text, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            duration_months = excluded.duration_months,
            duration_days = excluded.duration_days,
            price_inr = excluded.price_inr,
            amount_paise = excluded.amount_paise,
            monthly_equivalent_inr = excluded.monthly_equivalent_inr,
            savings_percent = excluded.savings_percent,
            highlighted = excluded.highlighted,
            enabled = excluded.enabled,
            sort_order = excluded.sort_order,
            benefits_json = excluded.benefits_json,
            promo_badge = excluded.promo_badge,
            promo_offer_text = excluded.promo_offer_text,
            updated_at = excluded.updated_at
        `);
        for (const p of parsed as SubscriptionPlanExtended[]) {
          upsert.run(
            p.id,
            p.name,
            p.durationMonths,
            p.durationDays,
            p.priceInr,
            p.amountPaise,
            p.monthlyEquivalentInr,
            p.savingsPercent,
            p.highlighted ? 1 : 0,
            p.enabled ? 1 : 0,
            p.sortOrder,
            JSON.stringify(p.benefits || []),
            p.promoBadge || null,
            p.promoOfferText || null,
            nowIso
          );
        }
      } else if (row.config_key === 'languages' && Array.isArray(parsed)) {
        const nowIso = new Date().toISOString();
        const upsert = db.prepare(`
          INSERT INTO app_languages (
            code, native_name, english_name, short_code, sample_greeting,
            enabled, is_default, translations_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(code) DO UPDATE SET
            native_name = excluded.native_name,
            english_name = excluded.english_name,
            short_code = excluded.short_code,
            sample_greeting = excluded.sample_greeting,
            enabled = excluded.enabled,
            is_default = excluded.is_default,
            translations_json = excluded.translations_json,
            updated_at = excluded.updated_at
        `);
        for (const l of parsed as ManagedLanguage[]) {
          upsert.run(
            l.code,
            l.nativeName,
            l.englishName,
            l.shortCode,
            l.sampleGreeting || '',
            l.enabled ? 1 : 0,
            l.isDefault ? 1 : 0,
            JSON.stringify(l.translations || {}),
            nowIso
          );
        }
      }

      recordAuditLog(db, {
        actor: 'admin',
        action: 'ROLLBACK_CONFIG_SNAPSHOT',
        targetType: row.config_key,
        targetId: row.id,
        details: { restoredSummary: row.summary },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, configKey: row.config_key });
    } catch {
      res.status(500).json({ error: 'Unable to parse stored configuration snapshot.' });
    }
  });

  // ===================== AUTOMATED DAILY SQLITE BACKUPS =====================
  function ensureBackupDir(): void {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  function listBackups(): BackupFileInfo[] {
    ensureBackupDir();
    const entries = fs.readdirSync(BACKUP_DIR);
    return entries
      .filter((f) => f.endsWith('.db'))
      .map((f) => {
        const abs = path.join(BACKUP_DIR, f);
        const st = fs.statSync(abs);
        const source: BackupFileInfo['source'] = f.includes('auto')
          ? 'auto_daily'
          : f.includes('manual')
            ? 'manual'
            : 'legacy';
        return {
          fileName: f,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
          source,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function createSqliteBackupFile(tag: 'auto' | 'manual'): BackupFileInfo {
    ensureBackupDir();
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14).replace(/^(\d{8})(\d{6})/, '$1_$2');
    const fileName = `examratio_${tag}_${stamp}.db`;
    const absTarget = path.join(BACKUP_DIR, fileName);
    const safeSqlPath = absTarget.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${safeSqlPath}'`);
    const st = fs.statSync(absTarget);
    // Keep only most recent 20 auto backups cleanly
    const autos = listBackups().filter((b) => b.source === 'auto_daily');
    for (const stale of autos.slice(20)) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, stale.fileName));
      } catch {
        // ignore
      }
    }
    return {
      fileName,
      sizeBytes: st.size,
      createdAt: st.mtime.toISOString(),
      source: tag === 'auto' ? 'auto_daily' : 'manual',
    };
  }

  app.get('/api/admin/backups', requireAdmin, (_req, res) => {
    res.json({
      backups: listBackups(),
      fcmConfigured: Boolean(process.env.FCM_SERVER_KEY?.trim()),
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
    });
  });

  app.post('/api/admin/backups/create', requireAdmin, (req, res) => {
    try {
      const backup = createSqliteBackupFile('manual');
      recordAuditLog(db, {
        actor: 'admin',
        action: 'CREATE_SQLITE_BACKUP',
        targetType: 'backup',
        targetId: backup.fileName,
        details: { sizeBytes: backup.sizeBytes },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ backup, backups: listBackups() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Backup creation failed.' });
    }
  });

  app.get('/api/admin/backups/:fileName/download', requireAdmin, (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    if (!fileName || !/^[a-zA-Z0-9._-]+\.db$/.test(fileName)) {
      res.status(400).json({ error: 'Invalid backup filename.' });
      return;
    }
    ensureBackupDir();
    const resolved = path.resolve(BACKUP_DIR, fileName);
    const rootWithSep = BACKUP_DIR.endsWith(path.sep) ? BACKUP_DIR : `${BACKUP_DIR}${path.sep}`;
    if (!resolved.startsWith(rootWithSep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Backup file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(fs.readFileSync(resolved));
  });

  // Schedule automated daily backup check (once 12s after startup if none today, then every 12h)
  const ensureDailyBackup = () => {
    try {
      const todayStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const existing = listBackups().some((b) => b.fileName.includes(todayStamp));
      if (!existing) {
        createSqliteBackupFile('auto');
      }
    } catch (err) {
      console.error('Automated daily backup check warning:', err);
    }
  };
  setTimeout(ensureDailyBackup, 12_000);
  setInterval(ensureDailyBackup, 12 * 60 * 60 * 1000);
}

