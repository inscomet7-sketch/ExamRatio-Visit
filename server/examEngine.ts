import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  DailyPaperPayload,
  DailyPaperSummary,
  DifficultyLevel,
  ExamCategory,
  ExamConfig,
  ExamGroup,
  LeaderboardEntry,
  LeaderboardSettings,
  Question,
  StudentAchievement,
  SubjectKey,
} from '../src/types/exam.ts';

const VALID_SUBJECTS = new Set<SubjectKey>(['maths', 'reasoning', 'gk', 'science', 'english']);

export const DEFAULT_EXAM_CONFIGS: Omit<ExamConfig, 'updatedAt'>[] = [
  {
    examCode: 'rrb_ntpc_cbt1',
    name: 'RRB NTPC CBT-1',
    shortName: 'NTPC CBT-1',
    examGroup: 'railway',
    description: 'Official Stage 1 CBT: 100 Qs, 90 Mins (GA 40, Maths 30, Reasoning 30) · +1 / -1/3',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { gk: 40, maths: 30, reasoning: 30 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Awareness', questionCount: 40, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'maths', label: 'Mathematics', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'rrb_ntpc_cbt2',
    name: 'RRB NTPC CBT-2',
    shortName: 'NTPC CBT-2',
    examGroup: 'railway',
    description: 'Stage 2 CBT Pattern: 100 Qs, 90 Mins (GA 40, Maths 30, Reasoning 30) · +1 / -1/3',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { gk: 40, maths: 30, reasoning: 30 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Awareness', questionCount: 40, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'maths', label: 'Mathematics', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'rrb_group_d',
    name: 'RRB Group D',
    shortName: 'Group D',
    examGroup: 'railway',
    description: '100 Qs, 90 Mins: General Science 25, Maths 25, Reasoning 30, GA 20 (+1 / -1/3)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { science: 25, maths: 25, reasoning: 30, gk: 20 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'science', label: 'General Science', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'maths', label: 'Mathematics', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'gk', label: 'General Awareness & Current Affairs', questionCount: 20, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'rrb_alp',
    name: 'RRB ALP CBT-1',
    shortName: 'RRB ALP',
    examGroup: 'railway',
    description: '100 Qs, 90 Mins: Maths 25, Reasoning 30, Science 30, GA 15 (+1 / -1/3)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { maths: 25, reasoning: 30, science: 30, gk: 15 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'maths', label: 'Mathematics', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'Mental Ability & Reasoning', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'science', label: 'General Science', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'gk', label: 'General Awareness', questionCount: 15, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'rrb_tech',
    name: 'RRB Technician',
    shortName: 'Technician',
    examGroup: 'railway',
    description: '100 Qs, 90 Mins: Science 40, Maths 25, Reasoning 25, GA 10 (+1 / -1/3)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { science: 40, maths: 25, reasoning: 25, gk: 10 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'science', label: 'General Science', questionCount: 40, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'maths', label: 'Mathematics', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'gk', label: 'General Awareness', questionCount: 10, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'rpf_constable',
    name: 'RPF Constable',
    shortName: 'RPF Constable',
    examGroup: 'railway',
    description: '100 Qs, 90 Mins: GA 40, Arithmetic 30, Reasoning 30 (+1 / -1/3)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.3333,
    subjectDistribution: { gk: 40, maths: 30, reasoning: 30 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Awareness', questionCount: 40, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'maths', label: 'Arithmetic', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0.3333 },
    ],
    enabled: true,
  },
  {
    examCode: 'ssc_cgl',
    name: 'SSC CGL Tier-1',
    shortName: 'SSC CGL',
    examGroup: 'ssc',
    description: '100 Qs, 60 Mins: Reasoning 25, GA 25, Quant 25, English 25 (+2 / -0.5)',
    totalQuestions: 100,
    durationMinutes: 60,
    marksPerCorrect: 2,
    negativeMarks: 0.5,
    subjectDistribution: { reasoning: 25, gk: 25, maths: 25, english: 25 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'gk', label: 'General Awareness', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'maths', label: 'Quantitative Aptitude', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'english', label: 'English Comprehension', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
    ],
    enabled: true,
  },
  {
    examCode: 'ssc_chsl',
    name: 'SSC CHSL Tier-1',
    shortName: 'SSC CHSL',
    examGroup: 'ssc',
    description: '100 Qs, 60 Mins: English 25, Reasoning 25, Quant 25, GA 25 (+2 / -0.5)',
    totalQuestions: 100,
    durationMinutes: 60,
    marksPerCorrect: 2,
    negativeMarks: 0.5,
    subjectDistribution: { english: 25, reasoning: 25, maths: 25, gk: 25 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'english', label: 'English Language', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'reasoning', label: 'General Intelligence', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'maths', label: 'Quantitative Aptitude', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'gk', label: 'General Awareness', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
    ],
    enabled: true,
  },
  {
    examCode: 'ssc_mts',
    name: 'SSC MTS (Session I + II)',
    shortName: 'SSC MTS',
    examGroup: 'ssc',
    description: '100 Qs, 90 Mins (45m Session I: Maths/Reasoning 0 Negative | 45m Session II: GA/English +3 / -1)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 3,
    negativeMarks: 1,
    subjectDistribution: { maths: 25, reasoning: 25, gk: 25, english: 25 },
    sectionTimingEnabled: true,
    sectionRules: [
      { key: 'maths', label: 'Session I · Numerical & Mathematical Ability', questionCount: 25, durationMinutes: 45, marksPerCorrect: 3, negativeMarks: 0, note: 'Session I shared 45m (No negative marking)' },
      { key: 'reasoning', label: 'Session I · Reasoning & Problem Solving', questionCount: 25, durationMinutes: 45, marksPerCorrect: 3, negativeMarks: 0, note: 'Session I shared 45m (No negative marking)' },
      { key: 'gk', label: 'Session II · General Awareness', questionCount: 25, durationMinutes: 45, marksPerCorrect: 3, negativeMarks: 1, note: 'Session II shared 45m (-1 negative marking)' },
      { key: 'english', label: 'Session II · English Language & Comprehension', questionCount: 25, durationMinutes: 45, marksPerCorrect: 3, negativeMarks: 1, note: 'Session II shared 45m (-1 negative marking)' },
    ],
    enabled: true,
  },
  {
    examCode: 'ssc_gd',
    name: 'SSC GD Constable',
    shortName: 'SSC GD',
    examGroup: 'ssc',
    description: '100 Qs, 75 Mins: Reasoning 25, GA 25, Maths 25, English/Hindi 25 (+2 / -0.25)',
    totalQuestions: 100,
    durationMinutes: 75,
    marksPerCorrect: 2,
    negativeMarks: 0.25,
    subjectDistribution: { reasoning: 25, gk: 25, maths: 25, english: 25 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.25 },
      { key: 'gk', label: 'General Knowledge & Awareness', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.25 },
      { key: 'maths', label: 'Elementary Mathematics', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.25 },
      { key: 'english', label: 'English / Hindi Language', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.25 },
    ],
    enabled: true,
  },
  {
    examCode: 'ssc_cpo',
    name: 'SSC CPO Paper-1',
    shortName: 'SSC CPO',
    examGroup: 'ssc',
    description: '100 Qs, 90 Mins: Reasoning 25, GA 25, Quant 25, English 25 (+1 / -0.25)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 1,
    negativeMarks: 0.25,
    subjectDistribution: { reasoning: 25, gk: 25, maths: 25, english: 25 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'reasoning', label: 'General Intelligence & Reasoning', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'gk', label: 'General Knowledge & Awareness', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'maths', label: 'Quantitative Aptitude', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'english', label: 'English Comprehension', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.25 },
    ],
    enabled: true,
  },
  {
    examCode: 'up_police',
    name: 'UP Police Constable',
    shortName: 'UP Police',
    examGroup: 'other',
    description: '100 Qs, 90 Mins: GK 25, Hindi/Language 25, Maths 25, Reasoning 25 (+2 / -0.5)',
    totalQuestions: 100,
    durationMinutes: 90,
    marksPerCorrect: 2,
    negativeMarks: 0.5,
    subjectDistribution: { gk: 25, english: 25, maths: 25, reasoning: 25 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Knowledge', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'english', label: 'General Hindi / Language', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'maths', label: 'Numerical & Mental Ability', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
      { key: 'reasoning', label: 'Mental Aptitude, IQ & Reasoning', questionCount: 25, marksPerCorrect: 2, negativeMarks: 0.5 },
    ],
    enabled: true,
  },
  {
    examCode: 'upsssc_pet',
    name: 'UPSSSC PET',
    shortName: 'UPSSSC PET',
    examGroup: 'other',
    description: '100 Qs, 120 Mins: GA/History/Polity 50, Maths & DI 25, Science 10, Reasoning 15 (+1 / -0.25)',
    totalQuestions: 100,
    durationMinutes: 120,
    marksPerCorrect: 1,
    negativeMarks: 0.25,
    subjectDistribution: { gk: 50, maths: 25, science: 10, reasoning: 15 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'History, Polity, Economy & GA', questionCount: 50, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'maths', label: 'Elementary Arithmetic & Graph/Table DI', questionCount: 25, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'science', label: 'General Science', questionCount: 10, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'reasoning', label: 'Logic, Reasoning & Hindi', questionCount: 15, marksPerCorrect: 1, negativeMarks: 0.25 },
    ],
    enabled: true,
  },
  {
    examCode: 'bihar_police',
    name: 'Bihar Police Constable',
    shortName: 'Bihar Police',
    examGroup: 'other',
    description: '100 Qs, 120 Mins: GA 40, Science 30, Maths 15, Hindi/English 15 (+1 / No negative)',
    totalQuestions: 100,
    durationMinutes: 120,
    marksPerCorrect: 1,
    negativeMarks: 0,
    subjectDistribution: { gk: 40, science: 30, maths: 15, english: 15 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Studies & Current Affairs', questionCount: 40, marksPerCorrect: 1, negativeMarks: 0 },
      { key: 'science', label: 'General Science', questionCount: 30, marksPerCorrect: 1, negativeMarks: 0 },
      { key: 'maths', label: 'Mathematics', questionCount: 15, marksPerCorrect: 1, negativeMarks: 0 },
      { key: 'english', label: 'Hindi & English', questionCount: 15, marksPerCorrect: 1, negativeMarks: 0 },
    ],
    enabled: true,
  },
  {
    examCode: 'bihar_si',
    name: 'Bihar SI (Daroga) Prelims',
    shortName: 'Bihar SI',
    examGroup: 'other',
    description: '100 Qs, 120 Mins: General Studies 60, Science 20, Maths & Reasoning 20 (+2 / -0.2)',
    totalQuestions: 100,
    durationMinutes: 120,
    marksPerCorrect: 2,
    negativeMarks: 0.2,
    subjectDistribution: { gk: 60, science: 20, maths: 10, reasoning: 10 },
    sectionTimingEnabled: false,
    sectionRules: [
      { key: 'gk', label: 'General Knowledge & Current Events', questionCount: 60, marksPerCorrect: 2, negativeMarks: 0.2 },
      { key: 'science', label: 'General Science', questionCount: 20, marksPerCorrect: 2, negativeMarks: 0.2 },
      { key: 'maths', label: 'Mathematics', questionCount: 10, marksPerCorrect: 2, negativeMarks: 0.2 },
      { key: 'reasoning', label: 'General Reasoning', questionCount: 10, marksPerCorrect: 2, negativeMarks: 0.2 },
    ],
    enabled: true,
  },
  {
    examCode: 'banking_ibps',
    name: 'IBPS & SBI PO / Clerk Prelims',
    shortName: 'Banking PO/Clerk',
    examGroup: 'other',
    description: '100 Qs, 60 Mins (20m Sectional Timing): English 30, Quant 35, Reasoning 35 (+1 / -0.25)',
    totalQuestions: 100,
    durationMinutes: 60,
    marksPerCorrect: 1,
    negativeMarks: 0.25,
    subjectDistribution: { english: 30, maths: 35, reasoning: 35 },
    sectionTimingEnabled: true,
    sectionRules: [
      { key: 'english', label: 'English Language', questionCount: 30, durationMinutes: 20, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'maths', label: 'Quantitative Aptitude', questionCount: 35, durationMinutes: 20, marksPerCorrect: 1, negativeMarks: 0.25 },
      { key: 'reasoning', label: 'Reasoning Ability', questionCount: 35, durationMinutes: 20, marksPerCorrect: 1, negativeMarks: 0.25 },
    ],
    enabled: true,
  },
];

