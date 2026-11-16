// Client-facing labels on steps 08 and 09 in the consultation language: Hindi, French and Spanish are
// translated; every other language shows English. Staff screens stay English.
import {
  BUCKET_TITLES, FOAM_DECLINED_STATEMENT, HAIR_INTEGRITY_CLIENT_FRAGILE, HAIR_INTEGRITY_CLIENT_OVER, HAIR_INTEGRITY_EXPLAINED, HAIR_INTEGRITY_MISSING,
  HAIR_INTEGRITY_NOT_EXPLAINED, HAIR_INTEGRITY_FRAGILE_TITLE, HAIR_INTEGRITY_OVER_TITLE, OUTCOMES, ROLLER_EXPECTATIONS, TEST_PIECE_MISSING, TEST_PIECE_TEXT, type ConsultState,
} from './model';
import { COND_FRAGILE, COND_OVER_PROCESSED, DEFAULT_ZONE_NAMES, TP_AS_EXPECTED, TP_DAMAGE, TP_REACTION, TP_UNEVEN } from './options';
import { langCode, type LangCode } from './lang';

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
  'Plant-based food & nutrition suggestions': 'पौधों पर आधारित खान-पान के सुझाव',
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
  'Client understands the risks and agrees to the plan': 'क्लाइंट जोखिम समझता है और योजना से सहमत है',
  'The risks were explained to me, and I agree to the plan we chose for today.': 'मुझे जोखिम समझाए गए, और मैं आज के लिए चुनी गई योजना से सहमत हूँ।',
  'The client must tick that they understand the risks and agree to the plan.': 'क्लाइंट को टिक करना होगा कि वे जोखिम समझते हैं और योजना से सहमत हैं।',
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
  // hair integrity (steps 08 and 09)
  'Hair integrity warning': 'बालों की मज़बूती की चेतावनी',
  [COND_OVER_PROCESSED]: 'केमिकल से ज़्यादा प्रोसेस हुए बाल',
  [COND_FRAGILE]: 'कमज़ोर (टूटने का खतरा)',
  [HAIR_INTEGRITY_CLIENT_OVER]: 'ज़्यादा प्रोसेस हुए बाल और लाइटनिंग या तेज़ रंग शायद न झेल पाएँ, इसलिए आज हम बालों के इस हिस्से पर हल्का काम करेंगे।',
  [HAIR_INTEGRITY_CLIENT_FRAGILE]: 'कमज़ोर बाल और केमिकल से टूट सकते हैं, इसलिए आज बालों के इस हिस्से पर लाइटनर या परमानेंट कलर नहीं लगाएँगे।',
  [HAIR_INTEGRITY_EXPLAINED]: 'स्टाइलिस्ट ने यह जोखिम समझाया और योजना मिलकर तय की गई।',
  [HAIR_INTEGRITY_NOT_EXPLAINED]: 'क्लाइंट को अभी यह जोखिम समझाया नहीं गया।',
  [HAIR_INTEGRITY_MISSING]: 'बालों की मज़बूती की चेतावनी: हस्ताक्षर से पहले स्टेप 06 पर पुष्टि करें कि आपने क्लाइंट को जोखिम समझा दिया है।',
  [HAIR_INTEGRITY_OVER_TITLE]: 'बालों की मज़बूती: ज़्यादा प्रोसेस हुए बाल',
  [HAIR_INTEGRITY_FRAGILE_TITLE]: 'बालों की मज़बूती: कमज़ोर बाल (टूटने का खतरा)',
};

