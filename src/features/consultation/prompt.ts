// Port of ConsultationAiService.buildDynamicPrompt: the app builds the prompt, the server adds the key.
import {
  chemicalService, colorLift, colorPlanOf, hairIntegrityConflicts, hasMenCut, hasPhoto, hasTexture, isMen, photosSharedWithAi, rollerSetOf, ruleConflicts, uploadedImageCount, type ConsultState,
} from './model';
import { categoryLabel, type ProductLine } from './productLines';
import { animalFoodIn } from './plantBased';

/** The client asked about animal foods: answer that directly, then give the plant swaps (the phone app uses the same words). */
export const ANIMAL_FOODS_ASKED =
  '- This client asked about animal foods in their own words. Answer that question directly and warmly in ONE sentence at the start of "consultationSummary": say you understand why they asked (for example, protein for stronger hair), that Vela Muse gives plant-based nutrition advice only, and that the plant foods in the diet list give the same nutrients. Only in that sentence may you name the foods they asked about, and only to say plant foods are recommended instead. The FIRST "foodAndDietSuggestions" item must name the plant foods that best replace what they asked about (for example, tofu, lentils and soy yogurt for protein). Never name animal foods in "foodAndDietSuggestions".';

/**
 * 'all' is the whole analysis in one answer. 'core' (risks, issues, today, summary) and 'plan' (formula, diet, home care,
 * products, buckets) are asked at the same time so the first half shows sooner; both see the same client details.
 */
export type PromptPart = 'all' | 'core' | 'plan';

