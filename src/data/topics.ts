import type { DifficultyLevel, ExamGroup, Language, SubjectKey } from '../types/exam.ts';

export interface SubjectMeta {
  key: SubjectKey;
  labelEn: string;
  labelHi: string;
  labelBn: string;
  labelTa: string;
  shortEn: string;
  shortHi: string;
  shortBn: string;
  shortTa: string;
  descriptionEn: string;
  descriptionHi: string;
  descriptionBn: string;
  descriptionTa: string;
  topics: string[];
}

export const SUBJECTS: SubjectMeta[] = [
  {
    key: 'maths',
    labelEn: 'Mathematics',
    labelHi: 'गणित',
    labelBn: 'গণিত',
    labelTa: 'கணிதம்',
    shortEn: 'Maths',
    shortHi: 'गणित',
    shortBn: 'গণিত',
    shortTa: 'கணிதம்',
    descriptionEn: 'Arithmetic & Advanced Quantitative Aptitude',
    descriptionHi: 'अंकगणित एवं उन्नत गणित अभ्यास',
    descriptionBn: 'পাটিগণিত ও উচ্চতর গণিত অনুশীলন',
    descriptionTa: 'எண்கணிதம் & உயர் கணிதப் பயிற்சி',
    topics: [
      'Percentage',
      'Profit and Loss',
      'Ratio',
      'Average',
      'Time and Work',
      'Time and Distance',
      'SI and CI',
      'Algebra',
      'Geometry',
      'Mensuration',
      'Trigonometry',
      'Number System',
    ],
  },
  {
    key: 'reasoning',
    labelEn: 'Reasoning',
    labelHi: 'तर्कशक्ति',
    labelBn: 'রিজনিং',
    labelTa: 'தர்க்க அறிவு',
    shortEn: 'Reasoning',
    shortHi: 'रीजनिंग',
    shortBn: 'রিজনিং',
    shortTa: 'தர்க்கம்',
    descriptionEn: 'Verbal, Analytical & Non-Verbal Intelligence',
    descriptionHi: 'शाब्दिक, विश्लेषणात्मक एवं अशाब्दिक तर्कशक्ति',
    descriptionBn: 'মৌখিক, বিশ্লেষণাত্মক ও নন-ভার্বাল যুক্তিবিজ্ঞান',
    descriptionTa: 'சொல், பகுப்பாய்வு & காட்சித் தர்க்கம்',
    topics: [
      'Analogy',
      'Classification',
      'Number Series',
      'Alphabet Series',
      'Coding-Decoding',
      'Blood Relations',
      'Direction',
      'Ranking',
      'Syllogism',
      'Venn Diagrams',
      'Missing Numbers',
      'Non-Verbal Reasoning',
    ],
  },
  {
    key: 'gk',
    labelEn: 'General Awareness',
    labelHi: 'सामान्य ज्ञान',
    labelBn: 'সাধারণ জ্ঞান',
    labelTa: 'பொது அறிவு',
    shortEn: 'GK & GA',
    shortHi: 'सामान्य ज्ञान',
    shortBn: 'সাধারণ জ্ঞান',
    shortTa: 'பொது அறிவு',
    descriptionEn: 'History, Geography, Polity, Economy & Current Affairs',
    descriptionHi: 'इतिहास, भूगोल, राजव्यवस्था, अर्थशास्त्र व समसामयिकी',
    descriptionBn: 'ইতিহাস, ভূগোল, সংবিধান, অর্থনীতি ও সাম্প্রতিকী',
    descriptionTa: 'வரலாறு, புவியியல், அரசியலமைப்பு, பொருளாதாரம்',
    topics: [
      'Indian History',
      'Geography',
      'Polity',
      'Economics',
      'Static GK',
      'Current Affairs',
    ],
  },
  {
    key: 'science',
    labelEn: 'General Science',
    labelHi: 'सामान्य विज्ञान',
    labelBn: 'সাধারণ বিজ্ঞান',
    labelTa: 'பொது அறிவியல்',
    shortEn: 'Science',
    shortHi: 'विज्ञान',
    shortBn: 'বিজ্ঞান',
    shortTa: 'அறிவியல்',
    descriptionEn: 'Physics, Chemistry & Biology for RRB & SSC',
    descriptionHi: 'भौतिकी, रसायन विज्ञान और जीव विज्ञान',
    descriptionBn: 'পদার্থবিজ্ঞান, রসায়ন ও জীববিজ্ঞান অনুশীলন',
    descriptionTa: 'இயற்பியல், வேதியியல் & உயிரியல் பயிற்சி',
    topics: ['Physics', 'Chemistry', 'Biology'],
  },
  {
    key: 'english',
    labelEn: 'English Language',
    labelHi: 'अंग्रेजी भाषा',
    labelBn: 'ইংরেজি ভাষা',
    labelTa: 'ஆங்கிலம்',
    shortEn: 'English',
    shortHi: 'अंग्रेजी',
    shortBn: 'ইংরেজি',
    shortTa: 'ஆங்கிலம்',
    descriptionEn: 'Grammar, Vocabulary, Comprehension & Cloze Test',
    descriptionHi: 'व्याकरण, शब्दावली, इडियम्स एवं गद्यांश अभ्यास',
    descriptionBn: 'ব্যাকরণ, শব্দভাণ্ডার, ইডিয়ম ও বোধপরীক্ষণ',
    descriptionTa: 'இலக்கணம், சொற்களஞ்சியம் & வாசிப்புப் பயிற்சி',
    topics: [
      'Error Spotting',
      'Synonyms & Antonyms',
      'Idioms & Phrases',
      'One Word Substitution',
      'Cloze Test',
      'Active & Passive Voice',
    ],
  },
];

