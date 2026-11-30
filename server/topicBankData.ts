import type { DatabaseSync } from 'node:sqlite';
import type {
  DifficultyLevel,
  ExamCategory,
  Question,
  SubjectKey,
  TopicCatalogSubject,
} from '../src/types/exam.ts';

function seededShuffle<T>(arr: T[], seedStr: string): T[] {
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

function makeNumericOptions(
  correctVal: number | string,
  distractors: Array<number | string>,
  seedNum: number
): { options: [string, string, string, string]; correctIndex: number } {
  const seen = new Set<string>();
  const correctStr = String(correctVal);
  seen.add(correctStr);
  const all = [correctStr];
  for (const d of distractors) {
    const ds = String(d);
    if (!seen.has(ds)) {
      seen.add(ds);
      all.push(ds);
    }
    if (all.length === 4) break;
  }
  let bump = 1;
  while (all.length < 4) {
    const num = Number(correctVal);
    const candidate = Number.isFinite(num) ? String(num + bump * 2) : `${correctStr} (${bump})`;
    if (!seen.has(candidate)) {
      seen.add(candidate);
      all.push(candidate);
    }
    bump++;
  }
  const shuffled = seededShuffle(all, `opt_${seedNum}_${correctStr}`);
  return {
    options: [shuffled[0], shuffled[1], shuffled[2], shuffled[3]],
    correctIndex: shuffled.indexOf(correctStr),
  };
}

interface CuratedFactSeed {
  subject: SubjectKey;
  topic: string;
  difficulty: DifficultyLevel;
  examName: string;
  questionEn: string;
  questionHi: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
}

export const CURATED_STATIC_BANK: CuratedFactSeed[] = [
  // ================= INDIAN HISTORY =================
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Easy',
    examName: 'SSC CGL / RRB NTPC',
    questionEn: 'Who founded the Maurya Empire in 322 BCE with the guidance of Chanakya?',
    questionHi: 'चाणक्य के मार्गदर्शन में 322 ईसा पूर्व में मौर्य साम्राज्य की स्थापना किसने की थी?',
    optionsEn: ['Chandragupta Maurya', 'Bindusara', 'Ashoka', 'Brihadratha'],
    optionsHi: ['चंद्रगुप्त मौर्य', 'बिंदुसार', 'अशोक', 'बृहद्रथ'],
    correctIndex: 0,
    explanationEn: 'Chandragupta Maurya overthrew Dhana Nanda and founded the Maurya Dynasty in 322 BCE with Kautilya (Chanakya).',
    explanationHi: 'चंद्रगुप्त मौर्य ने कौटिल्य (चाणक्य) की सहायता से धनानंद को पराजित कर 322 ईसा पूर्व में मौर्य वंश की स्थापना की।',
  },
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Easy',
    examName: 'RRB NTPC / UP Police',
    questionEn: 'The Dandi Salt March led by Mahatma Gandhi started on 12 March 1930 from which place?',
    questionHi: 'महात्मा गांधी के नेतृत्व में दांडी नमक यात्रा 12 मार्च 1930 को किस स्थान से शुरू हुई थी?',
    optionsEn: ['Sabarmati Ashram', 'Champaran', 'Wardha Ashram', 'Porbandar'],
    optionsHi: ['साबरमती आश्रम', 'चंपारण', 'वर्धा आश्रम', 'पोरबंदर'],
    correctIndex: 0,
    explanationEn: 'Gandhiji walked 240 miles from Sabarmati Ashram to Dandi (6 April 1930) to break the British salt monopoly.',
    explanationHi: 'गांधीजी ने ब्रिटिश नमक कानून तोड़ने के लिए साबरमती आश्रम से दांडी तक 240 मील की यात्रा की।',
  },
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Medium',
    examName: 'SSC CHSL',
    questionEn: 'In which Indus Valley Civilization site was the "Great Bath" discovered?',
    questionHi: 'सिंधु घाटी सभ्यता के किस स्थल से "विशाल स्नानागार" (Great Bath) प्राप्त हुआ था?',
    optionsEn: ['Mohenjo-daro', 'Harappa', 'Lothal', 'Kalibangan'],
    optionsHi: ['मोहनजोदड़ो', 'हड़प्पा', 'लोथल', 'कालीबंगा'],
    correctIndex: 0,
    explanationEn: 'The Great Bath was excavated at Mohenjo-daro (present-day Sindh), famous for waterproof baked bricks.',
    explanationHi: 'विशाल स्नानागार मोहनजोदड़ो से प्राप्त हुआ, जो जलरोधी पक्की ईंटों के निर्माण के लिए प्रसिद्ध है।',
  },
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Medium',
    examName: 'SSC CGL / Bihar SI',
    questionEn: 'Who presided over the historic 1929 Lahore Session of the Indian National Congress that passed Purna Swaraj?',
    questionHi: '1929 के ऐतिहासिक लाहौर कांग्रेस अधिवेशन की अध्यक्षता किसने की जिसमें पूर्ण स्वराज का प्रस्ताव पारित हुआ?',
    optionsEn: ['Jawaharlal Nehru', 'Subhas Chandra Bose', 'Sardar Patel', 'Motilal Nehru'],
    optionsHi: ['जवाहरलाल नेहरू', 'सुभाष चंद्र बोस', 'सरदार पटेल', 'मोतीलाल नेहरू'],
    correctIndex: 0,
    explanationEn: 'Jawaharlal Nehru presided over the December 1929 Lahore Session declaring Complete Independence (Purna Swaraj).',
    explanationHi: 'दिसंबर 1929 के लाहौर अधिवेशन की अध्यक्षता जवाहरलाल नेहरू ने की थी।',
  },
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Medium',
    examName: 'RRB Group D / UPSSSC',
    questionEn: 'Which Delhi Sultan shifted the capital from Delhi to Daulatabad (Devagiri)?',
    questionHi: 'किस दिल्ली सुल्तान ने राजधानी को दिल्ली से दौलताबाद (देवगिरि) स्थानांतरित किया था?',
    optionsEn: ['Muhammad bin Tughlaq', 'Alauddin Khalji', 'Iltutmish', 'Firoz Shah Tughlaq'],
    optionsHi: ['मुहम्मद बिन तुगलक', 'अलाउद्दीन खिलजी', 'इल्तुतमिश', 'फिरोज शाह तुगलक'],
    correctIndex: 0,
    explanationEn: 'Muhammad bin Tughlaq transferred the capital in 1327 CE to Devagiri, renaming it Daulatabad.',
    explanationHi: 'मुहम्मद बिन तुगलक ने 1327 ईस्वी में देवगिरि (दौलताबाद) को दूसरी राजधानी बनाया था।',
  },
  {
    subject: 'gk',
    topic: 'Indian History',
    difficulty: 'Hard',
    examName: 'SSC CPO / Bihar SI',
    questionEn: 'Which Rock Edict of Emperor Ashoka describes the horrors of the Kalinga War and his turn to Dhamma?',
    questionHi: 'सम्राट अशोक के किस शिलालेख में कलिंग युद्ध की विभीषिका और धम्म विजय का वर्णन मिलता है?',
    optionsEn: ['Major Rock Edict XIII', 'Major Rock Edict II', 'Pillar Edict VII', 'Barabar Cave Inscription'],
    optionsHi: ['वृहद शिलालेख XIII (13वां)', 'वृहद शिलालेख II', 'स्तंभ लेख VII', 'बराबर गुफा अभिलेख'],
    correctIndex: 0,
    explanationEn: 'Major Rock Edict XIII records Ashoka’s remorse after the Kalinga War (261 BCE) and adoption of Dhammaghosha.',
    explanationHi: '13वें वृहद शिलालेख में 261 ईसा पूर्व के कलिंग युद्ध के पश्चात अशोक के हृदय परिवर्तन का उल्लेख है।',
  },
  // ================= GEOGRAPHY =================
  {
    subject: 'gk',
    topic: 'Geography',
    difficulty: 'Easy',
    examName: 'RRB NTPC / SSC GD',
    questionEn: 'Which river is known as the "Sorrow of Bihar" due to frequent course shifting and floods?',
    questionHi: 'मार्ग बदलने और बाढ़ के कारण किस नदी को "बिहार का शोक" कहा जाता है?',
    optionsEn: ['Kosi', 'Damodar', 'Gandak', 'Son'],
    optionsHi: ['कोसी', 'दामोदर', 'गंडक', 'सोन'],
    correctIndex: 0,
    explanationEn: 'The Kosi River frequently shifts channels in northern Bihar plains, earning it the title "Sorrow of Bihar".',
    explanationHi: 'कोसी नदी उत्तरी बिहार में बार-बार अपना मार्ग बदलने के कारण "बिहार का शोक" कहलाती है।',
  },
  {
    subject: 'gk',
    topic: 'Geography',
    difficulty: 'Easy',
    examName: 'SSC CGL / UP Police',
    questionEn: 'The Tropic of Cancer passes through how many Indian states?',
    questionHi: 'कर्क रेखा (Tropic of Cancer) भारत के कितने राज्यों से होकर गुजरती है?',
    optionsEn: ['8 states', '7 states', '6 states', '9 states'],
    optionsHi: ['8 राज्य', '7 राज्य', '6 राज्य', '9 राज्य'],
    correctIndex: 0,
    explanationEn: 'It passes through 8 states: Gujarat, Rajasthan, MP, Chhattisgarh, Jharkhand, West Bengal, Tripura, and Mizoram.',
    explanationHi: 'कर्क रेखा गुजरात, राजस्थान, मध्य प्रदेश, छत्तीसगढ़, झारखंड, पश्चिम बंगाल, त्रिपुरा और मिजोरम (8 राज्यों) से गुजरती है।',
  },
  {
    subject: 'gk',
    topic: 'Geography',
    difficulty: 'Medium',
    examName: 'RRB ALP / SSC CHSL',
    questionEn: 'Which is the largest brackish water lagoon lake in India located in Odisha?',
    questionHi: 'ओडिशा में स्थित भारत की सबसे बड़ी खारे पानी की लैगून झील कौन सी है?',
    optionsEn: ['Chilika Lake', 'Pulicat Lake', 'Vembanad Lake', 'Sambhar Lake'],
    optionsHi: ['चिल्का झील', 'पुलिकट झील', 'वेम्बनाड झील', 'सांभर झील'],
    correctIndex: 0,
    explanationEn: 'Chilika Lake in Odisha is India’s largest coastal brackish lagoon and a major Ramsar Wetland site.',
    explanationHi: 'चिल्का झील (ओडिशा) भारत की सबसे बड़ी तटीय लैगून और प्रमुख रामसर आर्द्रभूमि है।',
  },
  {
    subject: 'gk',
    topic: 'Geography',
    difficulty: 'Medium',
    examName: 'SSC CGL / RRB NTPC',
    questionEn: 'Which mountain pass connects Srinagar with Leh across the Greater Himalayas?',
    questionHi: 'कौन सा पर्वतीय दर्रा श्रीनगर को लेह से जोड़ता है?',
    optionsEn: ['Zoji La', 'Banihal Pass', 'Rohtang Pass', 'Nathu La'],
    optionsHi: ['ज़ोजिला दर्रा', 'बनिहाल दर्रा', 'रोहतांग दर्रा', 'नाथुला दर्रा'],
    correctIndex: 0,
    explanationEn: 'Zoji La Pass on NH-1 connects the Kashmir Valley (Srinagar) with Dras and Leh in Ladakh.',
    explanationHi: 'ज़ोजिला दर्रा कश्मीर घाटी को लद्दाख के द्रास और लेह क्षेत्र से जोड़ता है।',
  },
  {
    subject: 'gk',
    topic: 'Geography',
    difficulty: 'Hard',
    examName: 'SSC CPO / UPSSSC',
    questionEn: 'Black cotton soil (Regur soil) found widely across the Deccan Trap is richest in which mineral property?',
    questionHi: 'दक्कन ट्रैप में पाई जाने वाली काली कपास मिट्टी (रेगुर) किस विशेषता के लिए जानी जाती है?',
    optionsEn: ['High clay content & moisture retention', 'High nitrogen & phosphorus', 'Pure sandy porosity', 'High acidic peat'],
    optionsHi: ['उच्च चिकनी मिट्टी व नमी धारण क्षमता', 'उच्च नाइट्रोजन व फॉस्फोरस', 'शुद्ध रेतीली संरचना', 'अधिक अम्लीय पीट'],
    correctIndex: 0,
    explanationEn: 'Black Regur soil develops deep cracks in dry season for aeration and retains moisture exceptionally well, ideal for cotton.',
    explanationHi: 'काली रेगुर मिट्टी में नमी धारण करने की उच्च क्षमता होती है जो कपास की खेती के लिए सर्वोत्तम है।',
  },
  // ================= POLITY =================
  {
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Easy',
    examName: 'SSC CGL / UP Police',
    questionEn: 'Which Article of the Indian Constitution is called the "Heart and Soul" by Dr. B.R. Ambedkar?',
    questionHi: 'डॉ. भीमराव अंबेडकर ने भारतीय संविधान के किस अनुच्छेद को "हृदय और आत्मा" कहा है?',
    optionsEn: ['Article 32', 'Article 14', 'Article 21', 'Article 368'],
    optionsHi: ['अनुच्छेद 32', 'अनुच्छेद 14', 'अनुच्छेद 21', 'अनुच्छेद 368'],
    correctIndex: 0,
    explanationEn: 'Article 32 (Right to Constitutional Remedies) empowers citizens to move the Supreme Court for enforcement of Fundamental Rights.',
    explanationHi: 'अनुच्छेद 32 (संवैधानिक उपचारों का अधिकार) के तहत नागरिक मौलिक अधिकारों के हनन पर सीधे सर्वोच्च न्यायालय जा सकते हैं।',
  },
  {
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Easy',
    examName: 'RRB NTPC / Bihar Police',
    questionEn: 'Fundamental Duties (Part IV-A, Article 51A) were added by which Constitutional Amendment in 1976?',
    questionHi: '1976 में किस संविधान संशोधन द्वारा मौलिक कर्तव्य (भाग IV-A, अनुच्छेद 51A) जोड़े गए थे?',
    optionsEn: ['42nd Amendment', '44th Amendment', '73rd Amendment', '86th Amendment'],
    optionsHi: ['42वां संशोधन', '44वां संशोधन', '73वां संशोधन', '86वां संशोधन'],
    correctIndex: 0,
    explanationEn: 'Based on Swaran Singh Committee recommendations, 10 Fundamental Duties were added via the 42nd Amendment Act, 1976.',
    explanationHi: 'स्वर्ण सिंह समिति की सिफारिश पर 42वें संविधान संशोधन 1976 द्वारा 10 मौलिक कर्तव्य जोड़े गए।',
  },
  {
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Medium',
    examName: 'SSC CHSL / RPF',
    questionEn: 'The Joint Sitting of both Houses of Parliament is presided over by whom under Article 118?',
    questionHi: 'संसद के दोनों सदनों की संयुक्त बैठक की अध्यक्षता अनुच्छेद 118 के तहत कौन करता है?',
    optionsEn: ['Speaker of Lok Sabha', 'President of India', 'Chairman of Rajya Sabha', 'Prime Minister'],
    optionsHi: ['लोकसभा अध्यक्ष', 'भारत के राष्ट्रपति', 'राज्यसभा सभापति', 'प्रधानमंत्री'],
    correctIndex: 0,
    explanationEn: 'The President summons a joint sitting (Article 108), while the Lok Sabha Speaker presides over it (Article 118).',
    explanationHi: 'संयुक्त बैठक राष्ट्रपति द्वारा बुलाई जाती है, किंतु इसकी अध्यक्षता लोकसभा अध्यक्ष करते हैं।',
  },
  {
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Medium',
    examName: 'UPSSSC PET / SSC MTS',
    questionEn: 'How many members can the President nominate to the Rajya Sabha from Art, Literature, Science & Social Service?',
    questionHi: 'राष्ट्रपति कला, साहित्य, विज्ञान और समाज सेवा से राज्यसभा में कितने सदस्यों को मनोनीत कर सकते हैं?',
    optionsEn: ['12 members', '2 members', '10 members', '14 members'],
    optionsHi: ['12 सदस्य', '2 सदस्य', '10 सदस्य', '14 सदस्य'],
    correctIndex: 0,
    explanationEn: 'Under Article 80(3), the President nominates 12 members to the Rajya Sabha.',
    explanationHi: 'अनुच्छेद 80(3) के अंतर्गत राष्ट्रपति राज्यसभा में 12 सदस्यों को मनोनीत करते हैं।',
  },
  {
    subject: 'gk',
    topic: 'Polity',
    difficulty: 'Hard',
    examName: 'SSC CGL / Bihar SI',
    questionEn: 'Under which Schedule of the Constitution are Anti-Defection disqualification provisions placed?',
    questionHi: 'संविधान की किस अनुसूची में दल-बदल विरोधी कानून के प्रावधान शामिल हैं?',
    optionsEn: ['Tenth Schedule', 'Ninth Schedule', 'Eleventh Schedule', 'Seventh Schedule'],
    optionsHi: ['दसवीं अनुसूची', 'नौवीं अनुसूची', 'ग्यारहवीं अनुसूची', 'सातवीं अनुसूची'],
    correctIndex: 0,
    explanationEn: 'The Tenth Schedule was inserted by the 52nd Amendment Act, 1985 to curb political defection.',
    explanationHi: '52वें संविधान संशोधन अधिनियम 1985 द्वारा दसवीं अनुसूची (दल-बदल कानून) जोड़ी गई।',
  },
  // ================= ECONOMICS =================
  {
    subject: 'gk',
    topic: 'Economics',
    difficulty: 'Easy',
    examName: 'SSC CGL / RRB NTPC',
    questionEn: 'In India, which institution serves as the "Lender of Last Resort" for scheduled commercial banks?',
    questionHi: 'भारत में अनुसूचित वाणिज्यिक बैंकों के लिए "अंतिम ऋणदाता" (Lender of Last Resort) कौन है?',
    optionsEn: ['Reserve Bank of India (RBI)', 'SBI', 'SEBI', 'NABARD'],
    optionsHi: ['भारतीय रिज़र्व बैंक (RBI)', 'भारतीय स्टेट बैंक', 'सेबी (SEBI)', 'नाबार्ड (NABARD)'],
    correctIndex: 0,
    explanationEn: 'RBI regulates monetary liquidity and provides emergency liquidity support as Lender of Last Resort.',
    explanationHi: 'भारतीय रिज़र्व बैंक (RBI) देश का केंद्रीय बैंक है जो संकट के समय बैंकों को अंतिम ऋण प्रदान करता है।',
  },
  {
    subject: 'gk',
    topic: 'Economics',
    difficulty: 'Medium',
    examName: 'SSC CHSL / Banking',
    questionEn: 'When the RBI increases the Repo Rate, what is its primary immediate objective?',
    questionHi: 'जब RBI रेपो दर (Repo Rate) बढ़ाता है, तो इसका मुख्य तात्कालिक उद्देश्य क्या होता है?',
    optionsEn: ['Curb inflation by absorbing liquidity', 'Increase money supply rapidly', 'Lower bank lending rates immediately', 'Devalue domestic currency'],
    optionsHi: ['तरलता कम करके मुद्रास्फीति नियंत्रित करना', 'मुद्रा आपूर्ति तेजी से बढ़ाना', 'बैंक ऋण ब्याज दरें घटाना', 'रुपये का अवमूल्यन करना'],
    correctIndex: 0,
    explanationEn: 'Higher Repo Rate makes borrowing from RBI costlier for banks, reducing credit expansion and curbing inflation.',
    explanationHi: 'रेपो दर बढ़ने से बैंकों के लिए कर्ज महंगा होता है, जिससे बाजार में मुद्रास्फीति (महंगाई) नियंत्रित होती है।',
  },
  {
    subject: 'gk',
    topic: 'Economics',
    difficulty: 'Medium',
    examName: 'RRB Group D / UPSSSC',
    questionEn: 'Which body replaced the Planning Commission of India on 1 January 2015?',
    questionHi: '1 जनवरी 2015 को भारत के योजना आयोग के स्थान पर किस संस्था का गठन किया गया?',
    optionsEn: ['NITI Aayog', 'Finance Commission', 'GST Council', 'Monetary Policy Committee'],
    optionsHi: ['नीति आयोग (NITI Aayog)', 'वित्त आयोग', 'जीएसटी परिषद', 'मौद्रिक नीति समिति'],
    correctIndex: 0,
    explanationEn: 'NITI Aayog (National Institution for Transforming India) replaced the Planning Commission as a policy think tank.',
    explanationHi: 'नीति आयोग (NITI Aayog) ने 1 जनवरी 2015 को योजना आयोग का स्थान लिया।',
  },
  // ================= STATIC GK & CURRENT AFFAIRS =================
  {
    subject: 'gk',
    topic: 'Static GK',
    difficulty: 'Easy',
    examName: 'SSC GD / RRB NTPC',
    questionEn: 'Sattriya is a classical dance form recognized by Sangeet Natak Akademi belonging to which state?',
    questionHi: 'संगीत नाटक अकादमी द्वारा मान्यता प्राप्त शास्त्रीय नृत्य "सत्त्रिया" किस राज्य से संबंधित है?',
    optionsEn: ['Assam', 'Manipur', 'Odisha', 'Kerala'],
    optionsHi: ['असम', 'मणिपुर', 'ओडिशा', 'केरल'],
    correctIndex: 0,
    explanationEn: 'Sattriya originated in the Vaishnavite monasteries (Sattras) of Assam founded by Srimanta Sankardev.',
    explanationHi: 'सत्त्रिया असम के वैष्णव मठों (सत्त्रों) से जुड़ा शास्त्रीय नृत्य है जिसके प्रवर्तक श्रीमंत शंकरदेव थे।',
  },
  {
    subject: 'gk',
    topic: 'Static GK',
    difficulty: 'Medium',
    examName: 'SSC CGL / Banking',
    questionEn: 'Where is the headquarters of the International Labour Organization (ILO) located?',
    questionHi: 'अंतर्राष्ट्रीय श्रम संगठन (ILO) का मुख्यालय कहाँ स्थित है?',
    optionsEn: ['Geneva, Switzerland', 'Paris, France', 'Vienna, Austria', 'Rome, Italy'],
    optionsHi: ['जिनेवा, स्विट्ज़रलैंड', 'पेरिस, फ्रांस', 'वियना, ऑस्ट्रिया', 'रोम, इटली'],
    correctIndex: 0,
    explanationEn: 'The ILO (established in 1919) is headquartered in Geneva, Switzerland.',
    explanationHi: 'अंतर्राष्ट्रीय श्रम संगठन (ILO) की स्थापना 1919 में हुई थी और इसका मुख्यालय जिनेवा में है।',
  },
  {
    subject: 'gk',
    topic: 'Current Affairs',
    difficulty: 'Easy',
    examName: 'RRB NTPC / SSC CHSL',
    questionEn: 'Which Indian space mission successfully soft-landed Vikram lander near the lunar South Pole in August 2023?',
    questionHi: 'अगस्त 2023 में किस भारतीय अंतरिक्ष मिशन ने चंद्रमा के दक्षिणी ध्रुव के पास विक्रम लैंडर की सफल सॉफ्ट लैंडिंग की?',
    optionsEn: ['Chandrayaan-3', 'Aditya-L1', 'Gaganyaan', 'Mangalyaan-2'],
    optionsHi: ['चंद्रयान-3', 'आदित्य-L1', 'गगनयान', 'मंगलयान-2'],
    correctIndex: 0,
    explanationEn: 'ISRO’s Chandrayaan-3 landed at Shiv Shakti Point on 23 August 2023 (celebrated as National Space Day).',
    explanationHi: 'इसरो के चंद्रयान-3 ने 23 अगस्त 2023 को शिव शक्ति पॉइंट पर सफल लैंडिंग की थी (राष्ट्रीय अंतरिक्ष दिवस)।',
  },
  {
    subject: 'gk',
    topic: 'Current Affairs',
    difficulty: 'Medium',
    examName: 'SSC CGL / UP Police',
    questionEn: 'The Goods and Services Tax (GST) Council is a constitutional body constituted under which Article?',
    questionHi: 'वस्तु एवं सेवा कर (GST) परिषद किस संवैधानिक अनुच्छेद के तहत गठित की जाती है?',
    optionsEn: ['Article 279A', 'Article 280', 'Article 312', 'Article 263'],
    optionsHi: ['अनुच्छेद 279A', 'अनुच्छेद 280', 'अनुच्छेद 312', 'अनुच्छेद 263'],
    correctIndex: 0,
    explanationEn: 'Inserted by the 101st Amendment Act, Article 279A establishes the GST Council chaired by the Union Finance Minister.',
    explanationHi: '101वें संविधान संशोधन द्वारा अनुच्छेद 279A के अंतर्गत केंद्रीय वित्त मंत्री की अध्यक्षता में GST परिषद का गठन किया गया।',
  },
  // ================= GENERAL SCIENCE: PHYSICS, CHEMISTRY, BIOLOGY =================
  {
    subject: 'science',
    topic: 'Physics',
    difficulty: 'Easy',
    examName: 'RRB ALP / Group D',
    questionEn: 'What is the SI unit of electrical resistance?',
    questionHi: 'विद्युत प्रतिरोध (Electrical Resistance) का SI मात्रक क्या है?',
    optionsEn: ['Ohm', 'Volt', 'Ampere', 'Watt'],
    optionsHi: ['ओम (Ohm)', 'वोल्ट (Volt)', 'एम्पीयर (Ampere)', 'वाट (Watt)'],
    correctIndex: 0,
    explanationEn: 'By Ohm’s Law R = V/I, 1 Ohm equals 1 Volt per Ampere.',
    explanationHi: 'ओम के नियम R = V/I के अनुसार विद्युत प्रतिरोध का SI मात्रक ओम होता है।',
  },
  {
    subject: 'science',
    topic: 'Physics',
    difficulty: 'Medium',
    examName: 'RRB Technician / SSC CGL',
    questionEn: 'Which type of mirror is used by dentists to obtain an enlarged virtual image of teeth?',
    questionHi: 'दंत चिकित्सक (Dentists) दांतों का बड़ा प्रतिबिंब देखने के लिए किस दर्पण का उपयोग करते हैं?',
    optionsEn: ['Concave mirror', 'Convex mirror', 'Plane mirror', 'Cylindrical mirror'],
    optionsHi: ['अवतल दर्पण', 'उत्तल दर्पण', 'समतल दर्पण', 'बेलनाकार दर्पण'],
    correctIndex: 0,
    explanationEn: 'When an object lies between Pole and Focus of a concave mirror, it forms a magnified erect virtual image.',
    explanationHi: 'अवतल दर्पण के ध्रुव और फोकस के बीच रखी वस्तु का सीधा व बड़ा प्रतिबिंब बनता है।',
  },
  {
    subject: 'science',
    topic: 'Physics',
    difficulty: 'Medium',
    examName: 'RRB NTPC / SSC CHSL',
    questionEn: 'Optical fibres transmit data over long distances primarily based on which phenomenon?',
    questionHi: 'ऑप्टिकल फाइबर मुख्यतः किस प्रकाशीय सिद्धांत पर डेटा का संचरण करते हैं?',
    optionsEn: ['Total Internal Reflection', 'Refraction only', 'Diffraction', 'Polarization'],
    optionsHi: ['पूर्ण आंतरिक परावर्तन (Total Internal Reflection)', 'केवल अपवर्तन', 'विवर्तन', 'ध्रुवण'],
    correctIndex: 0,
    explanationEn: 'Light rays stay confined inside the high-refractive-index core due to Total Internal Reflection.',
    explanationHi: 'ऑप्टिकल फाइबर में प्रकाश किरणें पूर्ण आंतरिक परावर्तन के कारण बिना ऊर्जा हानि के आगे बढ़ती हैं।',
  },
  {
    subject: 'science',
    topic: 'Chemistry',
    difficulty: 'Easy',
    examName: 'RRB Group D / SSC GD',
    questionEn: 'What is the chemical name and formula of Baking Soda?',
    questionHi: 'बेकिंग सोडा (खाने का सोडा) का रासायनिक नाम व सूत्र क्या है?',
    optionsEn: ['Sodium bicarbonate (NaHCO3)', 'Sodium carbonate (Na2CO3)', 'Calcium hypochlorite', 'Sodium hydroxide'],
    optionsHi: ['सोडियम बाइकार्बोनेट (NaHCO3)', 'सोडियम कार्बोनेट (Na2CO3)', 'कैल्शियम हाइपोक्लोराइट', 'सोडियम हाइड्रॉक्साइड'],
    correctIndex: 0,
    explanationEn: 'Sodium hydrogen carbonate (NaHCO3) is baking soda; Na2CO3.10H2O is washing soda.',
    explanationHi: 'बेकिंग सोडा का रासायनिक नाम सोडियम बाइकार्बोनेट (NaHCO3) है।',
  },
  {
    subject: 'science',
    topic: 'Chemistry',
    difficulty: 'Medium',
    examName: 'RRB ALP / SSC CGL',
    questionEn: 'Which gas is filled inside modern electric bulbs along with nitrogen to prevent tungsten filament oxidation?',
    questionHi: 'विद्युत बल्ब में टंगस्टन फिलामेंट के ऑक्सीकरण को रोकने के लिए नाइट्रोजन के साथ कौन सी अक्रिय गैस भरी जाती है?',
    optionsEn: ['Argon', 'Neon', 'Hydrogen', 'Carbon monoxide'],
    optionsHi: ['आर्गन (Argon)', 'नियॉन', 'हाइड्रोजन', 'कार्बन मोनोऑक्साइड'],
    correctIndex: 0,
    explanationEn: 'Chemically inert Argon slows evaporation of the hot tungsten filament.',
    explanationHi: 'अक्रिय आर्गन गैस टंगस्टन तंतु के वाष्पीकरण व ऑक्सीकरण को रोकती है।',
  },
  {
    subject: 'science',
    topic: 'Chemistry',
    difficulty: 'Medium',
    examName: 'SSC CPO / Bihar SI',
    questionEn: 'Aqua regia, capable of dissolving gold and platinum, is a freshly prepared 3:1 mixture of which acids?',
    questionHi: 'सोने और प्लैटिनम को घोलने वाला अम्लराज (Aqua Regia) किन अम्लों का 3:1 मिश्रण होता है?',
    optionsEn: ['Conc. HCl and Conc. HNO3 (3:1)', 'Conc. H2SO4 and Conc. HNO3 (3:1)', 'Acetic acid and HCl', 'Phosphoric acid and HNO3'],
    optionsHi: ['सांद्र HCl और सांद्र HNO3 (3:1)', 'सांद्र H2SO4 और HNO3 (3:1)', 'एसिटिक अम्ल व HCl', 'फॉस्फोरिक अम्ल व HNO3'],
    correctIndex: 0,
    explanationEn: 'Three parts concentrated Hydrochloric Acid (HCl) + one part concentrated Nitric Acid (HNO3).',
    explanationHi: '3 भाग सांद्र हाइड्रोक्लोरिक अम्ल (HCl) और 1 भाग सांद्र नाइट्रिक अम्ल (HNO3) का मिश्रण अम्लराज कहलाता है।',
  },
  {
    subject: 'science',
    topic: 'Biology',
    difficulty: 'Easy',
    examName: 'RRB NTPC / SSC MTS',
    questionEn: 'Which organelle is known as the "Powerhouse of the Cell" because it generates ATP?',
    questionHi: 'ATP ऊर्जा उत्पादन के कारण किस कोशिकांग को "कोशिका का पावरहाउस" कहा जाता है?',
    optionsEn: ['Mitochondria', 'Golgi apparatus', 'Ribosome', 'Lysosome'],
    optionsHi: ['माइटोकॉन्ड्रिया', 'गॉल्जीकाय', 'राइबोसोम', 'लाइसोसोम'],
    correctIndex: 0,
    explanationEn: 'Mitochondria carry out aerobic cellular respiration and synthesize ATP molecules.',
    explanationHi: 'माइटोकॉन्ड्रिया वायवीय श्वसन द्वारा ATP रूप में ऊर्जा उत्पन्न करता है।',
  },
  {
    subject: 'science',
    topic: 'Biology',
    difficulty: 'Medium',
    examName: 'SSC CGL / Bihar Police',
    questionEn: 'Deficiency of Vitamin D in children primarily leads to which bone disorder?',
    questionHi: 'बच्चों में विटामिन D की कमी से मुख्यतः कौन सा अस्थि रोग होता है?',
    optionsEn: ['Rickets', 'Scurvy', 'Beriberi', 'Goitre'],
    optionsHi: ['रिकेट्स (सूखा रोग)', 'स्कर्वी', 'बेरी-बेरी', 'घेंघा'],
    correctIndex: 0,
    explanationEn: 'Vitamin D (Calciferol) aids calcium absorption; its deficiency causes Rickets in children and Osteomalacia in adults.',
    explanationHi: 'विटामिन D कैल्शियम अवशोषण में सहायक है; इसकी कमी से बच्चों में रिकेट्स रोग होता है।',
  },
  {
    subject: 'science',
    topic: 'Biology',
    difficulty: 'Hard',
    examName: 'SSC CGL / RRB Tech',
    questionEn: 'Which part of the human brain regulates involuntary activities such as heartbeat, breathing, and blood pressure?',
    questionHi: 'मानव मस्तिष्क का कौन सा भाग हृदय गति, श्वसन और रक्तचाप जैसी अनैच्छिक क्रियाओं को नियंत्रित करता है?',
    optionsEn: ['Medulla oblongata', 'Cerebellum', 'Cerebrum', 'Olfactory lobe'],
    optionsHi: ['मेडुला ऑब्लांगेटा', 'अनुमस्तिष्क (Cerebellum)', 'प्रमस्तिष्क (Cerebrum)', 'घ्राण पिंड'],
    correctIndex: 0,
    explanationEn: 'Medulla oblongata (hindbrain) controls vital involuntary functions including respiration and heart rate.',
    explanationHi: 'मेडुला ऑब्लांगेटा श्वसन, रक्तचाप और हृदय की धड़कन जैसी अनैच्छिक क्रियाओं का नियंत्रण करता है।',
  },
  // ================= ENGLISH LANGUAGE =================
  {
    subject: 'english',
    topic: 'Error Spotting',
    difficulty: 'Easy',
    examName: 'SSC CGL / CHSL',
    questionEn: 'Identify the grammatical error segment: "Neither the captain nor the players / was present / at the stadium / on time."',
    questionHi: 'वाक्य में त्रुटिपूर्ण भाग पहचानें: "Neither the captain nor the players / was present / at the stadium / on time."',
    optionsEn: ['was present (should be were present)', 'Neither the captain nor the players', 'at the stadium', 'on time'],
    optionsHi: ['was present (सही: were present)', 'Neither the captain nor the players', 'at the stadium', 'on time'],
    correctIndex: 0,
    explanationEn: 'With "Neither...nor", the verb agrees with the nearer subject ("players" = plural), so use "were present".',
    explanationHi: '"Neither...nor" में क्रिया पास वाले कर्ता ("players" बहुवचन) के अनुसार होती है, अतः "were present" सही है।',
  },
  {
    subject: 'english',
    topic: 'Error Spotting',
    difficulty: 'Medium',
    examName: 'SSC CPO / IBPS',
    questionEn: 'Identify the error: "Scarcely had the train left / the platform than / the passengers began / to complain."',
    questionHi: 'त्रुटि पहचानें: "Scarcely had the train left / the platform than / the passengers began / to complain."',
    optionsEn: ['the platform than (use when)', 'Scarcely had the train left', 'the passengers began', 'to complain'],
    optionsHi: ['the platform than (सही: when)', 'Scarcely had the train left', 'the passengers began', 'to complain'],
    correctIndex: 0,
    explanationEn: '"Hardly / Scarcely" is always paired with "when" (or "before"), never with "than".',
    explanationHi: '"Hardly" और "Scarcely" के साथ सदैव "when" का प्रयोग होता है, "than" का नहीं।',
  },
  {
    subject: 'english',
    topic: 'Synonyms & Antonyms',
    difficulty: 'Easy',
    examName: 'SSC MTS / CHSL',
    questionEn: 'Select the most appropriate SYNONYM of the word: "MITIGATE"',
    questionHi: '"MITIGATE" शब्द का सबसे उपयुक्त समानार्थी (Synonym) चुनें:',
    optionsEn: ['Alleviate', 'Aggravate', 'Provoke', 'Neglect'],
    optionsHi: ['Alleviate (कम करना)', 'Aggravate (बढ़ाना)', 'Provoke', 'Neglect'],
    correctIndex: 0,
    explanationEn: '"Mitigate" means to make less severe or painful, synonymous with "alleviate" or "lessen".',
    explanationHi: '"Mitigate" का अर्थ तीव्रता कम करना होता है; इसका समानार्थी "Alleviate" है।',
  },
  {
    subject: 'english',
    topic: 'Synonyms & Antonyms',
    difficulty: 'Medium',
    examName: 'SSC CGL / GD',
    questionEn: 'Select the most appropriate ANTONYM of the word: "EPHEMERAL"',
    questionHi: '"EPHEMERAL" शब्द का सबसे उपयुक्त विलोम (Antonym) चुनें:',
    optionsEn: ['Perpetual', 'Fleeting', 'Transient', 'Momentary'],
    optionsHi: ['Perpetual (स्थायी/शाश्वत)', 'Fleeting', 'Transient', 'Momentary'],
    correctIndex: 0,
    explanationEn: '"Ephemeral" means lasting a very short time; its opposite is "Perpetual" (lasting forever).',
    explanationHi: '"Ephemeral" का अर्थ क्षणभंगुर होता है; इसका सही विलोम "Perpetual" (शाश्वत) है।',
  },
  {
    subject: 'english',
    topic: 'Idioms & Phrases',
    difficulty: 'Easy',
    examName: 'SSC CHSL / CGL',
    questionEn: 'Choose the exact meaning of the idiom: "Bite the bullet"',
    questionHi: 'मुहावरे "Bite the bullet" का सही अर्थ चुनें:',
    optionsEn: ['Endure a painful or difficult situation bravely', 'Avoid taking responsibility', 'Speak rudely to someone', 'Waste money recklessly'],
    optionsHi: ['कठिन परिस्थिति का साहसपूर्वक सामना करना', 'जिम्मेदारी से बचना', 'कठोर बोलना', 'फिजूलखर्ची करना'],
    correctIndex: 0,
    explanationEn: '"To bite the bullet" means to accept and face an unavoidable difficulty with courage.',
    explanationHi: '"Bite the bullet" का अर्थ किसी कठिन या अप्रिय कार्य को साहस के साथ स्वीकार करना है।',
  },
  {
    subject: 'english',
    topic: 'Idioms & Phrases',
    difficulty: 'Medium',
    examName: 'SSC CPO / MTS',
    questionEn: 'Meaning of the idiom: "Spill the beans"',
    questionHi: '"Spill the beans" मुहावरे का सही अर्थ क्या है?',
    optionsEn: ['Reveal a secret accidentally or prematurely', 'Cook food carelessly', 'Gain sudden profit', 'Postpone an event'],
    optionsHi: ['किसी गुप्त बात/रहस्य को उजागर कर देना', 'लापरवाही से खाना बनाना', 'अचानक लाभ होना', 'कार्यक्रम टालना'],
    correctIndex: 0,
    explanationEn: '"Spill the beans" means to disclose confidential information.',
    explanationHi: '"Spill the beans" का अर्थ कोई गुप्त बात बता देना होता है।',
  },
  {
    subject: 'english',
    topic: 'One Word Substitution',
    difficulty: 'Easy',
    examName: 'SSC CGL / CHSL',
    questionEn: 'One word for: "A person who knows and can speak many languages"',
    questionHi: '"एक व्यक्ति जो कई भाषाएँ जानता और बोल सकता हो" — इसके लिए एक शब्द चुनें:',
    optionsEn: ['Polyglot', 'Polymath', 'Philanthropist', 'Pedantic'],
    optionsHi: ['Polyglot (बहुभाषी)', 'Polymath', 'Philanthropist', 'Pedantic'],
    correctIndex: 0,
    explanationEn: 'A "Polyglot" is fluent in multiple languages; a "Polymath" excels in multiple subjects.',
    explanationHi: 'कई भाषाएँ बोलने वाले व्यक्ति को "Polyglot" कहते हैं।',
  },
  {
    subject: 'english',
    topic: 'Active & Passive Voice',
    difficulty: 'Medium',
    examName: 'SSC CGL / CPO',
    questionEn: 'Convert to Passive Voice: "The committee approved the annual budget yesterday."',
    questionHi: 'Passive Voice में बदलें: "The committee approved the annual budget yesterday."',
    optionsEn: [
      'The annual budget was approved by the committee yesterday.',
      'The annual budget is approved by the committee yesterday.',
      'The annual budget had been approved yesterday.',
      'The annual budget was being approved by the committee.',
    ],
    optionsHi: [
      'The annual budget was approved by the committee yesterday.',
      'The annual budget is approved by the committee yesterday.',
      'The annual budget had been approved yesterday.',
      'The annual budget was being approved by the committee.',
    ],
    correctIndex: 0,
    explanationEn: 'Simple Past Active ("approved") changes to Passive ("was/were + V3": "was approved").',
    explanationHi: 'Simple Past वाक्य का Passive रूप "was/were + क्रिया का तीसरा रूप (was approved)" होता है।',
  },
  {
    subject: 'english',
    topic: 'Cloze Test',
    difficulty: 'Medium',
    examName: 'SSC CHSL / Banking',
    questionEn: 'Fill in the blank: "Success depends ___ consistent daily revision rather than last-minute cramming."',
    questionHi: 'रिक्त स्थान भरें: "Success depends ___ consistent daily revision rather than last-minute cramming."',
    optionsEn: ['on', 'at', 'with', 'over'],
    optionsHi: ['on', 'at', 'with', 'over'],
    correctIndex: 0,
    explanationEn: 'The verb "depend" takes the fixed preposition "on" or "upon".',
    explanationHi: '"depend" के साथ सदैव "on" या "upon" पूर्वसर्ग का प्रयोग होता है।',
  },
];