export const ACHIEVEMENT_DEFS: Array<{ code: string; title: string; description: string }> = [
  { code: 'first_mock', title: 'First CBT Completed', description: 'Completed your first full-length or timed test.' },
  { code: 'mocks_10', title: '10 Tests Milestone', description: 'Submitted 10 mock or daily papers on ExamRatio.' },
  { code: 'mocks_50', title: '50 Tests Veteran', description: 'Submitted 50 mock tests with verified records.' },
  { code: 'mocks_100', title: '100 Tests Centurion', description: 'Achieved 100 completed test simulations.' },
  { code: 'streak_7', title: '7-Day Practice Streak', description: 'Practiced consistently for 7 consecutive days.' },
  { code: 'personal_best', title: 'New Personal Best', description: 'Beat your previous highest mock test score.' },
  { code: 'highest_rank', title: 'Top Ranker', description: 'Reached #1 on the live ExamRatio leaderboard.' },
  { code: 'daily_practice_done', title: 'Daily 20Q Completed', description: "Completed today's Daily 20-Question PYQ Test." },
];

export function initExamEngineSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS exam_configs (
      exam_code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      exam_group TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      total_questions INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL,
      marks_per_correct REAL NOT NULL,
      negative_marks REAL NOT NULL,
      subject_distribution_json TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_papers (
      id TEXT PRIMARY KEY,
      paper_date TEXT NOT NULL,
      paper_type TEXT NOT NULL,
      exam_code TEXT NOT NULL,
      exam_name TEXT NOT NULL,
      title TEXT NOT NULL,
      question_origin TEXT NOT NULL,
      questions_json TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL,
      marks_per_correct REAL NOT NULL,
      negative_marks REAL NOT NULL,
      published INTEGER NOT NULL DEFAULT 1,
      metadata_verified INTEGER NOT NULL DEFAULT 0,
      generated_by TEXT NOT NULL DEFAULT 'system',
      set_number INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(paper_date, paper_type, exam_code, set_number)
    );

    CREATE INDEX IF NOT EXISTS idx_daily_papers_date ON daily_papers(paper_date DESC);

    CREATE TABLE IF NOT EXISTS student_achievements (
      user_id TEXT NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      unlocked_at TEXT NOT NULL,
      PRIMARY KEY (user_id, code)
    );

    CREATE TABLE IF NOT EXISTS user_rank_history (
      user_id TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'all',
      last_rank INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, scope)
    );
  `);

  const mockCols = db.prepare('PRAGMA table_info(mock_attempts)').all() as Array<{ name: string }>;
  if (!mockCols.some((c) => c.name === 'exam_code')) {
    db.exec("ALTER TABLE mock_attempts ADD COLUMN exam_code TEXT DEFAULT '';");
  }
  if (!mockCols.some((c) => c.name === 'normalized_score')) {
    db.exec('ALTER TABLE mock_attempts ADD COLUMN normalized_score REAL DEFAULT 0;');
  }
  if (!mockCols.some((c) => c.name === 'paper_type')) {
    db.exec("ALTER TABLE mock_attempts ADD COLUMN paper_type TEXT DEFAULT 'custom_mock';");
  }
  db.exec(`
    UPDATE mock_attempts
    SET normalized_score = CASE
      WHEN max_score > 0 THEN ROUND(MAX(0, (score * 100.0) / max_score), 2)
      ELSE 0
    END
    WHERE normalized_score = 0 AND score > 0;
  `);

  const examCfgCols = db.prepare('PRAGMA table_info(exam_configs)').all() as Array<{ name: string }>;
  if (!examCfgCols.some((c) => c.name === 'section_timing_enabled')) {
    db.exec('ALTER TABLE exam_configs ADD COLUMN section_timing_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!examCfgCols.some((c) => c.name === 'section_rules_json')) {
    db.exec("ALTER TABLE exam_configs ADD COLUMN section_rules_json TEXT NOT NULL DEFAULT '[]';");
  }
  if (!examCfgCols.some((c) => c.name === 'logo_url')) {
    db.exec('ALTER TABLE exam_configs ADD COLUMN logo_url TEXT;');
  }

  const now = new Date().toISOString();
  const insCfg = db.prepare(`
    INSERT OR IGNORE INTO exam_configs (
      exam_code, name, short_name, exam_group, description,
      total_questions, duration_minutes, marks_per_correct, negative_marks,
      subject_distribution_json, section_timing_enabled, section_rules_json, enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const backfillRules = db.prepare(`
    UPDATE exam_configs
    SET section_timing_enabled = ?, section_rules_json = ?
    WHERE exam_code = ? AND (section_rules_json IS NULL OR section_rules_json = '[]' OR section_rules_json = '')
  `);

  const updateAll100 = db.prepare(`
    UPDATE exam_configs
    SET description = ?,
        total_questions = ?,
        duration_minutes = ?,
        subject_distribution_json = ?,
        section_timing_enabled = ?,
        section_rules_json = ?,
        updated_at = ?
    WHERE exam_code = ? AND total_questions != 100
  `);

  for (const cfg of DEFAULT_EXAM_CONFIGS) {
    insCfg.run(
      cfg.examCode,
      cfg.name,
      cfg.shortName,
      cfg.examGroup,
      cfg.description,
      cfg.totalQuestions,
      cfg.durationMinutes,
      cfg.marksPerCorrect,
      cfg.negativeMarks,
      JSON.stringify(cfg.subjectDistribution),
      cfg.sectionTimingEnabled ? 1 : 0,
      JSON.stringify(cfg.sectionRules || []),
      cfg.enabled ? 1 : 0,
      now
    );
    updateAll100.run(
      cfg.description,
      cfg.totalQuestions,
      cfg.durationMinutes,
      JSON.stringify(cfg.subjectDistribution),
      cfg.sectionTimingEnabled ? 1 : 0,
      JSON.stringify(cfg.sectionRules || []),
      now,
      cfg.examCode
    );
    backfillRules.run(
      cfg.sectionTimingEnabled ? 1 : 0,
      JSON.stringify(cfg.sectionRules || []),
      cfg.examCode
    );
  }

  // Ensure any remaining custom exam_configs row (e.g., state_police) also targets 100 questions
  db.prepare(`
    UPDATE exam_configs
    SET total_questions = 100,
        subject_distribution_json = '{"gk":40,"maths":20,"reasoning":20,"english":20}',
        section_rules_json = '[{"key":"gk","label":"General Knowledge","questionCount":40,"marksPerCorrect":1,"negativeMarks":0.25},{"key":"maths","label":"Mathematics","questionCount":20,"marksPerCorrect":1,"negativeMarks":0.25},{"key":"reasoning","label":"Reasoning","questionCount":20,"marksPerCorrect":1,"negativeMarks":0.25},{"key":"english","label":"Language","questionCount":20,"marksPerCorrect":1,"negativeMarks":0.25}]',
        updated_at = ?
    WHERE total_questions != 100
  `).run(now);

  // Safely migrate existing daily_papers table to support set_number (1 | 2) while preserving all existing rows
  const dpCols = db.prepare('PRAGMA table_info(daily_papers)').all() as Array<{ name: string }>;
  if (!dpCols.some((c) => c.name === 'set_number')) {
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE daily_papers_v2 (
          id TEXT PRIMARY KEY,
          paper_date TEXT NOT NULL,
          paper_type TEXT NOT NULL,
          exam_code TEXT NOT NULL,
          exam_name TEXT NOT NULL,
          title TEXT NOT NULL,
          question_origin TEXT NOT NULL,
          questions_json TEXT NOT NULL,
          total_questions INTEGER NOT NULL,
          duration_minutes INTEGER NOT NULL,
          marks_per_correct REAL NOT NULL,
          negative_marks REAL NOT NULL,
          published INTEGER NOT NULL DEFAULT 1,
          metadata_verified INTEGER NOT NULL DEFAULT 0,
          generated_by TEXT NOT NULL DEFAULT 'system',
          set_number INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          UNIQUE(paper_date, paper_type, exam_code, set_number)
        );
        INSERT INTO daily_papers_v2 (
          id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
          questions_json, total_questions, duration_minutes, marks_per_correct, negative_marks,
          published, metadata_verified, generated_by, set_number, created_at
        )
        SELECT
          id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
          questions_json, total_questions, duration_minutes, marks_per_correct, negative_marks,
          published, metadata_verified, generated_by, 1, created_at
        FROM daily_papers;
        DROP TABLE daily_papers;
        ALTER TABLE daily_papers_v2 RENAME TO daily_papers;
        CREATE INDEX IF NOT EXISTS idx_daily_papers_date ON daily_papers(paper_date DESC);
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('daily_papers v2 migration warning:', err);
    }
  }

  // Purge incomplete daily_pyq and daily_mock rows that have fewer than 100 questions so only complete 100Q sets are ever served
  db.prepare(
    "DELETE FROM daily_papers WHERE paper_type IN ('daily_pyq', 'daily_mock') AND total_questions < 100"
  ).run();
}

