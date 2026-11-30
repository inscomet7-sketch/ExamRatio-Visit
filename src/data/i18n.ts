import type { CurrentAffairNote, Language, ManagedLanguage, Question } from '../types/exam.ts';

export interface LanguageOption {
  code: Language;
  nativeName: string;
  englishName: string;
  shortCode: string;
  sampleGreeting: string;
}

let runtimeLanguages: LanguageOption[] | null = null;
const runtimeOverrides: Record<string, Record<string, string>> = {};

export function applyRemoteLanguages(languages?: ManagedLanguage[] | null): void {
  if (!Array.isArray(languages) || languages.length === 0) return;
  const enabled = languages.filter((l) => l.enabled);
  if (enabled.length > 0) {
    runtimeLanguages = enabled.map((l) => ({
      code: l.code as Language,
      nativeName: l.nativeName,
      englishName: l.englishName,
      shortCode: l.shortCode,
      sampleGreeting: l.sampleGreeting || 'Practice Smart. Crack Exams.',
    }));
  }
  for (const l of languages) {
    if (l.translations && typeof l.translations === 'object') {
      runtimeOverrides[l.code] = { ...l.translations };
    }
  }
}

export function getActiveLanguages(): readonly LanguageOption[] {
  return runtimeLanguages && runtimeLanguages.length > 0 ? runtimeLanguages : SUPPORTED_LANGUAGES;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    shortCode: 'EN',
    sampleGreeting: 'Practice Smart. Crack Exams.',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    shortCode: 'हिन्दी',
    sampleGreeting: 'स्मार्ट अभ्यास करें। परीक्षा पास करें।',
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    shortCode: 'বাংলা',
    sampleGreeting: 'স্মার্ট অনুশীলন করুন। পরীক্ষায় সফল হোন।',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    shortCode: 'தமிழ்',
    sampleGreeting: 'புத்திசாலித்தனமாகப் பயிற்சி செய்யுங்கள். தேர்வில் வெல்லுங்கள்.',
  },
] as const;

export function isValidLanguage(value: unknown): value is Language {
  if (typeof value !== 'string' || !value.trim()) return false;
  if (value === 'en' || value === 'hi' || value === 'bn' || value === 'ta') return true;
  return Boolean(runtimeLanguages?.some((l) => l.code === value));
}

export function pickLang(lang: Language, text: Record<Language, string>): string {
  return (text as Record<string, string>)[lang] ?? text.en;
}

export function getLocaleCode(lang: Language): string {
  switch (lang) {
    case 'hi':
      return 'hi-IN';
    case 'bn':
      return 'bn-IN';
    case 'ta':
      return 'ta-IN';
    default:
      return 'en-IN';
  }
}

export function getQuestionText(q: Question, lang: Language): string {
  if (lang === 'hi') return q.questionHi || q.questionEn;
  if (lang === 'bn') return q.questionBn || q.questionEn;
  if (lang === 'ta') return q.questionTa || q.questionEn;
  return q.questionEn;
}

export function getQuestionOptions(q: Question, lang: Language): [string, string, string, string] {
  if (lang === 'hi') return q.optionsHi || q.optionsEn;
  if (lang === 'bn') return q.optionsBn || q.optionsEn;
  if (lang === 'ta') return q.optionsTa || q.optionsEn;
  return q.optionsEn;
}

export function getQuestionExplanation(q: Question, lang: Language): string {
  if (lang === 'hi') return q.explanationHi || q.explanationEn;
  if (lang === 'bn') return q.explanationBn || q.explanationEn;
  if (lang === 'ta') return q.explanationTa || q.explanationEn;
  return q.explanationEn;
}

export function getCurrentAffairTitle(note: CurrentAffairNote, lang: Language): string {
  if (lang === 'hi') return note.titleHi || note.titleEn;
  if (lang === 'bn') return note.titleBn || note.titleEn;
  if (lang === 'ta') return note.titleTa || note.titleEn;
  return note.titleEn;
}

export function getCurrentAffairSummary(note: CurrentAffairNote, lang: Language): string {
  if (lang === 'hi') return note.summaryHi || note.summaryEn;
  if (lang === 'bn') return note.summaryBn || note.summaryEn;
  if (lang === 'ta') return note.summaryTa || note.summaryEn;
  return note.summaryEn;
}