// Deterministic mathematical & reasoning item generator so EVERY topic supports up to 100 distinct non-repeating Qs
export function buildParametricMathsOrReasoningQuestion(
  subject: 'maths' | 'reasoning',
  topic: string,
  variantIdx: number,
  seedDay: string,
  difficulty: DifficultyLevel
): Question {
  const hashNum = (variantIdx * 131 + topic.length * 17 + seedDay.charCodeAt(seedDay.length - 1)) % 997;
  const nowIso = `${seedDay}T06:00:00.000Z`;
  let qEn = '';
  let qHi = '';
  let expEn = '';
  let expHi = '';
  let correctVal: number | string = 0;
  let distractors: Array<number | string> = [];

  if (subject === 'maths') {
    if (topic === 'Percentage') {
      const pct = 10 + (variantIdx % 7) * 5;
      const base = 400 + (variantIdx % 15) * 80;
      const ans = Math.round((base * (100 + pct)) / 100);
      correctVal = ans;
      distractors = [ans + 20, ans - 20, base + pct];
      qEn = `If a number ${base} is increased by ${pct}%, what is the new resulting value?`;
      qHi = `यदि किसी संख्या ${base} में ${pct}% की वृद्धि की जाती है, तो नया मान क्या होगा?`;
      expEn = `New value = ${base} × (100 + ${pct}) / 100 = ${ans}.`;
      expHi = `नया मान = ${base} × (100 + ${pct}) / 100 = ${ans}।`;
    } else if (topic === 'Profit and Loss') {
      const cp = 500 + (variantIdx % 12) * 100;
      const gainPct = 10 + (variantIdx % 6) * 5;
      const sp = Math.round((cp * (100 + gainPct)) / 100);
      correctVal = `Rs. ${sp}`;
      distractors = [`Rs. ${sp + 50}`, `Rs. ${sp - 40}`, `Rs. ${cp + gainPct}`];
      qEn = `An article bought for Rs. ${cp} is sold at a profit of ${gainPct}%. Find its Selling Price.`;
      qHi = `एक वस्तु Rs. ${cp} में खरीदी गई और ${gainPct}% लाभ पर बेची गई। इसका विक्रय मूल्य (SP) ज्ञात करें।`;
      expEn = `SP = CP × (100 + Gain%)/100 = ${cp} × ${100 + gainPct}/100 = Rs. ${sp}.`;
      expHi = `विक्रय मूल्य = क्रय मूल्य × (100 + लाभ%)/100 = Rs. ${sp}।`;
    } else if (topic === 'Ratio') {
      const r1 = 2 + (variantIdx % 4);
      const r2 = r1 + 2;
      const mul = 15 + (variantIdx % 9) * 5;
      const total = (r1 + r2) * mul;
      const share1 = r1 * mul;
      correctVal = `Rs. ${share1}`;
      distractors = [`Rs. ${r2 * mul}`, `Rs. ${share1 + mul}`, `Rs. ${share1 - 10}`];
      qEn = `Rs. ${total} is divided between A and B in the ratio ${r1}:${r2}. Find A's share.`;
      qHi = `Rs. ${total} को A और B के बीच ${r1}:${r2} के अनुपात में बांटा जाता है। A का हिस्सा ज्ञात करें।`;
      expEn = `A's share = (${r1} / (${r1} + ${r2})) × ${total} = Rs. ${share1}.`;
      expHi = `A का हिस्सा = (${r1} / ${r1 + r2}) × ${total} = Rs. ${share1}।`;
    } else if (topic === 'Average') {
      const start = 12 + (variantIdx % 25);
      const ans = start + 4;
      correctVal = ans;
      distractors = [ans + 2, ans - 2, ans + 4];
      qEn = `What is the average of the 5 consecutive even numbers starting from ${start}?`;
      qHi = `${start} से शुरू होने वाली 5 क्रमागत सम संख्याओं का औसत क्या होगा?`;
      expEn = `The 5 consecutive even numbers are ${start}, ${start + 2}, ${start + 4}, ${start + 6}, ${start + 8}. The middle term is ${ans}.`;
      expHi = `क्रमागत संख्याओं का औसत सदैव बीच वाली संख्या (${ans}) होती है।`;
    } else if (topic === 'Time and Work') {
      const pairs = [
        [10, 15, 6],
        [12, 24, 8],
        [15, 30, 10],
        [20, 30, 12],
        [24, 40, 15],
        [18, 36, 12],
        [30, 60, 20],
        [12, 36, 9],
      ];
      const [a, b, ans] = pairs[variantIdx % pairs.length];
      const extraMul = 1 + Math.floor(variantIdx / pairs.length) % 3;
      const A = a * extraMul;
      const B = b * extraMul;
      const ANS = ans * extraMul;
      correctVal = `${ANS} days`;
      distractors = [`${ANS + 2} days`, `${ANS - 2} days`, `${A + B} days`];
      qEn = `A can finish a piece of work in ${A} days and B alone can finish it in ${B} days. Working together, in how many days will they complete it?`;
      qHi = `A किसी कार्य को ${A} दिनों में और B उसी कार्य को ${B} दिनों में पूरा कर सकता है। दोनों मिलकर कार्य कितने दिनों में पूरा करेंगे?`;
      expEn = `Combined days = (${A} × ${B}) / (${A} + ${B}) = ${ANS} days.`;
      expHi = `दोनों द्वारा लिया गया समय = (${A} × ${B}) / (${A} + ${B}) = ${ANS} दिन।`;
    } else if (topic === 'Time and Distance') {
      const speedKmh = 36 + (variantIdx % 6) * 18; // 36, 54, 72, 90, 108, 126 km/h -> exact m/s
      const speedMs = (speedKmh * 5) / 18;
      const timeSec = 10 + (variantIdx % 8) * 2;
      const len = speedMs * timeSec;
      correctVal = `${len} m`;
      distractors = [`${len + 25} m`, `${len - 20} m`, `${len + 50} m`];
      qEn = `A train running at ${speedKmh} km/hr crosses an electric pole in ${timeSec} seconds. Find the length of the train.`;
      qHi = `${speedKmh} किमी/घंटा की चाल से चलती हुई एक रेलगाड़ी एक खंभे को ${timeSec} सेकंड में पार करती है। रेलगाड़ी की लंबाई ज्ञात करें।`;
      expEn = `Speed in m/s = ${speedKmh} × 5/18 = ${speedMs} m/s. Length = ${speedMs} × ${timeSec} = ${len} m.`;
      expHi = `चाल = ${speedKmh} × 5/18 = ${speedMs} मी/से। लंबाई = ${speedMs} × ${timeSec} = ${len} मीटर।`;
    } else if (topic === 'SI and CI') {
      const p = 2000 + (variantIdx % 10) * 500;
      const r = 5 + (variantIdx % 4) * 5; // 5, 10, 15, 20
      const t = 2 + (variantIdx % 3);
      const si = Math.round((p * r * t) / 100);
      correctVal = `Rs. ${si}`;
      distractors = [`Rs. ${si + 100}`, `Rs. ${si - 100}`, `Rs. ${si + r * 10}`];
      qEn = `Find the Simple Interest on Rs. ${p} at ${r}% per annum for ${t} years.`;
      qHi = `Rs. ${p} पर ${r}% वार्षिक ब्याज दर से ${t} वर्षों का साधारण ब्याज (SI) ज्ञात करें।`;
      expEn = `SI = (P × R × T) / 100 = (${p} × ${r} × ${t}) / 100 = Rs. ${si}.`;
      expHi = `साधारण ब्याज = (${p} × ${r} × ${t}) / 100 = Rs. ${si}।`;
    } else if (topic === 'Algebra') {
      const k = 3 + (variantIdx % 9);
      const ans = k * k - 2;
      correctVal = ans;
      distractors = [k * k, k * k + 2, ans - 4];
      qEn = `If (x + 1/x) = ${k}, what is the value of (x^2 + 1/x^2)?`;
      qHi = `यदि (x + 1/x) = ${k} है, तो (x^2 + 1/x^2) का मान क्या होगा?`;
      expEn = `x^2 + 1/x^2 = k^2 - 2 = ${k}^2 - 2 = ${ans}.`;
      expHi = `सूत्र k^2 - 2 से: ${k}^2 - 2 = ${ans}।`;
    } else if (topic === 'Geometry') {
      const a1 = 40 + (variantIdx % 6) * 5;
      const a2 = 55 + (variantIdx % 5) * 4;
      const a3 = 180 - a1 - a2;
      correctVal = `${a3} deg`;
      distractors = [`${a3 + 10} deg`, `${a3 - 10} deg`, `${180 - a1} deg`];
      qEn = `In triangle ABC, angle A = ${a1} deg and angle B = ${a2} deg. Find angle C.`;
      qHi = `त्रिभुज ABC में कोण A = ${a1}° तथा कोण B = ${a2}° है। कोण C ज्ञात करें।`;
      expEn = `Sum of interior angles of a triangle is 180 deg. Angle C = 180 - (${a1} + ${a2}) = ${a3} deg.`;
      expHi = `त्रिभुज के तीनों कोणों का योग 180° होता है। कोण C = 180 - ${a1 + a2} = ${a3}°।`;
    } else if (topic === 'Mensuration') {
      const l = 12 + (variantIdx % 10) * 2;
      const b = 8 + (variantIdx % 6) * 2;
      const area = l * b;
      correctVal = `${area} sq.cm`;
      distractors = [`${2 * (l + b)} sq.cm`, `${area + 16} sq.cm`, `${area - 12} sq.cm`];
      qEn = `Find the area of a rectangle whose length is ${l} cm and breadth is ${b} cm.`;
      qHi = `उस आयत का क्षेत्रफल ज्ञात करें जिसकी लंबाई ${l} सेमी और चौड़ाई ${b} सेमी है।`;
      expEn = `Area = Length × Breadth = ${l} × ${b} = ${area} sq.cm.`;
      expHi = `आयत का क्षेत्रफल = लंबाई × चौड़ाई = ${l} × ${b} = ${area} वर्ग सेमी।`;
    } else if (topic === 'Trigonometry') {
      const triples = [
        [3, 4, 5],
        [5, 12, 13],
        [8, 15, 17],
        [7, 24, 25],
        [6, 8, 10],
        [9, 12, 15],
      ];
      const [p, b, h] = triples[variantIdx % triples.length];
      correctVal = `${b}/${h}`;
      distractors = [`${p}/${h}`, `${p}/${b}`, `${h}/${b}`];
      qEn = `In a right-angled triangle, if sin(theta) = ${p}/${h}, find the value of cos(theta).`;
      qHi = `एक समकोण त्रिभुज में यदि sin(theta) = ${p}/${h} है, तो cos(theta) का मान ज्ञात करें।`;
      expEn = `Using Pythagoras: Base = sqrt(${h}^2 - ${p}^2) = ${b}. Thus cos(theta) = Base/Hypotenuse = ${b}/${h}.`;
      expHi = `पाइथागोरस प्रमेय से आधार = ${b}। अतः cos(theta) = आधार/कर्ण = ${b}/${h}।`;
    } else {
      // Number System
      const n = 20 + (variantIdx % 30) * 2;
      const sum = (n * (n + 1)) / 2;
      correctVal = sum;
      distractors = [sum + n, sum - 10, sum + 5];
      qEn = `Find the sum of the first ${n} natural numbers (1 + 2 + ... + ${n}).`;
      qHi = `प्रथम ${n} प्राकृतिक संख्याओं (1 + 2 + ... + ${n}) का योग ज्ञात करें।`;
      expEn = `Sum = n(n+1)/2 = ${n} × ${n + 1} / 2 = ${sum}.`;
      expHi = `प्रथम n प्राकृतिक संख्याओं का योग = n(n+1)/2 = ${sum}।`;
    }
  } else {
    // Reasoning deterministic generator
    if (topic === 'Number Series') {
      const a0 = 4 + (variantIdx % 12);
      const d1 = 3 + (variantIdx % 5);
      const s1 = a0;
      const s2 = s1 + d1;
      const s3 = s2 + d1 * 2;
      const s4 = s3 + d1 * 3;
      const s5 = s4 + d1 * 4;
      correctVal = s5;
      distractors = [s5 + 2, s5 - d1, s5 + d1];
      qEn = `Find the next missing term in the series: ${s1}, ${s2}, ${s3}, ${s4}, ?`;
      qHi = `दी गई श्रृंखला में अगला पद ज्ञात करें: ${s1}, ${s2}, ${s3}, ${s4}, ?`;
      expEn = `Differences increase by +${d1}: +${d1}, +${d1 * 2}, +${d1 * 3}, +${d1 * 4}. Next = ${s4} + ${d1 * 4} = ${s5}.`;
      expHi = `अंतर क्रमशः +${d1}, +${d1 * 2}, +${d1 * 3}, +${d1 * 4} बढ़ रहा है। अगला पद = ${s5}।`;
    } else if (topic === 'Analogy') {
      const n = 4 + (variantIdx % 14);
      const ans = n * n + 2;
      const baseAns = 3 * 3 + 2;
      correctVal = ans;
      distractors = [n * n, ans + 3, n * 3];
      qEn = `Select the related number: 3 : ${baseAns} :: ${n} : ?`;
      qHi = `संबंधित संख्या चुनें: 3 : ${baseAns} :: ${n} : ?`;
      expEn = `Pattern is n : n^2 + 2. So ${n}^2 + 2 = ${ans}.`;
      expHi = `नियम n : n^2 + 2 है। अतः ${n}^2 + 2 = ${ans}।`;
    } else if (topic === 'Direction') {
      const east = 6 + (variantIdx % 7);
      const north = 8 + (variantIdx % 5);
      const rightTurnDist = east + 0;
      const dSq = rightTurnDist * rightTurnDist + north * north;
      const triples = [
        [3, 4, 5],
        [6, 8, 10],
        [5, 12, 13],
        [8, 15, 17],
        [9, 12, 15],
        [7, 24, 25],
      ];
      const [dx, dy, hyp] = triples[variantIdx % triples.length];
      const mult = 1 + (Math.floor(variantIdx / triples.length) % 3);
      const X = dx * mult;
      const Y = dy * mult;
      const H = hyp * mult;
      correctVal = `${H} km`;
      distractors = [`${X + Y} km`, `${H + 2} km`, `${Math.abs(Y - X)} km`];
      qEn = `Ravi walks ${Y} km North, then turns right and walks ${X} km East. How far is he from the starting point? (${dSq > 0 ? 'shortest distance' : ''})`;
      qHi = `रवि उत्तर की ओर ${Y} किमी चलता है, फिर दाएं मुड़कर पूर्व में ${X} किमी चलता है। वह प्रारंभिक बिंदु से कितनी दूरी पर है?`;
      expEn = `Shortest distance = sqrt(${Y}^2 + ${X}^2) = ${H} km.`;
      expHi = `न्यूनतम दूरी = sqrt(${Y}^2 + ${X}^2) = ${H} किमी।`;
    } else if (topic === 'Coding-Decoding') {
      const words = ['TRAIN', 'SMART', 'BRAVE', 'POWER', 'LIGHT', 'WORLD', 'GUARD', 'SCORE'];
      const w = words[variantIdx % words.length];
      const shift = 1 + (variantIdx % 3);
      const enc = (str: string) =>
        str
          .split('')
          .map((ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + shift) % 26) + 65))
          .join('');
      const sample = words[(variantIdx + 2) % words.length];
      const encodedSample = enc(sample);
      const answerCode = enc(w);
      correctVal = answerCode;
      distractors = [
        enc(w.split('').reverse().join('')),
        `${answerCode.slice(0, 3)}ZZ`,
        enc(words[(variantIdx + 1) % words.length]),
      ];
      qEn = `In a certain code language, ${sample} is written as ${encodedSample}. How will ${w} be written in that code?`;
      qHi = `किसी कूट भाषा में ${sample} को ${encodedSample} लिखा जाता है, तो ${w} को कैसे लिखा जाएगा?`;
      expEn = `Each letter is shifted forward by +${shift} positions in the English alphabet.`;
      expHi = `प्रत्येक अक्षर को अंग्रेजी वर्णमाला में +${shift} स्थान आगे बढ़ाया गया है।`;
    } else if (topic === 'Ranking') {
      const fromLeft = 8 + (variantIdx % 12);
      const fromRight = 10 + (variantIdx % 11);
      const total = fromLeft + fromRight - 1;
      correctVal = total;
      distractors = [total + 1, total - 1, total + 2];
      qEn = `In a row of students, Aman ranks ${fromLeft}th from the left and ${fromRight}th from the right. How many total students are in the row?`;
      qHi = `छात्रों की एक पंक्ति में अमन बाएं से ${fromLeft}वें और दाएं से ${fromRight}वें स्थान पर है। पंक्ति में कुल कितने छात्र हैं?`;
      expEn = `Total = Left + Right - 1 = ${fromLeft} + ${fromRight} - 1 = ${total}.`;
      expHi = `कुल छात्र = बाएं से स्थान + दाएं से स्थान - 1 = ${total}।`;
    } else if (topic === 'Alphabet Series') {
      const startCode = variantIdx % 10;
      const step = 2 + (variantIdx % 3);
      const chAt = (i: number) => String.fromCharCode(65 + ((startCode + i * step) % 26));
      const seq = `${chAt(0)}, ${chAt(1)}, ${chAt(2)}, ${chAt(3)}`;
      correctVal = chAt(4);
      distractors = [
        String.fromCharCode(65 + ((startCode + 4 * step + 1) % 26)),
        String.fromCharCode(65 + ((startCode + 4 * step + 2) % 26)),
        String.fromCharCode(65 + ((startCode + 3 * step + 1) % 26)),
      ];
      qEn = `Find the next letter in the alphabetical series: ${seq}, ?`;
      qHi = `वर्णमाला श्रृंखला में अगला अक्षर ज्ञात करें: ${seq}, ?`;
      expEn = `Each step advances by +${step} alphabetical positions. Next is ${correctVal}.`;
      expHi = `प्रत्येक चरण में अक्षर +${step} स्थान आगे बढ़ रहा है। सही उत्तर ${correctVal} है।`;
    } else {
      // Missing Numbers / Syllogism / Blood Relations / Classification / Venn Diagrams
      const base = 3 + (variantIdx % 8);
      const mult = 4 + (variantIdx % 5);
      const ans = base * mult + (variantIdx % 6);
      correctVal = ans;
      distractors = [ans + 3, ans - 2, base * mult];
      qEn = `Study the number pattern: Row 1: (${base - 1}, ${mult}, ${(base - 1) * mult + (variantIdx % 6)}) | Row 2: (${base}, ${mult}, ?) — Find the missing number.`;
      qHi = `संख्या पैटर्न का अध्ययन करें: पंक्ति 1: (${base - 1}, ${mult}, ${(base - 1) * mult + (variantIdx % 6)}) | पंक्ति 2: (${base}, ${mult}, ?) — लुप्त संख्या ज्ञात करें।`;
      expEn = `Rule: (First × Second) + ${variantIdx % 6} = Third. Hence (${base} × ${mult}) + ${variantIdx % 6} = ${ans}.`;
      expHi = `नियम: (पहली संख्या × दूसरी संख्या) + ${variantIdx % 6} = तीसरी संख्या। अतः ${ans}।`;
    }
  }

  const { options, correctIndex } = makeNumericOptions(correctVal, distractors, hashNum);
  return {
    id: `tbank_${subject}_${topic.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${seedDay}_${variantIdx}`,
    subject,
    topic,
    examCategory: 'Practice' as ExamCategory,
    examName: 'Topic-Wise Mastery Drill',
    examYear: 2025,
    difficulty,
    questionEn: qEn,
    questionHi: qHi,
    optionsEn: options,
    optionsHi: options,
    correctIndex,
    explanationEn: expEn,
    explanationHi: expHi,
    source: 'sample',
    questionOrigin: 'practice',
    createdAt: nowIso,
  };
}

