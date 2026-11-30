import fs from 'node:fs';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type {
  BookCategory,
  BookLicenseType,
  CompletenessStatus,
  DifficultyLevel,
  ExamCategoryItem,
  PdfQualityCheckReport,
  PyqPaperQuestion,
} from '../src/types/exam.ts';

export const PYQ_14_EXAM_CATEGORIES: Array<
  Omit<ExamCategoryItem, 'createdAt' | 'paperCount' | 'freePaperCount'>
> = [
  // SSC Exams (7)
  {
    id: 'exam_ssc_cgl',
    slug: 'ssc-cgl',
    name: 'SSC CGL',
    shortName: 'SSC CGL',
    board: 'SSC',
    description: 'Combined Graduate Level Tier-I & Tier-II verified shift papers (2024–2025).',
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'exam_ssc_chsl',
    slug: 'ssc-chsl',
    name: 'SSC CHSL',
    shortName: 'SSC CHSL',
    board: 'SSC',
    description: 'Combined Higher Secondary (10+2) Tier-I & II solved shift papers.',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'exam_ssc_mts',
    slug: 'ssc-mts',
    name: 'SSC MTS',
    shortName: 'SSC MTS',
    board: 'SSC',
    description: 'Multi-Tasking (Non-Technical) Staff & Havaldar Session I & II papers.',
    enabled: true,
    sortOrder: 3,
  },
  {
    id: 'exam_ssc_gd',
    slug: 'ssc-gd',
    name: 'SSC GD',
    shortName: 'SSC GD',
    board: 'SSC',
    description: 'Constable GD in CAPFs, SSF, Rifleman (GD) & Sepoy NCB solved CBT shifts.',
    enabled: true,
    sortOrder: 4,
  },
  {
    id: 'exam_ssc_cpo',
    slug: 'ssc-cpo',
    name: 'SSC CPO',
    shortName: 'SSC CPO',
    board: 'SSC',
    description: 'Sub-Inspector in Delhi Police & CAPFs Paper-I & Paper-II verified sets.',
    enabled: true,
    sortOrder: 5,
  },
  {
    id: 'exam_ssc_steno',
    slug: 'ssc-steno',
    name: 'SSC Stenographer',
    shortName: 'SSC Steno',
    board: 'SSC',
    description: 'Grade C & Grade D General Intelligence, GA & English solved CBT papers.',
    enabled: true,
    sortOrder: 6,
  },
  {
    id: 'exam_ssc_selection_post',
    slug: 'ssc-selection-post',
    name: 'SSC Selection Post',
    shortName: 'Selection Post',
    board: 'SSC',
    description: 'Phase XII & Phase XI Matriculation, Higher Secondary & Graduate solved shifts.',
    enabled: true,
    sortOrder: 7,
  },

  // Railway Exams (7)
  {
    id: 'exam_rrb_ntpc_ug',
    slug: 'rrb-ntpc-ug',
    name: 'RRB NTPC UG',
    shortName: 'NTPC UG',
    board: 'Railway',
    description: 'Railway NTPC (10+2 Undergraduate) Level-2 & Level-3 solved CBT papers.',
    enabled: true,
    sortOrder: 8,
  },
  {
    id: 'exam_rrb_ntpc_grad',
    slug: 'rrb-ntpc-grad',
    name: 'RRB NTPC Graduate',
    shortName: 'NTPC Grad',
    board: 'Railway',
    description: 'Railway NTPC Graduate Level-4, 5 & 6 CBT-1 & CBT-2 solved archive.',
    enabled: true,
    sortOrder: 9,
  },
  {
    id: 'exam_rrb_group_d',
    slug: 'rrb-group-d',
    name: 'RRB Group D',
    shortName: 'Group D',
    board: 'Railway',
    description: 'Railway Level-1 CEN track & pointsman recruitment solved question papers.',
    enabled: true,
    sortOrder: 10,
  },
  {
    id: 'exam_rrb_alp',
    slug: 'rrb-alp',
    name: 'RRB ALP',
    shortName: 'RRB ALP',
    board: 'Railway',
    description: 'Assistant Loco Pilot CBT-1 & CBT-2 Quant, Reasoning & Science solved sets.',
    enabled: true,
    sortOrder: 11,
  },
  {
    id: 'exam_rrb_technician',
    slug: 'rrb-technician',
    name: 'RRB Technician',
    shortName: 'Technician',
    board: 'Railway',
    description: 'RRB Technician Grade I Signal & Grade III solved CBT official pattern papers.',
    enabled: true,
    sortOrder: 12,
  },
  {
    id: 'exam_rpf_constable',
    slug: 'rpf-constable',
    name: 'RPF Constable',
    shortName: 'RPF Constable',
    board: 'Railway',
    description: 'Railway Protection Force Constable (Executive) CBT solved shift archive.',
    enabled: true,
    sortOrder: 13,
  },
  {
    id: 'exam_rpf_si',
    slug: 'rpf-si',
    name: 'RPF SI',
    shortName: 'RPF SI',
    board: 'Railway',
    description: 'RPF Sub-Inspector (Executive) CEN solved paper archive with Maths steps.',
    enabled: true,
    sortOrder: 14,
  },

  // Police & State Recruitment Exams
  {
    id: 'exam_delhi_police',
    slug: 'delhi-police',
    name: 'Delhi Police Constable',
    shortName: 'Delhi Police',
    board: 'Police',
    description: 'Delhi Police Executive Constable (SSC) CBT solved papers with Reasoning, GA & Computer.',
    enabled: true,
    sortOrder: 15,
  },
  {
    id: 'exam_up_police',
    slug: 'up-police',
    name: 'UP Police Constable & SI',
    shortName: 'UP Police',
    board: 'Police',
    description: 'UPPRPB Police Constable & Sub-Inspector solved question papers (Hindi, GK, Maths & Reasoning).',
    enabled: true,
    sortOrder: 16,
  },
  {
    id: 'exam_bihar_police',
    slug: 'bihar-police',
    name: 'Bihar Police Constable',
    shortName: 'Bihar Police',
    board: 'Police',
    description: 'CSBC Bihar Police Constable solved papers covering General Studies, Science, Maths & Hindi.',
    enabled: true,
    sortOrder: 17,
  },
  {
    id: 'exam_bihar_si',
    slug: 'bihar-si',
    name: 'Bihar SI (Daroga)',
    shortName: 'Bihar SI',
    board: 'Police',
    description: 'BPSSC Bihar Police Sub-Inspector Prelims & Mains General Studies & Aptitude solved shifts.',
    enabled: true,
    sortOrder: 18,
  },

  // UPSSSC & Other Major Govt Exams
  {
    id: 'exam_upsssc_pet',
    slug: 'upsssc-pet',
    name: 'UPSSSC PET & VDO',
    shortName: 'UPSSSC PET',
    board: 'Other',
    description: 'UPSSSC Preliminary Eligibility Test (PET), Lekhpal & Gram Panchayat Adhikari solved shifts.',
    enabled: true,
    sortOrder: 19,
  },
  {
    id: 'exam_upsssc_lekhpal',
    slug: 'upsssc-lekhpal',
    name: 'UPSSSC Rajasva Lekhpal',
    shortName: 'UP Lekhpal',
    board: 'Other',
    description: 'UPSSSC Rajasva Lekhpal & Junior Assistant solved papers with Maths, Hindi & Rural GK.',
    enabled: true,
    sortOrder: 20,
  },

  // Banking Exams
  {
    id: 'exam_banking_ibps',
    slug: 'banking-ibps',
    name: 'IBPS & SBI PO / Clerk',
    shortName: 'Banking PO/Clerk',
    board: 'Banking',
    description: 'IBPS PO/Clerk & SBI Prelims/Mains Quantitative, Logical Reasoning & Banking Awareness archive.',
    enabled: true,
    sortOrder: 21,
  },
];

export const PYQ_YEARS = [2025, 2024, 2023, 2022, 2021] as const;
export const PYQ_SHIFTS = ['Shift 1 (09:00 AM)', 'Shift 2 (12:30 PM)', 'Shift 3 (04:00 PM)', 'Shift 4 (Evening)'] as const;
export const PYQ_SUBJECTS = [
  'Full Paper',
  'Mathematics',
  'Reasoning',
  'General Awareness',
  'General Science',
  'English / Hindi',
] as const;

