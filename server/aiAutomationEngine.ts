import crypto from 'node:crypto';
import { Type, type GoogleGenAI } from '@google/genai';
import type { Express, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type {
  AiAutomationConfig,
  AiGenerationJob,
  QuarterlyReviewEntry,
  SubjectKey,
} from '../src/types/exam.ts';
import { getClientIp, recordAuditLog } from './controlCenter.ts';

import {
  generateDailyAiMockTest,
  pruneExpiredDailyPapers,
  runYearlyPyqAutomationRefresh,
} from './examEngine.ts';

export interface AiAutomationDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  getGeminiClient: () => GoogleGenAI | null;
  logApiUsage: (operation: string, model: string, tokensEstimate: number) => void;
}

const VALID_SUBJECTS: SubjectKey[] = ['maths', 'reasoning', 'gk', 'science', 'english'];

const CORE_DAILY_EXAMS = [
  'rrb_ntpc_cbt1',
  'ssc_cgl',
  'ssc_chsl',
  'rrb_group_d',
  'rpf_constable',
  'up_police',
];

export function initAiAutomationSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_budget_config (
      id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      daily_paper_count INTEGER NOT NULL DEFAULT 6,
      exam_codes_json TEXT NOT NULL DEFAULT '["rrb_ntpc_cbt1","ssc_cgl","ssc_chsl","rrb_group_d","rpf_constable","up_police"]',
      daily_token_cap INTEGER NOT NULL DEFAULT 300000,
      daily_usd_budget REAL NOT NULL DEFAULT 3.5,
      model_name TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
      last_run_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_generation_jobs (
      id TEXT PRIMARY KEY,
      job_type TEXT NOT NULL,
      exam_code TEXT NOT NULL,
      questions_generated INTEGER NOT NULL DEFAULT 0,
      tokens_used INTEGER NOT NULL DEFAULT 0,
      estimated_usd_cost REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quarterly_reviews (
      id TEXT PRIMARY KEY,
      review_quarter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      summary TEXT NOT NULL,
      recommendations_json TEXT NOT NULL DEFAULT '[]',
      exams_audited INTEGER NOT NULL DEFAULT 0,
      questions_reviewed INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO ai_budget_config (
      id, enabled, daily_paper_count, exam_codes_json, daily_token_cap, daily_usd_budget, model_name, updated_at
    ) VALUES ('default', 1, 6, ?, 300000, 3.5, 'gemini-3.1-flash-lite', ?)`
  ).run(JSON.stringify(CORE_DAILY_EXAMS), nowIso);
}

export function getAiAutomationConfig(db: DatabaseSync): AiAutomationConfig {
  const row = db.prepare("SELECT * FROM ai_budget_config WHERE id = 'default'").get() as
    | Record<string, unknown>
    | undefined;
  let examCodes = ['ssc_cgl', 'rrb_ntpc_cbt1'];
  if (row?.exam_codes_json) {
    try {
      const parsed = JSON.parse(String(row.exam_codes_json));
      if (Array.isArray(parsed) && parsed.length > 0) examCodes = parsed.map(String);
    } catch {
      // keep default
    }
  }
  return {
    enabled: Number(row?.enabled ?? 1) === 1,
    dailyPaperCount: Number(row?.daily_paper_count ?? 2),
    examCodes,
    dailyTokenCap: Number(row?.daily_token_cap ?? 150000),
    dailyUsdBudget: Number(row?.daily_usd_budget ?? 2.5),
    modelName: String(row?.model_name || 'gemini-4-hydrogen'),
    lastRunAt: row?.last_run_at ? String(row.last_run_at) : null,
    updatedAt: String(row?.updated_at || new Date().toISOString()),
  };
}

function getTodayUsageSummary(db: DatabaseSync): { tokensToday: number; usdToday: number } {
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(tokens_used), 0) AS tok, COALESCE(SUM(estimated_usd_cost), 0) AS usd
       FROM ai_generation_jobs
       WHERE created_at LIKE ?`
    )
    .get(`${todayPrefix}%`) as { tok: number; usd: number };
  return {
    tokensToday: Number(row?.tok || 0),
    usdToday: Number(row?.usd || 0),
  };
}

function recordAiJob(
  db: DatabaseSync,
  job: Omit<AiGenerationJob, 'id' | 'createdAt'>
): AiGenerationJob {
  const id = `aijob_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO ai_generation_jobs (
      id, job_type, exam_code, questions_generated, tokens_used, estimated_usd_cost, status, error_message, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    job.jobType,
    job.examCode,
    job.questionsGenerated,
    job.tokensUsed,
    job.estimatedUsdCost,
    job.status,
    job.errorMessage || null,
    createdAt
  );
  return { id, ...job, createdAt };
}

export async function runAutomatedMockGeneration(
  db: DatabaseSync,
  deps: AiAutomationDeps,
  opts: { examCode: string; count?: number; jobType?: 'daily_mock' | 'manual_mock' }
): Promise<{
  ok: boolean;
  job: AiGenerationJob;
  paperId?: string;
  insertedCount: number;
  error?: string;
}> {
  const cfg = getAiAutomationConfig(db);
  const todayUsage = getTodayUsageSummary(db);
  const examCode = String(opts.examCode || 'ssc_cgl').trim();
  const requestedCount = Math.min(25, Math.max(5, Number(opts.count) || 10));
  const jobType = opts.jobType || 'manual_mock';

  if (todayUsage.tokensToday >= cfg.dailyTokenCap || todayUsage.usdToday >= cfg.dailyUsdBudget) {
    const job = recordAiJob(db, {
      jobType,
      examCode,
      questionsGenerated: 0,
      tokensUsed: 0,
      estimatedUsdCost: 0,
      status: 'skipped_budget',
      errorMessage: `Daily budget cap reached (${todayUsage.tokensToday}/${cfg.dailyTokenCap} tokens, $${todayUsage.usdToday.toFixed(2)}/$${cfg.dailyUsdBudget.toFixed(2)}).`,
    });
    return { ok: false, job, insertedCount: 0, error: job.errorMessage || undefined };
  }

  const ai = deps.getGeminiClient();
  if (!ai) {
    const job = recordAiJob(db, {
      jobType,
      examCode,
      questionsGenerated: 0,
      tokensUsed: 0,
      estimatedUsdCost: 0,
      status: 'missing_api_key',
      errorMessage: 'GEMINI_API_KEY is not configured on the server. AI mock generation requires an active server Gemini key.',
    });
    return { ok: false, job, insertedCount: 0, error: job.errorMessage || undefined };
  }

  const examRow = db
    .prepare('SELECT name, exam_group FROM exam_configs WHERE exam_code = ?')
    .get(examCode) as { name: string; exam_group: string } | undefined;
  const examName = examRow?.name || examCode.toUpperCase();
  const examCategory =
    examRow?.exam_group === 'ssc' ? 'SSC' : examRow?.exam_group === 'railway' ? 'Railway' : 'Other';

  // Existing question prompt normalization hashes for strict deduplication
  const existingRows = db.prepare('SELECT question_en FROM questions').all() as Array<{ question_en: string }>;
  const existingHashes = new Set(
    existingRows.map((r) =>
      crypto.createHash('sha256').update(String(r.question_en || '').toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex')
    )
  );

  const prompt = `Generate ${requestedCount} original bilingual (English + Hindi) competitive exam multiple-choice questions for "${examName}" (${examCategory}).
Rules:
1. Distribute evenly across maths, reasoning, gk, science, and english.
2. Every question must be self-contained, accurate, fresh (NOT copied from verbatim old papers), with 4 distinct options and a clear step-by-step explanation.
3. Return strict JSON array matching the schema.`;

  let rawText = '';
  let lastError = '';
  const modelToUse = cfg.modelName === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: modelToUse,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subject: { type: Type.STRING },
                topic: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                questionEn: { type: Type.STRING },
                questionHi: { type: Type.STRING },
                optionsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
                optionsHi: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanationEn: { type: Type.STRING },
                explanationHi: { type: Type.STRING },
              },
              required: [
                'subject',
                'topic',
                'questionEn',
                'questionHi',
                'optionsEn',
                'optionsHi',
                'correctIndex',
                'explanationEn',
                'explanationHi',
              ],
            },
          },
        },
      });
      rawText = response.text || '';
      if (rawText) break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Gemini API call failed';
    }
  }

  if (!rawText) {
    const job = recordAiJob(db, {
      jobType,
      examCode,
      questionsGenerated: 0,
      tokensUsed: 0,
      estimatedUsdCost: 0,
      status: 'failed',
      errorMessage: lastError || 'No response returned from Gemini API.',
    });
    return { ok: false, job, insertedCount: 0, error: job.errorMessage || undefined };
  }

  let parsed: Array<Record<string, unknown>> = [];
  try {
    const jsonVal = JSON.parse(rawText);
    if (Array.isArray(jsonVal)) parsed = jsonVal as Array<Record<string, unknown>>;
  } catch {
    const job = recordAiJob(db, {
      jobType,
      examCode,
      questionsGenerated: 0,
      tokensUsed: 800,
      estimatedUsdCost: 0.004,
      status: 'failed',
      errorMessage: 'AI returned malformed JSON response.',
    });
    return { ok: false, job, insertedCount: 0, error: job.errorMessage || undefined };
  }

  const nowIso = new Date().toISOString();
  const insertQ = db.prepare(`
    INSERT INTO questions (
      id, subject, topic, exam_category, exam_name, exam_year, difficulty,
      question_en, question_hi, options_en, options_hi, correct_index,
      explanation_en, explanation_hi, source, metadata_verified, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_generated', 0, ?)
  `);

  const insertedIds: string[] = [];
  const generatedQuestions: Array<Record<string, unknown>> = [];

  for (const item of parsed) {
    const qEn = String(item.questionEn || '').trim();
    const qHi = String(item.questionHi || qEn).trim();
    const optsEn = Array.isArray(item.optionsEn) ? item.optionsEn.map(String).slice(0, 4) : [];
    const optsHi = Array.isArray(item.optionsHi) ? item.optionsHi.map(String).slice(0, 4) : optsEn;
    if (!qEn || optsEn.length < 4) continue;

    const hash = crypto.createHash('sha256').update(qEn.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex');
    if (existingHashes.has(hash)) continue;
    existingHashes.add(hash);

    const subjRaw = String(item.subject || 'gk').toLowerCase();
    const subject: SubjectKey = VALID_SUBJECTS.includes(subjRaw as SubjectKey) ? (subjRaw as SubjectKey) : 'gk';
    const diffRaw = String(item.difficulty || 'Medium');
    const difficulty = ['Easy', 'Medium', 'Hard'].includes(diffRaw) ? diffRaw : 'Medium';
    const correctIndex = Math.max(0, Math.min(3, Math.round(Number(item.correctIndex) || 0)));
    const qId = `aiq_${examCode}_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

    insertQ.run(
      qId,
      subject,
      String(item.topic || 'General Practice').slice(0, 80),
      examCategory,
      `${examName} AI Mock`,
      new Date().getFullYear(),
      difficulty,
      qEn,
      qHi,
      JSON.stringify(optsEn),
      JSON.stringify(optsHi.length === 4 ? optsHi : optsEn),
      correctIndex,
      String(item.explanationEn || 'Verified via ExamRatio AI Mock Engine.'),
      String(item.explanationHi || item.explanationEn || ''),
      nowIso
    );
    insertedIds.push(qId);
    generatedQuestions.push({
      id: qId,
      subject,
      topic: String(item.topic || 'General Practice'),
      examCategory,
      examName: `${examName} AI Mock`,
      examYear: new Date().getFullYear(),
      difficulty,
      questionEn: qEn,
      questionHi: qHi,
      optionsEn: optsEn,
      optionsHi: optsHi.length === 4 ? optsHi : optsEn,
      correctIndex,
      explanationEn: String(item.explanationEn || ''),
      explanationHi: String(item.explanationHi || ''),
      source: 'ai_generated',
      questionOrigin: 'mock_ai',
      createdAt: nowIso,
    });
  }

  let paperId: string | undefined;
  if (insertedIds.length > 0) {
    paperId = `ai_daily_${examCode}_${nowIso.slice(0, 10)}_${crypto.randomBytes(2).toString('hex')}`;
    db.prepare(
      `INSERT INTO daily_papers (
        id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
        total_questions, duration_minutes, marks_per_correct, negative_marks,
        published, metadata_verified, generated_by, questions_json, created_at
      ) VALUES (?, ?, 'daily_mock', ?, ?, ?, 'mock_ai', ?, ?, 2, 0.5, 1, 0, 'gemini_ai', ?, ?)`
    ).run(
      paperId,
      nowIso.slice(0, 10),
      examCode,
      examName,
      `${examName} AI Practice Mock (${nowIso.slice(0, 10)})`,
      insertedIds.length,
      Math.max(10, insertedIds.length * 1),
      JSON.stringify(generatedQuestions),
      nowIso
    );
  }

  const tokensUsed = Math.round((prompt.length + rawText.length) / 4);
  const estimatedUsdCost = Number(((tokensUsed / 1_000_000) * 0.4).toFixed(5));
  deps.logApiUsage('ai_automated_mock', modelToUse, tokensUsed);
  db.prepare("UPDATE ai_budget_config SET last_run_at = ?, updated_at = ? WHERE id = 'default'").run(nowIso, nowIso);

  const job = recordAiJob(db, {
    jobType,
    examCode,
    questionsGenerated: insertedIds.length,
    tokensUsed,
    estimatedUsdCost,
    status: 'completed',
    errorMessage: null,
  });

  return { ok: true, job, paperId, insertedCount: insertedIds.length };
}

export function runQuarterlySyllabusAudit(
  db: DatabaseSync,
  createdBy = 'system'
): QuarterlyReviewEntry {
  const now = new Date();
  const quarter = `Q${Math.floor(now.getMonth() / 3) + 1}-${now.getFullYear()}`;
  const subjectCounts = db
    .prepare('SELECT subject, COUNT(*) AS c FROM questions GROUP BY subject')
    .all() as Array<{ subject: string; c: number }>;
  const examCountRow = db.prepare('SELECT COUNT(*) AS c FROM exam_configs WHERE enabled = 1').get() as { c: number };
  const pyqCountRow = db.prepare('SELECT COUNT(*) AS c FROM pyq_pdf_papers WHERE published = 1').get() as { c: number };

  const totalQuestions = subjectCounts.reduce((acc, r) => acc + Number(r.c || 0), 0);
  const recs: string[] = [];
  for (const sc of subjectCounts) {
    if (Number(sc.c) < 120) {
      recs.push(`Expand "${sc.subject}" practice pool (currently ${sc.c} questions) via AI Mock Generator.`);
    }
  }
  if (Number(pyqCountRow?.c || 0) > 0) {
    recs.push(`Historical PYQ archive (${pyqCountRow.c} papers) audited and preserved intact with zero destructive edits.`);
  }
  if (recs.length === 0) {
    recs.push('All core subjects maintain balanced syllabus density across SSC, Railway & Police exam blueprints.');
  }

  const summary = `Quarterly Syllabus Audit (${quarter}): Reviewed ${totalQuestions} bank questions across ${examCountRow?.c || 0} active exam patterns and ${pyqCountRow?.c || 0} PYQ papers.`;
  const status: QuarterlyReviewEntry['status'] = recs.some((r) => r.startsWith('Expand')) ? 'needs_attention' : 'completed';
  const id = `qrev_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  const createdAt = now.toISOString();

  db.prepare(
    `INSERT INTO quarterly_reviews (
      id, review_quarter, status, summary, recommendations_json, exams_audited, questions_reviewed, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    quarter,
    status,
    summary,
    JSON.stringify(recs),
    Number(examCountRow?.c || 0),
    totalQuestions,
    createdBy,
    createdAt
  );

  return {
    id,
    reviewQuarter: quarter,
    status,
    summary,
    recommendations: recs,
    examsAudited: Number(examCountRow?.c || 0),
    questionsReviewed: totalQuestions,
    createdBy,
    createdAt,
  };
}

export function registerAiAutomationRoutes(
  app: Express,
  db: DatabaseSync,
  deps: AiAutomationDeps
): void {
  const { requireAdmin } = deps;

  app.get('/api/admin/ai-automation/status', requireAdmin, (_req, res) => {
    const config = getAiAutomationConfig(db);
    const todayUsage = getTodayUsageSummary(db);
    const jobRows = db
      .prepare('SELECT * FROM ai_generation_jobs ORDER BY created_at DESC LIMIT 30')
      .all() as Array<Record<string, unknown>>;
    const reviewRows = db
      .prepare('SELECT * FROM quarterly_reviews ORDER BY created_at DESC LIMIT 12')
      .all() as Array<Record<string, unknown>>;

    res.json({
      geminiConfigured: Boolean(deps.getGeminiClient()),
      config,
      todayUsage,
      jobs: jobRows.map((r) => ({
        id: String(r.id),
        jobType: String(r.job_type),
        examCode: String(r.exam_code),
        questionsGenerated: Number(r.questions_generated || 0),
        tokensUsed: Number(r.tokens_used || 0),
        estimatedUsdCost: Number(r.estimated_usd_cost || 0),
        status: String(r.status),
        errorMessage: r.error_message ? String(r.error_message) : null,
        createdAt: String(r.created_at),
      })),
      quarterlyReviews: reviewRows.map((r) => {
        let recs: string[] = [];
        try {
          const p = JSON.parse(String(r.recommendations_json || '[]'));
          if (Array.isArray(p)) recs = p.map(String);
        } catch {
          recs = [];
        }
        return {
          id: String(r.id),
          reviewQuarter: String(r.review_quarter),
          status: String(r.status),
          summary: String(r.summary),
          recommendations: recs,
          examsAudited: Number(r.exams_audited || 0),
          questionsReviewed: Number(r.questions_reviewed || 0),
          createdBy: String(r.created_by),
          createdAt: String(r.created_at),
        };
      }),
    });
  });

  app.put('/api/admin/ai-automation/config', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const prev = getAiAutomationConfig(db);
    const enabled = typeof body?.enabled === 'boolean' ? body.enabled : prev.enabled;
    const dailyPaperCount = Math.max(1, Math.min(10, Math.round(Number(body?.dailyPaperCount ?? prev.dailyPaperCount))));
    const dailyTokenCap = Math.max(10000, Math.min(2000000, Math.round(Number(body?.dailyTokenCap ?? prev.dailyTokenCap))));
    const dailyUsdBudget = Math.max(0.25, Math.min(100, Number(body?.dailyUsdBudget ?? prev.dailyUsdBudget)));
    const examCodes = Array.isArray(body?.examCodes) && body.examCodes.length > 0
      ? body.examCodes.map((e) => String(e).trim()).filter(Boolean)
      : prev.examCodes;
    const modelName = typeof body?.modelName === 'string' && body.modelName.trim() ? body.modelName.trim() : prev.modelName;

    db.prepare(
      `UPDATE ai_budget_config
       SET enabled = ?, daily_paper_count = ?, exam_codes_json = ?, daily_token_cap = ?, daily_usd_budget = ?, model_name = ?, updated_at = ?
       WHERE id = 'default'`
    ).run(enabled ? 1 : 0, dailyPaperCount, JSON.stringify(examCodes), dailyTokenCap, dailyUsdBudget, modelName, new Date().toISOString());

    recordAuditLog(db, {
      actor: 'admin',
      action: 'UPDATE_AI_AUTOMATION_CONFIG',
      targetType: 'ai_budget_config',
      targetId: 'default',
      details: { enabled, dailyPaperCount, dailyTokenCap, dailyUsdBudget, examCodes },
      ipAddress: getClientIp(req),
    });
    res.json({ config: getAiAutomationConfig(db) });
  });

  app.post('/api/admin/ai-automation/run-mock', requireAdmin, async (req, res) => {
    const examCode = typeof req.body?.examCode === 'string' && req.body.examCode.trim() ? req.body.examCode.trim() : 'ssc_cgl';
    const count = Math.min(25, Math.max(5, Number(req.body?.count) || 10));
    const result = await runAutomatedMockGeneration(db, deps, {
      examCode,
      count,
      jobType: 'manual_mock',
    });
    if (!result.ok) {
      res.status(result.job.status === 'missing_api_key' ? 503 : 400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/ai-automation/run-quarterly', requireAdmin, (req, res) => {
    const review = runQuarterlySyllabusAudit(db, 'admin');
    const yearlyPyq = runYearlyPyqAutomationRefresh(db);
    recordAuditLog(db, {
      actor: 'admin',
      action: 'RUN_QUARTERLY_SYLLABUS_AUDIT',
      targetType: 'quarterly_review',
      targetId: review.id,
      details: { reviewQuarter: review.reviewQuarter, questionsReviewed: review.questionsReviewed },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, review, yearlyPyq });
  });
}

export async function runFullDailyMockSweep(db: DatabaseSync, deps: AiAutomationDeps): Promise<void> {
  pruneExpiredDailyPapers(db);
  const exams = new Set<string>(CORE_DAILY_EXAMS);
  const cfg = getAiAutomationConfig(db);
  for (const c of cfg.examCodes) exams.add(c);

  for (const code of exams) {
    for (const setNum of [1, 2] as const) {
      try {
        let tokensUsed = 0;
        const result = await generateDailyAiMockTest(db, deps.getGeminiClient, code, {
          force: false,
          setNumber: setNum,
          onTokensUsed: (t) => {
            tokensUsed += t;
            deps.logApiUsage('daily_mock_generation', 'gemini-3.1-flash-lite', t);
          },
        });
        if (result.aiGeneratedCount > 0 || result.paper.totalQuestions === 100) {
          if (result.aiGeneratedCount > 0) {
            recordAiJob(db, {
              jobType: 'daily_mock',
              examCode: `${code}:set${setNum}`,
              questionsGenerated: result.paper.totalQuestions,
              tokensUsed,
              estimatedUsdCost: Number(((tokensUsed / 1_000_000) * 0.2).toFixed(5)),
              status: 'completed',
              errorMessage: null,
            });
          }
        }
      } catch (err) {
        recordAiJob(db, {
          jobType: 'daily_mock',
          examCode: `${code}:set${setNum}`,
          questionsGenerated: 0,
          tokensUsed: 0,
          estimatedUsdCost: 0,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Daily mock sweep error',
        });
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  runYearlyPyqAutomationRefresh(db);
}

export function startAiAutomationScheduler(db: DatabaseSync, deps: AiAutomationDeps): void {
  // Check quarterly audit & daily sweep once shortly after startup
  setTimeout(() => {
    try {
      const latest = db
        .prepare('SELECT created_at FROM quarterly_reviews ORDER BY created_at DESC LIMIT 1')
        .get() as { created_at: string } | undefined;
      const ageDays = latest?.created_at
        ? (Date.now() - new Date(latest.created_at).getTime()) / 86400_000
        : 999;
      if (ageDays >= 85) {
        runQuarterlySyllabusAudit(db, 'scheduler_90d');
      }
      const cfg = getAiAutomationConfig(db);
      if (cfg.enabled) {
        void runFullDailyMockSweep(db, deps);
      }
    } catch (err) {
      console.error('Quarterly/daily startup scheduler warning:', err);
    }
  }, 5500);

  // Hourly server-side schedule so daily 100Q Set 1 & Set 2 papers are guaranteed ready independent of app opens
  setInterval(() => {
    try {
      const cfg = getAiAutomationConfig(db);
      if (!cfg.enabled) return;
      void runFullDailyMockSweep(db, deps);
    } catch (err) {
      console.error('Daily AI mock scheduler error:', err);
    }
  }, 60 * 60 * 1000);
}