interface DbExamConfigRow {
  exam_code: string;
  name: string;
  short_name: string;
  exam_group: string;
  description: string;
  total_questions: number;
  duration_minutes: number;
  marks_per_correct: number;
  negative_marks: number;
  subject_distribution_json: string;
  section_timing_enabled?: number;
  section_rules_json?: string | null;
  logo_url?: string | null;
  enabled: number;
  updated_at: string;
}

function mapExamConfigRow(r: DbExamConfigRow): ExamConfig {
  let sectionRules: ExamConfig['sectionRules'] = [];
  if (r.section_rules_json) {
    try {
      const parsed = JSON.parse(r.section_rules_json);
      if (Array.isArray(parsed)) sectionRules = parsed;
    } catch {
      sectionRules = [];
    }
  }
  return {
    examCode: r.exam_code,
    name: r.name,
    shortName: r.short_name,
    examGroup: (r.exam_group === 'railway' || r.exam_group === 'ssc' ? r.exam_group : 'other') as ExamGroup,
    description: r.description,
    totalQuestions: r.total_questions,
    durationMinutes: r.duration_minutes,
    marksPerCorrect: r.marks_per_correct,
    negativeMarks: r.negative_marks,
    subjectDistribution: JSON.parse(r.subject_distribution_json) as Partial<Record<SubjectKey, number>>,
    sectionTimingEnabled: Number(r.section_timing_enabled) === 1,
    sectionRules,
    logoUrl: r.logo_url || null,
    enabled: r.enabled === 1,
    updatedAt: r.updated_at,
  };
}

export function listExamConfigs(db: DatabaseSync, includeDisabled = false): ExamConfig[] {
  const sql = includeDisabled
    ? 'SELECT * FROM exam_configs ORDER BY exam_group ASC, name ASC'
    : 'SELECT * FROM exam_configs WHERE enabled = 1 ORDER BY exam_group ASC, name ASC';
  const rows = db.prepare(sql).all() as unknown as DbExamConfigRow[];
  return rows.map(mapExamConfigRow);
}

export function getExamConfig(db: DatabaseSync, examCode: string): ExamConfig | null {
  const row = db
    .prepare('SELECT * FROM exam_configs WHERE exam_code = ?')
    .get(examCode) as unknown as DbExamConfigRow | undefined;
  return row ? mapExamConfigRow(row) : null;
}

export function updateExamConfig(
  db: DatabaseSync,
  examCode: string,
  patch: Partial<ExamConfig>
): ExamConfig | null {
  const existing = getExamConfig(db, examCode);
  if (!existing) return null;

  const totalQuestions = Math.max(10, Math.min(250, Math.round(Number(patch.totalQuestions) || existing.totalQuestions)));
  const durationMinutes = Math.max(5, Math.min(240, Math.round(Number(patch.durationMinutes) || existing.durationMinutes)));
  const marksPerCorrect = Math.max(0.25, Math.min(10, Number(patch.marksPerCorrect) || existing.marksPerCorrect));
  const negativeMarks = Math.max(0, Math.min(5, Number(patch.negativeMarks ?? existing.negativeMarks)));
  const enabled = typeof patch.enabled === 'boolean' ? patch.enabled : existing.enabled;
  const dist =
    patch.subjectDistribution && typeof patch.subjectDistribution === 'object'
      ? patch.subjectDistribution
      : existing.subjectDistribution;
  const sectionTimingEnabled =
    typeof patch.sectionTimingEnabled === 'boolean'
      ? patch.sectionTimingEnabled
      : Boolean(existing.sectionTimingEnabled);
  const sectionRules = Array.isArray(patch.sectionRules) ? patch.sectionRules : existing.sectionRules || [];
  const logoUrl =
    patch.logoUrl !== undefined
      ? typeof patch.logoUrl === 'string' && patch.logoUrl.trim()
        ? patch.logoUrl.trim().slice(0, 400)
        : null
      : existing.logoUrl || null;
  const updatedAt = new Date().toISOString();

  db.prepare(`
    UPDATE exam_configs SET
      name = ?, short_name = ?, description = ?, total_questions = ?, duration_minutes = ?,
      marks_per_correct = ?, negative_marks = ?, subject_distribution_json = ?,
      section_timing_enabled = ?, section_rules_json = ?, logo_url = ?, enabled = ?, updated_at = ?
    WHERE exam_code = ?
  `).run(
    (patch.name || existing.name).slice(0, 80),
    (patch.shortName || existing.shortName).slice(0, 40),
    (patch.description ?? existing.description).slice(0, 240),
    totalQuestions,
    durationMinutes,
    marksPerCorrect,
    negativeMarks,
    JSON.stringify(dist),
    sectionTimingEnabled ? 1 : 0,
    JSON.stringify(sectionRules),
    logoUrl,
    enabled ? 1 : 0,
    updatedAt,
    examCode
  );

  return getExamConfig(db, examCode);
}

