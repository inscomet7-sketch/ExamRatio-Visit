import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { GoogleGenAI } from '@google/genai';
import type {
  GovtJob12Sections,
  GovtJobCategory,
  GovtJobDateStatus,
  GovtJobDateStatuses,
  GovtJobNotification,
  GovtJobStatusBadge,
  GovtJobUpdateType,
} from '../src/types/exam.ts';
import { getClientIp, recordAuditLog } from './controlCenter.ts';
import { createExamConfig, getExamConfig } from './examEngine.ts';
import { getAutomationFlags } from './integrationsEngine.ts';
import { ensure400PageBookPdfOnDisk } from './studyMaterialEngine.ts';

const VALID_DATE_STATUSES = new Set<GovtJobDateStatus>(['official', 'expected', 'not_announced']);

export function resolveDefaultGovtJobImage(department: string, title: string): string {
  const hay = `${department} ${title}`.toLowerCase();
  if (/\brpf\b|railway protection/.test(hay)) return '/media/govt-jobs/rpf_railways.svg';
  if (/\brrb\b|railway|ntpc|group d|\balp\b|technician/.test(hay)) return '/media/govt-jobs/rrb_railway.svg';
  if (/\bssc\b|staff selection/.test(hay)) return '/media/govt-jobs/ssc_official.svg';
  if (/\bupsc\b|civil services/.test(hay)) return '/media/govt-jobs/upsc_civil.svg';
  if (/\bibps\b|\bsbi\b|banking/.test(hay)) return '/media/govt-jobs/ibps_banking.svg';
  if (/\bupprpb\b|up police|\bupsssc\b|uttar pradesh/.test(hay)) return '/media/govt-jobs/upprpb_police.svg';
  if (/\bcsbc\b|\bbpssc\b|\bbpsc\b|bihar police|bihar/.test(hay)) return '/media/govt-jobs/csbc_bihar.svg';
  if (/\buksssc\b|uttarakhand/.test(hay)) return '/media/govt-jobs/uksssc_uttarakhand.svg';
  if (/delhi police/.test(hay)) return '/media/govt-jobs/delhi_police.svg';
  if (/\brssb\b|\brpsc\b|rajasthan/.test(hay)) return '/media/govt-jobs/rssb_rajasthan.svg';
  if (/india post|\bgds\b|department of posts/.test(hay)) return '/media/govt-jobs/india_post.svg';
  return '/media/govt-jobs/govt_india_default.svg';
}

export function sanitizeGovtJobImageUrl(
  raw: unknown,
  department: string,
  title: string
): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val || val.startsWith('data:') || val.includes('/uploads/avatars/')) {
    return resolveDefaultGovtJobImage(department, title);
  }
  if (val.startsWith('/media/') || val.startsWith('/uploads/jobs/') || /^https?:\/\//i.test(val)) {
    return val.slice(0, 400);
  }
  return resolveDefaultGovtJobImage(department, title);
}

function inferSingleDateStatus(
  value: string | null | undefined,
  statusBadge?: string | null
): GovtJobDateStatus {
  const trimmed = (value || '').trim();
  if (!trimmed || /not released|not announced|to be notified|awaited|tba/i.test(trimmed)) {
    return 'not_announced';
  }
  if (/expected|tentative|prior|window|likely|approx/i.test(trimmed) || statusBadge === 'Expected') {
    return 'expected';
  }
  return 'official';
}

function deriveDateStatuses(
  rawStatuses: unknown,
  dates: {
    startDate?: string | null;
    lastDate?: string | null;
    examDate?: string | null;
    admitCardDate?: string | null;
    resultDate?: string | null;
    statusBadge?: string | null;
  }
): GovtJobDateStatuses {
  const obj =
    rawStatuses && typeof rawStatuses === 'object' ? (rawStatuses as Record<string, unknown>) : {};
  const pick = (key: keyof GovtJobDateStatuses, val: string | null | undefined): GovtJobDateStatus => {
    const candidate = obj[key];
    if (typeof candidate === 'string' && VALID_DATE_STATUSES.has(candidate as GovtJobDateStatus)) {
      return candidate as GovtJobDateStatus;
    }
    return inferSingleDateStatus(val, dates.statusBadge);
  };
  return {
    startDate: pick('startDate', dates.startDate),
    lastDate: pick('lastDate', dates.lastDate),
    examDate: pick('examDate', dates.examDate),
    admitCardDate: pick('admitCardDate', dates.admitCardDate),
    resultDate: pick('resultDate', dates.resultDate),
  };
}

export interface GovtJobsDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  getGeminiClient: () => GoogleGenAI | null;
}

const RSS_SOURCES: Array<{
  url: string;
  department: string;
  category: GovtJobCategory;
  stateName?: string;
}> = [
  {
    url: 'https://news.google.com/rss/search?q=SSC+CGL+OR+SSC+CHSL+OR+SSC+GD+notification+admit+card+result+2026&hl=en-IN&gl=IN&ceid=IN:en',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
  },
  {
    url: 'https://news.google.com/rss/search?q=RRB+NTPC+OR+RRB+Group+D+OR+RPF+Constable+recruitment+admit+card+2026&hl=en-IN&gl=IN&ceid=IN:en',
    department: 'Railway Recruitment Board (RRB)',
    category: 'Central',
  },
  {
    url: 'https://news.google.com/rss/search?q=UPSC+OR+IBPS+OR+India+Post+GDS+vacancy+notification+2026&hl=en-IN&gl=IN&ceid=IN:en',
    department: 'Central Govt & Banking',
    category: 'Central',
  },
  {
    url: 'https://news.google.com/rss/search?q=UP+Police+OR+UPSSSC+OR+Bihar+Police+OR+BPSC+OR+UKSSSC+OR+RSSB+OR+HSSC+vacancy+2026&hl=en-IN&gl=IN&ceid=IN:en',
    department: 'State Recruitment Boards',
    category: 'State',
  },
];