export function buildDynamicPrompt(s: ConsultState, customInstruction?: string, productLines: ProductLine[] = [], part: PromptPart = 'all'): string {
  const men = isMen(s);
  const cut = s.menCutDetails;
  const menCutBlock = men && hasMenCut(cut)
    ? `
CLIPPER & CUT SPECIFICATION (agreed with the client):
- Guard on the sides: ${cut.guardSides || 'Not specified'}
- Guard on the back: ${cut.guardBack || 'Not specified'}
- Guard on top: ${cut.guardTop || 'Not specified'}
- Fade height: ${cut.fadeHeight || 'Not specified'}
- Where the fade starts: ${cut.fadeStart || 'Not specified'}
- Neckline: ${cut.neckline || 'Not specified'}
- Length on top: ${cut.topLengthInches != null ? `${cut.topLengthInches} inches` : 'Not specified'}
- Cut notes: ${cut.notes.trim() || 'None'}
`
    : '';
  const tex = s.textureProfile;
  const textureBlock = hasTexture(tex)
    ? `
TEXTURE & DAMAGE PROFILE:
- Natural curl pattern: ${tex.curlPattern || 'Not specified'}
- Current damage: ${tex.damageLevel || 'Not specified'}
- Heat use: ${tex.heatHistory || 'Not specified'}
- If the hair is damaged and heat is planned or used often, recommend a wet set (roller set) instead of heat styling today.
`
    : '';
  const roller = rollerSetOf(s);
  const rollerBlock = roller
    ? `
ROLLER SET / WET SET PLANNED:
- Setting foam: ${roller.foam === 'YES' ? 'Client agrees' : roller.foam === 'NO' ? 'Client declines (the set may not hold as long or be as defined)' : 'Not decided'}
- Expectations discussed: ${roller.expectations || 'None'}
`
    : '';
  const lines = productLines.filter((l) => l.brand.trim() || l.line.trim());
  const color = colorPlanOf(s);
  const lift = colorLift(s);
  const tp = color?.testPiece;
  const testPieceLine = !tp
    ? ''
    : tp.result
      ? `Done. Result: ${tp.result}${tp.minutes != null ? ` after ${tp.minutes} minutes` : ''}${tp.notes ? `. Notes: ${tp.notes}` : ''}`
      : tp.skippedReason
        ? `Skipped. Reason: ${tp.skippedReason}`
        : tp.required ? 'Required but not done yet' : 'Not required';
  const integrity = color?.hairIntegrity ?? null;
  const integrityBlock = integrity
    ? `
- HAIR INTEGRITY WARNING (the stylist judged these zones compromised; no porosity test is needed to act on it):
${hairIntegrityConflicts(integrity).map((c) => `  - ${c.title} (${c.severity}): ${c.desc} Safer plan: ${c.action}`).join('\n')}
  - The stylist ${color?.hairIntegrityAck ? 'explained this risk to the client and they agreed on the plan' : 'has NOT yet confirmed explaining this risk to the client'}.
  - Respect this in every recommendation: do NOT suggest lightener, high-lift or permanent color on a fragile zone today; on an over-processed zone suggest only deposit-only color or a gloss with a bond builder, a trim of damaged ends, or postponing. Include it in "detectedConflicts" and explain it simply in the client summary.`
    : '';
  const colorBlock = color
    ? `
COLOR PLAN BY ZONE (Zone 1 = roots, the first inch from the scalp, where scalp heat makes color develop faster; Zone 2 = mid-lengths; Zone 3 = ends, the oldest and most porous):
- Target level: ${color.targetLevel != null ? `Level ${color.targetLevel}` : 'Not specified'}${lift != null ? ` (lift of ${lift} level${lift === 1 ? '' : 's'} from the lowest zone)` : ''}
${color.zones.map((z) => `- ${z.name}: current level ${z.level ?? 'not specified'}; condition ${z.condition || 'not specified'}; past color ${z.pastColor || 'not specified'}; stylist formula ${z.formula || 'none yet'}; developer ${z.developer || 'not specified'}; processing ${z.minutes != null ? `${z.minutes} minutes` : 'not specified'}`).join('\n')}
- Application order: ${color.applicationOrder || 'Not specified'}
- Test piece (strand test): ${testPieceLine}${tp?.reasons.length ? `. Why it is needed: ${tp.reasons.join('; ')}` : ''}${integrityBlock}
- In "agreedFormula", give the formula for EACH zone separately ("Zone 1: ...; Zone 2: ...; Zone 3: ...") with developer and processing time, then the application order.${lines.length ? " Use ONLY the salon's product lines listed below." : ''}
- If a test piece is required and has no good result yet, say it must be done before color and flag it as a conflict.
`
    : '';
  const productBlock = lines.length
    ? `
SALON PRODUCT LINES (USE ONLY THESE):
- Suggest formulas ("agreedFormula") and products ("prescribedProducts", "treatmentSuggestions") ONLY from the product lines below. Do not name any other brand.
${lines.map((l) => `- ${l.brand.trim()} ${l.line.trim()} (${categoryLabel(l.category)})`).join('\n')}
`
    : '';
  const language = (s.language || 'English').trim();
  const languageBlock = /^english$/i.test(language)
    ? ''
    : `
CLIENT LANGUAGE: ${language.toUpperCase()}
- Write EVERY client-facing text value in ${language}: "consultationSummary", all six "sixBuckets" values, "treatmentSuggestions", "foodAndDietSuggestions", "whatToDoToday", "issuesPresent", "maintenanceCycle", and each conflict's "title", "desc" and "action".
- Keep every JSON key exactly in English as shown. Keep "severity" as "Critical", "Warning" or "Notice". Brand and product names stay as they are.
`;

  // The client's own words from step 2: the AI must see (and answer) them.
  const notes = s.customNotes.trim();
  const clientNotesBlock = notes
    ? `
CLIENT'S OWN WORDS (notes for the stylist; address them directly where relevant):
"${notes.replace(/"/g, "'")}"
`
    : '';
  const askedAnimalFoods = notes !== '' && animalFoodIn(notes) !== null;

  const genderSpecificIntake = men
    ? `
MEN'S GROOMING & BARBER PROFILE:
- Target Hair Length: ${s.menHairLength || 'Common Short / Fade'}
- Target Fade / Taper Profile: ${s.fadeProfile || 'Not specified'}
- Beard Style & Care: ${s.beardStyle || 'Not specified'}
- Hairline & Crown Recession Grade: ${s.hairlineRecession || 'Not specified'}
- Beard Hair Density: ${s.beardDensity || 'Not specified'}
- Daily Styling Product: ${s.groomingProduct || 'None'}
- Natural Gray Distribution: ${s.grayPercentage}%
- Daily Grooming Routine: ${s.stylingMinutes} minutes
- Scalp Wash Frequency: ${s.menWashFrequency || 'Daily shampoo'}
- Workout / Sweat Frequency: ${s.workoutSweatFrequency || 'Moderate'}
- Helmet / Cap Friction Usage: ${s.capHelmetUsage || 'None'}
- Loved Traits: ${s.currentLoves.join(', ') || 'None given'}
- Aesthetic Vibes: ${s.selectedVibes.join(', ') || 'None given'}
- Dealbreakers: ${s.dealbreakers.join(', ') || 'None given'}
${s.menHairLength === 'Long Hair / Man Bun' ? `- Man Bun / Ponytail Frequency: ${s.ponytailFrequency}` : ''}
`
    : `
WOMEN'S ATELIER & TRICHOLOGY PROFILE:
- Transformation Level (1 Subtle to 5 Dramatic): ${s.transformationLevel.toFixed(1)}
- Loved Traits: ${s.currentLoves.join(', ')}
- Aesthetic Vibes: ${s.selectedVibes.join(', ')}
- Dealbreakers: ${s.dealbreakers.join(', ')}
- Daily Morning Styling Time: ${s.stylingMinutes} minutes
- Ponytail / Tie Frequency: ${s.ponytailFrequency || 'Not specified'}
- Ponytail Height: ${s.ponytailHeight || 'Not specified'}
- Front Framing Must Reach Ponytail: ${s.frontMustReachPonytail ? 'YES (CRITICAL REQUIREMENT)' : 'NO'}
- Heat Tool Usage: ${s.heatToolUsage || 'None'}
- Wash Cadence: ${s.womenWashFrequency || 'Not specified'}
- Chemical History: ${s.chemicalHistory.join('; ')}
- Strand Elasticity Pull Test (1 Snaps to 5 Rebounds): ${s.elasticityScore} / 5
`;

  const customBlock =
    customInstruction && customInstruction.trim()
      ? `
SPECIAL STYLIST DIRECTIVES:
- ${customInstruction.trim()}
`
      : '';

  const hasImages = photosSharedWithAi(s);
  const imageCount = uploadedImageCount(s);

  const photoContextBlock = hasImages
    ? `
ATTACHED DIAGNOSTIC & INSPIRATION PHOTOS:
- Total Photos Uploaded: ${imageCount}
${hasPhoto(s.inspirationImage) ? `- Photo 1: Inspiration / Target Reference Look (${s.inspirationImage?.name || 'Attached'})` : ''}
${hasPhoto(s.scalpImage) ? `- Photo 2: Scalp & Roots Diagnostic Snapshot (${s.scalpImage?.name || 'Attached'})` : ''}
${hasPhoto(s.currentHairImage) ? `- Photo 3: Face Profile & Current Hair Snapshot (${s.currentHairImage?.name || 'Attached'})` : ''}
`
    : `
ATTACHED DIAGNOSTIC & INSPIRATION PHOTOS:
- No photos were uploaded by the client or stylist for this session.
- IMPORTANT: Base your evaluation strictly on the clinical assessment data, porosity, density, and scalp health reported by the stylist. Do NOT invent, assume, or hallucinate any visual photo observations. Set "imageAnalysis" to null.
`;

  const taskPhotoInstruction = hasImages
    ? `1. Visual multimodal inspection: evaluate tone, density, texture, and current scalp/hair condition directly from the ${imageCount} attached photo(s).`
    : '1. Diagnostic analysis: evaluate tone, density, texture, and hair condition strictly from reported physical assessment and client intake (no photos provided).';

  const jsonImageAnalysisInstruction = hasImages
    ? '"imageAnalysis": "Concise visual observations from the attached photo(s)...",'
    : '"imageAnalysis": null,';

  return `
You are VELA MUSE AI, an elite Board-Certified Trichologist, Master Colorist, Barber Stylist, and Salon Chemistry Conflict Engine.
Analyze the following client consultation intake data and physical diagnostic findings${hasImages ? ` alongside the ${imageCount} attached diagnostic photo(s)` : ' (no photos attached)'}.

CLIENT PROFILE:
- Client Name: ${s.clientName}
- Gender Profile: ${s.clientGender}
- Target Service${s.services.length > 1 ? 's (one visit, in this order)' : ''}: ${s.services.length > 1 ? s.services.map((p, i) => `${i + 1}. ${p.name}`).join('; ') : s.serviceCategory}
${s.services.length > 1 ? `
COMBINED VISIT (${s.services.length} services, about ${s.estimatedDurationMinutes} minutes in total):
- Treat these services as one plan. Check how they affect each other (for example colour or chemical work before the final cut, fresh colour and heat styling, how long the client sits in the chair) and flag any conflict between them in detectedConflicts.
- Say the order and timing of the services in whatToDoToday, and cover every service in sixBuckets.serviceToday, agreedFormula (formula for the colour or chemical service only), prescribedProducts and maintenanceCycle.
` : ''}- Consultation Language: ${language}
- Liked Inspiration Tags: ${s.likedFeatures.join(', ')}
- Disliked Inspiration Tags: ${s.dislikedFeatures.join(', ')}
- Inspiration Photo Finish: ${s.inspirationFinish || 'Not specified'}
${s.inspirationRefs?.length ? `- Inspiration references chosen with the client (names only; you only see photos that are attached): ${s.inspirationRefs.map((r) => (r.kind === 'LOOK' ? `"${r.title}" (style gallery look)` : "a photo from the client's own board")).join('; ')}
` : ''}
${photoContextBlock}
${genderSpecificIntake}${menCutBlock}${clientNotesBlock}
PHYSICAL STRAND & SCALP ASSESSMENT:
- Cuticle Porosity: ${s.porosity || 'Not specified'}
- Hair Density: ${s.density || 'Not specified'}
- Scalp Condition: ${s.scalpHealth || 'Not specified'}
- Natural Base Level: Level ${s.currentLevel}
- Stylist Formula & Execution Notes: ${s.stylistFormulaNotes}
${allergyBlock(s)}${textureBlock}${rollerBlock}${colorBlock}${productBlock}${languageBlock}
${customBlock}
CLARITY & USER-UNDERSTANDING GUIDELINES:
- Communicate all findings clearly and empathetically so everyday salon clients easily understand their hair health, risks, and solutions.
- Avoid ungrounded jargon: explain technical terms simply (e.g. explain porosity as how well hair holds moisture; explain cuticle as the hair's protective outer shield).
- Provide a clear, cohesive 2-3 sentence executive summary ("consultationSummary") at the end to give client and stylist complete alignment.

${SAFETY_CHECK}${rulesBlock(s)}
PLANT-BASED NUTRITION RULE (Vela Muse values, always applies):
- Every "foodAndDietSuggestions" item must be 100% plant-based and cruelty-free: fruits, vegetables, leafy greens, legumes, whole grains, nuts and seeds.
- Never suggest meat, poultry, fish, seafood, fish oil, eggs, dairy (milk, yogurt, cheese, butter, ghee, paneer, whey), honey, gelatin, bone broth or animal collagen.
- Use plant sources: protein from lentils, chickpeas, beans, tofu, tempeh, edamame and quinoa; zinc from pumpkin seeds, hemp seeds, cashews and chickpeas; iron from spinach, lentils and beans eaten with vitamin C (citrus, bell peppers); biotin from almonds, sunflower seeds, sweet potato and avocado; omega-3 from ground flaxseed, chia, walnuts or algae oil.
- Vitamin B12 does not come reliably from plants: suggest fortified plant milks or cereals, or a vegan B12 supplement. Vitamin D: safe sunlight, fortified foods, or a vegan (lichen-based) D3 supplement.
- Present supplements as optional, to check with a doctor first.
${askedAnimalFoods ? `${ANIMAL_FOODS_ASKED}\n` : ''}
${taskSection(part, language, taskPhotoInstruction, jsonImageAnalysisInstruction)}`;
}