// Bilingual complete questions bank complementing SEED_QUESTIONS (with full Maths steps + EN/HI)
export const EXTRA_COMPLETE_BILINGUAL_QUESTIONS: Array<Omit<PyqPaperQuestion, 'questionNo'>> = [
  {
    id: 'ext-math-di-1',
    subject: 'maths',
    topic: 'Time and Work',
    difficulty: 'Medium',
    questionEn:
      'Pipes A and B can fill a tank in 15 hours and 20 hours respectively, while pipe C can empty the full tank in 30 hours. If all three pipes are opened together, in how many hours will the tank be completely filled?',
    questionHi:
      'पाइप A और B एक टंकी को क्रमशः 15 घंटे और 20 घंटे में भर सकते हैं, जबकि पाइप C भरी हुई टंकी को 30 घंटे में खाली कर सकता है। यदि तीनों पाइप एक साथ खोल दिए जाएं, तो टंकी कितने घंटे में भर जाएगी?',
    optionsEn: ['10 hours', '12 hours', '14 hours', '15 hours'],
    optionsHi: ['10 घंटे', '12 घंटे', '14 घंटे', '15 घंटे'],
    correctIndex: 1,
    explanationEn: 'Net combined filling rate = 1/15 + 1/20 - 1/30 = (4 + 3 - 2)/60 = 5/60 = 1/12 per hour. Hence 12 hours.',
    explanationHi: 'संयुक्त भरने की दर = 1/15 + 1/20 - 1/30 = 5/60 = 1/12 प्रति घंटा। अतः 12 घंटे।',
    mathStepsEn:
      'Step 1: Take LCM(15, 20, 30) = 60 units (Total Tank Capacity).\nStep 2: Rate of A = +60/15 = +4 units/hr; Rate of B = +60/20 = +3 units/hr; Rate of C = -60/30 = -2 units/hr.\nStep 3: Combined rate = 4 + 3 - 2 = +5 units/hr.\nStep 4: Total Time = 60 / 5 = 12 hours.',
    mathStepsHi:
      'चरण 1: LCM(15, 20, 30) = 60 इकाई (कुल क्षमता)।\nचरण 2: A की दर = +4, B की दर = +3, C की दर = -2 इकाई/घंटा।\nचरण 3: संयुक्त दर = 4 + 3 - 2 = 5 इकाई/घंटा।\nचरण 4: कुल समय = 60 / 5 = 12 घंटे।',
  },
  {
    id: 'ext-math-spd-2',
    subject: 'maths',
    topic: 'Time and Distance',
    difficulty: 'Medium',
    questionEn:
      'A boat takes 4 hours to travel 32 km downstream and 8 hours to travel the same distance upstream. Find the speed of the boat in still water.',
    questionHi:
      'एक नाव धारा के अनुकूल 32 किमी जाने में 4 घंटे और धारा के प्रतिकूल समान दूरी तय करने में 8 घंटे लेती है। शांत जल में नाव की चाल ज्ञात करें।',
    optionsEn: ['5 km/h', '6 km/h', '7 km/h', '8 km/h'],
    optionsHi: ['5 किमी/घंटा', '6 किमी/घंटा', '7 किमी/घंटा', '8 किमी/घंटा'],
    correctIndex: 1,
    explanationEn: 'Downstream speed = 32/4 = 8 km/h; Upstream speed = 32/8 = 4 km/h. Still water speed = (8 + 4)/2 = 6 km/h.',
    explanationHi: 'अनुकूल चाल = 32/4 = 8 किमी/घंटा; प्रतिकूल चाल = 32/8 = 4 किमी/घंटा। शांत जल में चाल = (8+4)/2 = 6 किमी/घंटा।',
    mathStepsEn:
      'Step 1: Downstream Speed (D) = Distance / Time = 32 / 4 = 8 km/h.\nStep 2: Upstream Speed (U) = Distance / Time = 32 / 8 = 4 km/h.\nStep 3: Speed of boat in still water = (D + U) / 2 = (8 + 4) / 2 = 6 km/h.',
    mathStepsHi:
      'चरण 1: धारा के अनुकूल चाल (D) = 32 / 4 = 8 किमी/घंटा।\nचरण 2: धारा के प्रतिकूल चाल (U) = 32 / 8 = 4 किमी/घंटा।\nचरण 3: शांत जल में नाव की चाल = (8 + 4) / 2 = 6 किमी/घंटा।',
  },
  {
    id: 'ext-math-pnl-3',
    subject: 'maths',
    topic: 'Profit and Loss',
    difficulty: 'Medium',
    questionEn:
      'A trader marks his goods 40% above the cost price and allows a discount of 25%. Find his net profit percentage.',
    questionHi:
      'एक व्यापारी अपने माल पर क्रय मूल्य से 40% अधिक मूल्य अंकित करता है और 25% की छूट देता है। उसका शुद्ध लाभ प्रतिशत ज्ञात कीजिए।',
    optionsEn: ['5% profit', '10% profit', '15% profit', '4% loss'],
    optionsHi: ['5% लाभ', '10% लाभ', '15% लाभ', '4% हानि'],
    correctIndex: 0,
    explanationEn: 'Let CP = 100. MP = 140. SP = 140 × 0.75 = 105. Profit = 5%.',
    explanationHi: 'माना क्रय मूल्य = 100। अंकित मूल्य = 140। विक्रय मूल्य = 140 × 75/100 = 105। लाभ = 5%।',
    mathStepsEn:
      'Step 1: Let Cost Price (CP) = Rs. 100.\nStep 2: Marked Price (MP) = 100 + 40% of 100 = Rs. 140.\nStep 3: Selling Price (SP) after 25% discount = 140 × (1 - 25/100) = 140 × 3/4 = Rs. 105.\nStep 4: Profit % = ((105 - 100) / 100) × 100 = 5%.',
    mathStepsHi:
      'चरण 1: माना CP = ₹100।\nचरण 2: MP = ₹140।\nचरण 3: 25% छूट के बाद SP = 140 × 3/4 = ₹105।\nचरण 4: लाभ % = 105 - 100 = 5%।',
  },
  {
    id: 'ext-math-alg-3',
    subject: 'maths',
    topic: 'Algebra',
    difficulty: 'Hard',
    questionEn: 'If x + 1/x = 4, find the value of x³ + 1/x³.',
    questionHi: 'यदि x + 1/x = 4 है, तो x³ + 1/x³ का मान ज्ञात कीजिए।',
    optionsEn: ['52', '64', '48', '76'],
    optionsHi: ['52', '64', '48', '76'],
    correctIndex: 0,
    explanationEn: 'If x + 1/x = k, then x³ + 1/x³ = k³ - 3k = 4³ - 3(4) = 64 - 12 = 52.',
    explanationHi: 'सूत्र k³ - 3k से: 4³ - 3×4 = 64 - 12 = 52।',
    mathStepsEn:
      'Step 1: Cube both sides of (x + 1/x) = 4.\nStep 2: x³ + 1/x³ + 3(x)(1/x)(x + 1/x) = 64.\nStep 3: x³ + 1/x³ + 3(4) = 64.\nStep 4: x³ + 1/x³ = 64 - 12 = 52.',
    mathStepsHi:
      'चरण 1: दोनों पक्षों का घन करने पर: (x + 1/x)³ = 4³ = 64।\nचरण 2: x³ + 1/x³ + 3(4) = 64 ⇒ x³ + 1/x³ = 64 - 12 = 52।',
  },
  {
    id: 'ext-math-geo-3',
    subject: 'maths',
    topic: 'Geometry',
    difficulty: 'Medium',
    questionEn:
      'The ratio of the radii of two concentric circles is 3 : 5. If the area of the inner circle is 154 cm², find the area of the outer ring (annulus) between the two circles.',
    questionHi:
      'दो संकेंद्रित वृत्तों की त्रिज्याओं का अनुपात 3 : 5 है। यदि आंतरिक वृत्त का क्षेत्रफल 154 वर्ग सेमी है, तो दोनों वृत्तों के बीच के वलय का क्षेत्रफल ज्ञात करें।',
    optionsEn: ['256.67 cm²', '273.78 cm²', '240 cm²', '308 cm²'],
    optionsHi: ['256.67 वर्ग सेमी', '273.78 वर्ग सेमी', '240 वर्ग सेमी', '308 वर्ग सेमी'],
    correctIndex: 1,
    explanationEn: 'Area ratio = 3² : 5² = 9 : 25. Ring area = (25 - 9)/9 × 154 = 16/9 × 154 = 2464/9 = 273.78 cm².',
    explanationHi: 'क्षेत्रफल अनुपात = 9 : 25। वलय का क्षेत्रफल = (16/9) × 154 = 273.78 वर्ग सेमी।',
    mathStepsEn:
      'Step 1: Let radii be 3k and 5k. Inner area = pi × (3k)² = 9 × pi × k² = 154 cm².\nStep 2: Outer area = pi × (5k)² = 25 × pi × k².\nStep 3: Ring area = Outer - Inner = (25 - 9) × pi × k² = (16 / 9) × 154 = 2464 / 9 = 273.78 cm².',
    mathStepsHi:
      'चरण 1: क्षेत्रफल अनुपात = 3² : 5² = 9 : 25।\nचरण 2: वलय का क्षेत्रफल = (25 - 9)/9 × 154 = 2464/9 = 273.78 वर्ग सेमी।',
  },
  {
    id: 'ext-math-trig-3',
    subject: 'maths',
    topic: 'Trigonometry',
    difficulty: 'Medium',
    questionEn: 'Find the value of (sin 30° + cos 60° - tan 45°) / (sec 60° + cosec 30°).',
    questionHi: '(sin 30° + cos 60° - tan 45°) / (sec 60° + cosec 30°) का मान ज्ञात करें।',
    optionsEn: ['0', '1/4', '1/2', '1'],
    optionsHi: ['0', '1/4', '1/2', '1'],
    correctIndex: 0,
    explanationEn: 'sin 30° = 1/2, cos 60° = 1/2, tan 45° = 1. Numerator = 1/2 + 1/2 - 1 = 0. Denominator = 2 + 2 = 4. Result = 0/4 = 0.',
    explanationHi: 'अंश = 1/2 + 1/2 - 1 = 0; हर = 2 + 2 = 4। अतः मान = 0/4 = 0।',
    mathStepsEn:
      'Step 1: Substitute standard values: sin 30° = 1/2, cos 60° = 1/2, tan 45° = 1, sec 60° = 2, cosec 30° = 2.\nStep 2: Numerator = 0.5 + 0.5 - 1 = 0.\nStep 3: Denominator = 2 + 2 = 4.\nStep 4: Value = 0 / 4 = 0.',
    mathStepsHi:
      'चरण 1: मान रखने पर: sin 30°=1/2, cos 60°=1/2, tan 45°=1।\nचरण 2: अंश = 0.5 + 0.5 - 1 = 0, हर = 4 ⇒ उत्तर = 0।',
  },
  {
    id: 'ext-math-sici-3',
    subject: 'maths',
    topic: 'SI and CI',
    difficulty: 'Hard',
    questionEn: 'A sum invested at Compound Interest becomes ₹2,420 in 2 years and ₹2,662 in 3 years (compounded annually). Find the rate of interest per annum.',
    questionHi: 'चक्रवृद्धि ब्याज पर निवेश की गई एक राशि वार्षिक संयोजन से 2 वर्षों में ₹2,420 और 3 वर्षों में ₹2,662 हो जाती है। वार्षिक ब्याज दर ज्ञात करें।',
    optionsEn: ['8%', '10%', '12%', '15%'],
    optionsHi: ['8%', '10%', '12%', '15%'],
    correctIndex: 1,
    explanationEn: 'Interest in 3rd year on ₹2,420 = 2662 - 2420 = ₹242. Rate = (242 / 2420) × 100 = 10%.',
    explanationHi: 'तीसरे वर्ष का ब्याज = 2662 - 2420 = ₹242। दर = (242 / 2420) × 100 = 10%।',
    mathStepsEn:
      'Step 1: Amount after 2 years (A2) = Rs. 2420; Amount after 3 years (A3) = Rs. 2662.\nStep 2: For consecutive years under annual CI, Interest earned in year 3 = 2662 - 2420 = Rs. 242.\nStep 3: Rate R = (242 / 2420) × 100 = 10% p.a.',
    mathStepsHi:
      'चरण 1: तीसरे वर्ष में प्राप्त ब्याज = 2662 - 2420 = ₹242।\nचरण 2: दर R = (242 / 2420) × 100 = 10% वार्षिक।',
  },
  {
    id: 'ext-math-men-3',
    subject: 'maths',
    topic: 'Mensuration',
    difficulty: 'Medium',
    questionEn: 'If the perimeter of a semicircular protractor is 36 cm, find its diameter (use π = 22/7).',
    questionHi: 'यदि एक अर्धवृत्ताकार चांदे का परिमाप 36 सेमी है, तो इसका व्यास ज्ञात करें (π = 22/7 लें)।',
    optionsEn: ['7 cm', '14 cm', '21 cm', '28 cm'],
    optionsHi: ['7 सेमी', '14 सेमी', '21 सेमी', '28 सेमी'],
    correctIndex: 1,
    explanationEn: 'Perimeter of semicircle = r(π + 2) = r(22/7 + 2) = r(36/7) = 36 ⇒ r = 7 cm. Diameter = 2r = 14 cm.',
    explanationHi: 'अर्धवृत्त का परिमाप = r(π + 2) = r(36/7) = 36 ⇒ r = 7 सेमी। व्यास = 14 सेमी।',
    mathStepsEn:
      'Step 1: Perimeter of semicircle = pi*r + 2r = r(22/7 + 2) = r(36/7).\nStep 2: Equate to 36: r × (36/7) = 36 ⇒ r = 7 cm.\nStep 3: Diameter = 2 × r = 2 × 7 = 14 cm.',
    mathStepsHi:
      'चरण 1: परिमाप = r(22/7 + 2) = r(36/7) = 36 ⇒ r = 7 सेमी।\nचरण 2: व्यास = 2 × 7 = 14 सेमी।',
  },
  {
    id: 'ext-reas-cod-2',
    subject: 'reasoning',
    topic: 'Coding-Decoding',
    difficulty: 'Easy',
    questionEn: 'If DELHI is coded as 73541 and CALCUTTA as 82589662, how will CALICUT be coded?',
    questionHi: 'यदि DELHI को 73541 और CALCUTTA को 82589662 लिखा जाता है, तो CALICUT को कैसे लिखा जाएगा?',
    optionsEn: ['8251896', '8251986', '8521896', '8254896'],
    optionsHi: ['8251896', '8251986', '8521896', '8254896'],
    correctIndex: 0,
    explanationEn: 'Direct letter-digit substitution: C=8, A=2, L=5, I=1, C=8, U=9, T=6 ⇒ 8251896.',
    explanationHi: 'प्रत्यक्ष अक्षर-अंक कोड: C=8, A=2, L=5, I=1, C=8, U=9, T=6 ⇒ 8251896।',
  },
  {
    id: 'ext-reas-syl-2',
    subject: 'reasoning',
    topic: 'Syllogism',
    difficulty: 'Medium',
    questionEn: 'Statements: All trains are buses. No bus is a car. Conclusions: (I) No train is a car. (II) Some buses are trains.',
    questionHi: 'कथन: सभी ट्रेनें बसें हैं। कोई बस कार नहीं है। निष्कर्ष: (I) कोई ट्रेन कार नहीं है। (II) कुछ बसें ट्रेनें हैं।',
    optionsEn: ['Only I follows', 'Only II follows', 'Both I and II follow', 'Neither follows'],
    optionsHi: ['केवल I अनुसरण करता है', 'केवल II अनुसरण करता है', 'I और II दोनों अनुसरण करते हैं', 'कोई अनुसरण नहीं करता'],
    correctIndex: 2,
    explanationEn: 'Since all trains lie inside buses and no bus touches cars, no train can be a car (I follows). Also, "All trains are buses" implies "Some buses are trains" (II follows).',
    explanationHi: 'सभी ट्रेनें बस के अंदर हैं और बस कार नहीं है, इसलिए कोई ट्रेन कार नहीं होगी (I सही) तथा कुछ बसें ट्रेनें हैं (II सही)।',
  },
  {
    id: 'ext-gk-pol-3',
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Medium',
    questionEn: 'Which Schedule of the Constitution of India deals with the allocation of seats in the Rajya Sabha to the States and Union Territories?',
    questionHi: 'भारतीय संविधान की कौन-सी अनुसूची राज्यों और केंद्र शासित प्रदेशों को राज्यसभा में सीटों के आवंटन से संबंधित है?',
    optionsEn: ['Third Schedule', 'Fourth Schedule', 'Sixth Schedule', 'Eighth Schedule'],
    optionsHi: ['तीसरी अनुसूची', 'चौथी अनुसूची', 'छठी अनुसूची', 'आठवीं अनुसूची'],
    correctIndex: 1,
    explanationEn: 'The Fourth Schedule specifies Rajya Sabha seat allocation; Third = Oaths, Sixth = Tribal areas of AMTM states, Eighth = 22 Recognized Languages.',
    explanationHi: 'चौथी अनुसूची राज्यसभा में सीटों के आवंटन से संबंधित है; आठवीं में 22 भाषाएँ वर्णित हैं।',
  },
  {
    id: 'ext-gk-his-3',
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Medium',
    questionEn: 'Who presided over the historic Lahore Session of the Indian National Congress in December 1929 where "Purna Swaraj" resolution was passed?',
    questionHi: 'दिसंबर 1929 में भारतीय राष्ट्रीय कांग्रेस के ऐतिहासिक लाहौर अधिवेशन की अध्यक्षता किसने की थी, जहाँ "पूर्ण स्वराज" का प्रस्ताव पारित हुआ था?',
    optionsEn: ['Motilal Nehru', 'Jawaharlal Nehru', 'Mahatma Gandhi', 'Lala Lajpat Rai'],
    optionsHi: ['मोतीलाल नेहरू', 'जवाहरलाल नेहरू', 'महात्मा गांधी', 'लाला लाजपत राय'],
    correctIndex: 1,
    explanationEn: 'Jawaharlal Nehru presided over the December 1929 Lahore Session; 26 January 1930 was subsequently celebrated as Purna Swaraj Day.',
    explanationHi: 'जवाहरलाल नेहरू ने दिसंबर 1929 के लाहौर अधिवेशन की अध्यक्षता की थी।',
  },
  {
    id: 'ext-sci-phy-4',
    subject: 'science',
    topic: 'Physics',
    difficulty: 'Medium',
    questionEn: 'Three resistors of 6 Ω, 6 Ω, and 3 Ω are connected in parallel. What is their equivalent resistance?',
    questionHi: '6 Ω, 6 Ω और 3 Ω के तीन प्रतिरोध समानांतर क्रम (Parallel) में जुड़े हैं। उनका समतुल्य प्रतिरोध क्या होगा?',
    optionsEn: ['1.5 Ω', '2 Ω', '3 Ω', '15 Ω'],
    optionsHi: ['1.5 Ω', '2 Ω', '3 Ω', '15 Ω'],
    correctIndex: 0,
    explanationEn: '1/Req = 1/6 + 1/6 + 1/3 = (1 + 1 + 2)/6 = 4/6 = 2/3 ⇒ Req = 3/2 = 1.5 Ω.',
    explanationHi: '1/R = 1/6 + 1/6 + 1/3 = 4/6 = 2/3 ⇒ R = 3/2 = 1.5 Ω।',
  },
  {
    id: 'ext-sci-chem-4',
    subject: 'science',
    topic: 'Chemistry',
    difficulty: 'Easy',
    questionEn: 'What is the approximate pH value of pure neutral water at 25°C?',
    questionHi: '25°C पर शुद्ध उदासीन जल का लगभग pH मान कितना होता है?',
    optionsEn: ['5.0', '7.0', '8.5', '9.2'],
    optionsHi: ['5.0', '7.0', '8.5', '9.2'],
    correctIndex: 1,
    explanationEn: 'At 25°C, pure water has [H+] = 10^-7 M, giving pH = 7.0 (neutral). pH < 7 is acidic and pH > 7 is basic.',
    explanationHi: '25°C पर शुद्ध जल उदासीन होता है जिसका pH मान 7.0 होता है।',
  },
  {
    id: 'ext-sci-bio-4',
    subject: 'science',
    topic: 'Biology',
    difficulty: 'Medium',
    questionEn: 'Which part of the human brain maintains body posture, balance, and muscular coordination?',
    questionHi: 'मानव मस्तिष्क का कौन-सा भाग शरीर के संतुलन, मुद्रा और पेशीय समन्वय को नियंत्रित करता है?',
    optionsEn: ['Cerebrum', 'Cerebellum', 'Medulla oblongata', 'Hypothalamus'],
    optionsHi: ['प्रमस्तिष्क (Cerebrum)', 'अनुमस्तिष्क (Cerebellum)', 'मेडुला ऑब्लांगेटा', 'हाइपोथैलेमस'],
    correctIndex: 1,
    explanationEn: 'The Cerebellum (hindbrain) coordinates voluntary motor movement, posture, and equilibrium.',
    explanationHi: 'अनुमस्तिष्क (Cerebellum) शरीर का संतुलन और पेशीय समन्वय बनाए रखता है।',
  },
  {
    id: 'ext-eng-idm-2',
    subject: 'english',
    topic: 'Idioms & Phrases',
    difficulty: 'Easy',
    questionEn: 'Select the correct meaning of the idiom: "Burn the midnight oil".',
    questionHi: 'मुहावरे "Burn the midnight oil" का सही अर्थ चुनें:',
    optionsEn: ['To waste fuel carelessly', 'To study or work late into the night', 'To start an argument', 'To sleep during daytime'],
    optionsHi: ['ईंधन बर्बाद करना', 'देर रात तक मेहनत से पढ़ाई या कार्य करना', 'झगड़ा शुरू करना', 'दिन में सोना'],
    correctIndex: 1,
    explanationEn: '"Burn the midnight oil" refers to working or studying diligently late at night.',
    explanationHi: 'देर रात तक जागकर पढ़ाई या परिश्रम करने को "Burn the midnight oil" कहते हैं।',
  },
];

const NOTO_EN_REG_PATH = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const NOTO_EN_BOLD_PATH = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const NOTO_HI_REG_PATH = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf';
const NOTO_HI_BOLD_PATH = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf';

let cachedFontBuffers: {
  enReg: Uint8Array | null;
  enBold: Uint8Array | null;
  hiReg: Uint8Array | null;
  hiBold: Uint8Array | null;
} | null = null;