const CURATED_GOVT_JOBS: Array<Omit<GovtJobNotification, 'sourceHash' | 'publishedAt' | 'updatedAt'>> = [
  {
    id: 'job_ssc_cgl_2026',
    title: 'SSC Combined Graduate Level (CGL) Examination 2026 — Tier-I & II Notification',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
    stateName: null,
    qualification: ['Graduate'],
    vacanciesCount: '17,700+ Posts (Tentative)',
    startDate: '2026-11-18',
    lastDate: '2026-12-28',
    examDate: '2027-02-15 (Expected Window)',
    admitCardDate: 'Expected 4-7 days prior to Tier-I CBT',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'expected',
      admitCardDate: 'expected',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/ssc_official.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'Combined Graduate Level recruitment across Ministries, CAG, Income Tax, CBIC & CBI Group B/C posts. CBT Tier-1 (100 Qs) + Tier-2.',
    linkedExamCode: 'ssc_cgl',
    linkedBookId: 'book_maths_compendium_01',
  },
  {
    id: 'job_rrb_ntpc_2026',
    title: 'RRB NTPC Graduate & Under-Graduate CEN CBT Schedule & Admit Card Release',
    department: 'Railway Recruitment Board (RRB)',
    category: 'Central',
    stateName: null,
    qualification: ['12th', 'Graduate'],
    vacanciesCount: '11,558 Posts',
    startDate: '2026-11-02',
    lastDate: '2026-12-20',
    examDate: '2027-01-18',
    admitCardDate: '2027-01-14 (E-Call Letter)',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/rrb_railway.svg',
    statusBadge: 'Active',
    updateType: 'admit_card',
    officialUrl: 'https://indianrailways.gov.in/',
    applyUrl: 'https://www.rrbapply.gov.in/',
    summary:
      'Station Master, Goods Train Manager, Commercial Apprentice, Clerk & Accounts posts. E-call letters and city intimation slip available.',
    linkedExamCode: 'rrb_ntpc_cbt1',
    linkedBookId: 'book_science_ncert_04',
  },
  {
    id: 'job_rrb_group_d_2026',
    title: 'RRB Level-1 (Group D) Centralised Employment Notice — Track Maintainer & Technical Helper',
    department: 'Railway Recruitment Board (RRB)',
    category: 'Central',
    stateName: null,
    qualification: ['10th', 'ITI'],
    vacanciesCount: '32,438 Posts',
    startDate: '2026-11-14',
    lastDate: '2026-12-30',
    examDate: '2027-03-10 (Expected)',
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'expected',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/rrb_railway.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://indianrailways.gov.in/',
    applyUrl: 'https://www.rrbapply.gov.in/',
    summary:
      'Level-1 Posts across Zonal Railways covering General Science (25Q), Mathematics (25Q), Reasoning (30Q) & GA/CA (20Q).',
    linkedExamCode: 'rrb_group_d',
    linkedBookId: 'book_science_ncert_04',
  },
  {
    id: 'job_ssc_chsl_2026',
    title: 'SSC CHSL (10+2) LDC, JSA & Data Entry Operator Online Form & Exam Schedule',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
    stateName: null,
    qualification: ['12th'],
    vacanciesCount: '3,950+ Posts',
    startDate: '2026-11-10',
    lastDate: '2026-12-24',
    examDate: '2027-02-05',
    admitCardDate: '2027-01-28 (Expected)',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'expected',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/ssc_official.svg',
    statusBadge: 'Active',
    updateType: 'date_extended',
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'Central Ministries clerical & DEO cadre recruitment for 12th pass candidates. Tier-1 carries 100 objective questions (60 min CBT).',
    linkedExamCode: 'ssc_chsl',
    linkedBookId: null,
  },
  {
    id: 'job_rpf_constable_2026',
    title: 'RPF Constable & Sub-Inspector Recruitment — CBT Admit Card & PET Schedule',
    department: 'Ministry of Railways (RPF)',
    category: 'Central',
    stateName: null,
    qualification: ['10th', 'Graduate'],
    vacanciesCount: '4,660 Posts',
    startDate: '2026-10-28',
    lastDate: '2026-12-22',
    examDate: '2027-01-25',
    admitCardDate: '2027-01-21',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/rpf_railways.svg',
    statusBadge: 'Active',
    updateType: 'admit_card',
    officialUrl: 'https://rpf.indianrailways.gov.in/',
    applyUrl: 'https://www.rrbapply.gov.in/',
    summary:
      'Railway Protection Force CBT covers Basic Arithmetic (35Q), General Intelligence & Reasoning (35Q), and General Awareness (50Q).',
    linkedExamCode: 'rpf_constable',
    linkedBookId: 'book_static_gk_15',
  },
  {
    id: 'job_up_police_2026',
    title: 'UP Police Constable & Sub-Inspector Direct Recruitment — Official Board Update',
    department: 'UPPRPB (Uttar Pradesh)',
    category: 'State',
    stateName: 'Uttar Pradesh',
    qualification: ['12th', 'Graduate'],
    vacanciesCount: '19,220 Posts',
    startDate: '2026-11-16',
    lastDate: '2026-12-29',
    examDate: '2027-02-22 (Expected)',
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'expected',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/upprpb_police.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://uppbpb.gov.in/',
    applyUrl: 'https://uppbpb.gov.in/',
    summary:
      'Uttar Pradesh Police Recruitment & Promotion Board examination covering General Hindi, GK, Numerical Ability & Mental Aptitude.',
    linkedExamCode: 'up_police',
    linkedBookId: 'book_hindi_vyakaran_13',
  },
  {
    id: 'job_bihar_police_2026',
    title: 'CSBC Bihar Police Constable & BPSSC Sub-Inspector Written Result & PET Update',
    department: 'CSBC / BPSSC (Bihar)',
    category: 'State',
    stateName: 'Bihar',
    qualification: ['12th', 'Graduate'],
    vacanciesCount: '19,838 Posts',
    startDate: '2026-09-12',
    lastDate: '2026-10-20',
    examDate: '2026-11-10',
    admitCardDate: '2026-11-04',
    resultDate: '2026-11-26',
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'official',
    },
    imageUrl: '/media/govt-jobs/csbc_bihar.svg',
    statusBadge: 'Active',
    updateType: 'result',
    officialUrl: 'https://csbc.bihar.gov.in/',
    applyUrl: 'https://csbc.bihar.gov.in/',
    summary:
      'CSBC Bihar Police & Prohibition Constable written exam result declared alongside Physical Efficiency Test (PET) schedule.',
    linkedExamCode: 'bihar_police',
    linkedBookId: 'book_static_gk_15',
  },
  {
    id: 'job_uksssc_patwari_2026',
    title: 'UKSSSC Group C (Patwari, Lekhpal & Police Constable) Official Exam Calendar',
    department: 'UKSSSC (Uttarakhand)',
    category: 'State',
    stateName: 'Uttarakhand',
    qualification: ['12th', 'Graduate'],
    vacanciesCount: '2,150 Posts',
    startDate: '2026-11-08',
    lastDate: '2026-12-27',
    examDate: '2027-02-10',
    admitCardDate: '2027-02-02 (Expected)',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'expected',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/uksssc_uttarakhand.svg',
    statusBadge: 'Active',
    updateType: 'corrigendum',
    officialUrl: 'https://sssc.uk.gov.in/',
    applyUrl: 'https://sssc.uk.gov.in/',
    summary:
      'Uttarakhand Subordinate Service Selection Commission State Group-C posts with General Hindi, Uttarakhand GK & General Studies.',
    linkedExamCode: 'uksssc_group_c',
    linkedBookId: 'book_hindi_vyakaran_13',
  },
  {
    id: 'job_ibps_clerk_2026',
    title: 'IBPS CRP Clerks & SBI Junior Associate Combined Recruitment Notification',
    department: 'Institute of Banking Personnel Selection (IBPS)',
    category: 'Central',
    stateName: null,
    qualification: ['Graduate'],
    vacanciesCount: '6,128 Posts',
    startDate: '2026-11-15',
    lastDate: '2026-12-31',
    examDate: '2027-02-18 (Expected)',
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'expected',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/ibps_banking.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://www.ibps.in/',
    applyUrl: 'https://www.ibps.in/',
    summary:
      'Public Sector Bank clerical cadre prelims & mains recruitment covering English, Numerical Ability, Reasoning & Financial Awareness.',
    linkedExamCode: 'ibps_clerk',
    linkedBookId: 'book_maths_compendium_01',
  },
  {
    id: 'job_delhi_police_2026',
    title: 'Delhi Police Constable (Executive) & Head Constable Ministerial Examination',
    department: 'SSC / Delhi Police',
    category: 'State',
    stateName: 'Delhi',
    qualification: ['12th'],
    vacanciesCount: '5,680 Posts',
    startDate: '2026-11-12',
    lastDate: '2026-12-23',
    examDate: '2027-01-30',
    admitCardDate: '2027-01-23 (Expected)',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'expected',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/delhi_police.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://delhipolice.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'Delhi Police Constable CBT covering General Knowledge (50Q), Reasoning (25Q), Numerical Ability (15Q) & Computer Fundamentals (10Q).',
    linkedExamCode: 'delhi_police',
    linkedBookId: 'book_computer_knowledge_14',
  },
  {
    id: 'job_rajasthan_rssb_2026',
    title: 'RSSB Rajasthan Patwari, CET & VDO Common Recruitment Exam Dates & Corrigendum',
    department: 'Rajasthan Staff Selection Board (RSSB)',
    category: 'State',
    stateName: 'Rajasthan',
    qualification: ['12th', 'Graduate'],
    vacanciesCount: '4,890 Posts',
    startDate: '2026-11-10',
    lastDate: '2026-12-25',
    examDate: '2027-02-26',
    admitCardDate: '2027-02-19 (Expected)',
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'expected',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/rssb_rajasthan.svg',
    statusBadge: 'Active',
    updateType: 'corrigendum',
    officialUrl: 'https://rssb.rajasthan.gov.in/',
    applyUrl: 'https://sso.rajasthan.gov.in/',
    summary:
      'Rajasthan state CET (10+2 & Graduation) and Patwari recruitment with updated district-wise vacancy roster and confirmed exam dates.',
    linkedExamCode: 'rssb_cet',
    linkedBookId: null,
  },
  {
    id: 'job_india_post_gds_2026',
    title: 'India Post Gramin Dak Sevak (GDS) All-India Circle Cycle Notification',
    department: 'Department of Posts (India Post)',
    category: 'Central',
    stateName: null,
    qualification: ['10th'],
    vacanciesCount: '28,400+ Posts',
    startDate: '2026-11-17',
    lastDate: '2026-12-29',
    examDate: null,
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'not_announced',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/india_post.svg',
    statusBadge: 'Active',
    updateType: 'new_vacancy',
    officialUrl: 'https://indiapostgdsonline.gov.in/',
    applyUrl: 'https://indiapostgdsonline.gov.in/',
    summary:
      'All-India Gramin Dak Sevak (BPM / ABPM / Dak Sevak) merit-based recruitment across 23 Postal Circles for 10th pass candidates.',
    linkedExamCode: null,
    linkedBookId: null,
  },
  {
    id: 'job_upsc_cse_2027',
    title: 'UPSC Civil Services (IAS / IPS / IFS) Prelims & IFoS 2027 Upcoming Calendar',
    department: 'Union Public Service Commission (UPSC)',
    category: 'Central',
    stateName: null,
    qualification: ['Graduate'],
    vacanciesCount: '1,050+ Posts (Expected)',
    startDate: '2027-01-22 (Expected)',
    lastDate: '2027-02-11 (Expected)',
    examDate: '2027-05-23',
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'expected',
      lastDate: 'expected',
      examDate: 'official',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/upsc_civil.svg',
    statusBadge: 'Upcoming',
    updateType: 'new_vacancy',
    officialUrl: 'https://upsc.gov.in/',
    applyUrl: 'https://upsconline.nic.in/',
    summary:
      'UPSC Civil Services & Forest Service Preliminary 2027 calendar published ahead of detailed notification release.',
    linkedExamCode: 'upsc_cse',
    linkedBookId: 'book_static_gk_15',
  },
  {
    id: 'job_ssc_gd_2027',
    title: 'SSC GD Constable (CAPFs, SSF, Rifleman GD) Upcoming Cycle Notification',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
    stateName: null,
    qualification: ['10th'],
    vacanciesCount: '39,000+ Posts (Expected)',
    startDate: '2026-12-10 (Expected)',
    lastDate: '2027-01-15 (Expected)',
    examDate: '2027-04-05 (Expected)',
    admitCardDate: null,
    resultDate: null,
    dateStatuses: {
      startDate: 'expected',
      lastDate: 'expected',
      examDate: 'expected',
      admitCardDate: 'not_announced',
      resultDate: 'not_announced',
    },
    imageUrl: '/media/govt-jobs/ssc_official.svg',
    statusBadge: 'Upcoming',
    updateType: 'new_vacancy',
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'Upcoming Constable (GD) recruitment across BSF, CISF, CRPF, SSB, ITBP, AR & SSF for 10th pass aspirants.',
    linkedExamCode: 'ssc_gd',
    linkedBookId: 'book_hindi_vyakaran_13',
  },
  {
    id: 'job_ssc_mts_2025_result',
    title: 'SSC MTS & Havaldar Final Merit List, Cut-Off & Scorecard Declaration',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
    stateName: null,
    qualification: ['10th'],
    vacanciesCount: '9,583 Posts',
    startDate: '2026-06-27',
    lastDate: '2026-08-03',
    examDate: '2026-09-22',
    admitCardDate: '2026-09-16',
    resultDate: '2026-11-12',
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'official',
    },
    imageUrl: '/media/govt-jobs/ssc_official.svg',
    statusBadge: 'Closed',
    updateType: 'result',
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'SSC Multi-Tasking (Non-Technical) Staff and Havaldar (CBIC & CBN) final selection result, normalized marks & category cut-offs.',
    linkedExamCode: 'ssc_mts',
    linkedBookId: 'book_static_gk_15',
  },
  {
    id: 'job_ssc_cgl_2025_prev',
    title: 'SSC CGL Previous Cycle Archive — Final Result, Normalization & Answer Key',
    department: 'Staff Selection Commission (SSC)',
    category: 'Central',
    stateName: null,
    qualification: ['Graduate'],
    vacanciesCount: '17,727 Posts',
    startDate: '2025-06-24',
    lastDate: '2025-07-27',
    examDate: '2025-09-09',
    admitCardDate: '2025-09-04',
    resultDate: '2026-03-18',
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'official',
    },
    imageUrl: '/media/govt-jobs/ssc_official.svg',
    statusBadge: 'Closed',
    updateType: 'result',
    officialUrl: 'https://ssc.gov.in/',
    applyUrl: 'https://ssc.gov.in/',
    summary:
      'Complete previous notification archive for SSC CGL cycle including Tier-1/Tier-2 exam dates, cut-off trends, and final merit result.',
    linkedExamCode: 'ssc_cgl',
    linkedBookId: 'book_maths_compendium_01',
  },
  {
    id: 'job_rrb_alp_2025_prev',
    title: 'RRB Assistant Loco Pilot (ALP) Previous Cycle — CBT Result & Panel Archive',
    department: 'Railway Recruitment Board (RRB)',
    category: 'Central',
    stateName: null,
    qualification: ['10th', 'ITI'],
    vacanciesCount: '18,799 Posts',
    startDate: '2025-01-20',
    lastDate: '2025-02-19',
    examDate: '2025-11-25',
    admitCardDate: '2025-11-21',
    resultDate: '2026-04-28',
    dateStatuses: {
      startDate: 'official',
      lastDate: 'official',
      examDate: 'official',
      admitCardDate: 'official',
      resultDate: 'official',
    },
    imageUrl: '/media/govt-jobs/rrb_railway.svg',
    statusBadge: 'Closed',
    updateType: 'result',
    officialUrl: 'https://indianrailways.gov.in/',
    applyUrl: 'https://www.rrbapply.gov.in/',
    summary:
      'Previous RRB ALP recruitment reference archive covering revised vacancy count, CBT-1/CBT-2 dates, and zonal panel results.',
    linkedExamCode: 'rrb_alp',
    linkedBookId: 'book_science_ncert_04',
  },
];

