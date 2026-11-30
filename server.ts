import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, ThinkingLevel, type Content, type Part } from '@google/genai';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import {
  AVATAR_UPLOADS_DIR,
  DATA_ROOT,
  IS_VERCEL,
  UPLOADS_DIR,
  ensureWritableDatabase,
} from './server/paths.ts';
import { SEED_CURRENT_AFFAIRS, SEED_QUESTIONS } from './server/seedData.ts';
import {
  CA_CATEGORIES,
  addCaFeed,
  getCaAutomationConfig,
  initCurrentAffairsSchema,
  listCaFeeds,
  listCaIngestRuns,
  listLiveCurrentAffairs,
  runCurrentAffairsIngestion,
  saveCaAutomationConfig,
  startCurrentAffairsScheduler,
  upsertAdminCurrentAffair,
} from './server/currentAffairsEngine.ts';
import {
  clearCaPdfCache,
  generateCurrentAffairsPdf,
  type CaPdfLanguageMode,
} from './server/caPdfGenerator.ts';
import {
  ACHIEVEMENT_DEFS,
  createExamConfig,
  deleteExamConfig,
  evaluateAndUnlockAchievements,
  generateDailyAiMockTest,
  getDailyPaperById,
  getDailyTestsHistory,
  getExamConfig,
  getLeaderboardSettings,
  getOrBuildDailyFree20Paper,
  getOrBuildDailyPyqPaper,
  getRealLeaderboard,
  getTestParticipantCounts,
  initExamEngineSchema,
  listDailyPapersSummary,
  listExamConfigs,
  listStudentAchievements,
  pruneExpiredDailyPapers,
  runYearlyPyqAutomationRefresh,
  saveLeaderboardSettings,
  snapshotUserRankHistory,
  updateExamConfig,
} from './server/examEngine.ts';
import {
  getClientIp,
  getManagedLanguages,
  getRemoteAppConfig,
  getSubscriptionPlans,
  initControlCenterSchema,
  recordAuditLog,
  registerControlCenterRoutes,
} from './server/controlCenter.ts';
import { initUpgradeEngine, registerUpgradeRoutes } from './server/upgradeEngine.ts';
import {
  initStudyMaterialSchema,
  registerStudyMaterialRoutes,
  startStudyMaterialWarmup,
} from './server/studyMaterialEngine.ts';
import { initBatchesSchema, registerBatchesRoutes } from './server/batchesEngine.ts';
import {
  initAiAutomationSchema,
  registerAiAutomationRoutes,
  startAiAutomationScheduler,
} from './server/aiAutomationEngine.ts';
import {
  getFirebaseAdminApp,
  initPasswordResetSchema,
  registerPasswordResetRoutes,
} from './server/passwordResetEngine.ts';
import {
  getEffectiveRazorpayConfig,
  initIntegrationsSchema,
  registerIntegrationsAndThemeRoutes,
} from './server/integrationsEngine.ts';
import {
  initGovtJobsSchema,
  registerGovtJobsRoutes,
  startGovtJobsScheduler,
} from './server/jobsAndBooksEngine.ts';
import {
  isAnyEmailProviderConfigured,
  sendTransactionalEmail as dispatchEmail,
} from './server/emailService.ts';
import type {
  AiExplainMode,
  AiQuotaInfo,
  AppConfigSnapshot,
  AppTheme,
  AuthorizedDevice,
  CurrentAffairsCategory,
  CurrentAffairsPdfPeriod,
  DifficultyLevel,
  ExamCategory,
  Language,
  MockAttempt,
  MockBoard,
  PaymentGatewayStatus,
  PaymentHistoryRecord,
  PaymentOrderStatus,
  PopupSettings,
  PracticeMode,
  Question,
  StudentUser,
  StudyGoalType,
  SubjectKey,
  SubscriptionHistoryRecord,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionSnapshot,
  SubscriptionStatus,
  UpiAppId,
  UserPreferences,
  VisualDiagramType,
} from './src/types/exam.ts';

function getCliArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  for (let i = 2; i < process.argv.length; i += 1) {
    const arg = process.argv[i];
    if (arg === `--${name}` && i + 1 < process.argv.length) {
      return process.argv[i + 1];
    }
    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }
  }
  return undefined;
}

const cliPort = Number(getCliArg('port'));
const envPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const safeEnvPort =
  Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort ? envPort : undefined;
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : safeEnvPort || Number(process.env.DEFAULT_APP_PORT) || 3000;
const HOST = getCliArg('host')?.trim() || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

function resolveStableSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim() || process.env.ADMIN_PASSCODE?.trim();
  if (explicit) return explicit;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        appId?: string;
      };
      if (raw.projectId && raw.appId) {
        return crypto
          .createHmac('sha256', 'examratio-serverless-signing-salt-v1')
          .update(`${raw.projectId}:${raw.appId}`)
          .digest('hex');
      }
    }
  } catch {
    // fallback below
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveStableSessionSecret();
const SESSION_COOKIE_NAME = 'examratio_session';

const VALID_SUBJECTS = new Set<SubjectKey>(['maths', 'reasoning', 'gk', 'science', 'english']);
const VALID_CATEGORIES = new Set<ExamCategory>(['Practice', 'SSC', 'Railway', 'Other', 'Current Affairs']);
const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['Easy', 'Medium', 'Hard']);
const VALID_MODES = new Set<PracticeMode>(['practice', 'timed', 'pyq', 'mock', 'wrong_retry', 'daily_free']);
const VALID_VISUALS = new Set<VisualDiagramType>([
  'venn_doctors_men_humans',
  'venn_fruits_apple_red',
  'missing_grid_3x3',
  'nonverbal_rotation',
  'nonverbal_mirror',
  'nonverbal_dice',
]);

// Ensure writable data & avatar upload directories exist and open SQLite database
const dbPath = ensureWritableDatabase();
const dataDir = DATA_ROOT;
const avatarUploadsDir = AVATAR_UPLOADS_DIR;
const db = new DatabaseSync(dbPath);
db.exec(IS_VERCEL ? 'PRAGMA journal_mode = DELETE;' : 'PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Permanently drop any legacy AI Reels tables
db.exec(`
  DROP TABLE IF EXISTS reel_interactions;
  DROP TABLE IF EXISTS reel_jobs;
  DROP TABLE IF EXISTS reel_automation_config;
  DROP TABLE IF EXISTS knowledge_reels;
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    exam_category TEXT NOT NULL,
    exam_name TEXT NOT NULL DEFAULT '',
    exam_year INTEGER NOT NULL DEFAULT 0,
    difficulty TEXT NOT NULL,
    question_en TEXT NOT NULL,
    question_hi TEXT NOT NULL,
    options_en TEXT NOT NULL,
    options_hi TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    explanation_en TEXT NOT NULL,
    explanation_hi TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'sample',
    visual_type TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS current_affairs (
    id TEXT PRIMARY KEY,
    title_en TEXT NOT NULL,
    title_hi TEXT NOT NULL,
    summary_en TEXT NOT NULL,
    summary_hi TEXT NOT NULL,
    category TEXT NOT NULL,
    published_date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    target_exam TEXT NOT NULL DEFAULT 'SSC & Railway',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    email TEXT NOT NULL,
    token_type TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS api_usage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    feature TEXT NOT NULL,
    model TEXT NOT NULL,
    tokens_est INTEGER NOT NULL,
    cost_usd_est REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS student_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    is_correct INTEGER NOT NULL,
    selected_index INTEGER NOT NULL,
    mode TEXT NOT NULL,
    time_spent_sec INTEGER NOT NULL DEFAULT 0,
    attempted_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wrong_questions (
    user_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    wrong_count INTEGER NOT NULL DEFAULT 1,
    last_wrong_at TEXT NOT NULL,
    PRIMARY KEY (user_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    user_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS mock_attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    subjects TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    attempted_count INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    incorrect_count INTEGER NOT NULL,
    score REAL NOT NULL,
    max_score REAL NOT NULL,
    accuracy REAL NOT NULL,
    duration_sec INTEGER NOT NULL,
    time_taken_sec INTEGER NOT NULL,
    details_json TEXT NOT NULL,
    completed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS study_goals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_type TEXT NOT NULL,
    subject TEXT,
    topic TEXT,
    target_count INTEGER NOT NULL,
    week_start TEXT NOT NULL,
    week_end TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_daily_usage (
    actor_id TEXT NOT NULL,
    usage_date TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (actor_id, usage_date)
  );

  CREATE TABLE IF NOT EXISTS ai_guest_memberships (
    actor_id TEXT PRIMARY KEY,
    is_premium INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mock_quota_usage (
    actor_id TEXT NOT NULL,
    board TEXT NOT NULL,
    used_count INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    PRIMARY KEY (actor_id, board)
  );

  CREATE TABLE IF NOT EXISTS payment_orders (
    order_id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    user_id TEXT,
    plan_id TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    provider TEXT NOT NULL DEFAULT 'razorpay',
    status TEXT NOT NULL DEFAULT 'created',
    payment_id TEXT,
    signature_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    paid_at TEXT
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    user_id TEXT,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    cancelled_at TEXT,
    order_id TEXT,
    payment_id TEXT
  );
  CREATE TABLE IF NOT EXISTS mock_authorizations (
    token_id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    board TEXT NOT NULL,
    is_premium INTEGER NOT NULL DEFAULT 0,
    consumed INTEGER NOT NULL DEFAULT 0,
    issued_at TEXT NOT NULL,
    consumed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS user_sessions (
    session_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    user_agent TEXT,
    ip_address TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL,
    revoked_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, revoked_at, expires_at);
`);

// Safely add new columns to existing tables without wiping existing data
const questionColumns = db.prepare('PRAGMA table_info(questions)').all() as Array<{ name: string }>;
if (!questionColumns.some((c) => c.name === 'exam_shift')) {
  db.exec('ALTER TABLE questions ADD COLUMN exam_shift TEXT;');
}
if (!questionColumns.some((c) => c.name === 'metadata_verified')) {
  db.exec('ALTER TABLE questions ADD COLUMN metadata_verified INTEGER NOT NULL DEFAULT 0;');
}

const paymentOrderColumns = db.prepare('PRAGMA table_info(payment_orders)').all() as Array<{ name: string }>;
if (!paymentOrderColumns.some((c) => c.name === 'upi_app')) {
  db.exec('ALTER TABLE payment_orders ADD COLUMN upi_app TEXT;');
}
if (!paymentOrderColumns.some((c) => c.name === 'failure_reason')) {
  db.exec('ALTER TABLE payment_orders ADD COLUMN failure_reason TEXT;');
}
if (!paymentOrderColumns.some((c) => c.name === 'gateway_signature')) {
  db.exec('ALTER TABLE payment_orders ADD COLUMN gateway_signature TEXT;');
}

const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((c) => c.name === 'is_premium')) {
  db.exec('ALTER TABLE users ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 0;');
}
if (!userColumns.some((c) => c.name === 'premium_plan_id')) {
  db.exec('ALTER TABLE users ADD COLUMN premium_plan_id TEXT;');
}
if (!userColumns.some((c) => c.name === 'premium_expires_at')) {
  db.exec('ALTER TABLE users ADD COLUMN premium_expires_at TEXT;');
}
if (!userColumns.some((c) => c.name === 'subscription_status')) {
  db.exec("ALTER TABLE users ADD COLUMN subscription_status TEXT NOT NULL DEFAULT 'free';");
}
if (!userColumns.some((c) => c.name === 'email')) {
  db.exec('ALTER TABLE users ADD COLUMN email TEXT;');
}
if (!userColumns.some((c) => c.name === 'email_verified')) {
  db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;');
}
if (!userColumns.some((c) => c.name === 'google_sub')) {
  db.exec('ALTER TABLE users ADD COLUMN google_sub TEXT;');
}
if (!userColumns.some((c) => c.name === 'auth_provider')) {
  db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';");
}
if (!userColumns.some((c) => c.name === 'selected_exams_json')) {
  db.exec("ALTER TABLE users ADD COLUMN selected_exams_json TEXT NOT NULL DEFAULT '[]';");
}
if (!userColumns.some((c) => c.name === 'exam_onboarding_done')) {
  db.exec('ALTER TABLE users ADD COLUMN exam_onboarding_done INTEGER NOT NULL DEFAULT 0;');
}
if (!userColumns.some((c) => c.name === 'is_suspended')) {
  db.exec('ALTER TABLE users ADD COLUMN is_suspended INTEGER NOT NULL DEFAULT 0;');
}
if (!userColumns.some((c) => c.name === 'preferences_json')) {
  db.exec('ALTER TABLE users ADD COLUMN preferences_json TEXT;');
}
if (!userColumns.some((c) => c.name === 'recovery_code_hash')) {
  db.exec('ALTER TABLE users ADD COLUMN recovery_code_hash TEXT;');
}
if (!userColumns.some((c) => c.name === 'recovery_attempts')) {
  db.exec('ALTER TABLE users ADD COLUMN recovery_attempts INTEGER NOT NULL DEFAULT 0;');
}
if (!userColumns.some((c) => c.name === 'recovery_locked_until')) {
  db.exec('ALTER TABLE users ADD COLUMN recovery_locked_until TEXT;');
}
if (!userColumns.some((c) => c.name === 'recovery_confirmed')) {
  db.exec('ALTER TABLE users ADD COLUMN recovery_confirmed INTEGER NOT NULL DEFAULT 1;');
}
if (!userColumns.some((c) => c.name === 'phone')) {
  db.exec('ALTER TABLE users ADD COLUMN phone TEXT;');
}
if (!userColumns.some((c) => c.name === 'avatar_url')) {
  db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT;');
}
if (!userColumns.some((c) => c.name === 'city')) {
  db.exec('ALTER TABLE users ADD COLUMN city TEXT;');
}
if (!userColumns.some((c) => c.name === 'bio')) {
  db.exec('ALTER TABLE users ADD COLUMN bio TEXT;');
}
if (!userColumns.some((c) => c.name === 'pending_email')) {
  db.exec('ALTER TABLE users ADD COLUMN pending_email TEXT;');
}
if (!userColumns.some((c) => c.name === 'firebase_uid')) {
  db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT;');
}

const authTokenColumns = db.prepare('PRAGMA table_info(auth_tokens)').all() as Array<{ name: string }>;
if (!authTokenColumns.some((c) => c.name === 'attempts')) {
  db.exec('ALTER TABLE auth_tokens ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;');
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL AND email != '';
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL AND google_sub != '';
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid) WHERE firebase_uid IS NOT NULL AND firebase_uid != '';
`);

// Legacy accounts created before email enforcement remain usable without blocking sign-in
db.exec("UPDATE users SET email_verified = 1 WHERE email IS NULL OR email = ''");

const guestColumns = db.prepare('PRAGMA table_info(ai_guest_memberships)').all() as Array<{ name: string }>;
if (!guestColumns.some((c) => c.name === 'plan_id')) {
  db.exec('ALTER TABLE ai_guest_memberships ADD COLUMN plan_id TEXT;');
}
if (!guestColumns.some((c) => c.name === 'expires_at')) {
  db.exec('ALTER TABLE ai_guest_memberships ADD COLUMN expires_at TEXT;');
}
if (!guestColumns.some((c) => c.name === 'status')) {
  db.exec("ALTER TABLE ai_guest_memberships ADD COLUMN status TEXT NOT NULL DEFAULT 'free';");
}

initCurrentAffairsSchema(db);
initExamEngineSchema(db);
initControlCenterSchema(db);
initPasswordResetSchema(db);

// Seed verified questions idempotently (ensures newly added English PYQs populate existing DBs too)
const insertSeedQ = db.prepare(`
  INSERT OR IGNORE INTO questions (
    id, subject, topic, exam_category, exam_name, exam_year, difficulty,
    question_en, question_hi, options_en, options_hi, correct_index,
    explanation_en, explanation_hi, source, visual_type, exam_shift, metadata_verified, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const q of SEED_QUESTIONS) {
  insertSeedQ.run(
    q.id,
    q.subject,
    q.topic,
    q.examCategory,
    q.examName,
    q.examYear,
    q.difficulty,
    q.questionEn,
    q.questionHi,
    JSON.stringify(q.optionsEn),
    JSON.stringify(q.optionsHi),
    q.correctIndex,
    q.explanationEn,
    q.explanationHi,
    q.source,
    q.visualType || null,
    q.examShift || null,
    q.metadataVerified ? 1 : 0,
    q.createdAt
  );
}

const caCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM current_affairs').get() as { cnt: number };
if (caCountRow.cnt === 0) {
  const insertCA = db.prepare(`
    INSERT INTO current_affairs (id, title_en, title_hi, summary_en, summary_hi, category, published_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const note of SEED_CURRENT_AFFAIRS) {
    insertCA.run(
      note.id,
      note.titleEn,
      note.titleHi,
      note.summaryEn,
      note.summaryHi,
      note.category,
      note.publishedDate
    );
  }
}

// Crypto helpers
function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(`${SESSION_SECRET}:${code.trim()}`).digest('hex');
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pickBlock = () =>
    Array.from({ length: 4 }, () => alphabet[crypto.randomInt(0, alphabet.length)]).join('');
  return `ER-${pickBlock()}-${pickBlock()}-${pickBlock()}`;
}

function normalizeRecoveryCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

interface TokenPayload {
  sub: string;
  role: 'admin' | 'admin_step1' | 'student' | 'mock';
  sid?: string;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>, ttlSeconds: number): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const pair of raw.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isRequestHttps(req?: Request): boolean {
  if (!req) return IS_VERCEL || IS_PROD;
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || protoHeader.includes('https') || IS_VERCEL || IS_PROD;
}

function setSessionCookie(res: Response, token: string, req?: Request): void {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${60 * 60 * 24 * 14}`,
    'HttpOnly',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response, req?: Request): void {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function isCsrfSafeForCookieMutation(req: Request): boolean {
  // Authorization Bearer header is CSRF-safe by design; only check CSRF on pure cookie-authed mutations
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  if (req.headers['x-examratio-client']) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

interface AuthedRequest extends Request {
  authPayload?: TokenPayload;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (!token) {
    res.status(401).json({ error: 'Administrator authorization required.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Invalid or expired administrator session.' });
    return;
  }
  req.authPayload = payload;
  next();
}

function getDeviceInfoFromRequest(req: Request): {
  deviceId: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
} {
  const rawClient = req.headers['x-examratio-client'];
  const clientHeader = typeof rawClient === 'string' ? rawClient.trim() : '';
  const ua = String(req.headers['user-agent'] || '').slice(0, 260);
  const ip = getClientIp(req) || 'local';
  const deviceId = /^[a-zA-Z0-9_-]{8,64}$/.test(clientHeader)
    ? clientHeader
    : `dev-${crypto.createHash('sha256').update(`${ip}:${ua}`).digest('hex').slice(0, 16)}`;

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/curl|node|playwright/i.test(ua)) browser = 'App Client';

  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return {
    deviceId,
    deviceName: `${browser} on ${os}`,
    userAgent: ua,
    ipAddress: ip,
  };
}

const MAX_AUTHORIZED_DEVICES = 2;

function getActiveDevicesForUser(userId: string, currentSessionId?: string): AuthorizedDevice[] {
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT session_id, device_id, device_name, last_active_at, created_at
       FROM user_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY last_active_at DESC`
    )
    .all(userId, nowIso) as Array<{
    session_id: string;
    device_id: string;
    device_name: string;
    last_active_at: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    sessionId: r.session_id,
    deviceId: r.device_id,
    deviceName: r.device_name,
    lastActiveAt: r.last_active_at,
    createdAt: r.created_at,
    isCurrent: Boolean(currentSessionId && r.session_id === currentSessionId),
  }));
}

function issueStudentDeviceSession(
  userId: string,
  req: Request,
  replaceSessionId?: string
):
  | { ok: true; sessionId: string; activeDevices: AuthorizedDevice[] }
  | { ok: false; activeDevices: AuthorizedDevice[] } {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + 14 * 24 * 60 * 60 * 1000).toISOString();
  const dev = getDeviceInfoFromRequest(req);

  db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND expires_at <= ?').run(
    nowIso,
    userId,
    nowIso
  );

  const activeRows = db
    .prepare(
      `SELECT session_id, device_id, device_name, last_active_at, created_at
       FROM user_sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY last_active_at DESC`
    )
    .all(userId, nowIso) as Array<{
    session_id: string;
    device_id: string;
    device_name: string;
    last_active_at: string;
    created_at: string;
  }>;

  const existingSameDevice = activeRows.find((r) => r.device_id === dev.deviceId);
  if (existingSameDevice) {
    db.prepare(
      `UPDATE user_sessions
       SET device_name = ?, user_agent = ?, ip_address = ?, expires_at = ?, last_active_at = ?
       WHERE session_id = ?`
    ).run(dev.deviceName, dev.userAgent, dev.ipAddress, expiresAt, nowIso, existingSameDevice.session_id);
    return {
      ok: true,
      sessionId: existingSameDevice.session_id,
      activeDevices: getActiveDevicesForUser(userId, existingSameDevice.session_id),
    };
  }

  if (activeRows.length >= MAX_AUTHORIZED_DEVICES) {
    const cleanReplaceId = typeof replaceSessionId === 'string' ? replaceSessionId.trim() : '';
    const canReplace = cleanReplaceId && activeRows.some((r) => r.session_id === cleanReplaceId);
    if (!canReplace) {
      return {
        ok: false,
        activeDevices: getActiveDevicesForUser(userId),
      };
    }
    db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE session_id = ? AND user_id = ?').run(
      nowIso,
      cleanReplaceId,
      userId
    );
  }

  const sessionId = `ses_${crypto.randomUUID().slice(0, 16)}`;
  db.prepare(
    `INSERT INTO user_sessions (
      session_id, user_id, device_id, device_name, user_agent, ip_address, expires_at, created_at, last_active_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, userId, dev.deviceId, dev.deviceName, dev.userAgent, dev.ipAddress, expiresAt, nowIso, nowIso);

  return {
    ok: true,
    sessionId,
    activeDevices: getActiveDevicesForUser(userId, sessionId),
  };
}

function isStudentSessionValid(userId: string, sid?: string, req?: Request): boolean {
  if (!sid) return true;
  const nowIso = new Date().toISOString();
  const row = db
    .prepare(
      'SELECT session_id, revoked_at, expires_at FROM user_sessions WHERE session_id = ? AND user_id = ?'
    )
    .get(sid, userId) as
    | { session_id?: string; revoked_at?: string | null; expires_at?: string }
    | undefined;

  if (row?.revoked_at) return false;
  if (row?.session_id && row.expires_at && row.expires_at > nowIso) {
    db.prepare('UPDATE user_sessions SET last_active_at = ? WHERE session_id = ?').run(nowIso, sid);
    return true;
  }

  // On ephemeral Vercel serverless cold starts (/tmp DB resets), restore missing unrevoked session for existing user
  if (IS_VERCEL && !row) {
    const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(userId) as { id?: string } | undefined;
    if (userExists?.id) {
      const dev = req
        ? getDeviceInfoFromRequest(req)
        : {
            deviceId: `srv-${sid.slice(0, 12)}`,
            deviceName: 'Web Browser',
            userAgent: '',
            ipAddress: 'vercel',
          };
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT OR IGNORE INTO user_sessions (
          session_id, user_id, device_id, device_name, user_agent, ip_address, expires_at, created_at, last_active_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(sid, userId, dev.deviceId, dev.deviceName, dev.userAgent, dev.ipAddress, expiresAt, nowIso, nowIso);
      return true;
    }
  }

  return false;
}

async function rehydrateServerlessUserFromFirebase(
  req: Request,
  expectedUserId: string
): Promise<{ id: string; is_suspended?: number; blocked?: number; suspended_until?: string | null } | undefined> {
  if (!IS_VERCEL) return undefined;
  const fbHeader = req.headers['x-firebase-id-token'];
  const fbIdToken = typeof fbHeader === 'string' ? fbHeader.trim() : '';
  if (!fbIdToken) return undefined;
  const fbApp = getFirebaseAdminApp();
  if (!fbApp) return undefined;

  try {
    const decoded = await getFirebaseAdminAuth(fbApp).verifyIdToken(fbIdToken);
    if (!decoded?.uid) return undefined;
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    const existing = db
      .prepare('SELECT id, is_suspended, blocked, suspended_until FROM users WHERE id = ? OR firebase_uid = ? OR (LOWER(email) = ? AND ? != \'\')')
      .get(expectedUserId, decoded.uid, email, email) as
      | { id: string; is_suspended?: number; blocked?: number; suspended_until?: string | null }
      | undefined;
    if (existing) return existing;

    const nowIso = new Date().toISOString();
    const baseHandle = (email ? email.split('@')[0] : decoded.uid).replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'student';
    const internalHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim().slice(0, 120)
        : baseHandle;
    const randomPassHash = hashSecret(crypto.randomBytes(24).toString('hex'));
    const provider = decoded.firebase?.sign_in_provider === 'google.com' ? 'google' : 'password';

    db.prepare(`
      INSERT OR IGNORE INTO users (
        id, username, email, email_verified, google_sub, firebase_uid, auth_provider,
        display_name, password_hash, target_exam, selected_exams_json, exam_onboarding_done, last_login_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SSC & Railway', '[]', 0, ?, ?)
    `).run(
      expectedUserId,
      internalHandle,
      email || null,
      decoded.email_verified ? 1 : 0,
      provider === 'google' ? decoded.uid : null,
      decoded.uid,
      provider,
      displayName,
      randomPassHash,
      nowIso,
      nowIso
    );

    return db
      .prepare('SELECT id, is_suspended, blocked, suspended_until FROM users WHERE id = ?')
      .get(expectedUserId) as
      | { id: string; is_suspended?: number; blocked?: number; suspended_until?: string | null }
      | undefined;
  } catch {
    return undefined;
  }
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction) {
  void (async () => {
    const token = getBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Student authorization required.' });
      return;
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isCsrfSafeForCookieMutation(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload || payload.role !== 'student') {
      res.status(401).json({ error: 'Invalid or expired student session.' });
      return;
    }

    let userCheck = db
      .prepare('SELECT id, is_suspended, blocked, suspended_until FROM users WHERE id = ?')
      .get(payload.sub) as
      | { id: string; is_suspended?: number; blocked?: number; suspended_until?: string | null }
      | undefined;

    if (!userCheck) {
      userCheck = await rehydrateServerlessUserFromFirebase(req, payload.sub);
    }

    if (!userCheck) {
      res.status(401).json({ error: 'Account session needs sign-in again.' });
      return;
    }
    if (!isStudentSessionValid(userCheck.id, payload.sid, req)) {
      res.status(401).json({
        error: 'This device session has been signed out or expired. Please sign in again.',
        code: 'SESSION_REVOKED',
      });
      return;
    }
    if (userCheck.blocked === 1) {
      res.status(403).json({ error: 'Your account has been blocked by an administrator.' });
      return;
    }
    if (userCheck.suspended_until && isFutureIso(userCheck.suspended_until)) {
      res.status(403).json({
        error: `Your account is temporarily suspended until ${new Date(userCheck.suspended_until).toLocaleDateString()}.`,
      });
      return;
    }
    if (userCheck.is_suspended === 1 && !userCheck.suspended_until) {
      res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
      return;
    }
    req.authPayload = { ...payload, sub: userCheck.id };
    next();
  })().catch(next);
}

function requireStudentOrAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  const bearer = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (bearer) {
    const adminPayload = verifyToken(bearer);
    if (adminPayload && adminPayload.role === 'admin') {
      req.authPayload = adminPayload;
      next();
      return;
    }
  }
  requireStudent(req, res, next);
}

const DEFAULT_POPUP_CONFIG: PopupSettings = {
  enabled: true,
  showAfterLogin: true,
  cooldownHours: 0,
  maxPerDay: 10,
  headline: 'Unlock Unlimited SSC, Railway & Police Prep',
  discountNote: 'Plans starting at ₹99 (1M) · ₹179 (2M) · ₹249 (3M) · ₹499 (6M) · ₹799 (12M)',
};

function getAppSettings(): Omit<AppConfigSnapshot, 'googleClientId' | 'emailServiceConfigured'> {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('global') as
    | { value?: string }
    | undefined;
  const caCfg = getCaAutomationConfig(db);
  if (row?.value) {
    try {
      const p = JSON.parse(row.value) as Partial<AppConfigSnapshot>;
      const popup: PopupSettings = {
        enabled: p.popupConfig?.enabled === true,
        showAfterLogin: p.popupConfig?.showAfterLogin === true,
        cooldownHours: Math.max(0, Math.min(168, Number(p.popupConfig?.cooldownHours ?? 24))),
        maxPerDay: Math.max(1, Math.min(10, Number(p.popupConfig?.maxPerDay ?? 1))),
        headline: String(p.popupConfig?.headline || DEFAULT_POPUP_CONFIG.headline).slice(0, 120),
        discountNote: String(p.popupConfig?.discountNote || DEFAULT_POPUP_CONFIG.discountNote).slice(0, 140),
      };
      return {
        popupConfig: popup,
        defaultTheme: p.defaultTheme === 'dark' ? 'dark' : 'light',
        defaultLanguage:
          p.defaultLanguage && ['en', 'hi', 'bn', 'ta'].includes(p.defaultLanguage)
            ? p.defaultLanguage
            : 'en',
        dailyMockAutoEnabled: p.dailyMockAutoEnabled !== false,
        caAutoEnabled: caCfg.autoRefreshEnabled,
      };
    } catch {
      // fall through
    }
  }
  return {
    popupConfig: DEFAULT_POPUP_CONFIG,
    defaultTheme: 'light',
    defaultLanguage: 'en',
    dailyMockAutoEnabled: true,
    caAutoEnabled: caCfg.autoRefreshEnabled,
  };
}

function saveAppSettings(
  patch: Partial<Omit<AppConfigSnapshot, 'googleClientId' | 'emailServiceConfigured'>>
): Omit<AppConfigSnapshot, 'googleClientId' | 'emailServiceConfigured'> {
  const cur = getAppSettings();
  const next: Omit<AppConfigSnapshot, 'googleClientId' | 'emailServiceConfigured'> = {
    popupConfig: patch.popupConfig
      ? {
          enabled: patch.popupConfig.enabled === true,
          showAfterLogin: patch.popupConfig.showAfterLogin === true,
          cooldownHours: Math.max(0, Math.min(168, Number(patch.popupConfig.cooldownHours ?? 24))),
          maxPerDay: Math.max(1, Math.min(10, Number(patch.popupConfig.maxPerDay ?? 1))),
          headline: String(patch.popupConfig.headline || cur.popupConfig.headline).slice(0, 120),
          discountNote: String(patch.popupConfig.discountNote || cur.popupConfig.discountNote).slice(0, 140),
        }
      : cur.popupConfig,
    defaultTheme: patch.defaultTheme === 'light' ? 'light' : patch.defaultTheme === 'dark' ? 'dark' : cur.defaultTheme,
    defaultLanguage:
      patch.defaultLanguage && ['en', 'hi', 'bn', 'ta'].includes(patch.defaultLanguage)
        ? patch.defaultLanguage
        : cur.defaultLanguage,
    dailyMockAutoEnabled:
      typeof patch.dailyMockAutoEnabled === 'boolean' ? patch.dailyMockAutoEnabled : cur.dailyMockAutoEnabled,
    caAutoEnabled: typeof patch.caAutoEnabled === 'boolean' ? patch.caAutoEnabled : cur.caAutoEnabled,
  };

  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES ('global', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(next));

  if (typeof patch.caAutoEnabled === 'boolean') {
    const caCfg = getCaAutomationConfig(db);
    saveCaAutomationConfig(db, { ...caCfg, autoRefreshEnabled: patch.caAutoEnabled });
  }

  return getAppSettings();
}

function logApiUsage(feature: string, model: string, tokensEst: number): void {
  const safeTokens = Math.max(1, Math.round(tokensEst));
  const ratePerToken = model.includes('hydrogen') ? 0.0000005 : 0.0000002;
  const costUsdEst = Math.round(safeTokens * ratePerToken * 1_000_000) / 1_000_000;
  db.prepare(
    'INSERT INTO api_usage_logs (feature, model, tokens_est, cost_usd_est, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(feature, model, safeTokens, costUsdEst, new Date().toISOString());
}

function getEmailServiceConfigured(): boolean {
  return isAnyEmailProviderConfigured(db);
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ delivered: boolean; previewMode: boolean; error?: string }> {
  if (!isAnyEmailProviderConfigured(db)) {
    return { delivered: false, previewMode: false, error: 'Email provider is not configured.' };
  }
  const result = await dispatchEmail(db, {
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html || `<p>${params.text.replace(/\n/g, '<br/>')}</p>`,
  });
  return {
    delivered: result.sent,
    previewMode: false,
    error: result.error,
  };
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const shown = local.slice(0, 2);
  return `${shown}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

interface DbUserRow {
  id: string;
  username: string;
  email?: string | null;
  email_verified?: number;
  google_sub?: string | null;
  auth_provider?: string | null;
  display_name: string;
  password_hash: string;
  target_exam: string;
  selected_exams_json?: string | null;
  exam_onboarding_done?: number;
  created_at: string;
  is_premium?: number;
  premium_plan_id?: string | null;
  premium_expires_at?: string | null;
  subscription_status?: string | null;
  is_suspended?: number;
  blocked?: number;
  suspended_until?: string | null;
  last_login_at?: string | null;
  preferences_json?: string | null;
  recovery_code_hash?: string | null;
  recovery_attempts?: number;
  recovery_locked_until?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  bio?: string | null;
  pending_email?: string | null;
}

function mapUserRow(userRow: DbUserRow): StudentUser {
  let isPremium = userRow.is_premium === 1 && isFutureIso(userRow.premium_expires_at);
  if (userRow.is_premium === 1 && !isPremium) {
    db.prepare("UPDATE users SET is_premium = 0, subscription_status = 'expired' WHERE id = ?").run(
      userRow.id
    );
  }
  let selectedExams: string[] = [];
  try {
    const parsed = JSON.parse(userRow.selected_exams_json || '[]');
    if (Array.isArray(parsed)) selectedExams = parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    selectedExams = [];
  }
  let preferences: UserPreferences | undefined;
  if (userRow.preferences_json) {
    try {
      const p = JSON.parse(userRow.preferences_json) as Partial<UserPreferences>;
      preferences = {
        theme: p.theme === 'dark' ? 'dark' : 'light',
        language: p.language && ['en', 'hi', 'bn', 'ta'].includes(p.language) ? p.language : 'en',
        soundEnabled: p.soundEnabled !== false,
        soundVolume: typeof p.soundVolume === 'number' ? Math.max(0, Math.min(1, p.soundVolume)) : 0.65,
      };
    } catch {
      preferences = undefined;
    }
  }

  const activeDevicesCount = getActiveDevicesForUser(userRow.id).length;

  return {
    id: userRow.id,
    username: userRow.username,
    email: userRow.email || '',
    emailVerified: userRow.email_verified === 1,
    pendingEmail: userRow.pending_email || undefined,
    phone: userRow.phone || undefined,
    avatarUrl: userRow.avatar_url || undefined,
    city: userRow.city || undefined,
    bio: userRow.bio || undefined,
    hasRecoveryCode: Boolean(userRow.recovery_code_hash),
    displayName: userRow.display_name,
    targetExam: userRow.target_exam,
    selectedExams,
    examOnboardingDone: userRow.exam_onboarding_done === 1,
    authProvider: userRow.auth_provider === 'google' ? 'google' : 'password',
    createdAt: userRow.created_at,
    isPremium,
    isSuspended: userRow.is_suspended === 1,
    activeDevicesCount,
    maxDevices: MAX_AUTHORIZED_DEVICES,
    preferences,
  };
}

interface DbQuestionRow {
  id: string;
  subject: string;
  topic: string;
  exam_category: string;
  exam_name: string;
  exam_year: number;
  difficulty: string;
  question_en: string;
  question_hi: string;
  options_en: string;
  options_hi: string;
  correct_index: number;
  explanation_en: string;
  explanation_hi: string;
  source: string;
  visual_type: string | null;
  exam_shift?: string | null;
  metadata_verified?: number;
  created_at: string;
}

function mapQuestionRow(row: DbQuestionRow): Question {
  return {
    id: row.id,
    subject: row.subject as SubjectKey,
    topic: row.topic,
    examCategory: row.exam_category as ExamCategory,
    examName: row.exam_name,
    examYear: Number(row.exam_year) || 0,
    difficulty: row.difficulty as DifficultyLevel,
    questionEn: row.question_en,
    questionHi: row.question_hi,
    optionsEn: JSON.parse(row.options_en) as [string, string, string, string],
    optionsHi: JSON.parse(row.options_hi) as [string, string, string, string],
    correctIndex: Number(row.correct_index),
    explanationEn: row.explanation_en,
    explanationHi: row.explanation_hi,
    source: row.source === 'admin' ? 'admin' : row.source === 'ai_generated' ? 'ai_generated' : 'sample',
    questionOrigin: row.source === 'ai_generated' ? 'mock_ai' : 'pyq',
    visualType: (row.visual_type as VisualDiagramType | null) || null,
    examShift: row.exam_shift ? String(row.exam_shift) : null,
    metadataVerified: row.metadata_verified === 1,
    createdAt: row.created_at,
  };
}

function sanitizeQuestionInput(raw: unknown): { ok: true; data: Omit<Question, 'id' | 'source' | 'createdAt'> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Invalid question payload.' };
  const body = raw as Record<string, unknown>;

  const subject = typeof body.subject === 'string' ? body.subject.trim() as SubjectKey : 'maths';
  if (!VALID_SUBJECTS.has(subject)) return { ok: false, error: 'Invalid subject.' };

  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 80) : '';
  if (!topic) return { ok: false, error: 'Topic is required.' };

  const examCategory = typeof body.examCategory === 'string' ? body.examCategory.trim() as ExamCategory : 'Practice';
  if (!VALID_CATEGORIES.has(examCategory)) return { ok: false, error: 'Invalid exam category.' };

  const examName = typeof body.examName === 'string' ? body.examName.trim().slice(0, 60) : '';
  const examYearNum = Number(body.examYear) || 0;
  const examYear = examYearNum >= 1990 && examYearNum <= 2035 ? Math.floor(examYearNum) : 0;

  const examShiftRaw = typeof body.examShift === 'string' ? body.examShift.trim().slice(0, 80) : '';
  const examShift = examShiftRaw || null;
  const metadataVerified = Boolean(body.metadataVerified) && Boolean(examName) && examYear > 0 && Boolean(examShift);

  const difficulty = typeof body.difficulty === 'string' ? body.difficulty.trim() as DifficultyLevel : 'Medium';
  if (!VALID_DIFFICULTIES.has(difficulty)) return { ok: false, error: 'Invalid difficulty level.' };

  const questionEn = typeof body.questionEn === 'string' ? body.questionEn.trim().slice(0, 2000) : '';
  const questionHiRaw = typeof body.questionHi === 'string' ? body.questionHi.trim().slice(0, 2000) : '';
  const questionHi = questionHiRaw || questionEn;
  if (!questionEn) return { ok: false, error: 'Question text is required.' };

  if (!Array.isArray(body.optionsEn) || body.optionsEn.length !== 4) {
    return { ok: false, error: 'Exactly 4 answer options are required.' };
  }
  const optionsEn = body.optionsEn.map((o) => (typeof o === 'string' ? o.trim().slice(0, 400) : ''));
  if (optionsEn.some((o) => !o)) {
    return { ok: false, error: 'All 4 options must be non-empty.' };
  }

  let optionsHi = optionsEn;
  if (Array.isArray(body.optionsHi) && body.optionsHi.length === 4) {
    optionsHi = body.optionsHi.map((o, idx) =>
      typeof o === 'string' && o.trim() ? o.trim().slice(0, 400) : optionsEn[idx]
    );
  }

  const correctIndex = Number(body.correctIndex);
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    return { ok: false, error: 'Correct answer index must be between 0 and 3.' };
  }

  const explanationEn = typeof body.explanationEn === 'string' ? body.explanationEn.trim().slice(0, 3000) : '';
  const explanationHiRaw = typeof body.explanationHi === 'string' ? body.explanationHi.trim().slice(0, 3000) : '';
  const explanationHi = explanationHiRaw || explanationEn;
  if (!explanationEn) return { ok: false, error: 'Detailed explanation is required.' };

  const visualType =
    typeof body.visualType === 'string' && VALID_VISUALS.has(body.visualType as VisualDiagramType)
      ? (body.visualType as VisualDiagramType)
      : null;

  return {
    ok: true,
    data: {
      subject,
      topic,
      examCategory,
      examName,
      examYear,
      difficulty,
      questionEn,
      questionHi,
      optionsEn: optionsEn as [string, string, string, string],
      optionsHi: optionsHi as [string, string, string, string],
      correctIndex,
      explanationEn,
      explanationHi,
      visualType,
      examShift,
      metadataVerified,
    },
  };
}

function getAdminState() {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { configured: true, source: 'env' as const };
  }
  const row = db.prepare('SELECT value FROM admin_config WHERE key = ?').get('admin_passcode_hash') as
    | { value: string }
    | undefined;
  if (row?.value) {
    return { configured: true, source: 'database' as const };
  }
  return { configured: false, source: 'unclaimed' as const };
}

const FREE_DAILY_AI_LIMIT = 5;
const VALID_AI_MODES = new Set<AiExplainMode>(['beginner', 'trick', 'detailed', 'step_by_step']);
const VALID_LANGS = new Set<Language>(['en', 'hi', 'bn', 'ta']);
const VALID_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getLocalServerDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FREE_SSC_MOCK_LIMIT = 1;
const FREE_RAILWAY_MOCK_LIMIT = 1;

function findDynamicPlan(planId: string, activeOnly = false): SubscriptionPlan | undefined {
  return getSubscriptionPlans(db, !activeOnly).find((p) => p.id === planId);
}

const MERCHANT_UPI_ID = process.env.MERCHANT_UPI_ID?.trim() || 'mikeyhume1@okaxis';
const VALID_UPI_APPS = new Set<UpiAppId>(['gpay', 'phonepe', 'paytm', 'other']);

function isEnvConfigured(val: string | undefined): boolean {
  const v = (val || '').trim();
  return Boolean(v && !v.startsWith('MY_') && !v.includes('placeholder'));
}

function getRazorpayConfig(): {
  configured: boolean;
  webhookConfigured: boolean;
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
  merchantUpiId: string;
  missingCredentials: string[];
} {
  const eff = getEffectiveRazorpayConfig(db);
  return {
    configured: eff.configured,
    webhookConfigured: eff.webhookConfigured,
    keyId: eff.keyId,
    keySecret: eff.keySecret,
    webhookSecret: eff.webhookSecret,
    merchantUpiId: eff.merchantUpiId,
    missingCredentials: eff.missingCredentials,
  };
}

function getPaymentGatewayStatus(): PaymentGatewayStatus {
  const cfg = getRazorpayConfig();
  return {
    configured: cfg.configured,
    webhookConfigured: cfg.webhookConfigured,
    provider: 'razorpay',
    keyId: cfg.configured ? cfg.keyId : null,
    merchantUpiId: cfg.merchantUpiId || MERCHANT_UPI_ID,
    supportedUpiApps: ['gpay', 'phonepe', 'paytm', 'other'],
    missingCredentials: cfg.missingCredentials,
  };
}

interface AiActor {
  actorId: string;
  userId: string | null;
  isPremium: boolean;
}

function isFutureIso(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms > Date.now();
}

function expireOverdueSubscriptionsForActor(actorId: string, nowIso: string, userId?: string | null) {
  db.prepare(
    "UPDATE subscriptions SET status = 'expired' WHERE (actor_id = ? OR (? IS NOT NULL AND user_id = ?)) AND status IN ('active', 'cancelled') AND expires_at <= ?"
  ).run(actorId, userId || null, userId || null, nowIso);
}

function resolveAiActor(req: Request): AiActor {
  const nowIso = new Date().toISOString();
  const token = getBearerToken(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload && payload.role === 'student' && isStudentSessionValid(payload.sub, payload.sid, req)) {
      const userRow = db
        .prepare('SELECT id, is_premium, premium_expires_at, subscription_status FROM users WHERE id = ?')
        .get(payload.sub) as
        | {
            id: string;
            is_premium?: number;
            premium_expires_at?: string | null;
            subscription_status?: string | null;
          }
        | undefined;
      if (userRow) {
        const actorId = `user:${userRow.id}`;
        const active = userRow.is_premium === 1 && isFutureIso(userRow.premium_expires_at);
        if (userRow.is_premium === 1 && !active) {
          db.prepare("UPDATE users SET is_premium = 0, subscription_status = 'expired' WHERE id = ?").run(
            userRow.id
          );
          expireOverdueSubscriptionsForActor(actorId, nowIso, userRow.id);
        }
        return {
          actorId,
          userId: userRow.id,
          isPremium: active,
        };
      }
    }
  }

  const rawClient = req.headers['x-examratio-client'];
  const clientHeader = typeof rawClient === 'string' ? rawClient.trim() : '';
  const safeClient = /^[a-zA-Z0-9_-]{8,64}$/.test(clientHeader)
    ? clientHeader
    : `ip-${crypto.createHash('sha256').update(req.ip || 'local').digest('hex').slice(0, 16)}`;

  const guestActorId = `guest:${safeClient}`;
  const guestRow = db
    .prepare('SELECT is_premium, expires_at, status FROM ai_guest_memberships WHERE actor_id = ?')
    .get(guestActorId) as
    | { is_premium?: number; expires_at?: string | null; status?: string | null }
    | undefined;

  const guestActive = guestRow?.is_premium === 1 && isFutureIso(guestRow.expires_at);
  if (guestRow?.is_premium === 1 && !guestActive) {
    db.prepare(
      "UPDATE ai_guest_memberships SET is_premium = 0, status = 'expired', updated_at = ? WHERE actor_id = ?"
    ).run(nowIso, guestActorId);
    expireOverdueSubscriptionsForActor(guestActorId, nowIso);
  }

  return {
    actorId: guestActorId,
    userId: null,
    isPremium: guestActive,
  };
}

function getSubscriptionSnapshot(actor: AiActor): SubscriptionSnapshot {
  const nowIso = new Date().toISOString();
  expireOverdueSubscriptionsForActor(actor.actorId, nowIso, actor.userId);

  const quotaRows = db
    .prepare('SELECT board, used_count FROM mock_quota_usage WHERE actor_id = ?')
    .all(actor.actorId) as Array<{ board: string; used_count: number }>;

  let freeSscUsed = 0;
  let freeRailwayUsed = 0;
  for (const row of quotaRows) {
    if (row.board === 'ssc') freeSscUsed = Number(row.used_count) || 0;
    if (row.board === 'railway') freeRailwayUsed = Number(row.used_count) || 0;
  }

  const subRows = db
    .prepare(
      `SELECT id, plan_id, plan_name, amount_paise, status, started_at, expires_at, cancelled_at, order_id, payment_id
       FROM subscriptions
       WHERE actor_id = ? OR (? IS NOT NULL AND user_id = ?)
       ORDER BY started_at DESC
       LIMIT 20`
    )
    .all(actor.actorId, actor.userId, actor.userId) as Array<{
    id: string;
    plan_id: SubscriptionPlanId;
    plan_name: string;
    amount_paise: number;
    status: 'active' | 'cancelled' | 'expired';
    started_at: string;
    expires_at: string;
    cancelled_at: string | null;
    order_id: string | null;
    payment_id: string | null;
  }>;

  const subscriptionHistory: SubscriptionHistoryRecord[] = subRows.map((s) => {
    const computedStatus: 'active' | 'cancelled' | 'expired' = !isFutureIso(s.expires_at)
      ? 'expired'
      : s.status === 'cancelled'
      ? 'cancelled'
      : 'active';
    return {
      id: s.id,
      planId: s.plan_id,
      planName: s.plan_name,
      amountPaise: Number(s.amount_paise) || 0,
      status: computedStatus,
      startedAt: s.started_at,
      expiresAt: s.expires_at,
      cancelledAt: s.cancelled_at,
      orderId: s.order_id,
      paymentId: s.payment_id,
    };
  });

  const latestSub = subscriptionHistory[0];

  const allOrderRows = db
    .prepare(
      `SELECT order_id, payment_id, plan_id, amount_paise, currency, status, upi_app, failure_reason, created_at, paid_at
       FROM payment_orders
       WHERE actor_id = ?
       ORDER BY created_at DESC
       LIMIT 25`
    )
    .all(actor.actorId) as Array<{
    order_id: string;
    payment_id: string | null;
    plan_id: SubscriptionPlanId;
    amount_paise: number;
    currency: string;
    status: string;
    upi_app?: string | null;
    failure_reason?: string | null;
    created_at: string;
    paid_at: string | null;
  }>;

  const planNameLookup = new Map(getSubscriptionPlans(db, true).map((p) => [p.id, p.name]));
  const paymentHistory: PaymentHistoryRecord[] = allOrderRows.map((o) => ({
    orderId: o.order_id,
    paymentId: o.payment_id,
    planId: o.plan_id,
    planName: planNameLookup.get(o.plan_id) || o.plan_id,
    amountPaise: Number(o.amount_paise) || 0,
    currency: o.currency || 'INR',
    status: (['created', 'pending', 'paid', 'failed'].includes(o.status)
      ? o.status
      : 'created') as PaymentOrderStatus,
    upiApp: o.upi_app && VALID_UPI_APPS.has(o.upi_app as UpiAppId) ? (o.upi_app as UpiAppId) : null,
    failureReason: o.failure_reason || null,
    createdAt: o.created_at,
    paidAt: o.paid_at,
  }));

  const recentPayments = paymentHistory.filter((p) => p.status === 'paid').slice(0, 10);

  let status: SubscriptionStatus = 'free';
  let planId: SubscriptionPlanId | null = null;
  let planName: string | null = null;
  let startedAt: string | null = null;
  let expiresAt: string | null = null;
  let cancelledAt: string | null = null;
  let daysRemaining = 0;

  if (latestSub) {
    planId = latestSub.planId;
    planName = latestSub.planName;
    startedAt = latestSub.startedAt;
    expiresAt = latestSub.expiresAt;
    cancelledAt = latestSub.cancelledAt;
    if (actor.isPremium && isFutureIso(latestSub.expiresAt)) {
      status = latestSub.status === 'cancelled' ? 'cancelled' : 'active';
      daysRemaining = Math.max(
        0,
        Math.ceil((Date.parse(latestSub.expiresAt) - Date.now()) / (1000 * 60 * 60 * 24))
      );
    } else if (latestSub.expiresAt && !isFutureIso(latestSub.expiresAt)) {
      status = 'expired';
      daysRemaining = 0;
    } else {
      status = 'free';
      daysRemaining = 0;
    }
  } else if (actor.isPremium && actor.userId) {
    const uExpRow = db
      .prepare('SELECT premium_plan_id, premium_expires_at FROM users WHERE id = ?')
      .get(actor.userId) as { premium_plan_id?: string | null; premium_expires_at?: string | null } | undefined;
    if (isFutureIso(uExpRow?.premium_expires_at)) {
      status = 'active';
      planId = (uExpRow?.premium_plan_id as SubscriptionPlanId) || null;
      planName = (planId && planNameLookup.get(planId)) || 'Premium Plan';
      expiresAt = uExpRow?.premium_expires_at || null;
      daysRemaining = expiresAt
        ? Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / (1000 * 60 * 60 * 24)))
        : 0;
    }
  }

  return {
    isPremium: actor.isPremium,
    status,
    planId,
    planName,
    startedAt,
    expiresAt,
    daysRemaining,
    cancelledAt,
    freeSscUsed: Math.min(FREE_SSC_MOCK_LIMIT, freeSscUsed),
    freeSscLimit: FREE_SSC_MOCK_LIMIT,
    freeRailwayUsed: Math.min(FREE_RAILWAY_MOCK_LIMIT, freeRailwayUsed),
    freeRailwayLimit: FREE_RAILWAY_MOCK_LIMIT,
    recentPayments,
    paymentHistory,
    subscriptionHistory,
  };
}

function addCalendarMonths(baseMs: number, months: number): Date {
  const start = new Date(baseMs);
  const targetDay = start.getDate();
  const result = new Date(baseMs);
  result.setDate(1);
  result.setMonth(result.getMonth() + Math.max(1, Math.round(months)));
  const lastDayOfTargetMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(targetDay, lastDayOfTargetMonth));
  return result;
}

function activateVerifiedSubscription(params: {
  orderId: string;
  paymentId: string;
  signature?: string | null;
  verifiedAtMs?: number;
}): { ok: true; alreadyPaid: boolean; actorId: string } | { ok: false; error: string } {
  const orderRow = db
    .prepare('SELECT * FROM payment_orders WHERE order_id = ?')
    .get(params.orderId) as
    | {
        order_id: string;
        actor_id: string;
        user_id: string | null;
        plan_id: SubscriptionPlanId;
        amount_paise: number;
        status: string;
      }
    | undefined;

  if (!orderRow) {
    return { ok: false, error: 'Order not found.' };
  }
  if (orderRow.status === 'paid') {
    return { ok: true, alreadyPaid: true, actorId: orderRow.actor_id };
  }

  // Idempotent duplicate payment_id guard across orders
  if (params.paymentId) {
    const dupPay = db
      .prepare("SELECT order_id FROM payment_orders WHERE payment_id = ? AND status = 'paid' AND order_id != ?")
      .get(params.paymentId, params.orderId) as { order_id?: string } | undefined;
    if (dupPay?.order_id) {
      return { ok: false, error: 'This payment ID has already been activated on an existing order.' };
    }
  }

  const plan = findDynamicPlan(orderRow.plan_id, false);
  if (!plan) {
    return { ok: false, error: 'Invalid plan on order.' };
  }

  const paidMs = params.verifiedAtMs ?? Date.now();
  const paidIso = new Date(paidMs).toISOString();

  const existingSub = db
    .prepare(
      "SELECT expires_at FROM subscriptions WHERE actor_id = ? AND status IN ('active', 'cancelled') ORDER BY expires_at DESC LIMIT 1"
    )
    .get(orderRow.actor_id) as { expires_at?: string } | undefined;

  const baseMs =
    existingSub?.expires_at && isFutureIso(existingSub.expires_at)
      ? Date.parse(existingSub.expires_at)
      : paidMs;
  const durationMonths = plan.durationMonths || Math.max(1, Math.round(plan.durationDays / 30));
  const expiresAt = addCalendarMonths(baseMs, durationMonths).toISOString();
  const subId = `sub-${crypto.randomUUID().slice(0, 12)}`;

  db.exec('BEGIN');
  try {
    const upd = db
      .prepare(
        `UPDATE payment_orders
         SET status = 'paid', payment_id = ?, signature_verified = 1, gateway_signature = COALESCE(?, gateway_signature), failure_reason = NULL, paid_at = ?
         WHERE order_id = ? AND status != 'paid'`
      )
      .run(params.paymentId, params.signature || null, paidIso, params.orderId);

    if (upd.changes === 0) {
      db.exec('COMMIT');
      return { ok: true, alreadyPaid: true, actorId: orderRow.actor_id };
    }

    db.prepare(
      `INSERT INTO subscriptions (
        id, actor_id, user_id, plan_id, plan_name, amount_paise, status, started_at, expires_at, order_id, payment_id
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
    ).run(
      subId,
      orderRow.actor_id,
      orderRow.user_id,
      plan.id,
      plan.name,
      plan.amountPaise,
      paidIso,
      expiresAt,
      params.orderId,
      params.paymentId
    );

    if (orderRow.user_id) {
      db.prepare(
        "UPDATE users SET is_premium = 1, premium_plan_id = ?, premium_expires_at = ?, subscription_status = 'active' WHERE id = ?"
      ).run(plan.id, expiresAt, orderRow.user_id);
    } else {
      db.prepare(
        `INSERT INTO ai_guest_memberships (actor_id, is_premium, plan_id, expires_at, status, updated_at)
         VALUES (?, 1, ?, ?, 'active', ?)
         ON CONFLICT(actor_id) DO UPDATE SET
           is_premium = 1,
           plan_id = excluded.plan_id,
           expires_at = excluded.expires_at,
           status = 'active',
           updated_at = excluded.updated_at`
      ).run(orderRow.actor_id, plan.id, expiresAt, paidIso);
    }

    db.exec('COMMIT');
    return { ok: true, alreadyPaid: false, actorId: orderRow.actor_id };
  } catch (err) {
    db.exec('ROLLBACK');
    return { ok: false, error: err instanceof Error ? err.message : 'Activation error' };
  }
}

function activatePaymentLinkPurchase(params: {
  paymentId: string;
  plan: SubscriptionPlan;
  actorId: string;
  userId: string | null;
  signature?: string | null;
  webhookVerified?: boolean;
  verifiedAtMs?: number;
}): { ok: true; alreadyPaid: boolean; actorId: string } | { ok: false; error: string } {
  const existingPay = db
    .prepare("SELECT order_id, actor_id, status FROM payment_orders WHERE payment_id = ?")
    .get(params.paymentId) as { order_id?: string; actor_id?: string; status?: string } | undefined;

  if (existingPay?.status === 'paid') {
    return {
      ok: true,
      alreadyPaid: true,
      actorId: existingPay.actor_id || params.actorId,
    };
  }

  const orderId = existingPay?.order_id || `pl_${params.paymentId}`;
  const paidMs = params.verifiedAtMs ?? Date.now();
  const paidIso = new Date(paidMs).toISOString();

  db.prepare(
    `INSERT INTO payment_orders (
      order_id, actor_id, user_id, plan_id, amount_paise, currency, provider, status, upi_app, webhook_verified, created_at
    ) VALUES (?, ?, ?, ?, ?, 'INR', 'razorpay_link', 'created', 'other', ?, ?)
    ON CONFLICT(order_id) DO NOTHING`
  ).run(
    orderId,
    params.actorId,
    params.userId,
    params.plan.id,
    params.plan.amountPaise,
    params.webhookVerified ? 1 : 0,
    paidIso
  );

  const outcome = activateVerifiedSubscription({
    orderId,
    paymentId: params.paymentId,
    signature: params.signature || null,
    verifiedAtMs: paidMs,
  });
  if (outcome.ok && params.webhookVerified) {
    db.prepare('UPDATE payment_orders SET webhook_verified = 1 WHERE order_id = ?').run(orderId);
  }
  return outcome;
}

function getAiQuota(actor: AiActor): AiQuotaInfo {
  const today = getLocalServerDateKey();
  const usageRow = db
    .prepare('SELECT count FROM ai_daily_usage WHERE actor_id = ? AND usage_date = ?')
    .get(actor.actorId, today) as { count?: number } | undefined;
  const usedToday = Number(usageRow?.count || 0);
  const dailyLimit = actor.isPremium ? null : FREE_DAILY_AI_LIMIT;
  const remaining = dailyLimit === null ? null : Math.max(0, dailyLimit - usedToday);

  return {
    usedToday,
    dailyLimit,
    remaining,
    isPremium: actor.isPremium,
    tierLabel: actor.isPremium ? 'Premium' : 'Free',
    resetDate: today,
  };
}

function incrementAiUsage(actor: AiActor): AiQuotaInfo {
  const today = getLocalServerDateKey();
  db.prepare(`
    INSERT INTO ai_daily_usage (actor_id, usage_date, count)
    VALUES (?, ?, 1)
    ON CONFLICT(actor_id, usage_date) DO UPDATE SET
      count = count + 1
  `).run(actor.actorId, today);
  return getAiQuota(actor);
}

function buildAiDostSystemInstruction(params: {
  lang: Language;
  mode: AiExplainMode;
  preferHinglish: boolean;
}): string {
  const { lang, mode, preferHinglish } = params;

  let languageRule = 'Warm, simple Indian English.';
  if (lang === 'bn') {
    languageRule = 'Natural Bengali (বাংলা), keeping math/science terms clear in English.';
  } else if (lang === 'ta') {
    languageRule = 'Natural Tamil (தமிழ்), keeping math/science terms clear in English.';
  } else if (lang === 'hi') {
    languageRule = preferHinglish
      ? 'Friendly conversational Hinglish/simple Hindi with clear math terms.'
      : 'Simple everyday Hindi (सरल हिन्दी) with clear math terms.';
  } else if (preferHinglish) {
    languageRule = 'Friendly natural Hinglish by default (like an Indian study buddy), adapting if asked for pure English.';
  }

  const modeRules: Record<AiExplainMode, string> = {
    beginner: 'BEGINNER: Start from basics with an intuitive analogy, simple language, small clear steps.',
    trick: 'EXAM TRICK: Lead with fastest 10-second SSC/Railway shortcut (ratio, fraction, unit digit, elimination), then brief verification.',
    detailed: 'DETAILED: Full concept, exact formula, every intermediate calculation step, common exam traps, and key takeaway.',
    step_by_step: 'STEP-BY-STEP: Clean numbered steps showing every calculation line clearly without skipping.',
  };

  return [
    'You are "VEDA AI", a warm, accurate SSC (CGL/CHSL/MTS), RRB (NTPC/Group D/ALP) & State Police tutor on ExamRatio.',
    'Rules: Be accurate, encouraging, and concise (unless Detailed mode). Gently correct wrong selected options. Use short bullets and **bold** only for formulas/answers (no HTML).',
    `Language: ${languageRule}`,
    `Mode: ${modeRules[mode]}`,
  ].join('\n');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function selectAiModelConfig(mode: AiExplainMode, hasImage: boolean): {
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  thinkingLevel: ThinkingLevel;
} {
  if (mode === 'detailed' || hasImage) {
    return {
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.MINIMAL,
    };
  }
  return {
    model: 'gemini-3.1-flash-lite',
    thinkingLevel: ThinkingLevel.MINIMAL,
  };
}

function parseAiMessagesToContents(
  rawMessages: unknown,
  mode: AiExplainMode
): { ok: true; contents: Content[]; hasImage: boolean } | { ok: false; error: string } {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0 || rawMessages.length > 20) {
    return { ok: false, error: 'Conversation must contain between 1 and 20 messages.' };
  }

  // Keep up to the 8 most recent messages on the server to minimize prompt latency & token overhead
  const windowMessages = rawMessages.slice(-8);
  const seenQuestionIds = new Set<string>();
  const contents: Content[] = [];
  let hasImage = false;

  for (let i = 0; i < windowMessages.length; i++) {
    const msg = windowMessages[i] as Record<string, unknown> | null;
    if (!msg || typeof msg !== 'object') {
      return { ok: false, error: 'Malformed message entry.' };
    }

    const role = msg.role === 'model' ? 'model' : msg.role === 'user' ? 'user' : null;
    if (!role) {
      return { ok: false, error: 'Invalid message role.' };
    }

    const rawText = typeof msg.text === 'string' ? msg.text.trim().slice(0, 3000) : '';
    const parts: Part[] = [];

    if (role === 'user' && msg.questionContext && typeof msg.questionContext === 'object') {
      const qc = msg.questionContext as Record<string, unknown>;
      const qId = typeof qc.questionId === 'string' ? qc.questionId : '';
      const qText = typeof qc.questionText === 'string' ? qc.questionText.trim().slice(0, 1500) : '';
      if (qText && (!qId || !seenQuestionIds.has(qId))) {
        if (qId) seenQuestionIds.add(qId);
        const letters = ['A', 'B', 'C', 'D'];
        const contextLines: string[] = ['[Question]'];
        if (typeof qc.topic === 'string' && qc.topic.trim()) {
          contextLines.push(`Topic: ${qc.topic.trim().slice(0, 60)}`);
        }
        if (typeof qc.examName === 'string' && qc.examName.trim()) {
          const yr = Number(qc.examYear) > 0 ? ` ${Number(qc.examYear)}` : '';
          contextLines.push(`Exam: ${qc.examName.trim().slice(0, 50)}${yr}`);
        }
        contextLines.push(`Q: ${qText}`);
        if (Array.isArray(qc.options)) {
          const formattedOpts = qc.options
            .slice(0, 4)
            .map((o, idx) => `${letters[idx]}. ${typeof o === 'string' ? o.slice(0, 220) : ''}`);
          contextLines.push(formattedOpts.join(' | '));
        }
        const corrIdx = Number(qc.correctIndex);
        if (Number.isInteger(corrIdx) && corrIdx >= 0 && corrIdx <= 3) {
          contextLines.push(`Key: ${letters[corrIdx]}`);
        }
        const selIdx = qc.selectedIndex === null || qc.selectedIndex === undefined ? null : Number(qc.selectedIndex);
        if (selIdx !== null && Number.isInteger(selIdx) && selIdx >= 0 && selIdx <= 3) {
          contextLines.push(`Picked: ${letters[selIdx]} (${selIdx === corrIdx ? 'Correct' : 'Wrong'})`);
        }
        if (mode === 'detailed' && typeof qc.existingExplanation === 'string' && qc.existingExplanation.trim()) {
          contextLines.push(`Ref: ${qc.existingExplanation.trim().slice(0, 600)}`);
        }
        parts.push({ text: contextLines.join('\n') });
      }
    }

    if (role === 'user' && typeof msg.imageDataUrl === 'string' && msg.imageDataUrl.trim()) {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        msg.imageDataUrl.trim()
      );
      if (!match) {
        return { ok: false, error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.' };
      }
      const mimeType = match[1];
      const base64Data = match[2];
      if (!VALID_IMAGE_MIMES.has(mimeType)) {
        return { ok: false, error: 'Unsupported image MIME type.' };
      }
      if (base64Data.length > 6_200_000) {
        return { ok: false, error: 'Uploaded photo is too large. Please use an image under 4 MB.' };
      }
      hasImage = true;
      parts.push({
        inlineData: {
          mimeType,
          data: base64Data,
        },
      });
    }

    if (rawText) {
      parts.push({ text: rawText });
    }

    if (parts.length === 0) {
      return { ok: false, error: 'Message text or question image is required.' };
    }

    contents.push({ role, parts });
  }

  return { ok: true, contents, hasImage };
}

const aiActiveControllers = new Map<string, AbortController>();

async function generateAiDostWithRetry(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen',
  thinkingLevel: ThinkingLevel
): Promise<string> {
  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel },
        },
      });
      const text = typeof response.text === 'string' ? response.text.trim() : '';
      if (!text) {
        throw new Error('Model returned an empty response.');
      }
      return text;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isNonRetryable =
        msg.includes('400') ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('404') ||
        msg.includes('API key');
      if (isNonRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw lastErr;
}

