import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getApp, getApps, initializeApp, type App as AdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { buildOtpEmailContent, isAnyEmailProviderConfigured, sendTransactionalEmail } from './emailService.ts';

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15-minute sliding window
const MAX_EMAIL_REQUESTS_PER_WINDOW = 5;
const MAX_IP_REQUESTS_PER_WINDOW = 12;
const MAX_OTP_ATTEMPTS = 5;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes after OTP verification

export interface PasswordResetDeps {
  db: DatabaseSync;
  sessionSecret: string;
  hashPassword: (password: string) => string;
  getClientIp: (req: Request) => string;
  maskEmail: (email: string) => string;
}

function getFirebaseProjectId(): string | null {
  const envPid = (process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
  if (envPid && envPid !== 'remixed-project-id') return envPid;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    const pid = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    if (!pid || pid === 'remixed-project-id') return null;
    return pid;
  } catch {
    return null;
  }
}

let cachedAdminApp: AdminApp | null = null;

export function getFirebaseAdminApp(): AdminApp | null {
  if (cachedAdminApp) return cachedAdminApp;
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  try {
    cachedAdminApp = getApps().length ? getApp() : initializeApp({ projectId });
    return cachedAdminApp;
  } catch {
    return null;
  }
}

function hashRateIdentifier(secret: string, value: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex').slice(0, 32);
}

function hashOtpToken(secret: string, scope: string, rawCode: string): string {
  return crypto.createHmac('sha256', secret).update(`${scope}:${rawCode}`).digest('hex');
}

function createSignedResetToken(secret: string, userId: string, email: string): string {
  const payload = {
    purpose: 'forgot_password_reset',
    uid: userId,
    email,
    exp: Date.now() + RESET_TOKEN_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedResetToken(
  secret: string,
  token: string
): { valid: true; userId: string; email: string } | { valid: false; error: string } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, error: 'Invalid reset session token.' };
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: 'Invalid reset session signature.' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      purpose?: string;
      uid?: string;
      email?: string;
      exp?: number;
    };
    if (parsed.purpose !== 'forgot_password_reset' || !parsed.uid || !parsed.email || !parsed.exp) {
      return { valid: false, error: 'Malformed reset token.' };
    }
    if (Date.now() > parsed.exp) {
      return { valid: false, error: 'Your password reset session has expired. Please request a new OTP.' };
    }
    return { valid: true, userId: parsed.uid, email: parsed.email };
  } catch {
    return { valid: false, error: 'Malformed reset token.' };
  }
}