function computeSourceHash(title: string, officialUrl: string): string {
  const norm = `${title.trim().toLowerCase().replace(/\s+/g, ' ')}|${officialUrl.trim().toLowerCase()}`;
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 32);
}

function deriveStatusBadge(row: {
  status_badge?: unknown;
  start_date?: unknown;
  last_date?: unknown;
  update_type?: unknown;
}): GovtJobStatusBadge {
  const raw = String(row.status_badge || '').trim();
  if (raw === 'Active' || raw === 'Upcoming' || raw === 'Expected' || raw === 'Closed') return raw;
  const now = Date.now();
  const sd = row.start_date ? String(row.start_date) : '';
  if (sd) {
    const startMs = Date.parse(sd);
    if (Number.isFinite(startMs) && startMs > now + 86400_000) return 'Upcoming';
  }
  const ld = row.last_date ? String(row.last_date) : '';
  if (ld) {
    const ms = Date.parse(ld);
    if (Number.isFinite(ms)) {
      if (ms < now - 86400_000) return 'Closed';
      return 'Active';
    }
  }
  return row.update_type === 'new_vacancy' ? 'Upcoming' : 'Active';
}

function buildDefault12Sections(base: {
  id: string;
  title: string;
  postName?: string | null;
  department: string;
  category: GovtJobCategory;
  stateName?: string | null;
  qualification: string[];
  vacanciesCount?: string | null;
  startDate?: string | null;
  lastDate?: string | null;
  feePaymentDeadline?: string | null;
  examDate?: string | null;
  admitCardDate?: string | null;
  resultDate?: string | null;
  officialUrl: string;
  applyUrl?: string | null;
  notificationUrl?: string | null;
  linkedExamCode?: string | null;
  summary?: string;
}): GovtJob12Sections {
  const isState = base.category === 'State';
  const loc = isState && base.stateName ? base.stateName : 'All India';
  const vacLabel = base.vacanciesCount && base.vacanciesCount.trim() ? base.vacanciesCount.trim() : 'Not Released Yet';
  const startLabel = base.startDate && base.startDate.trim() ? base.startDate.trim() : 'Not Announced';
  const lastLabel = base.lastDate && base.lastDate.trim() ? base.lastDate.trim() : 'Not Announced';
  const feeDeadlineLabel = base.feePaymentDeadline && base.feePaymentDeadline.trim() ? base.feePaymentDeadline.trim() : lastLabel;
  const examLabel = base.examDate && base.examDate.trim() ? base.examDate.trim() : 'Not Announced';
  const admitLabel =
    base.admitCardDate && base.admitCardDate.trim()
      ? base.admitCardDate.trim()
      : 'Not Announced';
  const resultLabel =
    base.resultDate && base.resultDate.trim()
      ? base.resultDate.trim()
      : 'Not Announced';
  const isPolice = /police|constable|si|rpf|gd/i.test(base.title);
  const isBank = /ibps|sbi|bank/i.test(base.title);
  const isRail = /rrb|railway|ntpc|group d|alp|technician/i.test(base.title);

  return {
    overview: {
      organization: base.department,
      postName: base.postName?.trim() || base.title.split('—')[0].trim(),
      examCategory: `${base.category} Government Recruitment`,
      jobType: isState ? 'State Government Permanent Cadre' : 'Central Government Permanent Cadre',
      location: loc,
      advertisementNo: 'Refer Official Notification Portal',
    },
    importantDates: {
      notificationDate: startLabel !== 'Not Announced' ? startLabel : 'Refer Official Portal',
      applicationStartDate: startLabel,
      lastDateToApply: lastLabel,
      feePaymentLastDate: feeDeadlineLabel,
      examDate: examLabel,
      admitCardDate: admitLabel,
      resultDate: resultLabel,
    },
    applicationFee: {
      generalObcEws: isRail ? '₹500 (₹400 refundable after CBT-1)' : isBank ? '₹850 (Online)' : '₹100 (As per official board rules)',
      scStPwdFemale: isRail ? '₹250 (Refundable after CBT-1)' : isBank ? '₹175' : '₹0 (Exempted where applicable)',
      paymentMode: 'Online via UPI / Debit Card / Credit Card / Net Banking',
    },
    ageLimit: {
      minimumAge: base.qualification.includes('Graduate') ? '20 / 21 Years (Post-wise)' : '18 Years',
      maximumAge: isPolice ? '25 - 28 Years (Board norms)' : '27 - 33 Years (Post-wise)',
      ageRelaxation: 'SC/ST: +5 Years, OBC: +3 Years, PwBD/Ex-Servicemen: As per Govt rules',
      referenceDate: 'As specified in official notification',
    },
    vacancyDetails: {
      totalVacancies: vacLabel,
      breakdown: [
        { postName: base.title.split('—')[0].trim(), vacancies: vacLabel, categoryNote: `${base.category} Roster` },
      ],
    },
    eligibility: {
      qualification: base.qualification.length > 0 ? base.qualification.join(' / ') + ' from recognized Board/University' : 'Refer Official Notification',
      nationality: 'Citizen of India (and eligible categories as per Govt rules)',
      additionalRequirements: isPolice
        ? 'Physical Efficiency Test (PET) & Physical Standard Test (PST) applicable as per board norms.'
        : 'Medical fitness & document verification required prior to final joining.',
    },
    selectionProcess: isPolice
      ? [
          'Stage 1: Computer-Based Examination (CBT) / Written Test',
          'Stage 2: Physical Standard & Efficiency Test (PST / PET)',
          'Stage 3: Document Verification (DV) & Medical Examination',
        ]
      : [
          'Stage 1: Tier-1 / CBT-1 Objective Examination',
          'Stage 2: Tier-2 / CBT-2 / Skill Test (where applicable)',
          'Stage 3: Document Verification & Medical Fitness Check',
        ],
    examPatternSyllabus: {
      mode: 'Computer-Based Objective Test (MCQ)',
      markingScheme: isBank || isRail ? '+1 Mark for Correct, -1/3 or -0.25 Negative Marking' : 'Refer Official Exam Pattern',
      subjects: [
        { name: 'Mathematics / Quantitative Aptitude', questions: '25-35 Qs', marks: 'As per scheme' },
        { name: 'General Intelligence & Reasoning', questions: '25-35 Qs', marks: 'As per scheme' },
        { name: 'General Awareness & General Science', questions: '25-50 Qs', marks: 'As per scheme' },
        ...(isPolice
          ? [{ name: 'Hindi / Regional Language / Computer', questions: '15-37 Qs', marks: 'As per scheme' }]
          : [{ name: 'English Comprehension', questions: '25 Qs', marks: 'As per scheme' }]),
      ],
      syllabusTopics: [
        'Percentage, Ratio, Profit & Loss, Time & Work, Mensuration',
        'Number Series, Coding-Decoding, Syllogism, Blood Relations, Puzzles',
        'Indian Polity, History, Geography, Economy, NCERT Science & Static GK',
      ],
    },
    salaryPayScale: {
      payLevel: isRail || base.qualification.includes('Graduate') ? '7th CPC Pay Level-2 to Level-7' : '7th CPC Pay Level-2 to Level-4',
      basicPay: isRail && base.qualification.includes('10th') ? '₹18,000 - ₹56,900' : '₹19,900 - ₹1,42,400 (Post-wise)',
      allowances: 'Dearness Allowance (DA), House Rent Allowance (HRA), Transport Allowance (TA) & NPS benefits',
    },
    howToApply: [
      `Visit the official recruitment portal (${base.officialUrl}) and complete One-Time Registration (OTR).`,
      'Open the active notification link and verify your eligibility, age limit, and qualification carefully.',
      'Fill personal & academic details, upload recent photograph/signature in prescribed dimensions, and pay the applicable fee.',
      'Submit the application form before the closing date and keep a PDF copy for admit card download.',
    ],
    importantLinks: {
      officialWebsite: base.officialUrl,
      applyOnline: base.applyUrl || base.officialUrl,
      notificationPdf: base.notificationUrl || base.officialUrl,
      examRatioPrepView: base.linkedExamCode ? `Practice ${base.linkedExamCode.toUpperCase()} Free Courses & Mock Tests` : 'Open ExamRatio Free Courses',
    },
    faqsNotes: [
      {
        question: 'Are unannounced dates or vacancies assumed automatically?',
        answer: 'No. Dates or vacancies marked "Not Released Yet" or "Expected" are updated strictly from official board releases.',
      },
      {
        question: 'Can I prepare for this recruitment for free on ExamRatio?',
        answer: 'Yes. Open Mock Tests, Short Notes, Study PDFs, and Previous Year Papers directly inside ExamRatio.',
      },
    ],
  };
}