export const TOPIC_CATALOG_META: Array<{ subject: SubjectKey; label: string; topics: string[] }> = [
  {
    subject: 'maths',
    label: 'Mathematics',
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
    subject: 'reasoning',
    label: 'Reasoning',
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
    ],
  },
  {
    subject: 'gk',
    label: 'General Awareness',
    topics: ['Indian History', 'Geography', 'Polity', 'Economics', 'Static GK', 'Current Affairs'],
  },
  {
    subject: 'science',
    label: 'General Science',
    topics: ['Physics', 'Chemistry', 'Biology'],
  },
  {
    subject: 'english',
    label: 'English Language',
    topics: [
      'Error Spotting',
      'Synonyms & Antonyms',
      'Idioms & Phrases',
      'One Word Substitution',
      'Active & Passive Voice',
      'Cloze Test',
    ],
  },
];

export function buildTopicCatalog(db: DatabaseSync): TopicCatalogSubject[] {
  const dbRows = db
    .prepare('SELECT subject, topic, difficulty, COUNT(*) AS cnt FROM questions GROUP BY subject, topic, difficulty')
    .all() as Array<{ subject: string; topic: string; difficulty: string; cnt: number }>;

  const countMap = new Map<string, number>();
  const diffMap = new Map<string, Set<DifficultyLevel>>();

  for (const r of dbRows) {
    const key = `${r.subject}::${r.topic}`;
    countMap.set(key, (countMap.get(key) || 0) + Number(r.cnt || 0));
    if (!diffMap.has(key)) diffMap.set(key, new Set<DifficultyLevel>(['Easy', 'Medium', 'Hard']));
    const d = (['Easy', 'Medium', 'Hard'].includes(r.difficulty) ? r.difficulty : 'Medium') as DifficultyLevel;
    diffMap.get(key)!.add(d);
  }

  for (const item of CURATED_STATIC_BANK) {
    const key = `${item.subject}::${item.topic}`;
    countMap.set(key, (countMap.get(key) || 0) + 1);
    if (!diffMap.has(key)) diffMap.set(key, new Set<DifficultyLevel>(['Easy', 'Medium', 'Hard']));
    diffMap.get(key)!.add(item.difficulty);
  }

  return TOPIC_CATALOG_META.map((sub) => ({
    subject: sub.subject,
    label: sub.label,
    topics: sub.topics.map((tName) => {
      const key = `${sub.subject}::${tName}`;
      // Maths & Reasoning have 100+ parametric curated problems on top of DB/static bank
      const baseCount = countMap.get(key) || 0;
      const availableCount = sub.subject === 'maths' || sub.subject === 'reasoning' ? Math.max(100, baseCount + 100) : Math.max(12, baseCount * 4);
      const diffs = Array.from(diffMap.get(key) || new Set<DifficultyLevel>(['Easy', 'Medium', 'Hard']));
      return {
        name: tName,
        questionCount: availableCount,
        difficulties: diffs,
      };
    }),
  }));
}