export const SUBJECT_MAP: Record<SubjectKey, SubjectMeta> = {
  maths: SUBJECTS[0],
  reasoning: SUBJECTS[1],
  gk: SUBJECTS[2],
  science: SUBJECTS[3],
  english: SUBJECTS[4],
};

export const TOPIC_LABELS_HI: Record<string, string> = {
  Percentage: 'प्रतिशत',
  'Profit and Loss': 'लाभ और हानि',
  Ratio: 'अनुपात और समानुपात',
  Average: 'औसत',
  'Time and Work': 'समय और कार्य',
  'Time and Distance': 'समय और दूरी',
  'SI and CI': 'साधारण व चक्रवृद्धि ब्याज',
  Algebra: 'बीजगणित',
  Geometry: 'ज्यामिति',
  Mensuration: 'क्षेत्रमिति',
  Trigonometry: 'त्रिकोणमिति',
  'Number System': 'संख्या पद्धति',
  Analogy: 'सादृश्यता',
  Classification: 'वर्गीकरण',
  'Number Series': 'संख्या श्रृंखला',
  'Alphabet Series': 'अक्षर श्रृंखला',
  'Coding-Decoding': 'कोडिंग-डिकोडिंग',
  'Blood Relations': 'रक्त संबंध',
  Direction: 'दिशा और दूरी',
  Ranking: 'क्रम व्यवस्था',
  Syllogism: 'न्याय निगमन',
  'Venn Diagrams': 'वेन आरेख',
  'Missing Numbers': 'लुप्त संख्या',
  'Non-Verbal Reasoning': 'अशाब्दिक तर्कशक्ति',
  'Indian History': 'भारतीय इतिहास',
  Geography: 'भूगोल',
  Polity: 'भारतीय राजव्यवस्था',
  Economics: 'अर्थशास्त्र',
  'Static GK': 'स्टैटिक जीके',
  'Current Affairs': 'समसामयिकी',
  Physics: 'भौतिक विज्ञान',
  Chemistry: 'रसायन विज्ञान',
  Biology: 'जीव विज्ञान',
  'Error Spotting': 'त्रुटि पहचान (Error Spotting)',
  'Synonyms & Antonyms': 'समानार्थी व विलोम शब्द',
  'Idioms & Phrases': 'मुहावरे व वाक्यांश',
  'One Word Substitution': 'अनेक शब्दों के लिए एक शब्द',
  'Cloze Test': 'क्लोज़ टेस्ट',
  'Active & Passive Voice': 'वाच्य परिवर्तन (Voice)',
};