const FR: Record<string, string> = {
  // step 08
  'Screen 08 • Mutual agreement': 'Écran 08 • Accord mutuel',
  'Shared Consultation Summary': 'Résumé de votre consultation',
  'The 6 clarity buckets mutually agreed across the chair before scissors or chemicals touch hair.':
    'Les 6 points que nous avons convenus ensemble avant toute coupe ou tout soin chimique.',
  'Stylist clinical conclusion': 'Conclusion du styliste',
  'Executive consultation summary': 'Synthèse de la consultation',
  STYLIST: 'STYLISTE',
  'WRITTEN BY STAFF': 'RÉDIGÉ PAR L’ÉQUIPE',
  'AI ALIGNED': 'RÉSUMÉ IA',
  [BUCKET_TITLES.serviceToday]: 'Le service convenu aujourd’hui',
  [BUCKET_TITLES.targetShape]: 'Forme et encadrement souhaités',
  [BUCKET_TITLES.maintenance]: 'Entretien en salon',
  [BUCKET_TITLES.atHomeRoutine]: 'Routine quotidienne à la maison',
  [BUCKET_TITLES.roadmap]: 'Plan pour les prochaines séances',
  [BUCKET_TITLES.investment]: 'Prix et temps au fauteuil',
  'Formula: ': 'Formule : ',
  'Stylist Notes: ': 'Notes du styliste : ',
  'Formulation to be prepared at chair': 'La formule sera préparée au fauteuil',
  'Barber taper & perimeter alignment': 'Dégradé et contours nets',
  'Protects ponytail reach during styling': 'Les cheveux restent assez longs pour la queue-de-cheval',
  'Custom movement and texture framing': 'Mouvement et encadrement adaptés à vos cheveux',
  'Cycle: ': 'Rythme : ',
  'Recommended salon cadence to preserve look': 'Fréquence de visites conseillée pour garder votre look',
  'Stylist-prescribed daily home regimen': 'Les soins quotidiens conseillés par votre styliste',
  'Prioritizes strand integrity and chemical safety': 'La santé du cheveu et la sécurité des produits d’abord',
  'Transparent agreement agreed before service begins': 'Un accord clair avant de commencer',
  'Diagnosed issues identified': 'Ce que nous avons observé',
  'Plant-based food & nutrition suggestions': 'Conseils alimentaires végétaux',
  'Prescribed at-home treatments & care protocol': 'Soins et traitements à la maison',
  'Prescribed salon products:': 'Produits conseillés :',
  'Next: Dual Confidence Sign-Off': 'Suivant : confirmation et signatures',
  Back: 'Retour',
  'What we agreed': 'Ce que nous avons convenu',
  'What was agreed': 'Ce qui a été convenu',
  [OUTCOMES[0].label]: 'Plan recommandé accepté',
  [OUTCOMES[1].label]: 'Une autre option a été choisie',
  [OUTCOMES[2].label]: 'Le risque est accepté',
  'Your cut': 'Votre coupe',
  'Sides (guard)': 'Côtés (sabot)',
  'Back (guard)': 'Arrière (sabot)',
  'Top (guard)': 'Dessus (sabot)',
  'Fade height': 'Hauteur du dégradé',
  'Fade starts': 'Début du dégradé',
  Neckline: 'Contour de la nuque',
  'Length on top': 'Longueur sur le dessus',
  Notes: 'Notes',
  'Recommended: wet set instead of heat': 'Conseillé : une mise en plis plutôt que la chaleur',
  'Your hair is already damaged, so today we use a wet set (roller set) instead of heat styling.':
    'Vos cheveux sont déjà abîmés : aujourd’hui, nous faisons une mise en plis sur rouleaux plutôt qu’un coiffage à la chaleur.',
  'Roller set': 'Mise en plis sur rouleaux',
  'Setting foam': 'Mousse coiffante',
  'Client agrees': 'Le client accepte',
  'Client declines': 'Le client refuse',
  'Not decided yet': 'Pas encore décidé',
  'Expectations we discussed': 'Les attentes dont nous avons parlé',
  [ROLLER_EXPECTATIONS]:
    'Une mise en plis sur rouleaux donne un volume doux et arrondi. L’humidité et les nuits la détendent en quelques jours. Le résultat dépend de la texture des cheveux.',
  [FOAM_DECLINED_STATEMENT]:
    'Je comprends que sans mousse coiffante, ma mise en plis risque de tenir moins longtemps et d’être moins définie. Je choisis de continuer sans.',
  // color plan (step 08)
  'Color plan': 'Plan couleur',
  'Target level': 'Niveau visé',
  Level: 'Niveau',
  'Not set': 'Non défini',
  'Application order': 'Ordre d’application',
  'Test piece': 'Test sur mèche',
  [DEFAULT_ZONE_NAMES[0]]: 'Zone 1 · Racines (les premiers centimètres près du cuir chevelu)',
  [DEFAULT_ZONE_NAMES[1]]: 'Zone 2 · Longueurs',
  [DEFAULT_ZONE_NAMES[2]]: 'Zone 3 · Pointes',
  'Roots, then mid-lengths, then ends': 'Les racines, puis les longueurs, puis les pointes',
  'Mid-lengths and ends first, roots last': 'Les longueurs et les pointes d’abord, les racines en dernier',
  'Mid-lengths, then ends, then roots': 'Les longueurs, puis les pointes, puis les racines',
  [TEST_PIECE_TEXT[TP_AS_EXPECTED]]: 'La mèche test s’est éclaircie comme prévu.',
  [TEST_PIECE_TEXT[TP_UNEVEN]]: 'La mèche test s’est éclaircie de façon inégale. Nous ajustons la formule et refaisons un test.',
  [TEST_PIECE_TEXT[TP_DAMAGE]]: 'La mèche test a été abîmée. Nous n’utiliserons pas cette formule.',
  [TEST_PIECE_TEXT[TP_REACTION]]: 'Votre peau ou votre cuir chevelu a réagi. Nous n’utiliserons pas ce produit.',
  'Skipped.': 'Non effectué.',
  'Reason: ': 'Raison : ',
  'Test piece done.': 'Test sur mèche effectué.',
  'A test piece is needed before color.': 'Un test sur mèche est nécessaire avant la couleur.',
  'Not needed.': 'Pas nécessaire.',
  'Why: ': 'Pourquoi : ',
  // step 09
  [TEST_PIECE_MISSING]: 'Un test sur mèche est nécessaire. Notez son résultat, ou la raison de ne pas le faire, à l’étape 06 (bilan professionnel) avant de signer.',
  'Screen 09 • Dual sign-off & legal lock': 'Écran 09 • Double signature',
  'Confidence Check': 'Tout est clair ?',
  'Both client and stylist confirm mutual alignment before scissors or chemicals touch hair.':
    'Le client et le styliste confirment leur accord avant toute coupe ou tout soin chimique.',
  'Client confidence': 'Confiance du client',
  '“I feel heard and understand the expected result and at-home maintenance.”':
    '« Je me sens écouté(e) et je comprends le résultat attendu et l’entretien à la maison. »',
  'Master stylist confidence': 'Confiance du styliste',
  '“I have tested strand integrity and can safely deliver the agreed formulation.”':
    '« J’ai vérifié la solidité du cheveu et je peux réaliser la formule convenue en toute sécurité. »',
  'Rating is below 4/5. Please pause to clarify haircut length or chemistry expectations before signing.':
    'La note est inférieure à 4/5. Prenez un moment pour clarifier la longueur ou les attentes sur la couleur avant de signer.',
  'Mutual Understanding & Consent': 'Compréhension mutuelle et consentement',
  'I have reviewed the 6 agreed consultation buckets, chemical history disclosures, and maintenance roadmap. Both parties consent to proceed.':
    'J’ai relu les 6 points convenus, mon historique de soins chimiques et le plan d’entretien. Les deux parties acceptent de continuer.',
  'Consent to Sign Electronically': 'Consentement à la signature électronique',
  'I agree to use an electronic signature. It has the same legal effect as my handwritten signature. I can ask the salon for a paper or PDF copy of this signed consultation at any time.':
    'J’accepte d’utiliser une signature électronique. Elle a la même valeur juridique que ma signature manuscrite. Je peux demander à tout moment au salon une copie papier ou PDF de cette consultation signée.',
  'No photos were taken for this consultation.': 'Aucune photo n’a été prise pour cette consultation.',
  'Client agreed to share their photos with the AI analysis.': 'Le client a accepté de partager ses photos avec l’analyse IA.',
  "Client's photos were NOT shared with the AI.": 'Les photos du client n’ont PAS été partagées avec l’IA.',
  'Client agrees to continue without setting foam': 'Le client accepte de continuer sans mousse coiffante',
  'Client understands the risks and agrees to the plan': 'Le client comprend les risques et accepte le plan',
  'The risks were explained to me, and I agree to the plan we chose for today.': "Les risques m'ont été expliqués et j'accepte le plan choisi pour aujourd'hui.",
  'The client must tick that they understand the risks and agree to the plan.': 'Le client doit cocher qu’il comprend les risques et accepte le plan.',
  "Client's printed name": 'Nom du client en toutes lettres',
  'Client signature': 'Signature du client',
  'Stylist signature': 'Signature du styliste',
  'Supervising stylist signature': 'Signature du styliste superviseur',
  'The signed plan is locked. Later corrections are added as dated amendments.':
    'Une fois signé, le plan est verrouillé. Les corrections ultérieures sont ajoutées sous forme d’avenants datés.',
  'Sign & Lock Consultation': 'Signer et verrouiller',
  'Signing…': 'Signature en cours…',
  'Consultation locked & sealed': 'Consultation signée et verrouillée',
  'Ready for Chair Station': 'Prêt pour le fauteuil',
  Signed: 'Signée',
  'Go to Live Chair Station': 'Aller au fauteuil',
  'Sign here': 'Signez ici',
  Clear: 'Effacer',
  // hair integrity (steps 08 and 09)
  'Hair integrity warning': 'Attention : état du cheveu',
  [COND_OVER_PROCESSED]: 'Sur-traité',
  [COND_FRAGILE]: 'Fragile (risque de casse)',
  [HAIR_INTEGRITY_CLIENT_OVER]: 'Des cheveux sur-traités supportent mal un nouvel éclaircissement ou une couleur forte : aujourd’hui, nous restons tout en douceur sur cette partie.',
  [HAIR_INTEGRITY_CLIENT_FRAGILE]: 'Des cheveux fragiles peuvent casser avec un nouveau soin chimique : aujourd’hui, nous n’utilisons ni décolorant ni couleur permanente sur cette partie.',
  [HAIR_INTEGRITY_EXPLAINED]: 'Le styliste a expliqué ce risque et le plan a été convenu ensemble.',
  [HAIR_INTEGRITY_NOT_EXPLAINED]: 'Pas encore expliqué au client.',
  [HAIR_INTEGRITY_MISSING]: 'Attention à l’état du cheveu : confirmez à l’étape 06 que vous avez expliqué le risque au client avant de signer.',
  [HAIR_INTEGRITY_OVER_TITLE]: 'État du cheveu : cheveux sur-traités',
  [HAIR_INTEGRITY_FRAGILE_TITLE]: 'État du cheveu : cheveux fragiles (risque de casse)',
};