export function createExamConfig(
  db: DatabaseSync,
  input: {
    examCode?: string;
    name: string;
    shortName?: string;
    examGroup?: ExamGroup;
    description?: string;
    totalQuestions?: number;
    durationMinutes?: number;
    marksPerCorrect?: number;
    negativeMarks?: number;
    subjectDistribution?: Partial<Record<SubjectKey, number>>;
    sectionTimingEnabled?: boolean;
    sectionRules?: ExamConfig['sectionRules'];
    logoUrl?: string | null;
    enabled?: boolean;
  }
): ExamConfig {
  const rawCode = (input.examCode || input.name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!rawCode) {
    throw new Error('Exam code or name is required.');
  }
  const existing = getExamConfig(db, rawCode);
  if (existing) {
    return updateExamConfig(db, rawCode, input) || existing;
  }

  const totalQuestions = Math.max(10, Math.min(250, Math.round(Number(input.totalQuestions) || 100)));
  const durationMinutes = Math.max(5, Math.min(240, Math.round(Number(input.durationMinutes) || 90)));
  const marksPerCorrect = Math.max(0.25, Math.min(10, Number(input.marksPerCorrect) || 1));
  const negativeMarks = Math.max(0, Math.min(5, Number(input.negativeMarks ?? 0.25)));
  const examGroup: ExamGroup =
    input.examGroup === 'railway' || input.examGroup === 'ssc' ? input.examGroup : 'other';
  const dist: Partial<Record<SubjectKey, number>> =
    input.subjectDistribution && Object.keys(input.subjectDistribution).length > 0
      ? input.subjectDistribution
      : {
          gk: Math.round(totalQuestions * 0.25),
          maths: Math.round(totalQuestions * 0.25),
          reasoning: Math.round(totalQuestions * 0.25),
          science: totalQuestions - Math.round(totalQuestions * 0.25) * 3,
        };
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO exam_configs (
      exam_code, name, short_name, exam_group, description,
      total_questions, duration_minutes, marks_per_correct, negative_marks,
      subject_distribution_json, section_timing_enabled, section_rules_json, logo_url, enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rawCode,
    input.name.trim().slice(0, 80),
    (input.shortName || input.name).trim().slice(0, 40),
    examGroup,
    (input.description || `${totalQuestions} Qs · ${durationMinutes} mins`).slice(0, 240),
    totalQuestions,
    durationMinutes,
    marksPerCorrect,
    negativeMarks,
    JSON.stringify(dist),
    input.sectionTimingEnabled ? 1 : 0,
    JSON.stringify(Array.isArray(input.sectionRules) ? input.sectionRules : []),
    input.logoUrl ? String(input.logoUrl).trim().slice(0, 400) : null,
    input.enabled === false ? 0 : 1,
    now
  );

  return getExamConfig(db, rawCode)!;
}

export function deleteExamConfig(db: DatabaseSync, examCode: string): boolean {
  const res = db.prepare('DELETE FROM exam_configs WHERE exam_code = ?').run(examCode);
  return res.changes > 0;
}

function getTodayDateKey(): string {
  // IST YYYY-MM-DD so daily papers flip at midnight India Standard Time
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const copy = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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

function mapQuestionRow(r: DbQuestionRow): Question {
  return {
    id: r.id,
    subject: VALID_SUBJECTS.has(r.subject as SubjectKey) ? (r.subject as SubjectKey) : 'maths',
    topic: r.topic,
    examCategory: (r.exam_category || 'Practice') as ExamCategory,
    examName: r.exam_name || '',
    examYear: r.exam_year || 0,
    difficulty: (r.difficulty || 'Medium') as DifficultyLevel,
    questionEn: r.question_en,
    questionHi: r.question_hi,
    optionsEn: JSON.parse(r.options_en) as [string, string, string, string],
    optionsHi: JSON.parse(r.options_hi) as [string, string, string, string],
    correctIndex: r.correct_index,
    explanationEn: r.explanation_en,
    explanationHi: r.explanation_hi,
    source: (r.source || 'sample') as Question['source'],
    questionOrigin: r.source === 'ai_generated' ? 'mock_ai' : 'pyq',
    visualType: (r.visual_type || null) as Question['visualType'],
    examShift: r.exam_shift ?? null,
    metadataVerified: Boolean(r.metadata_verified),
    createdAt: r.created_at,
  };
}

function getAllQuestions(db: DatabaseSync): Question[] {
  const rows = db.prepare('SELECT * FROM questions ORDER BY created_at DESC').all() as unknown as DbQuestionRow[];
  return rows.map(mapQuestionRow);
}

export function getOrBuildDailyFree20Paper(db: DatabaseSync): DailyPaperPayload {
  const today = getTodayDateKey();
  const existing = db
    .prepare("SELECT * FROM daily_papers WHERE paper_date = ? AND paper_type = 'daily_free_20' AND exam_code = 'all_exams'")
    .get(today) as
    | {
        id: string;
        paper_date: string;
        paper_type: string;
        exam_code: string;
        exam_name: string;
        title: string;
        question_origin: string;
        questions_json: string;
        total_questions: number;
        duration_minutes: number;
        marks_per_correct: number;
        negative_marks: number;
        published: number;
        metadata_verified: number;
        generated_by: string;
        created_at: string;
      }
    | undefined;

  if (existing) {
    return {
      id: existing.id,
      paperDate: existing.paper_date,
      paperType: 'daily_free_20',
      examCode: existing.exam_code,
      examName: existing.exam_name,
      title: existing.title,
      questionOrigin: 'pyq',
      questions: JSON.parse(existing.questions_json) as Question[],
      totalQuestions: existing.total_questions,
      durationMinutes: existing.duration_minutes,
      marksPerCorrect: existing.marks_per_correct,
      negativeMarks: existing.negative_marks,
      published: existing.published === 1,
      metadataVerified: existing.metadata_verified === 1,
      generatedBy: 'system',
      createdAt: existing.created_at,
    };
  }

  const all = getAllQuestions(db).filter((q) => q.source !== 'ai_generated');
  const subjectOrder: SubjectKey[] = ['maths', 'reasoning', 'gk', 'science', 'english'];
  const picked: Question[] = [];
  const usedIds = new Set<string>();

  // Balance 4 questions per subject across Maths, Reasoning, GA, Science, English = 20
  for (const subj of subjectOrder) {
    const pool = deterministicShuffle(
      all.filter((q) => q.subject === subj),
      `${today}-${subj}`
    );
    for (const q of pool.slice(0, 4)) {
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        picked.push({ ...q, questionOrigin: 'pyq' });
      }
    }
  }

  if (picked.length < 20) {
    const remaining = deterministicShuffle(
      all.filter((q) => !usedIds.has(q.id)),
      `${today}-fill`
    );
    for (const q of remaining) {
      if (picked.length >= 20) break;
      usedIds.add(q.id);
      picked.push({ ...q, questionOrigin: 'pyq' });
    }
  }

  const id = `dfree-${today}`;
  const createdAt = new Date().toISOString();
  const title = `Daily 20-Question PYQ Drill (${today})`;
  const metadataVerified = picked.every((q) => Boolean(q.metadataVerified));

  db.prepare(`
    INSERT OR IGNORE INTO daily_papers (
      id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
      questions_json, total_questions, duration_minutes, marks_per_correct, negative_marks,
      published, metadata_verified, generated_by, created_at
    ) VALUES (?, ?, 'daily_free_20', 'all_exams', 'SSC & Railway Mixed PYQs', ?, 'pyq', ?, ?, 20, 1, 0.25, 1, ?, 'system', ?)
  `).run(id, today, title, JSON.stringify(picked), picked.length, metadataVerified ? 1 : 0, createdAt);

  return {
    id,
    paperDate: today,
    paperType: 'daily_free_20',
    examCode: 'all_exams',
    examName: 'SSC & Railway Mixed PYQs',
    title,
    questionOrigin: 'pyq',
    questions: picked,
    totalQuestions: picked.length,
    durationMinutes: 20,
    marksPerCorrect: 1,
    negativeMarks: 0.25,
    published: true,
    metadataVerified,
    generatedBy: 'system',
    createdAt,
  };
}