export const TOPIC_LABELS_BN: Record<string, string> = {
  Percentage: 'শতকরা',
  'Profit and Loss': 'লাভ ও ক্ষতি',
  Ratio: 'অনুপাত ও সমানুপাত',
  Average: 'গড়',
  'Time and Work': 'সময় ও কার্য',
  'Time and Distance': 'সময় ও দূরত্ব',
  'SI and CI': 'সরল ও চক্রবৃদ্ধি সুদ',
  Algebra: 'বীজগণিত',
  Geometry: 'জ্যামিতি',
  Mensuration: 'পরিমিতি',
  Trigonometry: 'ত্রিকোণমিতি',
  'Number System': 'সংখ্যা তত্ত্ব',
  Analogy: 'সাদৃশ্য',
  Classification: 'শ্রেণিবিন্যাস',
  'Number Series': 'সংখ্যা শ্রেণি',
  'Alphabet Series': 'বর্ণমালা শ্রেণি',
  'Coding-Decoding': 'কোডিং-ডিকোডিং',
  'Blood Relations': 'রক্তের সম্পর্ক',
  Direction: 'দিক ও দূরত্ব',
  Ranking: 'ক্রমবিন্যাস',
  Syllogism: 'ন্যায় অনুমান',
  'Venn Diagrams': 'ভেন ডায়াগ্রাম',
  'Missing Numbers': 'লুপ্ত সংখ্যা',
  'Non-Verbal Reasoning': 'নন-ভার্বাল রিজনিং',
  'Indian History': 'ভারতের ইতিহাস',
  Geography: 'ভূগোল',
  Polity: 'ভারতীয় সংবিধান',
  Economics: 'অর্থনীতি',
  'Static GK': 'স্ট্যাটিক জিকে',
  'Current Affairs': 'সাম্প্রতিক ঘটনাবলী',
  Physics: 'পদার্থবিজ্ঞান',
  Chemistry: 'রসায়নবিজ্ঞান',
  Biology: 'জীববিজ্ঞান',
  'Error Spotting': 'ভুল নির্ণয়',
  'Synonyms & Antonyms': 'সমার্থক ও বিপরীত শব্দ',
  'Idioms & Phrases': 'বাগধারা',
  'One Word Substitution': 'এক কথায় প্রকাশ',
  'Cloze Test': 'ক্লোজ টেস্ট',
  'Active & Passive Voice': 'বাচ্য পরিবর্তন',
};

export const TOPIC_LABELS_TA: Record<string, string> = {
  Percentage: 'சதவீதம்',
  'Profit and Loss': 'லாபம் மற்றும் நட்டம்',
  Ratio: 'விகிதம் & விகிதாச்சாரம்',
  Average: 'சராசரி',
  'Time and Work': 'நேரம் மற்றும் வேலை',
  'Time and Distance': 'நேரம் மற்றும் தூரம்',
  'SI and CI': 'தனி மற்றும் கூட்டு வட்டி',
  Algebra: 'இயற்கணிதம்',
  Geometry: 'வடிவியல்',
  Mensuration: 'அளவியல்',
  Trigonometry: 'முக்கோணவியல்',
  'Number System': 'எண் முறை',
  Analogy: 'ஒப்புமை',
  Classification: 'வகைப்படுத்தல்',
  'Number Series': 'எண் தொடர்',
  'Alphabet Series': 'எழுத்துத் தொடர்',
  'Coding-Decoding': 'குறியீட்டு மொழி',
  'Blood Relations': 'இரத்த உறவுகள்',
  Direction: 'திசை மற்றும் தூரம்',
  Ranking: 'தரவரிசை',
  Syllogism: 'நியாய வாதம்',
  'Venn Diagrams': 'வென் வரைபடம்',
  'Missing Numbers': 'விடுபட்ட எண்கள்',
  'Non-Verbal Reasoning': 'காட்சித் தர்க்கம்',
  'Indian History': 'இந்திய வரலாறு',
  Geography: 'புவியியல்',
  Polity: 'இந்திய அரசியலமைப்பு',
  Economics: 'பொருளாதாரம்',
  'Static GK': 'நிலையான பொது அறிவு',
  'Current Affairs': 'நடப்பு நிகழ்வுகள்',
  Physics: 'இயற்பியல்',
  Chemistry: 'வேதியியல்',
  Biology: 'உயிரியல்',
  'Error Spotting': 'பிழை கண்டறிதல்',
  'Synonyms & Antonyms': 'இணைச்சொல் & எதிர்ச்சொல்',
  'Idioms & Phrases': 'மரபுத்தொடர்கள்',
  'One Word Substitution': 'ஒரு சொல் மாற்று',
  'Cloze Test': 'நிரப்புதல் தேர்வு',
  'Active & Passive Voice': 'செய்வினை & செயப்பாட்டுவினை',
};

export function getSubjectLabel(key: SubjectKey, lang: Language): string {
  const meta = SUBJECT_MAP[key] || SUBJECTS[0];
  if (lang === 'hi') return meta.labelHi;
  if (lang === 'bn') return meta.labelBn;
  if (lang === 'ta') return meta.labelTa;
  return meta.labelEn;
}

export function getSubjectShortLabel(key: SubjectKey, lang: Language): string {
  const meta = SUBJECT_MAP[key] || SUBJECTS[0];
  if (lang === 'hi') return meta.shortHi;
  if (lang === 'bn') return meta.shortBn;
  if (lang === 'ta') return meta.shortTa;
  return meta.shortEn;
}