export const UI_TEXT: Record<Language, Record<string, string>> = {
  en: {
    tagline: 'Practice Smart. Crack Exams.',
    taglineUpper: 'PRACTICE SMART. CRACK EXAMS.',
    navHome: 'Home',
    navDashboard: 'Dashboard',
    navPractice: 'Practice',
    navPyqs: 'Previous Year Papers',
    navMocks: 'Mock Tests',
    navAnalytics: 'Analytics',
    navWrongBank: 'Wrong Bank',
    navAdmin: 'Admin',
    quickMock: 'Quick Mock',
    welcomeTitle: 'Focused SSC, RRB & Police Preparation',
    welcomeDesc: 'Previous Year PDF papers, CBT mock simulations, live rankings, VEDA AI & paid exam news.',
    startDailyPractice: 'Daily 20Q Free Test',
    openMockBuilder: 'Build Mock Test',
    dailyQuestions: 'Questions Today',
    overallAccuracy: 'Overall Accuracy',
    mockPerformance: 'Avg Mock Score',
    prepProgress: 'Syllabus Coverage',
    subjectsHeading: 'Core Exam Sections',
    quickAccessHeading: 'Quick Access',
    mathsTitle: 'Mathematics',
    mathsSub: 'Arithmetic & Advanced Maths (12 Topics)',
    reasoningTitle: 'Reasoning',
    reasoningSub: 'Verbal, Analytical & Non-Verbal (12 Topics)',
    gkTitle: 'General Awareness',
    gkSub: 'History, Geography, Polity, Economy & CA',
    scienceTitle: 'General Science',
    scienceSub: 'Physics, Chemistry & Biology',
    englishTitle: 'English Language',
    englishSub: 'Grammar, Vocabulary & Comprehension',
    previousYearTitle: 'Previous Year Papers',
    previousYearSub: 'Last 2 years verified SSC & Railway PYQs (14 exams) + Authorized Books Library',
    mockTestsTitle: 'Mock Test Arena',
    mockTestsSub: 'Full-length CBT simulations & daily AI mock sets',
    wrongTrackerTitle: 'Wrong Questions Tracker',
    wrongTrackerSub: 'Revise & master previously missed questions',
    bookmarksTitle: 'Bookmarked Questions',
    bookmarksSub: 'Saved tough problems for quick revision',
    practiceMode: 'Practice Mode',
    timedMode: 'Timed Drill',
    checkAnswer: 'Check Answer',
    nextQuestion: 'Next Question',
    prevQuestion: 'Previous',
    explanation: 'Step-by-Step Solution',
    correct: 'Correct',
    incorrect: 'Incorrect',
    bookmark: 'Bookmark',
    bookmarked: 'Bookmarked',
    submitTest: 'Submit Test',
    markForReview: 'Mark for Review',
    clearResponse: 'Clear',
    saveAndNext: 'Save & Next',
    timeLeft: 'Time Left',
    allTopics: 'All Topics',
    allDifficulties: 'All Levels',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    installApp: 'Install App',
    offlineNotice: 'Offline mode active — cached questions available.',
    studentAccount: 'Student Account',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    guestMode: 'Local Study Profile',
    syncedMode: 'Synced to Server DB',
    dailyStreak: 'Daily Study Streak',
    bestStreak: 'Best Streak',
    navStudyPlan: 'Study Plan',
    studyPlanTitle: 'Weekly Study Plan',
    studyPlanSub: 'Set weekly topic & mock test goals and track your progress',
    reviewRecentMistakes: 'Review Recent Mistakes',
    recentMistakesTitle: 'Recent Mistakes Mini-Drill',
    recentMistakesSub: 'Quick drill of your 5 most recently missed questions',
    navProfile: 'Settings',
    profileTitle: 'Profile & Settings',
    profileSub: 'Appearance, language, sound effects, account security & support',
    languageLabel: 'App Language',
    changeLanguage: 'Change Language',
    navAiDost: 'VEDA AI',
    aiDostTitle: 'VEDA AI Tutor',
    aiDostSub: 'Step-by-step Hindi & English explanations, math shortcuts & photo doubt solver',
    aiExplainBtn: 'Ask VEDA AI',
    aiModeBeginner: 'Explain Like a Beginner',
    aiModeTrick: 'Short Exam Trick',
    aiModeDetailed: 'Detailed Explanation',
    aiModeStepByStep: 'Solve Step by Step',
    navCurrentAffairs: 'Current Affairs',
    navNews: 'CA & Govt News',
    navRankings: 'Rankings',
    currentAffairsTitle: 'Live Current Affairs',
    currentAffairsSub: 'Verified SSC, Railway & Banking news in simple Hindi & English with exam MCQs',
  },
  hi: {
    tagline: 'स्मार्ट अभ्यास करें। परीक्षा पास करें।',
    taglineUpper: 'स्मार्ट अभ्यास • परीक्षा सफलता',
    navHome: 'होम',
    navDashboard: 'डैशबोर्ड',
    navPractice: 'अभ्यास',
    navPyqs: 'पिछले पेपर',
    navMocks: 'मॉक टेस्ट',
    navAnalytics: 'विश्लेषण',
    navWrongBank: 'गलत प्रश्न',
    navAdmin: 'एडमिन',
    quickMock: 'त्वरित मॉक',
    welcomeTitle: 'SSC और रेलवे परीक्षा की सटीक तैयारी',
    welcomeDesc: 'दैनिक PYQ पेपर, AI-जनरेटेड डेली मॉक टेस्ट, CBT सिमुलेशन और वास्तविक विश्लेषण।',
    startDailyPractice: 'दैनिक 20Q फ्री टेस्ट',
    openMockBuilder: 'मॉक टेस्ट बनाएं',
    dailyQuestions: 'आज के प्रश्न',
    overallAccuracy: 'कुल सटीकता',
    mockPerformance: 'औसत मॉक स्कोर',
    prepProgress: 'पाठ्यक्रम प्रगति',
    subjectsHeading: 'मुख्य परीक्षा अनुभाग',
    quickAccessHeading: 'त्वरित पहुँच',
    mathsTitle: 'गणित',
    mathsSub: 'अंकगणित व उन्नत गणित (12 विषय)',
    reasoningTitle: 'तर्कशक्ति',
    reasoningSub: 'शाब्दिक व अशाब्दिक तर्क (12 विषय)',
    gkTitle: 'सामान्य ज्ञान व समसामयिकी',
    gkSub: 'इतिहास, भूगोल, राजव्यवस्था, अर्थशास्त्र',
    scienceTitle: 'सामान्य विज्ञान',
    scienceSub: 'भौतिकी, रसायन और जीव विज्ञान',
    englishTitle: 'अंग्रेजी भाषा',
    englishSub: 'व्याकरण, शब्दावली व गद्यांश',
    previousYearTitle: 'पिछले वर्ष के प्रश्न (PYQs)',
    previousYearSub: 'प्रमाणित RRB NTPC, Group D, SSC CGL, CHSL व MTS',
    mockTestsTitle: 'मॉक टेस्ट प्रणाली',
    mockTestsSub: 'फुल-लेंथ CBT सिमुलेशन और डेली AI मॉक सेट',
    wrongTrackerTitle: 'गलत प्रश्न ट्रैकर',
    wrongTrackerSub: 'गलत हुए प्रश्नों का पुनः अभ्यास और सुधार',
    bookmarksTitle: 'बुकमार्क प्रश्न',
    bookmarksSub: 'त्वरित रिवीजन के लिए सहेजे गए प्रश्न',
    practiceMode: 'अभ्यास मोड',
    timedMode: 'टाइमर अभ्यास',
    checkAnswer: 'उत्तर जांचें',
    nextQuestion: 'अगला प्रश्न',
    prevQuestion: 'पिछला प्रश्न',
    explanation: 'विस्तृत हल',
    correct: 'सही उत्तर',
    incorrect: 'गलत उत्तर',
    bookmark: 'बुकमार्क',
    bookmarked: 'बुकमार्क किया गया',
    submitTest: 'टेस्ट सबमिट करें',
    markForReview: 'समीक्षा हेतु चिह्नित',
    clearResponse: 'हटाएं',
    saveAndNext: 'सहेजें व अगला',
    timeLeft: 'शेष समय',
    allTopics: 'सभी विषय',
    allDifficulties: 'सभी स्तर',
    easy: 'आसान',
    medium: 'मध्यम',
    hard: 'कठिन',
    installApp: 'ऐप इंस्टॉल करें',
    offlineNotice: 'ऑफ़लाइन मोड — सहेजे गए प्रश्न उपलब्ध हैं।',
    studentAccount: 'छात्र खाता',
    signIn: 'लॉग इन',
    signOut: 'लॉग आउट',
    guestMode: 'लोकल स्टडी प्रोफ़ाइल',
    syncedMode: 'सर्वर डेटाबेस से सिंक',
    dailyStreak: 'दैनिक अभ्यास स्ट्रीक',
    bestStreak: 'सर्वश्रेष्ठ स्ट्रीक',
    navStudyPlan: 'स्टडी प्लान',
    studyPlanTitle: 'साप्ताहिक स्टडी प्लान',
    studyPlanSub: 'टॉपिक और मॉक टेस्ट के साप्ताहिक लक्ष्य बनाएं और प्रगति ट्रैक करें',
    reviewRecentMistakes: 'हाल की गलतियां दोहराएं',
    recentMistakesTitle: 'हाल की गलतियों का मिनी-अभ्यास',
    recentMistakesSub: 'आपके सबसे हाल के 5 गलत प्रश्नों का त्वरित अभ्यास',
    navProfile: 'सेटिंग्स',
    profileTitle: 'प्रोफ़ाइल और सेटिंग्स',
    profileSub: 'थीम (डार्क/लाइट), भाषा, साउंड इफेक्ट्स, खाता सुरक्षा और सहायता',
    languageLabel: 'ऐप की भाषा',
    changeLanguage: 'भाषा बदलें',
    navAiDost: 'VEDA AI',
    aiDostTitle: 'VEDA AI ट्यूटर',
    aiDostSub: 'हिन्दी व अंग्रेजी में आसान स्टेप-बाय-स्टेप समाधान, गणित शॉर्ट ट्रिक्स व फोटो सॉल्वर',
    aiExplainBtn: 'VEDA AI से समझें',
    aiModeBeginner: 'बिल्कुल बेसिक से समझें',
    aiModeTrick: 'शॉर्ट एग्जाम ट्रिक',
    aiModeDetailed: 'विस्तृत व्याख्या',
    aiModeStepByStep: 'स्टेप बाय स्टेप हल',
    navCurrentAffairs: 'करंट अफेयर्स',
    navNews: 'करंट व जॉब न्यूज़',
    navRankings: 'लाइव रैंक',
    currentAffairsTitle: 'लाइव करंट अफेयर्स',
    currentAffairsSub: 'SSC, रेलवे व बैंकिंग के लिए सरल हिन्दी सारांश, तथ्य व MCQ क्विज़',
  },
  bn: {
    tagline: 'স্মার্ট অনুশীলন করুন। পরীক্ষায় সফল হোন।',
    taglineUpper: 'স্মার্ট অনুশীলন • পরীক্ষায় সাফল্য',
    navHome: 'হোম',
    navDashboard: 'ড্যাশবোর্ড',
    navPractice: 'অনুশীলন',
    navPyqs: 'পূর্ববর্তী প্রশ্ন',
    navMocks: 'মক টেস্ট',
    navAnalytics: 'বিশ্লেষণ',
    navWrongBank: 'ভুল প্রশ্ন',
    navAdmin: 'অ্যাডমিন',
    quickMock: 'দ্রুত মক',
    welcomeTitle: 'SSC ও রেলওয়ে পরীক্ষার সুনির্দিষ্ট প্রস্তুতি',
    welcomeDesc: 'দৈনিক PYQ পেপার, AI মক টেস্ট, CBT সিমুলেশন এবং আসল বিশ্লেষণ।',
    startDailyPractice: 'দৈনিক ২০ প্রশ্ন টেস্ট',
    openMockBuilder: 'মক টেস্ট তৈরি করুন',
    dailyQuestions: 'আজকের প্রশ্ন',
    overallAccuracy: 'সামগ্রিক নির্ভুলতা',
    mockPerformance: 'গড় মক স্কোর',
    prepProgress: 'সিলেবাস অগ্রগতি',
    subjectsHeading: 'মূল পরীক্ষার বিভাগ',
    quickAccessHeading: 'দ্রুত অ্যাক্সেস',
    mathsTitle: 'গণিত',
    mathsSub: 'পাটিগণিত ও উচ্চতর গণিত (১২টি অধ্যায়)',
    reasoningTitle: 'রিজনিং (যুক্তি)',
    reasoningSub: 'মৌখিক, বিশ্লেষণাত্মক ও নন-ভার্বাল (১২টি অধ্যায়)',
    gkTitle: 'সাধারণ জ্ঞান ও সাম্প্রতিকী',
    gkSub: 'ইতিহাস, ভূগোল, সংবিধান, অর্থনীতি ও সাম্প্রতিকী',
    scienceTitle: 'সাধারণ বিজ্ঞান',
    scienceSub: 'পদার্থবিজ্ঞান, রসায়ন ও জীববিজ্ঞান',
    englishTitle: 'ইংরেজি ভাষা',
    englishSub: 'ব্যাকরণ, শব্দভাণ্ডার ও বোধপরীক্ষণ',
    previousYearTitle: 'বিগত বছরের প্রশ্নপত্র (PYQs)',
    previousYearSub: 'SSC CGL, CHSL, MTS এবং RRB NTPC, Group D',
    mockTestsTitle: 'মক টেস্ট এরিনা',
    mockTestsSub: 'সময়সীমাবদ্ধ পূর্ণাঙ্গ ও কাস্টম মক টেস্ট',
    wrongTrackerTitle: 'ভুল প্রশ্ন ট্র্যাকার',
    wrongTrackerSub: 'আগে ভুল হওয়া প্রশ্নগুলি আবার অনুশীলন করুন',
    bookmarksTitle: 'বুকমার্ক করা প্রশ্ন',
    bookmarksSub: 'দ্রুত পুনরালোচনার জন্য সংরক্ষিত কঠিন প্রশ্ন',
    practiceMode: 'অনুশীলন মোড',
    timedMode: 'সময়বদ্ধ ড্রিল',
    checkAnswer: 'উত্তর যাচাই করুন',
    nextQuestion: 'পরবর্তী প্রশ্ন',
    prevQuestion: 'পূর্ববর্তী',
    explanation: 'ধাপে ধাপে সমাধান',
    correct: 'সঠিক',
    incorrect: 'ভুল',
    bookmark: 'বুকমার্ক',
    bookmarked: 'বুকমার্ক করা',
    submitTest: 'টেস্ট জমা দিন',
    markForReview: 'রিভিউয়ের জন্য চিহ্নিত',
    clearResponse: 'মুছুন',
    saveAndNext: 'সংরক্ষণ ও পরবর্তী',
    timeLeft: 'বাকি সময়',
    allTopics: 'সকল অধ্যায়',
    allDifficulties: 'সকল স্তর',
    easy: 'সহজ',
    medium: 'মাঝারি',
    hard: 'কঠিন',
    installApp: 'অ্যাপ ইনস্টল করুন',
    offlineNotice: 'অফলাইন মোড চালু — সংরক্ষিত প্রশ্ন উপলব্ধ আছে।',
    studentAccount: 'শিক্ষার্থী অ্যাকাউন্ট',
    signIn: 'সাইন ইন',
    signOut: 'সাইন আউট',
    guestMode: 'লোকাল স্টাডি প্রোফাইল',
    syncedMode: 'সার্ভার ডাটাবেসে সিঙ্ককৃত',
    dailyStreak: 'দৈনিক অনুশীলন স্ট্রিক',
    bestStreak: 'সেরা স্ট্রিক',
    navStudyPlan: 'স্টাডি প্ল্যান',
    studyPlanTitle: 'সাপ্তাহিক স্টাডি প্ল্যান',
    studyPlanSub: 'অধ্যায় ও মক টেস্টের সাপ্তাহিক লক্ষ্য নির্ধারণ ও অগ্রগতি ট্র্যাক করুন',
    reviewRecentMistakes: 'সাম্প্রতিক ভুল রিভিউ',
    recentMistakesTitle: 'সাম্প্রতিক ভুলের মিনি-অনুশীলন',
    recentMistakesSub: 'সর্বশেষ ভুল হওয়া ৫টি প্রশ্নের দ্রুত অনুশীলন',
    navProfile: 'সেটিংস',
    profileTitle: 'প্রোফাইল ও সেটিংস',
    profileSub: 'থিম, ভাষা, সাউন্ড, অ্যাকাউন্ট ও সহায়তা পরিচালনা করুন',
    languageLabel: 'অ্যাপের ভাষা',
    changeLanguage: 'ভাষা পরিবর্তন করুন',
    navAiDost: 'VEDA AI',
    aiDostTitle: 'VEDA AI টিউটর',
    aiDostSub: 'SSC ও রেলওয়ের সন্দেহ, শর্ট ট্রিক ও ছবির প্রশ্ন সমাধানের স্মার্ট টিউটর',
    aiExplainBtn: 'VEDA AI ব্যাখ্যা',
    aiModeBeginner: 'একদম শুরু থেকে বোঝাও',
    aiModeTrick: 'শর্ট পরীক্ষার ট্রিক',
    aiModeDetailed: 'বিস্তারিত ব্যাখ্যা',
    aiModeStepByStep: 'ধাপে ধাপে সমাধান',
    navCurrentAffairs: 'সাম্প্রতিকী',
    navNews: 'CA ও চাকরি সংবাদ',
    navRankings: 'র‍্যাংকিং',
    currentAffairsTitle: 'লাইভ কারেন্ট অ্যাফেয়ার্স',
    currentAffairsSub: 'SSC, রেলওয়ে ও ব্যাংকিং পরীক্ষার জন্য যাচাইকৃত সংবাদ ও MCQ কুইজ',
  },
  ta: {
    tagline: 'புத்திசாலித்தனமாகப் பயிற்சி செய்யுங்கள். தேர்வில் வெல்லுங்கள்.',
    taglineUpper: 'புத்திசாலி பயிற்சி • தேர்வு வெற்றி',
    navHome: 'முகப்பு',
    navDashboard: 'டாஷ்போர்டு',
    navPractice: 'பயிற்சி',
    navPyqs: 'முந்தைய வினாக்கள்',
    navMocks: 'மாதிரித் தேர்வு',
    navAnalytics: 'பகுப்பாய்வு',
    navWrongBank: 'தவறான வினாக்கள்',
    navAdmin: 'நிர்வாகம்',
    quickMock: 'விரைவு தேர்வு',
    welcomeTitle: 'SSC & ரயில்வே தேர்வுக்குத் துல்லியமான தயாரிப்பு',
    welcomeDesc: 'தினசரி PYQ வினாத்தாள், AI மாதிரித் தேர்வு, CBT பயிற்சி மற்றும் நேரடி பகுப்பாய்வு.',
    startDailyPractice: 'தினசரி 20Q தேர்வு',
    openMockBuilder: 'மாதிரித் தேர்வு உருவாக்கு',
    dailyQuestions: 'இன்றைய வினாக்கள்',
    overallAccuracy: 'ஒட்டுமொத்த துல்லியம்',
    mockPerformance: 'சராசரி மதிப்பெண்',
    prepProgress: 'பாடத்திட்ட நிறைவு',
    subjectsHeading: 'முக்கியத் தேர்வுப் பிரிவுகள்',
    quickAccessHeading: 'விரைவு அணுகல்',
    mathsTitle: 'கணிதம்',
    mathsSub: 'எண்கணிதம் & உயர் கணிதம் (12 தலைப்புகள்)',
    reasoningTitle: 'தர்க்க அறிவு',
    reasoningSub: 'சொல், பகுப்பாய்வு & காட்சி தர்க்கம் (12 தலைப்புகள்)',
    gkTitle: 'பொது அறிவு & நடப்பு நிகழ்வுகள்',
    gkSub: 'வரலாறு, புவியியல், அரசியலமைப்பு, பொருளாதாரம்',
    scienceTitle: 'பொது அறிவியல்',
    scienceSub: 'இயற்பியல், வேதியியல் & உயிரியல்',
    englishTitle: 'ஆங்கில மொழி',
    englishSub: 'இலக்கணம், சொற்களஞ்சியம் & வாசிப்பு',
    previousYearTitle: 'முந்தைய ஆண்டு வினாத்தாள்கள் (PYQs)',
    previousYearSub: 'SSC CGL, CHSL, MTS & RRB NTPC, Group D',
    mockTestsTitle: 'மாதிரித் தேர்வு அரங்கம்',
    mockTestsSub: 'நேரக் கட்டுப்பாட்டு முழு மற்றும் தனிப்பயன் தேர்வுகள்',
    wrongTrackerTitle: 'தவறான வினாக்கள் கண்காணிப்பான்',
    wrongTrackerSub: 'தவறவிட்ட வினாக்களை மீண்டும் பயிற்சி செய்யுங்கள்',
    bookmarksTitle: 'புக்மார்க் வினாக்கள்',
    bookmarksSub: 'விரைவு திருப்புதலுக்குச் சேமித்த கடின வினாக்கள்',
    practiceMode: 'பயிற்சி முறை',
    timedMode: 'நேரப் பயிற்சி',
    checkAnswer: 'விடையைச் சரிபார்',
    nextQuestion: 'அடுத்த வினா',
    prevQuestion: 'முந்தையது',
    explanation: 'படிப்படியான தீர்வு',
    correct: 'சரி',
    incorrect: 'தவறு',
    bookmark: 'சேமி',
    bookmarked: 'சேமிக்கப்பட்டது',
    submitTest: 'தேர்வைச் சமர்ப்பி',
    markForReview: 'பரிசீலனைக்கு குறி',
    clearResponse: 'அழி',
    saveAndNext: 'சேமி & அடுத்து',
    timeLeft: 'மீதமுள்ள நேரம்',
    allTopics: 'அனைத்து தலைப்புகள்',
    allDifficulties: 'அனைத்து நிலைகள்',
    easy: 'எளிது',
    medium: 'நடுத்தரம்',
    hard: 'கடினம்',
    installApp: 'செயலியை நிறுவு',
    offlineNotice: 'ஆஃப்லைன் நிலை — சேமிக்கப்பட்ட வினாக்கள் கிடைக்கின்றன.',
    studentAccount: 'மாணவர் கணக்கு',
    signIn: 'உள்நுழை',
    signOut: 'வெளியேறு',
    guestMode: 'உள்ளூர் படிப்புச் சுயவிவரம்',
    syncedMode: 'சர்வர் தரவுத்தளத்துடன் இணைக்கப்பட்டது',
    dailyStreak: 'தினசரி பயிற்சித் தொடர்ச்சி',
    bestStreak: 'சிறந்த தொடர்ச்சி',
    navStudyPlan: 'படிப்புத் திட்டம்',
    studyPlanTitle: 'வாராந்திர படிப்புத் திட்டம்',
    studyPlanSub: 'வாராந்திர தலைப்பு & மாதிரித் தேர்வு இலக்குகளை அமைத்து கண்காணிக்கவும்',
    reviewRecentMistakes: 'சமீபத்திய தவறுகளைத் திருத்து',
    recentMistakesTitle: 'சமீபத்திய தவறுகள் சிறு பயிற்சி',
    recentMistakesSub: 'கடைசியாகத் தவறவிட்ட 5 வினாக்களின் விரைவு பயிற்சி',
    navProfile: 'அமைப்புகள்',
    profileTitle: 'சுயவிவரம் & அமைப்புகள்',
    profileSub: 'தோற்றம், மொழி, ஒலி, கணக்கு & உதவி அமைப்புகளை நிர்வகிக்கவும்',
    languageLabel: 'செயலி மொழி',
    changeLanguage: 'மொழியை மாற்று',
    navAiDost: 'VEDA AI',
    aiDostTitle: 'VEDA AI ஆசிரியர்',
    aiDostSub: 'SSC & ரயில்வே சந்தேகங்கள், குறுக்குவழிகள் மற்றும் புகைப்பட வினாக்களுக்கான வழிகாட்டி',
    aiExplainBtn: 'VEDA AI விளக்கம்',
    aiModeBeginner: 'அடிப்படையிலிருந்து எளிமையாக',
    aiModeTrick: 'விரைவுத் தேர்வு தந்திரம்',
    aiModeDetailed: 'விரிவான விளக்கம்',
    aiModeStepByStep: 'படிப்படியாகத் தீர்வு',
    navCurrentAffairs: 'நடப்பு நிகழ்வுகள்',
    navNews: 'CA & வேலை செய்தி',
    navRankings: 'தரவரிசை',
    currentAffairsTitle: 'நேரடி நடப்பு நிகழ்வுகள்',
    currentAffairsSub: 'SSC, ரயில்வே & வங்கித் தேர்வுகளுக்கான சரிபார்க்கப்பட்ட செய்திகள் & MCQ வினாக்கள்',
  },
};

export function t(lang: Language, key: string): string {
  const custom = runtimeOverrides[lang]?.[key];
  if (custom && custom.trim()) return custom;
  return UI_TEXT[lang]?.[key] ?? UI_TEXT.en[key] ?? key;
}