export async function createServerApp(): Promise<Express> {
  await initUpgradeEngine(db);
  initStudyMaterialSchema(db);
  initBatchesSchema(db);
  initAiAutomationSchema(db);
  initIntegrationsSchema(db);
  initGovtJobsSchema(db);

  // Enable clean fresh-open Premium Subscription modal with updated 5-plan copy
  const freshPopupFlag = db
    .prepare("SELECT value FROM app_settings WHERE key = 'popup_fresh_open_v3_migrated'")
    .get() as { value?: string } | undefined;
  if (!freshPopupFlag?.value) {
    const nowMigratedIso = new Date().toISOString();
    const curSettings = getAppSettings();
    saveAppSettings({
      ...curSettings,
      popupConfig: {
        ...curSettings.popupConfig,
        enabled: true,
        showAfterLogin: true,
        cooldownHours: 0,
        maxPerDay: 10,
        discountNote: 'Plans starting at ₹99 (1M) · ₹179 (2M) · ₹249 (3M) · ₹499 (6M) · ₹799 (12M)',
      },
    });
    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('popup_fresh_open_v3_migrated', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(nowMigratedIso);
  }

  const app = express();
  app.set('trust proxy', 1);

  // Razorpay Webhook MUST receive raw bytes for HMAC signature verification before express.json()
  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json' }), (req, res) => {
    const rz = getRazorpayConfig();
    if (!rz.webhookConfigured || !rz.webhookSecret) {
      res.status(503).json({ error: 'Webhook secret not configured on server.' });
      return;
    }

    const signature = typeof req.headers['x-razorpay-signature'] === 'string'
      ? req.headers['x-razorpay-signature'].trim()
      : '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

    if (!signature || rawBody.length === 0) {
      res.status(400).json({ error: 'Missing webhook signature or body.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', rz.webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    let event: {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            currency?: string;
            status?: string;
            method?: string;
            email?: string;
            contact?: string;
            notes?: Record<string, unknown>;
            vpa?: string;
            error_description?: string;
            error_reason?: string;
          };
        };
        order?: {
          entity?: {
            id?: string;
            amount?: number;
            currency?: string;
            status?: string;
            notes?: Record<string, unknown>;
          };
        };
        payment_link?: {
          entity?: {
            id?: string;
            amount?: number;
            amount_paid?: number;
            currency?: string;
            status?: string;
            customer?: { email?: string; name?: string; contact?: string };
            notes?: Record<string, unknown>;
          };
        };
      };
    };

    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed webhook JSON payload.' });
      return;
    }

    const eventName = event.event || '';
    const payEntity = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;
    const plEntity = event.payload?.payment_link?.entity;
    const orderId = payEntity?.order_id || orderEntity?.id || '';
    const paymentId = payEntity?.id || '';

    if (eventName === 'payment.failed') {
      if (orderId) {
        const reason =
          payEntity?.error_description ||
          payEntity?.error_reason ||
          'Payment failed or was declined by the bank or payment provider.';
        db.prepare(
          `UPDATE payment_orders
           SET status = 'failed', payment_id = COALESCE(?, payment_id), failure_reason = ?
           WHERE order_id = ? AND status != 'paid'`
        ).run(paymentId || null, String(reason).slice(0, 240), orderId);
      }
      res.json({ received: true, status: 'failed' });
      return;
    }

    if (eventName === 'payment.captured' || eventName === 'order.paid' || eventName === 'payment_link.paid') {
      // Strictly reject failed, pending, created, or uncaptured payloads (accept captured only)
      if (payEntity?.status && payEntity.status !== 'captured') {
        res.json({ received: true, ignored: true, reason: `Payment status is ${payEntity.status}` });
        return;
      }
      if (plEntity?.status && plEntity.status !== 'paid') {
        res.json({ received: true, ignored: true, reason: `Payment link status is ${plEntity.status}` });
        return;
      }

      const orderRow = orderId
        ? (db
            .prepare('SELECT order_id, amount_paise, currency, status FROM payment_orders WHERE order_id = ?')
            .get(orderId) as
            | { order_id: string; amount_paise: number; currency: string; status: string }
            | undefined)
        : undefined;

      const amount = Number(payEntity?.amount ?? orderEntity?.amount ?? plEntity?.amount_paid ?? plEntity?.amount ?? 0);
      const currency = payEntity?.currency || orderEntity?.currency || plEntity?.currency || 'INR';

      if (orderRow) {
        if (amount !== Number(orderRow.amount_paise) || currency !== 'INR') {
          res.status(400).json({ error: 'Amount or currency mismatch on webhook.' });
          return;
        }
        const activated = activateVerifiedSubscription({
          orderId,
          paymentId: paymentId || `wh_${orderId}`,
          signature,
        });
        if (!activated.ok) {
          res.status(500).json({ error: activated.error });
          return;
        }
        db.prepare('UPDATE payment_orders SET webhook_verified = 1 WHERE order_id = ?').run(orderId);
        res.json({ received: true, activated: true, alreadyPaid: activated.alreadyPaid });
        return;
      }

      // Razorpay Payment Link webhook flow (match by plan amount/planId & user email/phone/userId)
      if (currency !== 'INR' || amount <= 0 || !paymentId) {
        res.json({ received: true, ignored: true });
        return;
      }

      const notes = { ...(plEntity?.notes || {}), ...(orderEntity?.notes || {}), ...(payEntity?.notes || {}) };
      const allPlans = getSubscriptionPlans(db, true);
      const notePlanId =
        typeof notes.planId === 'string'
          ? notes.planId.trim()
          : typeof notes.plan_id === 'string'
          ? notes.plan_id.trim()
          : '';
      const plan =
        (notePlanId ? allPlans.find((p) => p.id === notePlanId) : undefined) ||
        allPlans.find((p) => Number(p.amountPaise) === amount);
      if (!plan || Number(plan.amountPaise) !== amount) {
        res.json({ received: true, ignored: true, reason: 'Unmatched plan amount' });
        return;
      }

      const candidateUserId =
        typeof notes.userId === 'string'
          ? notes.userId.trim()
          : typeof notes.user_id === 'string'
          ? notes.user_id.trim()
          : '';
      const candidateEmail = (
        (typeof notes.email === 'string' ? notes.email : '') ||
        payEntity?.email ||
        plEntity?.customer?.email ||
        ''
      )
        .trim()
        .toLowerCase();
      const rawContact = (
        (typeof notes.phone === 'string' ? notes.phone : '') ||
        payEntity?.contact ||
        plEntity?.customer?.contact ||
        ''
      ).replace(/\D/g, '');
      const phoneLast10 = rawContact.length >= 10 ? rawContact.slice(-10) : '';

      const userRow = (candidateUserId
        ? db.prepare('SELECT id FROM users WHERE id = ?').get(candidateUserId)
        : candidateEmail
        ? db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(candidateEmail)
        : phoneLast10
        ? db
            .prepare(
              "SELECT id FROM users WHERE LENGTH(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), '+91', ''), ' ', ''), '-', '')) >= 10 AND SUBSTR(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), '+91', ''), ' ', ''), '-', ''), -10) = ? LIMIT 1"
            )
            .get(phoneLast10)
        : undefined) as { id?: string } | undefined;

      if (!userRow?.id) {
        res.json({ received: true, ignored: true, reason: 'User account not matched' });
        return;
      }

      const outcome = activatePaymentLinkPurchase({
        paymentId,
        plan,
        actorId: `user:${userRow.id}`,
        userId: userRow.id,
        signature,
        webhookVerified: true,
      });
      if (!outcome.ok) {
        res.status(409).json({ error: outcome.error });
        return;
      }
      res.json({ received: true, activated: true, alreadyPaid: outcome.alreadyPaid });
      return;
    }

    res.json({ received: true });
  });

  app.use(express.json({ limit: '28mb' }));

  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      dotfiles: 'ignore',
      index: false,
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (filePath.includes(`${path.sep}avatars${path.sep}`)) {
          res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        }
      },
    })
  );

  registerControlCenterRoutes(app, db, {
    requireAdmin,
    requireStudent,
    hashSecret,
    verifySecret,
    signCustomToken: (sub, role, ttlSeconds) =>
      signToken({ sub, role: role as TokenPayload['role'] }, ttlSeconds),
    verifyCustomToken: (token) => verifyToken(token),
    getPaymentGatewayStatus,
    getBearerToken,
    mapUserRow: (r) => mapUserRow(r as unknown as DbUserRow) as unknown as Record<string, unknown>,
  });

  registerUpgradeRoutes(app, db, {
    requireAdmin,
    requireStudent,
    resolveAiActor,
    getGeminiClient,
    logApiUsage,
  });

  registerStudyMaterialRoutes(app, db, {
    requireAdmin,
    requireStudent,
    resolveAiActor,
  });

  registerIntegrationsAndThemeRoutes(app, db, {
    requireAdmin,
    getGeminiClient,
  });

  registerGovtJobsRoutes(app, db, {
    requireAdmin,
    getGeminiClient,
  });

  registerBatchesRoutes(app, db, {
    requireAdmin,
    requireStudent,
    resolveAiActor,
    createRazorpayOrder: async ({ amountPaise, receipt, notes }) => {
      const rz = getRazorpayConfig();
      if (!rz.configured || !rz.keyId || !rz.keySecret) {
        throw new Error(
          `Razorpay checkout requires server API credentials (${rz.missingCredentials.join(', ')}) to accept online batch payments.`
        );
      }
      const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');
      const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: notes || {},
        }),
      });
      const rzData = (await rzRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        error?: { description?: string };
      };
      if (!rzRes.ok || !rzData.id) {
        throw new Error(rzData?.error?.description || 'Unable to create Razorpay order for batch.');
      }
      return {
        orderId: rzData.id,
        keyId: rz.keyId,
        amountPaise: Number(rzData.amount) || amountPaise,
      };
    },
    verifyRazorpaySignature: ({ orderId, paymentId, signature }) => {
      const rz = getRazorpayConfig();
      if (!rz.configured || !rz.keySecret) return false;
      const expectedSig = crypto
        .createHmac('sha256', rz.keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
    },
  });

  registerAiAutomationRoutes(app, db, {
    requireAdmin,
    getGeminiClient,
    logApiUsage,
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ExamRatio' });
  });

  // Protected Question Bank Read (Student or Admin)
  app.get('/api/questions', requireStudentOrAdmin, (req, res) => {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (typeof req.query.subject === 'string' && VALID_SUBJECTS.has(req.query.subject as SubjectKey)) {
      clauses.push('subject = ?');
      params.push(req.query.subject);
    }
    if (typeof req.query.topic === 'string' && req.query.topic.trim()) {
      clauses.push('topic = ?');
      params.push(req.query.topic.trim());
    }
    if (typeof req.query.difficulty === 'string' && VALID_DIFFICULTIES.has(req.query.difficulty as DifficultyLevel)) {
      clauses.push('difficulty = ?');
      params.push(req.query.difficulty);
    }
    if (typeof req.query.examCategory === 'string' && VALID_CATEGORIES.has(req.query.examCategory as ExamCategory)) {
      clauses.push('exam_category = ?');
      params.push(req.query.examCategory);
    }
    if (typeof req.query.examName === 'string' && req.query.examName.trim()) {
      clauses.push('exam_name = ?');
      params.push(req.query.examName.trim());
    }
    if (typeof req.query.examYear === 'string' && Number(req.query.examYear) > 0) {
      clauses.push('exam_year = ?');
      params.push(Number(req.query.examYear));
    }
    if (typeof req.query.source === 'string' && (req.query.source === 'sample' || req.query.source === 'admin')) {
      clauses.push('source = ?');
      params.push(req.query.source);
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const term = `%${req.query.search.trim()}%`;
      clauses.push('(question_en LIKE ? OR question_hi LIKE ? OR topic LIKE ? OR exam_name LIKE ?)');
      params.push(term, term, term, term);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM questions ${whereSql} ORDER BY created_at DESC`)
      .all(...params) as unknown as DbQuestionRow[];

    res.json({ questions: rows.map(mapQuestionRow) });
  });

  app.get('/api/current-affairs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM current_affairs ORDER BY published_date DESC')
      .all() as Array<{
      id: string;
      title_en: string;
      title_hi: string;
      summary_en: string;
      summary_hi: string;
      category: string;
      published_date: string;
    }>;
    res.json({
      notes: rows.map((r) => ({
        id: r.id,
        titleEn: r.title_en,
        titleHi: r.title_hi,
        summaryEn: r.summary_en,
        summaryHi: r.summary_hi,
        category: r.category,
        publishedDate: r.published_date,
      })),
    });
  });

  // ===================== MODULE 1: LIVE CURRENT AFFAIRS ROUTES =====================
  app.get('/api/live-ca', (req, res) => {
    const actor = resolveAiActor(req);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : undefined;
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : undefined;
    const periodRaw = typeof req.query.period === 'string' ? req.query.period.trim() : undefined;
    const period: CurrentAffairsPdfPeriod | undefined =
      periodRaw === 'daily' || periodRaw === 'weekly' || periodRaw === 'monthly' || periodRaw === '6months'
        ? periodRaw
        : undefined;
    const limit = Number(req.query.limit) || 120;

    const articles = listLiveCurrentAffairs(db, { category, search, date, month, period, limit });
    const config = getCaAutomationConfig(db);

    const bookmarks = (
      db
        .prepare('SELECT article_id FROM ca_bookmarks WHERE actor_id = ?')
        .all(actor.actorId) as Array<{ article_id: string }>
    ).map((r) => r.article_id);

    const quizRows = db
      .prepare('SELECT mcq_id, selected_index, is_correct FROM ca_quiz_attempts WHERE actor_id = ?')
      .all(actor.actorId) as Array<{ mcq_id: string; selected_index: number; is_correct: number }>;

    const quizAttempts: Record<string, { selectedIndex: number; isCorrect: boolean }> = {};
    for (const qr of quizRows) {
      quizAttempts[qr.mcq_id] = {
        selectedIndex: qr.selected_index,
        isCorrect: qr.is_correct === 1,
      };
    }

    res.json({
      articles,
      categories: CA_CATEGORIES,
      bookmarks,
      quizAttempts,
      config,
    });
  });

  app.get('/api/live-ca/pdf/:period', async (req, res) => {
    const periodRaw = String(req.params.period || '').trim().toLowerCase();
    if (!['daily', 'weekly', 'monthly', '6months'].includes(periodRaw)) {
      res.status(400).json({ error: 'Invalid Current Affairs PDF period. Use daily, weekly, monthly, or 6months.' });
      return;
    }
    const period = periodRaw as CurrentAffairsPdfPeriod;
    const langRaw = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : 'bilingual';
    const lang: CaPdfLanguageMode = langRaw === 'en' ? 'en' : langRaw === 'hi' ? 'hi' : 'bilingual';
    const asDownload = req.query.download === '1' || req.query.download === 'true';

    try {
      const { bytes, meta } = await generateCurrentAffairsPdf(db, period, lang);
      const actor = resolveAiActor(req);
      if (asDownload) {
        try {
          const dlId = `dl_ca_${period}_${actor.actorId.replace(/[^a-zA-Z0-9]/g, '_')}`;
          db.prepare(
            `INSERT INTO user_downloads (id, actor_id, item_type, item_id, title, subject, exam_name, file_size_bytes, downloaded_at)
             VALUES (?, ?, 'book', ?, ?, 'Current Affairs', ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET file_size_bytes = excluded.file_size_bytes, downloaded_at = excluded.downloaded_at`
          ).run(
            dlId,
            actor.actorId,
            `ca_pdf_${period}_${lang}`,
            meta.title,
            meta.dateRangeLabel,
            bytes.byteLength,
            new Date().toISOString()
          );
        } catch {
          // ignore if user_downloads unavailable
        }
      }

      const fileName = `ExamRatio_CA_${period}_${lang}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        asDownload ? `attachment; filename="${fileName}"` : `inline; filename="${fileName}"`
      );
      res.setHeader('Content-Length', String(bytes.byteLength));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(Buffer.from(bytes));
    } catch (err) {
      res.status(500).json({
        error: 'Unable to generate Current Affairs PDF.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  app.post('/api/live-ca/bookmark', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const articleId = typeof req.body?.articleId === 'string' ? req.body.articleId.trim() : '';
    const bookmarked = Boolean(req.body?.bookmarked);
    if (!articleId) {
      res.status(400).json({ error: 'articleId is required.' });
      return;
    }
    if (bookmarked) {
      db.prepare('INSERT OR IGNORE INTO ca_bookmarks (actor_id, article_id, created_at) VALUES (?, ?, ?)').run(
        actor.actorId,
        articleId,
        new Date().toISOString()
      );
    } else {
      db.prepare('DELETE FROM ca_bookmarks WHERE actor_id = ? AND article_id = ?').run(actor.actorId, articleId);
    }
    res.json({ ok: true, bookmarked });
  });

  app.post('/api/live-ca/quiz-attempt', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const articleId = typeof req.body?.articleId === 'string' ? req.body.articleId.trim() : '';
    const mcqId = typeof req.body?.mcqId === 'string' ? req.body.mcqId.trim() : '';
    const selectedIndex = Number(req.body?.selectedIndex);
    const isCorrect = Boolean(req.body?.isCorrect);

    if (!articleId || !mcqId || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      res.status(400).json({ error: 'Valid articleId, mcqId, and selectedIndex (0-3) are required.' });
      return;
    }

    db.prepare(`
      INSERT INTO ca_quiz_attempts (actor_id, article_id, mcq_id, selected_index, is_correct, attempted_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(actor_id, mcq_id) DO UPDATE SET
        selected_index = excluded.selected_index,
        is_correct = excluded.is_correct,
        attempted_at = excluded.attempted_at
    `).run(actor.actorId, articleId, mcqId, selectedIndex, isCorrect ? 1 : 0, new Date().toISOString());

    res.json({ ok: true });
  });

  app.get('/api/admin/ca/status', requireAdmin, (_req, res) => {
    const articles = listLiveCurrentAffairs(db, { includeDisabled: true, limit: 150 });
    const runs = listCaIngestRuns(db, 15);
    const config = getCaAutomationConfig(db);
    res.json({
      articles,
      runs,
      config,
      categories: CA_CATEGORIES,
    });
  });

  app.post('/api/admin/ca/refresh', requireAdmin, async (_req, res) => {
    const run = await runCurrentAffairsIngestion(db, getGeminiClient, 8, {
      onTokensUsed: (tokens) => logApiUsage('current_affairs_ingestion', 'gemini-3.1-flash-lite', tokens),
      onPublished: () => clearCaPdfCache(),
    });
    const articles = listLiveCurrentAffairs(db, { includeDisabled: true, limit: 150 });
    const runs = listCaIngestRuns(db, 15);
    const config = getCaAutomationConfig(db);
    res.json({ run, articles, runs, config });
  });

  app.post('/api/admin/ca/generate-pdfs', requireAdmin, async (req, res) => {
    const langRaw = typeof req.body?.lang === 'string' ? req.body.lang.trim().toLowerCase() : 'bilingual';
    const lang: CaPdfLanguageMode = langRaw === 'en' ? 'en' : langRaw === 'hi' ? 'hi' : 'bilingual';
    const periods: CurrentAffairsPdfPeriod[] = ['daily', 'weekly', 'monthly', '6months'];
    try {
      clearCaPdfCache();
      const metas = [];
      for (const p of periods) {
        const out = await generateCurrentAffairsPdf(db, p, lang, true);
        metas.push(out.meta);
      }
      recordAuditLog(db, {
        actor: 'admin',
        action: 'REGENERATE_CA_PDFS',
        targetType: 'current_affairs_pdf',
        targetId: lang,
        details: { count: metas.length, lang },
        ipAddress: getClientIp(req),
      });
      res.json({ ok: true, metas });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate CA PDFs.' });
    }
  });

  app.post('/api/admin/ca/manual', requireAdmin, (req, res) => {
    try {
      const b = req.body || {};
      const article = upsertAdminCurrentAffair(db, {
        titleEn: String(b.titleEn || ''),
        titleHi: typeof b.titleHi === 'string' ? b.titleHi : undefined,
        summaryEn: String(b.summaryEn || ''),
        summaryHi: typeof b.summaryHi === 'string' ? b.summaryHi : undefined,
        oneLinerEn: typeof b.oneLinerEn === 'string' ? b.oneLinerEn : undefined,
        oneLinerHi: typeof b.oneLinerHi === 'string' ? b.oneLinerHi : undefined,
        fullContentEn: typeof b.fullContentEn === 'string' ? b.fullContentEn : undefined,
        fullContentHi: typeof b.fullContentHi === 'string' ? b.fullContentHi : undefined,
        whyItMattersEn: typeof b.whyItMattersEn === 'string' ? b.whyItMattersEn : undefined,
        whyItMattersHi: typeof b.whyItMattersHi === 'string' ? b.whyItMattersHi : undefined,
        category: b.category as CurrentAffairsCategory,
        examTags: Array.isArray(b.examTags) ? b.examTags.map(String) : undefined,
        facts: Array.isArray(b.facts) ? b.facts.map(String) : undefined,
        imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl : null,
        sourceName: typeof b.sourceName === 'string' ? b.sourceName : undefined,
        publishedDate: typeof b.publishedDate === 'string' ? b.publishedDate : undefined,
        enabled: b.enabled !== false,
      });
      clearCaPdfCache();
      recordAuditLog(db, {
        actor: 'admin',
        action: 'CREATE_CA_ARTICLE',
        targetType: 'ca_news',
        targetId: article.id,
        details: { titleEn: article.titleEn, category: article.category },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ article });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Current Affairs payload.' });
    }
  });

  app.put('/api/admin/ca/:id', requireAdmin, (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const b = req.body || {};
      const article = upsertAdminCurrentAffair(db, {
        id,
        titleEn: String(b.titleEn || ''),
        titleHi: typeof b.titleHi === 'string' ? b.titleHi : undefined,
        summaryEn: String(b.summaryEn || ''),
        summaryHi: typeof b.summaryHi === 'string' ? b.summaryHi : undefined,
        oneLinerEn: typeof b.oneLinerEn === 'string' ? b.oneLinerEn : undefined,
        oneLinerHi: typeof b.oneLinerHi === 'string' ? b.oneLinerHi : undefined,
        fullContentEn: typeof b.fullContentEn === 'string' ? b.fullContentEn : undefined,
        fullContentHi: typeof b.fullContentHi === 'string' ? b.fullContentHi : undefined,
        whyItMattersEn: typeof b.whyItMattersEn === 'string' ? b.whyItMattersEn : undefined,
        whyItMattersHi: typeof b.whyItMattersHi === 'string' ? b.whyItMattersHi : undefined,
        category: b.category as CurrentAffairsCategory,
        examTags: Array.isArray(b.examTags) ? b.examTags.map(String) : undefined,
        facts: Array.isArray(b.facts) ? b.facts.map(String) : undefined,
        imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl : null,
        sourceName: typeof b.sourceName === 'string' ? b.sourceName : undefined,
        publishedDate: typeof b.publishedDate === 'string' ? b.publishedDate : undefined,
        enabled: typeof b.enabled === 'boolean' ? b.enabled : true,
      });
      clearCaPdfCache();
      res.json({ article });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update Current Affairs article.' });
    }
  });

  app.put('/api/admin/ca/config', requireAdmin, (req, res) => {
    const current = getCaAutomationConfig(db);
    const autoRefreshEnabled =
      typeof req.body?.autoRefreshEnabled === 'boolean'
        ? req.body.autoRefreshEnabled
        : current.autoRefreshEnabled;
    const refreshIntervalMinutes = Number.isFinite(Number(req.body?.refreshIntervalMinutes))
      ? Math.max(5, Math.min(720, Math.round(Number(req.body.refreshIntervalMinutes))))
      : current.refreshIntervalMinutes;

    const validSet = new Set<string>(CA_CATEGORIES);
    const enabledCategories = Array.isArray(req.body?.enabledCategories)
      ? req.body.enabledCategories.filter((c: unknown): c is (typeof CA_CATEGORIES)[number] =>
          typeof c === 'string' && validSet.has(c)
        )
      : current.enabledCategories;

    if (enabledCategories.length === 0) {
      res.status(400).json({ error: 'At least one news category must remain enabled.' });
      return;
    }

    const updated = saveCaAutomationConfig(db, {
      ...current,
      autoRefreshEnabled,
      refreshIntervalMinutes,
      enabledCategories,
    });
    res.json({ config: updated });
  });

  app.get('/api/admin/ca/feeds', requireAdmin, (_req, res) => {
    res.json({ feeds: listCaFeeds(db) });
  });

  app.post('/api/admin/ca/feeds', requireAdmin, (req, res) => {
    try {
      const sourceName = typeof req.body?.sourceName === 'string' ? req.body.sourceName : '';
      const url = typeof req.body?.url === 'string' ? req.body.url : '';
      const defaultCategory = (req.body?.defaultCategory || 'National') as CurrentAffairsCategory;
      const priority = Boolean(req.body?.priority);
      const feed = addCaFeed(db, { sourceName, url, defaultCategory, priority });
      res.status(201).json({ feed, feeds: listCaFeeds(db) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add RSS feed.' });
    }
  });

  app.patch('/api/admin/ca/feeds/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined;
    const priority = typeof req.body?.priority === 'boolean' ? req.body.priority : undefined;
    const row = db.prepare('SELECT enabled, priority FROM ca_feeds WHERE id = ?').get(id) as
      | { enabled: number; priority: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'RSS feed not found.' });
      return;
    }
    db.prepare('UPDATE ca_feeds SET enabled = ?, priority = ? WHERE id = ?').run(
      enabled === undefined ? row.enabled : enabled ? 1 : 0,
      priority === undefined ? row.priority : priority ? 1 : 0,
      id
    );
    res.json({ ok: true, feeds: listCaFeeds(db) });
  });

  app.delete('/api/admin/ca/feeds/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = db.prepare('DELETE FROM ca_feeds WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'RSS feed not found.' });
      return;
    }
    res.json({ deleted: true, feeds: listCaFeeds(db) });
  });

  app.patch('/api/admin/ca/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT id, enabled, image_url FROM ca_news WHERE id = ?').get(id) as
      | { id: string; enabled: number; image_url?: string | null }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : existing.enabled === 1;
    const imageUrl =
      typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()
        ? req.body.imageUrl.trim().slice(0, 500)
        : existing.image_url || null;
    db.prepare('UPDATE ca_news SET enabled = ?, image_url = ? WHERE id = ?').run(enabled ? 1 : 0, imageUrl, id);
    clearCaPdfCache();
    res.json({ ok: true, id, enabled, imageUrl });
  });

  app.delete('/api/admin/ca/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = db.prepare('DELETE FROM ca_news WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'News article not found.' });
      return;
    }
    db.prepare('DELETE FROM current_affairs WHERE id = ?').run(id);
    db.prepare('DELETE FROM ca_bookmarks WHERE article_id = ?').run(id);
    clearCaPdfCache();
    res.json({ deleted: true, id });
  });

  // Administrator Auth & Setup
  app.get('/api/admin/status', (_req, res) => {
    const state = getAdminState();
    res.json(state);
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const state = getAdminState();
    if (state.configured) {
      res.status(409).json({ error: 'Administrator passcode is already configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 100) {
      res.status(400).json({ error: 'Passcode must be between 6 and 100 characters.' });
      return;
    }
    const hashed = hashSecret(passcode);
    const result = db
      .prepare('INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)')
      .run('admin_passcode_hash', hashed);

    if (result.changes === 0) {
      res.status(409).json({ error: 'Administrator passcode was already claimed.' });
      return;
    }

    const token = signToken({ sub: 'admin', role: 'admin' }, 60 * 60 * 8);
    res.status(201).json({ token, configured: true });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const a = crypto.createHash('sha256').update(passcode).digest();
      const b = crypto.createHash('sha256').update(envPass).digest();
      if (!crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Incorrect administrator passcode.' });
        return;
      }
      const token = signToken({ sub: 'admin', role: 'admin' }, 60 * 60 * 8);
      res.json({ token });
      return;
    }

    const row = db.prepare('SELECT value FROM admin_config WHERE key = ?').get('admin_passcode_hash') as
      | { value: string }
      | undefined;

    if (!row?.value) {
      res.status(400).json({ error: 'Administrator passcode is not configured yet.' });
      return;
    }

    if (!verifySecret(passcode, row.value)) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    }

    const token = signToken({ sub: 'admin', role: 'admin' }, 60 * 60 * 8);
    res.json({ token });
  });

  app.get('/api/admin/verify', requireAdmin, (_req, res) => {
    res.json({ valid: true });
  });

  // Administrator Question CRUD (same unified question bank)
  app.post('/api/admin/questions', requireAdmin, (req, res) => {
    const parsed = sanitizeQuestionInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const id = `adm-${crypto.randomUUID().slice(0, 12)}`;
    const createdAt = new Date().toISOString();
    const d = parsed.data;

    db.prepare(`
      INSERT INTO questions (
        id, subject, topic, exam_category, exam_name, exam_year, difficulty,
        question_en, question_hi, options_en, options_hi, correct_index,
        explanation_en, explanation_hi, source, visual_type, exam_shift, metadata_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?, ?)
    `).run(
      id,
      d.subject,
      d.topic,
      d.examCategory,
      d.examName,
      d.examYear,
      d.difficulty,
      d.questionEn,
      d.questionHi,
      JSON.stringify(d.optionsEn),
      JSON.stringify(d.optionsHi),
      d.correctIndex,
      d.explanationEn,
      d.explanationHi,
      d.visualType || null,
      d.examShift || null,
      d.metadataVerified ? 1 : 0,
      createdAt
    );

    const created: Question = {
      id,
      ...d,
      source: 'admin',
      createdAt,
    };
    res.status(201).json({ question: created });
  });

  app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id) as DbQuestionRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const parsed = sanitizeQuestionInput(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const d = parsed.data;

    db.prepare(`
      UPDATE questions SET
        subject = ?, topic = ?, exam_category = ?, exam_name = ?, exam_year = ?, difficulty = ?,
        question_en = ?, question_hi = ?, options_en = ?, options_hi = ?, correct_index = ?,
        explanation_en = ?, explanation_hi = ?, visual_type = ?, exam_shift = ?, metadata_verified = ?
      WHERE id = ?
    `).run(
      d.subject,
      d.topic,
      d.examCategory,
      d.examName,
      d.examYear,
      d.difficulty,
      d.questionEn,
      d.questionHi,
      JSON.stringify(d.optionsEn),
      JSON.stringify(d.optionsHi),
      d.correctIndex,
      d.explanationEn,
      d.explanationHi,
      d.visualType || null,
      d.examShift || null,
      d.metadataVerified ? 1 : 0,
      id
    );

    const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(id) as unknown as DbQuestionRow;
    res.json({ question: mapQuestionRow(updated) });
  });

  app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = db.prepare('DELETE FROM questions WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    db.prepare('DELETE FROM wrong_questions WHERE question_id = ?').run(id);
    db.prepare('DELETE FROM bookmarks WHERE question_id = ?').run(id);
    res.json({ deleted: true, id });
  });

  app.post('/api/admin/questions/bulk', requireAdmin, (req, res) => {
    const items = req.body?.questions;
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty array of questions.' });
      return;
    }
    if (items.length > 250) {
      res.status(400).json({ error: 'Maximum 250 questions per bulk upload batch.' });
      return;
    }

    const validated: Omit<Question, 'id' | 'source' | 'createdAt'>[] = [];
    for (let i = 0; i < items.length; i++) {
      const check = sanitizeQuestionInput(items[i]);
      if (!check.ok) {
        res.status(400).json({ error: `Row ${i + 1}: ${check.error}` });
        return;
      }
      validated.push(check.data);
    }

    const insertStmt = db.prepare(`
      INSERT INTO questions (
        id, subject, topic, exam_category, exam_name, exam_year, difficulty,
        question_en, question_hi, options_en, options_hi, correct_index,
        explanation_en, explanation_hi, source, visual_type, exam_shift, metadata_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?, ?)
    `);

    const createdList: Question[] = [];
    const now = Date.now();
    db.exec('BEGIN');
    try {
      validated.forEach((d, idx) => {
        const id = `adm-${crypto.randomUUID().slice(0, 12)}`;
        const createdAt = new Date(now + idx).toISOString();
        insertStmt.run(
          id,
          d.subject,
          d.topic,
          d.examCategory,
          d.examName,
          d.examYear,
          d.difficulty,
          d.questionEn,
          d.questionHi,
          JSON.stringify(d.optionsEn),
          JSON.stringify(d.optionsHi),
          d.correctIndex,
          d.explanationEn,
          d.explanationHi,
          d.visualType || null,
          d.examShift || null,
          d.metadataVerified ? 1 : 0,
          createdAt
        );
        createdList.push({ id, ...d, source: 'admin', createdAt });
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: 'Bulk insert failed.', detail: err instanceof Error ? err.message : String(err) });
      return;
    }

    res.status(201).json({ importedCount: createdList.length, questions: createdList });
  });

  app.post('/api/admin/current-affairs', requireAdmin, (req, res) => {
    const titleEn = typeof req.body?.titleEn === 'string' ? req.body.titleEn.trim().slice(0, 200) : '';
    const titleHiRaw = typeof req.body?.titleHi === 'string' ? req.body.titleHi.trim().slice(0, 200) : '';
    const summaryEn = typeof req.body?.summaryEn === 'string' ? req.body.summaryEn.trim().slice(0, 1000) : '';
    const summaryHiRaw = typeof req.body?.summaryHi === 'string' ? req.body.summaryHi.trim().slice(0, 1000) : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 80) : 'National';
    const publishedDate =
      typeof req.body?.publishedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.publishedDate.trim())
        ? req.body.publishedDate.trim()
        : new Date().toISOString().slice(0, 10);

    if (!titleEn || !summaryEn) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }

    const id = `ca-${crypto.randomUUID().slice(0, 10)}`;
    const titleHi = titleHiRaw || titleEn;
    const summaryHi = summaryHiRaw || summaryEn;

    db.prepare(`
      INSERT INTO current_affairs (id, title_en, title_hi, summary_en, summary_hi, category, published_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, titleEn, titleHi, summaryEn, summaryHi, category, publishedDate);

    res.status(201).json({
      note: { id, titleEn, titleHi, summaryEn, summaryHi, category, publishedDate },
    });
  });

  app.delete('/api/admin/current-affairs/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = db.prepare('DELETE FROM current_affairs WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Current affair note not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ===================== ENHANCED ADMIN PORTAL MANAGEMENT =====================
  app.get('/api/admin/users', requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const rows = (
      search
        ? db
            .prepare(
              'SELECT * FROM users WHERE username LIKE ? OR display_name LIKE ? OR email LIKE ? OR id LIKE ? ORDER BY created_at DESC LIMIT 500'
            )
            .all(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`)
        : db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 500').all()
    ) as unknown as Array<
      DbUserRow & {
        last_login_at?: string | null;
        blocked?: number;
        suspended_until?: string | null;
        admin_notes?: string | null;
      }
    >;

    const mockCounts = db
      .prepare(
        'SELECT user_id, COUNT(*) AS cnt, MAX(score) AS best_score, AVG(accuracy) AS avg_acc FROM mock_attempts GROUP BY user_id'
      )
      .all() as Array<{ user_id: string; cnt: number; best_score: number; avg_acc: number }>;
    const mockMap = new Map(mockCounts.map((m) => [m.user_id, m]));

    const payCounts = db
      .prepare("SELECT user_id, COUNT(*) AS cnt FROM payment_orders WHERE status = 'paid' GROUP BY user_id")
      .all() as Array<{ user_id: string; cnt: number }>;
    const payMap = new Map(payCounts.map((p) => [p.user_id, Number(p.cnt || 0)]));

    res.json({
      users: rows.map((r) => {
        const mapped = mapUserRow(r);
        const stats = mockMap.get(r.id);
        return {
          ...mapped,
          premiumPlanId: r.premium_plan_id || null,
          premiumExpiresAt: r.premium_expires_at || null,
          subscriptionStatus: r.subscription_status || 'free',
          lastLoginAt: r.last_login_at || null,
          blocked: r.blocked === 1,
          suspendedUntil: r.suspended_until || null,
          adminNotes: r.admin_notes || '',
          mockCount: Number(stats?.cnt || 0),
          bestScore: Number(stats?.best_score || 0),
          avgScore: stats?.avg_acc ? Math.round(Number(stats.avg_acc)) : 0,
          verifiedPaymentCount: payMap.get(r.id) || 0,
        };
      }),
    });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as
      | (DbUserRow & {
          last_login_at?: string | null;
          blocked?: number;
          suspended_until?: string | null;
          admin_notes?: string | null;
        })
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const nextBlocked = typeof req.body?.blocked === 'boolean' ? (req.body.blocked ? 1 : 0) : row.blocked || 0;
    let nextSuspended =
      typeof req.body?.isSuspended === 'boolean' ? (req.body.isSuspended ? 1 : 0) : row.is_suspended || 0;
    let nextSuspendedUntil = row.suspended_until || null;

    if (typeof req.body?.suspendDays === 'number') {
      if (req.body.suspendDays > 0) {
        nextSuspended = 1;
        nextSuspendedUntil = new Date(Date.now() + req.body.suspendDays * 24 * 60 * 60 * 1000).toISOString();
      } else {
        nextSuspended = 0;
        nextSuspendedUntil = null;
      }
    } else if (req.body?.suspendedUntil !== undefined) {
      nextSuspendedUntil = req.body.suspendedUntil ? String(req.body.suspendedUntil) : null;
      nextSuspended = nextSuspendedUntil && isFutureIso(nextSuspendedUntil) ? 1 : 0;
    } else if (req.body?.isSuspended === false) {
      nextSuspendedUntil = null;
    }

    const nextAdminNotes =
      typeof req.body?.adminNotes === 'string' ? req.body.adminNotes.slice(0, 1500) : row.admin_notes || '';
    const nextVerified =
      typeof req.body?.emailVerified === 'boolean'
        ? req.body.emailVerified
          ? 1
          : 0
        : row.email_verified ?? 1;

    let nextPremium = row.is_premium || 0;
    let nextPlanId = row.premium_plan_id || null;
    let nextExpiresAt = row.premium_expires_at || null;
    let nextSubStatus = row.subscription_status || 'free';

    const dynamicPlans = getSubscriptionPlans(db, true);
    const dynamicPlanMap = new Map(dynamicPlans.map((p) => [p.id, p]));

    if (typeof req.body?.isPremium === 'boolean') {
      if (req.body.isPremium) {
        const planId =
          typeof req.body?.planId === 'string' && dynamicPlanMap.has(req.body.planId as SubscriptionPlanId)
            ? (req.body.planId as SubscriptionPlanId)
            : 'plan_6m';
        const days = dynamicPlanMap.get(planId)?.durationDays || 180;
        nextPremium = 1;
        nextPlanId = planId;
        nextExpiresAt =
          typeof req.body?.premiumExpiresAt === 'string' && req.body.premiumExpiresAt.trim()
            ? req.body.premiumExpiresAt.trim()
            : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        nextSubStatus = 'active';
      } else {
        nextPremium = 0;
        nextSubStatus = 'cancelled';
      }
    } else if (typeof req.body?.premiumExpiresAt === 'string' && req.body.premiumExpiresAt.trim()) {
      nextExpiresAt = req.body.premiumExpiresAt.trim();
      nextPremium = isFutureIso(nextExpiresAt) ? 1 : 0;
      nextSubStatus = nextPremium ? 'active' : 'expired';
    }

    db.prepare(`
      UPDATE users
      SET blocked = ?, is_suspended = ?, suspended_until = ?, admin_notes = ?, email_verified = ?,
          is_premium = ?, premium_plan_id = ?, premium_expires_at = ?, subscription_status = ?
      WHERE id = ?
    `).run(
      nextBlocked,
      nextSuspended,
      nextSuspendedUntil,
      nextAdminNotes,
      nextVerified,
      nextPremium,
      nextPlanId,
      nextExpiresAt,
      nextSubStatus,
      id
    );

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_USER_ACCOUNT',
      targetType: 'user',
      targetId: id,
      details: {
        blocked: nextBlocked === 1,
        isSuspended: nextSuspended === 1,
        suspendedUntil: nextSuspendedUntil,
        isPremium: nextPremium === 1,
        planId: nextPlanId,
      },
      ipAddress: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow & {
      last_login_at?: string | null;
      blocked?: number;
      suspended_until?: string | null;
      admin_notes?: string | null;
    };
    res.json({
      user: {
        ...mapUserRow(updated),
        lastLoginAt: updated.last_login_at || null,
        blocked: updated.blocked === 1,
        suspendedUntil: updated.suspended_until || null,
        adminNotes: updated.admin_notes || '',
      },
    });
  });

  app.get('/api/admin/users/:id/devices', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const userExists = db.prepare('SELECT id FROM users WHERE id = ?').get(id) as { id?: string } | undefined;
    if (!userExists?.id) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    res.json({
      devices: getActiveDevicesForUser(id),
      maxDevices: MAX_AUTHORIZED_DEVICES,
    });
  });

  app.delete('/api/admin/users/:id/devices/:sessionId', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const sessionId = String(req.params.sessionId || '').trim();
    const nowIso = new Date().toISOString();
    if (sessionId === 'all') {
      db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(nowIso, id);
    } else {
      db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE session_id = ? AND user_id = ?').run(
        nowIso,
        sessionId,
        id
      );
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'REVOKE_USER_DEVICE',
      targetType: 'user_session',
      targetId: `${id}:${sessionId}`,
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      devices: getActiveDevicesForUser(id),
      maxDevices: MAX_AUTHORIZED_DEVICES,
    });
  });

  app.get('/api/admin/payments', requireAdmin, (_req, res) => {
    const orders = db
      .prepare(`
        SELECT p.*, u.username, u.display_name, u.email
        FROM payment_orders p
        LEFT JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC
        LIMIT 500
      `)
      .all() as Array<{
      order_id: string;
      actor_id: string;
      user_id: string | null;
      username?: string | null;
      display_name?: string | null;
      email?: string | null;
      plan_id: SubscriptionPlanId;
      amount_paise: number;
      currency: string;
      status: PaymentOrderStatus;
      payment_id: string | null;
      upi_app?: string | null;
      failure_reason?: string | null;
      refund_status?: string | null;
      refund_amount_paise?: number | null;
      refund_id?: string | null;
      refunded_at?: string | null;
      webhook_verified?: number | null;
      created_at: string;
      paid_at: string | null;
    }>;

    const plans = getSubscriptionPlans(db, true);
    const planLookup = new Map(plans.map((p) => [p.id, p.name]));

    const paidOrders = orders.filter((o) => o.status === 'paid');
    const totalRevenuePaise = paidOrders.reduce((sum, o) => sum + (Number(o.amount_paise) || 0), 0);
    const refundedPaise = paidOrders
      .filter((o) => o.refund_status === 'refunded')
      .reduce((sum, o) => sum + (Number(o.refund_amount_paise) || Number(o.amount_paise) || 0), 0);

    res.json({
      orders: orders.map((o) => ({
        orderId: o.order_id,
        actorId: o.actor_id,
        userId: o.user_id,
        username: o.username || null,
        displayName: o.display_name || null,
        email: o.email || null,
        planId: o.plan_id,
        planName: planLookup.get(o.plan_id) || o.plan_id,
        amountPaise: Number(o.amount_paise) || 0,
        currency: o.currency || 'INR',
        status: o.status,
        paymentId: o.payment_id,
        upiApp: o.upi_app || null,
        failureReason: o.failure_reason || null,
        refundStatus: o.refund_status || 'none',
        refundAmountPaise: Number(o.refund_amount_paise) || 0,
        refundId: o.refund_id || null,
        refundedAt: o.refunded_at || null,
        webhookVerified: o.webhook_verified === 1,
        createdAt: o.created_at,
        paidAt: o.paid_at,
      })),
      totalRevenuePaise,
      refundedPaise,
      netRevenuePaise: Math.max(0, totalRevenuePaise - refundedPaise),
      paidCount: paidOrders.length,
      plans,
      gatewayStatus: getPaymentGatewayStatus(),
    });
  });

  app.get('/api/admin/exam-configs', requireAdmin, (_req, res) => {
    res.json({ configs: listExamConfigs(db, true) });
  });

  app.post('/api/admin/exam-configs', requireAdmin, (req, res) => {
    try {
      const created = createExamConfig(db, req.body || {});
      recordAuditLog(db, {
        actor: 'admin',
        action: 'create_exam_config',
        targetType: 'exam_config',
        targetId: created.examCode,
        details: { name: created.name, totalQuestions: created.totalQuestions },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ config: created, configs: listExamConfigs(db, true) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create exam config.' });
    }
  });

  app.put('/api/admin/exam-configs/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code || '').trim();
    const updated = updateExamConfig(db, code, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Exam configuration not found.' });
      return;
    }
    res.json({ config: updated, configs: listExamConfigs(db, true) });
  });

  app.delete('/api/admin/exam-configs/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code || '').trim();
    const deleted = deleteExamConfig(db, code);
    if (!deleted) {
      res.status(404).json({ error: 'Exam configuration not found.' });
      return;
    }
    recordAuditLog(db, {
      actor: 'admin',
      action: 'delete_exam_config',
      targetType: 'exam_config',
      targetId: code,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, deleted: code, configs: listExamConfigs(db, true) });
  });

  app.get('/api/admin/leaderboard-settings', requireAdmin, (_req, res) => {
    res.json({ settings: getLeaderboardSettings(db) });
  });

  app.put('/api/admin/leaderboard-settings', requireAdmin, (req, res) => {
    const updated = saveLeaderboardSettings(db, req.body || {});
    recordAuditLog(db, {
      actor: 'admin',
      action: 'update_leaderboard_settings',
      targetType: 'leaderboard',
      targetId: 'global',
      details: {
        initialBaselineCount: updated.initialBaselineCount,
        includeBaselineInDisplay: updated.includeBaselineInDisplay,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ settings: updated });
  });

  app.get('/api/admin/daily-tests', requireAdmin, (_req, res) => {
    res.json({ papers: listDailyPapersSummary(db, 60) });
  });

  app.get('/api/admin/daily-tests/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const paper = getDailyPaperById(db, id);
    if (!paper) {
      res.status(404).json({ error: 'Daily paper not found.' });
      return;
    }
    res.json({ paper });
  });

  app.post('/api/admin/daily-tests/generate', requireAdmin, async (req, res) => {
    const examCode = typeof req.body?.examCode === 'string' ? req.body.examCode.trim() : 'rrb_ntpc_cbt1';
    const batchSize = Number(req.body?.batchSize) || 100;
    const result = await generateDailyAiMockTest(db, getGeminiClient, examCode, {
      force: true,
      batchSize,
      onTokensUsed: (tokens) => logApiUsage('daily_mock_generation', 'gemini-3.1-flash-lite', tokens),
    });
    res.json({
      paper: result.paper,
      aiGeneratedCount: result.aiGeneratedCount,
      notice: result.notice,
      papers: listDailyPapersSummary(db, 60),
    });
  });

  app.patch('/api/admin/daily-tests/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const published = Boolean(req.body?.published);
    const upd = db.prepare('UPDATE daily_papers SET published = ? WHERE id = ?').run(published ? 1 : 0, id);
    if (upd.changes === 0) {
      res.status(404).json({ error: 'Daily paper not found.' });
      return;
    }
    res.json({ ok: true, id, published, papers: listDailyPapersSummary(db, 60) });
  });

  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    const settings = getAppSettings();
    const usageTotals = db
      .prepare(
        'SELECT feature, model, COUNT(*) AS calls, SUM(tokens_est) AS tokens, SUM(cost_usd_est) AS cost FROM api_usage_logs GROUP BY feature, model ORDER BY cost DESC'
      )
      .all() as Array<{ feature: string; model: string; calls: number; tokens: number; cost: number }>;
    const recentLogs = db
      .prepare('SELECT feature, model, tokens_est, cost_usd_est, created_at FROM api_usage_logs ORDER BY id DESC LIMIT 25')
      .all() as Array<{
      feature: string;
      model: string;
      tokens_est: number;
      cost_usd_est: number;
      created_at: string;
    }>;

    res.json({
      settings: {
        ...settings,
        googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
        emailServiceConfigured: getEmailServiceConfigured(),
      },
      apiUsage: {
        totalCalls: usageTotals.reduce((s, r) => s + Number(r.calls || 0), 0),
        totalTokens: usageTotals.reduce((s, r) => s + Number(r.tokens || 0), 0),
        totalCostUsd: Math.round(usageTotals.reduce((s, r) => s + Number(r.cost || 0), 0) * 10000) / 10000,
        breakdown: usageTotals,
        recentLogs,
      },
    });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const updated = saveAppSettings(req.body || {});
    res.json({
      settings: {
        ...updated,
        googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
        emailServiceConfigured: getEmailServiceConfigured(),
      },
    });
  });

  // ===================== APP CONFIG, EXAM PATTERNS, DAILY TESTS, LEADERBOARD & ACHIEVEMENTS =====================
  app.get('/api/app/config', (_req, res) => {
    const settings = getAppSettings();
    const userCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    res.json({
      ...settings,
      googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
      emailServiceConfigured: getEmailServiceConfigured(),
      examConfigs: listExamConfigs(db, false),
      remoteConfig: getRemoteAppConfig(db),
      languages: getManagedLanguages(db, false),
      leaderboardSettings: getLeaderboardSettings(db),
      registeredUsersCount: Number(userCountRow?.cnt || 0),
    });
  });

  app.get('/api/exam-configs', (_req, res) => {
    res.json({ configs: listExamConfigs(db, false) });
  });

  app.get('/api/tests/participant-counts', (_req, res) => {
    res.json(getTestParticipantCounts(db));
  });

  app.get('/api/daily-tests/overview', requireStudent, (req: AuthedRequest, res) => {
    const actor = resolveAiActor(req);
    const userId = req.authPayload!.sub;
    const dailyFree20 = getOrBuildDailyFree20Paper(db);
    const todayDate = dailyFree20.paperDate;
    const freeDoneRow = db
      .prepare('SELECT id FROM mock_attempts WHERE user_id = ? AND id = ?')
      .get(userId, dailyFree20.id) as { id?: string } | undefined;

    const allSummaries = listDailyPapersSummary(db, 80).filter(
      (p) => p.paperDate === todayDate && p.published
    );
    res.json({
      todayDate,
      isPremium: actor.isPremium,
      completedTodayFree: Boolean(freeDoneRow?.id),
      dailyFree20: {
        id: dailyFree20.id,
        paperDate: dailyFree20.paperDate,
        paperType: dailyFree20.paperType,
        examCode: dailyFree20.examCode,
        examName: dailyFree20.examName,
        title: dailyFree20.title,
        questionOrigin: dailyFree20.questionOrigin,
        totalQuestions: dailyFree20.totalQuestions,
        durationMinutes: dailyFree20.durationMinutes,
        marksPerCorrect: dailyFree20.marksPerCorrect,
        negativeMarks: dailyFree20.negativeMarks,
        published: dailyFree20.published,
        metadataVerified: dailyFree20.metadataVerified,
        generatedBy: dailyFree20.generatedBy,
        createdAt: dailyFree20.createdAt,
      },
      todayPapers: allSummaries,
    });
  });

  app.get('/api/daily-tests/history', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const examCode = typeof req.query.examCode === 'string' ? req.query.examCode.trim() : 'all';
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : undefined;
    const limit = Number(req.query.limit) || 60;
    const offset = Number(req.query.offset) || 0;
    const result = getDailyTestsHistory(db, { examCode, date, limit, offset });
    res.json({
      isPremium: actor.isPremium,
      total: result.total,
      items: result.items,
    });
  });

  app.get('/api/daily-tests/paper/:type/:examCode', requireStudent, async (req: AuthedRequest, res) => {
    const actor = resolveAiActor(req);
    const type = String(req.params.type || '').trim();
    const examCode = String(req.params.examCode || 'rrb_ntpc_cbt1').trim();
    const setNum = Number(req.query.set) === 2 ? 2 : 1;
    const requestedDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
        ? req.query.date.trim()
        : null;

    if (type === 'daily_free_20') {
      const paper = getOrBuildDailyFree20Paper(db);
      res.json({ paper });
      return;
    }
    if (type === 'daily_pyq') {
      const paper = getOrBuildDailyPyqPaper(db, examCode);
      res.json({ paper });
      return;
    }
    if (type === 'daily_mock') {
      if (setNum === 2 && !actor.isPremium) {
        res.status(403).json({
          error: 'Daily Mock Set 2 (100 questions) is available for Premium Pass members. Free tier includes 1 Daily Mock (50 questions) per day.',
          code: 'PREMIUM_REQUIRED',
        });
        return;
      }

      let paper;
      let notice: string | undefined;

      if (requestedDate) {
        const histRow = db
          .prepare(
            "SELECT id FROM daily_papers WHERE paper_date = ? AND paper_type = 'daily_mock' AND exam_code = ? AND set_number = ? AND published = 1"
          )
          .get(requestedDate, examCode, setNum) as { id?: string } | undefined;
        if (histRow?.id) {
          paper = getDailyPaperById(db, histRow.id);
        }
      }

      if (!paper) {
        const result = await generateDailyAiMockTest(db, getGeminiClient, examCode, {
          force: false,
          batchSize: 100,
          setNumber: setNum,
          onTokensUsed: (tokens) => logApiUsage('daily_mock_generation', 'gemini-3.1-flash-lite', tokens),
        });
        paper = result.paper;
        notice = result.notice;
      }

      // Enforce strict Free = 50Q, Premium = 100Q per test
      if (!actor.isPremium && paper.questions.length > 50) {
        const sliced = paper.questions.slice(0, 50);
        paper = {
          ...paper,
          questions: sliced,
          totalQuestions: sliced.length,
          durationMinutes: Math.max(20, Math.round(paper.durationMinutes * 0.5)),
          title: `${paper.title} · Free 50Q`,
        };
      }

      res.json({ paper, notice, isPremium: actor.isPremium });
      return;
    }

    res.status(400).json({ error: 'Unknown daily test type.' });
  });

  app.get('/api/achievements', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    res.json({
      unlocked: listStudentAchievements(db, userId),
      definitions: ACHIEVEMENT_DEFS,
    });
  });

  app.get('/api/leaderboard', requireStudent, (req: AuthedRequest, res) => {
    const periodRaw = typeof req.query.period === 'string' ? req.query.period.trim() : 'all';
    const period = periodRaw === 'today' || periodRaw === 'weekly' ? periodRaw : 'all';
    const examCode = typeof req.query.examCode === 'string' && req.query.examCode.trim()
      ? req.query.examCode.trim()
      : 'all';
    const token = getBearerToken(req);
    const parsed = token ? verifyToken(token) : null;
    const currentUserId = parsed?.role === 'student' ? parsed.sub : null;

    const result = getRealLeaderboard(db, currentUserId, period, examCode);
    res.json({
      period,
      examCode,
      entries: result.entries,
      myRank: result.myRank,
      previousRank: result.previousRank,
      rankImprovement: result.rankImprovement,
      totalParticipants: result.totalRealParticipants,
      totalRealParticipants: result.totalRealParticipants,
      baselinePool: result.baselinePool,
      effectiveTotalParticipants: result.effectiveTotalParticipants,
      leaderboardSettings: result.leaderboardSettings,
    });
  });

  // ===================== STUDENT AUTH ROUTES (EMAIL SIGNUP, LOGIN, GOOGLE, OTP RESET, PROFILE) =====================

  app.post('/api/auth/register', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const targetExam = typeof req.body?.targetExam === 'string' ? req.body.targetExam.trim().slice(0, 50) : 'SSC & Railway';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!displayName) {
      res.status(400).json({ error: 'Please enter your Full Name.' });
      return;
    }
    if (password.length < 8 || password.length > 100) {
      res.status(400).json({ error: 'Password must be between 8 and 100 characters.' });
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      res.status(400).json({ error: 'Password must include uppercase, lowercase, and numeric characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and Confirm Password do not match.' });
      return;
    }

    const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `stu-${crypto.randomUUID().slice(0, 12)}`;
    let internalHandle = `er${crypto.randomBytes(6).toString('hex')}`;
    while (db.prepare('SELECT 1 FROM users WHERE LOWER(username) = ?').get(internalHandle)) {
      internalHandle = `er${crypto.randomBytes(6).toString('hex')}`;
    }
    const createdAt = new Date().toISOString();
    const passwordHash = hashSecret(password);

    db.prepare(`
      INSERT INTO users (
        id, username, email, email_verified, auth_provider, display_name, password_hash,
        recovery_attempts, recovery_confirmed, target_exam, selected_exams_json, exam_onboarding_done, last_login_at, created_at
      ) VALUES (?, ?, ?, 0, 'password', ?, ?, 0, 1, ?, '[]', 0, ?, ?)
    `).run(id, internalHandle, email, displayName, passwordHash, targetExam, createdAt, createdAt);

    const createdRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
    const devSession = issueStudentDeviceSession(createdRow.id, req);
    const sid = devSession.ok ? devSession.sessionId : undefined;
    const token = signToken({ sub: createdRow.id, role: 'student', sid }, 60 * 60 * 24 * 14);
    setSessionCookie(res, token, req);

    res.status(201).json({
      requiresVerification: false,
      requiresRecoveryConfirmation: false,
      token,
      user: mapUserRow(createdRow),
      activeDevices: devSession.ok ? devSession.activeDevices : [],
    });
  });

  app.post('/api/auth/confirm-recovery-saved', requireStudent, (req: AuthedRequest, res) => {
    const confirmed = req.body?.confirmed === true;
    if (!confirmed) {
      res.status(400).json({ error: 'Please confirm that you have saved your Recovery Code safely.' });
      return;
    }
    const userId = req.authPayload!.sub;
    db.prepare('UPDATE users SET recovery_confirmed = 1 WHERE id = ?').run(userId);
    const token = getBearerToken(req);
    if (token) {
      setSessionCookie(res, token, req);
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    res.json({
      ok: true,
      user: updated ? mapUserRow(updated) : undefined,
    });
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const identifier =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!identifier || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter a valid email address and 6-digit verification code.' });
      return;
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(id) = ? OR LOWER(username) = ?')
      .get(identifier, identifier, identifier) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (userRow.blocked === 1 || userRow.is_suspended === 1) {
      res.status(403).json({
        error: userRow.blocked === 1
          ? 'Your account has been blocked by the administrator.'
          : 'Your account has been suspended.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const tokenRow = db
      .prepare(`
        SELECT * FROM auth_tokens
        WHERE user_id = ? AND token_type = 'verify_email' AND used_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC LIMIT 1
      `)
      .get(userRow.id, nowIso) as { id: string; code_hash: string } | undefined;

    if (!tokenRow || tokenRow.code_hash !== hashVerificationCode(code)) {
      res.status(400).json({ error: 'Invalid or expired verification code.' });
      return;
    }

    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
    db.prepare('UPDATE users SET email_verified = 1, last_login_at = ? WHERE id = ?').run(nowIso, userRow.id);
    const updated =
      (db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUserRow) ||
      userRow;

    const replaceSessionId = typeof req.body?.replaceSessionId === 'string' ? req.body.replaceSessionId.trim() : undefined;
    const devSession = issueStudentDeviceSession(updated.id, req, replaceSessionId);
    if (!devSession.ok) {
      res.status(403).json({
        error: 'Maximum 2 authorized devices are allowed per subscription account. Sign out an existing device below to continue on this device.',
        code: 'DEVICE_LIMIT_REACHED',
        activeDevices: devSession.activeDevices,
        maxDevices: MAX_AUTHORIZED_DEVICES,
      });
      return;
    }
    const token = signToken({ sub: updated.id, role: 'student', sid: devSession.sessionId }, 60 * 60 * 24 * 14);
    setSessionCookie(res, token, req);
    res.json({
      token,
      user: mapUserRow(updated),
      activeDevices: devSession.activeDevices,
    });
  });

  app.post('/api/auth/resend-verification', async (req, res) => {
    const identifier =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : '';
    if (!identifier) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }
    const userRow = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(id) = ? OR LOWER(username) = ?')
      .get(identifier, identifier, identifier) as unknown as DbUserRow | undefined;
    if (!userRow || !userRow.email) {
      res.status(404).json({ error: 'Registered account with email not found.' });
      return;
    }
    if (userRow.email_verified === 1) {
      res.status(400).json({ error: 'This email is already verified. Please sign in.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const code = String(crypto.randomInt(100000, 999999));
    const tokenId = `ver-${crypto.randomUUID().slice(0, 12)}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO auth_tokens (id, user_id, email, token_type, code_hash, expires_at, created_at)
      VALUES (?, ?, ?, 'verify_email', ?, ?, ?)
    `).run(tokenId, userRow.id, userRow.email, hashVerificationCode(code), expiresAt, nowIso);

    const mail = await sendTransactionalEmail({
      to: userRow.email,
      subject: 'ExamRatio New Verification Code',
      text: `Your new ExamRatio verification code is: ${code}\n\nThis code expires in 15 minutes.`,
    });

    if (!mail.delivered) {
      res.status(502).json({ error: mail.error || 'Email delivery service is not configured.' });
      return;
    }

    res.json({
      ok: true,
      emailMasked: maskEmail(userRow.email),
      verificationNote: `A new code has been sent to ${maskEmail(userRow.email)}.`,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const identifier =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : typeof req.body?.username === 'string'
        ? req.body.username.trim().toLowerCase()
        : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!identifier || !password) {
      res.status(400).json({ error: 'Email address and password are required.' });
      return;
    }

    const userRow = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(id) = ? OR LOWER(username) = ?')
      .get(identifier, identifier, identifier) as unknown as (DbUserRow & { blocked?: number; suspended_until?: string | null }) | undefined;

    if (!userRow || !verifySecret(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (userRow.blocked === 1) {
      res.status(403).json({ error: 'Your account has been blocked by an administrator.' });
      return;
    }
    if (userRow.suspended_until && isFutureIso(userRow.suspended_until)) {
      res.status(403).json({
        error: `Your account is temporarily suspended until ${new Date(userRow.suspended_until).toLocaleDateString()}.`,
      });
      return;
    }
    if (userRow.is_suspended === 1 && !userRow.suspended_until) {
      res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
      return;
    }
    // OTP-less flow: auto-mark email_verified so existing/legacy accounts sign in smoothly without OTP blockers
    if (userRow.email && userRow.email_verified !== 1) {
      db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(userRow.id);
    }

    const replaceSessionId = typeof req.body?.replaceSessionId === 'string' ? req.body.replaceSessionId.trim() : undefined;
    const devSession = issueStudentDeviceSession(userRow.id, req, replaceSessionId);
    if (!devSession.ok) {
      res.status(403).json({
        error: 'Maximum 2 authorized devices are allowed per account. Sign out an existing device below to sign in here.',
        code: 'DEVICE_LIMIT_REACHED',
        activeDevices: devSession.activeDevices,
        maxDevices: MAX_AUTHORIZED_DEVICES,
      });
      return;
    }

    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), userRow.id);
    const token = signToken({ sub: userRow.id, role: 'student', sid: devSession.sessionId }, 60 * 60 * 24 * 14);
    setSessionCookie(res, token, req);
    res.json({
      token,
      user: mapUserRow(userRow),
      activeDevices: devSession.activeDevices,
    });
  });

  app.get('/api/auth/google-config', (_req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const configured = Boolean(clientId && !clientId.startsWith('MY_') && !clientId.includes('placeholder'));
    res.json({ configured, clientId: configured ? clientId : null });
  });

  app.post('/api/auth/google', async (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    if (!clientId || clientId.startsWith('MY_') || clientId.includes('placeholder')) {
      res.status(503).json({
        error: 'Google Sign-In requires GOOGLE_CLIENT_ID configured in environment secrets.',
        code: 'GOOGLE_NOT_CONFIGURED',
      });
      return;
    }
    const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
    if (!credential) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }

    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      const gData = (await verifyRes.json().catch(() => ({}))) as {
        aud?: string;
        sub?: string;
        email?: string;
        email_verified?: string;
        name?: string;
      };
      if (
        !verifyRes.ok ||
        gData.aud !== clientId ||
        gData.email_verified !== 'true' ||
        !gData.email ||
        !gData.sub
      ) {
        res.status(401).json({ error: 'Google account verification failed.' });
        return;
      }

      const email = gData.email.toLowerCase();
      let userRow = db
        .prepare('SELECT * FROM users WHERE google_sub = ? OR email = ?')
        .get(gData.sub, email) as unknown as DbUserRow | undefined;

      if (!userRow) {
        const baseHandle = email.split('@')[0].replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'student';
        const suffix = crypto.randomBytes(2).toString('hex');
        const username = `${baseHandle}_${suffix}`;
        const id = `stu-${crypto.randomUUID().slice(0, 12)}`;
        const nowIso = new Date().toISOString();
        const randomPassHash = hashSecret(crypto.randomBytes(24).toString('hex'));

        db.prepare(`
          INSERT INTO users (
            id, username, email, email_verified, google_sub, auth_provider,
            display_name, password_hash, target_exam, selected_exams_json, exam_onboarding_done, created_at
          ) VALUES (?, ?, ?, 1, ?, 'google', ?, ?, 'SSC & Railway', '[]', 0, ?)
        `).run(id, username, email, gData.sub, (gData.name || baseHandle).slice(0, 60), randomPassHash, nowIso);

        userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
      } else {
        const uExt = userRow as DbUserRow & { blocked?: number; suspended_until?: string | null };
        if (uExt.blocked === 1) {
          res.status(403).json({ error: 'Your account has been blocked by an administrator.' });
          return;
        }
        if ((uExt.suspended_until && isFutureIso(uExt.suspended_until)) || (uExt.is_suspended === 1 && !uExt.suspended_until)) {
          res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
          return;
        }
        db.prepare('UPDATE users SET google_sub = COALESCE(google_sub, ?), email_verified = 1, last_login_at = ? WHERE id = ?').run(
          gData.sub,
          new Date().toISOString(),
          userRow.id
        );
        userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUserRow;
      }

      const replaceSessionId = typeof req.body?.replaceSessionId === 'string' ? req.body.replaceSessionId.trim() : undefined;
      const devSession = issueStudentDeviceSession(userRow.id, req, replaceSessionId);
      if (!devSession.ok) {
        res.status(403).json({
          error: 'Maximum 2 authorized devices are allowed per account. Sign out an existing device below to sign in here.',
          code: 'DEVICE_LIMIT_REACHED',
          activeDevices: devSession.activeDevices,
          maxDevices: MAX_AUTHORIZED_DEVICES,
        });
        return;
      }

      const token = signToken({ sub: userRow.id, role: 'student', sid: devSession.sessionId }, 60 * 60 * 24 * 14);
      setSessionCookie(res, token, req);
      res.json({ token, user: mapUserRow(userRow), activeDevices: devSession.activeDevices });
    } catch {
      res.status(502).json({ error: 'Unable to verify Google Sign-In right now.' });
    }
  });

  app.post('/api/auth/firebase-session', async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const requestedName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
    const targetExam = typeof req.body?.targetExam === 'string' && req.body.targetExam.trim()
      ? req.body.targetExam.trim().slice(0, 50)
      : 'SSC & Railway';

    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    const fbApp = getFirebaseAdminApp();
    if (!fbApp) {
      res.status(503).json({
        error: 'Firebase authentication is not configured on the server.',
        code: 'FIREBASE_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const decoded = await getFirebaseAdminAuth(fbApp).verifyIdToken(idToken);
      const uid = String(decoded.uid || '').trim();
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      const signInProvider = decoded.firebase?.sign_in_provider === 'google.com' ? 'google' : 'password';

      if (!uid || !email) {
        res.status(401).json({ error: 'Verified Firebase account with email is required.' });
        return;
      }

      let userRow = db
        .prepare('SELECT * FROM users WHERE firebase_uid = ? OR google_sub = ? OR LOWER(email) = ?')
        .get(uid, uid, email) as unknown as (DbUserRow & { blocked?: number; suspended_until?: string | null }) | undefined;

      const nowIso = new Date().toISOString();
      const googlePhoto =
        typeof decoded.picture === 'string' && decoded.picture.startsWith('https://')
          ? decoded.picture.slice(0, 480)
          : null;

      if (!userRow) {
        const baseHandle = email.split('@')[0].replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'student';
        let internalHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
        while (db.prepare('SELECT 1 FROM users WHERE LOWER(username) = ?').get(internalHandle)) {
          internalHandle = `${baseHandle}_${crypto.randomBytes(3).toString('hex')}`;
        }
        const id = `stu-${crypto.randomUUID().slice(0, 12)}`;
        const resolvedName =
          requestedName ||
          (typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim().slice(0, 120) : baseHandle);
        const randomPassHash = hashSecret(crypto.randomBytes(24).toString('hex'));

        db.prepare(`
          INSERT INTO users (
            id, username, email, email_verified, google_sub, firebase_uid, auth_provider,
            display_name, avatar_url, password_hash, target_exam, selected_exams_json, exam_onboarding_done, last_login_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?)
        `).run(
          id,
          internalHandle,
          email,
          decoded.email_verified ? 1 : 0,
          signInProvider === 'google' ? uid : null,
          uid,
          signInProvider,
          resolvedName,
          googlePhoto,
          randomPassHash,
          targetExam,
          nowIso,
          nowIso
        );

        userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow & {
          blocked?: number;
          suspended_until?: string | null;
        };
      } else {
        if (userRow.blocked === 1) {
          res.status(403).json({ error: 'Your account has been blocked by an administrator.' });
          return;
        }
        if (userRow.suspended_until && isFutureIso(userRow.suspended_until)) {
          res.status(403).json({
            error: `Your account is temporarily suspended until ${new Date(userRow.suspended_until).toLocaleDateString()}.`,
          });
          return;
        }
        if (userRow.is_suspended === 1 && !userRow.suspended_until) {
          res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
          return;
        }

        const shouldSetAvatar =
          Boolean(googlePhoto) &&
          (!userRow.avatar_url || userRow.avatar_url.startsWith('https://lh3.googleusercontent.com/'));

        db.prepare(`
          UPDATE users
          SET firebase_uid = COALESCE(firebase_uid, ?),
              google_sub = CASE WHEN ? = 'google' THEN COALESCE(google_sub, ?) ELSE google_sub END,
              email_verified = CASE WHEN ? = 1 THEN 1 ELSE email_verified END,
              avatar_url = CASE WHEN ? = 1 THEN ? ELSE avatar_url END,
              last_login_at = ?
          WHERE id = ?
        `).run(
          uid,
          signInProvider,
          uid,
          decoded.email_verified ? 1 : 0,
          shouldSetAvatar ? 1 : 0,
          googlePhoto,
          nowIso,
          userRow.id
        );
        userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id) as unknown as DbUserRow & {
          blocked?: number;
          suspended_until?: string | null;
        };
      }

      const replaceSessionId = typeof req.body?.replaceSessionId === 'string' ? req.body.replaceSessionId.trim() : undefined;
      const devSession = issueStudentDeviceSession(userRow.id, req, replaceSessionId);
      if (!devSession.ok) {
        res.status(403).json({
          error: 'Maximum 2 authorized devices are allowed per account. Sign out an existing device below to sign in here.',
          code: 'DEVICE_LIMIT_REACHED',
          activeDevices: devSession.activeDevices,
          maxDevices: MAX_AUTHORIZED_DEVICES,
        });
        return;
      }

      const token = signToken({ sub: userRow.id, role: 'student', sid: devSession.sessionId }, 60 * 60 * 24 * 14);
      setSessionCookie(res, token, req);
      res.json({
        token,
        user: mapUserRow(userRow),
        activeDevices: devSession.activeDevices,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to verify Firebase session.';
      res.status(401).json({ error: msg.includes('expired') ? 'Firebase session expired. Please sign in again.' : 'Invalid Firebase authentication token.' });
    }
  });

  registerPasswordResetRoutes(app, {
    db,
    sessionSecret: SESSION_SECRET,
    hashPassword: hashSecret,
    getClientIp,
    maskEmail,
  });

  app.post('/api/auth/regenerate-recovery-code', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (userRow.auth_provider !== 'google' && !verifySecret(currentPassword, userRow.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newCode = generateRecoveryCode();
    const newHash = hashSecret(normalizeRecoveryCode(newCode));
    db.prepare(
      'UPDATE users SET recovery_code_hash = ?, recovery_attempts = 0, recovery_locked_until = NULL WHERE id = ?'
    ).run(newHash, userId);

    res.json({
      ok: true,
      recoveryCode: newCode,
      user: mapUserRow({ ...userRow, recovery_code_hash: newHash }),
      message:
        'New Recovery Code generated. Save it safely — without this code, account recovery will NOT be possible.',
    });
  });

  app.post('/api/auth/change-password', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be between 6 and 100 characters.' });
      return;
    }
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (userRow.auth_provider !== 'google' && !verifySecret(currentPassword, userRow.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashSecret(newPassword), userId);
    res.json({ ok: true });
  });

  app.put('/api/auth/exams', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const selectedExams = Array.isArray(req.body?.selectedExams)
      ? req.body.selectedExams
          .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x: string) => x.trim().slice(0, 60))
          .slice(0, 12)
      : [];

    if (selectedExams.length === 0) {
      res.status(400).json({ error: 'Select at least one target exam.' });
      return;
    }
    const targetExam =
      typeof req.body?.targetExam === 'string' && req.body.targetExam.trim()
        ? req.body.targetExam.trim().slice(0, 60)
        : selectedExams.slice(0, 2).join(', ');

    db.prepare(
      'UPDATE users SET selected_exams_json = ?, target_exam = ?, exam_onboarding_done = 1 WHERE id = ?'
    ).run(JSON.stringify(selectedExams), targetExam, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    res.json({ user: mapUserRow(updated) });
  });

  app.put('/api/auth/profile', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const displayNameRaw = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : userRow.display_name;
    if (!displayNameRaw || displayNameRaw.length > 120) {
      res.status(400).json({ error: 'Full Name is required (up to 120 characters).' });
      return;
    }

    let nextPhone = userRow.phone || null;
    if (req.body?.phone !== undefined) {
      const rawPhone = typeof req.body.phone === 'string' ? req.body.phone.trim().replace(/\s+/g, '') : '';
      if (!rawPhone) {
        nextPhone = null;
      } else if (!/^\+?[0-9]{10,15}$/.test(rawPhone)) {
        res.status(400).json({ error: 'Enter a valid 10 to 15 digit phone number.' });
        return;
      } else {
        nextPhone = rawPhone;
      }
    }

    const nextCity =
      req.body?.city !== undefined
        ? (typeof req.body.city === 'string' ? req.body.city.trim().slice(0, 60) : '') || null
        : userRow.city || null;
    const nextBio =
      req.body?.bio !== undefined
        ? (typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 240) : '') || null
        : userRow.bio || null;
    const nextTargetExam =
      typeof req.body?.targetExam === 'string' && req.body.targetExam.trim()
        ? req.body.targetExam.trim().slice(0, 60)
        : userRow.target_exam;

    let nextAvatarUrl = userRow.avatar_url || null;
    const rawAvatarPayload =
      typeof req.body?.avatarBase64 === 'string' && req.body.avatarBase64.trim()
        ? req.body.avatarBase64.trim()
        : typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.trim().startsWith('data:image/')
        ? req.body.avatarUrl.trim()
        : '';

    const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '');

    if (req.body?.removeAvatar === true || req.body?.avatarUrl === null) {
      if (userRow.avatar_url && userRow.avatar_url.startsWith('/uploads/avatars/')) {
        const oldName = path.basename(userRow.avatar_url);
        const oldPath = path.resolve(avatarUploadsDir, oldName);
        if (
          oldName.startsWith(`${safeId}_`) &&
          oldPath.startsWith(avatarUploadsDir + path.sep) &&
          fs.existsSync(oldPath)
        ) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }
      nextAvatarUrl = null;
    } else if (rawAvatarPayload) {
      const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawAvatarPayload);
      if (!m) {
        res.status(400).json({ error: 'Invalid image format. Upload JPG, PNG, or WebP.' });
        return;
      }
      const buf = Buffer.from(m[2], 'base64');
      if (buf.byteLength < 64 || buf.byteLength > 2.5 * 1024 * 1024) {
        res.status(400).json({ error: 'Profile photo must be under 2.5 MB.' });
        return;
      }
      const ext = m[1].includes('png') ? 'png' : m[1].includes('webp') ? 'webp' : 'jpg';
      const fileName = `${safeId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
      const absTarget = path.resolve(avatarUploadsDir, fileName);
      if (!absTarget.startsWith(avatarUploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid avatar target path.' });
        return;
      }
      fs.writeFileSync(absTarget, buf);
      // Remove previous local avatar owned by this user if replaced
      if (userRow.avatar_url && userRow.avatar_url.startsWith('/uploads/avatars/')) {
        const oldName = path.basename(userRow.avatar_url);
        const oldPath = path.resolve(avatarUploadsDir, oldName);
        if (
          oldName.startsWith(`${safeId}_`) &&
          oldPath.startsWith(avatarUploadsDir + path.sep) &&
          fs.existsSync(oldPath)
        ) {
          try {
            fs.unlinkSync(oldPath);
          } catch {
            // ignore
          }
        }
      }
      nextAvatarUrl = `/uploads/avatars/${fileName}`;
    } else if (typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.trim()) {
      const candidate = req.body.avatarUrl.trim().slice(0, 320);
      if (candidate.startsWith('/uploads/avatars/')) {
        const base = path.basename(candidate);
        if (!base.startsWith(`${safeId}_`)) {
          res.status(403).json({ error: 'Cannot assign another user avatar.' });
          return;
        }
        nextAvatarUrl = `/uploads/avatars/${base}`;
      } else if (candidate.startsWith('https://')) {
        nextAvatarUrl = candidate;
      }
    }

    db.prepare(
      'UPDATE users SET display_name = ?, phone = ?, city = ?, bio = ?, target_exam = ?, avatar_url = ? WHERE id = ?'
    ).run(displayNameRaw, nextPhone, nextCity, nextBio, nextTargetExam, nextAvatarUrl, userId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    res.json({ ok: true, user: mapUserRow(updated) });
  });

  app.post('/api/auth/request-email-change', requireStudent, async (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 120) {
      res.status(400).json({ error: 'Enter a valid email / Gmail address.' });
      return;
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (userRow.auth_provider !== 'google' && !verifySecret(currentPassword, userRow.password_hash)) {
      res.status(401).json({ error: 'Current password is required to verify email changes.' });
      return;
    }
    if ((userRow.email || '').toLowerCase() === newEmail) {
      res.status(400).json({ error: 'This email is already linked to your account.' });
      return;
    }

    const clash = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
      .get(newEmail, userId) as { id?: string } | undefined;
    if (clash?.id) {
      res.status(409).json({ error: 'Another student account is already registered with that email.' });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashVerificationCode(code);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const tokenId = `tok_${crypto.randomUUID().slice(0, 12)}`;

    db.prepare('UPDATE users SET pending_email = ? WHERE id = ?').run(newEmail, userId);
    db.prepare(
      `INSERT INTO auth_tokens (id, user_id, email, token_type, code_hash, expires_at, created_at)
       VALUES (?, ?, ?, 'change_email', ?, ?, ?)`
    ).run(tokenId, userId, newEmail, codeHash, expiresAt, nowIso);

    const mail = await sendTransactionalEmail({
      to: newEmail,
      subject: 'Verify your new ExamRatio email address',
      text: `Your ExamRatio email verification code is: ${code}\n\nThis code expires in 15 minutes. Never share it with anyone.`,
    });

    if (!mail.delivered) {
      db.prepare('DELETE FROM auth_tokens WHERE id = ?').run(tokenId);
      res.status(502).json({
        error: mail.error || 'Email delivery service is not configured yet. Configure Resend or SMTP first.',
      });
      return;
    }

    res.json({
      ok: true,
      pendingEmail: newEmail,
      emailDelivered: true,
      message: `Verification code sent to ${newEmail}.`,
    });
  });

  app.post('/api/auth/confirm-email-change', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter the valid 6-digit verification code.' });
      return;
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const targetEmail = newEmail || (userRow.pending_email || '').toLowerCase();
    if (!targetEmail) {
      res.status(400).json({ error: 'No pending email change request found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const tokenRow = db
      .prepare(
        `SELECT * FROM auth_tokens
         WHERE user_id = ? AND LOWER(email) = ? AND token_type = 'change_email' AND used_at IS NULL AND expires_at > ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(userId, targetEmail, nowIso) as { id: string; code_hash: string } | undefined;

    if (!tokenRow || tokenRow.code_hash !== hashVerificationCode(code)) {
      res.status(400).json({ error: 'Invalid or expired verification code.' });
      return;
    }

    const clash = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
      .get(targetEmail, userId) as { id?: string } | undefined;
    if (clash?.id) {
      res.status(409).json({ error: 'This email was recently claimed by another account.' });
      return;
    }

    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
    db.prepare('UPDATE users SET email = ?, pending_email = NULL, email_verified = 1 WHERE id = ?').run(
      targetEmail,
      userId
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    res.json({ ok: true, user: mapUserRow(updated), message: 'Email address verified and updated!' });
  });

  app.put('/api/auth/preferences', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const theme: AppTheme = req.body?.theme === 'dark' ? 'dark' : 'light';
    const language: Language =
      typeof req.body?.language === 'string' && VALID_LANGS.has(req.body.language as Language)
        ? (req.body.language as Language)
        : 'en';
    const soundEnabled = req.body?.soundEnabled !== false;
    const soundVolume = Math.max(0, Math.min(1, Number(req.body?.soundVolume ?? 0.65)));

    const prefs: UserPreferences = { theme, language, soundEnabled, soundVolume };
    db.prepare('UPDATE users SET preferences_json = ? WHERE id = ?').run(JSON.stringify(prefs), userId);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow;
    res.json({ user: mapUserRow(updated) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getBearerToken(req);
    if (token) {
      const payload = verifyToken(token);
      if (payload?.role === 'student' && payload.sid) {
        db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE session_id = ? AND user_id = ?').run(
          new Date().toISOString(),
          payload.sid,
          payload.sub
        );
      }
    }
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  app.get('/api/auth/devices', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    res.json({
      devices: getActiveDevicesForUser(userId, req.authPayload!.sid),
      maxDevices: MAX_AUTHORIZED_DEVICES,
    });
  });

  app.delete('/api/auth/devices/:sessionId', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const sessionId = String(req.params.sessionId || '').trim();
    if (!sessionId) {
      res.status(400).json({ error: 'sessionId is required.' });
      return;
    }
    const result = db
      .prepare('UPDATE user_sessions SET revoked_at = ? WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), sessionId, userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Authorized device session not found.' });
      return;
    }
    const signedOutCurrent = req.authPayload?.sid === sessionId;
    if (signedOutCurrent) {
      clearSessionCookie(res);
    }
    res.json({
      ok: true,
      signedOutCurrent,
      devices: getActiveDevicesForUser(userId, req.authPayload!.sid),
      maxDevices: MAX_AUTHORIZED_DEVICES,
    });
  });

  app.get('/api/auth/me', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as DbUserRow | undefined;
    if (!userRow) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: mapUserRow(userRow),
    });
  });

  // AI Dost Quota, Membership & Tutor Endpoints
  app.get('/api/ai/status', (req, res) => {
    const actor = resolveAiActor(req);
    const quota = getAiQuota(actor);
    const ai = getGeminiClient();
    res.json({
      quota,
      modelConfigured: ai !== null,
    });
  });

  app.post('/api/membership/plan', requireStudent, (req, res) => {
    const plan = req.body?.plan === 'premium' ? 'premium' : req.body?.plan === 'free' ? 'free' : null;
    if (!plan) {
      res.status(400).json({ error: 'Invalid membership plan.' });
      return;
    }

    if (plan === 'premium') {
      res.status(403).json({
        error: 'Premium activation requires verified payment checkout on the Subscription page.',
        code: 'PAYMENT_REQUIRED',
      });
      return;
    }

    const actor = resolveAiActor(req);
    const now = new Date().toISOString();
    if (actor.userId) {
      db.prepare(
        "UPDATE users SET is_premium = 0, subscription_status = 'cancelled' WHERE id = ?"
      ).run(actor.userId);
    } else {
      db.prepare(`
        INSERT INTO ai_guest_memberships (actor_id, is_premium, status, updated_at)
        VALUES (?, 0, 'cancelled', ?)
        ON CONFLICT(actor_id) DO UPDATE SET
          is_premium = 0,
          status = 'cancelled',
          updated_at = excluded.updated_at
      `).run(actor.actorId, now);
    }

    db.prepare(
      "UPDATE subscriptions SET status = 'cancelled', cancelled_at = ? WHERE actor_id = ? AND status = 'active'"
    ).run(now, actor.actorId);

    const updatedActor = resolveAiActor(req);
    const quota = getAiQuota(updatedActor);
    res.json({
      isPremium: updatedActor.isPremium,
      quota,
      subscription: getSubscriptionSnapshot(updatedActor),
    });
  });

  // Subscription, Payment Verification & Free Mock Quota Endpoints
  app.get('/api/subscription/status', (req, res) => {
    const actor = resolveAiActor(req);
    res.json({
      subscription: getSubscriptionSnapshot(actor),
      plans: getSubscriptionPlans(db, false),
      paymentGateway: getPaymentGatewayStatus(),
    });
  });

  app.post('/api/subscription/create-order', requireStudent, async (req, res) => {
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : '';
    const plan = findDynamicPlan(planId, true);
    if (!plan) {
      res.status(400).json({ error: 'Invalid or disabled subscription plan selected.' });
      return;
    }

    const rawUpiApp = typeof req.body?.upiApp === 'string' ? req.body.upiApp.trim() : 'other';
    const upiApp: UpiAppId = VALID_UPI_APPS.has(rawUpiApp as UpiAppId)
      ? (rawUpiApp as UpiAppId)
      : 'other';

    const rz = getRazorpayConfig();
    if (!rz.configured || !rz.keyId || !rz.keySecret) {
      res.status(503).json({
        error:
          `Razorpay checkout requires server API credentials (${rz.missingCredentials.join(', ')}) to accept UPI, Debit/Credit Cards, Net Banking & Wallets.`,
        code: 'PAYMENT_NOT_CONFIGURED',
        merchantUpiId: MERCHANT_UPI_ID,
        missingCredentials: rz.missingCredentials,
      });
      return;
    }

    const actor = resolveAiActor(req);
    const receipt = `er_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');

    try {
      const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: plan.amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            planId: plan.id,
            planName: plan.name,
            actorId: actor.actorId,
            merchantUpiId: MERCHANT_UPI_ID,
            preferredUpiApp: upiApp,
          },
        }),
      });

      const rzData = (await rzRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzRes.ok || !rzData.id) {
        res.status(502).json({
          error: rzData?.error?.description || 'Unable to create payment order with gateway.',
          code: 'GATEWAY_ORDER_FAILED',
        });
        return;
      }

      db.prepare(`
        INSERT INTO payment_orders (
          order_id, actor_id, user_id, plan_id, amount_paise, currency, provider, status, upi_app, created_at
        ) VALUES (?, ?, ?, ?, ?, 'INR', 'razorpay', 'created', ?, ?)
      `).run(
        rzData.id,
        actor.actorId,
        actor.userId,
        plan.id,
        plan.amountPaise,
        upiApp,
        new Date().toISOString()
      );

      res.status(201).json({
        orderId: rzData.id,
        amountPaise: plan.amountPaise,
        currency: 'INR',
        keyId: rz.keyId,
        merchantUpiId: MERCHANT_UPI_ID,
        upiApp,
        plan,
      });
    } catch (err) {
      console.error('Create order failed:', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'Unable to reach payment gateway right now. Please try again.',
        code: 'GATEWAY_UNREACHABLE',
      });
    }
  });

  // Mark an existing checkout order as pending (never unlocks Premium)
  app.post('/api/subscription/payment-pending', requireStudent, (req, res) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!orderId) {
      res.status(400).json({ error: 'orderId is required.' });
      return;
    }
    const actor = resolveAiActor(req);
    const upd = db
      .prepare("UPDATE payment_orders SET status = 'pending' WHERE order_id = ? AND actor_id = ? AND status = 'created'")
      .run(orderId, actor.actorId);
    if (upd.changes === 0) {
      const existing = db
        .prepare('SELECT status FROM payment_orders WHERE order_id = ? AND actor_id = ?')
        .get(orderId, actor.actorId) as { status?: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
    }
    res.json({
      subscription: getSubscriptionSnapshot(actor),
    });
  });

  // Record a client-reported gateway failure on an existing non-paid order (never unlocks Premium)
  app.post('/api/subscription/payment-failed', requireStudent, (req, res) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim().slice(0, 80) : null;
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 240)
        : 'Payment failed or was cancelled before confirmation.';
    if (!orderId) {
      res.status(400).json({ error: 'orderId is required.' });
      return;
    }

    const actor = resolveAiActor(req);
    const existing = db
      .prepare('SELECT status FROM payment_orders WHERE order_id = ? AND actor_id = ?')
      .get(orderId, actor.actorId) as { status?: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (existing.status !== 'paid') {
      db.prepare(
        "UPDATE payment_orders SET status = 'failed', payment_id = COALESCE(?, payment_id), failure_reason = ? WHERE order_id = ? AND actor_id = ? AND status != 'paid'"
      ).run(paymentId, reason, orderId, actor.actorId);
    }
    res.json({
      status: existing.status === 'paid' ? 'paid' : 'failed',
      subscription: getSubscriptionSnapshot(actor),
    });
  });

  // Poll / reconcile order status securely against Razorpay Orders->Payments API
  app.get('/api/subscription/order/:orderId', requireStudent, async (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    if (!orderId) {
      res.status(400).json({ error: 'orderId is required.' });
      return;
    }
    const actor = resolveAiActor(req);
    const orderRow = db
      .prepare('SELECT * FROM payment_orders WHERE order_id = ? AND actor_id = ?')
      .get(orderId, actor.actorId) as
      | {
          order_id: string;
          payment_id: string | null;
          plan_id: SubscriptionPlanId;
          amount_paise: number;
          currency: string;
          status: string;
          failure_reason?: string | null;
        }
      | undefined;

    if (!orderRow) {
      res.status(404).json({ error: 'Payment order not found.' });
      return;
    }

    const rz = getRazorpayConfig();
    if ((orderRow.status === 'created' || orderRow.status === 'pending') && rz.configured && rz.keyId && rz.keySecret) {
      try {
        const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');
        const rzPayRes = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
          { headers: { Authorization: `Basic ${basicAuth}` } }
        );
        if (rzPayRes.ok) {
          const rzPayData = (await rzPayRes.json().catch(() => ({}))) as {
            items?: Array<{
              id?: string;
              amount?: number;
              currency?: string;
              status?: string;
              error_description?: string;
            }>;
          };
          const items = Array.isArray(rzPayData.items) ? rzPayData.items : [];
          const captured = items.find(
            (p) =>
              p.status === 'captured' &&
              Number(p.amount) === Number(orderRow.amount_paise) &&
              p.currency === 'INR'
          );
          if (captured?.id) {
            activateVerifiedSubscription({
              orderId,
              paymentId: captured.id,
            });
          } else if (items.length > 0 && items.every((p) => p.status === 'failed')) {
            const failMsg = items[0]?.error_description || 'Payment declined, failed, or expired.';
            db.prepare(
              "UPDATE payment_orders SET status = 'failed', payment_id = COALESCE(?, payment_id), failure_reason = ? WHERE order_id = ? AND status != 'paid'"
            ).run(items[0]?.id || null, failMsg.slice(0, 240), orderId);
          }
        }
      } catch {
        // Keep current DB status if gateway polling transiently fails
      }
    }

    const refreshedOrder = db
      .prepare('SELECT order_id, payment_id, plan_id, amount_paise, currency, status, upi_app, failure_reason, created_at, paid_at FROM payment_orders WHERE order_id = ?')
      .get(orderId) as {
      order_id: string;
      payment_id: string | null;
      plan_id: SubscriptionPlanId;
      amount_paise: number;
      currency: string;
      status: PaymentOrderStatus;
      upi_app?: UpiAppId | null;
      failure_reason?: string | null;
      created_at: string;
      paid_at: string | null;
    };

    const updatedActor = resolveAiActor(req);
    res.json({
      order: {
        orderId: refreshedOrder.order_id,
        paymentId: refreshedOrder.payment_id,
        planId: refreshedOrder.plan_id,
        planName: findDynamicPlan(refreshedOrder.plan_id, false)?.name || refreshedOrder.plan_id,
        amountPaise: Number(refreshedOrder.amount_paise) || 0,
        currency: refreshedOrder.currency || 'INR',
        status: refreshedOrder.status,
        upiApp: refreshedOrder.upi_app || null,
        failureReason: refreshedOrder.failure_reason || null,
        createdAt: refreshedOrder.created_at,
        paidAt: refreshedOrder.paid_at,
      },
      subscription: getSubscriptionSnapshot(updatedActor),
      quota: getAiQuota(updatedActor),
    });
  });

  app.post('/api/subscription/verify-payment', requireStudent, async (req, res) => {
    const rz = getRazorpayConfig();
    if (!rz.configured || !rz.keyId || !rz.keySecret) {
      res.status(503).json({
        error: 'Payment gateway is not configured on the server.',
        code: 'PAYMENT_NOT_CONFIGURED',
      });
      return;
    }

    const orderId =
      typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
    const paymentId =
      typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
    const signature =
      typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';

    if (!orderId || !paymentId || !signature) {
      res.status(400).json({
        error: 'Missing payment verification parameters.',
        code: 'MISSING_VERIFICATION_FIELDS',
      });
      return;
    }

    const actor = resolveAiActor(req);
    const orderRow = db
      .prepare('SELECT * FROM payment_orders WHERE order_id = ? AND actor_id = ?')
      .get(orderId, actor.actorId) as
      | {
          order_id: string;
          actor_id: string;
          user_id: string | null;
          plan_id: SubscriptionPlanId;
          amount_paise: number;
          currency: string;
          status: string;
        }
      | undefined;

    if (!orderRow) {
      res.status(404).json({
        error: 'Payment order not found for this account.',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    if (orderRow.status === 'paid') {
      const currentActor = resolveAiActor(req);
      res.json({
        verified: true,
        subscription: getSubscriptionSnapshot(currentActor),
        quota: getAiQuota(currentActor),
      });
      return;
    }

    // 1. Cryptographic HMAC-SHA256 signature verification
    const expectedSig = crypto
      .createHmac('sha256', rz.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      db.prepare(
        "UPDATE payment_orders SET status = 'failed', failure_reason = 'Signature verification failed' WHERE order_id = ? AND status != 'paid'"
      ).run(orderId);
      res.status(400).json({
        error: 'Payment signature verification failed.',
        code: 'SIGNATURE_MISMATCH',
      });
      return;
    }

    // 2. Live gateway payment status & amount verification
    const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');
    try {
      const payRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
        {
          headers: { Authorization: `Basic ${basicAuth}` },
        }
      );
      const payData = (await payRes.json().catch(() => ({}))) as {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        error_description?: string;
      };
      const validStatus = payData.status === 'captured';
      if (
        !payRes.ok ||
        payData.id !== paymentId ||
        payData.order_id !== orderId ||
        Number(payData.amount) !== Number(orderRow.amount_paise) ||
        payData.currency !== 'INR' ||
        !validStatus
      ) {
        const nextStatus: PaymentOrderStatus = payData.status === 'failed' ? 'failed' : 'pending';
        const failReason =
          payData.status === 'failed'
            ? payData.error_description || 'Payment failed at gateway.'
            : 'Awaiting settlement confirmation from your bank or payment provider.';
        db.prepare(
          'UPDATE payment_orders SET status = ?, payment_id = ?, failure_reason = ? WHERE order_id = ? AND status != ?'
        ).run(nextStatus, paymentId, failReason.slice(0, 240), orderId, 'paid');

        res.status(nextStatus === 'pending' ? 202 : 400).json({
          error:
            nextStatus === 'pending'
              ? 'Payment is still awaiting bank confirmation. Premium activates automatically once settled.'
              : 'Payment could not be confirmed as captured with Razorpay.',
          code: nextStatus === 'pending' ? 'PAYMENT_PENDING' : 'PAYMENT_NOT_CAPTURED',
          subscription: getSubscriptionSnapshot(actor),
        });
        return;
      }
    } catch {
      res.status(502).json({
        error: 'Unable to confirm payment status with gateway.',
        code: 'GATEWAY_VERIFY_ERROR',
      });
      return;
    }

    const activated = activateVerifiedSubscription({
      orderId,
      paymentId,
      signature,
      verifiedAtMs: Date.now(),
    });
    if (!activated.ok) {
      res.status(500).json({
        error: 'Failed to activate subscription after verification.',
        detail: activated.error,
      });
      return;
    }

    const updatedActor = resolveAiActor(req);
    res.json({
      verified: true,
      subscription: getSubscriptionSnapshot(updatedActor),
      quota: getAiQuota(updatedActor),
    });
  });

  // Verify a Razorpay Payment Link transaction via Payment ID (pay_...) & Razorpay Payments API
  app.post('/api/subscription/verify-payment-link', requireStudent, async (req, res) => {
    const rz = getRazorpayConfig();
    if (!rz.configured || !rz.keyId || !rz.keySecret) {
      res.status(503).json({
        error: 'Payment gateway API credentials are not configured on the server.',
        code: 'PAYMENT_NOT_CONFIGURED',
      });
      return;
    }

    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : '';
    const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!/^pay_[a-zA-Z0-9]{6,40}$/.test(paymentId)) {
      res.status(400).json({
        error: 'Please enter a valid Razorpay Payment ID starting with pay_ (from your payment receipt email/SMS).',
      });
      return;
    }

    const actor = resolveAiActor(req);
    let targetActorId = actor.actorId;
    let targetUserId = actor.userId;

    if (!targetUserId && emailInput) {
      const u = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(emailInput) as
        | { id?: string }
        | undefined;
      if (u?.id) {
        targetUserId = u.id;
        targetActorId = `user:${u.id}`;
      }
    }

    const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');
    try {
      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Basic ${basicAuth}` },
      });
      const payData = (await payRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        email?: string;
        error?: { description?: string };
      };

      if (!payRes.ok || payData.id !== paymentId) {
        res.status(404).json({
          error: payData?.error?.description || 'Payment ID was not found on Razorpay.',
        });
        return;
      }

      if (payData.status !== 'captured') {
        res.status(400).json({
          error: `Payment status is "${payData.status || 'pending'}". Membership activates only for captured/successful payments.`,
        });
        return;
      }

      if (payData.currency !== 'INR') {
        res.status(400).json({ error: 'Only INR payments are supported.' });
        return;
      }

      const paidAmount = Number(payData.amount || 0);
      const plans = getSubscriptionPlans(db, true);
      const plan =
        (planId ? plans.find((p) => p.id === planId && Number(p.amountPaise) === paidAmount) : undefined) ||
        plans.find((p) => Number(p.amountPaise) === paidAmount);

      if (!plan) {
        res.status(400).json({
          error: `Paid amount (₹${Math.round(paidAmount / 100)}) does not match any active subscription plan.`,
        });
        return;
      }

      // Check existing owner if payment was already credited to another account
      const dupPay = db
        .prepare("SELECT actor_id, status FROM payment_orders WHERE payment_id = ? AND status = 'paid'")
        .get(paymentId) as { actor_id?: string; status?: string } | undefined;
      if (dupPay?.status === 'paid' && dupPay.actor_id && dupPay.actor_id !== targetActorId) {
        res.status(409).json({
          error: 'This Payment ID has already been activated on another ExamRatio account. Contact jihaha909@gmail.com for assistance.',
        });
        return;
      }

      if (!targetUserId && payData.email) {
        const uByPayEmail = db
          .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
          .get(payData.email.trim().toLowerCase()) as { id?: string } | undefined;
        if (uByPayEmail?.id) {
          targetUserId = uByPayEmail.id;
          targetActorId = `user:${uByPayEmail.id}`;
        }
      }

      const activated = activatePaymentLinkPurchase({
        paymentId,
        plan,
        actorId: targetActorId,
        userId: targetUserId,
      });

      if (!activated.ok) {
        res.status(409).json({ error: activated.error });
        return;
      }

      const updatedActor = resolveAiActor(req);
      res.json({
        verified: true,
        alreadyPaid: activated.alreadyPaid,
        planName: plan.name,
        subscription: getSubscriptionSnapshot(updatedActor),
        quota: getAiQuota(updatedActor),
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach Razorpay API right now. Please try again.' });
    }
  });

  app.post('/api/subscription/cancel', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const nowIso = new Date().toISOString();

    const latestSub = db
      .prepare("SELECT id, status FROM subscriptions WHERE actor_id = ? AND status = 'active' ORDER BY started_at DESC LIMIT 1")
      .get(actor.actorId) as { id: string; status: string } | undefined;

    if (!actor.isPremium || !latestSub) {
      res.status(400).json({ error: 'No active subscription found to manage.' });
      return;
    }

    db.prepare("UPDATE subscriptions SET status = 'cancelled', cancelled_at = ? WHERE id = ?").run(
      nowIso,
      latestSub.id
    );

    if (actor.userId) {
      db.prepare("UPDATE users SET subscription_status = 'cancelled' WHERE id = ?").run(actor.userId);
    } else {
      db.prepare("UPDATE ai_guest_memberships SET status = 'cancelled', updated_at = ? WHERE actor_id = ?").run(
        nowIso,
        actor.actorId
      );
    }

    const updatedActor = resolveAiActor(req);
    res.json({
      subscription: getSubscriptionSnapshot(updatedActor),
      quota: getAiQuota(updatedActor),
    });
  });

  app.post('/api/mocks/authorize', requireStudent, (req, res) => {
    const boardRaw = typeof req.body?.board === 'string' ? req.body.board.trim().toLowerCase() : '';
    const board: MockBoard | null =
      boardRaw === 'ssc' ? 'ssc' : boardRaw === 'railway' ? 'railway' : boardRaw === 'other' ? 'other' : null;
    if (!board) {
      res.status(400).json({ error: 'Invalid mock board. Choose "ssc", "railway", or "other".' });
      return;
    }

    const actor = resolveAiActor(req);
    const nowIso = new Date().toISOString();
    if (actor.isPremium) {
      const tokenId = `mk-${crypto.randomUUID().slice(0, 12)}`;
      db.prepare(
        'INSERT INTO mock_authorizations (token_id, actor_id, board, is_premium, consumed, issued_at) VALUES (?, ?, ?, 1, 0, ?)'
      ).run(tokenId, actor.actorId, board, nowIso);
      const mockToken = signToken({ sub: tokenId, role: 'mock' }, 60 * 60 * 4);
      res.json({
        allowed: true,
        isPremium: true,
        board,
        mockToken,
        subscription: getSubscriptionSnapshot(actor),
      });
      return;
    }

    const limit = board === 'ssc' ? FREE_SSC_MOCK_LIMIT : FREE_RAILWAY_MOCK_LIMIT;
    const row = db
      .prepare('SELECT used_count FROM mock_quota_usage WHERE actor_id = ? AND board = ?')
      .get(actor.actorId, board) as { used_count?: number } | undefined;
    const used = Number(row?.used_count || 0);

    if (used >= limit) {
      res.status(403).json({
        allowed: false,
        code: 'MOCK_LIMIT_REACHED',
        board,
        error:
          board === 'ssc'
            ? 'Your 1 free SSC mock test has been used. Upgrade to Premium for unlimited SSC mock tests.'
            : 'Your 1 free Railway mock test has been used. Upgrade to Premium for unlimited Railway mock tests.',
        subscription: getSubscriptionSnapshot(actor),
      });
      return;
    }

    const tokenId = `mk-${crypto.randomUUID().slice(0, 12)}`;
    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO mock_quota_usage (actor_id, board, used_count, last_used_at)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(actor_id, board) DO UPDATE SET
          used_count = used_count + 1,
          last_used_at = excluded.last_used_at
      `).run(actor.actorId, board, nowIso);

      db.prepare(
        'INSERT INTO mock_authorizations (token_id, actor_id, board, is_premium, consumed, issued_at) VALUES (?, ?, ?, 0, 0, ?)'
      ).run(tokenId, actor.actorId, board, nowIso);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to authorize mock test.' });
      return;
    }

    const mockToken = signToken({ sub: tokenId, role: 'mock' }, 60 * 60 * 4);
    res.json({
      allowed: true,
      isPremium: false,
      board,
      mockToken,
      subscription: getSubscriptionSnapshot(actor),
    });
  });

  // Streaming SSE AI Dost Tutor endpoint (low latency incremental output)
  app.post('/api/ai/explain-stream', requireStudent, async (req, res) => {
    const actor = resolveAiActor(req);
    const currentQuota = getAiQuota(actor);

    if (!currentQuota.isPremium && currentQuota.remaining !== null && currentQuota.remaining <= 0) {
      res.status(429).json({
        error: 'Daily free VEDA AI limit reached (5/5 today). Upgrade to ExamRatio Premium Pass for unlimited explanations.',
        code: 'FREE_QUOTA_EXCEEDED',
        quota: currentQuota,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'VEDA AI is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.',
        code: 'AI_NOT_CONFIGURED',
        quota: currentQuota,
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const mode: AiExplainMode =
      typeof body.mode === 'string' && VALID_AI_MODES.has(body.mode as AiExplainMode)
        ? (body.mode as AiExplainMode)
        : 'step_by_step';
    const lang: Language =
      typeof body.lang === 'string' && VALID_LANGS.has(body.lang as Language)
        ? (body.lang as Language)
        : 'en';
    const preferHinglish = typeof body.preferHinglish === 'boolean' ? body.preferHinglish : true;

    const parsedMessages = parseAiMessagesToContents(body.messages, mode);
    if (!parsedMessages.ok) {
      res.status(400).json({ error: parsedMessages.error });
      return;
    }

    const controller = new AbortController();
    const prevController = aiActiveControllers.get(actor.actorId);
    if (prevController) {
      prevController.abort();
    }
    aiActiveControllers.set(actor.actorId, controller);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.socket?.setNoDelay?.(true);
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };
    writeEvent({ type: 'status', phase: 'connected' });

    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const systemInstruction = buildAiDostSystemInstruction({ lang, mode, preferHinglish });
      const { model, thinkingLevel } = selectAiModelConfig(mode, parsedMessages.hasImage);

      const stream = await ai.models.generateContentStream({
        model,
        contents: parsedMessages.contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel },
          abortSignal: controller.signal,
        },
      });

      let fullText = '';
      for await (const chunk of stream) {
        if (controller.signal.aborted) break;
        const delta = typeof chunk.text === 'string' ? chunk.text : '';
        if (delta) {
          fullText += delta;
          writeEvent({ type: 'chunk', text: delta });
        }
      }

      if (!controller.signal.aborted) {
        if (!fullText.trim()) {
          writeEvent({
            type: 'error',
            code: 'AI_EMPTY_RESPONSE',
            error: 'Model returned an empty response. Please retry.',
            quota: currentQuota,
          });
        } else {
          const updatedQuota = incrementAiUsage(actor);
          logApiUsage('ai_solutions_stream', model, Math.round((JSON.stringify(parsedMessages.contents).length + fullText.length) / 4));
          writeEvent({ type: 'done', quota: updatedQuota, model });
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('AI Dost stream error:', msg);
        if (msg.includes('403') || msg.toLowerCase().includes('api key')) {
          writeEvent({
            type: 'error',
            code: 'AI_AUTH_ERROR',
            error: 'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
            quota: currentQuota,
          });
        } else if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate')) {
          writeEvent({
            type: 'error',
            code: 'UPSTREAM_RATE_LIMIT',
            error: 'AI service is busy due to API rate limits. Please wait a few seconds and try again.',
            quota: currentQuota,
          });
        } else {
          writeEvent({
            type: 'error',
            code: 'AI_UPSTREAM_ERROR',
            error: 'Unable to get an explanation from AI Dost right now. Please try again in a moment.',
            quota: currentQuota,
          });
        }
      }
    } finally {
      if (aiActiveControllers.get(actor.actorId) === controller) {
        aiActiveControllers.delete(actor.actorId);
      }
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/ai/explain', requireStudent, async (req, res) => {
    const actor = resolveAiActor(req);
    const currentQuota = getAiQuota(actor);

    if (!currentQuota.isPremium && currentQuota.remaining !== null && currentQuota.remaining <= 0) {
      res.status(429).json({
        error: 'Daily free VEDA AI limit reached (5/5 today). Upgrade to ExamRatio Premium Pass for unlimited explanations.',
        code: 'FREE_QUOTA_EXCEEDED',
        quota: currentQuota,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'VEDA AI is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.',
        code: 'AI_NOT_CONFIGURED',
        quota: currentQuota,
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const mode: AiExplainMode =
      typeof body.mode === 'string' && VALID_AI_MODES.has(body.mode as AiExplainMode)
        ? (body.mode as AiExplainMode)
        : 'step_by_step';

    const lang: Language =
      typeof body.lang === 'string' && VALID_LANGS.has(body.lang as Language)
        ? (body.lang as Language)
        : 'en';

    const preferHinglish = typeof body.preferHinglish === 'boolean' ? body.preferHinglish : true;

    const parsedMessages = parseAiMessagesToContents(body.messages, mode);
    if (!parsedMessages.ok) {
      res.status(400).json({ error: parsedMessages.error });
      return;
    }

    const systemInstruction = buildAiDostSystemInstruction({ lang, mode, preferHinglish });
    const { model, thinkingLevel } = selectAiModelConfig(mode, parsedMessages.hasImage);

    try {
      const reply = await generateAiDostWithRetry(
        ai,
        parsedMessages.contents,
        systemInstruction,
        model,
        thinkingLevel
      );
      const updatedQuota = incrementAiUsage(actor);
      logApiUsage('ai_solutions', model, Math.round((JSON.stringify(parsedMessages.contents).length + reply.length) / 4));
      res.json({
        reply,
        quota: updatedQuota,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('AI Dost Gemini error:', msg);

      if (msg.includes('403') || msg.toLowerCase().includes('api key')) {
        res.status(502).json({
          error: 'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
          code: 'AI_AUTH_ERROR',
          quota: currentQuota,
        });
        return;
      }

      if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('rate')) {
        res.status(429).json({
          error: 'AI service is busy due to API rate limits. Please wait a few seconds and try again.',
          code: 'UPSTREAM_RATE_LIMIT',
          quota: currentQuota,
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to get an explanation from AI Dost right now. Please try again in a moment.',
        code: 'AI_UPSTREAM_ERROR',
        quota: currentQuota,
      });
    }
  });

  // Student Progress Persistence Routes
  app.get('/api/progress', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const attempts = db
      .prepare('SELECT question_id, is_correct, selected_index, mode, time_spent_sec, attempted_at FROM student_attempts WHERE user_id = ? ORDER BY attempted_at DESC LIMIT 1000')
      .all(userId) as Array<{
      question_id: string;
      is_correct: number;
      selected_index: number;
      mode: string;
      time_spent_sec: number;
      attempted_at: string;
    }>;

    const wrongQuestions = db
      .prepare('SELECT question_id, wrong_count, last_wrong_at FROM wrong_questions WHERE user_id = ? ORDER BY last_wrong_at DESC')
      .all(userId) as Array<{ question_id: string; wrong_count: number; last_wrong_at: string }>;

    const bookmarks = db
      .prepare('SELECT question_id FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Array<{ question_id: string }>;

    const mockRows = db
      .prepare('SELECT * FROM mock_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 100')
      .all(userId) as Array<{
      id: string;
      title: string;
      subjects: string;
      total_questions: number;
      attempted_count: number;
      correct_count: number;
      incorrect_count: number;
      score: number;
      max_score: number;
      accuracy: number;
      duration_sec: number;
      time_taken_sec: number;
      details_json: string;
      completed_at: string;
      exam_code?: string;
      normalized_score?: number;
      paper_type?: string;
    }>;

    const studyGoalRows = db
      .prepare('SELECT id, title, goal_type, subject, topic, target_count, week_start, week_end, created_at FROM study_goals WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(userId) as Array<{
      id: string;
      title: string;
      goal_type: string;
      subject: string | null;
      topic: string | null;
      target_count: number;
      week_start: string;
      week_end: string;
      created_at: string;
    }>;

    res.json({
      attempts: attempts.map((a) => ({
        questionId: a.question_id,
        isCorrect: a.is_correct === 1,
        selectedIndex: a.selected_index,
        mode: a.mode as PracticeMode,
        timeSpentSec: a.time_spent_sec,
        attemptedAt: a.attempted_at,
      })),
      wrongQuestions: wrongQuestions.map((w) => ({
        questionId: w.question_id,
        wrongCount: w.wrong_count,
        lastWrongAt: w.last_wrong_at,
      })),
      bookmarks: bookmarks.map((b) => b.question_id),
      mockHistory: mockRows.map((m) => ({
        id: m.id,
        title: m.title,
        subjects: JSON.parse(m.subjects) as SubjectKey[],
        totalQuestions: m.total_questions,
        attemptedCount: m.attempted_count,
        correctCount: m.correct_count,
        incorrectCount: m.incorrect_count,
        score: m.score,
        maxScore: m.max_score,
        accuracy: m.accuracy,
        durationSec: m.duration_sec,
        timeTakenSec: m.time_taken_sec,
        details: JSON.parse(m.details_json),
        completedAt: m.completed_at,
        examCode: m.exam_code || undefined,
        paperType: (m.paper_type || undefined) as MockAttempt['paperType'],
        normalizedScore:
          typeof m.normalized_score === 'number' && m.normalized_score > 0
            ? m.normalized_score
            : m.max_score > 0
              ? Math.round(Math.max(0, (m.score * 10000) / m.max_score)) / 100
              : 0,
      })),
      studyGoals: studyGoalRows.map((g) => ({
        id: g.id,
        title: g.title,
        goalType: g.goal_type === 'mock' ? 'mock' : 'topic',
        subject: g.subject ? (g.subject as SubjectKey) : null,
        topic: g.topic || null,
        targetCount: g.target_count,
        weekStart: g.week_start,
        weekEnd: g.week_end,
        createdAt: g.created_at,
      })),
    });
  });

  app.post('/api/progress/attempt', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId.trim() : '';
    const isCorrect = Boolean(req.body?.isCorrect);
    const selectedIndex = Number(req.body?.selectedIndex);
    const mode = typeof req.body?.mode === 'string' && VALID_MODES.has(req.body.mode as PracticeMode) ? req.body.mode : 'practice';
    const timeSpentSec = Math.max(0, Math.min(3600, Math.floor(Number(req.body?.timeSpentSec) || 0)));
    const attemptedAt = new Date().toISOString();

    if (!questionId || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      res.status(400).json({ error: 'Invalid attempt payload.' });
      return;
    }

    db.prepare(`
      INSERT INTO student_attempts (user_id, question_id, is_correct, selected_index, mode, time_spent_sec, attempted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, questionId, isCorrect ? 1 : 0, selectedIndex, mode, timeSpentSec, attemptedAt);

    if (!isCorrect) {
      db.prepare(`
        INSERT INTO wrong_questions (user_id, question_id, wrong_count, last_wrong_at)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(user_id, question_id) DO UPDATE SET
          wrong_count = wrong_count + 1,
          last_wrong_at = excluded.last_wrong_at
      `).run(userId, questionId, attemptedAt);
    }

    res.status(201).json({ ok: true });
  });

  app.delete('/api/progress/wrong/:questionId', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const questionId = String(req.params.questionId || '').trim();
    db.prepare('DELETE FROM wrong_questions WHERE user_id = ? AND question_id = ?').run(userId, questionId);
    res.json({ ok: true });
  });

  app.post('/api/progress/bookmark', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId.trim() : '';
    const bookmarked = Boolean(req.body?.bookmarked);
    if (!questionId) {
      res.status(400).json({ error: 'questionId required.' });
      return;
    }
    if (bookmarked) {
      db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, question_id, created_at) VALUES (?, ?, ?)').run(
        userId,
        questionId,
        new Date().toISOString()
      );
    } else {
      db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND question_id = ?').run(userId, questionId);
    }
    res.json({ ok: true });
  });

  app.post('/api/progress/mock', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const mock = req.body as MockAttempt;
    if (!mock || typeof mock.id !== 'string' || !Array.isArray(mock.details)) {
      res.status(400).json({ error: 'Invalid mock attempt payload.' });
      return;
    }

    // Backend enforcement: non-Premium students cannot exceed 2 total free mock tests (1 SSC + 1 Railway)
    // unless holding a valid unused mock authorization token issued by /api/mocks/authorize.
    const actor = resolveAiActor(req);
    const isDailyFree20 = mock.paperType === 'daily_free_20' || String(mock.id).startsWith('dfree-');
    if (!actor.isPremium && !isDailyFree20) {
      let authorizedViaToken = false;
      if (typeof mock.mockToken === 'string' && mock.mockToken.trim()) {
        const parsedMock = verifyToken(mock.mockToken.trim());
        if (parsedMock && parsedMock.role === 'mock') {
          const authRow = db
            .prepare('SELECT token_id, actor_id, consumed FROM mock_authorizations WHERE token_id = ?')
            .get(parsedMock.sub) as
            | { token_id: string; actor_id: string; consumed: number }
            | undefined;
          if (authRow && !authRow.consumed && (authRow.actor_id === actor.actorId || authRow.actor_id.startsWith('guest:'))) {
            authorizedViaToken = true;
            db.prepare('UPDATE mock_authorizations SET consumed = 1, consumed_at = ? WHERE token_id = ?').run(
              new Date().toISOString(),
              authRow.token_id
            );
          }
        }
      }

      if (!authorizedViaToken) {
        const countRow = db
          .prepare('SELECT COUNT(*) AS cnt FROM mock_attempts WHERE user_id = ?')
          .get(userId) as { cnt: number };
        if (Number(countRow?.cnt || 0) >= FREE_SSC_MOCK_LIMIT + FREE_RAILWAY_MOCK_LIMIT) {
          res.status(403).json({
            error: 'Free mock test limit reached (2/2). Upgrade to Premium to save and take unlimited mock tests.',
            code: 'MOCK_LIMIT_REACHED',
          });
          return;
        }
      }
    }

    const prevBestRow = db
      .prepare('SELECT MAX(score) AS best FROM mock_attempts WHERE user_id = ?')
      .get(userId) as { best: number | null } | undefined;
    const previousBestScore = typeof prevBestRow?.best === 'number' ? prevBestRow.best : null;

    const completedAt = mock.completedAt || new Date().toISOString();
    const rawScore = Number(mock.score) || 0;
    const maxScore = Number(mock.maxScore) || 0;
    const normalizedScore =
      typeof mock.normalizedScore === 'number' && Number.isFinite(mock.normalizedScore)
        ? Math.max(0, Math.round(mock.normalizedScore * 100) / 100)
        : maxScore > 0
          ? Math.max(0, Math.round((rawScore * 10000) / maxScore) / 100)
          : 0;
    const examCode = typeof mock.examCode === 'string' ? mock.examCode.trim().slice(0, 48) : '';
    const paperType = typeof mock.paperType === 'string' ? mock.paperType.trim().slice(0, 32) : 'custom_mock';

    db.prepare(`
      INSERT OR REPLACE INTO mock_attempts (
        id, user_id, title, subjects, total_questions, attempted_count,
        correct_count, incorrect_count, score, max_score, accuracy,
        duration_sec, time_taken_sec, details_json, completed_at,
        exam_code, normalized_score, paper_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      mock.id.slice(0, 80),
      userId,
      String(mock.title || 'Mock Test').slice(0, 120),
      JSON.stringify(Array.isArray(mock.subjects) ? mock.subjects : []),
      Number(mock.totalQuestions) || 0,
      Number(mock.attemptedCount) || 0,
      Number(mock.correctCount) || 0,
      Number(mock.incorrectCount) || 0,
      rawScore,
      maxScore,
      Number(mock.accuracy) || 0,
      Number(mock.durationSec) || 0,
      Number(mock.timeTakenSec) || 0,
      JSON.stringify(mock.details),
      completedAt,
      examCode,
      normalizedScore,
      paperType
    );

    const insertAttempt = db.prepare(`
      INSERT INTO student_attempts (user_id, question_id, is_correct, selected_index, mode, time_spent_sec, attempted_at)
      VALUES (?, ?, ?, ?, 'mock', 0, ?)
    `);
    const upsertWrong = db.prepare(`
      INSERT INTO wrong_questions (user_id, question_id, wrong_count, last_wrong_at)
      VALUES (?, ?, 1, ?)
      ON CONFLICT(user_id, question_id) DO UPDATE SET
        wrong_count = wrong_count + 1,
        last_wrong_at = excluded.last_wrong_at
    `);

    for (const d of mock.details) {
      if (d.selectedIndex !== null && d.selectedIndex >= 0 && d.selectedIndex <= 3) {
        insertAttempt.run(userId, d.questionId, d.isCorrect ? 1 : 0, d.selectedIndex, completedAt);
        if (!d.isCorrect) {
          upsertWrong.run(userId, d.questionId, completedAt);
        }
      }
    }

    const newlyUnlockedAchievements = evaluateAndUnlockAchievements(db, userId, {
      latestScore: rawScore,
      previousBestScore,
      completedDailyFree: isDailyFree20,
    });
    const globalSnap = snapshotUserRankHistory(db, userId, 'all', 'all');
    if (examCode) {
      snapshotUserRankHistory(db, userId, 'all', examCode);
    }

    res.status(201).json({
      ok: true,
      newlyUnlockedAchievements,
      leaderboardRank: globalSnap.newRank,
      previousRank: globalSnap.previousRank,
      rankImprovement: globalSnap.rankImprovement,
      normalizedScore,
    });
  });

  app.post('/api/progress/goals', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim().slice(0, 64) : '';
    const goalTypeRaw = req.body?.goalType;
    const goalType: StudyGoalType = goalTypeRaw === 'mock' ? 'mock' : 'topic';
    const rawSubject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const subject: SubjectKey | null = VALID_SUBJECTS.has(rawSubject as SubjectKey)
      ? (rawSubject as SubjectKey)
      : null;
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 80) : null;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const targetCount = Math.floor(Number(req.body?.targetCount));
    const weekStart = typeof req.body?.weekStart === 'string' ? req.body.weekStart.trim() : '';
    const weekEnd = typeof req.body?.weekEnd === 'string' ? req.body.weekEnd.trim() : '';
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (!title || !Number.isInteger(targetCount) || targetCount < 1 || targetCount > 500) {
      res.status(400).json({ error: 'Valid goal title and target count (1-500) are required.' });
      return;
    }
    if (!datePattern.test(weekStart) || !datePattern.test(weekEnd) || weekEnd < weekStart) {
      res.status(400).json({ error: 'Valid weekStart and weekEnd dates (YYYY-MM-DD) are required.' });
      return;
    }
    if (goalType === 'topic' && (!subject || !topic)) {
      res.status(400).json({ error: 'Topic goals require a valid subject and topic.' });
      return;
    }

    const id = rawId || `goal-${crypto.randomUUID().slice(0, 12)}`;
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT OR REPLACE INTO study_goals (
        id, user_id, title, goal_type, subject, topic, target_count, week_start, week_end, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, title, goalType, subject, topic || null, targetCount, weekStart, weekEnd, createdAt);

    res.status(201).json({
      goal: {
        id,
        title,
        goalType,
        subject,
        topic: topic || null,
        targetCount,
        weekStart,
        weekEnd,
        createdAt,
      },
    });
  });

  app.delete('/api/progress/goals/:goalId', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authPayload!.sub;
    const goalId = String(req.params.goalId || '').trim();
    if (!goalId) {
      res.status(400).json({ error: 'goalId required.' });
      return;
    }
    db.prepare('DELETE FROM study_goals WHERE user_id = ? AND id = ?').run(userId, goalId);
    res.json({ ok: true });
  });

  // Vite middleware in dev, static serving in standalone production (Vercel serves dist/ statically)
  if (!IS_VERCEL) {
    if (!IS_PROD) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

let cachedAppPromise: Promise<Express> | null = null;

export function getExamRatioApp(): Promise<Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = createServerApp().catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

if (!IS_VERCEL && process.env.EXAMRATIO_NO_LISTEN !== '1') {
  getExamRatioApp()
    .then((app) => {
      app.listen(PORT, HOST, () => {
        console.log(`ExamRatio server running on http://${HOST}:${PORT}`);
        startCurrentAffairsScheduler(
          db,
          getGeminiClient,
          (tokens) => logApiUsage('current_affairs_ingestion', 'gemini-3.1-flash-lite', tokens),
          () => clearCaPdfCache()
        );
        startStudyMaterialWarmup(db);
        startAiAutomationScheduler(db, {
          requireAdmin,
          getGeminiClient,
          logApiUsage,
        });
        startGovtJobsScheduler(db, getGeminiClient);
        setTimeout(() => {
          try {
            pruneExpiredDailyPapers(db);
            getOrBuildDailyFree20Paper(db);
            runYearlyPyqAutomationRefresh(db);
          } catch (err) {
            console.error('Daily paper warmup warning:', err);
          }
        }, 6500);
      });
    })
    .catch((err) => {
      console.error('Failed to start ExamRatio server:', err);
      process.exit(1);
    });
}
