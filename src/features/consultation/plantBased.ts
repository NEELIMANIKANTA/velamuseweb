/**
 * Vela Muse nutrition advice is plant-based and cruelty-free: no meat, fish, seafood, eggs, dairy, honey, gelatin or
 * animal collagen. The AI is told so in the prompt; this file is the safety net after it answers, plus the built-in
 * suggestions and the stylist's quick picks. Food advice is written in the client's language, so the check covers
 * English, Hindi, French and Spanish. The phone app has the same rules (lib/core/utils/plant_based.dart).
 */
import { langCode, type LangCode } from './lang';

// Phrases that look animal-based but are plant foods (or the body's own keratin/collagen): blanked out before checking.
// Whole phrases only: letters (incl. Devanagari marks) right before or after mean part of a longer word.
const P = (src: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${src})(?![\\p{L}\\p{M}])`, 'giu');

const PLANT_PHRASES: RegExp[] = [
  P(String.raw`(?:vegan|plant[- ]based|plant|non[- ]dairy|dairy[- ]free|soy|soya|oat|almond|coconut|rice|cashew|hemp|pea|nut|seed|peanut|cocoa|shea|bean|apple|sunflower|tahini|fortified plant)\s+(?:milks?|yogh?urts?|cheeses?|butters?|creams?|curds?|kefir|ghee|mayo|mayonnaise|drinks?)`),
  P(String.raw`(?:flax|chia)\s+eggs?`),
  P(String.raw`(?:egg|dairy|meat|milk|fish|gelatin|lactose|animal)[- ]free`),
  P(String.raw`milk thistle`),
  P(String.raw`collagen\s+(?:synthesis|production|formation|building|booster|boosting|support)`),
  P(String.raw`(?:vegan|plant[- ]based|plant)\s+(?:collagen|omega-3|dha|epa)`),
  P(String.raw`lait\s+(?:d['’]amande|de\s+soja|d['’]avoine|de\s+coco|de\s+riz|végétal)`),
  P(String.raw`(?:yaourts?|fromages?|crèmes?|boissons?)\s+(?:végéta(?:l|le|ux|les)|de\s+soja|au\s+soja|de\s+coco)`),
  P(String.raw`beurre\s+(?:de\s+cacahuètes?|d['’]amandes?|de\s+karité|de\s+cacao)`),
  P(String.raw`sans\s+(?:lactose|produits\s+laitiers|œufs?|oeufs?)`),
  P(String.raw`leche\s+(?:de\s+almendras?|de\s+soja|de\s+avena|de\s+coco|de\s+arroz|vegetal)`),
  P(String.raw`(?:yogures?|yogur|quesos?|bebidas?)\s+(?:vegetal(?:es)?|vegan[oa]s?|de\s+soja|de\s+coco)`),
  P(String.raw`(?:mantequilla|crema)\s+de\s+(?:cacahuete|maní|almendras?|karité|coco|cacao)`),
  P(String.raw`sin\s+(?:lácteos|lactosa|huevos?)`),
  P(String.raw`(?:सोया|बादाम|नारियल|ओट|ओट्स|काजू|वनस्पति|प्लांट)\s*(?:का|की)?\s*(?:दूध|दही|मलाई|मक्खन)`),
  P(String.raw`पीनट\s*बटर|मूंगफली\s*(?:का)?\s*मक्खन`),
];

// Same edges for single words ("eggplant", "laitue" and "honeydew" don't count).
const WORD = (alts: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${alts})(?![\\p{L}\\p{M}])`, 'iu');

const ANIMAL_WORDS: [RegExp, string][] = [
  [WORD('eggs?|egg whites?|egg yolks?|yolks?'), 'eggs'],
  [WORD('fish|fish oil|salmon|tuna|sardines?|mackerel|anchov(?:y|ies)|cod|cod liver oil|trout|herring|seafood|shellfish|shrimps?|prawns?|crabs?|lobsters?|oysters?|clams?|mussels?|scallops?'), 'fish or seafood'],
  [WORD('meats?|beef|pork|lamb|mutton|veal|venison|chicken|turkey|duck|poultry|bacon|ham|sausages?|liver|organ meats?'), 'meat'],
  [WORD('bone broth|gelatine?|marine collagen|bovine collagen|collagen (?:peptides|powder|supplements?|drinks?)|lard|lanolin'), 'animal-derived products'],
  [WORD('whey|casein|dairy|milk|cheeses?|paneer|ghee|butter|buttermilk|cream|yogh?urts?|kefir|curds?|lassi'), 'dairy'],
  [WORD('honey|royal jelly|beeswax'), 'honey'],
  // French
  [WORD('œufs?|oeufs?|poissons?|saumon|thon|maquereau|fruits de mer|crevettes?|huîtres?|moules?'), 'œufs / poisson'],
  [WORD('viandes?|bœuf|boeuf|porc|agneau|poulet|dinde|foie|bouillon d[\'’]os|gélatine|collagène marin'), 'viande'],
  [WORD('lactosérum|produits laitiers|laitiers?|lait|fromages?|beurre|crème|yaourts?|miel'), 'produits laitiers / miel'],
  // Spanish
  [WORD('huevos?|pescados?|salmón|atún|sardinas?|caballa|mariscos?|camarones?|gambas?|ostras?|mejillones?'), 'huevos / pescado'],
  [WORD('carnes?|ternera|cerdo|cordero|pollo|pavo|hígado|caldo de huesos|gelatina|colágeno marino'), 'carne'],
  [WORD('suero de leche|lácteos?|leche|quesos?|mantequilla|crema|nata|yogures?|yogur|miel'), 'lácteos / miel'],
  // Hindi
  [WORD('अंडा|अंडे|अण्डा|अण्डे|एग|मछली|मछलियाँ|फिश|सैल्मन|सालमन|टूना|झींगा|झींगे'), 'अंडे / मछली'],
  [WORD('मांस|माँस|गोश्त|मीट|चिकन|मटन|कलेजी|जिलेटिन'), 'मांस'],
  [WORD('दूध|दही|पनीर|घी|मक्खन|छाछ|लस्सी|मलाई|शहद'), 'दूध / शहद'],
];

/** The animal food a suggestion names (for the stylist's warning), or null when it is plant-based. */
export function animalFoodIn(text: string): string | null {
  let t = ` ${text} `;
  for (const p of PLANT_PHRASES) t = t.replace(p, ' ');
  for (const [re, label] of ANIMAL_WORDS) {
    const m = re.exec(t);
    if (m) return m[0].trim() || label;
  }
  return null;
}

export const isPlantBased = (text: string) => animalFoodIn(text) === null;

const FALLBACK: Record<LangCode, string[]> = {
  en: [
    'Lentils, chickpeas, tofu & quinoa (plant protein for strong keratin)',
    'Pumpkin seeds, cashews & chickpeas (zinc to anchor hair at the root)',
    'Spinach & lentils with citrus or bell peppers (iron, absorbed better with vitamin C)',
    'Ground flaxseed, chia seeds & walnuts (plant omega-3 for a calm, moisturised scalp)',
    'Vitamin B12 from fortified plant milk or cereal, or a vegan B12 supplement (low B12 can cause shedding)',
    'Vitamin D from safe sunlight, fortified foods or a vegan (lichen) D3 supplement',
    'Hydration: about 2–2.5 L of water a day',
  ],
  hi: [
    'दालें, छोले, टोफू और किनोआ (मज़बूत बालों के लिए पौधों से प्रोटीन)',
    'कद्दू के बीज, काजू और छोले (जड़ों को मज़बूत रखने के लिए ज़िंक)',
    'पालक और दालें, साथ में नींबू या शिमला मिर्च (आयरन, विटामिन C के साथ बेहतर अवशोषण)',
    'अलसी, चिया बीज और अखरोट (शांत, नमी भरे स्कैल्प के लिए ओमेगा-3)',
    'विटामिन B12 फ़ोर्टिफ़ाइड प्लांट मिल्क या सीरियल से, या वीगन B12 सप्लीमेंट (B12 की कमी से बाल झड़ सकते हैं)',
    'विटामिन D सुरक्षित धूप, फ़ोर्टिफ़ाइड खाने या वीगन (लाइकेन) D3 सप्लीमेंट से',
    'पानी: दिन में लगभग 2–2.5 लीटर',
  ],
  fr: [
    'Lentilles, pois chiches, tofu et quinoa (protéines végétales pour une kératine solide)',
    'Graines de courge, noix de cajou et pois chiches (zinc pour bien ancrer le cheveu)',
    'Épinards et lentilles avec agrumes ou poivron (fer, mieux absorbé avec la vitamine C)',
    'Graines de lin moulues, chia et noix (oméga-3 végétaux pour un cuir chevelu apaisé)',
    'Vitamine B12 via des boissons végétales ou céréales enrichies, ou un complément B12 vegan (un manque de B12 peut faire tomber les cheveux)',
    'Vitamine D grâce au soleil, aux aliments enrichis ou à un complément D3 vegan (lichen)',
    "Hydratation : environ 2 à 2,5 L d'eau par jour",
  ],
  es: [
    'Lentejas, garbanzos, tofu y quinoa (proteína vegetal para una queratina fuerte)',
    'Semillas de calabaza, anacardos y garbanzos (zinc para anclar el cabello a la raíz)',
    'Espinacas y lentejas con cítricos o pimiento (hierro, se absorbe mejor con vitamina C)',
    'Linaza molida, chía y nueces (omega-3 vegetal para un cuero cabelludo calmado)',
    'Vitamina B12 de bebidas vegetales o cereales enriquecidos, o un suplemento B12 vegano (la falta de B12 puede causar caída)',
    'Vitamina D con sol moderado, alimentos enriquecidos o un suplemento D3 vegano (liquen)',
    'Hidratación: unos 2–2,5 L de agua al día',
  ],
};

/** Plant-based suggestions in the client's language (built-in list and replacements). */
export function plantFallback(language?: string | null): string[] {
  return FALLBACK[langCode(language)];
}

/** The default list when there is no AI or stylist advice yet. */
export function defaultPlantDiet(language: string | null | undefined, men: boolean): string[] {
  const f = plantFallback(language);
  return men ? [f[1], f[0], f[3], f[4], f[6]] : [f[0], f[2], f[3], f[4]];
}

/** Stylist quick picks in the editor (English: the editor is staff-facing). */
export function plantPresets(men: boolean): string[] {
  const f = FALLBACK.en;
  return men ? [f[1], f[0], f[3], f[4], f[6]] : [f[0], f[2], f[3], f[4], f[5]];
}

/**
 * Keeps the AI's plant-based suggestions and swaps any that name an animal food for a plant-based one in the
 * client's language. `replaced` counts the swaps.
 */
export function plantBasedOnly(items: string[], language?: string | null): { items: string[]; replaced: number } {
  const spare = plantFallback(language).filter((f) => !items.includes(f));
  let replaced = 0;
  const out: string[] = [];
  for (const item of items) {
    if (isPlantBased(item)) {
      out.push(item);
    } else {
      replaced++;
      const next = spare.shift();
      if (next && !out.includes(next)) out.push(next);
    }
  }
  return { items: out, replaced };
}