const ES: Record<string, string> = {
  // step 08
  'Screen 08 • Mutual agreement': 'Pantalla 08 • Acuerdo mutuo',
  'Shared Consultation Summary': 'Resumen de tu consulta',
  'The 6 clarity buckets mutually agreed across the chair before scissors or chemicals touch hair.':
    'Los 6 puntos que acordamos juntos antes de cortar o aplicar cualquier producto químico.',
  'Stylist clinical conclusion': 'Conclusión del estilista',
  'Executive consultation summary': 'Síntesis de la consulta',
  STYLIST: 'ESTILISTA',
  'WRITTEN BY STAFF': 'ESCRITO POR EL EQUIPO',
  'AI ALIGNED': 'RESUMEN IA',
  [BUCKET_TITLES.serviceToday]: 'Servicio acordado para hoy',
  [BUCKET_TITLES.targetShape]: 'Forma y enmarcado deseados',
  [BUCKET_TITLES.maintenance]: 'Mantenimiento en el salón',
  [BUCKET_TITLES.atHomeRoutine]: 'Rutina diaria en casa',
  [BUCKET_TITLES.roadmap]: 'Plan para las próximas sesiones',
  [BUCKET_TITLES.investment]: 'Precio y tiempo en el sillón',
  'Formula: ': 'Fórmula: ',
  'Stylist Notes: ': 'Notas del estilista: ',
  'Formulation to be prepared at chair': 'La fórmula se prepara en el sillón',
  'Barber taper & perimeter alignment': 'Degradado y contornos definidos',
  'Protects ponytail reach during styling': 'El cabello sigue llegando a la coleta',
  'Custom movement and texture framing': 'Movimiento y enmarcado adaptados a tu cabello',
  'Cycle: ': 'Frecuencia: ',
  'Recommended salon cadence to preserve look': 'Visitas recomendadas para mantener tu look',
  'Stylist-prescribed daily home regimen': 'Cuidado diario recomendado por tu estilista',
  'Prioritizes strand integrity and chemical safety': 'Primero la salud del cabello y la seguridad de los productos',
  'Transparent agreement agreed before service begins': 'Un acuerdo claro antes de empezar',
  'Diagnosed issues identified': 'Lo que hemos observado',
  'Plant-based food & nutrition suggestions': 'Consejos de alimentación vegetal',
  'Prescribed at-home treatments & care protocol': 'Tratamientos y cuidados en casa',
  'Prescribed salon products:': 'Productos recomendados:',
  'Next: Dual Confidence Sign-Off': 'Siguiente: confirmación y firmas',
  Back: 'Atrás',
  'What we agreed': 'Lo que acordamos',
  'What was agreed': 'Lo acordado',
  [OUTCOMES[0].label]: 'Acepta el plan recomendado',
  [OUTCOMES[1].label]: 'Eligió otra opción',
  [OUTCOMES[2].label]: 'Acepta el riesgo',
  'Your cut': 'Tu corte',
  'Sides (guard)': 'Lados (guía)',
  'Back (guard)': 'Nuca (guía)',
  'Top (guard)': 'Arriba (guía)',
  'Fade height': 'Altura del degradado',
  'Fade starts': 'Dónde empieza el degradado',
  Neckline: 'Línea de la nuca',
  'Length on top': 'Largo arriba',
  Notes: 'Notas',
  'Recommended: wet set instead of heat': 'Recomendado: marcado en húmedo en lugar de calor',
  'Your hair is already damaged, so today we use a wet set (roller set) instead of heat styling.':
    'Tu cabello ya está dañado, así que hoy hacemos un marcado con rulos en lugar de peinar con calor.',
  'Roller set': 'Marcado con rulos',
  'Setting foam': 'Espuma fijadora',
  'Client agrees': 'El cliente acepta',
  'Client declines': 'El cliente no acepta',
  'Not decided yet': 'Aún sin decidir',
  'Expectations we discussed': 'Lo que hablamos sobre el resultado',
  [ROLLER_EXPECTATIONS]:
    'El marcado con rulos da un volumen suave y redondeado. La humedad y las noches lo van aflojando en unos días. El resultado depende de la textura del cabello.',
  [FOAM_DECLINED_STATEMENT]:
    'Entiendo que sin espuma fijadora mi peinado puede durar menos o quedar menos definido. Elijo continuar sin ella.',
  // color plan (step 08)
  'Color plan': 'Plan de color',
  'Target level': 'Nivel deseado',
  Level: 'Nivel',
  'Not set': 'Sin definir',
  'Application order': 'Orden de aplicación',
  'Test piece': 'Prueba de mechón',
  [DEFAULT_ZONE_NAMES[0]]: 'Zona 1 · Raíces (los primeros centímetros desde el cuero cabelludo)',
  [DEFAULT_ZONE_NAMES[1]]: 'Zona 2 · Medios',
  [DEFAULT_ZONE_NAMES[2]]: 'Zona 3 · Puntas',
  'Roots, then mid-lengths, then ends': 'Primero las raíces, luego los medios y después las puntas',
  'Mid-lengths and ends first, roots last': 'Primero medios y puntas, las raíces al final',
  'Mid-lengths, then ends, then roots': 'Primero los medios, luego las puntas y después las raíces',
  [TEST_PIECE_TEXT[TP_AS_EXPECTED]]: 'El mechón de prueba se aclaró como esperábamos.',
  [TEST_PIECE_TEXT[TP_UNEVEN]]: 'El mechón de prueba se aclaró de forma desigual. Ajustamos la fórmula y repetimos la prueba.',
  [TEST_PIECE_TEXT[TP_DAMAGE]]: 'El mechón de prueba se dañó. No usaremos esta fórmula.',
  [TEST_PIECE_TEXT[TP_REACTION]]: 'Tu piel o tu cuero cabelludo reaccionó. No usaremos este producto.',
  'Skipped.': 'No se hizo.',
  'Reason: ': 'Motivo: ',
  'Test piece done.': 'Prueba de mechón hecha.',
  'A test piece is needed before color.': 'Hace falta una prueba de mechón antes del color.',
  'Not needed.': 'No hace falta.',
  'Why: ': 'Por qué: ',
  // step 09
  [TEST_PIECE_MISSING]: 'Hace falta una prueba de mechón. Anota su resultado, o el motivo para no hacerla, en el paso 06 (evaluación profesional) antes de firmar.',
  'Screen 09 • Dual sign-off & legal lock': 'Pantalla 09 • Firma de ambos',
  'Confidence Check': '¿Todo claro?',
  'Both client and stylist confirm mutual alignment before scissors or chemicals touch hair.':
    'Cliente y estilista confirman que están de acuerdo antes de cortar o aplicar productos químicos.',
  'Client confidence': 'Confianza del cliente',
  '“I feel heard and understand the expected result and at-home maintenance.”':
    '“Me siento escuchado/a y entiendo el resultado esperado y el cuidado en casa.”',
  'Master stylist confidence': 'Confianza del estilista',
  '“I have tested strand integrity and can safely deliver the agreed formulation.”':
    '“He comprobado la resistencia del cabello y puedo aplicar la fórmula acordada con seguridad.”',
  'Rating is below 4/5. Please pause to clarify haircut length or chemistry expectations before signing.':
    'La puntuación es menor de 4/5. Tómense un momento para aclarar el largo o lo que esperan del color antes de firmar.',
  'Mutual Understanding & Consent': 'Entendimiento mutuo y consentimiento',
  'I have reviewed the 6 agreed consultation buckets, chemical history disclosures, and maintenance roadmap. Both parties consent to proceed.':
    'He revisado los 6 puntos acordados, mi historial de productos químicos y el plan de mantenimiento. Ambas partes aceptan continuar.',
  'Consent to Sign Electronically': 'Consentimiento para firmar electrónicamente',
  'I agree to use an electronic signature. It has the same legal effect as my handwritten signature. I can ask the salon for a paper or PDF copy of this signed consultation at any time.':
    'Acepto usar una firma electrónica. Tiene el mismo efecto legal que mi firma a mano. Puedo pedir al salón en cualquier momento una copia en papel o PDF de esta consulta firmada.',
  'No photos were taken for this consultation.': 'No se tomaron fotos en esta consulta.',
  'Client agreed to share their photos with the AI analysis.': 'El cliente aceptó compartir sus fotos con el análisis de IA.',
  "Client's photos were NOT shared with the AI.": 'Las fotos del cliente NO se compartieron con la IA.',
  'Client agrees to continue without setting foam': 'El cliente acepta continuar sin espuma fijadora',
  'Client understands the risks and agrees to the plan': 'El cliente entiende los riesgos y acepta el plan',
  'The risks were explained to me, and I agree to the plan we chose for today.': 'Me explicaron los riesgos y acepto el plan que elegimos para hoy.',
  'The client must tick that they understand the risks and agree to the plan.': 'El cliente debe marcar que entiende los riesgos y acepta el plan.',
  "Client's printed name": 'Nombre del cliente',
  'Client signature': 'Firma del cliente',
  'Stylist signature': 'Firma del estilista',
  'Supervising stylist signature': 'Firma del estilista supervisor',
  'The signed plan is locked. Later corrections are added as dated amendments.':
    'Una vez firmado, el plan queda bloqueado. Los cambios posteriores se añaden como correcciones con fecha.',
  'Sign & Lock Consultation': 'Firmar y bloquear',
  'Signing…': 'Firmando…',
  'Consultation locked & sealed': 'Consulta firmada y bloqueada',
  'Ready for Chair Station': 'Lista para el sillón',
  Signed: 'Firmada',
  'Go to Live Chair Station': 'Ir al sillón',
  'Sign here': 'Firma aquí',
  Clear: 'Borrar',
  // hair integrity (steps 08 and 09)
  'Hair integrity warning': 'Atención: estado del cabello',
  [COND_OVER_PROCESSED]: 'Sobreprocesado',
  [COND_FRAGILE]: 'Frágil (riesgo de rotura)',
  [HAIR_INTEGRITY_CLIENT_OVER]: 'El cabello sobreprocesado puede no tolerar más aclarado ni un color fuerte, así que hoy tratamos esta parte con mucha suavidad.',
  [HAIR_INTEGRITY_CLIENT_FRAGILE]: 'El cabello frágil puede romperse con más productos químicos, así que hoy no usaremos decolorante ni color permanente en esta parte.',
  [HAIR_INTEGRITY_EXPLAINED]: 'El estilista explicó este riesgo y acordaron el plan juntos.',
  [HAIR_INTEGRITY_NOT_EXPLAINED]: 'Aún no se ha explicado al cliente.',
  [HAIR_INTEGRITY_MISSING]: 'Atención al estado del cabello: confirma en el paso 06 que explicaste el riesgo al cliente antes de firmar.',
  [HAIR_INTEGRITY_OVER_TITLE]: 'Estado del cabello: cabello sobreprocesado',
  [HAIR_INTEGRITY_FRAGILE_TITLE]: 'Estado del cabello: cabello frágil (riesgo de rotura)',
};