function loadSystemFontBuffers() {
  if (cachedFontBuffers) return cachedFontBuffers;
  const tryRead = (p: string): Uint8Array | null => {
    try {
      return fs.existsSync(p) ? fs.readFileSync(p) : null;
    } catch {
      return null;
    }
  };
  cachedFontBuffers = {
    enReg: tryRead(NOTO_EN_REG_PATH),
    enBold: tryRead(NOTO_EN_BOLD_PATH),
    hiReg: tryRead(NOTO_HI_REG_PATH),
    hiBold: tryRead(NOTO_HI_BOLD_PATH),
  };
  return cachedFontBuffers;
}

export interface PdfFontPack {
  en: PDFFont;
  enBold: PDFFont;
  hi: PDFFont | null;
  hiBold: PDFFont | null;
  hasUnicodeEn: boolean;
}

export async function createPdfFontPack(pdfDoc: PDFDocument): Promise<PdfFontPack> {
  pdfDoc.registerFontkit(fontkit);
  const bufs = loadSystemFontBuffers();
  let en: PDFFont;
  let enBold: PDFFont;
  let hasUnicodeEn = false;
  if (bufs.enReg && bufs.enBold) {
    try {
      en = await pdfDoc.embedFont(bufs.enReg, { subset: true });
      enBold = await pdfDoc.embedFont(bufs.enBold, { subset: true });
      hasUnicodeEn = true;
    } catch {
      en = await pdfDoc.embedFont(StandardFonts.Helvetica);
      enBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    }
  } else {
    en = await pdfDoc.embedFont(StandardFonts.Helvetica);
    enBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  }

  let hi: PDFFont | null = null;
  let hiBold: PDFFont | null = null;
  if (bufs.hiReg && bufs.hiBold) {
    try {
      hi = await pdfDoc.embedFont(bufs.hiReg, { subset: true });
      hiBold = await pdfDoc.embedFont(bufs.hiBold, { subset: true });
    } catch {
      hi = null;
      hiBold = null;
    }
  }

  return { en, enBold, hi, hiBold, hasUnicodeEn };
}

export function toPdfWinAnsi(input: string): string {
  return String(input || '')
    .replace(/₹/g, 'Rs.')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, '*')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/±/g, '+/-')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/⇒/g, '=>')
    .replace(/→/g, '->')
    .replace(/°/g, ' deg')
    .replace(/∠/g, 'Angle ')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁷/g, '^7')
    .replace(/¹/g, '^1')
    .replace(/⁰/g, '^0')
    .replace(/⁵/g, '^5')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

function normalizeDisplayText(input: string, fonts: PdfFontPack): string {
  let text = String(input || '')
    .replace(/\r/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, '*');
  if (!fonts.hasUnicodeEn) {
    text = text
      .replace(/₹/g, 'Rs.')
      .replace(/[–—]/g, '-')
      .replace(/×/g, 'x')
      .replace(/÷/g, '/')
      .replace(/±/g, '+/-')
      .replace(/≤/g, '<=')
      .replace(/≥/g, '>=')
      .replace(/≠/g, '!=')
      .replace(/⇒/g, '=>')
      .replace(/→/g, '->')
      .replace(/°/g, ' deg')
      .replace(/∠/g, 'Angle ')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt');
  }
  if (!fonts.hi) {
    return toPdfWinAnsi(text);
  }
  // Keep Latin + Math + Devanagari cleanly, strip stray control chars
  return text.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
}

function splitTextSegments(text: string): Array<{ text: string; isDevanagari: boolean }> {
  const regex = /([\u0900-\u097F\u200C\u200D]+)|([^\u0900-\u097F\u200C\u200D]+)/g;
  const out: Array<{ text: string; isDevanagari: boolean }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[1]) out.push({ text: match[1], isDevanagari: true });
    else if (match[2]) out.push({ text: match[2], isDevanagari: false });
  }
  return out;
}

function measureMixedWidth(text: string, size: number, bold: boolean, fonts: PdfFontPack): number {
  const clean = normalizeDisplayText(text, fonts);
  if (!clean) return 0;
  let total = 0;
  for (const seg of splitTextSegments(clean)) {
    const f = seg.isDevanagari
      ? (bold ? fonts.hiBold || fonts.enBold : fonts.hi || fonts.en)
      : (bold ? fonts.enBold : fonts.en);
    try {
      total += f.widthOfTextAtSize(seg.text, size);
    } catch {
      total += seg.text.length * size * 0.52;
    }
  }
  return total;
}

export function drawMixedText(
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    bold?: boolean;
    color: ReturnType<typeof rgb>;
    fonts: PdfFontPack;
  }
): void {
  const clean = normalizeDisplayText(text, opts.fonts);
  if (!clean) return;
  let cursorX = opts.x;
  for (const seg of splitTextSegments(clean)) {
    const f = seg.isDevanagari
      ? (opts.bold ? opts.fonts.hiBold || opts.fonts.enBold : opts.fonts.hi || opts.fonts.en)
      : (opts.bold ? opts.fonts.enBold : opts.fonts.en);
    try {
      page.drawText(seg.text, {
        x: cursorX,
        y: opts.y,
        size: opts.size,
        font: f,
        color: opts.color,
      });
      cursorX += f.widthOfTextAtSize(seg.text, opts.size);
    } catch {
      const safe = toPdfWinAnsi(seg.text);
      if (safe) {
        try {
          const fallbackFont = opts.bold ? opts.fonts.enBold : opts.fonts.en;
          page.drawText(safe, {
            x: cursorX,
            y: opts.y,
            size: opts.size,
            font: fallbackFont,
            color: opts.color,
          });
          cursorX += fallbackFont.widthOfTextAtSize(safe, opts.size);
        } catch {
          cursorX += safe.length * opts.size * 0.5;
        }
      }
    }
  }
}

export function wrapMixedLines(
  text: string,
  maxWidthPx: number,
  size: number,
  bold: boolean,
  fonts: PdfFontPack
): string[] {
  const cleanFull = normalizeDisplayText(text, fonts);
  const paragraphs = cleanFull.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const w of words) {
      if (!w) continue;
      const candidate = current ? `${current} ${w}` : w;
      if (measureMixedWidth(candidate, size, bold, fonts) <= maxWidthPx || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export function drawExamRatioPosterPage(
  pdfDoc: PDFDocument,
  fonts: PdfFontPack,
  opts: {
    variant: 'opening' | 'mid' | 'closing';
    contextTitle: string;
    subtitle: string;
  }
): void {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const p = pdfDoc.addPage([pageWidth, pageHeight]);

  // Obsidian Gold Dark Theme Background
  p.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: rgb(0.03, 0.04, 0.06) });
  p.drawRectangle({ x: 24, y: 24, width: pageWidth - 48, height: pageHeight - 48, color: rgb(0.06, 0.07, 0.11), borderColor: rgb(0.95, 0.80, 0.08), borderWidth: 1.8 });

  // Top Golden Crest Bar
  p.drawRectangle({ x: 24, y: pageHeight - 108, width: pageWidth - 48, height: 84, color: rgb(0.09, 0.11, 0.17) });
  p.drawRectangle({ x: 44, y: pageHeight - 86, width: 170, height: 24, color: rgb(0.98, 0.84, 0.04) });
  drawMixedText(p, 'EXAMRATIO OFFICIAL', {
    x: 56,
    y: pageHeight - 78,
    size: 10.5,
    bold: true,
    color: rgb(0.04, 0.05, 0.08),
    fonts,
  });

  const bannerTag =
    opts.variant === 'opening'
      ? 'AUTHENTIC CBT ARCHIVE & STUDY ECOSYSTEM'
      : opts.variant === 'mid'
      ? 'MID-PAPER PERFORMANCE BOOSTER'
      : 'KEEP YOUR SELECTION STREAK UNBROKEN';

  drawMixedText(p, bannerTag, {
    x: 44,
    y: pageHeight - 134,
    size: 11,
    bold: true,
    color: rgb(0.22, 0.74, 0.97),
    fonts,
  });

  const headline =
    opts.variant === 'opening'
      ? 'Prepare Smarter for SSC, Railway, Police & Banking'
      : opts.variant === 'mid'
      ? 'Practice Every Weak Topic & Boost Accuracy'
      : 'Turn Every Solved Paper into Exam-Day Rank';

  const hLines = wrapMixedLines(headline, pageWidth - 96, 22, true, fonts);
  let hy = pageHeight - 172;
  for (const hl of hLines.slice(0, 3)) {
    drawMixedText(p, hl, {
      x: 44,
      y: hy,
      size: 22,
      bold: true,
      color: rgb(1, 1, 1),
      fonts,
    });
    hy -= 28;
  }

  const ctxLines = wrapMixedLines(`${opts.contextTitle} | ${opts.subtitle}`, pageWidth - 96, 11, false, fonts);
  let cy = hy - 8;
  for (const cl of ctxLines.slice(0, 2)) {
    drawMixedText(p, cl, {
      x: 44,
      y: cy,
      size: 11,
      bold: false,
      color: rgb(0.82, 0.86, 0.93),
      fonts,
    });
    cy -= 16;
  }

  // Feature Grid (2x3 Rich Cards)
  const features = [
    {
      title: '100% Complete PYQ PDFs',
      desc: 'Full multi-section papers in original order with verified official answer keys & Hindi + English text.',
    },
    {
      title: 'Topic-Wise Mastery Drills',
      desc: 'Select Exam, Subject & Topic with 20 / 50 / 100 non-repeating questions & real negative marking.',
    },
    {
      title: 'ExamRatio Digital Library',
      desc: 'Multi-chapter HD Textbooks across Maths, Reasoning, Science, Polity, History, English, Hindi & Computer.',
    },
    {
      title: 'Veda AI Instant Tutor',
      desc: 'Fast bilingual doubt solving, step-by-step maths tricks & weak-topic study guidance inside tests.',
    },
    {
      title: 'All-India Rank & Analytics',
      desc: 'Track accuracy per subject, time per question, percentile trends & daily unbreakable study streaks.',
    },
    {
      title: 'Real CBT Exam Presets',
      desc: 'Authentic timers for RRB NTPC, Group D, ALP, SSC CGL, CHSL, MTS Sessions, UP Police & Bihar SI.',
    },
  ];

  let cardY = cy - 28;
  const colW = (pageWidth - 108) / 2;
  for (let i = 0; i < features.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = 44 + col * (colW + 20);
    const topY = cardY - row * 108;

    p.drawRectangle({
      x: cx,
      y: topY - 94,
      width: colW,
      height: 94,
      color: rgb(0.09, 0.11, 0.18),
      borderColor: rgb(0.22, 0.30, 0.48),
      borderWidth: 1,
    });
    p.drawRectangle({ x: cx, y: topY - 94, width: 4, height: 94, color: rgb(0.98, 0.84, 0.04) });

    drawMixedText(p, features[i].title, {
      x: cx + 14,
      y: topY - 22,
      size: 10.5,
      bold: true,
      color: rgb(0.98, 0.84, 0.04),
      fonts,
    });

    const fDescLines = wrapMixedLines(features[i].desc, colW - 26, 8.8, false, fonts);
    let dy = topY - 40;
    for (const dl of fDescLines.slice(0, 3)) {
      drawMixedText(p, dl, {
        x: cx + 14,
        y: dy,
        size: 8.8,
        bold: false,
        color: rgb(0.84, 0.88, 0.94),
        fonts,
      });
      dy -= 12.5;
    }
  }

  // Bottom Promotional Callout Strip
  p.drawRectangle({
    x: 44,
    y: 48,
    width: pageWidth - 88,
    height: 76,
    color: rgb(0.98, 0.84, 0.04),
  });
  drawMixedText(p, 'UNLOCK EXAMRATIO PREMIUM PASS & COMPLETE LIBRARY', {
    x: 60,
    y: 96,
    size: 12,
    bold: true,
    color: rgb(0.04, 0.05, 0.08),
    fonts,
  });
  drawMixedText(
    p,
    'Access all Previous Year Papers, Unlimited Topic-Wise Mocks, Digital Books, Live Current Affairs & Veda AI Pro.',
    {
      x: 60,
      y: 74,
      size: 9,
      bold: false,
      color: rgb(0.10, 0.12, 0.16),
      fonts,
    }
  );
  drawMixedText(p, 'ExamRatio Verified Educational Publishing  |  examratio.app', {
    x: 60,
    y: 57,
    size: 8,
    bold: true,
    color: rgb(0.24, 0.22, 0.06),
    fonts,
  });
}

function getSectionOrderIndex(subject: string): number {
  const s = String(subject || '').toLowerCase();
  if (s === 'gk' || s.includes('awareness') || s.includes('general knowledge')) return 0;
  if (s === 'science' || s.includes('science')) return 1;
  if (s === 'maths' || s.includes('math') || s.includes('quant')) return 2;
  if (s === 'reasoning') return 3;
  if (s === 'english' || s.includes('hindi')) return 4;
  return 5;
}

function getSectionDisplayLabel(subject: string): string {
  const s = String(subject || '').toLowerCase();
  if (s === 'gk') return 'SECTION I: GENERAL AWARENESS & STATIC GK';
  if (s === 'science') return 'SECTION II: GENERAL SCIENCE (PHYSICS, CHEMISTRY & BIOLOGY)';
  if (s === 'maths') return 'SECTION III: MATHEMATICS / QUANTITATIVE APTITUDE';
  if (s === 'reasoning') return 'SECTION IV: GENERAL INTELLIGENCE & REASONING';
  if (s === 'english') return 'SECTION V: ENGLISH / LANGUAGE COMPREHENSION';
  return `SECTION: ${String(subject || 'GENERAL').toUpperCase()}`;
}

