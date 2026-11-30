import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { Express, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type {
  DeveloperIntegrationsState,
  RemoteAppConfig,
  ThemeTokens,
} from '../src/types/exam.ts';
import { getClientIp, getRemoteAppConfig, recordAuditLog } from './controlCenter.ts';
import { DB_PATH } from './paths.ts';

export interface IntegrationsDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  getGeminiClient: () => GoogleGenAI | null;
}

interface IntegrationStoreRow {
  category: string;
  config_json: string;
  encrypted_secrets: string | null;
  enabled: number;
  updated_at: string;
}

function getOrCreateEncryptionKey(db: DatabaseSync): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(`examratio_int_${envSecret}`).digest();
  }
  const existing = db
    .prepare("SELECT value FROM admin_config WHERE key = 'integrations_enc_key'")
    .get() as { value?: string } | undefined;
  if (existing?.value && existing.value.length === 64) {
    return Buffer.from(existing.value, 'hex');
  }
  const freshHex = crypto.randomBytes(32).toString('hex');
  db.prepare(
    `INSERT INTO admin_config (key, value) VALUES ('integrations_enc_key', ?)
     ON CONFLICT(key) DO NOTHING`
  ).run(freshHex);
  const stored = db
    .prepare("SELECT value FROM admin_config WHERE key = 'integrations_enc_key'")
    .get() as { value: string };
  return Buffer.from(stored.value, 'hex');
}