function mapGovtJobRow(r: Record<string, unknown>): GovtJobNotification {
  let qualification: string[] = [];
  try {
    const parsed = JSON.parse(String(r.qualification_json || '[]'));
    if (Array.isArray(parsed)) qualification = parsed.map(String);
  } catch {
    qualification = [];
  }
  const category = (r.category === 'State' ? 'State' : 'Central') as GovtJobCategory;
  const startDate = r.start_date ? String(r.start_date) : null;
  const lastDate = r.last_date ? String(r.last_date) : null;
  const examDate = r.exam_date ? String(r.exam_date) : null;
  const resultDate = r.result_date ? String(r.result_date) : null;
  const fallbackDetails = buildDefault12Sections({
    id: String(r.id),
    title: String(r.title),
    postName: r.post_name ? String(r.post_name) : null,
    department: String(r.department),
    category,
    stateName: r.state_name ? String(r.state_name) : null,
    qualification,
    vacanciesCount: r.vacancies_count ? String(r.vacancies_count) : null,
    startDate,
    lastDate,
    feePaymentDeadline: r.fee_payment_deadline ? String(r.fee_payment_deadline) : null,
    examDate,
    admitCardDate: r.admit_card_date ? String(r.admit_card_date) : null,
    resultDate,
    officialUrl: String(r.official_url),
    applyUrl: r.apply_url ? String(r.apply_url) : null,
    notificationUrl: r.notification_url ? String(r.notification_url) : null,
    linkedExamCode: r.linked_exam_code ? String(r.linked_exam_code) : null,
    summary: String(r.summary || ''),
  });
  let details: GovtJob12Sections = fallbackDetails;
  if (r.details_json) {
    try {
      const parsed = JSON.parse(String(r.details_json)) as Partial<GovtJob12Sections>;
      if (parsed && typeof parsed === 'object' && parsed.overview) {
        details = {
          ...fallbackDetails,
          ...parsed,
          importantDates: {
            ...fallbackDetails.importantDates,
            ...(parsed.importantDates || {}),
          },
        };
      }
    } catch {
      details = fallbackDetails;
    }
  }
  const postName = r.post_name
    ? String(r.post_name)
    : details.overview?.postName || String(r.title).split('—')[0].trim();
  const feePaymentDeadline = r.fee_payment_deadline
    ? String(r.fee_payment_deadline)
    : details.importantDates?.feePaymentLastDate || lastDate;
  const admitCardDate = r.admit_card_date
    ? String(r.admit_card_date)
    : details.importantDates?.admitCardDate && !/not announced/i.test(details.importantDates.admitCardDate)
    ? details.importantDates.admitCardDate
    : null;
  const statusBadge = deriveStatusBadge(r);
  let rawStatuses: unknown = null;
  if (r.date_statuses_json) {
    try {
      rawStatuses = JSON.parse(String(r.date_statuses_json));
    } catch {
      rawStatuses = null;
    }
  }
  const dateStatuses = deriveDateStatuses(rawStatuses, {
    startDate,
    lastDate,
    examDate,
    admitCardDate,
    resultDate,
    statusBadge,
  });
  const imageUrl = sanitizeGovtJobImageUrl(r.image_url, String(r.department), String(r.title));

  return {
    id: String(r.id),
    title: String(r.title),
    postName,
    department: String(r.department),
    category,
    stateName: r.state_name ? String(r.state_name) : null,
    qualification,
    vacanciesCount: r.vacancies_count ? String(r.vacancies_count) : null,
    startDate,
    lastDate,
    feePaymentDeadline,
    examDate,
    admitCardDate,
    resultDate,
    dateStatuses,
    imageUrl,
    statusBadge,
    posterTheme: r.poster_theme ? String(r.poster_theme) : category === 'State' ? 'emerald' : 'navy',
    updateType: (['new_vacancy', 'admit_card', 'result', 'corrigendum', 'date_extended'].includes(
      String(r.update_type)
    )
      ? String(r.update_type)
      : 'new_vacancy') as GovtJobUpdateType,
    officialUrl: String(r.official_url),
    applyUrl: r.apply_url ? String(r.apply_url) : null,
    notificationUrl: r.notification_url ? String(r.notification_url) : null,
    summary: String(r.summary || ''),
    linkedExamCode: r.linked_exam_code ? String(r.linked_exam_code) : null,
    linkedBookId: r.linked_book_id ? String(r.linked_book_id) : null,
    details,
    sourceHash: String(r.source_hash),
    publishedAt: String(r.published_at),
    updatedAt: String(r.updated_at),
  };
}

