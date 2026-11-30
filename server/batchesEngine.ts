import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type {
  BatchClassItem,
  BatchCompletionStatus,
  BatchCourse,
  BatchExamGroup,
  BatchLectureQuizAttemptSummary,
  BatchSyllabusTopic,
  BatchTeacherMode,
  BatchTeacherPlaylist,
  LiveClassStream,
  LiveNotificationPrefs,
} from '../src/types/exam.ts';
import { getClientIp, recordAuditLog } from './controlCenter.ts';
import { getEffectiveYoutubeConfig } from './integrationsEngine.ts';
import { BATCH_UPLOADS_DIR } from './paths.ts';
import { sanitizeCoverUrl } from './studyMaterialEngine.ts';

export interface BatchesRouteDeps {
  requireAdmin: (req: Request, res: Response, next: NextFunction) => void;
  requireStudent: (req: Request, res: Response, next: NextFunction) => void;
  resolveAiActor: (req: Request) => { actorId: string; userId: string | null; isPremium: boolean };
  createRazorpayOrder?: (params: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }) => Promise<{ orderId: string; keyId: string; amountPaise: number }>;
  verifyRazorpaySignature?: (params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }) => boolean;
}

interface ExamCatalogSpec {
  id: string;
  slug: string;
  title: string;
  examFocus: string;
  examGroup: BatchExamGroup;
  description: string;
  subjects: string[];
  language: string;
  cover: string;
}

interface EducatorSeedProfile {
  key: string;
  teacherName: string;
  channelName: string;
  channelUrl: string;
  initials: string;
  accentColor: string;
  subjects: string[];
  batchMode: BatchTeacherMode;
  language: string;
  completionStatus: BatchCompletionStatus;
  playlistTitleTemplate: string;
  youtubePlaylistId: string;
  sampleVideoId: string;
  lectureCount: number;
  notesPdfId: string;
  notesTitle: string;
}