function encryptSecrets(db: DatabaseSync, obj: Record<string, string>): string {
  const key = getOrCreateEncryptionKey(db);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(obj), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecrets(db: DatabaseSync, payload: string | null | undefined): Record<string, string> {
  if (!payload) return {};
  const parts = payload.split(':');
  if (parts.length !== 3) return {};
  try {
    const key = getOrCreateEncryptionKey(db);
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const ciphertext = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function maskSecretValue(val: string | null | undefined): string | null {
  const s = String(val || '').trim();
  if (!s) return null;
  if (s.length <= 6) return '••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function isConfiguredVal(val: string | null | undefined): boolean {
  const s = (val || '').trim();
  return Boolean(s && !s.startsWith('MY_') && !s.includes('placeholder'));
}

export function initIntegrationsSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS server_integrations (
      category TEXT PRIMARY KEY,
      config_json TEXT NOT NULL DEFAULT '{}',
      encrypted_secrets TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
  `);
}

function getCategoryRow(db: DatabaseSync, category: string): IntegrationStoreRow | undefined {
  return db
    .prepare('SELECT * FROM server_integrations WHERE category = ?')
    .get(category) as IntegrationStoreRow | undefined;
}

function upsertCategoryRow(
  db: DatabaseSync,
  category: string,
  configObj: Record<string, unknown>,
  secretsObj: Record<string, string> | null,
  enabled: boolean
): void {
  const cur = getCategoryRow(db, category);
  let mergedSecrets: Record<string, string> = decryptSecrets(db, cur?.encrypted_secrets);
  if (secretsObj) {
    for (const [k, v] of Object.entries(secretsObj)) {
      if (v === '__CLEAR__') {
        delete mergedSecrets[k];
      } else if (v && !v.includes('••••')) {
        mergedSecrets[k] = v;
      }
    }
  }
  const encrypted = Object.keys(mergedSecrets).length > 0 ? encryptSecrets(db, mergedSecrets) : null;
  db.prepare(
    `INSERT INTO server_integrations (category, config_json, encrypted_secrets, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(category) DO UPDATE SET
       config_json = excluded.config_json,
       encrypted_secrets = excluded.encrypted_secrets,
       enabled = excluded.enabled,
       updated_at = excluded.updated_at`
  ).run(category, JSON.stringify(configObj), encrypted, enabled ? 1 : 0, new Date().toISOString());
}

export function getEffectiveRazorpayConfig(db: DatabaseSync): {
  configured: boolean;
  webhookConfigured: boolean;
  source: 'database' | 'env' | 'none';
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
  merchantUpiId: string;
  enabled: boolean;
  missingCredentials: string[];
} {
  const row = getCategoryRow(db, 'payment');
  const cfg = (() => {
    try {
      return row?.config_json ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const secrets = decryptSecrets(db, row?.encrypted_secrets);

  const dbEnabled = row ? row.enabled === 1 : true;
  const dbKeyId = typeof cfg.keyId === 'string' && isConfiguredVal(cfg.keyId) ? cfg.keyId.trim() : '';
  const dbKeySecret = isConfiguredVal(secrets.keySecret) ? secrets.keySecret.trim() : '';
  const dbWebhookSecret = isConfiguredVal(secrets.webhookSecret) ? secrets.webhookSecret.trim() : '';
  const dbUpi = typeof cfg.merchantUpiId === 'string' && cfg.merchantUpiId.trim() ? cfg.merchantUpiId.trim() : '';

  const envKeyId = isConfiguredVal(process.env.RAZORPAY_KEY_ID) ? process.env.RAZORPAY_KEY_ID!.trim() : '';
  const envKeySecret = isConfiguredVal(process.env.RAZORPAY_KEY_SECRET) ? process.env.RAZORPAY_KEY_SECRET!.trim() : '';
  const envWebhook = isConfiguredVal(process.env.RAZORPAY_WEBHOOK_SECRET)
    ? process.env.RAZORPAY_WEBHOOK_SECRET!.trim()
    : '';
  const envUpi = process.env.MERCHANT_UPI_ID?.trim() || 'mikeyhume1@okaxis';

  const useDb = dbEnabled && Boolean(dbKeyId && dbKeySecret);
  const keyId = (useDb ? dbKeyId : envKeyId) || dbKeyId || null;
  const keySecret = (useDb ? dbKeySecret : envKeySecret) || dbKeySecret || null;
  const webhookSecret = (dbEnabled && dbWebhookSecret ? dbWebhookSecret : envWebhook) || dbWebhookSecret || null;
  const source: 'database' | 'env' | 'none' =
    dbEnabled && dbKeyId && dbKeySecret ? 'database' : envKeyId && envKeySecret ? 'env' : 'none';

  const missing: string[] = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (!webhookSecret) missing.push('RAZORPAY_WEBHOOK_SECRET');

  return {
    configured: Boolean(dbEnabled && keyId && keySecret),
    webhookConfigured: Boolean(dbEnabled && webhookSecret),
    source,
    keyId,
    keySecret,
    webhookSecret,
    merchantUpiId: dbUpi || envUpi,
    enabled: dbEnabled,
    missingCredentials: missing,
  };
}

export function getEffectiveYoutubeConfig(db: DatabaseSync): {
  configured: boolean;
  source: 'database' | 'env' | 'none';
  apiKey: string | null;
  enabled: boolean;
} {
  const row = getCategoryRow(db, 'youtube');
  const secrets = decryptSecrets(db, row?.encrypted_secrets);
  const dbEnabled = row ? row.enabled === 1 : true;
  const dbKey = isConfiguredVal(secrets.apiKey) ? secrets.apiKey.trim() : '';
  const envKey = isConfiguredVal(process.env.YOUTUBE_API_KEY) ? process.env.YOUTUBE_API_KEY!.trim() : '';
  const apiKey = (dbEnabled && dbKey ? dbKey : envKey) || null;
  const source: 'database' | 'env' | 'none' = dbEnabled && dbKey ? 'database' : envKey ? 'env' : 'none';
  return {
    configured: Boolean(dbEnabled && apiKey),
    source,
    apiKey,
    enabled: dbEnabled,
  };
}

export function getEffectiveResendConfig(db: DatabaseSync): {
  configured: boolean;
  apiKey: string | null;
  fromEmail: string;
} {
  const row = getCategoryRow(db, 'other');
  const cfg = (() => {
    try {
      return row?.config_json ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const secrets = decryptSecrets(db, row?.encrypted_secrets);
  const dbKey = isConfiguredVal(secrets.resendApiKey) ? secrets.resendApiKey.trim() : '';
  const envKey = isConfiguredVal(process.env.RESEND_API_KEY) ? process.env.RESEND_API_KEY!.trim() : '';
  const apiKey = dbKey || envKey || null;
  return {
    configured: Boolean(apiKey),
    apiKey,
    fromEmail: String(cfg.resendFromEmail || process.env.EMAIL_FROM || 'ExamRatio <onboarding@resend.dev>'),
  };
}

export function getEffectiveSmtpConfig(db: DatabaseSync): {
  configured: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string | null;
  fromEmail: string;
  source: 'database' | 'env' | 'none';
} {
  const row = getCategoryRow(db, 'other');
  const cfg = (() => {
    try {
      return row?.config_json ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const secrets = decryptSecrets(db, row?.encrypted_secrets);

  const dbUser = isConfiguredVal(typeof cfg.smtpUser === 'string' ? cfg.smtpUser : '') ? String(cfg.smtpUser).trim() : '';
  const dbPass = isConfiguredVal(secrets.smtpPass) ? secrets.smtpPass.trim() : '';
  const dbHost = typeof cfg.smtpHost === 'string' && cfg.smtpHost.trim()
    ? cfg.smtpHost.trim()
    : dbUser.toLowerCase().endsWith('@gmail.com')
    ? 'smtp.gmail.com'
    : '';
  const dbPort = Number(cfg.smtpPort) || (dbHost === 'smtp.gmail.com' ? 465 : 587);
  const dbSecure = typeof cfg.smtpSecure === 'boolean' ? cfg.smtpSecure : dbPort === 465;
  const dbFrom = typeof cfg.smtpFromEmail === 'string' && cfg.smtpFromEmail.trim()
    ? cfg.smtpFromEmail.trim()
    : dbUser
    ? `ExamRatio <${dbUser}>`
    : '';

  const envUser = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const envPass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const envHost = (process.env.SMTP_HOST || (envUser ? 'smtp.gmail.com' : '')).trim();
  const envPort = Number(process.env.SMTP_PORT) || (envHost === 'smtp.gmail.com' ? 465 : 587);
  const envSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : envPort === 465;
  const envFrom = (process.env.EMAIL_FROM || (envUser ? `ExamRatio <${envUser}>` : '')).trim();

  const useDb = Boolean(dbUser && dbPass && dbHost);
  const useEnv = !useDb && Boolean(envUser && envPass && envHost);

  const host = useDb ? dbHost : useEnv ? envHost : dbHost || envHost;
  const port = useDb ? dbPort : envPort;
  const secure = useDb ? dbSecure : envSecure;
  const user = useDb ? dbUser : useEnv ? envUser : dbUser || envUser;
  const pass = (useDb ? dbPass : useEnv ? envPass : null) || null;
  const fromEmail = (useDb ? dbFrom : useEnv ? envFrom : dbFrom || envFrom) || '';

  return {
    configured: Boolean(host && user && pass),
    host,
    port,
    secure,
    user,
    pass,
    fromEmail,
    source: useDb ? 'database' : useEnv ? 'env' : 'none',
  };
}

export function getEffectiveAiControlSettings(db: DatabaseSync): {
  modelName: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  thinkingLevel: 'MINIMAL' | 'LOW';
  cacheEnabled: boolean;
} {
  const row = getCategoryRow(db, 'ai');
  if (row?.config_json) {
    try {
      const cfg = JSON.parse(row.config_json) as Record<string, unknown>;
      return {
        modelName: cfg.modelName === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite',
        thinkingLevel: cfg.thinkingLevel === 'LOW' ? 'LOW' : 'MINIMAL',
        cacheEnabled: cfg.cacheEnabled !== false,
      };
    } catch {
      // default
    }
  }
  return {
    modelName: 'gemini-3.1-flash-lite',
    thinkingLevel: 'MINIMAL',
    cacheEnabled: true,
  };
}

export function getAutomationFlags(db: DatabaseSync): {
  dailyMockAutoEnabled: boolean;
  caAutoEnabled: boolean;
  govtJobsAutoEnabled: boolean;
  yearlyPyqAuditEnabled: boolean;
} {
  const row = getCategoryRow(db, 'automation');
  const globalAuto = { dailyMockAutoEnabled: true, caAutoEnabled: true };
  try {
    const gRow = db.prepare("SELECT value FROM app_settings WHERE key = 'global'").get() as { value?: string } | undefined;
    if (gRow?.value) {
      const p = JSON.parse(gRow.value) as Record<string, unknown>;
      globalAuto.dailyMockAutoEnabled = p.dailyMockAutoEnabled !== false;
    }
  } catch {
    // ignore
  }
  if (row?.config_json) {
    try {
      const c = JSON.parse(row.config_json) as Record<string, unknown>;
      return {
        dailyMockAutoEnabled:
          typeof c.dailyMockAutoEnabled === 'boolean' ? c.dailyMockAutoEnabled : globalAuto.dailyMockAutoEnabled,
        caAutoEnabled: typeof c.caAutoEnabled === 'boolean' ? c.caAutoEnabled : true,
        govtJobsAutoEnabled: c.govtJobsAutoEnabled !== false,
        yearlyPyqAuditEnabled: c.yearlyPyqAuditEnabled !== false,
      };
    } catch {
      // ignore
    }
  }
  return {
    dailyMockAutoEnabled: globalAuto.dailyMockAutoEnabled,
    caAutoEnabled: true,
    govtJobsAutoEnabled: true,
    yearlyPyqAuditEnabled: true,
  };
}

function parseVerifiedCheck(
  row: IntegrationStoreRow | undefined,
  configuredNow: boolean
): { ok: boolean; checkedAt: string | null; message: string } | undefined {
  if (!row?.config_json) return undefined;
  try {
    const cfg = JSON.parse(row.config_json) as Record<string, unknown>;
    const v = cfg.lastVerification as { ok?: boolean; checkedAt?: string; message?: string } | undefined;
    if (!v || typeof v.ok !== 'boolean') return undefined;
    if (!configuredNow && v.ok) {
      return {
        ok: false,
        checkedAt: v.checkedAt || null,
        message: 'Credentials removed or disabled since last test.',
      };
    }
    return {
      ok: Boolean(v.ok && configuredNow),
      checkedAt: typeof v.checkedAt === 'string' ? v.checkedAt : null,
      message: typeof v.message === 'string' ? v.message : '',
    };
  } catch {
    return undefined;
  }
}

function saveVerificationResult(
  db: DatabaseSync,
  category: string,
  result: { ok: boolean; message: string }
): void {
  const row = getCategoryRow(db, category);
  const cfg = (() => {
    try {
      return row?.config_json ? (JSON.parse(row.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const nextCfg = {
    ...cfg,
    lastVerification: {
      ok: result.ok,
      checkedAt: new Date().toISOString(),
      message: result.message.slice(0, 220),
    },
  };
  upsertCategoryRow(db, category, nextCfg, null, row ? row.enabled === 1 : true);
}

export function getDeveloperIntegrationsState(db: DatabaseSync): DeveloperIntegrationsState {
  const aiRow = getCategoryRow(db, 'ai');
  const aiCfg = getEffectiveAiControlSettings(db);
  const budgetRow = db.prepare("SELECT daily_token_cap, daily_usd_budget FROM ai_budget_config WHERE id = 'default'").get() as
    | { daily_token_cap?: number; daily_usd_budget?: number }
    | undefined;

  const fbRow = getCategoryRow(db, 'firebase');
  const fbCfg = (() => {
    try {
      return fbRow?.config_json ? (JSON.parse(fbRow.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const fbSecrets = decryptSecrets(db, fbRow?.encrypted_secrets);

  const rz = getEffectiveRazorpayConfig(db);
  const payRow = getCategoryRow(db, 'payment');
  const paySecrets = decryptSecrets(db, payRow?.encrypted_secrets);

  const yt = getEffectiveYoutubeConfig(db);
  const ytRow = getCategoryRow(db, 'youtube');
  const ytSecrets = decryptSecrets(db, ytRow?.encrypted_secrets);

  const autoFlags = getAutomationFlags(db);

  const otherRow = getCategoryRow(db, 'other');
  const otherCfg = (() => {
    try {
      return otherRow?.config_json ? (JSON.parse(otherRow.config_json) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  })();
  const resendEff = getEffectiveResendConfig(db);
  const smtpEff = getEffectiveSmtpConfig(db);

  const latestTs = [aiRow?.updated_at, fbRow?.updated_at, payRow?.updated_at, ytRow?.updated_at, otherRow?.updated_at]
    .filter(Boolean)
    .sort()
    .pop();

  const geminiConfigured = isConfiguredVal(process.env.GEMINI_API_KEY);
  const fbProjectId = String(
    process.env.VITE_FIREBASE_PROJECT_ID ||
      process.env.FIREBASE_PROJECT_ID ||
      fbCfg.projectId ||
      'examratio-b0eb2'
  );
  const fbEnabled = fbRow ? fbRow.enabled === 1 : true;
  const fbEffectiveKey = process.env.VITE_FIREBASE_API_KEY || fbSecrets.apiKey || '';
  const fbConfigured = Boolean(fbEnabled && fbProjectId);

  const verifiedChecks: DeveloperIntegrationsState['verifiedChecks'] = {};
  const aiVer = parseVerifiedCheck(aiRow, geminiConfigured);
  if (aiVer) verifiedChecks.ai = aiVer;
  const payVer = parseVerifiedCheck(payRow, rz.configured);
  if (payVer) verifiedChecks.payment = payVer;
  const fbVer = parseVerifiedCheck(fbRow, fbConfigured);
  if (fbVer) verifiedChecks.firebase = fbVer;
  const ytVer = parseVerifiedCheck(ytRow, yt.configured);
  if (ytVer) verifiedChecks.youtube = ytVer;
  const emailVer = parseVerifiedCheck(otherRow, resendEff.configured || smtpEff.configured);
  if (emailVer) verifiedChecks.email = emailVer;

  return {
    aiConfig: {
      geminiEnvConfigured: geminiConfigured,
      modelName: aiCfg.modelName,
      thinkingLevel: aiCfg.thinkingLevel,
      dailyTokenCap: Number(budgetRow?.daily_token_cap ?? 150000),
      dailyUsdBudget: Number(budgetRow?.daily_usd_budget ?? 2.5),
      cacheEnabled: aiCfg.cacheEnabled,
    },
    firebaseConfig: {
      configured: fbConfigured,
      projectId: fbProjectId,
      authDomain: String(process.env.VITE_FIREBASE_AUTH_DOMAIN || fbCfg.authDomain || `${fbProjectId}.firebaseapp.com`),
      apiKeyMasked: maskSecretValue(fbEffectiveKey),
      appId: String(process.env.VITE_FIREBASE_APP_ID || fbCfg.appId || '1:287831544527:web:3fb7dc164fcd276f2a9dba'),
      enabled: fbEnabled,
    },
    paymentConfig: {
      configured: rz.configured,
      webhookConfigured: rz.webhookConfigured,
      source: rz.source,
      keyId: rz.keyId,
      keySecretMasked: maskSecretValue(paySecrets.keySecret || process.env.RAZORPAY_KEY_SECRET),
      webhookSecretMasked: maskSecretValue(paySecrets.webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET),
      merchantUpiId: rz.merchantUpiId,
      enabled: rz.enabled,
    },
    youtubeConfig: {
      configured: yt.configured,
      apiKeyMasked: maskSecretValue(ytSecrets.apiKey || process.env.YOUTUBE_API_KEY),
      source: yt.source,
      enabled: yt.enabled,
    },
    automationConfig: autoFlags,
    otherConfig: {
      resendConfigured: resendEff.configured,
      resendKeyMasked: maskSecretValue(resendEff.apiKey),
      resendFromEmail: resendEff.fromEmail,
      smtpConfigured: smtpEff.configured,
      smtpHost: smtpEff.host,
      smtpPort: smtpEff.port,
      smtpSecure: smtpEff.secure,
      smtpUser: smtpEff.user,
      smtpPassMasked: maskSecretValue(smtpEff.pass),
      smtpFromEmail: smtpEff.fromEmail,
      emailProviderActive: resendEff.configured ? 'resend' : smtpEff.configured ? 'smtp' : 'none',
      customNotificationWebhookUrl: String(otherCfg.customNotificationWebhookUrl || ''),
      customWebhookEnabled: Boolean(otherRow ? otherRow.enabled === 1 && otherCfg.customWebhookEnabled : false),
    },
    verifiedChecks,
    updatedAt: latestTs || new Date().toISOString(),
  };
}

export function registerIntegrationsAndThemeRoutes(
  app: Express,
  db: DatabaseSync,
  deps: IntegrationsDeps
): void {
  const { requireAdmin, getGeminiClient } = deps;

  app.get('/api/admin/integrations', requireAdmin, (_req, res) => {
    res.json({ integrations: getDeveloperIntegrationsState(db) });
  });

  app.put('/api/admin/integrations/:category', requireAdmin, (req, res) => {
    const category = String(req.params.category || '').trim().toLowerCase();
    const b = (req.body || {}) as Record<string, unknown>;

    if (category === 'ai') {
      const modelName = b.modelName === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';
      const thinkingLevel = b.thinkingLevel === 'LOW' ? 'LOW' : 'MINIMAL';
      const cacheEnabled = b.cacheEnabled !== false;
      upsertCategoryRow(db, 'ai', { modelName, thinkingLevel, cacheEnabled }, null, true);

      if (b.dailyTokenCap !== undefined || b.dailyUsdBudget !== undefined) {
        const cap = Math.max(10000, Math.min(3000000, Math.round(Number(b.dailyTokenCap) || 150000)));
        const usd = Math.max(0.25, Math.min(200, Number(b.dailyUsdBudget) || 2.5));
        db.prepare(
          "UPDATE ai_budget_config SET daily_token_cap = ?, daily_usd_budget = ?, model_name = ?, updated_at = ? WHERE id = 'default'"
        ).run(cap, usd, modelName, new Date().toISOString());
      }
    } else if (category === 'firebase') {
      const projectId = String(b.projectId || 'examratio-b0eb2').trim().slice(0, 120);
      const authDomain = String(b.authDomain || `${projectId}.firebaseapp.com`).trim().slice(0, 160);
      const appId = String(b.appId || '1:287831544527:web:3fb7dc164fcd276f2a9dba').trim().slice(0, 140);
      const enabled = b.enabled !== false;
      const secrets: Record<string, string> = {};
      if (typeof b.apiKey === 'string' && b.apiKey.trim()) secrets.apiKey = b.apiKey.trim().slice(0, 200);
      upsertCategoryRow(db, 'firebase', { projectId, authDomain, appId }, secrets, enabled);
    } else if (category === 'payment') {
      const keyId = typeof b.keyId === 'string' ? b.keyId.trim().slice(0, 100) : '';
      const merchantUpiId = typeof b.merchantUpiId === 'string' && b.merchantUpiId.trim()
        ? b.merchantUpiId.trim().slice(0, 120)
        : 'mikeyhume1@okaxis';
      const enabled = b.enabled !== false;
      const secrets: Record<string, string> = {};
      if (typeof b.keySecret === 'string' && b.keySecret.trim()) secrets.keySecret = b.keySecret.trim().slice(0, 180);
      if (typeof b.webhookSecret === 'string' && b.webhookSecret.trim()) {
        secrets.webhookSecret = b.webhookSecret.trim().slice(0, 180);
      }
      upsertCategoryRow(db, 'payment', { keyId, merchantUpiId }, secrets, enabled);
    } else if (category === 'youtube') {
      const enabled = b.enabled !== false;
      const secrets: Record<string, string> = {};
      if (typeof b.apiKey === 'string' && b.apiKey.trim()) {
        secrets.apiKey = b.apiKey.trim().slice(0, 200);
      }
      upsertCategoryRow(db, 'youtube', { label: 'YouTube Data API v3' }, secrets, enabled);
    } else if (category === 'automation') {
      const dailyMockAutoEnabled = b.dailyMockAutoEnabled !== false;
      const caAutoEnabled = b.caAutoEnabled !== false;
      const govtJobsAutoEnabled = b.govtJobsAutoEnabled !== false;
      const yearlyPyqAuditEnabled = b.yearlyPyqAuditEnabled !== false;
      upsertCategoryRow(
        db,
        'automation',
        { dailyMockAutoEnabled, caAutoEnabled, govtJobsAutoEnabled, yearlyPyqAuditEnabled },
        null,
        true
      );
      const gRow = db.prepare("SELECT value FROM app_settings WHERE key = 'global'").get() as { value?: string } | undefined;
      if (gRow?.value) {
        try {
          const parsed = JSON.parse(gRow.value) as Record<string, unknown>;
          parsed.dailyMockAutoEnabled = dailyMockAutoEnabled;
          parsed.caAutoEnabled = caAutoEnabled;
          db.prepare("UPDATE app_settings SET value = ? WHERE key = 'global'").run(JSON.stringify(parsed));
        } catch {
          // ignore
        }
      }
    } else if (category === 'other' || category === 'email') {
      const existingRow = getCategoryRow(db, 'other');
      const existingCfg = (() => {
        try {
          return existingRow?.config_json ? (JSON.parse(existingRow.config_json) as Record<string, unknown>) : {};
        } catch {
          return {};
        }
      })();
      const resendFromEmail =
        typeof b.resendFromEmail === 'string' && b.resendFromEmail.trim()
          ? b.resendFromEmail.trim().slice(0, 140)
          : String(existingCfg.resendFromEmail || 'ExamRatio <onboarding@resend.dev>');
      const smtpHost =
        typeof b.smtpHost === 'string' ? b.smtpHost.trim().slice(0, 140) : String(existingCfg.smtpHost || '');
      const smtpPort =
        b.smtpPort !== undefined ? Math.max(1, Math.min(65535, Number(b.smtpPort) || 465)) : Number(existingCfg.smtpPort || 465);
      const smtpSecure =
        typeof b.smtpSecure === 'boolean' ? b.smtpSecure : existingCfg.smtpSecure !== undefined ? Boolean(existingCfg.smtpSecure) : smtpPort === 465;
      const smtpUser =
        typeof b.smtpUser === 'string' ? b.smtpUser.trim().slice(0, 140) : String(existingCfg.smtpUser || '');
      const smtpFromEmail =
        typeof b.smtpFromEmail === 'string' ? b.smtpFromEmail.trim().slice(0, 140) : String(existingCfg.smtpFromEmail || '');
      const customNotificationWebhookUrl =
        typeof b.customNotificationWebhookUrl === 'string'
          ? b.customNotificationWebhookUrl.trim().slice(0, 300)
          : String(existingCfg.customNotificationWebhookUrl || '');
      const customWebhookEnabled =
        typeof b.customWebhookEnabled === 'boolean' ? b.customWebhookEnabled : Boolean(existingCfg.customWebhookEnabled);

      const secrets: Record<string, string> = {};
      if (typeof b.resendApiKey === 'string' && b.resendApiKey.trim()) {
        secrets.resendApiKey = b.resendApiKey.trim().slice(0, 200);
      }
      if (typeof b.smtpPass === 'string' && b.smtpPass.trim()) {
        secrets.smtpPass = b.smtpPass.trim().slice(0, 200);
      }
      upsertCategoryRow(
        db,
        'other',
        {
          ...existingCfg,
          resendFromEmail,
          smtpHost,
          smtpPort,
          smtpSecure,
          smtpUser,
          smtpFromEmail,
          customNotificationWebhookUrl,
          customWebhookEnabled,
        },
        secrets,
        customWebhookEnabled
      );
    } else {
      res.status(400).json({ error: 'Unknown integration category.' });
      return;
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_INTEGRATION_CONFIG',
      targetType: 'server_integration',
      targetId: category,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, integrations: getDeveloperIntegrationsState(db) });
  });

  app.post('/api/admin/integrations/test/:category', requireAdmin, async (req, res) => {
    const category = String(req.params.category || '').trim().toLowerCase();

    if (category === 'ai') {
      const ai = getGeminiClient();
      if (!ai) {
        const msg = 'GEMINI_API_KEY is not configured in server Secrets.';
        saveVerificationResult(db, 'ai', { ok: false, message: msg });
        res.status(503).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
        return;
      }
      const start = Date.now();
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: 'Reply with OK only.',
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
        });
        const msg = `Gemini API live (${Date.now() - start} ms): ${String(resp.text || 'OK').trim().slice(0, 40)}`;
        saveVerificationResult(db, 'ai', { ok: true, message: msg });
        res.json({ ok: true, latencyMs: Date.now() - start, message: msg, integrations: getDeveloperIntegrationsState(db) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gemini live test failed';
        saveVerificationResult(db, 'ai', { ok: false, message: msg });
        res.status(502).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
      }
      return;
    }

    if (category === 'payment') {
      const rz = getEffectiveRazorpayConfig(db);
      if (!rz.configured || !rz.keyId || !rz.keySecret) {
        const msg = `Razorpay credentials incomplete (missing: ${rz.missingCredentials.join(', ')}).`;
        saveVerificationResult(db, 'payment', { ok: false, message: msg });
        res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
        return;
      }
      try {
        const basicAuth = Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64');
        const rzRes = await fetch('https://api.razorpay.com/v1/orders?count=1', {
          headers: { Authorization: `Basic ${basicAuth}` },
          signal: AbortSignal.timeout(7000),
        });
        if (!rzRes.ok) {
          const errJson = (await rzRes.json().catch(() => ({}))) as { error?: { description?: string } };
          const msg = errJson.error?.description || `Razorpay HTTP ${rzRes.status}`;
          saveVerificationResult(db, 'payment', { ok: false, message: msg });
          res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        }
        const msg = `Razorpay live API verified (${rz.keyId}, webhook ${rz.webhookConfigured ? 'configured' : 'missing'}).`;
        saveVerificationResult(db, 'payment', { ok: true, message: msg });
        res.json({ ok: true, message: msg, integrations: getDeveloperIntegrationsState(db) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Razorpay test failed';
        saveVerificationResult(db, 'payment', { ok: false, message: msg });
        res.status(502).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
      }
      return;
    }

    if (category === 'firebase') {
      const fbRow = getCategoryRow(db, 'firebase');
      const fbCfg = (() => {
        try {
          return fbRow?.config_json ? (JSON.parse(fbRow.config_json) as Record<string, unknown>) : {};
        } catch {
          return {};
        }
      })();
      const fbSecrets = decryptSecrets(db, fbRow?.encrypted_secrets);
      const projectId = String(fbCfg.projectId || process.env.VITE_FIREBASE_PROJECT_ID || 'examratio-b0eb2').trim();
      const apiKey = (fbSecrets.apiKey || process.env.VITE_FIREBASE_API_KEY || '').trim();
      if (!projectId || !apiKey) {
        const msg = 'Firebase Web API key or Project ID missing in server/integration config.';
        saveVerificationResult(db, 'firebase', { ok: false, message: msg });
        res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
        return;
      }
      try {
        const authRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/config?key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(7000) }
        );
        const bodyJson = (await authRes.json().catch(() => ({}))) as { error?: { message?: string } };
        const errMsg = bodyJson?.error?.message || '';
        const reachable = authRes.ok || (authRes.status === 403 && !errMsg.includes('API_KEY_INVALID')) || authRes.status === 401;
        if (!reachable || errMsg.includes('API_KEY_INVALID')) {
          const msg = errMsg || `Firebase Auth API rejected request (HTTP ${authRes.status}).`;
          saveVerificationResult(db, 'firebase', { ok: false, message: msg });
          res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        }
        const msg = `Firebase Project "${projectId}" verified live over HTTPS.`;
        saveVerificationResult(db, 'firebase', { ok: true, message: msg });
        res.json({ ok: true, message: msg, integrations: getDeveloperIntegrationsState(db) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Firebase live check failed';
        saveVerificationResult(db, 'firebase', { ok: false, message: msg });
        res.status(502).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
      }
      return;
    }

    if (category === 'youtube') {
      const yt = getEffectiveYoutubeConfig(db);
      if (!yt.configured || !yt.apiKey) {
        const msg = 'YOUTUBE_API_KEY is not configured. Live playlist sync requires a valid YouTube Data API v3 key.';
        saveVerificationResult(db, 'youtube', { ok: false, message: msg });
        res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
        return;
      }
      try {
        const ytRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=${encodeURIComponent(yt.apiKey)}`,
          { signal: AbortSignal.timeout(7000) }
        );
        const data = (await ytRes.json().catch(() => ({}))) as { error?: { message?: string } };
        if (!ytRes.ok) {
          const msg = data?.error?.message || `YouTube API HTTP ${ytRes.status}`;
          saveVerificationResult(db, 'youtube', { ok: false, message: msg });
          res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        }
        const msg = 'YouTube Data API v3 verified live.';
        saveVerificationResult(db, 'youtube', { ok: true, message: msg });
        res.json({ ok: true, message: msg, integrations: getDeveloperIntegrationsState(db) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'YouTube connectivity test failed';
        saveVerificationResult(db, 'youtube', { ok: false, message: msg });
        res.status(502).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
      }
      return;
    }

    if (category === 'email' || category === 'other') {
      const resend = getEffectiveResendConfig(db);
      const smtp = getEffectiveSmtpConfig(db);

      if (resend.configured && resend.apiKey) {
        try {
          const rs = await fetch('https://api.resend.com/domains', {
            headers: { Authorization: `Bearer ${resend.apiKey}` },
            signal: AbortSignal.timeout(7000),
          });
          if (!rs.ok) {
            const body = (await rs.json().catch(() => ({}))) as { message?: string };
            const msg = body.message || `Resend HTTP ${rs.status}`;
            saveVerificationResult(db, 'other', { ok: false, message: msg });
            res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
            return;
          }
          const msg = `Resend Email API verified live (${resend.fromEmail}).`;
          saveVerificationResult(db, 'other', { ok: true, message: msg });
          res.json({ ok: true, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Resend API live check failed';
          saveVerificationResult(db, 'other', { ok: false, message: msg });
          res.status(502).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        }
      }

      if (smtp.configured && smtp.host && smtp.user && smtp.pass) {
        try {
          const transporter = nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            auth: { user: smtp.user, pass: smtp.pass },
            connectionTimeout: 8000,
            greetingTimeout: 8000,
          });
          await transporter.verify();
          const msg = `SMTP verified live (${smtp.user} @ ${smtp.host}:${smtp.port}).`;
          saveVerificationResult(db, 'other', { ok: true, message: msg });
          res.json({ ok: true, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'SMTP verification failed.';
          saveVerificationResult(db, 'other', { ok: false, message: msg });
          res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
          return;
        }
      }

      const msg = 'No Email provider configured. Add Resend API Key OR Gmail/SMTP credentials.';
      saveVerificationResult(db, 'other', { ok: false, message: msg });
      res.status(400).json({ ok: false, message: msg, integrations: getDeveloperIntegrationsState(db) });
      return;
    }

    res.status(400).json({ ok: false, message: `Unknown integration category: ${category}` });
  });

  // Admin Portability & Multi-Account Import Diagnostics
  app.get('/api/admin/portability-status', requireAdmin, (req, res) => {
    let fileCfg: Record<string, string> = {};
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, string>;
      }
    } catch {
      // ignore
    }
    const envProjectId = (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
    const activeProjectId = envProjectId || String(fileCfg.projectId || '');
    const activeAppId = (process.env.VITE_FIREBASE_APP_ID || '').trim() || String(fileCfg.appId || '');
    const activeDbId = (process.env.VITE_FIREBASE_DATABASE_ID || '').trim() || String(fileCfg.firestoreDatabaseId || '(default)');
    const googleClientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || fileCfg.oAuthClientId || '').trim();
    const appOrigin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).trim();
    const resendEff = getEffectiveResendConfig(db);
    const smtpEff = getEffectiveSmtpConfig(db);
    const rz = getEffectiveRazorpayConfig(db);
    const geminiOk = isConfiguredVal(process.env.GEMINI_API_KEY);

    res.json({
      ok: true,
      environment: {
        activeFirebaseProjectId: activeProjectId,
        activeFirebaseAppId: activeAppId,
        activeFirestoreDatabaseId: activeDbId,
        firebaseUsingEnvOverride: Boolean(envProjectId || process.env.VITE_FIREBASE_API_KEY),
        googleOAuthClientConfigured: Boolean(googleClientId),
        googleOAuthClientId: googleClientId || null,
        appOrigin,
        emailProvider: resendEff.configured ? 'resend' : smtpEff.configured ? 'smtp' : 'none',
        emailConfigured: resendEff.configured || smtpEff.configured,
        geminiConfigured: geminiOk,
        razorpayConfigured: rz.configured,
        sqlitePath: DB_PATH,
        guideFile: 'PROJECT_IMPORT_AND_MIGRATION_GUIDE.md',
      },
      checks: [
        {
          id: 'firebase_project',
          label: 'Firebase Project & Firestore Binding',
          ok: Boolean(activeProjectId && activeAppId),
          detail: activeProjectId
            ? `Active project: ${activeProjectId} (DB: ${activeDbId}). To clone into another account, set VITE_FIREBASE_* env overrides or update firebase-applet-config.json.`
            : 'Firebase project ID missing.',
        },
        {
          id: 'oauth_client',
          label: 'Google OAuth Web Client & Authorized Domain',
          ok: Boolean(googleClientId),
          detail: googleClientId
            ? `Client ID configured (${googleClientId.slice(0, 18)}...). Ensure ${appOrigin} is listed in Google Cloud OAuth Authorized Origins & Firebase Authorized Domains.`
            : 'GOOGLE_CLIENT_ID not set; set your own OAuth Web Client ID for cross-account Google sign-in.',
        },
        {
          id: 'email_otp',
          label: 'Live OTP Email Transport (Resend / SMTP)',
          ok: resendEff.configured || smtpEff.configured,
          detail: resendEff.configured
            ? `Resend active (${resendEff.fromEmail})`
            : smtpEff.configured
            ? `SMTP active (${smtpEff.user} @ ${smtpEff.host})`
            : 'Not configured — Email OTP signup & Forgot Password require Resend or Gmail/SMTP credentials.',
        },
        {
          id: 'gemini_ai',
          label: 'Gemini AI Engine (Daily Mock & VEDA)',
          ok: geminiOk,
          detail: geminiOk ? 'GEMINI_API_KEY present in server environment.' : 'Set GEMINI_API_KEY in hosting secrets.',
        },
        {
          id: 'razorpay',
          label: 'Razorpay Subscription Gateway',
          ok: rz.configured,
          detail: rz.configured ? `Configured (${rz.source})` : 'Configure RAZORPAY_KEY_ID & SECRET for automated webhook upgrades.',
        },
      ],
    });
  });

  // ===================== ONE-IMAGE GLOBAL THEME EXTRACTOR + PUBLISH + ROLLBACK =====================
  app.post('/api/admin/theme/extract-from-image', requireAdmin, async (req, res) => {
    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP screenshot.' });
      return;
    }
    const mimeType = match[1];
    const base64Data = match[2];
    if (base64Data.length > 7_000_000) {
      res.status(400).json({ error: 'Screenshot image must be under 5 MB.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY required to extract theme palette from image.' });
      return;
    }

    try {
      const resp = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              {
                text:
                  'Analyze this UI/brand screenshot and extract a clean, high-contrast web theme palette as valid hex colors (#RRGGBB). ' +
                  'Ensure high WCAG readability between backgroundColor/surfaceColor and textPrimary/textSecondary.',
              },
            ],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              primaryColor: { type: Type.STRING },
              secondaryColor: { type: Type.STRING },
              accentColor: { type: Type.STRING },
              backgroundColor: { type: Type.STRING },
              surfaceColor: { type: Type.STRING },
              textPrimary: { type: Type.STRING },
              textSecondary: { type: Type.STRING },
              borderRadius: { type: Type.STRING },
              cardBorderColor: { type: Type.STRING },
            },
            required: ['primaryColor', 'secondaryColor', 'accentColor', 'backgroundColor', 'surfaceColor', 'textPrimary', 'textSecondary'],
          },
        },
      });

      const parsed = JSON.parse(resp.text || '{}') as Partial<ThemeTokens>;
      const validHex = (v: unknown, fb: string) =>
        typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : fb;

      const tokens: ThemeTokens = {
        primaryColor: validHex(parsed.primaryColor, '#2563EB'),
        secondaryColor: validHex(parsed.secondaryColor, '#1D4ED8'),
        accentColor: validHex(parsed.accentColor, '#0EA5E9'),
        backgroundColor: validHex(parsed.backgroundColor, '#F8FAFC'),
        surfaceColor: validHex(parsed.surfaceColor, '#FFFFFF'),
        textPrimary: validHex(parsed.textPrimary, '#0F172A'),
        textSecondary: validHex(parsed.textSecondary, '#475569'),
        borderRadius: typeof parsed.borderRadius === 'string' && /^\d+px$/.test(parsed.borderRadius.trim())
          ? parsed.borderRadius.trim()
          : '14px',
        cardBorderColor: validHex(parsed.cardBorderColor, '#E2E8F0'),
        extractedAt: new Date().toISOString(),
        sourceLabel: 'Screenshot AI Extract',
      };
      res.json({ ok: true, themeTokens: tokens });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to extract theme from image.' });
    }
  });

  app.post('/api/admin/theme/publish', requireAdmin, (req, res) => {
    const tokens = req.body?.themeTokens as ThemeTokens | undefined;
    if (!tokens || typeof tokens.primaryColor !== 'string') {
      res.status(400).json({ error: 'Valid themeTokens object is required.' });
      return;
    }

    const curRemote = getRemoteAppConfig(db);
    const nextRemote: RemoteAppConfig = {
      ...curRemote,
      branding: {
        ...curRemote.branding,
        primaryColor: tokens.primaryColor,
        secondaryColor: tokens.secondaryColor || curRemote.branding.secondaryColor,
        previousThemeTokens: curRemote.branding.themeTokens || null,
        themeTokens: tokens,
      },
    };

    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('remote_config', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(JSON.stringify(nextRemote));

    recordAuditLog(db, {
      actor: 'admin',
      action: 'PUBLISH_GLOBAL_THEME_TOKENS',
      targetType: 'remote_config',
      targetId: 'theme_tokens',
      details: { primaryColor: tokens.primaryColor, backgroundColor: tokens.backgroundColor },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, remoteConfig: nextRemote });
  });

  app.post('/api/admin/theme/rollback', requireAdmin, (req, res) => {
    const curRemote = getRemoteAppConfig(db);
    const resetToDefault = req.body?.resetDefault === true;
    const prevTokens = resetToDefault ? null : curRemote.branding.previousThemeTokens || null;

    const nextRemote: RemoteAppConfig = {
      ...curRemote,
      branding: {
        ...curRemote.branding,
        primaryColor: prevTokens?.primaryColor || '#2563EB',
        secondaryColor: prevTokens?.secondaryColor || '#1D4ED8',
        themeTokens: prevTokens,
        previousThemeTokens: null,
      },
    };

    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('remote_config', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(JSON.stringify(nextRemote));

    recordAuditLog(db, {
      actor: 'admin',
      action: 'ROLLBACK_GLOBAL_THEME_TOKENS',
      targetType: 'remote_config',
      targetId: 'theme_tokens',
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, remoteConfig: nextRemote });
  });
}