export function initGovtJobsSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS govt_job_notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Central',
      state_name TEXT,
      qualification_json TEXT NOT NULL DEFAULT '[]',
      vacancies_count TEXT,
      start_date TEXT,
      last_date TEXT,
      exam_date TEXT,
      status_badge TEXT NOT NULL DEFAULT 'Active',
      poster_theme TEXT NOT NULL DEFAULT 'navy',
      update_type TEXT NOT NULL DEFAULT 'new_vacancy',
      result_date TEXT,
      date_statuses_json TEXT,
      image_url TEXT,
      official_url TEXT NOT NULL,
      apply_url TEXT,
      notification_url TEXT,
      summary TEXT NOT NULL DEFAULT '',
      linked_exam_code TEXT,
      linked_book_id TEXT,
      details_json TEXT,
      source_hash TEXT NOT NULL UNIQUE,
      published_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_govt_jobs_cat_date ON govt_job_notifications(category, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_govt_jobs_type ON govt_job_notifications(update_type, published_at DESC);

    CREATE TABLE IF NOT EXISTS govt_job_reminders (
      actor_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (actor_id, job_id)
    );
  `);

  const cols = db.prepare('PRAGMA table_info(govt_job_notifications)').all() as Array<{ name: string }>;
  const existingCols = new Set(cols.map((c) => c.name));
  const migrations: Array<[string, string]> = [
    ['post_name', 'ALTER TABLE govt_job_notifications ADD COLUMN post_name TEXT'],
    ['start_date', 'ALTER TABLE govt_job_notifications ADD COLUMN start_date TEXT'],
    ['fee_payment_deadline', 'ALTER TABLE govt_job_notifications ADD COLUMN fee_payment_deadline TEXT'],
    ['admit_card_date', 'ALTER TABLE govt_job_notifications ADD COLUMN admit_card_date TEXT'],
    ['result_date', 'ALTER TABLE govt_job_notifications ADD COLUMN result_date TEXT'],
    ['date_statuses_json', 'ALTER TABLE govt_job_notifications ADD COLUMN date_statuses_json TEXT'],
    ['image_url', 'ALTER TABLE govt_job_notifications ADD COLUMN image_url TEXT'],
    ['status_badge', "ALTER TABLE govt_job_notifications ADD COLUMN status_badge TEXT NOT NULL DEFAULT 'Active'"],
    ['poster_theme', "ALTER TABLE govt_job_notifications ADD COLUMN poster_theme TEXT NOT NULL DEFAULT 'navy'"],
    ['notification_url', 'ALTER TABLE govt_job_notifications ADD COLUMN notification_url TEXT'],
    ['details_json', 'ALTER TABLE govt_job_notifications ADD COLUMN details_json TEXT'],
  ];
  for (const [colName, ddl] of migrations) {
    if (!existingCols.has(colName)) db.exec(ddl);
  }

  const nowIso = new Date().toISOString();
  const ins = db.prepare(`
    INSERT OR IGNORE INTO govt_job_notifications (
      id, title, post_name, department, category, state_name, qualification_json, vacancies_count,
      start_date, last_date, fee_payment_deadline, exam_date, admit_card_date, result_date,
      date_statuses_json, image_url, status_badge, poster_theme, update_type,
      official_url, apply_url, notification_url, summary,
      linked_exam_code, linked_book_id, details_json, source_hash, published_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const patchCurated = db.prepare(`
    UPDATE govt_job_notifications
    SET image_url = COALESCE(image_url, ?),
        result_date = COALESCE(result_date, ?),
        date_statuses_json = COALESCE(date_statuses_json, ?),
        admit_card_date = COALESCE(admit_card_date, ?),
        start_date = COALESCE(start_date, ?)
    WHERE id = ?
  `);

  for (let i = 0; i < CURATED_GOVT_JOBS.length; i++) {
    const j = CURATED_GOVT_JOBS[i];
    const hash = computeSourceHash(j.title, j.officialUrl);
    const pubIso = new Date(Date.now() - i * 4 * 3600_000).toISOString();
    const startDate = j.startDate || null;
    const postName = j.postName || j.title.split('—')[0].trim();
    const feeDeadline = j.feePaymentDeadline || j.lastDate || null;
    const admitDate = j.admitCardDate || null;
    const resultDate = j.resultDate || null;
    const statusBadge: GovtJobStatusBadge = j.statusBadge || (j.lastDate ? 'Active' : 'Expected');
    const dateStatuses = deriveDateStatuses(j.dateStatuses, {
      startDate,
      lastDate: j.lastDate,
      examDate: j.examDate,
      admitCardDate: admitDate,
      resultDate,
      statusBadge,
    });
    const imageUrl = sanitizeGovtJobImageUrl(j.imageUrl, j.department, j.title);
    const posterTheme = j.id.includes('rrb') || j.id.includes('rpf') ? 'royal' : j.category === 'State' ? 'amber' : 'navy';
    const details = buildDefault12Sections({
      ...j,
      postName,
      startDate,
      feePaymentDeadline: feeDeadline,
      admitCardDate: admitDate,
      resultDate,
    });
    ins.run(
      j.id,
      j.title,
      postName,
      j.department,
      j.category,
      j.stateName || null,
      JSON.stringify(j.qualification),
      j.vacanciesCount || null,
      startDate,
      j.lastDate || null,
      feeDeadline,
      j.examDate || null,
      admitDate,
      resultDate,
      JSON.stringify(dateStatuses),
      imageUrl,
      statusBadge,
      posterTheme,
      j.updateType,
      j.officialUrl,
      j.applyUrl || null,
      j.officialUrl,
      j.summary,
      j.linkedExamCode || null,
      j.linkedBookId || null,
      JSON.stringify(details),
      hash,
      pubIso,
      nowIso
    );
    patchCurated.run(imageUrl, resultDate, JSON.stringify(dateStatuses), admitDate, startDate, j.id);
  }

  // Ensure any existing RSS/custom rows missing image_url receive their board's official recruitment SVG
  const missingImgRows = db
    .prepare("SELECT id, department, title FROM govt_job_notifications WHERE image_url IS NULL OR image_url = '' OR image_url LIKE '%/uploads/avatars/%'")
    .all() as Array<{ id: string; department: string; title: string }>;
  const updImg = db.prepare('UPDATE govt_job_notifications SET image_url = ? WHERE id = ?');
  for (const row of missingImgRows) {
    updImg.run(resolveDefaultGovtJobImage(row.department, row.title), row.id);
  }
}

export function listGovtJobs(
  db: DatabaseSync,
  filters: {
    category?: string;
    stateName?: string;
    qualification?: string;
    updateType?: string;
    search?: string;
    limit?: number;
  } = {}
): GovtJobNotification[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters.category === 'Central' || filters.category === 'State') {
    clauses.push('category = ?');
    params.push(filters.category);
  }
  if (filters.stateName && filters.stateName.trim() && filters.stateName !== 'All') {
    clauses.push('LOWER(COALESCE(state_name, "")) = LOWER(?)');
    params.push(filters.stateName.trim());
  }
  if (
    filters.updateType &&
    ['new_vacancy', 'admit_card', 'result', 'corrigendum', 'date_extended'].includes(filters.updateType)
  ) {
    clauses.push('update_type = ?');
    params.push(filters.updateType);
  }
  if (filters.qualification && filters.qualification.trim() && filters.qualification !== 'All') {
    clauses.push('LOWER(qualification_json) LIKE LOWER(?)');
    params.push(`%${filters.qualification.trim()}%`);
  }
  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    clauses.push('(title LIKE ? OR department LIKE ? OR summary LIKE ? OR COALESCE(state_name, "") LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.max(1, Math.min(120, Number(filters.limit) || 60));
  const rows = db
    .prepare(`SELECT * FROM govt_job_notifications ${whereSql} ORDER BY updated_at DESC, published_at DESC LIMIT ?`)
    .all(...params, limit) as Array<Record<string, unknown>>;
  return rows.map(mapGovtJobRow);
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyRssItem(title: string, defaultCategory: GovtJobCategory): {
  updateType: GovtJobUpdateType;
  qualification: string[];
  stateName: string | null;
  category: GovtJobCategory;
  linkedExamCode: string | null;
} {
  const lower = title.toLowerCase();
  let updateType: GovtJobUpdateType = 'new_vacancy';
  if (lower.includes('admit card') || lower.includes('hall ticket') || lower.includes('city intimation')) {
    updateType = 'admit_card';
  } else if (lower.includes('result') || lower.includes('merit list') || lower.includes('cutoff')) {
    updateType = 'result';
  } else if (lower.includes('corrigendum') || lower.includes('revised')) {
    updateType = 'corrigendum';
  } else if (lower.includes('extended') || lower.includes('last date')) {
    updateType = 'date_extended';
  }

  const qualification: string[] = [];
  if (lower.includes('10th') || lower.includes('mts') || lower.includes('gd') || lower.includes('group d') || lower.includes('gds')) {
    qualification.push('10th');
  }
  if (lower.includes('12th') || lower.includes('10+2') || lower.includes('chsl') || lower.includes('constable')) {
    qualification.push('12th');
  }
  if (lower.includes('iti') || lower.includes('technician') || lower.includes('alp')) {
    qualification.push('ITI');
  }
  if (lower.includes('graduate') || lower.includes('cgl') || lower.includes('upsc') || lower.includes('ibps') || lower.includes('ntpc')) {
    qualification.push('Graduate');
  }
  if (qualification.length === 0) qualification.push('12th', 'Graduate');

  let stateName: string | null = null;
  let category: GovtJobCategory = defaultCategory;
  const stateMap: Array<[RegExp, string, string | null]> = [
    [/\bup\s+police|upsssc|uttar pradesh\b/i, 'Uttar Pradesh', 'up_police'],
    [/\buksssc|uttarakhand\b/i, 'Uttarakhand', 'uksssc_group_c'],
    [/\bbihar|csbc|bpssc|bpsc\b/i, 'Bihar', 'bihar_police'],
    [/\brajasthan|rssb|rpsc\b/i, 'Rajasthan', 'rssb_cet'],
    [/\bmadhya pradesh|mpesb|mppsc\b/i, 'Madhya Pradesh', null],
    [/\bharyana|hssc\b/i, 'Haryana', null],
    [/\bpunjab|psssb\b/i, 'Punjab', null],
    [/\bdelhi police\b/i, 'Delhi', 'delhi_police'],
  ];
  let linkedExamCode: string | null = null;
  for (const [rx, st, code] of stateMap) {
    if (rx.test(lower)) {
      stateName = st;
      category = 'State';
      if (code) linkedExamCode = code;
      break;
    }
  }
  if (!linkedExamCode) {
    if (lower.includes('ssc cgl')) linkedExamCode = 'ssc_cgl';
    else if (lower.includes('ssc chsl')) linkedExamCode = 'ssc_chsl';
    else if (lower.includes('ntpc')) linkedExamCode = 'rrb_ntpc_cbt1';
    else if (lower.includes('group d')) linkedExamCode = 'rrb_group_d';
    else if (lower.includes('rpf')) linkedExamCode = 'rpf_constable';
    else if (lower.includes('ibps') || lower.includes('sbi')) linkedExamCode = 'ibps_clerk';
  }

  return { updateType, qualification, stateName, category, linkedExamCode };
}

function broadcastImportantJobAlert(db: DatabaseSync, job: { id: string; title: string; department: string; updateType: GovtJobUpdateType }): void {
  const alertLabels: Record<GovtJobUpdateType, string> = {
    admit_card: 'Admit Card Out',
    result: 'Result Declared',
    date_extended: 'Last Date Extended',
    corrigendum: 'Official Corrigendum',
    new_vacancy: 'New Vacancy Alert',
  };
  const nowIso = new Date().toISOString();
  const notifId = `notif_job_${crypto.randomBytes(4).toString('hex')}`;
  const title = `${alertLabels[job.updateType]}: ${job.department}`.slice(0, 120);
  const body = job.title.slice(0, 500);

  const users = db
    .prepare('SELECT id FROM users WHERE COALESCE(blocked, 0) = 0')
    .all() as Array<{ id: string }>;

  db.prepare(
    `INSERT INTO notifications (id, title, body, category, target_audience, status, sent_at, total_targeted, delivered_count, failed_count, created_at)
     VALUES (?, ?, ?, 'govt_jobs', 'all', 'sent', ?, ?, ?, 0, ?)`
  ).run(notifId, title, body, nowIso, users.length, users.length, nowIso);

  const insInbox = db.prepare(
    `INSERT INTO user_notifications_inbox (id, user_id, notification_id, title, body, category, created_at)
     VALUES (?, ?, ?, ?, ?, 'govt_jobs', ?)`
  );
  for (const u of users) {
    insInbox.run(`inb_${crypto.randomBytes(5).toString('hex')}`, u.id, notifId, title, body, nowIso);
  }
}

export async function scanGovtJobsFeeds(
  db: DatabaseSync,
  _getGeminiClient?: () => GoogleGenAI | null
): Promise<{ added: number; updated: number; checkedFeeds: number }> {
  let added = 0;
  let updated = 0;
  let checkedFeeds = 0;
  const nowIso = new Date().toISOString();

  const ins = db.prepare(`
    INSERT INTO govt_job_notifications (
      id, title, department, category, state_name, qualification_json, vacancies_count,
      last_date, exam_date, image_url, date_statuses_json, update_type, official_url, apply_url, summary,
      linked_exam_code, linked_book_id, source_hash, published_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
  `);

  for (const src of RSS_SOURCES) {
    try {
      const resp = await fetch(src.url, {
        headers: { 'User-Agent': 'ExamRatio-JobsBot/1.0' },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) continue;
      checkedFeeds++;
      const xml = await resp.text();
      const itemMatches = xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];
      for (const itemXml of itemMatches.slice(0, 6)) {
        const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(itemXml)?.[1] || '';
        const linkRaw = /<link>([\s\S]*?)<\/link>/i.exec(itemXml)?.[1] || '';
        const pubRaw = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(itemXml)?.[1] || '';
        const title = decodeXmlEntities(titleRaw).slice(0, 200);
        const link = decodeXmlEntities(linkRaw).slice(0, 400);
        if (!title || title.length < 15 || !/^https?:\/\//i.test(link)) continue;

        const hash = computeSourceHash(title, link);
        const exists = db
          .prepare('SELECT id FROM govt_job_notifications WHERE source_hash = ?')
          .get(hash) as { id?: string } | undefined;
        if (exists?.id) {
          db.prepare('UPDATE govt_job_notifications SET updated_at = ? WHERE id = ?').run(nowIso, exists.id);
          updated++;
          continue;
        }

        const cls = classifyRssItem(title, src.category);
        const id = `job_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
        const parsedPub = pubRaw ? new Date(pubRaw) : new Date();
        const publishedAt = Number.isNaN(parsedPub.getTime()) ? nowIso : parsedPub.toISOString();
        const rssImageUrl = resolveDefaultGovtJobImage(src.department, title);
        const rssStatuses = deriveDateStatuses(null, {
          startDate: null,
          lastDate: null,
          examDate: null,
          admitCardDate: null,
          resultDate: null,
          statusBadge: 'Active',
        });

        ins.run(
          id,
          title,
          src.department,
          cls.category,
          cls.stateName,
          JSON.stringify(cls.qualification),
          null,
          null,
          null,
          rssImageUrl,
          JSON.stringify(rssStatuses),
          cls.updateType,
          link,
          link,
          `${src.department} — Live Recruitment / Examination Notification.`,
          cls.linkedExamCode,
          hash,
          publishedAt,
          nowIso
        );
        added++;

        if (cls.updateType === 'admit_card' || cls.updateType === 'result' || cls.updateType === 'date_extended') {
          broadcastImportantJobAlert(db, {
            id,
            title,
            department: src.department,
            updateType: cls.updateType,
          });
        }
      }
    } catch {
      // Transient RSS feed error should never break app
    }
  }

  return { added, updated, checkedFeeds };
}

export async function autoProvisionExamAndBook(
  db: DatabaseSync,
  jobId: string
): Promise<{
  job: GovtJobNotification;
  examCode: string;
  examCreated: boolean;
  bookId: string;
  bookCreated: boolean;
  bookPageCount: number;
}> {
  const row = db
    .prepare('SELECT * FROM govt_job_notifications WHERE id = ?')
    .get(jobId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new Error('Government job notification not found.');
  }

  const job = mapGovtJobRow(row);
  const derivedCode =
    job.linkedExamCode ||
    job.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32) ||
    `govt_${job.id}`;

  let examCreated = false;
  let existingExam = getExamConfig(db, derivedCode);
  if (!existingExam) {
    const shortName = job.department.replace(/\s*\([^)]*\)/g, '').slice(0, 26) || 'Govt Exam';
    existingExam = createExamConfig(db, {
      examCode: derivedCode,
      name: `${shortName} (${job.stateName || 'All India'})`,
      shortName,
      examGroup: job.category === 'Central' ? 'ssc' : 'other',
      totalQuestions: 100,
      durationMinutes: 90,
      marksPerCorrect: 1,
      negativeMarks: 0.25,
      subjectDistribution: { maths: 25, reasoning: 25, gk: 25, science: 15, english: 10 },
      enabled: true,
    });
    examCreated = true;
  }

  const bookId = job.linkedBookId || `book_auto_${derivedCode.slice(0, 24)}`;
  let bookRow = db
    .prepare('SELECT * FROM premium_books WHERE id = ?')
    .get(bookId) as Record<string, unknown> | undefined;
  let bookCreated = false;
  const nowIso = new Date().toISOString();

  if (!bookRow) {
    const fileName = `${bookId}.pdf`;
    const bookTitle = `${existingExam.name} Complete Master Guide (400+ Pages)`;
    db.prepare(
      `INSERT INTO premium_books (
        id, title, author, publisher, license_type, category, exam_focus, language,
        description, cover_image_url, file_name, file_size_bytes, page_count, expected_pages,
        completeness_status, qc_verified, is_free, published, topic, difficulty, version, created_at, updated_at
      ) VALUES (?, ?, 'ExamRatio Editorial Board', 'ExamRatio Academic Press', 'ExamRatio Authorized Edition', 'Static GK', ?, 'English & Hindi', ?, '/media/books/pyq_archive.jpg', ?, 0, 1, 416, 'partial', 0, 0, 1, 'Complete Exam Syllabus & Solved Drills', 'Medium', '2026 Edition', ?, ?)`
    ).run(
      bookId,
      bookTitle,
      existingExam.name,
      `Comprehensive chapter-wise study guide, formulas, static GK & 400+ pages preparation volume for ${job.title}.`,
      fileName,
      nowIso,
      nowIso
    );
    bookCreated = true;
    bookRow = db.prepare('SELECT * FROM premium_books WHERE id = ?').get(bookId) as Record<string, unknown>;
  }

  await ensure400PageBookPdfOnDisk(db, bookRow);
  const refreshedBook = db
    .prepare('SELECT page_count FROM premium_books WHERE id = ?')
    .get(bookId) as { page_count?: number } | undefined;

  db.prepare(
    'UPDATE govt_job_notifications SET linked_exam_code = ?, linked_book_id = ?, updated_at = ? WHERE id = ?'
  ).run(existingExam.examCode, bookId, nowIso, job.id);

  const updatedRow = db
    .prepare('SELECT * FROM govt_job_notifications WHERE id = ?')
    .get(job.id) as Record<string, unknown>;

  return {
    job: mapGovtJobRow(updatedRow),
    examCode: existingExam.examCode,
    examCreated,
    bookId,
    bookCreated,
    bookPageCount: Number(refreshedBook?.page_count || 416),
  };
}

export function registerGovtJobsRoutes(
  app: Express,
  db: DatabaseSync,
  deps: GovtJobsDeps
): void {
  const { requireAdmin, getGeminiClient } = deps;

  const resolveReminderActor = (req: Request): string => {
    const clientId = typeof req.headers['x-examratio-client'] === 'string'
      ? req.headers['x-examratio-client'].trim().slice(0, 80)
      : '';
    return clientId ? `client:${clientId}` : `ip:${getClientIp(req)}`;
  };

  app.get('/api/govt-jobs', (req, res) => {
    const actor = resolveReminderActor(req);
    const jobs = listGovtJobs(db, {
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      stateName: typeof req.query.state === 'string' ? req.query.state : undefined,
      qualification: typeof req.query.qualification === 'string' ? req.query.qualification : undefined,
      updateType: typeof req.query.updateType === 'string' ? req.query.updateType : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      limit: Number(req.query.limit) || 60,
    });
    const reminderRows = db
      .prepare('SELECT job_id FROM govt_job_reminders WHERE actor_id = ?')
      .all(actor) as Array<{ job_id: string }>;
    const remSet = new Set(reminderRows.map((r) => r.job_id));
    res.json({
      jobs: jobs.map((j) => ({ ...j, reminderEnabled: remSet.has(j.id) })),
      total: jobs.length,
      reminderJobIds: Array.from(remSet),
    });
  });

  app.get('/api/govt-jobs/reminders', (req, res) => {
    const actor = resolveReminderActor(req);
    const rows = db
      .prepare('SELECT job_id, created_at FROM govt_job_reminders WHERE actor_id = ?')
      .all(actor) as Array<{ job_id: string; created_at: string }>;
    res.json({ jobIds: rows.map((r) => r.job_id) });
  });

  app.post('/api/govt-jobs/:id/reminder', (req, res) => {
    const actor = resolveReminderActor(req);
    const jobId = String(req.params.id || '').trim();
    const exists = db.prepare('SELECT id FROM govt_job_notifications WHERE id = ?').get(jobId);
    if (!exists) {
      res.status(404).json({ error: 'Government job notification not found.' });
      return;
    }
    const existingRem = db
      .prepare('SELECT job_id FROM govt_job_reminders WHERE actor_id = ? AND job_id = ?')
      .get(actor, jobId);
    const requestedEnabled =
      typeof (req.body as Record<string, unknown> | undefined)?.enabled === 'boolean'
        ? Boolean((req.body as Record<string, unknown>).enabled)
        : !existingRem;

    if (!requestedEnabled) {
      db.prepare('DELETE FROM govt_job_reminders WHERE actor_id = ? AND job_id = ?').run(actor, jobId);
      res.json({ ok: true, enabled: false, reminderEnabled: false, jobId });
      return;
    }
    db.prepare('INSERT OR IGNORE INTO govt_job_reminders (actor_id, job_id, created_at) VALUES (?, ?, ?)').run(
      actor,
      jobId,
      new Date().toISOString()
    );
    res.json({ ok: true, enabled: true, reminderEnabled: true, jobId });
  });

  app.get('/api/govt-jobs/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM govt_job_notifications WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Government job notification not found.' });
      return;
    }
    res.json({ job: mapGovtJobRow(row) });
  });

  app.post('/api/admin/govt-jobs', requireAdmin, (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 200) : '';
    const postName = typeof b.postName === 'string' && b.postName.trim() ? b.postName.trim().slice(0, 140) : title.split('—')[0].trim();
    const department = typeof b.department === 'string' && b.department.trim() ? b.department.trim().slice(0, 140) : '';
    const officialUrl = typeof b.officialUrl === 'string' && b.officialUrl.trim() ? b.officialUrl.trim().slice(0, 400) : 'https://ssc.gov.in/';
    if (!title || !department) {
      res.status(400).json({ error: 'Job title and department are required.' });
      return;
    }
    const category: GovtJobCategory = b.category === 'State' ? 'State' : 'Central';
    const stateName = typeof b.stateName === 'string' && b.stateName.trim() ? b.stateName.trim().slice(0, 80) : null;
    const qualification = Array.isArray(b.qualification) ? b.qualification.map(String).slice(0, 6) : ['Graduate'];
    const vacanciesCount = typeof b.vacanciesCount === 'string' && b.vacanciesCount.trim() ? b.vacanciesCount.trim().slice(0, 80) : null;
    const startDate = typeof b.startDate === 'string' && b.startDate.trim() ? b.startDate.trim().slice(0, 40) : null;
    const lastDate = typeof b.lastDate === 'string' && b.lastDate.trim() ? b.lastDate.trim().slice(0, 40) : null;
    const feePaymentDeadline = typeof b.feePaymentDeadline === 'string' && b.feePaymentDeadline.trim() ? b.feePaymentDeadline.trim().slice(0, 40) : lastDate;
    const examDate = typeof b.examDate === 'string' && b.examDate.trim() ? b.examDate.trim().slice(0, 40) : null;
    const admitCardDate = typeof b.admitCardDate === 'string' && b.admitCardDate.trim() ? b.admitCardDate.trim().slice(0, 60) : null;
    const resultDate = typeof b.resultDate === 'string' && b.resultDate.trim() ? b.resultDate.trim().slice(0, 60) : null;
    const statusBadge: GovtJobStatusBadge =
      b.statusBadge === 'Upcoming' || b.statusBadge === 'Expected' || b.statusBadge === 'Closed' ? b.statusBadge : 'Active';
    const dateStatuses = deriveDateStatuses(b.dateStatuses, {
      startDate,
      lastDate,
      examDate,
      admitCardDate,
      resultDate,
      statusBadge,
    });
    const imageUrl = sanitizeGovtJobImageUrl(b.imageUrl, department, title);
    const posterTheme = typeof b.posterTheme === 'string' && b.posterTheme.trim() ? b.posterTheme.trim().slice(0, 30) : 'navy';
    const updateType: GovtJobUpdateType =
      b.updateType === 'admit_card' || b.updateType === 'result' || b.updateType === 'corrigendum' || b.updateType === 'date_extended'
        ? b.updateType
        : 'new_vacancy';
    const applyUrl = typeof b.applyUrl === 'string' && b.applyUrl.trim() ? b.applyUrl.trim().slice(0, 400) : officialUrl;
    const notificationUrl =
      typeof b.notificationUrl === 'string' && b.notificationUrl.trim() ? b.notificationUrl.trim().slice(0, 400) : officialUrl;
    const summary = typeof b.summary === 'string' ? b.summary.trim().slice(0, 500) : '';
    const linkedExamCode = typeof b.linkedExamCode === 'string' && b.linkedExamCode.trim() ? b.linkedExamCode.trim().slice(0, 50) : null;

    const id = `job_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const hash = computeSourceHash(`${title}_${id}`, officialUrl);
    const nowIso = new Date().toISOString();
    const defaultSections = buildDefault12Sections({
      id,
      title,
      postName,
      department,
      category,
      stateName,
      qualification,
      vacanciesCount,
      startDate,
      lastDate,
      feePaymentDeadline,
      examDate,
      admitCardDate,
      resultDate,
      officialUrl,
      applyUrl,
      notificationUrl,
      linkedExamCode,
      summary,
    });
    const details = b.details && typeof b.details === 'object' ? { ...defaultSections, ...(b.details as Partial<GovtJob12Sections>) } : defaultSections;

    db.prepare(
      `INSERT INTO govt_job_notifications (
        id, title, post_name, department, category, state_name, qualification_json, vacancies_count,
        start_date, last_date, fee_payment_deadline, exam_date, admit_card_date, result_date,
        date_statuses_json, image_url, status_badge, poster_theme, update_type,
        official_url, apply_url, notification_url, summary, linked_exam_code, linked_book_id,
        details_json, source_hash, published_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
    ).run(
      id,
      title,
      postName,
      department,
      category,
      stateName,
      JSON.stringify(qualification),
      vacanciesCount,
      startDate,
      lastDate,
      feePaymentDeadline,
      examDate,
      admitCardDate,
      resultDate,
      JSON.stringify(dateStatuses),
      imageUrl,
      statusBadge,
      posterTheme,
      updateType,
      officialUrl,
      applyUrl,
      notificationUrl,
      summary,
      linkedExamCode,
      JSON.stringify(details),
      hash,
      nowIso,
      nowIso
    );

    const row = db.prepare('SELECT * FROM govt_job_notifications WHERE id = ?').get(id) as Record<string, unknown>;
    recordAuditLog(db, {
      actor: 'admin',
      action: 'CREATE_GOVT_JOB',
      targetType: 'govt_job_notifications',
      targetId: id,
      details: { title, statusBadge, updateType },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ ok: true, job: mapGovtJobRow(row) });
  });

  app.put('/api/admin/govt-jobs/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM govt_job_notifications WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Government job notification not found.' });
      return;
    }
    const cur = mapGovtJobRow(existing);
    const b = (req.body || {}) as Record<string, unknown>;
    const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 200) : cur.title;
    const postName =
      b.postName === null
        ? null
        : typeof b.postName === 'string' && b.postName.trim()
        ? b.postName.trim().slice(0, 140)
        : cur.postName || title.split('—')[0].trim();
    const department = typeof b.department === 'string' && b.department.trim() ? b.department.trim().slice(0, 140) : cur.department;
    const category: GovtJobCategory = b.category === 'State' ? 'State' : b.category === 'Central' ? 'Central' : cur.category;
    const stateName = b.stateName === null ? null : typeof b.stateName === 'string' ? b.stateName.trim() || null : cur.stateName || null;
    const qualification = Array.isArray(b.qualification) ? b.qualification.map(String) : cur.qualification;
    const vacanciesCount =
      b.vacanciesCount === null ? null : typeof b.vacanciesCount === 'string' ? b.vacanciesCount.trim() || null : cur.vacanciesCount || null;
    const startDate =
      b.startDate === null ? null : typeof b.startDate === 'string' ? b.startDate.trim() || null : cur.startDate || null;
    const lastDate =
      b.lastDate === null ? null : typeof b.lastDate === 'string' ? b.lastDate.trim() || null : cur.lastDate || null;
    const feePaymentDeadline =
      b.feePaymentDeadline === null
        ? null
        : typeof b.feePaymentDeadline === 'string'
        ? b.feePaymentDeadline.trim() || null
        : cur.feePaymentDeadline || lastDate;
    const examDate =
      b.examDate === null ? null : typeof b.examDate === 'string' ? b.examDate.trim() || null : cur.examDate || null;
    const admitCardDate =
      b.admitCardDate === null
        ? null
        : typeof b.admitCardDate === 'string'
        ? b.admitCardDate.trim() || null
        : cur.admitCardDate || null;
    const resultDate =
      b.resultDate === null
        ? null
        : typeof b.resultDate === 'string'
        ? b.resultDate.trim() || null
        : cur.resultDate || null;
    const statusBadge: GovtJobStatusBadge =
      b.statusBadge === 'Active' || b.statusBadge === 'Upcoming' || b.statusBadge === 'Expected' || b.statusBadge === 'Closed'
        ? b.statusBadge
        : cur.statusBadge || 'Active';
    const updateType: GovtJobUpdateType =
      b.updateType === 'new_vacancy' ||
      b.updateType === 'admit_card' ||
      b.updateType === 'result' ||
      b.updateType === 'corrigendum' ||
      b.updateType === 'date_extended'
        ? b.updateType
        : cur.updateType;
    const dateStatuses = deriveDateStatuses(b.dateStatuses ?? cur.dateStatuses, {
      startDate,
      lastDate,
      examDate,
      admitCardDate,
      resultDate,
      statusBadge,
    });
    const imageUrl =
      b.imageUrl !== undefined
        ? sanitizeGovtJobImageUrl(b.imageUrl, department, title)
        : sanitizeGovtJobImageUrl(cur.imageUrl, department, title);
    const posterTheme = typeof b.posterTheme === 'string' && b.posterTheme.trim() ? b.posterTheme.trim().slice(0, 30) : cur.posterTheme || 'navy';
    const officialUrl = typeof b.officialUrl === 'string' && b.officialUrl.trim() ? b.officialUrl.trim().slice(0, 400) : cur.officialUrl;
    const applyUrl = typeof b.applyUrl === 'string' ? b.applyUrl.trim() || null : cur.applyUrl || null;
    const notificationUrl = typeof b.notificationUrl === 'string' ? b.notificationUrl.trim() || null : cur.notificationUrl || null;
    const summary = typeof b.summary === 'string' ? b.summary.trim().slice(0, 500) : cur.summary;
    const linkedExamCode = typeof b.linkedExamCode === 'string' ? b.linkedExamCode.trim() || null : cur.linkedExamCode || null;
    const baseDetails = cur.details || buildDefault12Sections({
      id,
      title,
      postName,
      department,
      category,
      stateName,
      qualification,
      vacanciesCount,
      startDate,
      lastDate,
      feePaymentDeadline,
      examDate,
      admitCardDate,
      resultDate,
      officialUrl,
      applyUrl,
      notificationUrl,
      linkedExamCode,
      summary,
    });
    const mergedDetails: GovtJob12Sections = {
      ...baseDetails,
      ...(b.details && typeof b.details === 'object' ? (b.details as Partial<GovtJob12Sections>) : {}),
      overview: {
        ...baseDetails.overview,
        postName: postName || baseDetails.overview.postName,
        organization: department,
        ...(b.details && typeof (b.details as GovtJob12Sections).overview === 'object'
          ? (b.details as GovtJob12Sections).overview
          : {}),
      },
      importantDates: {
        ...baseDetails.importantDates,
        applicationStartDate: startDate || 'Not Announced',
        lastDateToApply: lastDate || 'Not Announced',
        feePaymentLastDate: feePaymentDeadline || lastDate || 'Not Announced',
        examDate: examDate || 'Not Announced',
        admitCardDate: admitCardDate || 'Not Announced',
        resultDate: resultDate || 'Not Announced',
        ...(b.details && typeof (b.details as GovtJob12Sections).importantDates === 'object'
          ? (b.details as GovtJob12Sections).importantDates
          : {}),
      },
    };
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE govt_job_notifications
       SET title = ?, post_name = ?, department = ?, category = ?, state_name = ?, qualification_json = ?,
           vacancies_count = ?, start_date = ?, last_date = ?, fee_payment_deadline = ?, exam_date = ?,
           admit_card_date = ?, result_date = ?, date_statuses_json = ?, image_url = ?,
           status_badge = ?, poster_theme = ?, update_type = ?, official_url = ?, apply_url = ?,
           notification_url = ?, summary = ?, linked_exam_code = ?, details_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      title,
      postName,
      department,
      category,
      stateName,
      JSON.stringify(qualification),
      vacanciesCount,
      startDate,
      lastDate,
      feePaymentDeadline,
      examDate,
      admitCardDate,
      resultDate,
      JSON.stringify(dateStatuses),
      imageUrl,
      statusBadge,
      posterTheme,
      updateType,
      officialUrl,
      applyUrl,
      notificationUrl,
      summary,
      linkedExamCode,
      JSON.stringify(mergedDetails),
      nowIso,
      id
    );

    const row = db.prepare('SELECT * FROM govt_job_notifications WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ ok: true, job: mapGovtJobRow(row) });
  });

  app.delete('/api/admin/govt-jobs/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    db.prepare('DELETE FROM govt_job_notifications WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.post('/api/admin/govt-jobs/scan', requireAdmin, async (req, res) => {
    const result = await scanGovtJobsFeeds(db, getGeminiClient);
    recordAuditLog(db, {
      actor: 'admin',
      action: 'SCAN_GOVT_JOBS_FEEDS',
      targetType: 'govt_job_notifications',
      targetId: 'rss_scan',
      details: result,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, ...result, jobs: listGovtJobs(db, { limit: 60 }) });
  });

  app.post('/api/admin/govt-jobs/:id/provision-book', requireAdmin, async (req, res) => {
    const jobId = String(req.params.id || '').trim();
    try {
      const outcome = await autoProvisionExamAndBook(db, jobId);
      recordAuditLog(db, {
        actor: 'admin',
        action: 'AUTO_PROVISION_EXAM_AND_400P_BOOK',
        targetType: 'govt_job_notifications',
        targetId: jobId,
        details: {
          examCode: outcome.examCode,
          examCreated: outcome.examCreated,
          bookId: outcome.bookId,
          bookCreated: outcome.bookCreated,
          bookPageCount: outcome.bookPageCount,
        },
        ipAddress: getClientIp(req),
      });
      res.json({ ok: true, ...outcome });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Provisioning failed.' });
    }
  });
}

let govtJobsTimer: NodeJS.Timeout | null = null;

export function startGovtJobsScheduler(db: DatabaseSync, getGeminiClient: () => GoogleGenAI | null): void {
  if (govtJobsTimer) return;
  // Background scan after startup & every 6 hours when automation flag is enabled
  setTimeout(() => {
    const flags = getAutomationFlags(db);
    if (flags.govtJobsAutoEnabled) {
      void scanGovtJobsFeeds(db, getGeminiClient).catch((err) =>
        console.warn('Initial govt jobs scan warning:', err instanceof Error ? err.message : err)
      );
    }
  }, 15_000);

  govtJobsTimer = setInterval(() => {
    const flags = getAutomationFlags(db);
    if (flags.govtJobsAutoEnabled) {
      void scanGovtJobsFeeds(db, getGeminiClient).catch(() => {});
    }
  }, 6 * 3600_000);
}