export function getSubjectDescription(key: SubjectKey, lang: Language): string {
  const meta = SUBJECT_MAP[key] || SUBJECTS[0];
  if (lang === 'hi') return meta.descriptionHi;
  if (lang === 'bn') return meta.descriptionBn;
  if (lang === 'ta') return meta.descriptionTa;
  return meta.descriptionEn;
}

export function getTopicLabel(topic: string, lang: Language): string {
  if (lang === 'hi' && TOPIC_LABELS_HI[topic]) return TOPIC_LABELS_HI[topic];
  if (lang === 'bn' && TOPIC_LABELS_BN[topic]) return TOPIC_LABELS_BN[topic];
  if (lang === 'ta' && TOPIC_LABELS_TA[topic]) return TOPIC_LABELS_TA[topic];
  return topic;
}

export function getDifficultyLabel(diff: DifficultyLevel, lang: Language): string {
  if (diff === 'Easy') {
    return lang === 'hi' ? 'आसान' : lang === 'bn' ? 'সহজ' : lang === 'ta' ? 'எளிது' : 'Easy';
  }
  if (diff === 'Medium') {
    return lang === 'hi' ? 'मध्यम' : lang === 'bn' ? 'মাঝারি' : lang === 'ta' ? 'நடுத்தரம்' : 'Medium';
  }
  return lang === 'hi' ? 'कठिन' : lang === 'bn' ? 'কঠিন' : lang === 'ta' ? 'கடினம்' : 'Hard';
}

export const EXAM_OPTIONS = [
  'RRB NTPC (Graduate)',
  'RRB NTPC (UG)',
  'RRB Group D',
  'RRB ALP',
  'RRB Technician',
  'RPF Constable',
  'SSC CGL',
  'SSC CHSL',
  'SSC MTS',
  'SSC GD',
  'SSC CPO',
  'UP Police Constable',
  'UP SI',
  'Bihar Police',
  'Bihar SI',
];

export interface ExamCatalogItem {
  code: string;
  label: string;
  subLabel: string;
  group: ExamGroup;
}

export const EXAM_CATALOG: ExamCatalogItem[] = [
  // Railway Exams
  { code: 'rrb_ntpc_cbt1', label: 'RRB NTPC (Under Graduate)', subLabel: 'CBT-1 · 100 Qs · 90m', group: 'railway' },
  { code: 'rrb_ntpc_cbt2', label: 'RRB NTPC (Graduate)', subLabel: 'CBT-2 · 120 Qs · 90m', group: 'railway' },
  { code: 'rrb_group_d', label: 'RRB Group D', subLabel: '100 Qs · 90m', group: 'railway' },
  { code: 'rrb_alp', label: 'RRB ALP', subLabel: '75 Qs · 60m', group: 'railway' },
  { code: 'rrb_tech', label: 'RRB Technician', subLabel: '100 Qs · 90m', group: 'railway' },
  { code: 'rpf_constable', label: 'RPF Constable', subLabel: '120 Qs · 90m', group: 'railway' },
  { code: 'railway_other', label: 'Other Railway Exam', subLabel: 'Custom Pattern', group: 'railway' },
  // SSC Exams
  { code: 'ssc_cgl', label: 'SSC CGL', subLabel: 'Tier-1 · 100 Qs · 60m', group: 'ssc' },
  { code: 'ssc_chsl', label: 'SSC CHSL', subLabel: 'Tier-1 · 100 Qs · 60m', group: 'ssc' },
  { code: 'ssc_mts', label: 'SSC MTS', subLabel: '90 Qs · 90m', group: 'ssc' },
  { code: 'ssc_gd', label: 'SSC GD Constable', subLabel: '80 Qs · 60m', group: 'ssc' },
  { code: 'ssc_cpo', label: 'SSC CPO', subLabel: '200 Qs · 120m', group: 'ssc' },
  { code: 'ssc_other', label: 'Other SSC Exam', subLabel: 'Custom Pattern', group: 'ssc' },
  // Other State & Police Exams
  { code: 'up_police', label: 'UP Police Constable', subLabel: 'State Police CBT', group: 'other' },
  { code: 'up_si', label: 'UP SI', subLabel: 'Sub-Inspector Pattern', group: 'other' },
  { code: 'bihar_police', label: 'Bihar Police', subLabel: 'CSBC Constable', group: 'other' },
  { code: 'bihar_si', label: 'Bihar SI', subLabel: 'BPSSC Sub-Inspector', group: 'other' },
  { code: 'state_level', label: 'State-Level Exams', subLabel: 'State PCS / VDO / Patwari', group: 'other' },
  { code: 'other_exam', label: 'Other Competitive Exam', subLabel: 'All Subjects Combined', group: 'other' },
];