// ------------------------------------------------------------------ red flags and score (same words in the phone app)

/** How to look for red flags. The AI assists; the stylist decides. */
export const SAFETY_CHECK = `
YOUR ROLE AND THE RED FLAG CHECK:
- You assist the stylist: suggest, alert them to red flags, and point out the path with the least resistance. The stylist makes every final decision, so write plans and actions as suggestions.
- Read the client's own words closely. Clients often mention things in passing that change the plan: home or box color, recent treatments (keratin, relaxer, perm), medicines (for example isotretinoin or minoxidil), pregnancy or a recent birth, shedding or thinning, a sore or itchy scalp, daily swimming, an event or deadline, budget or time limits. When their words do not match the recorded history or assessment, flag it and say what the stylist should confirm.
- Always check for: henna or metallic dye with lightener or perm; relaxer or chemical straightening with lightener or perm; more than about 3 to 4 levels of lift in one visit; weak elasticity or severe damage with chemicals or heat; high porosity; a sore, broken or irritated scalp with chemicals; allergies and the patch test; a chemical service in the last two weeks; shedding or fine hair with tension or weight (extensions, tight styles); upkeep, cost and styling time against the client's lifestyle and dealbreakers.
- When photos are attached, compare what you see in each photo with the recorded details, the client's dislikes and dealbreakers, and their lifestyle (for example a high skin fade against "No high skin fades", short hair against a daily ponytail, gray hair against 0% gray recorded). A photo that clashes with a dealbreaker is at least a "Warning": name the dealbreaker in the conflict and suggest a version of the look that respects it.
- PHOTO QUALITY FIRST: before reading colour, level, tone, gray or texture from a photo, check the photo itself: a filter or beauty mode, a colour cast (orange, blue or pink), black and white or sepia, blur, very dark or very bright light, low resolution or heavy compression, or a sideways photo. If you see any of these, begin "imageAnalysis" by naming the problem; do not state a colour, level or gray percentage from that photo as fact (say what it appears to be and that the stylist must confirm it in person in natural light); and add a "Notice" titled "Photo quality: confirm in person" saying what to check (for example gray coverage or the true level). A clear, unedited photo needs no such note. If a poor photo could hide something today's plan depends on (for example gray hair before a dark or jet black colour, or the true level before lightening), do not assume it is fine: make that conflict a "Warning" saying what to check before starting. A photo that is hard to read never makes the clarity score higher.
- Do not guess. If something important is "Not specified", do not assume it is fine: say what the stylist should check. Do not invent problems the details do not support.
- Severity: "Critical" = could hurt the client or seriously damage the hair if done today as asked; "Warning" = needs a compromise, an extra visit or a step first (such as a test); "Notice" = good to know.
`;