export type Tr = (en: string) => string;

export { langCode, type LangCode };

export const isHindi = (language?: string | null) => langCode(language) === 'hi';
/** The consultation's labels are translated (not English). */
export const isTranslated = (language?: string | null) => langCode(language) !== 'en';

const MAPS: Record<Exclude<LangCode, 'en'>, Record<string, string>> = { hi: HI, fr: FR, es: ES };

/** Translator for the consultation's language: Hindi, French or Spanish when chosen, English otherwise. */
export function trFor(language?: string | null): Tr {
  const code = langCode(language);
  if (code === 'en') return (en) => en;
  const map = MAPS[code];
  return (en) => map[en] ?? en;
}

export const trOf = (s: ConsultState): Tr => trFor(s.language);

/** "4 of 5 Stars" in the consultation language. */
export function starsText(s: ConsultState, n: number): string {
  switch (langCode(s.language)) {
    case 'hi': return `5 में से ${n} स्टार`;
    case 'fr': return `${n} étoile${n > 1 ? 's' : ''} sur 5`;
    case 'es': return `${n} de 5 estrellas`;
    default: return `${n} of 5 Stars`;
  }
}

/** Suffix for the consent wording version ("-hi", "-fr", "-es"; none for English). */
export const consentSuffix = (language?: string | null) => {
  const code = langCode(language);
  return code === 'en' ? '' : `-${code}`;
};
