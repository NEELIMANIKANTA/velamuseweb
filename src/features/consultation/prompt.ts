// Port of ConsultationAiService.buildDynamicPrompt: the app builds the prompt, the server adds the key.
import {
  colorLift, colorPlanOf, hairIntegrityConflicts, hasMenCut, hasPhoto, hasTexture, isMen, photosSharedWithAi, rollerSetOf, uploadedImageCount, type ConsultState,
} from './model';
import { categoryLabel, type ProductLine } from './productLines';
import { animalFoodIn } from './plantBased';

export function buildDynamicPrompt(s: ConsultState, customInstruction?: string, productLines: ProductLine[] = []): string {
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
- Target Service: ${s.serviceCategory}
- Consultation Language: ${language}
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
${textureBlock}${rollerBlock}${colorBlock}${productBlock}${languageBlock}
${customBlock}
CLARITY & USER-UNDERSTANDING GUIDELINES:
- Communicate all findings clearly and empathetically so everyday salon clients easily understand their hair health, risks, and solutions.
- Avoid ungrounded jargon: explain technical terms simply (e.g. explain porosity as how well hair holds moisture; explain cuticle as the hair's protective outer shield).
- Provide a clear, cohesive 2-3 sentence executive summary ("consultationSummary") at the end to give client and stylist complete alignment.

PLANT-BASED NUTRITION RULE (Vela Muse values, always applies):
- Every "foodAndDietSuggestions" item must be 100% plant-based and cruelty-free: fruits, vegetables, leafy greens, legumes, whole grains, nuts and seeds.
- Never suggest meat, poultry, fish, seafood, fish oil, eggs, dairy (milk, yogurt, cheese, butter, ghee, paneer, whey), honey, gelatin, bone broth or animal collagen.
- Use plant sources: protein from lentils, chickpeas, beans, tofu, tempeh, edamame and quinoa; zinc from pumpkin seeds, hemp seeds, cashews and chickpeas; iron from spinach, lentils and beans eaten with vitamin C (citrus, bell peppers); biotin from almonds, sunflower seeds, sweet potato and avocado; omega-3 from ground flaxseed, chia, walnuts or algae oil.
- Vitamin B12 does not come reliably from plants: suggest fortified plant milks or cereals, or a vegan B12 supplement. Vitamin D: safe sunlight, fortified foods, or a vegan (lichen-based) D3 supplement.
- Present supplements as optional, to check with a doctor first.
${askedAnimalFoods ? '- This client mentioned animal foods in their own words. The FIRST "foodAndDietSuggestions" item must kindly say that Vela Muse nutrition is plant-based and that the items below give the same nutrients from plants. Do not name the animal foods.\n' : ''}
TASK:
${taskPhotoInstruction}
2. Formulate diagnostic findings: Identify all current hair/scalp issues present with clear, client-friendly explanations.
3. Determine what to do today in chair (actionable salon formula, clipper/cut technique, chemical safeguard).
4. Provide trichologist food & nutrition suggestions (Protein, Zinc, Iron, Biotin, Omega-3, Vitamin B12, Vitamin D, hydration), following the PLANT-BASED NUTRITION RULE above.
5. Prescribe at-home clinical treatments (bonding masks, scalp balancing serums, washing routine).
6. Provide an Executive Consultation Summary: Write 2-3 clear sentences in plain ${language} summarizing the hair diagnosis, today's service execution, and the expected outcome for client peace of mind.
7. Evaluate feasibility score (0-100%) and detect any chemical/lifestyle conflicts.
8. Output strict JSON with the following structure:
{
  "clarityScore": 88,
  ${jsonImageAnalysisInstruction}
  "issuesPresent": [
    "Specific issue or diagnostic finding 1...",
    "Specific issue or diagnostic finding 2..."
  ],
  "whatToDoToday": "Precise step-by-step service execution plan for the stylist today in the salon...",
  "foodAndDietSuggestions": [
    "Lentils, chickpeas and tofu (plant protein) for keratin bond synthesis",
    "Pumpkin seeds and spinach with citrus (zinc and iron) to strengthen follicle anchoring",
    "Ground flaxseed, chia and walnuts (plant omega-3) to soothe scalp inflammation",
    "Fortified plant milk or a vegan B12 supplement, since low B12 can cause shedding"
  ],
  "treatmentSuggestions": [
    "Weekly acidic bonding deep repair mask for 10 minutes",
    "Topical Rosemary / Niacinamide scalp stimulation serum 3x/week",
    "Thermal heat defense spray before any heat tools"
  ],
  "consultationSummary": "2-3 clear, conversational sentences in plain ${language} for client understanding...",
  "detectedConflicts": [
    {
      "title": "Conflict Title",
      "severity": "Critical" | "Warning" | "Notice",
      "desc": "Explanation of structural or aesthetic risk in plain ${language}",
      "action": "Actionable compromise strategy for stylist"
    }
  ],
  "agreedFormula": "Precise formulation, clipper technique, or chemical ratios",
  "prescribedProducts": ["Product 1", "Product 2", "Product 3"],
  "maintenanceCycle": "Salon visit frequency in weeks",
  "sixBuckets": {
    "serviceToday": "Clear definition of service executed today",
    "targetShape": "Shape, fade taper, or ponytail reach specification",
    "maintenance": "Salon touch-up schedule",
    "atHomeRoutine": "Daily and weekly routine protocol",
    "roadmap": "Multi-session or long-term preservation roadmap",
    "investment": "Duration and pricing transparency"
  }
}
`;
}