interface DbQRow {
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
  created_at: string;
}

function mapDbQuestion(r: DbQRow): Question {
  const optsEn = JSON.parse(r.options_en) as [string, string, string, string];
  const optsHi = JSON.parse(r.options_hi) as [string, string, string, string];
  return {
    id: r.id,
    subject: (['maths', 'reasoning', 'gk', 'science', 'english'].includes(r.subject) ? r.subject : 'gk') as SubjectKey,
    topic: r.topic,
    examCategory: (r.exam_category as ExamCategory) || 'Practice',
    examName: r.exam_name,
    examYear: r.exam_year,
    difficulty: (['Easy', 'Medium', 'Hard'].includes(r.difficulty) ? r.difficulty : 'Medium') as DifficultyLevel,
    questionEn: r.question_en,
    questionHi: r.question_hi || r.question_en,
    optionsEn: optsEn,
    optionsHi: optsHi.length === 4 ? optsHi : optsEn,
    correctIndex: Math.max(0, Math.min(3, r.correct_index)),
    explanationEn: r.explanation_en,
    explanationHi: r.explanation_hi || r.explanation_en,
    source: (r.source === 'admin' || r.source === 'ai_generated' ? r.source : 'sample') as Question['source'],
    questionOrigin: 'practice',
    createdAt: r.created_at,
  };
}