export function getOrBuildDailyPyqPaper(db: DatabaseSync, examCode: string): DailyPaperPayload {
  const cfg = getExamConfig(db, examCode) || getExamConfig(db, 'rrb_ntpc_cbt1')!;
  const today = getTodayDateKey();

  const existing = db
    .prepare("SELECT * FROM daily_papers WHERE paper_date = ? AND paper_type = 'daily_pyq' AND exam_code = ?")
    .get(today, cfg.examCode) as
    | {
        id: string;
        paper_date: string;
        exam_code: string;
        exam_name: string;
        title: string;
        questions_json: string;
        total_questions: number;
        duration_minutes: number;
        marks_per_correct: number;
        negative_marks: number;
        published: number;
        metadata_verified: number;
        created_at: string;
      }
    | undefined;

  if (existing && existing.total_questions >= 100) {
    const parsedQs = JSON.parse(existing.questions_json) as Question[];
    if (Array.isArray(parsedQs) && parsedQs.length >= 100) {
      return {
        id: existing.id,
        paperDate: existing.paper_date,
        paperType: 'daily_pyq',
        examCode: existing.exam_code,
        examName: existing.exam_name,
        title: existing.title,
        questionOrigin: 'pyq',
        questions: parsedQs.slice(0, 100),
        totalQuestions: 100,
        durationMinutes: existing.duration_minutes,
        marksPerCorrect: existing.marks_per_correct,
        negativeMarks: existing.negative_marks,
        published: existing.published === 1,
        metadataVerified: existing.metadata_verified === 1,
        generatedBy: 'system',
        createdAt: existing.created_at,
      };
    }
  }

  const allPyqs = getAllQuestions(db).filter(
    (q) =>
      q.source !== 'ai_generated' &&
      q.questionEn.trim().length >= 8 &&
      Array.isArray(q.optionsEn) &&
      q.optionsEn.length === 4 &&
      q.optionsEn.every((o) => String(o).trim().length > 0)
  );
  const groupTag = cfg.examGroup === 'railway' ? 'Railway' : cfg.examGroup === 'ssc' ? 'SSC' : '';
  const targetPrefix = cfg.shortName.split(' ')[0].toLowerCase();

  const exactPool = allPyqs.filter(
    (q) =>
      (q.examName && q.examName.toLowerCase().includes(targetPrefix)) ||
      (groupTag && q.examCategory === groupTag)
  );

  const combinedPool = [
    ...deterministicShuffle(exactPool, `${today}-pyq-exact-${cfg.examCode}`),
    ...deterministicShuffle(allPyqs, `${today}-pyq-all-${cfg.examCode}`),
  ];

  const seenQIds = new Set<string>();
  const seenPrompts = new Set<string>();
  const picked: Question[] = [];

  // First allocate by official subject distribution up to 100 questions
  const distEntries = Object.entries(cfg.subjectDistribution || {}).filter(([, c]) => Number(c) > 0);
  for (const [subj, cntRaw] of distEntries) {
    const want = Number(cntRaw) || 0;
    let secCount = 0;
    for (const q of combinedPool) {
      if (picked.length >= 100 || secCount >= want) break;
      if (q.subject !== subj) continue;
      const norm = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seenQIds.has(q.id) || seenPrompts.has(norm)) continue;
      seenQIds.add(q.id);
      seenPrompts.add(norm);
      picked.push({
        ...q,
        questionOrigin: 'pyq' as const,
      });
      secCount++;
    }
  }

  // Top up any remaining slots strictly from unique valid questions up to exact 100
  for (const q of combinedPool) {
    if (picked.length >= 100) break;
    const norm = q.questionEn.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenQIds.has(q.id) || seenPrompts.has(norm)) continue;
    seenQIds.add(q.id);
    seenPrompts.add(norm);
    picked.push({
      ...q,
      questionOrigin: 'pyq' as const,
    });
  }

  const finalDuration = cfg.durationMinutes;
  const id = `dpyq-${today}-${cfg.examCode}`;
  const createdAt = new Date().toISOString();
  const title = `Daily PYQ Paper · ${cfg.name} (${today})`;
  const metadataVerified = picked.length > 0 && picked.every((q) => Boolean(q.metadataVerified));

  db.prepare(`
    INSERT INTO daily_papers (
      id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
      questions_json, total_questions, duration_minutes, marks_per_correct, negative_marks,
      published, metadata_verified, generated_by, set_number, created_at
    ) VALUES (?, ?, 'daily_pyq', ?, ?, ?, 'pyq', ?, ?, ?, ?, ?, 1, ?, 'system', 1, ?)
    ON CONFLICT(paper_date, paper_type, exam_code, set_number) DO UPDATE SET
      questions_json = excluded.questions_json,
      total_questions = excluded.total_questions,
      duration_minutes = excluded.duration_minutes,
      metadata_verified = excluded.metadata_verified
  `).run(
    id,
    today,
    cfg.examCode,
    cfg.name,
    title,
    JSON.stringify(picked),
    picked.length,
    finalDuration,
    cfg.marksPerCorrect,
    cfg.negativeMarks,
    metadataVerified ? 1 : 0,
    createdAt
  );

  return {
    id,
    paperDate: today,
    paperType: 'daily_pyq',
    examCode: cfg.examCode,
    examName: cfg.name,
    title,
    questionOrigin: 'pyq',
    questions: picked,
    totalQuestions: picked.length,
    durationMinutes: finalDuration,
    marksPerCorrect: cfg.marksPerCorrect,
    negativeMarks: cfg.negativeMarks,
    published: true,
    metadataVerified,
    generatedBy: 'system',
    createdAt,
  };
}

export function pruneExpiredDailyPapers(db: DatabaseSync): number {
  const cutoffDate = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const res = db.prepare('DELETE FROM daily_papers WHERE paper_date < ?').run(cutoffDate);
  return Number(res.changes || 0);
}