function checkAndIncrementWindowRateLimit(
  db: DatabaseSync,
  rateKey: string,
  maxCount: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const row = db
    .prepare('SELECT window_start, request_count FROM otp_rate_limits WHERE rate_key = ?')
    .get(rateKey) as { window_start: string; request_count: number } | undefined;

  if (!row) {
    db.prepare(
      'INSERT INTO otp_rate_limits (rate_key, window_start, request_count, last_sent_at) VALUES (?, ?, 1, ?)'
    ).run(rateKey, nowIso, nowIso);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const windowStartMs = Date.parse(row.window_start);
  if (!Number.isFinite(windowStartMs) || now - windowStartMs >= RATE_WINDOW_MS) {
    db.prepare(
      'UPDATE otp_rate_limits SET window_start = ?, request_count = 1, last_sent_at = ? WHERE rate_key = ?'
    ).run(nowIso, nowIso, rateKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (Number(row.request_count || 0) >= maxCount) {
    const retryAfterSeconds = Math.max(1, Math.ceil((windowStartMs + RATE_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  db.prepare(
    'UPDATE otp_rate_limits SET request_count = request_count + 1, last_sent_at = ? WHERE rate_key = ?'
  ).run(nowIso, rateKey);
  return { allowed: true, retryAfterSeconds: 0 };
}

function validateStrongPassword(password: string): string | null {
  if (password.length < 8 || password.length > 100) {
    return 'Password must be between 8 and 100 characters.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include uppercase, lowercase, and numeric characters.';
  }
  return null;
}

export function initPasswordResetSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS otp_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_start TEXT NOT NULL,
      request_count INTEGER NOT NULL DEFAULT 0,
      last_sent_at TEXT NOT NULL
    );
  `);
}

export function registerPasswordResetRoutes(app: Express, deps: PasswordResetDeps): void {
  const { db, sessionSecret, hashPassword, getClientIp } = deps;

  app.get('/api/auth/forgot-password/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'email_otp',
      otpExpirySeconds: Math.round(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
      emailServiceConfigured: isAnyEmailProviderConfigured(db),
      firebaseProjectId: getFirebaseProjectId(),
    });
  });

  // Step 1: Send 6-digit Email OTP to registered email (non-enumerating, rate-limited, never leaks OTP)
  app.post('/api/auth/forgot-password/send-otp', async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    if (!isAnyEmailProviderConfigured(db)) {
      res.status(503).json({
        error: 'Email delivery service is not configured yet. Please ask an administrator to configure Resend or SMTP.',
        code: 'EMAIL_NOT_CONFIGURED',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const emailDigest = hashRateIdentifier(sessionSecret, email);
    const cooldownKey = `pwotp_cd:${emailDigest}`;

    const existingCd = db
      .prepare('SELECT last_sent_at FROM otp_rate_limits WHERE rate_key = ?')
      .get(cooldownKey) as { last_sent_at: string } | undefined;

    if (existingCd) {
      const elapsed = Date.now() - Date.parse(existingCd.last_sent_at);
      if (Number.isFinite(elapsed) && elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));
        res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          code: 'RESEND_COOLDOWN',
          retryAfterSeconds,
        });
        return;
      }
    }

    const ipLimit = checkAndIncrementWindowRateLimit(
      db,
      `pwotp_ip:${hashRateIdentifier(sessionSecret, clientIp)}`,
      MAX_IP_REQUESTS_PER_WINDOW
    );
    if (!ipLimit.allowed) {
      res.status(429).json({
        error: `Too many recovery requests from this network. Try again in ${Math.ceil(ipLimit.retryAfterSeconds / 60)} minute(s).`,
        code: 'RATE_LIMITED',
        retryAfterSeconds: ipLimit.retryAfterSeconds,
      });
      return;
    }

    const emailLimit = checkAndIncrementWindowRateLimit(
      db,
      `pwotp_email:${emailDigest}`,
      MAX_EMAIL_REQUESTS_PER_WINDOW
    );
    if (!emailLimit.allowed) {
      res.status(429).json({
        error: `Too many OTP requests for this email. Try again in ${Math.ceil(emailLimit.retryAfterSeconds / 60)} minute(s).`,
        code: 'RATE_LIMITED',
        retryAfterSeconds: emailLimit.retryAfterSeconds,
      });
      return;
    }

    const userRow = db
      .prepare('SELECT id, display_name, blocked FROM users WHERE LOWER(email) = ? LIMIT 1')
      .get(email) as { id: string; display_name?: string; blocked?: number } | undefined;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (userRow && userRow.blocked !== 1) {
      // Invalidate all prior unused forgot_password OTPs for this email/user
      db.prepare(
        "UPDATE auth_tokens SET used_at = ? WHERE token_type = 'forgot_password' AND (user_id = ? OR LOWER(email) = ?) AND used_at IS NULL"
      ).run(nowIso, userRow.id, email);

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const tokenHash = hashOtpToken(sessionSecret, `forgot_password:${email}`, otpCode);
      const tokenId = `tok_${nowMs.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const expiresAt = new Date(nowMs + OTP_EXPIRY_MS).toISOString();

      db.prepare(
        `INSERT INTO auth_tokens (id, user_id, email, token_type, code_hash, expires_at, attempts, created_at)
         VALUES (?, ?, ?, 'forgot_password', ?, ?, 0, ?)`
      ).run(tokenId, userRow.id, email, tokenHash, expiresAt, nowIso);

      const mail = buildOtpEmailContent({
        purpose: 'forgot_password',
        code: otpCode,
        displayName: userRow.display_name,
        expiryMinutes: 5,
      });
      const mailResult = await sendTransactionalEmail(db, {
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });

      if (!mailResult.sent) {
        // Clean up unused token if SMTP/Resend failed cleanly
        db.prepare('DELETE FROM auth_tokens WHERE id = ?').run(tokenId);
        res.status(502).json({
          error: mailResult.error || 'Unable to send OTP email right now. Please try again shortly.',
          code: 'EMAIL_DELIVERY_FAILED',
        });
        return;
      }
    }

    db.prepare(
      `INSERT INTO otp_rate_limits (rate_key, window_start, request_count, last_sent_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(rate_key) DO UPDATE SET last_sent_at = excluded.last_sent_at, request_count = request_count + 1`
    ).run(cooldownKey, nowIso, nowIso);

    // Non-enumerating generic message (never reveals whether email exists or not)
    res.json({
      ok: true,
      sent: true,
      expiresInSeconds: Math.round(OTP_EXPIRY_MS / 1000),
      cooldownSeconds: Math.round(RESEND_COOLDOWN_MS / 1000),
      message: 'If an account is registered with this email address, a 6-digit verification OTP has been sent.',
    });
  });

  // Step 2: Verify 6-digit Email OTP and issue short-lived signed resetToken
  app.post('/api/auth/forgot-password/verify-otp', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter a valid 6-digit verification OTP.' });
      return;
    }

    const tokenRow = db
      .prepare(
        `SELECT id, user_id, code_hash, expires_at, COALESCE(attempts, 0) AS attempts
         FROM auth_tokens
         WHERE token_type = 'forgot_password' AND LOWER(email) = ? AND used_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(email) as
      | { id: string; user_id: string; code_hash: string; expires_at: string; attempts: number }
      | undefined;

    if (!tokenRow) {
      res.status(400).json({ error: 'Invalid or expired OTP. Please request a new code.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (Date.now() > Date.parse(tokenRow.expires_at)) {
      db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
      res.status(400).json({ error: 'This OTP has expired (5-minute limit). Please request a new OTP.' });
      return;
    }

    if (Number(tokenRow.attempts) >= MAX_OTP_ATTEMPTS) {
      db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
      res.status(429).json({ error: 'Too many failed OTP attempts. Please request a new OTP.' });
      return;
    }

    const candidateHash = hashOtpToken(sessionSecret, `forgot_password:${email}`, otp);
    const actualBuf = Buffer.from(tokenRow.code_hash);
    const candBuf = Buffer.from(candidateHash);
    if (actualBuf.length !== candBuf.length || !crypto.timingSafeEqual(actualBuf, candBuf)) {
      const nextAttempts = Number(tokenRow.attempts) + 1;
      db.prepare('UPDATE auth_tokens SET attempts = ? WHERE id = ?').run(nextAttempts, tokenRow.id);
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
      if (remaining === 0) {
        db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
      }
      res.status(400).json({
        error: remaining > 0
          ? `Incorrect OTP. ${remaining} attempt(s) remaining.`
          : 'Too many failed attempts. Please request a new OTP.',
      });
      return;
    }

    // Valid OTP — mark as used immediately and issue short-lived reset token
    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(nowIso, tokenRow.id);
    const resetToken = createSignedResetToken(sessionSecret, tokenRow.user_id, email);

    res.json({
      ok: true,
      verified: true,
      resetToken,
      message: 'OTP verified. You may now set your new password.',
    });
  });

  // Step 3: Set New Password using verified resetToken, invalidate prior OTPs and sessions
  app.post('/api/auth/forgot-password/reset', (req: Request, res: Response) => {
    const resetToken = typeof req.body?.resetToken === 'string' ? req.body.resetToken.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!resetToken) {
      res.status(401).json({ error: 'Verified OTP reset token is required.' });
      return;
    }

    const verified = verifySignedResetToken(sessionSecret, resetToken);
    if (!verified.valid) {
      res.status(401).json({ error: verified.error });
      return;
    }

    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const strengthError = validateStrongPassword(newPassword);
    if (strengthError) {
      res.status(400).json({ error: strengthError });
      return;
    }

    const userRow = db
      .prepare('SELECT id, blocked FROM users WHERE id = ? AND LOWER(email) = ?')
      .get(verified.userId, verified.email) as { id: string; blocked?: number } | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (userRow.blocked === 1) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newPasswordHash = hashPassword(newPassword);

    db.prepare(
      `UPDATE users
       SET password_hash = ?, email_verified = 1, recovery_attempts = 0, recovery_locked_until = NULL
       WHERE id = ?`
    ).run(newPasswordHash, userRow.id);

    // Invalidate all prior recovery OTPs and revoke existing sessions across devices
    db.prepare(
      "UPDATE auth_tokens SET used_at = ? WHERE token_type = 'forgot_password' AND user_id = ? AND used_at IS NULL"
    ).run(nowIso, userRow.id);
    db.prepare(
      'UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
    ).run(nowIso, userRow.id);

    res.json({
      ok: true,
      message: 'Your password has been updated securely. Please sign in with your new password.',
    });
  });

  // Firebase ID token verification endpoint (retained for Google Sign-In / cross-verification)
  app.post('/api/auth/firebase-verify', async (req: Request, res: Response) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }
    const adminApp = getFirebaseAdminApp();
    if (!adminApp) {
      res.status(503).json({ error: 'Firebase project is not configured.' });
      return;
    }
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(idToken);
      res.json({
        ok: true,
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified: Boolean(decoded.email_verified),
      });
    } catch {
      res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
    }
  });
}