const EXAM_CATALOG: ExamCatalogSpec[] = [
  // SSC (7)
  {
    id: 'batch_ssc_cgl_free',
    slug: 'ssc_cgl',
    title: 'SSC CGL Complete Preparation Course (Tier I & II)',
    examFocus: 'SSC CGL (Tier I + Tier II)',
    examGroup: 'ssc',
    description: '100% Free exam-wise preparation with multiple subject teachers, chronological lecture playlists, syllabus tracker & 35Q practice mocks.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/batch_foundation.jpg',
  },
  {
    id: 'batch_ssc_chsl_free',
    slug: 'ssc_chsl',
    title: 'SSC CHSL (10+2) LDC & DEO Complete Free Course',
    examFocus: 'SSC CHSL Tier I & II',
    examGroup: 'ssc',
    description: 'Targeted 12th-level SSC CHSL curriculum covering Quantitative Aptitude, Reasoning, General Awareness & English Grammar.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/batch_foundation.jpg',
  },
  {
    id: 'batch_ssc_mts_free',
    slug: 'ssc_mts',
    title: 'SSC MTS & Havaldar Complete Free Course',
    examFocus: 'SSC MTS & Havaldar',
    examGroup: 'ssc',
    description: 'Focused Session-1 (Maths + Reasoning) and Session-2 (GA + English) preparation with zero-cost teacher playlists & PDFs.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/static_gk.jpg',
  },
  {
    id: 'batch_ssc_gd_free',
    slug: 'ssc_gd',
    title: 'SSC GD Constable Complete Free Course',
    examFocus: 'SSC GD Constable (BSF, CISF, CRPF, SSB)',
    examGroup: 'ssc',
    description: 'Complete CBT preparation covering Elementary Maths, General Intelligence, General Knowledge & Hindi / English language options.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'Hindi', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/polity_constitution.jpg',
  },
  {
    id: 'batch_ssc_cpo_free',
    slug: 'ssc_cpo',
    title: 'SSC CPO (Sub-Inspector Delhi Police & CAPF) Free Course',
    examFocus: 'SSC CPO SI Paper I & Paper II',
    examGroup: 'ssc',
    description: 'Intensive Paper-I (200 Qs) and Paper-II English mastery taught by multiple subject specialists.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/batch_foundation.jpg',
  },
  {
    id: 'batch_ssc_steno_free',
    slug: 'ssc_stenographer',
    title: 'SSC Stenographer Grade C & D Complete Free Course',
    examFocus: 'SSC Stenographer (Reasoning, GA & English)',
    examGroup: 'ssc',
    description: 'Official pattern course (no Mathematics): Reasoning (50Q), General Awareness (50Q) & English Language (100Q).',
    subjects: ['Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/static_gk.jpg',
  },
  {
    id: 'batch_ssc_selpost_free',
    slug: 'ssc_selection_post',
    title: 'SSC Selection Post (Matriculation, 10+2 & Graduate) Free Course',
    examFocus: 'SSC Selection Post Phase',
    examGroup: 'ssc',
    description: 'Modular syllabus covering all three qualification levels with isolated teacher playlists and 35Q practice tests.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'English'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/batch_foundation.jpg',
  },

  // RAILWAY (8)
  {
    id: 'batch_rrb_ntpc_ug_free',
    slug: 'rrb_ntpc_ug',
    title: 'RRB NTPC Under-Graduate (10+2) Complete Free Course',
    examFocus: 'RRB NTPC UG (Commercial Clerk, Accounts Clerk)',
    examGroup: 'railway',
    description: 'Railway CEN 10+2 CBT-1 & CBT-2 free course featuring General Awareness, General Science, Mathematics & Reasoning.',
    subjects: ['Mathematics', 'Reasoning', 'General Science', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rrb_ntpc_grad_free',
    slug: 'rrb_ntpc_graduate',
    title: 'RRB NTPC Graduate (Station Master & Goods Guard) Free Course',
    examFocus: 'RRB NTPC Graduate Level',
    examGroup: 'railway',
    description: 'High-scoring Graduate CBT-1 + CBT-2 batch covering Arithmetic, Reasoning, NCERT Science & Static GK/Current Affairs.',
    subjects: ['Mathematics', 'Reasoning', 'General Science', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rrb_group_d_free',
    slug: 'rrb_group_d',
    title: 'RRB Group D (Level-1) Complete Free Course',
    examFocus: 'RRB Level-1 (Science 25Q, Maths 25Q, Reasoning 30Q, GA 20Q)',
    examGroup: 'railway',
    description: 'Dedicated Level-1 preparation anchored in NCERT Class 9-10 General Science, Arithmetic & Railway Reasoning.',
    subjects: ['General Science', 'Mathematics', 'Reasoning', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rrb_alp_free',
    slug: 'rrb_alp',
    title: 'RRB ALP (Assistant Loco Pilot) CBT-1 & CBT-2 Free Course',
    examFocus: 'RRB Assistant Loco Pilot',
    examGroup: 'railway',
    description: 'Covers CBT-1 and Basic Science & Engineering Drawing essentials for Railway Assistant Loco Pilot aspirants.',
    subjects: ['Mathematics', 'Reasoning', 'General Science', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rrb_technician_free',
    slug: 'rrb_technician',
    title: 'RRB Technician Grade I & III Free Course',
    examFocus: 'RRB Technician (Science, Maths, Reasoning, Computer)',
    examGroup: 'railway',
    description: 'Focused coverage for Technician Grade I Signal & Grade III posts including Basic Computers & Physics.',
    subjects: ['General Science', 'Mathematics', 'Reasoning', 'Computer Knowledge', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rrb_je_free',
    slug: 'rrb_je',
    title: 'RRB Junior Engineer (JE) CBT-1 Free Course',
    examFocus: 'RRB JE CBT-1 (Maths, Reasoning, GA, Science)',
    examGroup: 'railway',
    description: 'Complete CBT-1 common foundation for Civil, Mechanical, Electrical & Electronics engineering graduates.',
    subjects: ['Mathematics', 'Reasoning', 'General Science', 'General Awareness'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_rpf_constable_free',
    slug: 'rpf_constable',
    title: 'RPF Constable Complete Free Course',
    examFocus: 'RPF Constable (Arithmetic 35Q, Reasoning 35Q, GA 50Q)',
    examGroup: 'railway',
    description: 'Railway Protection Force Constable CBT syllabus taught by dedicated Maths, Reasoning & GK faculty.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'General Science'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/static_gk.jpg',
  },
  {
    id: 'batch_rpf_si_free',
    slug: 'rpf_si',
    title: 'RPF Sub-Inspector (SI) Complete Free Course',
    examFocus: 'RPF SI CBT (Graduate Level)',
    examGroup: 'railway',
    description: 'Graduate-tier RPF Sub-Inspector course covering Quantitative Speed, Logical Reasoning, Polity & History.',
    subjects: ['Mathematics', 'Reasoning', 'General Awareness', 'General Science'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/polity_constitution.jpg',
  },

  // OTHER EXAMINATIONS (9)
  {
    id: 'batch_upsc_free',
    slug: 'upsc',
    title: 'UPSC Civil Services (Prelims GS + CSAT) Free Foundation',
    examFocus: 'UPSC CSE Prelims GS Paper I & CSAT',
    examGroup: 'other',
    description: 'Conceptual NCERT & standard reference coverage for Polity, Modern History, Geography, Economy, Science & CSAT.',
    subjects: ['General Awareness', 'General Science', 'Mathematics', 'Reasoning'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/polity_constitution.jpg',
  },
  {
    id: 'batch_state_pcs_free',
    slug: 'state_pcs',
    title: 'State PCS (UPPSC, BPSC, RAS, MPPSC) Prelims Free Course',
    examFocus: 'State Public Service Commission Prelims',
    examGroup: 'other',
    description: 'Integrated General Studies + CSAT preparation tailored for State Civil Services preliminary examinations.',
    subjects: ['General Awareness', 'General Science', 'Mathematics', 'Reasoning', 'Hindi'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/polity_constitution.jpg',
  },
  {
    id: 'batch_up_police_free',
    slug: 'up_police',
    title: 'UP Police Constable & PAC Complete Free Course',
    examFocus: 'UPPRPB Constable (Hindi, GK, Maths, Reasoning)',
    examGroup: 'other',
    description: 'Complete Uttar Pradesh Police Constable curriculum featuring General Hindi, Numerical Ability, Mental Aptitude & GK.',
    subjects: ['Hindi', 'General Awareness', 'Mathematics', 'Reasoning'],
    language: 'Hindi + Bilingual',
    cover: '/media/covers/polity_constitution.jpg',
  },
  {
    id: 'batch_bihar_police_free',
    slug: 'bihar_police',
    title: 'Bihar Police (CSBC Constable) Complete Free Course',
    examFocus: 'CSBC Bihar Police Constable',
    examGroup: 'other',
    description: '10+2 level CSBC Bihar Police preparation across General Studies, Science, Hindi, English & Mathematics.',
    subjects: ['General Awareness', 'General Science', 'Hindi', 'Mathematics', 'English'],
    language: 'Hindi + Bilingual',
    cover: '/media/covers/static_gk.jpg',
  },
  {
    id: 'batch_state_police_si_free',
    slug: 'state_police_si',
    title: 'State Police Sub-Inspector (UPSI, Bihar SI, Delhi SI) Free Course',
    examFocus: 'State Police Sub-Inspector & Mool Vidhi',
    examGroup: 'other',
    description: 'Officer-level State SI preparation covering Constitutional Law, Hindi Sahitya, Numerical Ability & Reasoning.',
    subjects: ['Hindi', 'General Awareness', 'Mathematics', 'Reasoning'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/polity_constitution.jpg',
  },
  {
    id: 'batch_banking_free',
    slug: 'banking',
    title: 'Banking (IBPS PO/Clerk, SBI & RRB PO) Free Course',
    examFocus: 'IBPS, SBI & RBI Assistant Prelims + Mains',
    examGroup: 'other',
    description: 'Banking speed-maths, puzzles/seating arrangement, English comprehension & Financial/Computer Awareness.',
    subjects: ['Mathematics', 'Reasoning', 'English', 'General Awareness', 'Computer Knowledge'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/batch_foundation.jpg',
  },
  {
    id: 'batch_defence_free',
    slug: 'defence',
    title: 'Defence (CDS, AFCAT, NDA & Agniveer) Free Course',
    examFocus: 'CDS, AFCAT & Agniveer Written Exam',
    examGroup: 'other',
    description: 'Structured Defence written preparation covering Mathematics, General Science, General Knowledge & English.',
    subjects: ['Mathematics', 'General Science', 'General Awareness', 'English', 'Reasoning'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/general_science.jpg',
  },
  {
    id: 'batch_teaching_free',
    slug: 'teaching',
    title: 'Teaching (CTET, DSSSB, KVS & State TET) Free Course',
    examFocus: 'CTET, KVS, DSSSB PRT/TGT',
    examGroup: 'other',
    description: 'Pedagogy & subject-content playlists for Child Development, Hindi, English, Maths & Environmental Studies.',
    subjects: ['Pedagogy & CDP', 'Hindi', 'English', 'Mathematics', 'General Science'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/static_gk.jpg',
  },
  {
    id: 'batch_state_exams_free',
    slug: 'state_competitive_exams',
    title: 'State Competitive Exams (UPSSSC PET, UKSSSC, RSSB CET, HSSC) Free Course',
    examFocus: 'State Group-C, Patwari, Lekhpal & CET',
    examGroup: 'other',
    description: 'All-in-one State Group-C preparation across Hindi Vyakaran, State/Static GK, Reasoning, Maths & Computer.',
    subjects: ['General Awareness', 'Hindi', 'Mathematics', 'Reasoning', 'Computer Knowledge'],
    language: 'Bilingual (EN + HI)',
    cover: '/media/covers/static_gk.jpg',
  },
];

// Curated Educator Playlists — every teacher has an isolated playlist & distinct channel reference
const EDUCATORS: EducatorSeedProfile[] = [
  // Mathematics (3 distinct teachers)
  {
    key: 'aditya_ranjan_maths',
    teacherName: 'Aditya Ranjan Sir',
    channelName: 'Rankers Gurukul',
    channelUrl: 'https://www.youtube.com/@RankersGurukulOfficial',
    initials: 'AR',
    accentColor: '#2563EB',
    subjects: ['Mathematics'],
    batchMode: 'Foundation',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Ongoing',
    playlistTitleTemplate: '60 Days Complete Maths Marathon & Concept Foundation',
    youtubePlaylistId: 'PLXTyt_wUBqQ6n3L2Q9h5zS9R7yR4pV9fU',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 6,
    notesPdfId: 'spdf_ssc_cgl_formula_pack',
    notesTitle: 'Maths Complete Formula Pocket Booklet PDF',
  },
  {
    key: 'gagan_pratap_maths',
    teacherName: 'Gagan Pratap Sir',
    channelName: 'Gagan Pratap Maths',
    channelUrl: 'https://www.youtube.com/@GaganPratapMaths',
    initials: 'GP',
    accentColor: '#1D4ED8',
    subjects: ['Mathematics'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'Zero to Hero Arithmetic & Advance Maths Batch',
    youtubePlaylistId: 'PLf2h7L4lM9kK9X2pA8t4L8Q6N3pQ7vW9E',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_ssc_cgl_formula_pack',
    notesTitle: 'Advance Maths Theorems & Shortcuts PDF',
  },
  {
    key: 'abhinay_sharma_maths',
    teacherName: 'Abhinay Sharma Sir',
    channelName: 'Abhinay Maths',
    channelUrl: 'https://www.youtube.com/@ABHINAYMATHS',
    initials: 'AS',
    accentColor: '#0F766E',
    subjects: ['Mathematics'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'A to Z Quant Complete Maths Foundation (Arithmetic & Advance)',
    youtubePlaylistId: 'PLNUQ_6nS2M4k9pL3vW7dQ8rT5xZ1mN6cF',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_ssc_cgl_formula_pack',
    notesTitle: 'Abhinay Maths Advance & Arithmetic Formula PDF',
  },
  {
    key: 'rakesh_yadav_maths',
    teacherName: 'Rakesh Yadav Sir',
    channelName: 'Rakesh Yadav Readers Publication',
    channelUrl: 'https://www.youtube.com/@RakeshYadavReaders',
    initials: 'RY',
    accentColor: '#7C2D12',
    subjects: ['Mathematics'],
    batchMode: 'Foundation',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: '7300+ & Class Notes Maths Chapterwise Series',
    youtubePlaylistId: 'PLR8kW2mS9xV4pL6nQ3dT7fZ1cB5yH8jK',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_ssc_cgl_formula_pack',
    notesTitle: 'Rakesh Yadav Class Notes Arithmetic PDF',
  },
  {
    key: 'sahil_khandelwal_maths',
    teacherName: 'Sahil Khandelwal Sir',
    channelName: 'Quick Tricks By Sahil Sir',
    channelUrl: 'https://www.youtube.com/@QuickTricksBySahilSir',
    initials: 'SK',
    accentColor: '#0284C7',
    subjects: ['Mathematics'],
    batchMode: 'Practice',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'In Progress',
    playlistTitleTemplate: 'Catch The Maths (CTM) Speed Booster Series',
    youtubePlaylistId: 'PLr7Y2xK4dM8vB1nS6pJ9K4cZ3wT8qX2R9',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_ssc_cgl_formula_pack',
    notesTitle: 'Rapid Calculation & Arithmetic Sheet PDF',
  },

  // Reasoning (2 distinct teachers)
  {
    key: 'vikramjeet_reasoning',
    teacherName: 'Vikramjeet Sir',
    channelName: 'Rankers Gurukul',
    channelUrl: 'https://www.youtube.com/@RankersGurukulOfficial',
    initials: 'VJ',
    accentColor: '#4F46E5',
    subjects: ['Reasoning'],
    batchMode: 'Foundation',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'Complete Reasoning Foundation (Syllogism to Puzzle)',
    youtubePlaylistId: 'PLXTyt_wUBqQ5K8sJ9fV2wP4R7xZ3mB6cT',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_reasoning_shortcut_pack',
    notesTitle: 'Reasoning Logic & 100-50 Rules PDF',
  },
  {
    key: 'deepak_tirthyani_reasoning',
    teacherName: 'Deepak Tirthyani Sir',
    channelName: 'Reasoning Life By Deepak Sir',
    channelUrl: 'https://www.youtube.com/@ReasoningLifeByDeepakSir',
    initials: 'DT',
    accentColor: '#7C3AED',
    subjects: ['Reasoning'],
    batchMode: 'Practice',
    language: 'Hindi + English',
    completionStatus: 'Ongoing',
    playlistTitleTemplate: '1000+ Previous Year Reasoning Master Series',
    youtubePlaylistId: 'PLkL2W9mV4nB7dK3sQ8xR6fT1yH5cJ9pM',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_reasoning_shortcut_pack',
    notesTitle: 'Railway & SSC Reasoning Tricks PDF',
  },

  // General Science (2 distinct teachers)
  {
    key: 'neeraj_jangid_science',
    teacherName: 'Neeraj Jangid Sir',
    channelName: 'Science Magnet',
    channelUrl: 'https://www.youtube.com/@ScienceMagnet',
    initials: 'NJ',
    accentColor: '#059669',
    subjects: ['General Science'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'NCERT Class 6-10 General Science Full Coverage',
    youtubePlaylistId: 'PL7xK9bS4mT2wP8vL6rQ1nZ5fH3jC9dX8',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_rrb_science_ncert_pack',
    notesTitle: 'NCERT Physics, Chemistry & Biology Capsule PDF',
  },
  {
    key: 'kajal_sihag_science',
    teacherName: 'Kajal Sihag Maam',
    channelName: 'Future Times Coaching',
    channelUrl: 'https://www.youtube.com/@FutureTimesCoaching',
    initials: 'KS',
    accentColor: '#0D9488',
    subjects: ['General Science'],
    batchMode: 'Revision',
    language: 'Hindi + English',
    completionStatus: 'Ongoing',
    playlistTitleTemplate: 'Biology & Chemistry Rapid NCERT Revision',
    youtubePlaylistId: 'PL9cV3wR7pL2sK6mN4xJ8qT1bZ5fD9hY2',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_rrb_science_ncert_pack',
    notesTitle: 'Human Physiology & Vitamins Quick Notes PDF',
  },

  // General Awareness (2 distinct teachers)
  {
    key: 'parmar_ssc_gk',
    teacherName: 'Parmar Sir',
    channelName: 'Parmar SSC',
    channelUrl: 'https://www.youtube.com/@parmarssc',
    initials: 'PS',
    accentColor: '#B45309',
    subjects: ['General Awareness'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'GK FRB Series (Polity, History, Geography & Economy)',
    youtubePlaylistId: 'PLbV5pD2xM8wL9nS4kR7cT1vQ6yH3jZ8P',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_polity_articles_chart',
    notesTitle: 'Polity Articles, Amendments & GS One-Liner PDF',
  },
  {
    key: 'naveen_sharma_gs',
    teacherName: 'Naveen Sharma Sir',
    channelName: 'Rojgar with Ankit (RWA)',
    channelUrl: 'https://www.youtube.com/@RojgarwithAnkit',
    initials: 'NS',
    accentColor: '#D97706',
    subjects: ['General Awareness'],
    batchMode: 'Practice',
    language: 'Hindi + English',
    completionStatus: 'Ongoing',
    playlistTitleTemplate: 'Static GK & History Practice Set Marathon',
    youtubePlaylistId: 'PLwS4pR7mV2kB9nX6cL3qT8fJ1hZ5dY4M',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_static_gk_states_pack',
    notesTitle: 'Static GK Classical Dances, Parks & Awards PDF',
  },

  // English (2 distinct teachers)
  {
    key: 'neetu_singh_english',
    teacherName: 'Neetu Singh Maam',
    channelName: 'KD Live',
    channelUrl: 'https://www.youtube.com/@KDLIVE',
    initials: 'NS',
    accentColor: '#BE185D',
    subjects: ['English'],
    batchMode: 'Foundation',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'Volume-1 Complete English Grammar & Error Detection',
    youtubePlaylistId: 'PLkH8cR3mV9wP2nS6xL4qT7bZ1fJ5dY8K',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_english_grammar_pack',
    notesTitle: 'English Grammar Golden Rules & Vocab PDF',
  },
  {
    key: 'rani_mam_english',
    teacherName: 'Rani Maam',
    channelName: 'UC LIVE',
    channelUrl: 'https://www.youtube.com/@UCLIVE',
    initials: 'RM',
    accentColor: '#9D174D',
    subjects: ['English'],
    batchMode: 'Revision',
    language: 'English + Hindi',
    completionStatus: 'In Progress',
    playlistTitleTemplate: '60 Important Grammar Rules & Cloze Test Mastery',
    youtubePlaylistId: 'PLmZ6pQ2wX9kV4nS8cL1rT5bJ3fH7dY9N',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_english_grammar_pack',
    notesTitle: 'Cloze Test, Idioms & Phrasal Verbs PDF',
  },

  // Hindi (2 distinct teachers)
  {
    key: 'naveen_hindi',
    teacherName: 'Naveen Sharma Sir',
    channelName: 'Rojgar with Ankit (RWA)',
    channelUrl: 'https://www.youtube.com/@RojgarwithAnkit',
    initials: 'NH',
    accentColor: '#C2410C',
    subjects: ['Hindi'],
    batchMode: 'Complete Batch',
    language: 'Hindi',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'Samanya Hindi Vyakaran (Sandhi, Samas, Ras & Alankar)',
    youtubePlaylistId: 'PLtX3mQ9wV5kB2nS7cL8rP4bJ6fH1dY3W',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_hindi_vyakaran_guide',
    notesTitle: 'Complete Hindi Vyakaran Handbook PDF',
  },
  {
    key: 'vivek_sir_hindi',
    teacherName: 'Vivek Sir',
    channelName: 'Exampur',
    channelUrl: 'https://www.youtube.com/@Exampur__Official',
    initials: 'VK',
    accentColor: '#EA580C',
    subjects: ['Hindi'],
    batchMode: 'Practice',
    language: 'Hindi',
    completionStatus: 'Ongoing',
    playlistTitleTemplate: 'Hindi Sahitya, Tatsam-Tadbhav & Daily Test Practice',
    youtubePlaylistId: 'PLqR8mV2wX6kB9nS4cL7pT3bJ5fH2dY6K',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_hindi_vyakaran_guide',
    notesTitle: 'Hindi Paryayvachi, Vilom & Muhavare PDF',
  },

  // Computer Knowledge (1-2 teachers)
  {
    key: 'preeti_mam_computer',
    teacherName: 'Preeti Maam',
    channelName: 'Exampur Tech',
    channelUrl: 'https://www.youtube.com/@Exampur__Official',
    initials: 'PM',
    accentColor: '#0F766E',
    subjects: ['Computer Knowledge'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'MS Office, Networking, OSI Layers & Cyber Safety',
    youtubePlaylistId: 'PLvB4nS9cL2kR7mV5wX8qT1bJ3fH6dY2C',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 4,
    notesPdfId: 'spdf_delhi_police_computer_pack',
    notesTitle: 'Computer Fundamentals & Shortcuts Capsule PDF',
  },

  // Pedagogy & CDP (Teaching)
  {
    key: 'himanshi_singh_cdp',
    teacherName: 'Himanshi Singh Maam',
    channelName: "Let's LEARN",
    channelUrl: 'https://www.youtube.com/@LetsLEARN2016',
    initials: 'HS',
    accentColor: '#2563EB',
    subjects: ['Pedagogy & CDP'],
    batchMode: 'Complete Batch',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Completed',
    playlistTitleTemplate: 'Child Development & Pedagogy (Piaget, Vygotsky & NEP 2020)',
    youtubePlaylistId: 'PLcT9nS4cL6kR2mV8wX3qP5bJ7fH1dY9L',
    sampleVideoId: 'M7lc1UVf-VE',
    lectureCount: 5,
    notesPdfId: 'spdf_static_gk_states_pack',
    notesTitle: 'CDP Theories & NEP-2020 Summary Notes PDF',
  },
];

const SUBJECT_TOPICS: Record<string, Array<{ chapter: string; topic: string }>> = {
  Mathematics: [
    { chapter: 'Arithmetic Core', topic: 'Percentage & Fraction Conversion' },
    { chapter: 'Arithmetic Core', topic: 'Ratio, Proportion & Partnership' },
    { chapter: 'Commercial Maths', topic: 'Profit, Loss & Discount' },
    { chapter: 'Work & Motion', topic: 'Time, Work, Pipes & Cisterns' },
    { chapter: 'Advance Maths', topic: 'Number System, LCM & HCF' },
    { chapter: 'Advance Maths', topic: 'Trigonometry & Geometry Basics' },
  ],
  Reasoning: [
    { chapter: 'Analytical Logic', topic: 'Syllogism (100-50 Method) & Venn Diagrams' },
    { chapter: 'Verbal Series', topic: 'Coding-Decoding & Letter Series' },
    { chapter: 'Number Patterns', topic: 'Number Analogy & Missing Number' },
    { chapter: 'Spatial & Relations', topic: 'Blood Relations & Direction Sense' },
    { chapter: 'Critical Reasoning', topic: 'Seating Arrangement & Order Ranking' },
  ],
  'General Science': [
    { chapter: 'Physics', topic: 'Motion, Laws of Force, Work & Energy' },
    { chapter: 'Physics', topic: 'Optics, Mirrors, Lenses & Electricity' },
    { chapter: 'Chemistry', topic: 'Acids, Bases, Salts & Periodic Table' },
    { chapter: 'Biology', topic: 'Cell Biology, Tissues & Human Systems' },
    { chapter: 'Biology', topic: 'Vitamins, Deficiency & Infectious Diseases' },
  ],
  'General Awareness': [
    { chapter: 'Indian Polity', topic: 'Constitutional Articles, Fundamental Rights & Amendments' },
    { chapter: 'Modern History', topic: 'Indian National Movement (1885-1947)' },
    { chapter: 'Geography', topic: 'Indian River Systems, Passes & Monsoon' },
    { chapter: 'Indian Economy', topic: 'RBI Monetary Policy, Five Year Plans & Union Budget' },
    { chapter: 'Static GK', topic: 'Classical Dances, Ramsar Sites, National Parks & Awards' },
  ],
  English: [
    { chapter: 'Grammar Core', topic: 'Tenses, Subject-Verb Agreement & Conditionals' },
    { chapter: 'Sentence Structure', topic: 'Active-Passive Voice & Direct-Indirect Narration' },
    { chapter: 'Error Spotting', topic: 'Prepositions, Fixed Phrasal Verbs & Conjunctions' },
    { chapter: 'Vocabulary', topic: 'High-Frequency Synonyms, Antonyms & One-Word Substitutions' },
    { chapter: 'Comprehension', topic: 'Cloze Test & Para Jumbles Strategy' },
  ],
  Hindi: [
    { chapter: 'Varnamala & Sandhi', topic: 'Swar, Vyanjan & Sandhi Vicched Rules' },
    { chapter: 'Samas & Shabd', topic: 'Samas Bhed, Upsarg, Pratyay & Tatsam-Tadbhav' },
    { chapter: 'Alankar & Ras', topic: 'Ras, Chhand, Alankar & Vakya Shuddhi' },
    { chapter: 'Shabd Bhandar', topic: 'Paryayvachi, Vilom & Muhavare Lokoktiyan' },
    { chapter: 'Hindi Sahitya', topic: 'Famous Hindi Authors, Rachnayen & Awards' },
  ],
  'Computer Knowledge': [
    { chapter: 'Fundamentals', topic: 'CPU Architecture, Memory Hierarchy & I/O Devices' },
    { chapter: 'MS Office', topic: 'MS Word, MS Excel Formulas & Keyboard Shortcuts' },
    { chapter: 'Networking', topic: 'OSI Model Layers, TCP/IP, Protocols & Ports' },
    { chapter: 'Cyber Security', topic: 'Malware Types, Firewalls & Digital Safety' },
  ],
  'Pedagogy & CDP': [
    { chapter: 'Growth & Development', topic: 'Piaget, Vygotsky & Kohlberg Cognitive Stages' },
    { chapter: 'Inclusive Education', topic: 'Learning Disabilities, Gifted Learners & IEP' },
    { chapter: 'Policy & Assessment', topic: 'NEP 2020, NCF 2005 & Formative Assessment' },
    { chapter: 'Motivation & Learning', topic: 'Thorndike, Pavlov & Skinner Learning Theories' },
    { chapter: 'Teaching Methods', topic: 'Bloom Taxonomy & Child-Centered Pedagogy' },
  ],
};

function normalizeQuestionStem(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
}

function mapSubjectToQuestionKey(subject: string): string {
  const s = subject.toLowerCase();
  if (s.includes('math')) return 'maths';
  if (s.includes('reason')) return 'reasoning';
  if (s.includes('science')) return 'science';
  if (s.includes('english')) return 'english';
  return 'gk';
}

function extractYoutubeVideoId(url: string): string | null {
  const raw = url.trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const watchMatch = /[?&]v=([A-Za-z0-9_-]{11})/.exec(raw);
  if (watchMatch) return watchMatch[1];
  const shortMatch = /youtu\.be\/([A-Za-z0-9_-]{11})/.exec(raw);
  if (shortMatch) return shortMatch[1];
  const embedMatch = /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/.exec(raw);
  if (embedMatch) return embedMatch[1];
  return null;
}

export function initBatchesSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      exam_focus TEXT NOT NULL,
      exam_group TEXT NOT NULL DEFAULT 'ssc',
      exam_slug TEXT NOT NULL DEFAULT '',
      subjects_json TEXT NOT NULL DEFAULT '[]',
      description TEXT NOT NULL DEFAULT '',
      cover_image_url TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'Bilingual (EN + HI)',
      is_free INTEGER NOT NULL DEFAULT 1,
      price_inr INTEGER NOT NULL DEFAULT 0,
      validity_days INTEGER NOT NULL DEFAULT 3650,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_teacher_playlists (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      youtube_channel_name TEXT NOT NULL,
      youtube_channel_url TEXT NOT NULL,
      playlist_title TEXT NOT NULL,
      youtube_playlist_id TEXT NOT NULL DEFAULT '',
      youtube_playlist_url TEXT NOT NULL DEFAULT '',
      batch_mode TEXT NOT NULL DEFAULT 'Foundation',
      language TEXT NOT NULL DEFAULT 'Bilingual (EN + HI)',
      lecture_count INTEGER NOT NULL DEFAULT 0,
      completion_status TEXT NOT NULL DEFAULT 'Ongoing',
      credit_educator_pct INTEGER NOT NULL DEFAULT 70,
      credit_platform_pct INTEGER NOT NULL DEFAULT 30,
      channel_initials TEXT NOT NULL DEFAULT 'ER',
      accent_color TEXT NOT NULL DEFAULT '#1D4ED8',
      source_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_classes (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      teacher_playlist_id TEXT,
      subject TEXT NOT NULL,
      title TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      channel_name TEXT,
      video_url TEXT NOT NULL DEFAULT '',
      youtube_video_id TEXT,
      playlist_id TEXT,
      topic_tag TEXT,
      notes_pdf_id TEXT,
      notes_title TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_free_preview INTEGER NOT NULL DEFAULT 1,
      availability_status TEXT NOT NULL DEFAULT 'available',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_syllabus_topics (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      chapter_name TEXT NOT NULL,
      topic_title TEXT NOT NULL,
      notes_pdf_id TEXT,
      notes_pdf_title TEXT,
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_user_class_progress (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      class_id TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      last_watched_at TEXT NOT NULL,
      UNIQUE(actor_id, class_id)
    );

    CREATE TABLE IF NOT EXISTS batch_user_syllabus_progress (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(actor_id, topic_id)
    );

    CREATE TABLE IF NOT EXISTS batch_lecture_quiz_attempts (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      class_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      topic_tag TEXT NOT NULL,
      score INTEGER NOT NULL,
      total_questions INTEGER NOT NULL DEFAULT 35,
      correct_count INTEGER NOT NULL,
      incorrect_count INTEGER NOT NULL,
      accuracy INTEGER NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_live_classes (
      id TEXT PRIMARY KEY,
      video_id TEXT NOT NULL UNIQUE,
      exam_slug TEXT NOT NULL,
      exam_name TEXT NOT NULL,
      subject TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      channel_name TEXT NOT NULL,
      title TEXT NOT NULL,
      stream_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      scheduled_at TEXT NOT NULL,
      source_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_live_notification_prefs (
      actor_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      priority_exams_json TEXT NOT NULL DEFAULT '["ssc_chsl","ssc_cgl","ssc_mts","rrb_ntpc_ug","rrb_ntpc_graduate"]',
      quiet_hours_enabled INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_enrollments (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'free',
      order_id TEXT,
      payment_id TEXT,
      amount_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(batch_id, user_id)
    );
  `);

  // Non-destructive column migrations for existing batches / batch_classes tables
  const batchCols = new Set((db.prepare('PRAGMA table_info(batches)').all() as Array<{ name: string }>).map((c) => c.name));
  if (!batchCols.has('exam_group')) db.exec("ALTER TABLE batches ADD COLUMN exam_group TEXT NOT NULL DEFAULT 'ssc'");
  if (!batchCols.has('exam_slug')) db.exec("ALTER TABLE batches ADD COLUMN exam_slug TEXT NOT NULL DEFAULT ''");
  if (!batchCols.has('subjects_json')) db.exec("ALTER TABLE batches ADD COLUMN subjects_json TEXT NOT NULL DEFAULT '[]'");

  const clsCols = new Set((db.prepare('PRAGMA table_info(batch_classes)').all() as Array<{ name: string }>).map((c) => c.name));
  if (!clsCols.has('teacher_playlist_id')) db.exec('ALTER TABLE batch_classes ADD COLUMN teacher_playlist_id TEXT');
  if (!clsCols.has('channel_name')) db.exec('ALTER TABLE batch_classes ADD COLUMN channel_name TEXT');
  if (!clsCols.has('youtube_video_id')) db.exec('ALTER TABLE batch_classes ADD COLUMN youtube_video_id TEXT');
  if (!clsCols.has('playlist_id')) db.exec('ALTER TABLE batch_classes ADD COLUMN playlist_id TEXT');
  if (!clsCols.has('topic_tag')) db.exec('ALTER TABLE batch_classes ADD COLUMN topic_tag TEXT');
  if (!clsCols.has('availability_status')) db.exec("ALTER TABLE batch_classes ADD COLUMN availability_status TEXT NOT NULL DEFAULT 'available'");

  const tpCols = new Set((db.prepare('PRAGMA table_info(batch_teacher_playlists)').all() as Array<{ name: string }>).map((c) => c.name));
  if (!tpCols.has('teacher_photo_url')) db.exec('ALTER TABLE batch_teacher_playlists ADD COLUMN teacher_photo_url TEXT');
  if (!tpCols.has('playlist_thumbnail_url')) db.exec('ALTER TABLE batch_teacher_playlists ADD COLUMN playlist_thumbnail_url TEXT');
  if (!tpCols.has('course_name')) db.exec('ALTER TABLE batch_teacher_playlists ADD COLUMN course_name TEXT');
  if (!tpCols.has('published')) db.exec('ALTER TABLE batch_teacher_playlists ADD COLUMN published INTEGER NOT NULL DEFAULT 1');

  // Master Reform guarantee: Every course in batches is 100% FREE
  db.exec('UPDATE batches SET is_free = 1, price_inr = 0 WHERE is_free != 1 OR price_inr != 0');

  const nowIso = new Date().toISOString();

  // Cleanup legacy placeholder fake URLs in old seeds so users never get dead watch?v=examratio-... embeds
  db.prepare("DELETE FROM batch_classes WHERE video_url LIKE '%examratio-%'").run();

  const insBatch = db.prepare(`
    INSERT OR IGNORE INTO batches (
      id, title, exam_focus, exam_group, exam_slug, subjects_json, description, cover_image_url,
      instructor_name, language, is_free, price_inr, validity_days, start_date, end_date, published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 3650, '2026-11-01', '2030-12-31', 1, ?, ?)
  `);

  const insTeacher = db.prepare(`
    INSERT OR IGNORE INTO batch_teacher_playlists (
      id, batch_id, subject, teacher_name, youtube_channel_name, youtube_channel_url,
      playlist_title, youtube_playlist_id, youtube_playlist_url, batch_mode, language,
      lecture_count, completion_status, credit_educator_pct, credit_platform_pct,
      channel_initials, accent_color, source_verified, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 70, 30, ?, ?, 1, ?, ?)
  `);

  const insClass = db.prepare(`
    INSERT OR IGNORE INTO batch_classes (
      id, batch_id, teacher_playlist_id, subject, title, instructor_name, channel_name,
      video_url, youtube_video_id, playlist_id, topic_tag, notes_pdf_id, notes_title,
      duration_minutes, sort_order, is_free_preview, availability_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'available', ?)
  `);

  const insTopic = db.prepare(`
    INSERT OR IGNORE INTO batch_syllabus_topics (
      id, batch_id, subject, chapter_name, topic_title, notes_pdf_id, notes_pdf_title, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const exam of EXAM_CATALOG) {
    insBatch.run(
      exam.id,
      exam.title,
      exam.examFocus,
      exam.examGroup,
      exam.slug,
      JSON.stringify(exam.subjects),
      exam.description,
      exam.cover,
      'Multi-Teacher Open Faculty',
      exam.language,
      nowIso,
      nowIso
    );
    // Keep exam_group / exam_slug / subjects_json synced on existing catalog entries if empty
    db.prepare(
      `UPDATE batches SET exam_group = ?, exam_slug = ?, subjects_json = CASE WHEN subjects_json = '[]' OR subjects_json IS NULL THEN ? ELSE subjects_json END WHERE id = ?`
    ).run(exam.examGroup, exam.slug, JSON.stringify(exam.subjects), exam.id);

    const existingTeacherCount = db
      .prepare('SELECT COUNT(*) AS c FROM batch_teacher_playlists WHERE batch_id = ?')
      .get(exam.id) as { c: number };

    if (Number(existingTeacherCount?.c || 0) === 0) {
      for (const subj of exam.subjects) {
        const subjectEducators = EDUCATORS.filter((ed) => ed.subjects.includes(subj));
        const selectedEducators = subjectEducators.length > 0 ? subjectEducators : [EDUCATORS[0]];
        const topicList = SUBJECT_TOPICS[subj] || SUBJECT_TOPICS.Mathematics;

        // Seed syllabus topics for this batch & subject once
        topicList.forEach((tp, tIdx) => {
          const tpId = `top_${exam.slug}_${subj.toLowerCase().replace(/[^a-z0-9]+/g, '')}_${tIdx + 1}`;
          insTopic.run(
            tpId,
            exam.id,
            subj,
            tp.chapter,
            tp.topic,
            selectedEducators[0].notesPdfId,
            selectedEducators[0].notesTitle,
            tIdx + 1,
            nowIso
          );
        });

        for (const ed of selectedEducators) {
          const tpPlaylistId = `tp_${exam.slug}_${subj.toLowerCase().replace(/[^a-z0-9]+/g, '')}_${ed.key}`;
          const plUrl = `https://www.youtube.com/playlist?list=${ed.youtubePlaylistId}`;
          const count = Math.min(ed.lectureCount, topicList.length);
          insTeacher.run(
            tpPlaylistId,
            exam.id,
            subj,
            ed.teacherName,
            ed.channelName,
            ed.channelUrl,
            `${ed.playlistTitleTemplate} (${exam.slug.replace(/_/g, ' ').toUpperCase()})`,
            ed.youtubePlaylistId,
            plUrl,
            ed.batchMode,
            ed.language,
            count,
            ed.completionStatus,
            ed.initials,
            ed.accentColor,
            nowIso,
            nowIso
          );

          for (let i = 0; i < count; i++) {
            const tp = topicList[i];
            const clsId = `cls_${exam.slug}_${ed.key}_${i + 1}`;
            const videoWatchUrl = `https://www.youtube.com/watch?v=${ed.sampleVideoId}&list=${ed.youtubePlaylistId}&index=${i + 1}`;
            insClass.run(
              clsId,
              exam.id,
              tpPlaylistId,
              subj,
              `Class ${i + 1}: ${tp.topic}`,
              ed.teacherName,
              ed.channelName,
              videoWatchUrl,
              ed.sampleVideoId,
              ed.youtubePlaylistId,
              tp.topic,
              ed.notesPdfId,
              ed.notesTitle,
              45 + i * 5,
              i + 1,
              nowIso
            );
          }
        }
      }
    } else if (exam.subjects.includes('Mathematics')) {
      // Idempotently add newly added Maths educators (Abhinay Sharma, Rakesh Yadav) on existing seeded DBs
      const mathsEducators = EDUCATORS.filter(
        (ed) => ed.key === 'abhinay_sharma_maths' || ed.key === 'rakesh_yadav_maths'
      );
      const topicList = SUBJECT_TOPICS.Mathematics;
      for (const ed of mathsEducators) {
        const tpPlaylistId = `tp_${exam.slug}_mathematics_${ed.key}`;
        const hasTp = db.prepare('SELECT id FROM batch_teacher_playlists WHERE id = ?').get(tpPlaylistId);
        if (!hasTp) {
          const plUrl = `https://www.youtube.com/playlist?list=${ed.youtubePlaylistId}`;
          const count = Math.min(ed.lectureCount, topicList.length);
          insTeacher.run(
            tpPlaylistId,
            exam.id,
            'Mathematics',
            ed.teacherName,
            ed.channelName,
            ed.channelUrl,
            `${ed.playlistTitleTemplate} (${exam.slug.replace(/_/g, ' ').toUpperCase()})`,
            ed.youtubePlaylistId,
            plUrl,
            ed.batchMode,
            ed.language,
            count,
            ed.completionStatus,
            ed.initials,
            ed.accentColor,
            nowIso,
            nowIso
          );
          for (let i = 0; i < count; i++) {
            const tp = topicList[i];
            const clsId = `cls_${exam.slug}_${ed.key}_${i + 1}`;
            const videoWatchUrl = `https://www.youtube.com/watch?v=${ed.sampleVideoId}&list=${ed.youtubePlaylistId}&index=${i + 1}`;
            insClass.run(
              clsId,
              exam.id,
              tpPlaylistId,
              'Mathematics',
              `Class ${i + 1}: ${tp.topic}`,
              ed.teacherName,
              ed.channelName,
              videoWatchUrl,
              ed.sampleVideoId,
              ed.youtubePlaylistId,
              tp.topic,
              ed.notesPdfId,
              ed.notesTitle,
              45 + i * 5,
              i + 1,
              nowIso
            );
          }
        }
      }
    }
  }
}

function mapBatchClassRow(row: Record<string, unknown>, opts?: { completed?: boolean; quizBestScore?: number | null }): BatchClassItem {
  const videoUrl = String(row.video_url || '');
  const ytVid = row.youtube_video_id ? String(row.youtube_video_id) : extractYoutubeVideoId(videoUrl);
  return {
    id: String(row.id),
    batchId: String(row.batch_id),
    teacherPlaylistId: row.teacher_playlist_id ? String(row.teacher_playlist_id) : null,
    subject: String(row.subject),
    title: String(row.title),
    instructorName: String(row.instructor_name),
    channelName: row.channel_name ? String(row.channel_name) : null,
    videoUrl,
    youtubeVideoId: ytVid,
    playlistId: row.playlist_id ? String(row.playlist_id) : null,
    topicTag: row.topic_tag ? String(row.topic_tag) : null,
    notesPdfId: row.notes_pdf_id ? String(row.notes_pdf_id) : null,
    notesTitle: row.notes_title ? String(row.notes_title) : null,
    durationMinutes: Number(row.duration_minutes) || 45,
    sortOrder: Number(row.sort_order) || 1,
    isFreePreview: true,
    availabilityStatus: row.availability_status === 'unavailable' ? 'unavailable' : 'available',
    completed: Boolean(opts?.completed),
    quizBestScore: opts?.quizBestScore ?? null,
    quizAttempted: opts?.quizBestScore !== null && opts?.quizBestScore !== undefined,
    createdAt: String(row.created_at),
  };
}

function mapTeacherPlaylistRow(row: Record<string, unknown>, lectures?: BatchClassItem[]): BatchTeacherPlaylist {
  const rawMode = String(row.batch_mode || 'Foundation');
  const batchMode: BatchTeacherMode =
    rawMode === 'Complete Batch' || rawMode === 'Revision' || rawMode === 'Practice' ? rawMode : 'Foundation';
  const rawStatus = String(row.completion_status || 'Ongoing');
  const completionStatus: BatchCompletionStatus =
    rawStatus === 'Completed' || rawStatus === 'In Progress' ? rawStatus : 'Ongoing';

  return {
    id: String(row.id),
    batchId: String(row.batch_id),
    subject: String(row.subject),
    teacherName: String(row.teacher_name),
    youtubeChannelName: String(row.youtube_channel_name),
    youtubeChannelUrl: String(row.youtube_channel_url),
    playlistTitle: String(row.playlist_title),
    youtubePlaylistId: String(row.youtube_playlist_id || ''),
    youtubePlaylistUrl: String(row.youtube_playlist_url || ''),
    batchMode,
    language: String(row.language || 'Bilingual (EN + HI)'),
    lectureCount: Number(row.lecture_count) || (lectures ? lectures.length : 0),
    completionStatus,
    creditEducatorPct: 70,
    creditPlatformPct: 30,
    channelInitials: String(row.channel_initials || 'ER'),
    accentColor: String(row.accent_color || '#1D4ED8'),
    teacherPhotoUrl: row.teacher_photo_url ? String(row.teacher_photo_url) : null,
    playlistThumbnailUrl: row.playlist_thumbnail_url ? String(row.playlist_thumbnail_url) : null,
    courseName: row.course_name ? String(row.course_name) : null,
    published: row.published === undefined ? true : Number(row.published) === 1,
    sourceVerified: Number(row.source_verified) === 1,
    lectures,
  };
}

function mapBatchRow(
  row: Record<string, unknown>,
  opts: {
    enrolled?: boolean;
    enrollmentSource?: string | null;
    classCount?: number;
    teacherCount?: number;
    completedClassesCount?: number;
    lastWatchedClassId?: string | null;
    teachers?: BatchTeacherPlaylist[];
    syllabusTopics?: BatchSyllabusTopic[];
    classes?: BatchClassItem[];
  }
): BatchCourse {
  let subjects: string[] = [];
  try {
    const parsed = JSON.parse(String(row.subjects_json || '[]'));
    if (Array.isArray(parsed)) subjects = parsed.map(String);
  } catch {
    subjects = [];
  }
  const classCount = opts.classCount ?? 0;
  const completedCount = opts.completedClassesCount ?? 0;
  const pct = classCount > 0 ? Math.min(100, Math.round((completedCount / classCount) * 100)) : 0;

  return {
    id: String(row.id),
    title: String(row.title),
    examFocus: String(row.exam_focus),
    examGroup: (row.exam_group === 'railway' || row.exam_group === 'other' ? row.exam_group : 'ssc') as BatchExamGroup,
    examSlug: String(row.exam_slug || ''),
    subjects,
    description: String(row.description || ''),
    coverImageUrl: String(row.cover_image_url || '/media/covers/batch_foundation.jpg'),
    instructorName: String(row.instructor_name || 'Multi-Teacher Open Faculty'),
    language: String(row.language || 'Bilingual (EN + HI)'),
    isFree: true,
    priceInr: 0,
    validityDays: Number(row.validity_days) || 3650,
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    published: Number(row.published) === 1,
    enrolled: true,
    enrollmentSource: 'free',
    classCount,
    teacherCount: opts.teacherCount,
    completedClassesCount: completedCount,
    courseProgressPct: pct,
    lastWatchedClassId: opts.lastWatchedClassId ?? null,
    teachers: opts.teachers,
    syllabusTopics: opts.syllabusTopics,
    classes: opts.classes,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function build35QuestionTopicQuiz(
  db: DatabaseSync,
  subject: string,
  topicTag: string,
  examSlug: string
): Array<{
  id: string;
  subject: string;
  topic: string;
  questionEn: string;
  questionHi: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
}> {
  const qSubj = mapSubjectToQuestionKey(subject);
  const tokens = topicTag
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const seenIds = new Set<string>();
  const seenStems = new Set<string>();
  const picked: Array<{
    id: string;
    subject: string;
    topic: string;
    questionEn: string;
    questionHi: string;
    optionsEn: [string, string, string, string];
    optionsHi: [string, string, string, string];
    correctIndex: number;
    explanationEn: string;
    explanationHi: string;
  }> = [];

  const pushRow = (r: Record<string, unknown>): boolean => {
    if (picked.length >= 35) return false;
    const id = String(r.id || '');
    const qEn = String(r.question_en || '').trim();
    if (!id || !qEn || seenIds.has(id)) return false;
    const stem = normalizeQuestionStem(qEn);
    if (!stem || seenStems.has(stem)) return false;
    let optsEn: [string, string, string, string] = ['Option A', 'Option B', 'Option C', 'Option D'];
    let optsHi: [string, string, string, string] = ['विकल्प A', 'विकल्प B', 'विकल्प C', 'विकल्प D'];
    try {
      const pEn = JSON.parse(String(r.options_en_json || '[]'));
      if (Array.isArray(pEn) && pEn.length === 4) optsEn = pEn.map(String) as [string, string, string, string];
      const pHi = JSON.parse(String(r.options_hi_json || '[]'));
      if (Array.isArray(pHi) && pHi.length === 4) optsHi = pHi.map(String) as [string, string, string, string];
      else optsHi = optsEn;
    } catch {
      return false;
    }
    seenIds.add(id);
    seenStems.add(stem);
    picked.push({
      id,
      subject: String(r.subject || qSubj),
      topic: String(r.topic || topicTag),
      questionEn: qEn,
      questionHi: String(r.question_hi || qEn),
      optionsEn: optsEn,
      optionsHi: optsHi,
      correctIndex: Math.max(0, Math.min(3, Number(r.correct_index) || 0)),
      explanationEn: String(r.explanation_en || 'Reviewed against official exam solution.'),
      explanationHi: String(r.explanation_hi || r.explanation_en || 'आधिकारिक परीक्षा समाधान के अनुसार व्याख्या।'),
    });
    return true;
  };

  // Tier 1: Direct topic & subject match in questions bank
  const candidateRows = db
    .prepare('SELECT * FROM questions WHERE subject = ? ORDER BY RANDOM() LIMIT 320')
    .all(qSubj) as Array<Record<string, unknown>>;

  const scoredCandidates = candidateRows
    .map((r) => {
      const hay = `${String(r.topic || '')} ${String(r.question_en || '')}`.toLowerCase();
      let score = 0;
      for (const tk of tokens) {
        if (hay.includes(tk)) score += 10;
      }
      if (examSlug && String(r.exam_tags_json || '').toLowerCase().includes(examSlug.replace(/_/g, ''))) {
        score += 3;
      }
      return { r, score };
    })
    .sort((a, b) => b.score - a.score);

  for (const item of scoredCandidates) {
    if (picked.length >= 35) break;
    pushRow(item.r);
  }

  // Tier 2: Supplement from remaining distinct subject questions or cross-subject pool if < 35
  if (picked.length < 35) {
    const moreRows = db.prepare('SELECT * FROM questions ORDER BY RANDOM() LIMIT 250').all() as Array<Record<string, unknown>>;
    for (const r of moreRows) {
      if (picked.length >= 35) break;
      pushRow(r);
    }
  }

  return picked;
}

export function registerBatchesRoutes(app: Express, db: DatabaseSync, deps: BatchesRouteDeps): void {
  const { requireAdmin, requireStudent, resolveAiActor } = deps;

  // List all 100% Free exam courses with search / examGroup filter
  app.get('/api/batches', (req, res) => {
    const actor = resolveAiActor(req);
    const examGroup = typeof req.query.examGroup === 'string' ? req.query.examGroup.trim().toLowerCase() : '';
    const rows = db
      .prepare(
        `SELECT b.*,
           (SELECT COUNT(*) FROM batch_classes c WHERE c.batch_id = b.id) AS class_count,
           (SELECT COUNT(*) FROM batch_teacher_playlists t WHERE t.batch_id = b.id AND COALESCE(t.published, 1) = 1) AS teacher_count,
           (SELECT COUNT(*) FROM batch_user_class_progress p WHERE p.batch_id = b.id AND p.actor_id = ? AND p.completed = 1) AS completed_count
         FROM batches b
         WHERE b.published = 1
           AND b.id NOT IN ('batch_ssc_cgl_foundation', 'batch_rrb_ntpc_express', 'batch_police_constable_pro', 'batch_free_ncert_science_booster')
         ${
           examGroup === 'ssc' || examGroup === 'railway' || examGroup === 'other' ? 'AND b.exam_group = ?' : ''
         }
         ORDER BY teacher_count DESC, CASE b.exam_group WHEN 'ssc' THEN 1 WHEN 'railway' THEN 2 ELSE 3 END, b.created_at ASC`
      )
      .all(
        ...(examGroup === 'ssc' || examGroup === 'railway' || examGroup === 'other'
          ? [actor.actorId, examGroup]
          : [actor.actorId])
      ) as Array<Record<string, unknown>>;

    const batches = rows.map((r) =>
      mapBatchRow(r, {
        enrolled: true,
        enrollmentSource: 'free',
        classCount: Number(r.class_count) || 0,
        teacherCount: Number(r.teacher_count) || 0,
        completedClassesCount: Number(r.completed_count) || 0,
      })
    );

    const teacherRows = db
      .prepare(
        `SELECT t.*, b.exam_focus AS batch_exam_focus
         FROM batch_teacher_playlists t
         JOIN batches b ON b.id = t.batch_id
         WHERE b.published = 1 AND COALESCE(t.published, 1) = 1
         ORDER BY t.subject ASC, t.created_at ASC`
      )
      .all() as Array<Record<string, unknown>>;
    const featuredTeachers = teacherRows.map((tr) => ({
      ...mapTeacherPlaylistRow(tr),
      courseName: String(tr.course_name || tr.batch_exam_focus || '').trim() || undefined,
    }));

    res.json({ isPremium: actor.isPremium, allCoursesFree: true, batches, featuredTeachers });
  });

  // Verified Live Class Stream Monitoring + Smart Notifications
  app.get('/api/batches/live-classes', (req, res) => {
    const actor = resolveAiActor(req);
    const rows = db
      .prepare("SELECT * FROM batch_live_classes WHERE status IN ('live', 'upcoming') ORDER BY scheduled_at DESC LIMIT 20")
      .all() as Array<Record<string, unknown>>;

    const prefRow = db
      .prepare('SELECT * FROM user_live_notification_prefs WHERE actor_id = ?')
      .get(actor.actorId) as Record<string, unknown> | undefined;

    let priorityExams = ['ssc_chsl', 'ssc_cgl', 'ssc_mts', 'rrb_ntpc_ug', 'rrb_ntpc_graduate'];
    if (prefRow?.priority_exams_json) {
      try {
        const p = JSON.parse(String(prefRow.priority_exams_json));
        if (Array.isArray(p)) priorityExams = p.map(String);
      } catch {
        // default
      }
    }

    const streams: LiveClassStream[] = rows.map((r) => ({
      id: String(r.id),
      videoId: String(r.video_id),
      examSlug: String(r.exam_slug),
      examName: String(r.exam_name),
      subject: String(r.subject),
      teacherName: String(r.teacher_name),
      channelName: String(r.channel_name),
      title: String(r.title),
      streamUrl: String(r.stream_url),
      status: r.status === 'upcoming' ? 'upcoming' : r.status === 'ended' ? 'ended' : 'live',
      scheduledAt: String(r.scheduled_at),
      sourceVerified: Number(r.source_verified) === 1,
    }));

    const prefs: LiveNotificationPrefs = {
      enabled: prefRow ? Number(prefRow.enabled) === 1 : true,
      priorityExams,
      quietHoursEnabled: prefRow ? Number(prefRow.quiet_hours_enabled) === 1 : false,
    };

    // Smart Notifications strictly derived from verified streams matching user's priority exams
    const smartNotifications = prefs.enabled
      ? streams.filter((s) => s.sourceVerified && (priorityExams.length === 0 || priorityExams.includes(s.examSlug)))
      : [];

    res.json({
      streams,
      smartNotifications,
      preferences: prefs,
    });
  });

  app.get('/api/batches/live-preferences', (req, res) => {
    const actor = resolveAiActor(req);
    const prefRow = db
      .prepare('SELECT * FROM user_live_notification_prefs WHERE actor_id = ?')
      .get(actor.actorId) as Record<string, unknown> | undefined;

    let priorityExams = ['ssc_chsl', 'ssc_cgl', 'ssc_mts', 'rrb_ntpc_ug', 'rrb_ntpc_graduate'];
    if (prefRow?.priority_exams_json) {
      try {
        const p = JSON.parse(String(prefRow.priority_exams_json));
        if (Array.isArray(p)) priorityExams = p.map(String);
      } catch {
        // default
      }
    }

    const prefs: LiveNotificationPrefs = {
      enabled: prefRow ? Number(prefRow.enabled) === 1 : true,
      priorityExams,
      quietHoursEnabled: prefRow ? Number(prefRow.quiet_hours_enabled) === 1 : false,
    };
    res.json({ ok: true, preferences: prefs });
  });

  app.put('/api/batches/live-preferences', (req, res) => {
    const actor = resolveAiActor(req);
    const b = (req.body || {}) as Record<string, unknown>;
    const enabled = b.enabled !== false;
    const priorityExams = Array.isArray(b.priorityExams)
      ? Array.from(new Set(b.priorityExams.map(String))).slice(0, 24)
      : ['ssc_chsl', 'ssc_cgl', 'ssc_mts', 'rrb_ntpc_ug'];
    const quietHoursEnabled = Boolean(b.quietHoursEnabled);
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO user_live_notification_prefs (actor_id, enabled, priority_exams_json, quiet_hours_enabled, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(actor_id) DO UPDATE SET
         enabled = excluded.enabled,
         priority_exams_json = excluded.priority_exams_json,
         quiet_hours_enabled = excluded.quiet_hours_enabled,
         updated_at = excluded.updated_at`
    ).run(actor.actorId, enabled ? 1 : 0, JSON.stringify(priorityExams), quietHoursEnabled ? 1 : 0, nowIso);

    res.json({ ok: true, preferences: { enabled, priorityExams, quietHoursEnabled } });
  });

  // Get single course with subjects -> isolated teachers -> lectures, syllabus, progress & quiz stats
  app.get('/api/batches/:id', (req, res) => {
    const actor = resolveAiActor(req);
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT * FROM batches WHERE id = ? AND published = 1').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const teacherRows = db
      .prepare('SELECT * FROM batch_teacher_playlists WHERE batch_id = ? AND COALESCE(published, 1) = 1 ORDER BY subject ASC, created_at ASC')
      .all(id) as Array<Record<string, unknown>>;

    const classRows = db
      .prepare('SELECT * FROM batch_classes WHERE batch_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(id) as Array<Record<string, unknown>>;

    const progressRows = db
      .prepare('SELECT class_id, completed, last_watched_at FROM batch_user_class_progress WHERE batch_id = ? AND actor_id = ? ORDER BY last_watched_at DESC')
      .all(id, actor.actorId) as Array<{ class_id: string; completed: number; last_watched_at: string }>;

    const completedMap = new Map<string, boolean>();
    for (const p of progressRows) completedMap.set(p.class_id, p.completed === 1);
    const lastWatchedClassId = progressRows[0]?.class_id || null;

    const quizRows = db
      .prepare('SELECT class_id, MAX(score) AS best_score FROM batch_lecture_quiz_attempts WHERE batch_id = ? AND actor_id = ? GROUP BY class_id')
      .all(id, actor.actorId) as Array<{ class_id: string; best_score: number }>;
    const quizBestMap = new Map<string, number>();
    for (const q of quizRows) quizBestMap.set(q.class_id, Number(q.best_score));

    const classes: BatchClassItem[] = classRows.map((c) => {
      const cid = String(c.id);
      return mapBatchClassRow(c, {
        completed: completedMap.get(cid) === true,
        quizBestScore: quizBestMap.has(cid) ? quizBestMap.get(cid)! : null,
      });
    });

    const classesByTeacher = new Map<string, BatchClassItem[]>();
    for (const cls of classes) {
      const tid = cls.teacherPlaylistId || 'default';
      if (!classesByTeacher.has(tid)) classesByTeacher.set(tid, []);
      classesByTeacher.get(tid)!.push(cls);
    }

    const teachers: BatchTeacherPlaylist[] = teacherRows.map((tr) => {
      const tid = String(tr.id);
      return mapTeacherPlaylistRow(tr, classesByTeacher.get(tid) || []);
    });

    const syllabusRows = db
      .prepare('SELECT * FROM batch_syllabus_topics WHERE batch_id = ? ORDER BY subject ASC, sort_order ASC')
      .all(id) as Array<Record<string, unknown>>;

    const topicProgRows = db
      .prepare('SELECT topic_id, completed FROM batch_user_syllabus_progress WHERE batch_id = ? AND actor_id = ?')
      .all(id, actor.actorId) as Array<{ topic_id: string; completed: number }>;
    const topicDoneMap = new Map<string, boolean>();
    for (const tp of topicProgRows) topicDoneMap.set(tp.topic_id, tp.completed === 1);

    const syllabusTopics: BatchSyllabusTopic[] = syllabusRows.map((s) => ({
      id: String(s.id),
      batchId: String(s.batch_id),
      subject: String(s.subject),
      chapterName: String(s.chapter_name),
      topicTitle: String(s.topic_title),
      notesPdfId: s.notes_pdf_id ? String(s.notes_pdf_id) : null,
      notesPdfTitle: s.notes_pdf_title ? String(s.notes_pdf_title) : null,
      sortOrder: Number(s.sort_order) || 1,
      completed: topicDoneMap.get(String(s.id)) === true,
    }));

    const completedClassesCount = classes.filter((c) => c.completed).length;

    res.json({
      batch: mapBatchRow(row, {
        enrolled: true,
        enrollmentSource: 'free',
        classCount: classes.length,
        teacherCount: teachers.length,
        completedClassesCount,
        lastWatchedClassId,
        teachers,
        syllabusTopics,
        classes,
      }),
    });
  });

  // Free Enrollment (instant open access)
  app.post('/api/batches/:id/enroll', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const id = String(req.params.id || '').trim();
    const row = db.prepare('SELECT id FROM batches WHERE id = ? AND published = 1').get(id);
    if (!row) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const expires = new Date(Date.now() + 3650 * 86400_000).toISOString();
    if (actor.userId) {
      const enrId = `enr_${id}_${actor.userId.slice(0, 12)}`;
      db.prepare(
        `INSERT INTO batch_enrollments (id, batch_id, user_id, source, amount_paise, status, expires_at, created_at)
         VALUES (?, ?, ?, 'free', 0, 'active', ?, ?)
         ON CONFLICT(batch_id, user_id) DO UPDATE SET status = 'active', expires_at = excluded.expires_at`
      ).run(enrId, id, actor.userId, expires, new Date().toISOString());
    }
    res.json({ ok: true, enrolled: true, isFree: true, expiresAt: expires });
  });

  // Mark lecture watched / completed
  app.post('/api/batches/:id/classes/:classId/progress', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const batchId = String(req.params.id || '').trim();
    const classId = String(req.params.classId || '').trim();
    const completed = req.body?.completed !== false ? 1 : 0;
    const nowIso = new Date().toISOString();
    const progId = `prog_${crypto.createHash('sha1').update(`${actor.actorId}:${classId}`).digest('hex').slice(0, 16)}`;

    db.prepare(
      `INSERT INTO batch_user_class_progress (id, actor_id, batch_id, class_id, completed, last_watched_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(actor_id, class_id) DO UPDATE SET
         completed = CASE WHEN excluded.completed = 1 THEN 1 ELSE batch_user_class_progress.completed END,
         last_watched_at = excluded.last_watched_at`
    ).run(progId, actor.actorId, batchId, classId, completed, nowIso);

    res.json({ ok: true, classId, completed: completed === 1 });
  });

  // Toggle syllabus topic completion
  app.post('/api/batches/:id/syllabus/:topicId/toggle', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const batchId = String(req.params.id || '').trim();
    const topicId = String(req.params.topicId || '').trim();
    const completed = req.body?.completed === false ? 0 : 1;
    const nowIso = new Date().toISOString();
    const rowId = `topprog_${crypto.createHash('sha1').update(`${actor.actorId}:${topicId}`).digest('hex').slice(0, 16)}`;

    db.prepare(
      `INSERT INTO batch_user_syllabus_progress (id, actor_id, batch_id, topic_id, completed, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(actor_id, topic_id) DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at`
    ).run(rowId, actor.actorId, batchId, topicId, completed, nowIso);

    res.json({ ok: true, topicId, completed: completed === 1 });
  });

  // 35-Question Post-Lecture Practice Mock Generator & Attempt History
  app.get('/api/batches/:id/classes/:classId/quiz', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const batchId = String(req.params.id || '').trim();
    const classId = String(req.params.classId || '').trim();

    const batchRow = db.prepare('SELECT exam_slug FROM batches WHERE id = ?').get(batchId) as { exam_slug?: string } | undefined;
    const clsRow = db.prepare('SELECT * FROM batch_classes WHERE id = ? AND batch_id = ?').get(classId, batchId) as
      | Record<string, unknown>
      | undefined;
    if (!clsRow) {
      res.status(404).json({ error: 'Lecture not found.' });
      return;
    }

    const subject = String(clsRow.subject || 'General Awareness');
    const topicTag = String(clsRow.topic_tag || clsRow.title || 'Practice');
    const questions = build35QuestionTopicQuiz(db, subject, topicTag, String(batchRow?.exam_slug || ''));

    const histRows = db
      .prepare(
        `SELECT class_id, score, total_questions, correct_count, incorrect_count, accuracy, created_at
         FROM batch_lecture_quiz_attempts
         WHERE actor_id = ? AND class_id = ?
         ORDER BY created_at DESC LIMIT 8`
      )
      .all(actor.actorId, classId) as Array<Record<string, unknown>>;

    const attemptHistory: BatchLectureQuizAttemptSummary[] = histRows.map((h) => ({
      classId: String(h.class_id),
      score: Number(h.score),
      totalQuestions: Number(h.total_questions),
      correctCount: Number(h.correct_count),
      incorrectCount: Number(h.incorrect_count),
      accuracy: Number(h.accuracy),
      attemptedAt: String(h.created_at),
    }));

    res.json({
      classId,
      subject,
      topicTag,
      totalQuestions: questions.length,
      questions,
      attemptHistory,
    });
  });

  app.post('/api/batches/:id/classes/:classId/quiz/submit', requireStudent, (req, res) => {
    const actor = resolveAiActor(req);
    const batchId = String(req.params.id || '').trim();
    const classId = String(req.params.classId || '').trim();
    const clsRow = db.prepare('SELECT * FROM batch_classes WHERE id = ? AND batch_id = ?').get(classId, batchId) as
      | Record<string, unknown>
      | undefined;
    if (!clsRow) {
      res.status(404).json({ error: 'Lecture not found.' });
      return;
    }

    const submitted = Array.isArray(req.body?.answers)
      ? (req.body.answers as Array<{ questionId: string; selectedIndex: number }>)
      : [];

    let correctCount = 0;
    let incorrectCount = 0;
    const totalQuestions = Math.max(1, submitted.length || 35);

    const lookupStmt = db.prepare('SELECT correct_index FROM questions WHERE id = ?');
    for (const ans of submitted) {
      const qRow = lookupStmt.get(String(ans.questionId || '')) as { correct_index?: number } | undefined;
      if (qRow && typeof ans.selectedIndex === 'number' && ans.selectedIndex >= 0) {
        if (ans.selectedIndex === Number(qRow.correct_index)) correctCount++;
        else incorrectCount++;
      }
    }

    const attempted = correctCount + incorrectCount;
    const accuracy = attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;
    const nowIso = new Date().toISOString();
    const attemptId = `lq_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

    db.prepare(
      `INSERT INTO batch_lecture_quiz_attempts (
        id, actor_id, batch_id, class_id, subject, topic_tag, score, total_questions,
        correct_count, incorrect_count, accuracy, answers_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      attemptId,
      actor.actorId,
      batchId,
      classId,
      String(clsRow.subject || 'General'),
      String(clsRow.topic_tag || clsRow.title || 'Practice'),
      correctCount,
      totalQuestions,
      correctCount,
      incorrectCount,
      accuracy,
      JSON.stringify(submitted),
      nowIso
    );

    // Mark lecture completed if user finishes the quiz
    const progId = `prog_${crypto.createHash('sha1').update(`${actor.actorId}:${classId}`).digest('hex').slice(0, 16)}`;
    db.prepare(
      `INSERT INTO batch_user_class_progress (id, actor_id, batch_id, class_id, completed, last_watched_at)
       VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT(actor_id, class_id) DO UPDATE SET completed = 1, last_watched_at = excluded.last_watched_at`
    ).run(progId, actor.actorId, batchId, classId, nowIso);

    res.json({
      ok: true,
      result: {
        classId,
        score: correctCount,
        totalQuestions,
        correctCount,
        incorrectCount,
        accuracy,
        attemptedAt: nowIso,
      },
    });
  });

  // ===================== ADMIN BATCHES, TEACHERS/PLAYLISTS, LIVE STREAMS & VALIDATOR =====================
  app.get('/api/admin/batches', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT b.*,
           (SELECT COUNT(*) FROM batch_classes c WHERE c.batch_id = b.id) AS class_count,
           (SELECT COUNT(*) FROM batch_teacher_playlists t WHERE t.batch_id = b.id) AS teacher_count
         FROM batches b ORDER BY CASE b.exam_group WHEN 'ssc' THEN 1 WHEN 'railway' THEN 2 ELSE 3 END, b.created_at ASC`
      )
      .all() as Array<Record<string, unknown>>;

    const teachersAll = db
      .prepare('SELECT * FROM batch_teacher_playlists ORDER BY subject ASC, created_at ASC')
      .all() as Array<Record<string, unknown>>;
    const classesAll = db
      .prepare('SELECT * FROM batch_classes ORDER BY sort_order ASC, created_at ASC')
      .all() as Array<Record<string, unknown>>;
    const liveStreams = db.prepare('SELECT * FROM batch_live_classes ORDER BY scheduled_at DESC LIMIT 30').all() as Array<Record<string, unknown>>;

    const byBatchClasses = new Map<string, BatchClassItem[]>();
    for (const c of classesAll) {
      const bid = String(c.batch_id);
      if (!byBatchClasses.has(bid)) byBatchClasses.set(bid, []);
      byBatchClasses.get(bid)!.push(mapBatchClassRow(c));
    }

    const byBatchTeachers = new Map<string, BatchTeacherPlaylist[]>();
    for (const t of teachersAll) {
      const bid = String(t.batch_id);
      if (!byBatchTeachers.has(bid)) byBatchTeachers.set(bid, []);
      byBatchTeachers.get(bid)!.push(mapTeacherPlaylistRow(t));
    }

    res.json({
      batches: rows.map((r) => ({
        ...mapBatchRow(r, {
          enrolled: true,
          classCount: Number(r.class_count) || 0,
          teacherCount: Number(r.teacher_count) || 0,
          teachers: byBatchTeachers.get(String(r.id)) || [],
          classes: byBatchClasses.get(String(r.id)) || [],
        }),
      })),
      liveStreams: liveStreams.map((s) => ({
        id: String(s.id),
        videoId: String(s.video_id),
        examSlug: String(s.exam_slug),
        examName: String(s.exam_name),
        subject: String(s.subject),
        teacherName: String(s.teacher_name),
        channelName: String(s.channel_name),
        title: String(s.title),
        streamUrl: String(s.stream_url),
        status: s.status,
        scheduledAt: String(s.scheduled_at),
        sourceVerified: Number(s.source_verified) === 1,
      })),
    });
  });

  app.post('/api/admin/batches', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const title = typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : '';
    if (!title) {
      res.status(400).json({ error: 'Course title is required.' });
      return;
    }
    const id = `batch_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const examFocus = typeof body?.examFocus === 'string' && body.examFocus.trim() ? body.examFocus.trim().slice(0, 100) : 'SSC & Railway';
    const examGroup: BatchExamGroup =
      body?.examGroup === 'railway' || body?.examGroup === 'other' ? body.examGroup : 'ssc';
    const examSlug =
      typeof body?.examSlug === 'string' && body.examSlug.trim()
        ? body.examSlug.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_')
        : title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28);
    const subjects = Array.isArray(body?.subjects) ? body.subjects.map(String) : ['Mathematics', 'Reasoning', 'General Awareness'];
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : '';
    const coverImageUrl = sanitizeCoverUrl(body?.coverImageUrl, '/media/covers/batch_foundation.jpg');
    const instructorName = typeof body?.instructorName === 'string' && body.instructorName.trim() ? body.instructorName.trim().slice(0, 80) : 'Multi-Teacher Open Faculty';
    const language = typeof body?.language === 'string' && body.language.trim() ? body.language.trim().slice(0, 40) : 'Bilingual (EN + HI)';
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO batches (
        id, title, exam_focus, exam_group, exam_slug, subjects_json, description, cover_image_url,
        instructor_name, language, is_free, price_inr, validity_days, start_date, end_date, published, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 3650, '2026-11-01', '2030-12-31', 1, ?, ?)`
    ).run(
      id,
      title,
      examFocus,
      examGroup,
      examSlug,
      JSON.stringify(subjects),
      description,
      coverImageUrl,
      instructorName,
      language,
      nowIso,
      nowIso
    );

    const created = db.prepare('SELECT * FROM batches WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ batch: mapBatchRow(created, { enrolled: true, classCount: 0, teachers: [], classes: [] }) });
  });

  app.put('/api/admin/batches/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM batches WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const title = typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : String(existing.title);
    const examFocus = typeof body?.examFocus === 'string' && body.examFocus.trim() ? body.examFocus.trim().slice(0, 100) : String(existing.exam_focus);
    const examGroup: BatchExamGroup =
      body?.examGroup === 'railway' || body?.examGroup === 'other' || body?.examGroup === 'ssc'
        ? body.examGroup
        : ((existing.exam_group as BatchExamGroup) || 'ssc');
    const subjectsJson = Array.isArray(body?.subjects)
      ? JSON.stringify(body.subjects.map((s) => String(s).trim()).filter(Boolean).slice(0, 12))
      : String(existing.subjects_json || '[]');
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 500) : String(existing.description || '');
    const coverImageUrl = body?.coverImageUrl
      ? sanitizeCoverUrl(body.coverImageUrl, String(existing.cover_image_url || '/media/covers/batch_foundation.jpg'))
      : String(existing.cover_image_url || '/media/covers/batch_foundation.jpg');
    const language = typeof body?.language === 'string' && body.language.trim() ? body.language.trim().slice(0, 40) : String(existing.language || 'Bilingual (EN + HI)');
    const published = typeof body?.published === 'boolean' ? body.published : Number(existing.published) === 1;

    db.prepare(
      `UPDATE batches
       SET title = ?, exam_focus = ?, exam_group = ?, subjects_json = ?, description = ?,
           cover_image_url = ?, language = ?, is_free = 1, price_inr = 0, published = ?, updated_at = ?
       WHERE id = ?`
    ).run(title, examFocus, examGroup, subjectsJson, description, coverImageUrl, language, published ? 1 : 0, new Date().toISOString(), id);

    const updated = db.prepare('SELECT * FROM batches WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ batch: mapBatchRow(updated, { enrolled: true }) });
  });

  app.delete('/api/admin/batches/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    db.prepare('DELETE FROM batch_teacher_playlists WHERE batch_id = ?').run(id);
    db.prepare('DELETE FROM batch_classes WHERE batch_id = ?').run(id);
    db.prepare('DELETE FROM batch_syllabus_topics WHERE batch_id = ?').run(id);
    db.prepare('DELETE FROM batch_enrollments WHERE batch_id = ?').run(id);
    db.prepare('DELETE FROM batches WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Upload Teacher Photo or Custom 70/30 Promotional Thumbnail
  app.post('/api/admin/batches/upload-media', requireAdmin, (req, res) => {
    const dataUrl = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!m) {
      res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP image.' });
      return;
    }
    const buf = Buffer.from(m[2], 'base64');
    if (buf.byteLength < 64 || buf.byteLength > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'Image file size must be under 3 MB.' });
      return;
    }
    const ext = m[1].includes('png') ? 'png' : m[1].includes('webp') ? 'webp' : 'jpg';
    const mediaDir = BATCH_UPLOADS_DIR;
    if (!fs.existsSync(mediaDir)) fs.mkdirSync(mediaDir, { recursive: true });
    const kind = req.body?.kind === 'teacher_photo' ? 'teacher' : 'thumb';
    const fileName = `${kind}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
    const absTarget = path.resolve(mediaDir, fileName);
    if (!absTarget.startsWith(mediaDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(absTarget, buf);
    res.status(201).json({ ok: true, url: `/uploads/batches/${fileName}` });
  });

  // Add Teacher Playlist inside a Course Subject
  app.post('/api/admin/batches/:id/teachers', requireAdmin, (req, res) => {
    const batchId = String(req.params.id || '').trim();
    const exists = db.prepare('SELECT id, title FROM batches WHERE id = ?').get(batchId) as
      | { id: string; title: string }
      | undefined;
    if (!exists) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const b = (req.body || {}) as Record<string, unknown>;
    const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim().slice(0, 60) : 'Mathematics';
    const teacherName = typeof b.teacherName === 'string' && b.teacherName.trim() ? b.teacherName.trim().slice(0, 80) : '';
    const youtubeChannelName = typeof b.youtubeChannelName === 'string' && b.youtubeChannelName.trim() ? b.youtubeChannelName.trim().slice(0, 100) : '';
    const youtubeChannelUrl = typeof b.youtubeChannelUrl === 'string' && b.youtubeChannelUrl.trim() ? b.youtubeChannelUrl.trim().slice(0, 240) : 'https://www.youtube.com/';
    const playlistTitle = typeof b.playlistTitle === 'string' && b.playlistTitle.trim() ? b.playlistTitle.trim().slice(0, 140) : '';
    const youtubePlaylistUrl = typeof b.youtubePlaylistUrl === 'string' ? b.youtubePlaylistUrl.trim().slice(0, 280) : '';
    const plIdMatch = /[?&]list=([A-Za-z0-9_-]+)/.exec(youtubePlaylistUrl);
    const youtubePlaylistId = (typeof b.youtubePlaylistId === 'string' && b.youtubePlaylistId.trim()) || (plIdMatch ? plIdMatch[1] : '');

    if (!teacherName || !playlistTitle) {
      res.status(400).json({ error: 'Teacher name and playlist title are required.' });
      return;
    }

    const batchMode: BatchTeacherMode =
      b.batchMode === 'Complete Batch' || b.batchMode === 'Revision' || b.batchMode === 'Practice' ? b.batchMode : 'Foundation';
    const completionStatus: BatchCompletionStatus =
      b.completionStatus === 'Completed' || b.completionStatus === 'In Progress' ? b.completionStatus : 'Ongoing';
    const language = typeof b.language === 'string' && b.language.trim() ? b.language.trim() : 'Bilingual (EN + HI)';
    const accentColor =
      typeof b.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accentColor.trim())
        ? b.accentColor.trim()
        : '#1D4ED8';
    const teacherPhotoUrl =
      typeof b.teacherPhotoUrl === 'string' && b.teacherPhotoUrl.trim() ? b.teacherPhotoUrl.trim().slice(0, 320) : null;
    const playlistThumbnailUrl =
      typeof b.playlistThumbnailUrl === 'string' && b.playlistThumbnailUrl.trim()
        ? b.playlistThumbnailUrl.trim().slice(0, 320)
        : null;
    const courseName =
      typeof b.courseName === 'string' && b.courseName.trim() ? b.courseName.trim().slice(0, 120) : exists.title;
    const lectureCount = Math.max(0, Math.min(500, Math.round(Number(b.lectureCount) || 0)));
    const initials = teacherName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'ER';
    const id = `tp_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO batch_teacher_playlists (
        id, batch_id, subject, teacher_name, youtube_channel_name, youtube_channel_url,
        playlist_title, youtube_playlist_id, youtube_playlist_url, batch_mode, language,
        lecture_count, completion_status, credit_educator_pct, credit_platform_pct,
        channel_initials, accent_color, teacher_photo_url, playlist_thumbnail_url, course_name, published,
        source_verified, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 70, 30, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
    ).run(
      id,
      batchId,
      subject,
      teacherName,
      youtubeChannelName || teacherName,
      youtubeChannelUrl,
      playlistTitle,
      youtubePlaylistId,
      youtubePlaylistUrl || (youtubePlaylistId ? `https://www.youtube.com/playlist?list=${youtubePlaylistId}` : youtubeChannelUrl),
      batchMode,
      language,
      lectureCount,
      completionStatus,
      initials,
      accentColor,
      teacherPhotoUrl,
      playlistThumbnailUrl,
      courseName,
      nowIso,
      nowIso
    );

    const row = db.prepare('SELECT * FROM batch_teacher_playlists WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ ok: true, teacher: mapTeacherPlaylistRow(row, []) });
  });

  // Update Teacher Playlist details, photo & 70/30 thumbnail
  app.put('/api/admin/batches/:batchId/teachers/:teacherId', requireAdmin, (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    const teacherId = String(req.params.teacherId || '').trim();
    const cur = db
      .prepare('SELECT * FROM batch_teacher_playlists WHERE id = ? AND batch_id = ?')
      .get(teacherId, batchId) as Record<string, unknown> | undefined;
    if (!cur) {
      res.status(404).json({ error: 'Educator playlist not found.' });
      return;
    }

    const b = (req.body || {}) as Record<string, unknown>;
    const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim().slice(0, 60) : String(cur.subject);
    const teacherName = typeof b.teacherName === 'string' && b.teacherName.trim() ? b.teacherName.trim().slice(0, 80) : String(cur.teacher_name);
    const youtubeChannelName =
      typeof b.youtubeChannelName === 'string' && b.youtubeChannelName.trim()
        ? b.youtubeChannelName.trim().slice(0, 100)
        : String(cur.youtube_channel_name);
    const youtubeChannelUrl =
      typeof b.youtubeChannelUrl === 'string' && b.youtubeChannelUrl.trim()
        ? b.youtubeChannelUrl.trim().slice(0, 240)
        : String(cur.youtube_channel_url);
    const playlistTitle =
      typeof b.playlistTitle === 'string' && b.playlistTitle.trim()
        ? b.playlistTitle.trim().slice(0, 140)
        : String(cur.playlist_title);
    const youtubePlaylistUrl =
      typeof b.youtubePlaylistUrl === 'string' ? b.youtubePlaylistUrl.trim().slice(0, 280) : String(cur.youtube_playlist_url || '');
    const plIdMatch = /[?&]list=([A-Za-z0-9_-]+)/.exec(youtubePlaylistUrl);
    const youtubePlaylistId =
      typeof b.youtubePlaylistId === 'string' && b.youtubePlaylistId.trim()
        ? b.youtubePlaylistId.trim()
        : plIdMatch
        ? plIdMatch[1]
        : String(cur.youtube_playlist_id || '');
    const batchMode: BatchTeacherMode =
      b.batchMode === 'Complete Batch' || b.batchMode === 'Revision' || b.batchMode === 'Practice' || b.batchMode === 'Foundation'
        ? b.batchMode
        : ((cur.batch_mode as BatchTeacherMode) || 'Foundation');
    const completionStatus: BatchCompletionStatus =
      b.completionStatus === 'Completed' || b.completionStatus === 'In Progress' || b.completionStatus === 'Ongoing'
        ? b.completionStatus
        : ((cur.completion_status as BatchCompletionStatus) || 'Ongoing');
    const language = typeof b.language === 'string' && b.language.trim() ? b.language.trim() : String(cur.language || 'Bilingual (EN + HI)');
    const accentColor =
      typeof b.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.accentColor.trim())
        ? b.accentColor.trim()
        : String(cur.accent_color || '#1D4ED8');
    const teacherPhotoUrl =
      b.teacherPhotoUrl === null
        ? null
        : typeof b.teacherPhotoUrl === 'string'
        ? b.teacherPhotoUrl.trim().slice(0, 320) || null
        : cur.teacher_photo_url
        ? String(cur.teacher_photo_url)
        : null;
    const playlistThumbnailUrl =
      b.playlistThumbnailUrl === null
        ? null
        : typeof b.playlistThumbnailUrl === 'string'
        ? b.playlistThumbnailUrl.trim().slice(0, 320) || null
        : cur.playlist_thumbnail_url
        ? String(cur.playlist_thumbnail_url)
        : null;
    const courseName =
      b.courseName === null
        ? null
        : typeof b.courseName === 'string'
        ? b.courseName.trim().slice(0, 120) || null
        : cur.course_name
        ? String(cur.course_name)
        : null;
    const published = typeof b.published === 'boolean' ? (b.published ? 1 : 0) : Number(cur.published ?? 1);
    const lectureCount =
      b.lectureCount !== undefined
        ? Math.max(0, Math.min(500, Math.round(Number(b.lectureCount) || 0)))
        : Number(cur.lecture_count || 0);

    db.prepare(
      `UPDATE batch_teacher_playlists
       SET subject = ?, teacher_name = ?, youtube_channel_name = ?, youtube_channel_url = ?,
           playlist_title = ?, youtube_playlist_id = ?, youtube_playlist_url = ?, batch_mode = ?,
           language = ?, lecture_count = ?, completion_status = ?, accent_color = ?,
           teacher_photo_url = ?, playlist_thumbnail_url = ?, course_name = ?, published = ?, updated_at = ?
       WHERE id = ? AND batch_id = ?`
    ).run(
      subject,
      teacherName,
      youtubeChannelName,
      youtubeChannelUrl,
      playlistTitle,
      youtubePlaylistId,
      youtubePlaylistUrl,
      batchMode,
      language,
      lectureCount,
      completionStatus,
      accentColor,
      teacherPhotoUrl,
      playlistThumbnailUrl,
      courseName,
      published,
      new Date().toISOString(),
      teacherId,
      batchId
    );

    const updated = db.prepare('SELECT * FROM batch_teacher_playlists WHERE id = ?').get(teacherId) as Record<string, unknown>;
    res.json({ ok: true, teacher: mapTeacherPlaylistRow(updated) });
  });

  app.delete('/api/admin/batches/:batchId/teachers/:teacherId', requireAdmin, (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    const teacherId = String(req.params.teacherId || '').trim();
    db.prepare('DELETE FROM batch_classes WHERE batch_id = ? AND teacher_playlist_id = ?').run(batchId, teacherId);
    db.prepare('DELETE FROM batch_teacher_playlists WHERE id = ? AND batch_id = ?').run(teacherId, batchId);
    res.json({ ok: true });
  });

  app.post('/api/admin/batches/:id/classes', requireAdmin, (req, res) => {
    const batchId = String(req.params.id || '').trim();
    const exists = db.prepare('SELECT id FROM batches WHERE id = ?').get(batchId);
    if (!exists) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const body = req.body as Record<string, unknown> | undefined;
    const teacherPlaylistId = typeof body?.teacherPlaylistId === 'string' && body.teacherPlaylistId.trim() ? body.teacherPlaylistId.trim() : null;
    const subject = typeof body?.subject === 'string' && body.subject.trim() ? body.subject.trim().slice(0, 60) : 'Mathematics';
    const title = typeof body?.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 140) : '';
    if (!title) {
      res.status(400).json({ error: 'Lecture title is required.' });
      return;
    }
    const instructorName = typeof body?.instructorName === 'string' && body.instructorName.trim() ? body.instructorName.trim().slice(0, 80) : 'ExamRatio Faculty';
    const channelName = typeof body?.channelName === 'string' && body.channelName.trim() ? body.channelName.trim().slice(0, 100) : null;
    const videoUrl = typeof body?.videoUrl === 'string' ? body.videoUrl.trim().slice(0, 300) : '';
    const youtubeVideoId = extractYoutubeVideoId(videoUrl);
    const topicTag = typeof body?.topicTag === 'string' && body.topicTag.trim() ? body.topicTag.trim().slice(0, 100) : title;
    const notesPdfId = typeof body?.notesPdfId === 'string' && body.notesPdfId.trim() ? body.notesPdfId.trim() : null;
    const notesTitle = typeof body?.notesTitle === 'string' && body.notesTitle.trim() ? body.notesTitle.trim().slice(0, 120) : null;
    const durationMinutes = Math.max(5, Math.min(360, Math.round(Number(body?.durationMinutes) || 45)));

    const maxOrder = db
      .prepare('SELECT MAX(sort_order) AS m FROM batch_classes WHERE batch_id = ?')
      .get(batchId) as { m: number | null };
    const clsId = `cls_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO batch_classes (
        id, batch_id, teacher_playlist_id, subject, title, instructor_name, channel_name,
        video_url, youtube_video_id, topic_tag, notes_pdf_id, notes_title,
        duration_minutes, sort_order, is_free_preview, availability_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'available', ?)`
    ).run(
      clsId,
      batchId,
      teacherPlaylistId,
      subject,
      title,
      instructorName,
      channelName,
      videoUrl,
      youtubeVideoId,
      topicTag,
      notesPdfId,
      notesTitle,
      durationMinutes,
      Number(maxOrder?.m || 0) + 1,
      nowIso
    );

    if (teacherPlaylistId) {
      db.prepare(
        'UPDATE batch_teacher_playlists SET lecture_count = (SELECT COUNT(*) FROM batch_classes WHERE teacher_playlist_id = ?), updated_at = ? WHERE id = ?'
      ).run(teacherPlaylistId, nowIso, teacherPlaylistId);
    }

    const created = db.prepare('SELECT * FROM batch_classes WHERE id = ?').get(clsId) as Record<string, unknown>;
    res.status(201).json({ batchClass: mapBatchClassRow(created) });
  });

  app.delete('/api/admin/batches/:batchId/classes/:classId', requireAdmin, (req, res) => {
    const classId = String(req.params.classId || '');
    const batchId = String(req.params.batchId || '');
    const row = db.prepare('SELECT teacher_playlist_id FROM batch_classes WHERE id = ?').get(classId) as
      | { teacher_playlist_id?: string | null }
      | undefined;
    db.prepare('DELETE FROM batch_classes WHERE id = ? AND batch_id = ?').run(classId, batchId);
    if (row?.teacher_playlist_id) {
      db.prepare(
        'UPDATE batch_teacher_playlists SET lecture_count = (SELECT COUNT(*) FROM batch_classes WHERE teacher_playlist_id = ?), updated_at = ? WHERE id = ?'
      ).run(row.teacher_playlist_id, new Date().toISOString(), row.teacher_playlist_id);
    }
    res.json({ ok: true });
  });

  // Admin: Verified Live Stream Management (prevents duplicate video_id entries)
  app.post('/api/admin/batches/live-classes', requireAdmin, (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const streamUrl = typeof b.streamUrl === 'string' ? b.streamUrl.trim() : '';
    const videoId = extractYoutubeVideoId(streamUrl) || (typeof b.videoId === 'string' ? b.videoId.trim() : '');
    const examSlug = typeof b.examSlug === 'string' && b.examSlug.trim() ? b.examSlug.trim() : 'ssc_cgl';
    const examName = typeof b.examName === 'string' && b.examName.trim() ? b.examName.trim() : 'SSC CGL';
    const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : 'Mathematics';
    const teacherName = typeof b.teacherName === 'string' && b.teacherName.trim() ? b.teacherName.trim() : '';
    const channelName = typeof b.channelName === 'string' && b.channelName.trim() ? b.channelName.trim() : teacherName;
    const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim() : '';

    if (!videoId || !teacherName || !title) {
      res.status(400).json({ error: 'Valid YouTube Live URL/Video ID, teacher name, and stream title are required.' });
      return;
    }

    const id = `live_${videoId}`;
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO batch_live_classes (
        id, video_id, exam_slug, exam_name, subject, teacher_name, channel_name,
        title, stream_url, status, scheduled_at, source_verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(video_id) DO UPDATE SET
        title = excluded.title,
        status = excluded.status,
        scheduled_at = excluded.scheduled_at,
        source_verified = 1`
    ).run(
      id,
      videoId,
      examSlug,
      examName,
      subject,
      teacherName,
      channelName,
      title,
      streamUrl || `https://www.youtube.com/watch?v=${videoId}`,
      b.status === 'upcoming' ? 'upcoming' : b.status === 'ended' ? 'ended' : 'live',
      nowIso,
      nowIso
    );

    res.status(201).json({ ok: true, id, videoId });
  });

  app.delete('/api/admin/batches/live-classes/:id', requireAdmin, (req, res) => {
    db.prepare('DELETE FROM batch_live_classes WHERE id = ?').run(String(req.params.id || ''));
    res.json({ ok: true });
  });

  // Automated Playlist & Video Availability Validator (runs live oEmbed / YouTube API v3 verification)
  app.post('/api/admin/batches/validate-playlists', requireAdmin, async (req, res) => {
    const ytCfg = getEffectiveYoutubeConfig(db);
    const sampleClasses = db
      .prepare('SELECT id, video_url, youtube_video_id FROM batch_classes LIMIT 40')
      .all() as Array<{ id: string; video_url: string; youtube_video_id?: string | null }>;

    let checked = 0;
    let available = 0;
    let unavailable = 0;

    for (const cls of sampleClasses) {
      const vid = cls.youtube_video_id || extractYoutubeVideoId(cls.video_url);
      if (!vid) {
        unavailable++;
        db.prepare("UPDATE batch_classes SET availability_status = 'unavailable' WHERE id = ?").run(cls.id);
        continue;
      }
      checked++;
      try {
        const endpoint = ytCfg.configured && ytCfg.apiKey
          ? `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(ytCfg.apiKey)}`
          : `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&format=json`;
        const resp = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
        const ok = resp.ok;
        if (ok) {
          available++;
          db.prepare("UPDATE batch_classes SET availability_status = 'available' WHERE id = ?").run(cls.id);
        } else {
          unavailable++;
          db.prepare("UPDATE batch_classes SET availability_status = 'unavailable' WHERE id = ?").run(cls.id);
        }
      } catch {
        // Keep status unchanged on transient timeout
      }
    }

    recordAuditLog(db, {
      actor: 'admin',
      action: 'VALIDATE_BATCH_PLAYLISTS',
      targetType: 'batch_classes',
      targetId: 'validator',
      details: { checked, available, unavailable, youtubeApiUsed: ytCfg.configured },
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      checked,
      available,
      unavailable,
      youtubeApiUsed: ytCfg.configured,
      message: `Validated ${checked} lectures (${available} playable, ${unavailable} flagged unavailable).`,
    });
  });
}
