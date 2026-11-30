import nodemailer from 'nodemailer';
import type { DatabaseSync } from 'node:sqlite';
import { getEffectiveResendConfig, getEffectiveSmtpConfig } from './integrationsEngine.ts';

export interface SendTransactionalEmailParams {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendTransactionalEmailResult {
  sent: boolean;
  provider?: 'resend' | 'smtp';
  error?: string;
}

export function isAnyEmailProviderConfigured(db: DatabaseSync): boolean {
  const resend = getEffectiveResendConfig(db);
  if (resend.configured && resend.apiKey) return true;
  const smtp = getEffectiveSmtpConfig(db);
  return Boolean(smtp.configured && smtp.host && smtp.user && smtp.pass);
}

export async function sendTransactionalEmail(
  db: DatabaseSync,
  params: SendTransactionalEmailParams
): Promise<SendTransactionalEmailResult> {
  const to = params.to.trim().toLowerCase();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) {
    return { sent: false, error: 'Invalid recipient email address.' };
  }

  // 1. Prefer Resend if configured (either Admin DB or RESEND_API_KEY env)
  const resend = getEffectiveResendConfig(db);
  if (resend.configured && resend.apiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resend.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resend.fromEmail,
          to: [to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        return { sent: true, provider: 'resend' };
      }
      const errBody = (await resp.json().catch(() => ({}))) as { message?: string };
      // If SMTP is also configured, fall through to try SMTP; otherwise return Resend error
      const smtpFallback = getEffectiveSmtpConfig(db);
      if (!smtpFallback.configured) {
        return {
          sent: false,
          provider: 'resend',
          error: errBody.message || `Email provider returned HTTP ${resp.status}`,
        };
      }
    } catch (err) {
      const smtpFallback = getEffectiveSmtpConfig(db);
      if (!smtpFallback.configured) {
        return {
          sent: false,
          provider: 'resend',
          error: err instanceof Error ? err.message : 'Resend delivery failed.',
        };
      }
    }
  }

  // 2. Fallback / Primary SMTP (Gmail App Password or custom SMTP via Admin DB / env)
  const smtp = getEffectiveSmtpConfig(db);
  if (smtp.configured && smtp.host && smtp.user && smtp.pass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
      });

      await transporter.sendMail({
        from: smtp.fromEmail || smtp.user,
        to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      return {
        sent: false,
        provider: 'smtp',
        error: err instanceof Error ? err.message : 'SMTP delivery failed.',
      };
    }
  }

  return {
    sent: false,
    error: 'Email delivery service is not configured yet. Configure Resend or SMTP/Gmail in Admin Integrations or environment secrets.',
  };
}

export function buildOtpEmailContent(params: {
  purpose: 'registration' | 'forgot_password' | 'verify_email' | 'email_change';
  code: string;
  displayName?: string;
  expiryMinutes?: number;
}): { subject: string; html: string; text: string } {
  const minutes = params.expiryMinutes ?? 5;
  const greeting = params.displayName ? `Hi ${params.displayName},` : 'Hello,';

  const meta = {
    registration: {
      subject: 'Verify your email for ExamRatio Registration',
      heading: 'Email Verification Code',
      lead: 'Use the 6-digit verification code below to verify your email address and complete your ExamRatio account setup.',
    },
    forgot_password: {
      subject: 'ExamRatio Password Reset OTP',
      heading: 'Password Reset Verification Code',
      lead: 'We received a request to reset your ExamRatio password. Enter the 6-digit code below to continue.',
    },
    verify_email: {
      subject: 'ExamRatio Email Verification Code',
      heading: 'Confirm Your Email Address',
      lead: 'Enter the 6-digit verification code below to confirm your email address on ExamRatio.',
    },
    email_change: {
      subject: 'Confirm your new ExamRatio email address',
      heading: 'Email Update Verification Code',
      lead: 'Enter the 6-digit verification code below to confirm your new ExamRatio email address.',
    },
  }[params.purpose];

  const text = `${greeting}\n\n${meta.lead}\n\nVerification Code: ${params.code}\nExpires in: ${minutes} minutes.\n\nIf you did not request this, you can safely ignore this email.`;

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc; color: #0f172a;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0B1E49 0%, #1D4ED8 100%); padding: 20px 24px; color: #ffffff;">
        <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #fbbf24;">ExamRatio Security</div>
        <h2 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">${meta.heading}</h2>
      </div>
      <div style="padding: 24px;">
        <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5; color: #334155;">${greeting}</p>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #334155;">${meta.lead}</p>
        <div style="background: #eff6ff; border: 1px dashed #2563eb; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
          <div style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 800; letter-spacing: 0.28em; color: #1e3a8a;">${params.code}</div>
          <div style="margin-top: 6px; font-size: 12px; font-weight: 600; color: #475569;">Valid for ${minutes} minutes</div>
        </div>
        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748b;">
          For your security, never share this code with anyone. If you did not initiate this request, you may ignore this email.
        </p>
      </div>
    </div>
  </div>`;

  return { subject: meta.subject, html, text };
}