/** The built-in safety rules already found these: the AI must include them under the same title. */
function rulesBlock(s: ConsultState): string {
  const rules = ruleConflicts(s);
  if (!rules.length) return '';
  return `
ALREADY FLAGGED BY VELA MUSE SAFETY RULES (include each one in "detectedConflicts" with exactly this title and severity, explained for this client; then add anything else you find):
${rules.map((r) => `- "${r.title}" (${r.severity})`).join('\n')}
`;
}

/** The clarity score must agree with the risks. */
export const SCORE_GUIDE = `CLARITY SCORE ("clarityScore", a whole number 0 to 100): how safely and realistically the client's goal can be reached today. It is NOT about how complete the notes are.
- 85 to 100 (High Alignment): no Critical or Warning risks; the goal is realistic today.
- 70 to 84 (Moderate Compromise): the worst risk is a Warning, or the goal needs a compromise or more than one visit.
- 0 to 69 (Critical Chemistry Conflict): at least one Critical risk.
- The score must match "detectedConflicts": with any Critical risk it is 69 or lower; when the worst is a Warning it is 70 to 84.`;

// ------------------------------------------------------------------ allergies & skin safety

const ALLERGY_TEXT: Record<string, string> = { NONE: 'No', YES: 'Yes', UNSURE: 'Not sure' };
const PATCH_TEXT: Record<string, string> = { CLEAR: 'Clear', REACTION: 'Reaction', NOT_DONE: 'Not done' };