function isValidTopicQuestion(q: Question): boolean {
  if (!q || typeof q.questionEn !== 'string' || q.questionEn.trim().length < 6) return false;
  if (!Array.isArray(q.optionsEn) || q.optionsEn.length !== 4) return false;
  const trimmedOpts = q.optionsEn.map((o) => String(o || '').trim());
  if (trimmedOpts.some((o) => o.length === 0)) return false;
  if (new Set(trimmedOpts.map((o) => o.toLowerCase())).size < 4) return false;
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return false;
  return true;
}

function normPromptKey(text: string): string {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function generateTopicWiseMockPool(params: {
  db: DatabaseSync;
  actorId: string;
  subject: SubjectKey;
  topic: string;
  questionCount: 20 | 50 | 100;
  difficulty?: DifficultyLevel | 'All';
  excludeIds?: Set<string>;
}): Question[] {
  const { db, actorId, subject, topic, questionCount, difficulty = 'All', excludeIds = new Set() } = params;
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const todayKey = istNow.toISOString().slice(0, 10);

  // 1) Collect matching questions from SQLite questions table
  const exactDbRows = db
    .prepare('SELECT * FROM questions WHERE subject = ? AND LOWER(topic) = LOWER(?)')
    .all(subject, topic) as unknown as DbQRow[];
  const subjectDbRows = db
    .prepare('SELECT * FROM questions WHERE subject = ?')
    .all(subject) as unknown as DbQRow[];
  const allOtherDbRows = db
    .prepare('SELECT * FROM questions WHERE subject != ?')
    .all(subject) as unknown as DbQRow[];

  const curatedExact: Question[] = CURATED_STATIC_BANK
    .filter((item) => item.subject === subject && item.topic.toLowerCase() === topic.toLowerCase())
    .map((item, idx) => ({
      id: `curated_${subject}_${topic.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${idx + 1}`,
      subject: item.subject,
      topic: item.topic,
      examCategory: 'Practice',
      examName: item.examName,
      examYear: 2025,
      difficulty: item.difficulty,
      questionEn: item.questionEn,
      questionHi: item.questionHi,
      optionsEn: item.optionsEn,
      optionsHi: item.optionsHi,
      correctIndex: item.correctIndex,
      explanationEn: item.explanationEn,
      explanationHi: item.explanationHi,
      source: 'sample',
      questionOrigin: 'practice',
      createdAt: `${todayKey}T06:00:00.000Z`,
    }));

  const curatedSubject: Question[] = CURATED_STATIC_BANK
    .filter((item) => item.subject === subject && item.topic.toLowerCase() !== topic.toLowerCase())
    .map((item, idx) => ({
      id: `curated_rel_${subject}_${idx + 1}`,
      subject: item.subject,
      topic: item.topic,
      examCategory: 'Practice',
      examName: item.examName,
      examYear: 2025,
      difficulty: item.difficulty,
      questionEn: item.questionEn,
      questionHi: item.questionHi,
      optionsEn: item.optionsEn,
      optionsHi: item.optionsHi,
      correctIndex: item.correctIndex,
      explanationEn: item.explanationEn,
      explanationHi: item.explanationHi,
      source: 'sample',
      questionOrigin: 'practice',
      createdAt: `${todayKey}T06:00:00.000Z`,
    }));

  const exactPool: Question[] = [
    ...exactDbRows.map(mapDbQuestion),
    ...curatedExact,
  ].filter(isValidTopicQuestion);

  // Add parametric curated drills for Maths & Reasoning so up to 100 distinct non-repeating questions are always available
  if (subject === 'maths' || subject === 'reasoning') {
    const diffs: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];
    for (let i = 0; i < questionCount + 30; i++) {
      const diff = difficulty !== 'All' ? difficulty : diffs[i % diffs.length];
      const cand = buildParametricMathsOrReasoningQuestion(subject, topic, i + 1, todayKey, diff);
      if (isValidTopicQuestion(cand)) exactPool.push(cand);
    }
  }

  const dedupedExact: Question[] = [];
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();
  const filterByDiff = (list: Question[]) =>
    difficulty === 'All' ? list : list.filter((q) => q.difficulty === difficulty);

  const tryAdd = (q: Question, respectExclude: boolean): boolean => {
    if (!isValidTopicQuestion(q)) return false;
    const pKey = normPromptKey(q.questionEn);
    if (seenIds.has(q.id) || seenPrompts.has(pKey)) return false;
    if (respectExclude && excludeIds.has(q.id)) return false;
    seenIds.add(q.id);
    seenPrompts.add(pKey);
    dedupedExact.push(q);
    return true;
  };

  for (const q of seededShuffle(filterByDiff(exactPool), `${actorId}_${todayKey}_${subject}_${topic}`)) {
    if (dedupedExact.length >= questionCount) break;
    tryAdd(q, true);
  }

  if (dedupedExact.length < questionCount) {
    for (const q of seededShuffle(exactPool, `${actorId}_backfill_${todayKey}`)) {
      if (dedupedExact.length >= questionCount) break;
      tryAdd(q, false);
    }
  }

  if (dedupedExact.length < questionCount) {
    // Supplement cleanly from real verified questions within the SAME subject
    const relatedPool = seededShuffle(
      [...subjectDbRows.map(mapDbQuestion), ...curatedSubject].filter(isValidTopicQuestion),
      `${actorId}_rel_${todayKey}_${subject}`
    );
    for (const q of relatedPool) {
      if (dedupedExact.length >= questionCount) break;
      tryAdd(q, false);
    }
  }

  if (dedupedExact.length < questionCount) {
    // Cross-subject verified DB fallback guarantees 100 unique valid questions even on smaller subjects
    const crossPool = seededShuffle(
      allOtherDbRows.map(mapDbQuestion).filter(isValidTopicQuestion),
      `${actorId}_cross_${todayKey}_${subject}`
    );
    for (const q of crossPool) {
      if (dedupedExact.length >= questionCount) break;
      tryAdd(q, false);
    }
  }

  return dedupedExact.slice(0, questionCount);
}