export async function generateCompletePyqPdfBytes(params: {
  examName: string;
  board: string;
  year: number;
  shift?: string;
  examDate?: string;
  title: string;
  language: string;
  isFree: boolean;
  questions: PyqPaperQuestion[];
}): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const seenPrompts = new Set<string>();
  const validUniqueQuestions: PyqPaperQuestion[] = [];
  for (const q of Array.isArray(params.questions) ? params.questions : []) {
    if (!q || !q.questionEn || String(q.questionEn).trim().length < 8) continue;
    const opts = Array.isArray(q.optionsEn) ? q.optionsEn.map((o) => String(o || '').trim()) : [];
    if (opts.length !== 4 || opts.some((o) => !o) || new Set(opts.map((o) => o.toLowerCase())).size < 2) {
      continue;
    }
    const ci = Number(q.correctIndex);
    if (!Number.isInteger(ci) || ci < 0 || ci > 3) continue;
    const norm = String(q.questionEn).trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenPrompts.has(norm)) continue;
    seenPrompts.add(norm);
    validUniqueQuestions.push({
      ...q,
      questionNo: validUniqueQuestions.length + 1,
    });
  }
  if (validUniqueQuestions.length < 100) {
    throw new Error(
      `Cannot generate incomplete PYQ PDF "${params.title}": found ${validUniqueQuestions.length} unique valid questions, minimum 100 required.`
    );
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${params.examName} (${params.year}) - ${params.title}`);
  pdfDoc.setAuthor('ExamRatio Verified PYQ Archive');
  pdfDoc.setSubject(`${params.examName} Complete Solved Question Paper (${validUniqueQuestions.length} Qs)`);

  const fonts = await createPdfFontPack(pdfDoc);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  const drawHeaderBar = (p: PDFPage, pageNum: number) => {
    p.drawRectangle({
      x: 0,
      y: pageHeight - 36,
      width: pageWidth,
      height: 36,
      color: rgb(0.05, 0.06, 0.1),
    });
    drawMixedText(p, `EXAMRATIO VERIFIED PYQ ARCHIVE  |  ${params.examName.toUpperCase()} (${params.year})`, {
      x: marginX,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(1, 0.84, 0),
      fonts,
    });
    drawMixedText(p, `Page ${pageNum}`, {
      x: pageWidth - marginX - 46,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(0.88, 0.9, 0.94),
      fonts,
    });
  };

  // POSTER 1: Full-page Opening ExamRatio Promotional Poster
  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'opening',
    contextTitle: params.title,
    subtitle: `${params.examName} (${params.year}) · ${params.shift || 'Official Shift'} · Complete Bilingual Paper`,
  });

  // Page 2: Paper Cover Sheet & Metadata
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  drawHeaderBar(page, pdfDoc.getPageCount());
  let y = pageHeight - 60;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawHeaderBar(page, pdfDoc.getPageCount());
      y = pageHeight - 56;
    }
  };

  // Cover & Metadata Box
  page.drawRectangle({
    x: marginX,
    y: y - 116,
    width: contentWidth,
    height: 118,
    color: rgb(0.96, 0.98, 1),
    borderColor: rgb(0.10, 0.25, 0.58),
    borderWidth: 1.4,
  });

  const titleLines = wrapMixedLines(params.title, contentWidth - 28, 12.5, true, fonts);
  drawMixedText(page, titleLines[0] || params.title, {
    x: marginX + 14,
    y: y - 20,
    size: 12.5,
    bold: true,
    color: rgb(0.06, 0.16, 0.46),
    fonts,
  });
  drawMixedText(
    page,
    `Exam: ${params.examName} (${params.board})  |  Year: ${params.year}  |  Shift: ${params.shift || 'Shift 1'}  |  Date: ${params.examDate || `${params.year} Official CBT`}`,
    {
      x: marginX + 14,
      y: y - 40,
      size: 8.8,
      bold: true,
      color: rgb(0.14, 0.20, 0.44),
      fonts,
    }
  );
  drawMixedText(
    page,
    `Total Questions: ${validUniqueQuestions.length} (All Official Sections Included Without Splitting)  |  ${params.language}`,
    {
      x: marginX + 14,
      y: y - 58,
      size: 8.6,
      bold: false,
      color: rgb(0.18, 0.22, 0.30),
      fonts,
    }
  );
  drawMixedText(
    page,
    'Sections Order: General Awareness -> General Science -> Mathematics -> Reasoning -> English/Language',
    {
      x: marginX + 14,
      y: y - 76,
      size: 8.4,
      bold: true,
      color: rgb(0.08, 0.44, 0.20),
      fonts,
    }
  );
  drawMixedText(
    page,
    'Readability Format: Complete multi-line question text highlighted in Soft Blue; Options (A)-(D) in Crisp Black.',
    {
      x: marginX + 14,
      y: y - 94,
      size: 8.2,
      bold: false,
      color: rgb(0.24, 0.27, 0.33),
      fonts,
    }
  );
  y -= 136;

  // Preserve authentic official section order via questionNo (or group by section when unnumbered)
  const orderedQuestions = [...validUniqueQuestions].sort((a, b) => {
    if (a.questionNo && b.questionNo && a.questionNo !== b.questionNo) {
      return a.questionNo - b.questionNo;
    }
    return getSectionOrderIndex(a.subject) - getSectionOrderIndex(b.subject);
  });

  const midPointIdx = Math.max(1, Math.floor(orderedQuestions.length / 2));
  let midPosterInserted = false;
  let lastSectionLabel = '';
  const letters = ['A', 'B', 'C', 'D'];

  orderedQuestions.forEach((q, idx) => {
    // Insert Full-Page Mid Promotional Poster cleanly between questions/sections (~midpoint)
    if (!midPosterInserted && idx === midPointIdx && orderedQuestions.length >= 6) {
      midPosterInserted = true;
      drawExamRatioPosterPage(pdfDoc, fonts, {
        variant: 'mid',
        contextTitle: params.title,
        subtitle: `Mid-Paper Break · Keep Practicing ${params.examName} With ExamRatio`,
      });
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawHeaderBar(page, pdfDoc.getPageCount());
      y = pageHeight - 56;
      lastSectionLabel = ''; // Re-anchor section header cleanly after poster
    }

    const secLabel = getSectionDisplayLabel(q.subject);
    if (secLabel !== lastSectionLabel) {
      ensureSpace(46);
      page.drawRectangle({
        x: marginX,
        y: y - 20,
        width: contentWidth,
        height: 22,
        color: rgb(0.09, 0.14, 0.28),
      });
      drawMixedText(page, secLabel, {
        x: marginX + 10,
        y: y - 14,
        size: 9.2,
        bold: true,
        color: rgb(1, 0.84, 0),
        fonts,
      });
      y -= 30;
      lastSectionLabel = secLabel;
    }

    const qNum = idx + 1;
    const enHeader = `Q${qNum}. [${q.topic || q.subject}] ${q.questionEn}`;
    const hiLineRaw = q.questionHi && q.questionHi.trim() !== q.questionEn.trim() ? q.questionHi.trim() : '';

    const enWrapped = wrapMixedLines(enHeader, contentWidth - 22, 9.3, true, fonts);
    const hiWrapped = hiLineRaw && fonts.hi ? wrapMixedLines(hiLineRaw, contentWidth - 22, 8.9, false, fonts) : [];
    const totalQTextLines = enWrapped.length + hiWrapped.length;

    const lineHeightEn = 13;
    const lineHeightHi = 12.5;
    const boxPadTop = 6;
    const boxPadBottom = 6;
    const highlightBoxHeight =
      boxPadTop +
      enWrapped.length * lineHeightEn +
      (hiWrapped.length > 0 ? 2 + hiWrapped.length * lineHeightHi : 0) +
      boxPadBottom;

    // Measure options height (2 columns cleanly, or stacked if long)
    const longestOpt = Math.max(...q.optionsEn.map((o) => String(o || '').length));
    const useSingleCol = longestOpt > 36;
    const optionsHeight = useSingleCol ? 4 * 14 + 4 : 2 * 14 + 4;
    const blockNeeded = highlightBoxHeight + optionsHeight + 14;

    ensureSpace(Math.min(blockNeeded, 320));

    // COMPLETE QUESTION HIGHLIGHTING FIX (Item 19):
    // Draw a single continuous soft-blue tinted card + left border spanning ALL wrapped lines of the question!
    const boxBottomY = y - highlightBoxHeight;
    page.drawRectangle({
      x: marginX,
      y: boxBottomY,
      width: contentWidth,
      height: highlightBoxHeight,
      color: rgb(0.93, 0.96, 1.0),
      borderColor: rgb(0.76, 0.84, 0.96),
      borderWidth: 0.7,
    });
    page.drawRectangle({
      x: marginX,
      y: boxBottomY,
      width: 3.5,
      height: highlightBoxHeight,
      color: rgb(0.09, 0.28, 0.70),
    });

    let textY = y - boxPadTop - 9;
    // Draw ALL lines of English question in consistent Dark Blue Bold
    for (let li = 0; li < enWrapped.length; li++) {
      drawMixedText(page, enWrapped[li], {
        x: marginX + 10,
        y: textY,
        size: 9.3,
        bold: true,
        color: rgb(0.06, 0.18, 0.50),
        fonts,
      });
      textY -= lineHeightEn;
    }
    // Draw ALL lines of Hindi Devanagari question in consistent Dark Indigo inside the SAME highlight box
    if (hiWrapped.length > 0) {
      textY -= 2;
      for (const hLine of hiWrapped) {
        drawMixedText(page, hLine, {
          x: marginX + 10,
          y: textY,
          size: 8.9,
          bold: false,
          color: rgb(0.09, 0.22, 0.54),
          fonts,
        });
        textY -= lineHeightHi;
      }
    }

    y = boxBottomY - 12;

    // Clear separation between Question Box and Options (Crisp Black)
    q.optionsEn.forEach((opt, oIdx) => {
      const hiOpt =
        fonts.hi && q.optionsHi?.[oIdx] && q.optionsHi[oIdx] !== opt ? ` / ${q.optionsHi[oIdx]}` : '';
      const optDisplay = `(${letters[oIdx]}) ${opt}${hiOpt}`;
      if (useSingleCol) {
        const optLines = wrapMixedLines(optDisplay, contentWidth - 20, 8.7, false, fonts);
        for (const ol of optLines.slice(0, 2)) {
          ensureSpace(14);
          drawMixedText(page, ol, {
            x: marginX + 10,
            y,
            size: 8.7,
            bold: false,
            color: rgb(0.05, 0.06, 0.08),
            fonts,
          });
          y -= 13;
        }
      } else {
        const colX = oIdx % 2 === 0 ? marginX + 10 : marginX + contentWidth / 2 + 4;
        const maxColW = contentWidth / 2 - 14;
        const trimmedOpt =
          measureMixedWidth(optDisplay, 8.7, false, fonts) > maxColW
            ? `${optDisplay.slice(0, 38)}...`
            : optDisplay;
        drawMixedText(page, trimmedOpt, {
          x: colX,
          y,
          size: 8.7,
          bold: false,
          color: rgb(0.05, 0.06, 0.08),
          fonts,
        });
        if (oIdx % 2 === 1) y -= 14;
      }
    });

    y -= totalQTextLines > 0 ? 8 : 6;
  });

  // Fallback mid poster if fewer than 6 questions
  if (!midPosterInserted) {
    drawExamRatioPosterPage(pdfDoc, fonts, {
      variant: 'mid',
      contextTitle: params.title,
      subtitle: `${params.examName} (${params.year}) Practice Companion`,
    });
  }

  // Answer Key & Detailed Solutions Section
  page = pdfDoc.addPage([pageWidth, pageHeight]);
  drawHeaderBar(page, pdfDoc.getPageCount());
  y = pageHeight - 58;

  page.drawRectangle({
    x: marginX,
    y: y - 22,
    width: contentWidth,
    height: 24,
    color: rgb(0.06, 0.34, 0.16),
  });
  drawMixedText(page, `OFFICIAL ANSWER KEY & STEP-BY-STEP SOLUTIONS — ${params.examName.toUpperCase()}`, {
    x: marginX + 10,
    y: y - 15,
    size: 9.8,
    bold: true,
    color: rgb(1, 1, 1),
    fonts,
  });
  y -= 36;

  // Compact Answer Key Grid
  const colsPerRow = 5;
  for (let i = 0; i < orderedQuestions.length; i += colsPerRow) {
    ensureSpace(16);
    for (let c = 0; c < colsPerRow && i + c < orderedQuestions.length; c++) {
      const q = orderedQuestions[i + c];
      const cellX = marginX + c * (contentWidth / colsPerRow);
      drawMixedText(page, `Q${i + c + 1}: (${letters[q.correctIndex] || 'A'})`, {
        x: cellX,
        y,
        size: 8.6,
        bold: true,
        color: rgb(0.06, 0.44, 0.18),
        fonts,
      });
    }
    y -= 14;
  }
  y -= 10;

  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 0.9,
    color: rgb(0.78, 0.82, 0.86),
  });
  y -= 16;

  orderedQuestions.forEach((q, idx) => {
    const solutionEn = q.mathStepsEn ? `${q.explanationEn}\n${q.mathStepsEn}` : q.explanationEn;
    const solutionHi = fonts.hi && q.explanationHi && q.explanationHi !== q.explanationEn ? `\n${q.explanationHi}` : '';
    const headLine = `Q${idx + 1} Correct Answer: (${letters[q.correctIndex] || 'A'}) ${q.optionsEn[q.correctIndex] || ''}`;
    const bodyLines = wrapMixedLines(`${solutionEn}${solutionHi}`, contentWidth - 16, 8.4, false, fonts);
    ensureSpace(24 + Math.min(8, bodyLines.length) * 12);

    page.drawRectangle({
      x: marginX,
      y: y - 4,
      width: contentWidth,
      height: 15,
      color: rgb(0.92, 0.98, 0.94),
    });
    drawMixedText(page, headLine.slice(0, 92), {
      x: marginX + 6,
      y,
      size: 8.9,
      bold: true,
      color: rgb(0.06, 0.42, 0.16),
      fonts,
    });
    y -= 15;

    for (const line of bodyLines) {
      ensureSpace(14);
      drawMixedText(page, line, {
        x: marginX + 8,
        y,
        size: 8.3,
        bold: false,
        color: rgb(0.14, 0.20, 0.22),
        fonts,
      });
      y -= 12;
    }
    y -= 6;
  });

  // POSTER 3: Full-Page Closing Promotional Poster
  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'closing',
    contextTitle: params.title,
    subtitle: `Finished Reviewing? Convert to Mock or Practice Topic-Wise inside ExamRatio`,
  });

  // Footer on all non-poster pages (skip Page 1 Opening Poster, Middle Poster, Last Closing Poster)
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    if (idx === 0 || idx === pages.length - 1) return;
    p.drawText(
      `ExamRatio Official Study Archive  |  Verified Full Paper (No Splitting)  |  Page ${idx + 1} of ${pages.length}`,
      {
        x: marginX,
        y: 20,
        size: 7.4,
        font: fonts.en,
        color: rgb(0.45, 0.48, 0.54),
      }
    );
  });

  const bytes = await pdfDoc.save();
  return { bytes, pageCount: pages.length };
}

export interface BookMcqItem {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface BookChapterDef {
  heading: string;
  definitionBox?: string;
  bullets: string[];
  comparisonTable?: { headers: [string, string]; rows: Array<[string, string]> };
  workedExamples: string[];
  mcqs?: BookMcqItem[];
  subjectiveQa?: Array<{ q: string; a: string }>;
  summaryNotes?: string[];
}

export interface BookSeedDef {
  id: string;
  title: string;
  author: string;
  publisher: string;
  licenseType: BookLicenseType;
  category: BookCategory;
  examFocus: string;
  topic: string;
  difficulty: DifficultyLevel | 'All Levels';
  version: string;
  isFree: boolean;
  language: string;
  description: string;
  coverImageUrl: string;
  chapters: BookChapterDef[];
}

export const SEED_AUTHORIZED_BOOKS: BookSeedDef[] = [
  {
    id: 'book_maths_compendium_01',
    title: 'Quantitative Aptitude Formula, Shortcut & Calculation Compendium',
    author: 'ExamRatio Editorial Board (Mathematics Faculty)',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Mathematics',
    examFocus: 'SSC CGL, CHSL, CPO & RRB NTPC / ALP',
    topic: 'Arithmetic & Advance Maths',
    difficulty: 'All Levels',
    version: 'v3.2',
    isFree: true,
    language: 'Bilingual Friendly (EN + Formula Keys)',
    description:
      'Complete FREE reference book featuring percentage fractions, Profit & Loss, SI/CI, Time-Work, Mensuration, Algebra identities, Trigonometry, comparison tables & solved MCQs.',
    coverImageUrl: '/media/books/maths.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Percentage, Profit, Loss & Discount Shortcuts',
        definitionBox: 'Core Rule: Profit% = (Profit / CP) x 100 | Successive Change = x + y + (xy / 100) | CP:MP = (100 - D%) : (100 + P%)',
        bullets: [
          'Standard Fraction Equivalents: 1/6 = 16.67%, 1/7 = 14.28%, 1/8 = 12.5%, 1/9 = 11.11%, 1/11 = 9.09%, 1/12 = 8.33%.',
          'Consumption Reduction Formula: If price increases by R%, keep budget constant by reducing usage by [R / (100 + R)] x 100%.',
          'Same Selling Price Rule: Two items sold at equal SP with x% gain & x% loss ALWAYS yield a net loss of (x^2 / 100)%.',
        ],
        comparisonTable: {
          headers: ['Concept / Case', 'Direct Shortcut Formula'],
          rows: [
            ['Price up by x%, keep expense constant', 'Reduce qty by x / (100 + x) * 100%'],
            ['Equal SP, x% profit & x% loss', 'Net Loss = (x^2 / 100)% always'],
            ['Dishonest Weight Dealer', 'Gain% = (Error / True Measured Weight) * 100'],
          ],
        },
        workedExamples: [
          'Solved Example 1: MP = 40% above CP, Discount = 25%. CP=100 -> MP=140 -> SP = 140 x 0.75 = 105 -> Net Profit = 5%.',
          'Solved Example 2: CP of 15 pens equals SP of 12 pens -> SP/CP = 15/12 = 5/4 -> Profit = 25%.',
        ],
        mcqs: [
          {
            question: 'If two articles are sold for Rs. 990 each, one at 10% gain and the other at 10% loss, what is the overall percentage gain or loss?',
            options: ['1% Loss', '1% Gain', 'No profit no loss', '2% Loss'],
            correctIndex: 0,
            explanation: 'By Same SP formula: Net Loss% = (10^2 / 100)% = 1% loss.',
          },
          {
            question: 'If sugar price increases by 25%, by what percent must consumption be cut to keep expenditure constant?',
            options: ['20%', '25%', '16.67%', '15%'],
            correctIndex: 0,
            explanation: 'Reduction = (25 / 125) x 100 = 20%.',
          },
        ],
        subjectiveQa: [
          { q: 'Why do successive +20% and -20% discounts NOT equal 0%?', a: 'Because the second percentage applies to the already changed base (100 -> 120 -> 96 = -4%).' },
        ],
        summaryNotes: ['Memorize 1/2 through 1/16 fraction values.', 'Use CP:MP ratio directly when discount & profit are both given.'],
      },
      {
        heading: 'Chapter 2: Time & Work, TSD, Algebra & Trigonometry Identities',
        definitionBox: 'LCM Efficiency Rule: Total Work = LCM(Days) | Speed Conversion: km/h x 5/18 = m/s | CI - SI (2 yr) = P(R/100)^2',
        bullets: [
          'MDH Chain Formula: (M1 x D1 x H1) / W1 = (M2 x D2 x H2) / W2.',
          'Average Speed for Equal Distances: 2xy / (x + y).',
          'Algebra Key: a^3 + b^3 + c^3 - 3abc = (a+b+c)[a^2+b^2+c^2 - ab - bc - ca]; if a+b+c = 0 then a^3+b^3+c^3 = 3abc.',
          'Pythagorean Triplets: (3,4,5), (5,12,13), (8,15,17), (7,24,25), (9,40,41).',
        ],
        comparisonTable: {
          headers: ['Formula Scenario', 'Exam Expression'],
          rows: [
            ['2-Year CI - SI Difference', 'P * (R / 100)^2'],
            ['Boat in Still Water Speed', '(Downstream + Upstream) / 2'],
            ['Cylinder Curved Surface Area', '2 * pi * r * h'],
            ['Cone Volume', '(1 / 3) * pi * r^2 * h'],
          ],
        },
        workedExamples: [
          'Solved Example: A 180m train passes a pole in 9 sec -> Speed = 180/9 = 20 m/s = 72 km/h.',
          'Solved Example: If x + 1/x = 5, find x^2 + 1/x^2 -> 5^2 - 2 = 23.',
        ],
        mcqs: [
          {
            question: 'Find the 2-year difference between Compound Interest and Simple Interest on Rs. 10,000 at 10% p.a.',
            options: ['Rs. 100', 'Rs. 150', 'Rs. 200', 'Rs. 50'],
            correctIndex: 0,
            explanation: 'Diff = 10000 x (10/100)^2 = 10000 / 100 = Rs. 100.',
          },
        ],
        summaryNotes: ['Convert km/h to m/s first when train length is in metres.', 'Use triplet inspection in Right Triangle Trigonometry before squaring.'],
      },
    ],
  },
  {
    id: 'book_reasoning_mastery_02',
    title: 'General Intelligence & Reasoning: Syllogism, Coding & Non-Verbal Mastery',
    author: 'ExamRatio Reasoning Wing',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'General Intelligence & Reasoning',
    examFocus: 'SSC CGL, CHSL, Steno, RRB NTPC & Group D',
    topic: 'Verbal & Analytical Reasoning',
    difficulty: 'All Levels',
    version: 'v3.0',
    isFree: true,
    language: 'English + Visual Logic',
    description:
      'FREE complete workbook for Coding-Decoding, Number Series, Syllogism 100-50 rules, Dice & Cube nets, Blood Relations, Mirror/Water images and Seating Arrangements.',
    coverImageUrl: '/media/books/reasoning.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Alphabet Anchors (EJOTY), Coding-Decoding & Series',
        definitionBox: 'EJOTY Anchor: E=5, J=10, O=15, T=20, Y=25 | Opposite Letter Pair Sum = 27 (e.g., A=1 + Z=26 = 27)',
        bullets: [
          'Opposite Pairs: A-Z, B-Y, C-X, D-W, E-V, F-U, G-T, H-S, I-R, J-Q, K-P, L-O, M-N.',
          'Check forward shift (+k), reverse ordering, cross-pair (+1/-1), and vowel substitution first.',
          'Number Series order: Prime numbers, Squares/Cubes +/- 1, Difference of Differences, Alternating terms.',
        ],
        workedExamples: ['Example: TRAIN -> WUDLQ (+3 each). METRO -> PHWUR.', 'Series: 6, 11, 21, 36, 56 -> +5, +10, +15, +20 -> Next = 81.'],
        mcqs: [
          {
            question: 'If DELHI is coded as 25 and MUMBAI as 36, how is KOLKATA coded?',
            options: ['49', '42', '56', '64'],
            correctIndex: 0,
            explanation: 'Logic is (Number of Letters)^2. KOLKATA has 7 letters -> 7^2 = 49.',
          },
        ],
        summaryNotes: ['Write A-M and N-Z vertically on rough sheet during exam for instant opposite lookup.'],
      },
      {
        heading: 'Chapter 2: Syllogism, Linear Ranking, Clock & Dice Rules',
        definitionBox: 'Linear Ranking: Total = Left + Right - 1 | Clock Angle = |30H - 5.5M| | Two-Face Common Dice: Remaining two faces are opposite',
        bullets: [
          'Universal Affirmative ("All A are B") allows "Some B are A", NEVER guaranteed "All B are A".',
          'Either-Or Pair needs: same elements, one positive + one negative, both individually doubtful.',
          'Leap Year Century Rule: Centuries divisible by 400 are leap years (1600, 2000 yes; 1900, 2100 no).',
        ],
        workedExamples: ['Ranking: 15th from left + 18th from right - 1 = 32 students.', 'Clock at 3:30: |30(3) - 5.5(30)| = |90 - 165| = 75 degrees.'],
        mcqs: [
          {
            question: 'Find the acute angle between the hour and minute hands of a clock at 4:20.',
            options: ['10 degrees', '15 degrees', '20 degrees', '0 degrees'],
            correctIndex: 0,
            explanation: 'Angle = |30(4) - 5.5(20)| = |120 - 110| = 10 degrees.',
          },
        ],
        summaryNotes: ['Verify Minimum Overlap Venn diagram before rejecting negative conclusions.'],
      },
    ],
  },
  {
    id: 'book_gk_digest_03',
    title: 'General Awareness Master Digest: Polity, Schemes, Science & Union Heritage',
    author: 'ExamRatio General Awareness Desk',
    publisher: 'ExamRatio Open Educational Press',
    licenseType: 'Authorized Open Study Resource',
    category: 'General Awareness',
    examFocus: 'All SSC, Railway, UPSSSC & Police Exams',
    topic: 'General Awareness & Awards',
    difficulty: 'Easy',
    version: 'v3.0',
    isFree: true,
    language: 'English + Bilingual Facts',
    description:
      'FREE exam guide integrating Indian Polity basics, Union Flagship Schemes, Classical Culture, Constitutional Bodies & Everyday Science asked across SSC & RRB shifts.',
    coverImageUrl: '/media/books/gk_science.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Constitutional Bodies, Schemes & Cultural Heritage of India',
        definitionBox: 'Sangeet Natak Akademi recognizes 8 classical dances: Bharatanatyam, Kathak, Kathakali, Kuchipudi, Odissi, Manipuri, Mohiniyattam, Sattriya.',
        bullets: [
          'Key Bodies: Election Commission (Art 324), Finance Commission (Art 280), CAG (Art 148), UPSC (Art 315).',
          'National Parks: Jim Corbett (Uttarakhand - oldest, 1936), Kaziranga (Assam - One-horned Rhino), Keibul Lamjao (Manipur - floating park).',
        ],
        comparisonTable: {
          headers: ['World Organization', 'Headquarters City'],
          rows: [
            ['ILO, WHO, WTO, WIPO', 'Geneva, Switzerland'],
            ['UNESCO & OECD', 'Paris, France'],
            ['IMF & World Bank', 'Washington D.C., USA'],
          ],
        },
        workedExamples: ['Exam Key: Article 280 empowers President to constitute Finance Commission every 5 years.'],
        mcqs: [
          {
            question: 'Which state is associated with the Sattriya classical dance form?',
            options: ['Assam', 'Manipur', 'Odisha', 'Bihar'],
            correctIndex: 0,
            explanation: 'Sattriya originated in Vaishnavite Sattras of Assam.',
          },
        ],
        summaryNotes: ['Memorize Constitutional Body Article numbers (148, 280, 315, 324) before every GA paper.'],
      },
    ],
  },
  {
    id: 'book_history_modern_08',
    title: 'Indian History Complete Volume: Ancient, Medieval & Freedom Struggle',
    author: 'ExamRatio History Editorial Desk',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Indian History',
    examFocus: 'SSC CGL, CPO, UP Police, Bihar SI & UPSSSC',
    topic: 'Chronology & Freedom Movement',
    difficulty: 'All Levels',
    version: 'v3.0',
    isFree: false,
    language: 'English + Timeline Tables',
    description:
      'High-scoring chronological Indian History book covering Indus Valley, Vedic Age, Mauryas, Guptas, Delhi Sultanate, Mughals & 1857-1947 Freedom Struggle.',
    coverImageUrl: '/media/books/humanities_india.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Ancient India — Indus Valley, Buddhism, Jainism & Mauryas',
        definitionBox: 'IVC Dockyard: Lothal (Gujarat) | First Buddhist Council: Rajagriha (483 BCE) | Asoka Kalinga War: 261 BCE',
        bullets: [
          'Mahavira (24th Tirthankara) born at Kundagrama near Vaishali; Gautama Buddha delivered First Sermon (Dharmachakrapravartana) at Sarnath.',
          'Harsha wrote Nagananda, Ratnavali, Priyadarshika; Xuanzang (Hiuen Tsang) visited during his reign.',
        ],
        workedExamples: ['Ashoka Rock Edict XIII records Kalinga War remorse; Samudragupta is called Napoleon of India (Allahabad Pillar).'],
        mcqs: [
          {
            question: 'In which Harappan site was the terracotta plough and ploughed field excavated?',
            options: ['Kalibangan', 'Mohenjo-daro', 'Lothal', 'Chanhudaro'],
            correctIndex: 0,
            explanation: 'Kalibangan (Rajasthan) on Ghaggar river revealed ploughed field furrows.',
          },
        ],
        summaryNotes: ['Revise the 4 Buddhist Councils (Rajagriha, Vaishali, Pataliputra, Kashmir) with ruling kings.'],
      },
      {
        heading: 'Chapter 2: Modern India & Gandhian Mass Movements (1885–1947)',
        definitionBox: '1905 Partition of Bengal | 1917 Champaran | 1920 Non-Cooperation | 1929 Lahore Purna Swaraj | 1930 Dandi | 1942 Quit India',
        bullets: [
          'INC founded 1885 (W.C. Bonnerjee president, A.O. Hume founder); First Woman President: Annie Besant (1917); First Indian Woman President: Sarojini Naidu (1925).',
          'Subhas Chandra Bose: Presided Haripura (1938) & Tripuri (1939), founded Forward Bloc (1939).',
        ],
        workedExamples: ['Swaraj Party was founded in 1923 by C.R. Das and Motilal Nehru after Gaya Congress session.'],
        summaryNotes: ['Match every Governor-General / Viceroy with their milestone Act (1773, 1858, 1909, 1919, 1935).'],
      },
    ],
  },
  {
    id: 'book_geography_india_09',
    title: 'Indian Geography Mastery: Rivers, Monsoon, Soils, Passes & Biosphere',
    author: 'ExamRatio Earth Sciences Wing',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Indian Geography',
    examFocus: 'SSC CGL, RRB NTPC, Bihar Police & UPSSSC PET',
    topic: 'Drainage, Physiography & Climate',
    difficulty: 'Medium',
    version: 'v3.0',
    isFree: false,
    language: 'English + Map Keys',
    description:
      'Complete Indian Geography textbook covering Himalayan vs Peninsular rivers, 8 States on Tropic of Cancer, Mountain Passes, Soil Types, Projects & Biodiversity.',
    coverImageUrl: '/media/books/humanities_india.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Drainage Systems, Passes & Physiographic Divisions of India',
        definitionBox: 'Standard Meridian: 82 deg 30 min E (Mirzapur) | Tropic of Cancer passes through 8 States (GJ, RJ, MP, CG, JH, WB, TR, MZ)',
        bullets: [
          'East-flowing Peninsular Rivers: Mahanadi, Godavari (Dakshin Ganga), Krishna, Kaveri (form Deltas).',
          'West-flowing Rift Valley Rivers: Narmada & Tapi (form Estuaries into Arabian Sea).',
          'Regur (Black Soil) rich in clay is ideal for Cotton; Alluvial (Khadar/Bhangar) is most fertile and widespread.',
        ],
        comparisonTable: {
          headers: ['Mountain Pass', 'State / UT & Connectivity'],
          rows: [
            ['Zoji La', 'Ladakh / J&K (Srinagar to Leh)'],
            ['Nathu La & Jelep La', 'Sikkim (Indo-China Border)'],
            ['Shipki La & Rohtang', 'Himachal Pradesh'],
            ['Palghat & Thalghat', 'Western Ghats (Kerala / Maharashtra)'],
          ],
        },
        workedExamples: ['Brahmaputra is known as Tsangpo in Tibet, Dihang in Arunachal Pradesh, and Jamuna in Bangladesh.'],
        mcqs: [
          {
            question: 'Which Peninsular river flows westward through a rift valley into the Arabian Sea?',
            options: ['Narmada', 'Godavari', 'Kaveri', 'Mahanadi'],
            correctIndex: 0,
            explanation: 'Narmada (along with Tapi and Mahi) flows west into the Arabian Sea without forming a delta.',
          },
        ],
        summaryNotes: ['Distinguish Alluvial Khadar (new alluvium) from Bhangar (old alluvium) and Laterite (leached soil).'],
      },
    ],
  },
  {
    id: 'book_polity_constitution_10',
    title: 'Indian Polity & Constitution: Articles, Schedules, Parliament & Writs',
    author: 'ExamRatio Constitutional Law Panel',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Indian Polity',
    examFocus: 'SSC CGL, CPO, UP Police, Bihar SI & UPSSSC',
    topic: 'Constitution & Governance',
    difficulty: 'Medium',
    version: 'v3.0',
    isFree: false,
    language: 'English + Article Matrix',
    description:
      'Clear constitutional guide covering Preamble, Constitutional Borrowings, Parts I-XXII, 12 Schedules, Fundamental Rights vs DPSP, 5 Writs, Parliament & Major Amendments.',
    coverImageUrl: '/media/books/humanities_india.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Fundamental Rights, 5 Writs & Constitutional Amendments',
        definitionBox: '5 Writs (Art 32 & 226): Habeas Corpus, Mandamus, Prohibition, Certiorari, Quo Warranto.',
        bullets: [
          '42nd Amendment (1976): Added Socialist, Secular, Integrity to Preamble + 10 Fundamental Duties (Art 51A).',
          '44th Amendment (1978): Removed Right to Property from Fundamental Rights to Legal Right (Art 300A).',
          '73rd Amendment (1992): Panchayati Raj (11th Schedule); 74th Amendment: Urban Local Bodies (12th Schedule).',
          '101st Amendment: Goods and Services Tax (Art 279A GST Council).',
        ],
        comparisonTable: {
          headers: ['Borrowed Feature', 'Source Constitution'],
          rows: [
            ['Fundamental Rights & Judicial Review', 'USA'],
            ['Directive Principles (DPSP) & Election of President', 'Ireland'],
            ['Parliamentary System, Single Citizenship & Writs', 'UK'],
            ['Concurrent List & Joint Sitting', 'Australia'],
          ],
        },
        workedExamples: ['Money Bill (Art 110) can be introduced ONLY in Lok Sabha with prior Presidential recommendation.'],
        mcqs: [
          {
            question: 'Which Article empowers the President to proclaim a Financial Emergency in India?',
            options: ['Article 360', 'Article 352', 'Article 356', 'Article 368'],
            correctIndex: 0,
            explanation: 'Art 352 = National Emergency, Art 356 = President Rule, Art 360 = Financial Emergency.',
          },
        ],
        summaryNotes: ['Joint Sitting (Art 108) is summoned by President and presided by Lok Sabha Speaker (Art 118).'],
      },
    ],
  },
  {
    id: 'book_economics_rbi_11',
    title: 'Indian Economy, RBI Monetary Policy, Budget & Five-Year Plans',
    author: 'ExamRatio Economics Faculty',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Indian Economy',
    examFocus: 'SSC CGL, CHSL, Banking PO/Clerk & UPSSSC',
    topic: 'Macroeconomics & Banking',
    difficulty: 'Medium',
    version: 'v3.0',
    isFree: false,
    language: 'English',
    description:
      'Focused Indian Economy volume explaining Repo/Reverse Repo/CRR/SLR, GDP vs GNP, NITI Aayog, Five-Year Plan models, Union Budget Deficits & GST structure.',
    coverImageUrl: '/media/news/economy_rbi.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Monetary Policy Tools, Banking & National Income',
        definitionBox: 'GDP = Total Final Output within Domestic Territory | GNP = GDP + Net Factor Income from Abroad (NFIA)',
        bullets: [
          'Repo Rate: Rate at which RBI lends short-term funds to banks against govt securities.',
          'CRR (Cash Reserve Ratio): Mandatory cash share kept by banks with RBI (no interest earned).',
          'Five-Year Plans: 1st (Harrod-Domar - Agriculture), 2nd (Mahalanobis - Heavy Industry). Replaced by NITI Aayog (1 Jan 2015).',
          'Fiscal Deficit = Total Expenditure - (Revenue Receipts + Non-Debt Capital Receipts).',
        ],
        workedExamples: ['Inflation Control: Increasing Repo Rate & CRR tightens money supply and cools inflation.'],
        mcqs: [
          {
            question: 'Which committee recommended the establishment of the Reserve Bank of India (1935)?',
            options: ['Hilton Young Commission', 'Narasimham Committee', 'Kelkar Task Force', 'Sarkaria Commission'],
            correctIndex: 0,
            explanation: 'RBI was established on 1 April 1935 based on Hilton Young Commission (1926) recommendations.',
          },
        ],
        summaryNotes: ['Distinguish Revenue Deficit, Fiscal Deficit, and Primary Deficit (Fiscal Deficit minus Interest Payments).'],
      },
    ],
  },
  {
    id: 'book_science_ncert_04',
    title: 'NCERT-Aligned General Science Complete Companion',
    author: 'ExamRatio STEM Curriculum Team',
    publisher: 'ExamRatio Open Reference Edition',
    licenseType: 'Authorized Open Study Resource',
    category: 'General Science',
    examFocus: 'RRB ALP, Technician, Group D, NTPC & SSC CGL',
    topic: 'Integrated Science (NCERT 6–10)',
    difficulty: 'Medium',
    version: 'v3.2',
    isFree: true,
    language: 'English + Formula Charts',
    description:
      'FREE NCERT Class 6-10 Science revision book covering SI Units, Optics, Alloys, pH Values, Cell Organelles, Vitamins & Human Systems.',
    coverImageUrl: '/media/books/gk_science.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Essential SI Units, Alloys, Vitamins & Human Physiology',
        definitionBox: 'Ohm Law: V = I x R | Power: P = V x I = I^2R | Universal RBC Donor: O-negative | Universal Recipient: AB-positive',
        bullets: [
          'SI Units: Force = Newton, Work/Energy = Joule, Pressure = Pascal, Resistance = Ohm, Charge = Coulomb.',
          'Alloys: Brass = Cu + Zn; Bronze = Cu + Sn; Solder = Pb + Sn; Stainless Steel = Fe + Cr + Ni + C.',
          'Vitamins: A (Retinol - Night Blindness), B1 (Thiamine - Beriberi), C (Ascorbic Acid - Scurvy), D (Calciferol - Rickets), K (Clotting).',
        ],
        workedExamples: ['Numerical: 6 Ohm and 3 Ohm in parallel -> Req = (6 x 3)/(6 + 3) = 2 Ohm.'],
        summaryNotes: ['Revise pH scale extremes (Gastric Juice ~1.5, Blood 7.4, Milk of Magnesia 10.5).'],
      },
    ],
  },
  {
    id: 'book_physics_optics_05',
    title: 'Railway & SSC Physics: Electricity, Optics, Motion & Thermodynamics',
    author: 'ExamRatio Physics Faculty',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Physics',
    examFocus: 'RRB ALP CBT-2, Technician Grade I/III & SSC CGL',
    topic: 'Optics, Circuits & Mechanics',
    difficulty: 'Medium',
    version: 'v2.4',
    isFree: false,
    language: 'English + Numericals',
    description:
      'Complete Physics textbook dedicated to mirrors & lenses, TIR, Ohm Law circuits, Fleming rules, Newton Laws, Kepler planetary motion & heat units.',
    coverImageUrl: '/media/books/gk_science.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Ray Optics, Mirrors, Lenses & Optical Fibres',
        definitionBox: 'Mirror Formula: 1/f = 1/v + 1/u | Lens Formula: 1/f = 1/v - 1/u | Lens Power (Dioptre): P = 1 / f(in metres)',
        bullets: [
          'Concave Mirror: Dentists, torch reflectors, solar furnaces (converging).',
          'Convex Mirror: Vehicle rear-view mirrors (always erect, diminished image, wide field).',
          'Total Internal Reflection (TIR): Diamond brilliance, optical fibres, desert mirage.',
        ],
        workedExamples: ['Convex lens focal length +25 cm -> P = 100 / 25 = +4.0 D.'],
        mcqs: [
          {
            question: 'What is the SI unit of Power of a Lens?',
            options: ['Dioptre', 'Watt', 'Tesla', 'Candela'],
            correctIndex: 0,
            explanation: 'Power P = 1/f(m), measured in Dioptres (D).',
          },
        ],
        summaryNotes: ['Blue sky = Scattering; Twinkling stars = Atmospheric Refraction; Rainbow = Dispersion + TIR + Refraction.'],
      },
    ],
  },
  {
    id: 'book_chemistry_reactions_06',
    title: 'Chemistry Formulae, Periodic Table, Acids, Bases & Metallurgy',
    author: 'ExamRatio Chemistry Department',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Chemistry',
    examFocus: 'RRB Group D, ALP, SSC CGL & Police Exams',
    topic: 'Inorganic & Everyday Chemistry',
    difficulty: 'Medium',
    version: 'v2.4',
    isFree: false,
    language: 'English + Chemical Equations',
    description:
      'Structured Chemistry textbook covering Modern Periodic Trends, pH of common items, Baking/Washing Soda, Plaster of Paris, Ores & Alloys.',
    coverImageUrl: '/media/books/gk_science.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Common Salts, Acids & Industrial Compounds',
        definitionBox: 'Gypsum: CaSO4.2H2O --(373K)--> Plaster of Paris: CaSO4.0.5H2O | Aqua Regia = 3 Conc. HCl : 1 Conc. HNO3',
        bullets: [
          'Baking Soda: NaHCO3 | Washing Soda: Na2CO3.10H2O | Bleaching Powder: CaOCl2 | Quick Lime: CaO.',
          'Natural Acids: Vinegar (Acetic), Lemon/Orange (Citric), Tamarind (Tartaric), Ant sting (Formic/Methanoic).',
          'Key Ores: Bauxite (Al), Haematite & Magnetite (Fe), Cinnabar (Hg), Galena (Pb).',
        ],
        workedExamples: ['Question: Neutral water at 25C has pH = 7; acid rain has pH < 5.6.'],
        summaryNotes: ['Remember Cinnabar = Mercury ore and Bauxite = Aluminium ore.'],
      },
    ],
  },
  {
    id: 'book_biology_anatomy_07',
    title: 'Biology Mastery: Cell Structure, Genetics, Diseases & Human Systems',
    author: 'ExamRatio Life Sciences Team',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Biology',
    examFocus: 'SSC CGL, CHSL, RRB NTPC, Group D & Bihar SI',
    topic: 'Human Physiology & Botany',
    difficulty: 'Medium',
    version: 'v2.3',
    isFree: false,
    language: 'English',
    description:
      'Complete Biology textbook detailing Cell Organelles, Photosynthesis vs Respiration, Endocrine Hormones, Blood Groups, Deficiency Diseases & Plant Tissues.',
    coverImageUrl: '/media/books/gk_science.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Cytology, Blood Circulation & Nervous Control',
        definitionBox: 'Mitochondria = ATP Synthesis | Ribosome = Protein Factory | Lysosome = Suicidal Bag | Xylem = Water, Phloem = Food',
        bullets: [
          'Brain Parts: Cerebrum (Memory/Thinking), Cerebellum (Balance/Posture), Medulla Oblongata (Heartbeat/Breathing).',
          'Glands: Pituitary = Master Gland; Thyroid = Thyroxine (Iodine); Pancreas = Insulin & Glucagon.',
        ],
        workedExamples: ['Fact Check: Heparin prevents blood clotting inside blood vessels; Vitamin K aids external clotting.'],
        summaryNotes: ['Revise Viral vs Bacterial vs Protozoan diseases table before exam.'],
      },
    ],
  },
  {
    id: 'book_computer_knowledge_14',
    title: 'Computer Knowledge & Cyber Awareness for SSC CGL Mains & Delhi Police',
    author: 'ExamRatio IT & Computing Faculty',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Computer Knowledge',
    examFocus: 'SSC CGL Tier-II, CHSL Mains, Delhi Police & IBPS RRB',
    topic: 'OS, Networking, MS Office & Shortcuts',
    difficulty: 'Easy',
    version: 'v2.4',
    isFree: false,
    language: 'English + Shortcut Tables',
    description:
      'Targeted Computer Awareness manual covering CPU Architecture, Memory Hierarchy, OSI 7 Layers, TCP/IP, Cyber Security, MS Word/Excel & Keyboard Shortcuts.',
    coverImageUrl: '/media/books/tech_languages.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Memory Hierarchy, OSI Layers, Protocols & MS Office Shortcuts',
        definitionBox: 'Fastest Memory Order: CPU Registers > Cache (SRAM) > Main RAM (DRAM) > SSD / HDD Secondary Storage',
        bullets: [
          'OSI Model 7 Layers (Bottom to Top): Physical, Data Link, Network (IP), Transport (TCP/UDP), Session, Presentation, Application (HTTP/SMTP).',
          'Port Numbers: HTTP = 80, HTTPS = 443, FTP = 20/21, SMTP = 25, DNS = 53.',
          'Excel Shortcuts: F2 (Edit Cell), Ctrl + ; (Current Date), Alt + = (AutoSum). Word: Ctrl + K (Hyperlink), Ctrl + H (Find & Replace).',
        ],
        workedExamples: ['Question: 1 Gigabyte (GB) = 1024 Megabytes (MB) = 2^30 Bytes. RAM is volatile; ROM is non-volatile.'],
        summaryNotes: ['Revise OSI Layer devices: Hub (Layer 1), Switch/Bridge (Layer 2), Router (Layer 3).'],
      },
    ],
  },
  {
    id: 'book_english_manual_05',
    title: 'SSC & Banking English Grammar, Vocabulary, Idioms & Error Spotting',
    author: 'ExamRatio Verbal Faculty',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'English',
    examFocus: 'SSC CGL, CHSL, CPO, MTS, Steno & IBPS',
    topic: 'Grammar Rules & High-Frequency Vocab',
    difficulty: 'All Levels',
    version: 'v3.0',
    isFree: false,
    language: 'English',
    description:
      'Rulebook covering Subject-Verb Agreement, Inversions, Active-Passive transformations, Direct-Indirect Speech & High-Frequency Exam Idioms and OWS.',
    coverImageUrl: '/media/books/tech_languages.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Subject-Verb Agreement, Inversion & Prepositions',
        definitionBox: 'Hardly / Scarcely ... WHEN | No sooner ... THAN | Neither A nor B + verb matching B',
        bullets: [
          'Collocations: Proficient IN, Accused OF, Comply WITH, Abstain FROM, Senior TO, Prefer TO.',
          'Active to Passive: V2 -> was/were + V3; Continuous -> being + V3; Perfect -> been + V3.',
        ],
        workedExamples: ['Error Fix: "Neither the captain nor the players WERE present" (matches plural "players").'],
        summaryNotes: ['Always match tense and nearest subject in Correlative Conjunction error questions.'],
      },
    ],
  },
  {
    id: 'book_hindi_vyakaran_13',
    title: 'Samanya Hindi Vyakaran: Sandhi, Samas, Ras, Alankar & Paryayvachi',
    author: 'ExamRatio Hindi Sahitya Desk',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Hindi',
    examFocus: 'UP Police Constable/SI, UPSSSC PET/Lekhpal & Bihar Police',
    topic: 'Hindi Grammar & Comprehension',
    difficulty: 'All Levels',
    version: 'v2.6',
    isFree: false,
    language: 'Bilingual (Devanagari Hindi + Rules)',
    description:
      'Complete Hindi grammar guide covering Varnamala, Sandhi (Swar, Vyanjan, Visarga), Samas types, Muhavare, Tatsam-Tadbhav, Ras, Chhand & Alankar.',
    coverImageUrl: '/media/books/tech_languages.jpg',
    chapters: [
      {
        heading: 'Chapter 1: संधि, समास एवं हिंदी व्याकरण के मुख्य नियम (Sandhi & Samas)',
        definitionBox: 'संधि प्रकार: स्वर संधि (दीर्घ, गुण, वृद्धि, यण, अयादि), व्यंजन संधि, विसर्ग संधि | समास के 6 मुख्य भेद होते हैं।',
        bullets: [
          'अव्ययीभाव समास: पहला पद प्रधान व अव्यय (जैसे: यथाशक्ति, प्रतिदिन, आजन्म)।',
          'तत्पुरुष समास: दूसरा पद प्रधान व कारक चिह्न का लोप (जैसे: राजपुत्र = राजा का पुत्र)।',
          'द्वंद्व समास: दोनों पद प्रधान (जैसे: माता-पिता, दिन-रात)। बहुव्रीहि समास: अन्य अर्थ प्रधान (जैसे: लंबोदर = गणेश)।',
        ],
        workedExamples: ['संधि उदाहरण: विद्यालय = विद्या + आलय (दीर्घ स्वर संधि); स्वागत = सु + आगत (यण संधि)।'],
        summaryNotes: ['तत्सम शब्द संस्कृत से ज्यों के त्यों आते हैं (अग्नि, दुग्ध), तद्भव परिवर्तित रूप होते हैं (आग, दूध)।'],
      },
    ],
  },
  {
    id: 'book_static_gk_15',
    title: 'Static GK Vault: UNESCO Sites, Folk Dances, Summits, Ramsar & Awards',
    author: 'ExamRatio Static GK Research Cell',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Static GK',
    examFocus: 'SSC CGL, CHSL, MTS, GD, RRB NTPC & State Police',
    topic: 'Static Fact Banks & Lists',
    difficulty: 'All Levels',
    version: 'v3.0',
    isFree: true,
    language: 'Bilingual Ready (EN + Fact Keys)',
    description:
      'FREE Static GK master handbook covering 43 UNESCO sites of India, Folk Dances & Festivals by state, Ramsar Wetlands, Padma/Nobel Awards, Sports Trophies & Firsts in India.',
    coverImageUrl: '/media/books/pyq_archive.jpg',
    chapters: [
      {
        heading: 'Chapter 1: State Folk Dances, Festivals, Ramsar Wetlands & UNESCO Sites',
        definitionBox: 'Recent UNESCO Additions: Moidams of Assam (2024), Santiniketan (WB), Hoysala Temples (Karnataka), Dholavira (Gujarat).',
        bullets: [
          'Folk Dances: Garba/Dandiya (Gujarat), Bihu/Bagurumba (Assam), Ghoomar/Kalbelia (Rajasthan), Lavani (Maharashtra), Cheraw Bamboo (Mizoram).',
          'Sports Trophies: Durand Cup & Santosh Trophy (Football), Thomas & Uber Cup (Badminton), Ranji & Deodhar (Cricket), Azlan Shah (Hockey).',
          'Firsts in India: First Bharat Ratna (1954 - Rajagopalachari, Radhakrishnan, C.V. Raman); First Jnanpith (G. Sankara Kurup).',
        ],
        comparisonTable: {
          headers: ['Harvest / Cultural Festival', 'Primary Indian State'],
          rows: [
            ['Hornbill Festival', 'Nagaland'],
            ['Pongal & Jallikattu', 'Tamil Nadu'],
            ['Losar & Hemis Tsechu', 'Ladakh / Sikkim'],
            ['Nuakhai & Ratha Yatra', 'Odisha'],
          ],
        },
        workedExamples: ['Chilika Lake (Odisha) and Keoladeo National Park (Rajasthan) were India’s first two Ramsar sites (1981).'],
        mcqs: [
          {
            question: 'Hornbill Festival is celebrated annually in which North-Eastern state of India?',
            options: ['Nagaland', 'Manipur', 'Mizoram', 'Arunachal Pradesh'],
            correctIndex: 0,
            explanation: 'Hornbill Festival (Festival of Festivals) takes place every December in Kisama Heritage Village, Nagaland.',
          },
        ],
        summaryNotes: ['Pair every UNESCO monument with its dynasty (Chola, Pallava, Chandela, Hoysala, Mughal).'],
      },
    ],
  },
  {
    id: 'book_current_affairs_16',
    title: 'Current Affairs & National Policies Annual Exam Review (SSC & RRB)',
    author: 'ExamRatio News & Research Desk',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Current Affairs',
    examFocus: 'SSC, Railway NTPC, Group D, Banking & State PSC',
    topic: 'Policy, Defence, Space, Economy & Sports',
    difficulty: 'All Levels',
    version: 'v3.0',
    isFree: true,
    language: 'Bilingual Friendly (EN + HI)',
    description:
      'FREE Current Affairs Exam Review handbook synthesizing Union Budget themes, ISRO/DRDO milestones, Defence exercises, Constitutional Appointments, Indexes & Major Summits.',
    coverImageUrl: '/media/news/national_policy.jpg',
    chapters: [
      {
        heading: 'Chapter 1: Framework for Current Affairs — Static + Dynamic Exam Mapping',
        definitionBox: 'Rule of 4: For every headline, note WHO (Person/Ministry), WHERE (Venue/Launch Site), WHAT (Objective/Metric), and STATIC LINK (Article/Treaty).',
        bullets: [
          'Defence Exercises: Yudh Abhyas & Malabar (India-USA), Varuna/Shakti/Garuda (France), Dharma Guardian (Japan), Indra (Russia), Surya Kiran (Nepal).',
          'Space Missions Framework: Launch Vehicle (LVM3 / PSLV / GSLV), Sriharikota SDSC SHAR pad, Orbit type (LEO / GEO / L1), and Scientific Payload.',
          'Important Indexes Checklist: Publishing Organization (WEF, UNDP, WIPO, SIPRI), India’s Rank, and Top-Ranked Country.',
        ],
        comparisonTable: {
          headers: ['Major Bilateral Exercise', 'Partner Nation & Service'],
          rows: [
            ['Garuda Shakti / Samudra Shakti', 'Indonesia (Army / Navy)'],
            ['SLINEX & Mitra Shakti', 'Sri Lanka'],
            ['SIMBEX & Bold Kurukshetra', 'Singapore'],
            ['Kazind', 'Kazakhstan'],
          ],
        },
        workedExamples: ['Use Daily, Weekly, Monthly, and 6-Month PDFs inside Current Affairs Hub alongside this framework book.'],
        mcqs: [
          {
            question: 'Satish Dhawan Space Centre (SDSC SHAR), India’s primary orbital launchport, is located in which state?',
            options: ['Andhra Pradesh', 'Odisha', 'Tamil Nadu', 'Kerala'],
            correctIndex: 0,
            explanation: 'SDSC SHAR is situated at Sriharikota, Tirupati district, Andhra Pradesh.',
          },
        ],
        summaryNotes: ['Revise Weekly & Monthly Current Affairs PDFs on Sundays and solve 30 CA MCQs per week.'],
      },
    ],
  },
  {
    id: 'book_pyq_archive_06',
    title: 'Master 21-Exam SSC, Railway & Police PYQ Blueprint Compendium',
    author: 'ExamRatio PYQ Verification Team',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Static GK',
    examFocus: 'All 21 SSC, Railway, Police & Banking Exams',
    topic: 'Exam Blueprint & Pattern Analysis',
    difficulty: 'All Levels',
    version: 'v3.1',
    isFree: false,
    language: 'English + Exam Analysis',
    description:
      'Consolidated shift-analysis compendium across SSC CGL, CHSL, MTS, GD, CPO, RRB NTPC, Group D, ALP, UP Police, UPSSSC & Bihar SI.',
    coverImageUrl: '/media/books/pyq_archive.jpg',
    chapters: [
      {
        heading: 'Chapter 1: SSC, Railway & State Police Weightage Blueprint (2024–2025)',
        definitionBox: 'SSC MTS Special Rule: Session I (Maths + Reasoning) has ZERO negative marking; Session II (GA + English) has -1 negative marking!',
        bullets: [
          'SSC CGL / CHSL Tier-I: 100 Qs (25 each section), 60 mins, +2 / -0.50.',
          'RRB NTPC CBT-1: 100 Qs (40 GA, 30 Maths, 30 Reasoning), 90 mins, +1 / -1/3rd.',
          'UP Police Constable: 150 Qs (38 GK, 37 Hindi, 38 Maths, 37 Reasoning), 120 mins, +2 / -0.50.',
        ],
        workedExamples: ['High-Repeat Trend: Percentage, Ratio, Syllogism & Fundamental Rights account for >40% of scoring edge.'],
        summaryNotes: ['Always verify section-specific negative marking before attempting guesswork.'],
      },
    ],
  },
  {
    id: 'book_chapterwise_drill_07',
    title: 'Chapter-wise High-Speed Practice Workbook: Quant, Reasoning & Science',
    author: 'ExamRatio Test Engineering Group',
    publisher: 'ExamRatio Academic Press',
    licenseType: 'ExamRatio Authorized Edition',
    category: 'Mathematics',
    examFocus: 'Topic-Wise Accuracy Booster (SSC & RRB)',
    topic: 'Multi-Subject Speed Drills',
    difficulty: 'Hard',
    version: 'v2.5',
    isFree: false,
    language: 'English + Complete Solutions',
    description:
      'High-speed chapter-wise practice drills with verified answer keys, time-budget tips, and calculation benchmarks.',
    coverImageUrl: '/media/books/maths.jpg',
    chapters: [
      {
        heading: 'Module 1: Quantitative, Reasoning & Science Speed Drills',
        definitionBox: 'Speed Benchmark: Target <= 40s for Reasoning, <= 55s for Maths, <= 18s for GK & Science.',
        bullets: [
          'Polygon Exterior Angle = 180 - Interior Angle; Number of sides n = 360 / Exterior Angle.',
          'Unit Digit Cyclicity: 7^105 -> Remainder 1 mod 4 -> Unit digit = 7.',
        ],
        workedExamples: ['Interior angle 135 deg -> Exterior 45 deg -> 360/45 = 8 sides (Octagon).'],
        summaryNotes: ['Pair each chapter drill here with the interactive 20/50/100 Q Topic-wise Practice arena.'],
      },
    ],
  },
];

export async function generateAuthorizedBookPdfBytes(
  book: BookSeedDef
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(book.title);
  pdfDoc.setAuthor(book.author);
  pdfDoc.setSubject(`${book.category} - ${book.licenseType}`);

  const fonts = await createPdfFontPack(pdfDoc);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  const drawBar = (p: PDFPage, pageNum: number) => {
    p.drawRectangle({
      x: 0,
      y: pageHeight - 36,
      width: pageWidth,
      height: 36,
      color: rgb(0.05, 0.06, 0.1),
    });
    drawMixedText(p, `EXAMRATIO DIGITAL LIBRARY  |  ${book.category.toUpperCase()} (${book.version})`, {
      x: marginX,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(1, 0.84, 0),
      fonts,
    });
    drawMixedText(p, `Page ${pageNum}`, {
      x: pageWidth - marginX - 46,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(0.9, 0.92, 0.96),
      fonts,
    });
  };

  // POSTER 1: Opening Full-Page Promotional Poster
  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'opening',
    contextTitle: book.title,
    subtitle: `${book.category} · ${book.examFocus} · ${book.isFree ? 'FREE LIBRARY EDITION' : 'PREMIUM LIBRARY EDITION'}`,
  });

  // Page 2: Illustrated Digital Book Cover & Table of Contents
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  drawBar(page, pdfDoc.getPageCount());
  let y = pageHeight - 62;

  const ensureSpace = (needed: number) => {
    if (y - needed < 50) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawBar(page, pdfDoc.getPageCount());
      y = pageHeight - 58;
    }
  };

  // Colourful Book Cover Card
  page.drawRectangle({
    x: marginX,
    y: y - 146,
    width: contentWidth,
    height: 148,
    color: rgb(0.97, 0.96, 0.91),
    borderColor: rgb(0.84, 0.70, 0.08),
    borderWidth: 1.6,
  });
  page.drawRectangle({
    x: marginX,
    y: y - 146,
    width: 8,
    height: 148,
    color: book.isFree ? rgb(0.06, 0.52, 0.24) : rgb(0.10, 0.26, 0.64),
  });

  drawMixedText(page, `${book.isFree ? 'FREE DIGITAL LIBRARY' : 'PREMIUM DIGITAL LIBRARY'}  |  ${book.category.toUpperCase()}  |  ${book.version}`, {
    x: marginX + 18,
    y: y - 18,
    size: 8.5,
    bold: true,
    color: book.isFree ? rgb(0.06, 0.48, 0.20) : rgb(0.10, 0.26, 0.64),
    fonts,
  });

  const titleLines = wrapMixedLines(book.title, contentWidth - 36, 13.5, true, fonts);
  let ty = y - 38;
  for (const tl of titleLines.slice(0, 2)) {
    drawMixedText(page, tl, {
      x: marginX + 18,
      y: ty,
      size: 13.5,
      bold: true,
      color: rgb(0.06, 0.07, 0.1),
      fonts,
    });
    ty -= 18;
  }

  drawMixedText(page, `Author: ${book.author}  |  Publisher: ${book.publisher}`, {
    x: marginX + 18,
    y: ty - 4,
    size: 8.8,
    bold: true,
    color: rgb(0.22, 0.25, 0.32),
    fonts,
  });
  drawMixedText(page, `Exam Focus: ${book.examFocus}  |  Topic: ${book.topic}  |  Level: ${book.difficulty}`, {
    x: marginX + 18,
    y: ty - 20,
    size: 8.6,
    bold: false,
    color: rgb(0.28, 0.22, 0.04),
    fonts,
  });
  drawMixedText(page, `License: ${book.licenseType}  |  Language: ${book.language}`, {
    x: marginX + 18,
    y: ty - 36,
    size: 8.4,
    bold: true,
    color: rgb(0.08, 0.40, 0.18),
    fonts,
  });
  y -= 166;

  // Preface / Study Overview
  drawMixedText(page, 'STUDY OVERVIEW & HOW TO USE THIS TEXTBOOK', {
    x: marginX,
    y,
    size: 10,
    bold: true,
    color: rgb(0.08, 0.12, 0.20),
    fonts,
  });
  y -= 16;
  for (const line of wrapMixedLines(book.description, contentWidth, 9, false, fonts)) {
    drawMixedText(page, line, {
      x: marginX,
      y,
      size: 9,
      bold: false,
      color: rgb(0.20, 0.23, 0.28),
      fonts,
    });
    y -= 13;
  }
  y -= 12;

  // Table of Contents Box
  page.drawRectangle({
    x: marginX,
    y: y - (28 + book.chapters.length * 16),
    width: contentWidth,
    height: 28 + book.chapters.length * 16,
    color: rgb(0.95, 0.97, 1.0),
    borderColor: rgb(0.78, 0.85, 0.95),
    borderWidth: 0.9,
  });
  drawMixedText(page, 'TABLE OF CONTENTS', {
    x: marginX + 12,
    y: y - 16,
    size: 9.5,
    bold: true,
    color: rgb(0.08, 0.22, 0.56),
    fonts,
  });
  let tocY = y - 32;
  book.chapters.forEach((ch, idx) => {
    drawMixedText(page, `${idx + 1}. ${ch.heading}`, {
      x: marginX + 16,
      y: tocY,
      size: 8.8,
      bold: false,
      color: rgb(0.12, 0.16, 0.24),
      fonts,
    });
    tocY -= 15;
  });
  y -= 42 + book.chapters.length * 16;

  const midChapterIdx = Math.max(1, Math.floor(book.chapters.length / 2));
  let midPosterAdded = false;

  // Render Multi-Chapter Colourful Textbook Content
  book.chapters.forEach((ch, chIdx) => {
    if (!midPosterAdded && chIdx === midChapterIdx && book.chapters.length >= 2) {
      midPosterAdded = true;
      drawExamRatioPosterPage(pdfDoc, fonts, {
        variant: 'mid',
        contextTitle: book.title,
        subtitle: `Halfway Through ${book.category} — Master Concepts & Solve Topic Mocks in ExamRatio`,
      });
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawBar(page, pdfDoc.getPageCount());
      y = pageHeight - 58;
    }

    ensureSpace(88);
    // Coloured Chapter Header Banner
    page.drawRectangle({
      x: marginX,
      y: y - 22,
      width: contentWidth,
      height: 24,
      color: rgb(0.08, 0.16, 0.36),
    });
    drawMixedText(page, ch.heading, {
      x: marginX + 10,
      y: y - 15,
      size: 10.2,
      bold: true,
      color: rgb(1, 0.84, 0),
      fonts,
    });
    y -= 34;

    // Coloured Definition / Formula Callout Box
    if (ch.definitionBox) {
      const defLines = wrapMixedLines(ch.definitionBox, contentWidth - 22, 8.8, true, fonts);
      const boxH = defLines.length * 13 + 12;
      ensureSpace(boxH + 10);
      page.drawRectangle({
        x: marginX,
        y: y - boxH,
        width: contentWidth,
        height: boxH,
        color: rgb(1.0, 0.98, 0.88),
        borderColor: rgb(0.88, 0.68, 0.08),
        borderWidth: 1,
      });
      page.drawRectangle({
        x: marginX,
        y: y - boxH,
        width: 4,
        height: boxH,
        color: rgb(0.85, 0.60, 0.02),
      });
      let dy = y - 14;
      for (const dl of defLines) {
        drawMixedText(page, dl, {
          x: marginX + 12,
          y: dy,
          size: 8.8,
          bold: true,
          color: rgb(0.32, 0.20, 0.02),
          fonts,
        });
        dy -= 13;
      }
      y -= boxH + 10;
    }

    // Core Concepts & Notes
    for (const b of ch.bullets) {
      const lines = wrapMixedLines(`* ${b}`, contentWidth - 10, 9, false, fonts);
      ensureSpace(lines.length * 13 + 6);
      for (let li = 0; li < lines.length; li++) {
        drawMixedText(page, lines[li], {
          x: marginX + (li === 0 ? 0 : 10),
          y,
          size: 9,
          bold: false,
          color: rgb(0.14, 0.17, 0.22),
          fonts,
        });
        y -= 13;
      }
      y -= 4;
    }

    // Comparison Table
    if (ch.comparisonTable && ch.comparisonTable.rows.length > 0) {
      const colHalf = contentWidth / 2;
      const rowH = 20;
      const totalTableH = (ch.comparisonTable.rows.length + 1) * rowH;
      ensureSpace(totalTableH + 14);
      // Table Header
      page.drawRectangle({
        x: marginX,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: rgb(0.12, 0.24, 0.52),
      });
      drawMixedText(page, ch.comparisonTable.headers[0], {
        x: marginX + 8,
        y: y - 14,
        size: 8.6,
        bold: true,
        color: rgb(1, 1, 1),
        fonts,
      });
      drawMixedText(page, ch.comparisonTable.headers[1], {
        x: marginX + colHalf + 8,
        y: y - 14,
        size: 8.6,
        bold: true,
        color: rgb(1, 1, 1),
        fonts,
      });
      y -= rowH;

      ch.comparisonTable.rows.forEach((row, rIdx) => {
        page.drawRectangle({
          x: marginX,
          y: y - rowH,
          width: contentWidth,
          height: rowH,
          color: rIdx % 2 === 0 ? rgb(0.95, 0.97, 1) : rgb(0.99, 0.99, 1),
          borderColor: rgb(0.82, 0.86, 0.92),
          borderWidth: 0.6,
        });
        drawMixedText(page, row[0].slice(0, 42), {
          x: marginX + 8,
          y: y - 14,
          size: 8.3,
          bold: true,
          color: rgb(0.10, 0.14, 0.24),
          fonts,
        });
        drawMixedText(page, row[1].slice(0, 44), {
          x: marginX + colHalf + 8,
          y: y - 14,
          size: 8.3,
          bold: false,
          color: rgb(0.08, 0.36, 0.16),
          fonts,
        });
        y -= rowH;
      });
      y -= 10;
    }

    // Worked Examples
    if (ch.workedExamples.length > 0) {
      ensureSpace(34);
      drawMixedText(page, 'WORKED EXAMPLES & EXAM APPLICATIONS:', {
        x: marginX,
        y,
        size: 9.2,
        bold: true,
        color: rgb(0.06, 0.42, 0.18),
        fonts,
      });
      y -= 14;
      for (const ex of ch.workedExamples) {
        const lines = wrapMixedLines(ex, contentWidth - 16, 8.8, false, fonts);
        ensureSpace(lines.length * 13 + 6);
        for (const l of lines) {
          drawMixedText(page, l, {
            x: marginX + 10,
            y,
            size: 8.8,
            bold: false,
            color: rgb(0.10, 0.24, 0.16),
            fonts,
          });
          y -= 13;
        }
        y -= 4;
      }
    }

    // Objective Chapter Practice MCQs + Keys & Explanations
    if (ch.mcqs && ch.mcqs.length > 0) {
      ensureSpace(36);
      drawMixedText(page, 'CHAPTER OBJECTIVE PRACTICE QUESTIONS & SOLUTIONS:', {
        x: marginX,
        y,
        size: 9.2,
        bold: true,
        color: rgb(0.09, 0.24, 0.58),
        fonts,
      });
      y -= 14;
      const letters = ['A', 'B', 'C', 'D'];
      ch.mcqs.forEach((m, mi) => {
        const mLines = wrapMixedLines(`Q${mi + 1}. ${m.question}`, contentWidth - 16, 8.8, true, fonts);
        ensureSpace(mLines.length * 13 + 46);
        for (const ml of mLines) {
          drawMixedText(page, ml, {
            x: marginX + 8,
            y,
            size: 8.8,
            bold: true,
            color: rgb(0.08, 0.20, 0.50),
            fonts,
          });
          y -= 13;
        }
        m.options.forEach((op, oi) => {
          const cx = oi % 2 === 0 ? marginX + 14 : marginX + contentWidth / 2;
          drawMixedText(page, `(${letters[oi]}) ${op.slice(0, 36)}`, {
            x: cx,
            y,
            size: 8.4,
            bold: false,
            color: rgb(0.08, 0.09, 0.12),
            fonts,
          });
          if (oi % 2 === 1) y -= 13;
        });
        const expLine = `Ans: (${letters[m.correctIndex]}) — ${m.explanation}`;
        for (const el of wrapMixedLines(expLine, contentWidth - 18, 8.2, false, fonts)) {
          ensureSpace(13);
          drawMixedText(page, el, {
            x: marginX + 12,
            y,
            size: 8.2,
            bold: false,
            color: rgb(0.06, 0.42, 0.18),
            fonts,
          });
          y -= 12;
        }
        y -= 6;
      });
    }

    // Subjective Q&A + Chapter Summary
    if (ch.subjectiveQa && ch.subjectiveQa.length > 0) {
      for (const sq of ch.subjectiveQa) {
        const lines = wrapMixedLines(`Concept Q&A: ${sq.q} -> ${sq.a}`, contentWidth - 10, 8.6, false, fonts);
        ensureSpace(lines.length * 13 + 8);
        for (const l of lines) {
          drawMixedText(page, l, {
            x: marginX + 6,
            y,
            size: 8.6,
            bold: false,
            color: rgb(0.18, 0.20, 0.26),
            fonts,
          });
          y -= 13;
        }
      }
    }

    if (ch.summaryNotes && ch.summaryNotes.length > 0) {
      ensureSpace(34);
      drawMixedText(page, 'Chapter Summary & Rapid Revision Takeaways:', {
        x: marginX,
        y,
        size: 8.8,
        bold: true,
        color: rgb(0.48, 0.24, 0.04),
        fonts,
      });
      y -= 13;
      for (const sn of ch.summaryNotes) {
        for (const sl of wrapMixedLines(`- ${sn}`, contentWidth - 14, 8.5, false, fonts)) {
          ensureSpace(13);
          drawMixedText(page, sl, {
            x: marginX + 8,
            y,
            size: 8.5,
            bold: false,
            color: rgb(0.22, 0.24, 0.29),
            fonts,
          });
          y -= 12;
        }
      }
    }

    y -= 10;
  });

  if (!midPosterAdded) {
    drawExamRatioPosterPage(pdfDoc, fonts, {
      variant: 'mid',
      contextTitle: book.title,
      subtitle: `${book.category} Mastery Notes — Read, Practice & Revise in ExamRatio`,
    });
  }

  // Rapid Revision & Study Checklist Page
  page = pdfDoc.addPage([pageWidth, pageHeight]);
  drawBar(page, pdfDoc.getPageCount());
  y = pageHeight - 62;
  drawMixedText(page, `RAPID REVISION CHECKLIST — ${book.category.toUpperCase()}`, {
    x: marginX,
    y,
    size: 11,
    bold: true,
    color: rgb(0.07, 0.09, 0.15),
    fonts,
  });
  y -= 18;

  const checklist = [
    '1. Revise all highlighted definition boxes and comparison tables daily for 15 minutes before CBT mocks.',
    '2. Bookmark important chapter pages inside the ExamRatio HD Reader to resume instantly.',
    '3. Attempt 20 / 50 / 100 question Topic-Wise Practice tests right after completing each chapter.',
    '4. Cross-check PYQ trends across 2021-2025 Previous Year Complete Question Papers.',
    '5. Published by ExamRatio Academic Press — Authorized Digital Study Edition.',
  ];
  for (const item of checklist) {
    for (const l of wrapMixedLines(item, contentWidth, 9.2, false, fonts)) {
      drawMixedText(page, l, {
        x: marginX,
        y,
        size: 9.2,
        bold: false,
        color: rgb(0.2, 0.23, 0.28),
        fonts,
      });
      y -= 14;
    }
    y -= 4;
  }

  // POSTER 3: Closing Full-Page Promotional Poster
  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'closing',
    contextTitle: book.title,
    subtitle: 'Continue Learning With ExamRatio Topic-Wise Practice, PYQs & Veda AI',
  });

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    if (idx === 0 || idx === pages.length - 1) return;
    p.drawText(
      toPdfWinAnsi(
        `${book.licenseType} (${book.version})  |  ExamRatio Digital Library  |  Page ${idx + 1} of ${pages.length}`
      ),
      {
        x: marginX,
        y: 20,
        size: 7.4,
        font: fonts.en,
        color: rgb(0.45, 0.48, 0.54),
      }
    );
  });

  const bytes = await pdfDoc.save();
  return { bytes, pageCount: pages.length };
}

export async function runPyqPaperQualityCheck(params: {
  absPdfPath: string;
  expectedQuestions: number;
  missingPagesCount?: number;
  questions: PyqPaperQuestion[];
  declaredHasAnswerKey?: boolean;
  declaredHasExplanations?: boolean;
  declaredHasHindi?: boolean;
}): Promise<PdfQualityCheckReport> {
  const issues: string[] = [];
  let pdfReadable = false;
  let actualPdfPages = 0;

  if (!params.absPdfPath || !fs.existsSync(params.absPdfPath)) {
    issues.push('PDF file is missing on server storage.');
  } else {
    try {
      const buf = fs.readFileSync(params.absPdfPath);
      if (buf.byteLength < 100 || !buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        issues.push('PDF header signature (%PDF-) is invalid or file is corrupted.');
      } else {
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        actualPdfPages = doc.getPageCount();
        pdfReadable = actualPdfPages > 0;
        if (!pdfReadable) issues.push('PDF contains 0 readable pages.');
      }
    } catch {
      issues.push('PDF failed structural parse verification.');
    }
  }

  const missingPagesCount = Math.max(0, Number(params.missingPagesCount) || 0);
  if (missingPagesCount > 0) {
    issues.push(`${missingPagesCount} missing or unreadable page(s) reported.`);
  }

  const rawQs = Array.isArray(params.questions) ? params.questions : [];
  const seenStemKeys = new Set<string>();
  const qs: PyqPaperQuestion[] = [];
  for (const q of rawQs) {
    const stemKey = String(q?.questionEn || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (stemKey && seenStemKeys.has(stemKey)) {
      issues.push(`Duplicate question detected: "${String(q?.questionEn || '').slice(0, 48)}..."`);
      continue;
    }
    if (stemKey) seenStemKeys.add(stemKey);
    qs.push(q);
  }
  const expectedQuestions = Math.max(100, Number(params.expectedQuestions) || 100);
  const actualQuestions = qs.length;

  let hasAllOptions = qs.length > 0;
  let hasAnswerKey = qs.length > 0;
  let hasExplanations = qs.length > 0;
  let hasMathSolutions = true;
  let hasHindiSupport = qs.length > 0;

  if (qs.length === 0) {
    hasAllOptions = false;
    hasAnswerKey = Boolean(params.declaredHasAnswerKey);
    hasExplanations = Boolean(params.declaredHasExplanations);
    hasHindiSupport = Boolean(params.declaredHasHindi);
    issues.push('No verified structured Q&A sheet attached yet; minimum 100 unique questions required.');
  } else {
    if (actualQuestions < expectedQuestions || actualQuestions < 100) {
      issues.push(
        `Question count below minimum 100 requirement: expected ${expectedQuestions} unique questions, only ${actualQuestions} loaded.`
      );
    }

    qs.forEach((q, idx) => {
      const qNo = q.questionNo || idx + 1;
      if (!q.questionEn || q.questionEn.trim().length < 6) {
        issues.push(`Q${qNo}: English question prompt is empty or truncated.`);
      }
      if (
        !Array.isArray(q.optionsEn) ||
        q.optionsEn.length !== 4 ||
        q.optionsEn.some((o) => !String(o || '').trim())
      ) {
        hasAllOptions = false;
        issues.push(`Q${qNo}: Missing one or more of the 4 answer options.`);
      }
      if (typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex > 3) {
        hasAnswerKey = false;
        issues.push(`Q${qNo}: Correct answer index missing or invalid.`);
      }
      if (!q.explanationEn || q.explanationEn.trim().length < 5) {
        hasExplanations = false;
        issues.push(`Q${qNo}: Answer explanation is missing.`);
      }
      if (q.subject === 'maths' && (!q.mathStepsEn || q.mathStepsEn.trim().length < 10)) {
        hasMathSolutions = false;
        issues.push(`Q${qNo} (Maths): Step-by-step calculation missing.`);
      }
      if (!q.questionHi || q.questionHi.trim().length < 4) {
        hasHindiSupport = false;
      }
    });
  }

  const isComplete =
    pdfReadable &&
    missingPagesCount === 0 &&
    qs.length >= 100 &&
    actualQuestions >= expectedQuestions &&
    hasAllOptions &&
    hasAnswerKey &&
    hasExplanations &&
    hasMathSolutions &&
    issues.length === 0;

  const completenessStatus: CompletenessStatus = isComplete
    ? 'complete'
    : qs.length > 0 || pdfReadable
    ? 'partial'
    : 'unverified';

  return {
    verified: isComplete,
    completenessStatus,
    expectedQuestions,
    actualQuestions,
    missingPagesCount,
    pdfReadable,
    actualPdfPages,
    hasAllOptions,
    hasAnswerKey,
    hasExplanations,
    hasMathSolutions,
    hasHindiSupport,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