export async function generateDailyAiMockTest(
  db: DatabaseSync,
  getGeminiClient: () => GoogleGenAI | null,
  examCode: string,
  opts: { force?: boolean; batchSize?: number; setNumber?: 1 | 2; onTokensUsed?: (tokens: number) => void } = {}
): Promise<{ paper: DailyPaperPayload; aiGeneratedCount: number; notice?: string }> {
  const cfg = getExamConfig(db, examCode) || getExamConfig(db, 'rrb_ntpc_cbt1')!;
  const today = getTodayDateKey();
  const setNumber: 1 | 2 = opts.setNumber === 2 ? 2 : 1;
  const targetTotal = 100;

  if (!opts.force) {
    const existing = db
      .prepare("SELECT * FROM daily_papers WHERE paper_date = ? AND paper_type = 'daily_mock' AND exam_code = ? AND set_number = ?")
      .get(today, cfg.examCode, setNumber) as
      | {
          id: string;
          paper_date: string;
          exam_code: string;
          exam_name: string;
          title: string;
          questions_json: string;
          total_questions: number;
          duration_minutes: number;
          marks_per_correct: number;
          negative_marks: number;
          published: number;
          metadata_verified: number;
          generated_by: string;
          set_number?: number;
          created_at: string;
        }
      | undefined;

    if (existing && existing.total_questions >= targetTotal && existing.published === 1) {
      const existingQs = JSON.parse(existing.questions_json) as Question[];
      if (Array.isArray(existingQs) && existingQs.length >= targetTotal) {
        return {
          paper: {
            id: existing.id,
            paperDate: existing.paper_date,
            paperType: 'daily_mock',
            examCode: existing.exam_code,
            examName: existing.exam_name,
            title: existing.title,
            questionOrigin: 'mock_ai',
            questions: existingQs.slice(0, targetTotal),
            totalQuestions: targetTotal,
            durationMinutes: existing.duration_minutes,
            marksPerCorrect: existing.marks_per_correct,
            negativeMarks: existing.negative_marks,
            published: true,
            metadataVerified: false,
            generatedBy: (existing.generated_by || 'gemini_ai') as DailyPaperSummary['generatedBy'],
            setNumber,
            createdAt: existing.created_at,
          },
          aiGeneratedCount: 0,
        };
      }
    }
  }

  // Collect IDs & normalized prompt stems from recent daily mocks (30d) + today's Set 1/Set 2 so Set 1 & Set 2 NEVER overlap
  const recentCutoff = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const recentPapers = db
    .prepare("SELECT questions_json, set_number, paper_date FROM daily_papers WHERE paper_type = 'daily_mock' AND exam_code = ? AND paper_date >= ?")
    .all(cfg.examCode, recentCutoff) as Array<{ questions_json: string; set_number: number; paper_date: string }>;

  const siblingUsedIds = new Set<string>();
  const siblingUsedStems = new Set<string>();
  for (const rp of recentPapers) {
    if (rp.paper_date === today && rp.set_number === setNumber) continue;
    try {
      const qs = JSON.parse(rp.questions_json) as Question[];
      for (const q of qs) {
        if (q.id) siblingUsedIds.add(q.id);
        if (q.questionEn) {
          siblingUsedStems.add(q.questionEn.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80));
        }
      }
    } catch {
      // ignore malformed
    }
  }

  const ai = getGeminiClient();
  const generatedQuestions: Question[] = [];
  let notice: string | undefined;

  const existingNormalized = new Set<string>(siblingUsedStems);
  for (const q of getAllQuestions(db)) {
    existingNormalized.add(q.questionEn.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80));
  }

  if (ai) {
    const subjectsToCover = Object.entries(cfg.subjectDistribution)
      .filter(([, cnt]) => Number(cnt) > 0)
      .map(([subj, cnt]) => `${subj}: ${cnt}`);

    // Generate up to 2 crisp Gemini batches (up to 50Q total fresh AI Qs per paper) + retries so we get fast reliable generation
    for (let batchIdx = 0; batchIdx < 2 && generatedQuestions.length < 45; batchIdx++) {
      const batchWant = 25;
      let batchSuccess = false;
      for (let retry = 0; retry < 2 && !batchSuccess; retry++) {
        try {
          const prompt =
            `Generate ${batchWant} original, exam-level MOCK QUESTIONS for ${cfg.name} (${today} Set-${setNumber}, Batch ${batchIdx + 1}).\n` +
            `Official subject weightage: ${subjectsToCover.join(', ')}.\n` +
            `STRICT RULES:\n` +
            `1. Original fresh exam questions (NO past shift/date claims, NO duplicate concepts from Set ${setNumber === 1 ? 2 : 1}).\n` +
            `2. Double-check all arithmetic, reasoning, and science facts.\n` +
            `3. Crisp English (questionEn, optionsEn[4], explanationEn) & Hindi (questionHi, optionsHi[4], explanationHi).\n` +
            `4. Allowed subjects: ${Object.keys(cfg.subjectDistribution).join(', ')}.\n` +
            `5. correctIndex integer 0..3 matching exact answer.`;

          const resp = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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

          const raw = (resp.text || '[]').trim();
          opts.onTokensUsed?.(Math.round((prompt.length + raw.length) / 4));
          const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;

          if (Array.isArray(parsed) && parsed.length > 0) {
            const nowIso = new Date().toISOString();
            for (const item of parsed) {
              const subjRaw = String(item.subject || 'gk');
              const subj = VALID_SUBJECTS.has(subjRaw as SubjectKey) ? (subjRaw as SubjectKey) : 'gk';
              const qEn = String(item.questionEn || '').trim();
              const optsEn = Array.isArray(item.optionsEn) ? item.optionsEn.map(String) : [];
              const optsHi = Array.isArray(item.optionsHi) ? item.optionsHi.map(String) : optsEn;
              if (qEn.length < 8 || optsEn.length !== 4 || optsEn.some((o) => !o.trim())) continue;

              const norm = qEn.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
              if (existingNormalized.has(norm)) continue;
              existingNormalized.add(norm);

              const diff: DifficultyLevel =
                item.difficulty === 'Easy' || item.difficulty === 'Hard' ? item.difficulty : 'Medium';
              const corrNum = Number(item.correctIndex);
              const corrIdx = Number.isInteger(corrNum) && corrNum >= 0 && corrNum <= 3 ? corrNum : 0;

              generatedQuestions.push({
                id: `aimock-${today}-s${setNumber}-${cfg.examCode}-${crypto.randomUUID().slice(0, 6)}`,
                subject: subj,
                topic: String(item.topic || 'Mixed Syllabus').slice(0, 60),
                examCategory: cfg.examGroup === 'railway' ? 'Railway' : cfg.examGroup === 'ssc' ? 'SSC' : 'Other',
                examName: `${cfg.name} Daily Mock Set ${setNumber}`,
                examYear: Number(today.slice(0, 4)),
                difficulty: diff,
                questionEn: qEn,
                questionHi: String(item.questionHi || qEn).trim(),
                optionsEn: optsEn.slice(0, 4) as [string, string, string, string],
                optionsHi: (optsHi.length === 4 ? optsHi : optsEn).slice(0, 4) as [string, string, string, string],
                correctIndex: corrIdx,
                explanationEn: String(item.explanationEn || 'Solved step by step per official pattern.').trim(),
                explanationHi: String(item.explanationHi || item.explanationEn || '').trim(),
                source: 'ai_generated',
                questionOrigin: 'mock_ai',
                examShift: `DAILY MOCK SET ${setNumber}`,
                metadataVerified: false,
                createdAt: nowIso,
              });
            }
            batchSuccess = true;
          }
        } catch (err) {
          notice = err instanceof Error ? err.message : 'Gemini daily mock batch retry triggered';
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
  } else {
    notice = 'GEMINI_API_KEY is not configured; built unique 100-question daily mock using verified syllabus questions.';
  }

  // Fill strictly up to exact 100 unique non-overlapping questions respecting subject distribution & Set 1 vs Set 2 disjointness
  const finalQuestions: Question[] = [...generatedQuestions];
  const usedIds = new Set<string>([...siblingUsedIds, ...finalQuestions.map((f) => f.id)]);
  const usedPrompts = new Set<string>([
    ...siblingUsedStems,
    ...finalQuestions.map((f) => f.questionEn.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80)),
  ]);

  if (finalQuestions.length < targetTotal) {
    const allowedSubjects = new Set(Object.keys(cfg.subjectDistribution) as SubjectKey[]);
    const allQuestionsList = getAllQuestions(db).filter(
      (q) =>
        q.questionEn.trim().length >= 8 &&
        Array.isArray(q.optionsEn) &&
        q.optionsEn.length === 4 &&
        q.optionsEn.every((o) => String(o).trim().length > 0)
    );
    const primaryPool = deterministicShuffle(
      allQuestionsList.filter((q) => allowedSubjects.has(q.subject)),
      `${today}-set${setNumber}-primary-${cfg.examCode}`
    );
    const topupPool = deterministicShuffle(
      allQuestionsList,
      `${today}-set${setNumber}-topup-${cfg.examCode}`
    );

    const addFromPool = (pool: Question[], respectSibling: boolean) => {
      for (const q of pool) {
        if (finalQuestions.length >= targetTotal) break;
        const cleanPrompt = q.questionEn.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
        if (usedIds.has(q.id) || usedPrompts.has(cleanPrompt)) continue;
        if (!respectSibling && finalQuestions.some((f) => f.id === q.id)) continue;
        usedIds.add(q.id);
        usedPrompts.add(cleanPrompt);
        finalQuestions.push({
          ...q,
          questionOrigin: 'mock_ai',
          examShift: `DAILY MOCK SET ${setNumber}`,
        });
      }
    };

    // Pass 1: disjoint from today's sibling set & last 30 days
    addFromPool([...primaryPool, ...topupPool], true);

    // Pass 2: if DB total questions < 200 across both sets combined, only exclude today's sibling set (never repeat within same paper or same day Set 1 vs Set 2 if avoidable)
    if (finalQuestions.length < targetTotal) {
      const todaySibling = db
        .prepare("SELECT questions_json FROM daily_papers WHERE paper_date = ? AND paper_type = 'daily_mock' AND exam_code = ? AND set_number != ?")
        .get(today, cfg.examCode, setNumber) as { questions_json?: string } | undefined;
      const todaySiblingIds = new Set<string>();
      if (todaySibling?.questions_json) {
        try {
          for (const sq of JSON.parse(todaySibling.questions_json) as Question[]) {
            if (sq.id) todaySiblingIds.add(sq.id);
          }
        } catch {
          // ignore
        }
      }
      const inThisPaper = new Set(finalQuestions.map((f) => f.id));
      for (const q of topupPool) {
        if (finalQuestions.length >= targetTotal) break;
        if (inThisPaper.has(q.id) || todaySiblingIds.has(q.id)) continue;
        inThisPaper.add(q.id);
        finalQuestions.push({ ...q, questionOrigin: 'mock_ai', examShift: `DAILY MOCK SET ${setNumber}` });
      }
      // Final safety pass ONLY if total bank size < 100
      for (const q of topupPool) {
        if (finalQuestions.length >= targetTotal) break;
        if (inThisPaper.has(q.id)) continue;
        inThisPaper.add(q.id);
        finalQuestions.push({ ...q, questionOrigin: 'mock_ai', examShift: `DAILY MOCK SET ${setNumber}` });
      }
    }
  }

  const trimmed = finalQuestions.slice(0, targetTotal);
  const isComplete = trimmed.length === targetTotal;
  const id = `dmock-${today}-${cfg.examCode}-s${setNumber}`;
  const createdAt = new Date().toISOString();
  const title = `Daily AI Mock · ${cfg.shortName} · Set ${setNumber} (${today})`;

  if (isComplete) {
    db.prepare(`
      INSERT INTO daily_papers (
        id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
        questions_json, total_questions, duration_minutes, marks_per_correct, negative_marks,
        published, metadata_verified, generated_by, set_number, created_at
      ) VALUES (?, ?, 'daily_mock', ?, ?, ?, 'mock_ai', ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)
      ON CONFLICT(paper_date, paper_type, exam_code, set_number) DO UPDATE SET
        questions_json = excluded.questions_json,
        total_questions = excluded.total_questions,
        duration_minutes = excluded.duration_minutes,
        published = 1,
        generated_by = excluded.generated_by,
        created_at = excluded.created_at
    `).run(
      id,
      today,
      cfg.examCode,
      cfg.name,
      title,
      JSON.stringify(trimmed),
      trimmed.length,
      cfg.durationMinutes,
      cfg.marksPerCorrect,
      cfg.negativeMarks,
      generatedQuestions.length > 0 ? 'gemini_ai' : 'system',
      setNumber,
      createdAt
    );
  }

  return {
    paper: {
      id,
      paperDate: today,
      paperType: 'daily_mock',
      examCode: cfg.examCode,
      examName: cfg.name,
      title,
      questionOrigin: 'mock_ai',
      questions: trimmed,
      totalQuestions: trimmed.length,
      durationMinutes: cfg.durationMinutes,
      marksPerCorrect: cfg.marksPerCorrect,
      negativeMarks: cfg.negativeMarks,
      published: isComplete,
      metadataVerified: false,
      generatedBy: generatedQuestions.length > 0 ? 'gemini_ai' : 'system',
      setNumber,
      createdAt,
    },
    aiGeneratedCount: generatedQuestions.length,
    notice,
  };
}

export function listDailyPapersSummary(db: DatabaseSync, limit = 60): DailyPaperSummary[] {
  const rows = db
    .prepare(`
      SELECT id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
             total_questions, duration_minutes, marks_per_correct, negative_marks,
             published, metadata_verified, generated_by, set_number, created_at
      FROM daily_papers
      ORDER BY paper_date DESC, set_number ASC, created_at DESC
      LIMIT ?
    `)
    .all(limit) as Array<{
    id: string;
    paper_date: string;
    paper_type: string;
    exam_code: string;
    exam_name: string;
    title: string;
    question_origin: string;
    total_questions: number;
    duration_minutes: number;
    marks_per_correct: number;
    negative_marks: number;
    published: number;
    metadata_verified: number;
    generated_by: string;
    set_number?: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    paperDate: r.paper_date,
    paperType: r.paper_type as DailyPaperSummary['paperType'],
    examCode: r.exam_code,
    examName: r.exam_name,
    title: r.title,
    questionOrigin: (r.question_origin === 'mock_ai' ? 'mock_ai' : 'pyq') as DailyPaperSummary['questionOrigin'],
    totalQuestions: r.total_questions,
    durationMinutes: r.duration_minutes,
    marksPerCorrect: r.marks_per_correct,
    negativeMarks: r.negative_marks,
    published: r.published === 1,
    metadataVerified: r.metadata_verified === 1,
    generatedBy: (r.generated_by || 'system') as DailyPaperSummary['generatedBy'],
    setNumber: (Number(r.set_number) === 2 ? 2 : 1) as 1 | 2,
    createdAt: r.created_at,
  }));
}

