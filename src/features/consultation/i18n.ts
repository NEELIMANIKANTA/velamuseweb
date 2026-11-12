// Client-facing labels on steps 08 and 09 in the consultation language. Only Hindi is translated;
// every other language shows English. Staff screens stay English.
import { BUCKET_TITLES, FOAM_DECLINED_STATEMENT, OUTCOMES, ROLLER_EXPECTATIONS, TEST_PIECE_MISSING, TEST_PIECE_TEXT, type ConsultState } from './model';
import { DEFAULT_ZONE_NAMES, TP_AS_EXPECTED, TP_DAMAGE, TP_REACTION, TP_UNEVEN } from './options';

export const isHindi = (language?: string | null) => /^(hindi|हिन्दी|हिंदी)/i.test((language ?? '').trim());

const HI: Record<string, string> = {
  // step 08
  'Screen 08 • Mutual agreement': 'स्क्रीन 08 • आपसी सहमति',
  'Shared Consultation Summary': 'साझा परामर्श सारांश',
  'The 6 clarity buckets mutually agreed across the chair before scissors or chemicals touch hair.':
    'बाल काटने या केमिकल लगाने से पहले हमने जिन 6 बातों पर मिलकर सहमति की।',
  'Stylist clinical conclusion': 'स्टाइलिस्ट का निष्कर्ष',
  'Executive consultation summary': 'परामर्श का सारांश',
  STYLIST: 'स्टाइलिस्ट',
  'WRITTEN BY STAFF': 'स्टाफ़ ने लिखा',
  'AI ALIGNED': 'AI सारांश',
  [BUCKET_TITLES.serviceToday]: 'आज की तय सेवा',
  [BUCKET_TITLES.targetShape]: 'लक्ष्य आकार और फ्रेमिंग',
  [BUCKET_TITLES.maintenance]: 'देखभाल के लिए सैलून विज़िट',
  [BUCKET_TITLES.atHomeRoutine]: 'घर पर रोज़ की दिनचर्या',
  [BUCKET_TITLES.roadmap]: 'आगे की योजना',
  [BUCKET_TITLES.investment]: 'कीमत और समय',
  'Formula: ': 'फ़ॉर्मूला: ',
  'Stylist Notes: ': 'स्टाइलिस्ट के नोट्स: ',
  'Formulation to be prepared at chair': 'फ़ॉर्मूला कुर्सी पर तैयार किया जाएगा',
  'Barber taper & perimeter alignment': 'बार्बर टेपर और किनारों की लाइन',
  'Protects ponytail reach during styling': 'बाल पोनीटेल तक पहुँचते रहेंगे',
  'Custom movement and texture framing': 'आपके बालों के हिसाब से मूवमेंट और फ्रेमिंग',
  'Cycle: ': 'अंतराल: ',
  'Recommended salon cadence to preserve look': 'लुक बनाए रखने के लिए सुझाई गई सैलून विज़िट',
  'Stylist-prescribed daily home regimen': 'स्टाइलिस्ट की सुझाई रोज़ की देखभाल',
  'Prioritizes strand integrity and chemical safety': 'बालों की मज़बूती और केमिकल सुरक्षा पहले',
  'Transparent agreement agreed before service begins': 'सेवा शुरू होने से पहले साफ़ सहमति',
  'Diagnosed issues identified': 'बालों में पाई गई समस्याएँ',
  'Trichology food & nutritional suggestions': 'खान-पान के सुझाव',
  'Prescribed at-home treatments & care protocol': 'घर पर देखभाल और ट्रीटमेंट',
  'Prescribed salon products:': 'सुझाए गए सैलून प्रोडक्ट:',
  'Next: Dual Confidence Sign-Off': 'आगे: भरोसे की पुष्टि और हस्ताक्षर',
  Back: 'वापस',
  'What we agreed': 'हमने क्या तय किया',
  'What was agreed': 'क्या तय हुआ',
  [OUTCOMES[0].label]: 'सुझाई गई योजना पर सहमति',
  [OUTCOMES[1].label]: 'दूसरा विकल्प चुना',
  [OUTCOMES[2].label]: 'जोखिम स्वीकार है',
  'Your cut': 'आपका कट',
  'Sides (guard)': 'साइड (गार्ड)',
  'Back (guard)': 'पीछे (गार्ड)',
  'Top (guard)': 'ऊपर (गार्ड)',
  'Fade height': 'फ़ेड की ऊँचाई',
  'Fade starts': 'फ़ेड कहाँ से शुरू',
  Neckline: 'गर्दन की लाइन',
  'Length on top': 'ऊपर की लंबाई',
  Notes: 'नोट्स',
  'Recommended: wet set instead of heat': 'सुझाव: हीट की जगह वेट सेट',
  'Your hair is already damaged, so today we use a wet set (roller set) instead of heat styling.':
    'आपके बाल पहले से कमज़ोर हैं, इसलिए आज हम हीट स्टाइलिंग की जगह वेट सेट (रोलर सेट) करेंगे।',
  'Roller set': 'रोलर सेट',
  'Setting foam': 'सेटिंग फ़ोम',
  'Client agrees': 'क्लाइंट सहमत है',
  'Client declines': 'क्लाइंट ने मना किया',
  'Not decided yet': 'अभी तय नहीं',
  'Expectations we discussed': 'जिन उम्मीदों पर बात हुई',
  [ROLLER_EXPECTATIONS]:
    'रोलर सेट से बालों में मुलायम, गोल वॉल्यूम आता है। नमी और सोने से यह कुछ दिनों में ढीला हो जाता है। नतीजा बालों की बनावट पर निर्भर करता है।',
  [FOAM_DECLINED_STATEMENT]:
    'मैं समझती/समझता हूँ कि सेटिंग फ़ोम के बिना मेरा सेट उतनी देर नहीं टिकेगा या उतना साफ़ नहीं दिखेगा। मैं इसके बिना आगे बढ़ना चुनती/चुनता हूँ।',
  // color plan (step 08)
  'Color plan': 'कलर प्लान',
  'Target level': 'लक्ष्य लेवल',
  Level: 'लेवल',
  'Not set': 'तय नहीं',
  'Application order': 'लगाने का क्रम',
  'Test piece': 'टेस्ट पीस (स्ट्रैंड टेस्ट)',
  [DEFAULT_ZONE_NAMES[0]]: 'ज़ोन 1 · जड़ें (स्कैल्प से पहला इंच)',
  [DEFAULT_ZONE_NAMES[1]]: 'ज़ोन 2 · बीच की लंबाई',
  [DEFAULT_ZONE_NAMES[2]]: 'ज़ोन 3 · सिरे',
  'Roots, then mid-lengths, then ends': 'पहले जड़ें, फिर बीच की लंबाई, फिर सिरे',
  'Mid-lengths and ends first, roots last': 'पहले बीच की लंबाई और सिरे, जड़ें आख़िर में',
  'Mid-lengths, then ends, then roots': 'पहले बीच की लंबाई, फिर सिरे, फिर जड़ें',
  [TEST_PIECE_TEXT[TP_AS_EXPECTED]]: 'टेस्ट स्ट्रैंड में रंग उम्मीद के मुताबिक़ हल्का हुआ।',
  [TEST_PIECE_TEXT[TP_UNEVEN]]: 'टेस्ट स्ट्रैंड में रंग बराबर हल्का नहीं हुआ। हम फ़ॉर्मूला बदलकर फिर से टेस्ट करेंगे।',
  [TEST_PIECE_TEXT[TP_DAMAGE]]: 'टेस्ट स्ट्रैंड को नुकसान हुआ। हम यह फ़ॉर्मूला इस्तेमाल नहीं करेंगे।',
  [TEST_PIECE_TEXT[TP_REACTION]]: 'आपकी त्वचा या स्कैल्प पर रिएक्शन हुआ। हम यह प्रोडक्ट इस्तेमाल नहीं करेंगे।',
  'Skipped.': 'नहीं किया गया।',
  'Reason: ': 'कारण: ',
  'Test piece done.': 'टेस्ट पीस हो गया।',
  'A test piece is needed before color.': 'कलर से पहले टेस्ट पीस ज़रूरी है।',
  'Not needed.': 'ज़रूरी नहीं।',
  'Why: ': 'क्यों: ',
  // step 09
  [TEST_PIECE_MISSING]: 'टेस्ट पीस ज़रूरी है। हस्ताक्षर से पहले स्टेप 06 (प्रो जाँच) पर उसका नतीजा, या उसे न करने का कारण, दर्ज करें।',
  'Screen 09 • Dual sign-off & legal lock': 'स्क्रीन 09 • दोनों के हस्ताक्षर',
  'Confidence Check': 'भरोसे की जाँच',
  'Both client and stylist confirm mutual alignment before scissors or chemicals touch hair.':
    'बाल काटने या केमिकल लगाने से पहले क्लाइंट और स्टाइलिस्ट दोनों अपनी सहमति पक्की करते हैं।',
  'Client confidence': 'क्लाइंट का भरोसा',
  '“I feel heard and understand the expected result and at-home maintenance.”':
    '“मेरी बात सुनी गई, और मैं नतीजा व घर पर देखभाल समझ गई/गया हूँ।”',
  'Master stylist confidence': 'स्टाइलिस्ट का भरोसा',
  '“I have tested strand integrity and can safely deliver the agreed formulation.”':
    '“मैंने बालों की मज़बूती जाँच ली है और तय सेवा सुरक्षित रूप से कर सकती/सकता हूँ।”',
  'Rating is below 4/5. Please pause to clarify haircut length or chemistry expectations before signing.':
    'रेटिंग 4/5 से कम है। हस्ताक्षर से पहले लंबाई या केमिकल की उम्मीदों पर फिर से बात करें।',
  'Mutual Understanding & Consent': 'आपसी समझ और सहमति',
  'I have reviewed the 6 agreed consultation buckets, chemical history disclosures, and maintenance roadmap. Both parties consent to proceed.':
    'मैंने तय की गई 6 बातें, केमिकल इतिहास और देखभाल की योजना देख ली है। दोनों पक्ष आगे बढ़ने के लिए सहमत हैं।',
  'Consent to Sign Electronically': 'इलेक्ट्रॉनिक हस्ताक्षर की सहमति',
  'I agree to use an electronic signature. It has the same legal effect as my handwritten signature. I can ask the salon for a paper or PDF copy of this signed consultation at any time.':
    'मैं इलेक्ट्रॉनिक हस्ताक्षर के लिए सहमत हूँ। इसका कानूनी असर मेरे हाथ से किए हस्ताक्षर जैसा ही है। मैं कभी भी सैलून से इस हस्ताक्षरित परामर्श की कागज़ या PDF कॉपी माँग सकती/सकता हूँ।',
  'No photos were taken for this consultation.': 'इस परामर्श में कोई फ़ोटो नहीं ली गई।',
  'Client agreed to share their photos with the AI analysis.': 'क्लाइंट ने AI जाँच के लिए अपनी फ़ोटो देने की सहमति दी।',
  "Client's photos were NOT shared with the AI.": 'क्लाइंट की फ़ोटो AI को नहीं भेजी गईं।',
  'Client agrees to continue without setting foam': 'क्लाइंट सेटिंग फ़ोम के बिना आगे बढ़ने के लिए सहमत है',
  "Client's printed name": 'क्लाइंट का नाम',
  'Client signature': 'क्लाइंट के हस्ताक्षर',
  'Stylist signature': 'स्टाइलिस्ट के हस्ताक्षर',
  'Supervising stylist signature': 'सुपरवाइज़र स्टाइलिस्ट के हस्ताक्षर',
  'The signed plan is locked. Later corrections are added as dated amendments.':
    'हस्ताक्षर के बाद योजना लॉक हो जाती है। बाद के बदलाव तारीख़ के साथ जोड़े जाते हैं।',
  'Sign & Lock Consultation': 'हस्ताक्षर करें और लॉक करें',
  'Signing…': 'हस्ताक्षर हो रहे हैं…',
  'Consultation locked & sealed': 'परामर्श लॉक हो गया',
  'Ready for Chair Station': 'कुर्सी के लिए तैयार',
  Signed: 'हस्ताक्षर',
  'Go to Live Chair Station': 'चेयर स्टेशन पर जाएँ',
  'Sign here': 'यहाँ हस्ताक्षर करें',
  Clear: 'मिटाएँ',
};

export type Tr = (en: string) => string;

/** Translator for the consultation's language: Hindi when chosen, English otherwise. */
export function trFor(language?: string | null): Tr {
  if (!isHindi(language)) return (en) => en;
  return (en) => HI[en] ?? en;
}

export const trOf = (s: ConsultState): Tr => trFor(s.language);

/** "4 of 5 Stars" in the consultation language. */
export const starsText = (s: ConsultState, n: number) => (isHindi(s.language) ? `5 में से ${n} स्टार` : `${n} of 5 Stars`);