function allergyBlock(s: ConsultState): string {
  const notes = s.allergyNotes.trim();
  if (!s.allergyStatus && !notes && !s.patchTest && !chemicalService(s)) return '';
  return `
ALLERGIES & SKIN SAFETY:
- Past allergy or reaction to hair products: ${ALLERGY_TEXT[s.allergyStatus] ?? 'Not asked'}
- Details: ${notes || 'None given'}
- Patch test (48 hours before): ${PATCH_TEXT[s.patchTest] ?? 'Not recorded'}
- If the client has a known allergy or a patch-test reaction, never recommend the trigger product or a chemical service today, and flag it as "Critical" in "detectedConflicts" with the title "Allergy risk with today's chemical service".
- If a chemical service is planned and no clear patch test is recorded, flag "Patch test needed before color" as a "Warning".
- Respect every allergy in "treatmentSuggestions", "prescribedProducts" and "foodAndDietSuggestions" too (for example, no nut oils or nuts for a nut allergy).
`;
}

// ------------------------------------------------------------------ task and answer shape per part

function taskSection(part: PromptPart, language: string, photoTask: string, imageKey: string): string {
  const keys: Record<string, string> = {
    clarityScore: '  "clarityScore": <whole number 0-100, following the CLARITY SCORE guide>,',
    imageAnalysis: `  ${imageKey}`,
    issuesPresent: `  "issuesPresent": [
    "Specific issue or diagnostic finding 1...",
    "Specific issue or diagnostic finding 2..."
  ],`,
    whatToDoToday: '  "whatToDoToday": "Precise step-by-step service execution plan for the stylist today in the salon...",',
    foodAndDietSuggestions: `  "foodAndDietSuggestions": [
    "3 to 5 items: a plant food, the nutrient it gives, and why it helps THIS client's hair or scalp findings"
  ],`,
    treatmentSuggestions: `  "treatmentSuggestions": [
    "3 to 5 items: an at-home care step with how often, chosen for THIS client's hair, scalp and lifestyle"
  ],`,
    consultationSummary: `  "consultationSummary": "2-3 clear, conversational sentences in plain ${language} for client understanding...",`,
    detectedConflicts: `  "detectedConflicts": [
    {
      "title": "Conflict Title",
      "severity": "Critical" | "Warning" | "Notice",
      "desc": "Explanation of structural or aesthetic risk in plain ${language}",
      "action": "Suggested safer option for the stylist to consider (for example 'Suggest...' or 'Consider...')"
    }
  ],`,
    agreedFormula: '  "agreedFormula": "Precise formulation, clipper technique, or chemical ratios",',
    prescribedProducts: '  "prescribedProducts": ["Product 1", "Product 2", "Product 3"],',
    maintenanceCycle: '  "maintenanceCycle": "Salon visit frequency in weeks",',
    sixBuckets: `  "sixBuckets": {
    "serviceToday": "Clear definition of service executed today",
    "targetShape": "Shape, fade taper, or ponytail reach specification",
    "maintenance": "Salon touch-up schedule",
    "atHomeRoutine": "Daily and weekly routine protocol",
    "roadmap": "Multi-session or long-term preservation roadmap",
    "investment": "Duration and pricing transparency"
  }`,
  };
  const json = (names: string[]) => {
    const body = names.map((n) => keys[n]).join('\n');
    return `{\n${body.replace(/,$/, '')}\n}`;
  };
  const step2 = '2. Formulate diagnostic findings: Identify all current hair/scalp issues present with clear, client-friendly explanations.';
  const step3 = '3. Determine what to do today in chair (actionable salon formula, clipper/cut technique, chemical safeguard).';
  const step4 = '4. Provide trichologist food & nutrition suggestions (Protein, Zinc, Iron, Biotin, Omega-3, Vitamin B12, Vitamin D, hydration), following the PLANT-BASED NUTRITION RULE above.';
  const step5 = '5. Prescribe at-home clinical treatments (bonding masks, scalp balancing serums, washing routine).';
  const step6 = `6. Provide an Executive Consultation Summary: Write 2-3 clear sentences in plain ${language} summarizing the hair diagnosis, today's service execution, and the expected outcome for client peace of mind.`;
  const step7 = `7. Detect every chemical, health and lifestyle conflict (see THE RED FLAG CHECK), then give the clarity score.\n${SCORE_GUIDE}`;
  if (part === 'core') {
    return `TASK:
${photoTask}
${step2}
${step3}
${step6}
${step7}
8. Output strict JSON with ONLY these keys:
${json(PART_KEYS.core)}
`;
  }
  if (part === 'plan') {
    return `TASK:
${photoTask}
3. Determine the precise salon formula, clipper/cut technique and chemical ratios for today ("agreedFormula").
${step4}
${step5}
6. Prescribe home-care products, the salon visit frequency and the six-part plan.
- Another part of this analysis lists the risks. Still do THE RED FLAG CHECK yourself: wherever a risk applies (including anything in the client's own words), base the formula, products and plan on the safer option, and say what must happen first (for example a strand test, a patch test, or waiting for the scalp to heal).
7. Output strict JSON with ONLY these keys:
${json(PART_KEYS.plan)}
`;
  }
  return `TASK:
${photoTask}
${step2}
${step3}
${step4}
${step5}
${step6}
${step7}
8. Output strict JSON with the following structure:
${json(['clarityScore', 'imageAnalysis', 'issuesPresent', 'whatToDoToday', 'foodAndDietSuggestions', 'treatmentSuggestions', 'consultationSummary', 'detectedConflicts', 'agreedFormula', 'prescribedProducts', 'maintenanceCycle', 'sixBuckets'])}
`;
}

/** Which answer keys each half of a split analysis returns. */
export const PART_KEYS = {
  core: ['clarityScore', 'imageAnalysis', 'issuesPresent', 'whatToDoToday', 'consultationSummary', 'detectedConflicts'],
  plan: ['foodAndDietSuggestions', 'treatmentSuggestions', 'agreedFormula', 'prescribedProducts', 'maintenanceCycle', 'sixBuckets'],
};