export function getDailyTestsHistory(
  db: DatabaseSync,
  opts: { examCode?: string; date?: string; limit?: number; offset?: number } = {}
): { items: DailyPaperSummary[]; total: number } {
  const cutoffDate = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const clauses: string[] = ["paper_type = 'daily_mock'", 'published = 1', 'total_questions >= 100', 'paper_date >= ?'];
  const params: (string | number)[] = [cutoffDate];

  if (opts.examCode && opts.examCode !== 'all') {
    clauses.push('exam_code = ?');
    params.push(opts.examCode.trim());
  }
  if (opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date.trim())) {
    clauses.push('paper_date = ?');
    params.push(opts.date.trim());
  }

  const whereSql = clauses.join(' AND ');
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM daily_papers WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const limit = Math.max(1, Math.min(120, Number(opts.limit) || 60));
  const offset = Math.max(0, Number(opts.offset) || 0);

  const rows = db
    .prepare(`
      SELECT id, paper_date, paper_type, exam_code, exam_name, title, question_origin,
             total_questions, duration_minutes, marks_per_correct, negative_marks,
             published, metadata_verified, generated_by, set_number, created_at
      FROM daily_papers
      WHERE ${whereSql}
      ORDER BY paper_date DESC, set_number ASC, created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset) as Array<Record<string, unknown>>;

  return {
    total: Number(countRow?.cnt || 0),
    items: rows.map((r) => ({
      id: String(r.id),
      paperDate: String(r.paper_date),
      paperType: 'daily_mock',
      examCode: String(r.exam_code),
      examName: String(r.exam_name),
      title: String(r.title),
      questionOrigin: 'mock_ai',
      totalQuestions: Number(r.total_questions || 100),
      durationMinutes: Number(r.duration_minutes || 90),
      marksPerCorrect: Number(r.marks_per_correct || 1),
      negativeMarks: Number(r.negative_marks || 0.25),
      published: Number(r.published) === 1,
      metadataVerified: Number(r.metadata_verified) === 1,
      generatedBy: (String(r.generated_by || 'gemini_ai')) as DailyPaperSummary['generatedBy'],
      setNumber: (Number(r.set_number) === 2 ? 2 : 1) as 1 | 2,
      createdAt: String(r.created_at),
    })),
  };
}

export function getDailyPaperById(db: DatabaseSync, id: string): DailyPaperPayload | null {
  const r = db.prepare('SELECT * FROM daily_papers WHERE id = ?').get(id) as
    | {
        id: string;
        paper_date: string;
        paper_type: string;
        exam_code: string;
        exam_name: string;
        title: string;
        question_origin: string;
        questions_json: string;
        total_questions: number;
        duration_minutes: number;
        marks_per_correct: number;
        negative_marks: number;
        published: number;
        metadata_verified: number;
        generated_by: string;
        set_number?: number;
        created_at: string;
      }
    | undefined;
  if (!r) return null;
  return {
    id: r.id,
    paperDate: r.paper_date,
    paperType: r.paper_type as DailyPaperPayload['paperType'],
    examCode: r.exam_code,
    examName: r.exam_name,
    title: r.title,
    questionOrigin: (r.question_origin === 'mock_ai' ? 'mock_ai' : 'pyq') as DailyPaperPayload['questionOrigin'],
    questions: JSON.parse(r.questions_json) as Question[],
    totalQuestions: r.total_questions,
    durationMinutes: r.duration_minutes,
    marksPerCorrect: r.marks_per_correct,
    negativeMarks: r.negative_marks,
    published: r.published === 1,
    metadataVerified: r.metadata_verified === 1,
    generatedBy: (r.generated_by || 'system') as DailyPaperPayload['generatedBy'],
    setNumber: (Number(r.set_number) === 2 ? 2 : 1) as 1 | 2,
    createdAt: r.created_at,
  };
}

export function runYearlyPyqAutomationRefresh(db: DatabaseSync): {
  currentYear: number;
  yearsCovered: number[];
  pyqPapersPreserved: number;
  dailyPyqRefreshedCount: number;
  summary: string;
} {
  const currentYear = new Date().getFullYear();
  const yearRows = db
    .prepare('SELECT DISTINCT year FROM pyq_pdf_papers WHERE published = 1 AND year >= 2020 ORDER BY year DESC')
    .all() as Array<{ year: number }>;
  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM pyq_pdf_papers WHERE published = 1')
    .get() as { cnt: number };

  // Build daily PYQ papers for top core exams safely without modifying historical PYQ records
  const coreExams = ['rrb_ntpc_cbt1', 'ssc_cgl', 'ssc_chsl', 'rrb_group_d', 'rpf_constable', 'up_police'];
  let refreshed = 0;
  for (const code of coreExams) {
    try {
      const p = getOrBuildDailyPyqPaper(db, code);
      if (p.totalQuestions >= 100) refreshed += 1;
    } catch {
      // keep existing
    }
  }

  const yearsCovered = yearRows.map((r) => Number(r.year));
  const summary = `Yearly PYQ Archive Check (${currentYear}): ${Number(countRow?.cnt || 0)} historical PYQ papers preserved intact across ${yearsCovered.length} years; ${refreshed} daily PYQ pattern shifts ready.`;
  db.prepare(
    `INSERT INTO app_settings (key, value) VALUES ('yearly_pyq_last_audit', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(JSON.stringify({ checkedAt: new Date().toISOString(), currentYear, yearsCovered, summary }));

  return {
    currentYear,
    yearsCovered,
    pyqPapersPreserved: Number(countRow?.cnt || 0),
    dailyPyqRefreshedCount: refreshed,
    summary,
  };
}

export function evaluateAndUnlockAchievements(
  db: DatabaseSync,
  userId: string,
  ctx: {
    latestScore?: number;
    previousBestScore?: number | null;
    streakDays?: number;
    completedDailyFree?: boolean;
  }
): StudentAchievement[] {
  const existing = new Set(
    (
      db.prepare('SELECT code FROM student_achievements WHERE user_id = ?').all(userId) as Array<{
        code: string;
      }>
    ).map((r) => r.code)
  );

  const mockCountRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM mock_attempts WHERE user_id = ?')
    .get(userId) as { cnt: number };
  const totalMocks = Number(mockCountRow?.cnt || 0);

  const toUnlock: string[] = [];
  if (totalMocks >= 1 && !existing.has('first_mock')) toUnlock.push('first_mock');
  if (totalMocks >= 10 && !existing.has('mocks_10')) toUnlock.push('mocks_10');
  if (totalMocks >= 50 && !existing.has('mocks_50')) toUnlock.push('mocks_50');
  if (totalMocks >= 100 && !existing.has('mocks_100')) toUnlock.push('mocks_100');
  if ((ctx.streakDays || 0) >= 7 && !existing.has('streak_7')) toUnlock.push('streak_7');
  if (
    typeof ctx.latestScore === 'number' &&
    typeof ctx.previousBestScore === 'number' &&
    ctx.latestScore > ctx.previousBestScore &&
    !existing.has('personal_best')
  ) {
    toUnlock.push('personal_best');
  }
  if (ctx.completedDailyFree && !existing.has('daily_practice_done')) {
    toUnlock.push('daily_practice_done');
  }

  // Check if #1 rank on real leaderboard with at least 2 participants
  const lb = getRealLeaderboard(db, userId);
  if (lb.entries.length >= 2 && lb.entries[0].userId === userId && !existing.has('highest_rank')) {
    toUnlock.push('highest_rank');
  }

  const now = new Date().toISOString();
  const newlyUnlocked: StudentAchievement[] = [];
  const ins = db.prepare(`
    INSERT OR IGNORE INTO student_achievements (user_id, code, title, description, unlocked_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const code of toUnlock) {
    const def = ACHIEVEMENT_DEFS.find((d) => d.code === code);
    if (!def) continue;
    const res = ins.run(userId, def.code, def.title, def.description, now);
    if (res.changes > 0) {
      newlyUnlocked.push({
        code: def.code,
        title: def.title,
        description: def.description,
        unlockedAt: now,
      });
    }
  }

  return newlyUnlocked;
}

export function listStudentAchievements(db: DatabaseSync, userId: string): StudentAchievement[] {
  const rows = db
    .prepare('SELECT code, title, description, unlocked_at FROM student_achievements WHERE user_id = ? ORDER BY unlocked_at DESC')
    .all(userId) as Array<{
    code: string;
    title: string;
    description: string;
    unlocked_at: string;
  }>;
  return rows.map((r) => ({
    code: r.code,
    title: r.title,
    description: r.description,
    unlockedAt: r.unlocked_at,
  }));
}

export const DEFAULT_LEADERBOARD_SETTINGS: LeaderboardSettings = {
  initialBaselineCount: 25008,
  includeBaselineInDisplay: true,
  rankingRule: 'score_accuracy_time',
};

export function getLeaderboardSettings(db: DatabaseSync): LeaderboardSettings {
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = 'leaderboard_settings'")
    .get() as { value?: string } | undefined;
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as Partial<LeaderboardSettings>;
      return {
        initialBaselineCount: Math.max(
          0,
          Math.min(5000000, Math.round(Number(parsed.initialBaselineCount ?? 25008)))
        ),
        includeBaselineInDisplay: parsed.includeBaselineInDisplay !== false,
        rankingRule: 'score_accuracy_time',
      };
    } catch {
      // fall back to default
    }
  }
  return DEFAULT_LEADERBOARD_SETTINGS;
}

export function saveLeaderboardSettings(
  db: DatabaseSync,
  patch: Partial<LeaderboardSettings>
): LeaderboardSettings {
  const cur = getLeaderboardSettings(db);
  const next: LeaderboardSettings = {
    initialBaselineCount:
      typeof patch.initialBaselineCount === 'number' && Number.isFinite(patch.initialBaselineCount)
        ? Math.max(0, Math.min(5000000, Math.round(patch.initialBaselineCount)))
        : cur.initialBaselineCount,
    includeBaselineInDisplay:
      typeof patch.includeBaselineInDisplay === 'boolean'
        ? patch.includeBaselineInDisplay
        : cur.includeBaselineInDisplay,
    rankingRule: 'score_accuracy_time',
  };
  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES ('leaderboard_settings', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(next));
  return next;
}

export function getTestParticipantCounts(db: DatabaseSync): {
  totalAttempts: number;
  byExamCode: Record<string, number>;
  byPaperType: Record<string, number>;
  baselinePool: number;
} {
  const settings = getLeaderboardSettings(db);
  const totalRow = db.prepare('SELECT COUNT(*) AS cnt FROM mock_attempts').get() as { cnt: number };
  const examRows = db
    .prepare(
      "SELECT COALESCE(NULLIF(exam_code, ''), 'general') AS code, COUNT(*) AS cnt FROM mock_attempts GROUP BY code"
    )
    .all() as Array<{ code: string; cnt: number }>;
  const typeRows = db
    .prepare(
      "SELECT COALESCE(NULLIF(paper_type, ''), 'custom_mock') AS ptype, COUNT(*) AS cnt FROM mock_attempts GROUP BY ptype"
    )
    .all() as Array<{ ptype: string; cnt: number }>;

  const byExamCode: Record<string, number> = {};
  for (const r of examRows) {
    byExamCode[r.code] = Number(r.cnt || 0);
  }
  const byPaperType: Record<string, number> = {};
  for (const r of typeRows) {
    byPaperType[r.ptype] = Number(r.cnt || 0);
  }
  return {
    totalAttempts: Number(totalRow?.cnt || 0),
    byExamCode,
    byPaperType,
    baselinePool: settings.includeBaselineInDisplay ? settings.initialBaselineCount : 0,
  };
}

export function getRealLeaderboard(
  db: DatabaseSync,
  currentUserId: string | null,
  period: 'today' | 'weekly' | 'all' = 'all',
  examCode = 'all'
): {
  entries: LeaderboardEntry[];
  myRank: number | null;
  previousRank: number | null;
  rankImprovement: number;
  totalRealParticipants: number;
  baselinePool: number;
  effectiveTotalParticipants: number;
  leaderboardSettings: LeaderboardSettings;
} {
  const settings = getLeaderboardSettings(db);
  const clauses: string[] = ['COALESCE(u.is_suspended, 0) = 0', 'COALESCE(u.blocked, 0) = 0'];
  const params: string[] = [];

  if (period === 'today') {
    clauses.push('substr(m.completed_at, 1, 10) = ?');
    params.push(getTodayDateKey());
  } else if (period === 'weekly') {
    clauses.push('m.completed_at >= ?');
    params.push(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString());
  }

  const normalizedExam = (examCode || 'all').trim();
  if (normalizedExam && normalizedExam !== 'all') {
    clauses.push('(LOWER(COALESCE(m.exam_code, \'\')) = LOWER(?) OR LOWER(m.title) LIKE LOWER(?))');
    params.push(normalizedExam, `%${normalizedExam.replace(/_/g, ' ')}%`);
  }

  const whereSql = clauses.join(' AND ');

  const rows = db
    .prepare(`
      SELECT
        u.id AS user_id,
        u.username,
        u.display_name,
        u.avatar_url,
        u.target_exam,
        COUNT(m.id) AS total_mocks,
        MAX(m.score) AS best_score,
        MAX(CASE WHEN m.max_score > 0 THEN MAX(0, (m.score * 100.0) / m.max_score) ELSE 0 END) AS best_norm_score,
        AVG(CASE WHEN m.max_score > 0 THEN MAX(0, (m.score * 100.0) / m.max_score) ELSE 0 END) AS avg_norm_score,
        AVG(m.accuracy) AS avg_accuracy,
        AVG(CASE WHEN m.time_taken_sec > 0 THEN m.time_taken_sec ELSE m.duration_sec END) AS avg_time_sec,
        SUM(MAX(0, m.score)) AS total_points
      FROM users u
      INNER JOIN mock_attempts m ON m.user_id = u.id
      WHERE ${whereSql}
      GROUP BY u.id
      HAVING COUNT(m.id) > 0
      ORDER BY best_norm_score DESC, avg_accuracy DESC, avg_time_sec ASC, total_points DESC
      LIMIT 100
    `)
    .all(...params) as Array<{
    user_id: string;
    username: string;
    display_name: string;
    avatar_url?: string | null;
    target_exam: string;
    total_mocks: number;
    best_score: number;
    best_norm_score: number;
    avg_norm_score: number;
    avg_accuracy: number;
    avg_time_sec: number;
    total_points: number;
  }>;

  const prevRankRows = db
    .prepare('SELECT user_id, last_rank FROM user_rank_history WHERE scope = ?')
    .all(`${period}:${normalizedExam}`) as Array<{ user_id: string; last_rank: number }>;
  const prevRankMap = new Map(prevRankRows.map((r) => [r.user_id, Number(r.last_rank)]));

  const baselinePool = settings.includeBaselineInDisplay ? settings.initialBaselineCount : 0;
  const totalReal = rows.length;
  const effectiveTotal = baselinePool + totalReal;

  const entries: LeaderboardEntry[] = rows.map((r, idx) => {
    const rank = idx + 1;
    const prevRank = prevRankMap.get(r.user_id) ?? null;
    const rankImprovement = prevRank && prevRank > 0 ? prevRank - rank : 0;
    const normScore = Math.round((Number(r.best_norm_score) || 0) * 10) / 10;
    const pct =
      totalReal <= 1
        ? normScore > 0
          ? Math.min(99.9, Math.max(50, Math.round((50 + normScore * 0.49) * 10) / 10))
          : 50
        : Math.round(((effectiveTotal - rank) / Math.max(1, effectiveTotal)) * 1000) / 10;

    return {
      rank,
      previousRank: prevRank,
      rankImprovement,
      userId: r.user_id,
      username: r.username,
      displayName: r.display_name,
      targetExam: r.target_exam,
      totalMocks: Number(r.total_mocks || 0),
      bestScore: Math.round((Number(r.best_score) || 0) * 100) / 100,
      normalizedScore: normScore,
      avgAccuracy: Math.round(Number(r.avg_accuracy) || 0),
      avgTimeTakenSec: Math.round(Number(r.avg_time_sec) || 0),
      percentile: pct,
      totalPoints: Math.round((Number(r.total_points) || 0) * 100) / 100,
      avatarUrl: r.avatar_url || undefined,
      isCurrentUser: Boolean(currentUserId && r.user_id === currentUserId),
    };
  });

  const me = entries.find((e) => e.isCurrentUser) || null;
  return {
    entries,
    myRank: me?.rank || null,
    previousRank: me?.previousRank ?? null,
    rankImprovement: me?.rankImprovement ?? 0,
    totalRealParticipants: totalReal,
    baselinePool,
    effectiveTotalParticipants: effectiveTotal,
    leaderboardSettings: settings,
  };
}

export function snapshotUserRankHistory(
  db: DatabaseSync,
  userId: string,
  period: 'today' | 'weekly' | 'all' = 'all',
  examCode = 'all'
): { newRank: number | null; previousRank: number | null; rankImprovement: number } {
  const scope = `${period}:${(examCode || 'all').trim()}`;
  const prevRow = db
    .prepare('SELECT last_rank FROM user_rank_history WHERE user_id = ? AND scope = ?')
    .get(userId, scope) as { last_rank: number } | undefined;
  const previousRank = prevRow ? Number(prevRow.last_rank) : null;

  const lb = getRealLeaderboard(db, userId, period, examCode);
  const newRank = lb.myRank;
  const rankImprovement = previousRank && newRank ? previousRank - newRank : 0;

  if (newRank && newRank > 0) {
    db.prepare(`
      INSERT INTO user_rank_history (user_id, scope, last_rank, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, scope) DO UPDATE SET
        last_rank = excluded.last_rank,
        updated_at = excluded.updated_at
    `).run(userId, scope, newRank, new Date().toISOString());
  }

  return { newRank, previousRank, rankImprovement };
}
