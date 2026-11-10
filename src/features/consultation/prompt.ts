// Port of ConsultationAiService.buildDynamicPrompt: the app builds the prompt, the server adds the key.
import { hasPhoto, isMen, photosSharedWithAi, uploadedImageCount, type ConsultState } from './model';

export function buildDynamicPrompt(s: ConsultState, customInstruction?: string): string {
  const men = isMen(s);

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
- Liked Inspiration Tags: ${s.likedFeatures.join(', ')}
- Disliked Inspiration Tags: ${s.dislikedFeatures.join(', ')}

${photoContextBlock}
${genderSpecificIntake}
PHYSICAL STRAND & SCALP ASSESSMENT:
- Cuticle Porosity: ${s.porosity || 'Not specified'}
- Hair Density: ${s.density || 'Not specified'}
- Scalp Condition: ${s.scalpHealth || 'Not specified'}
- Natural Base Level: Level ${s.currentLevel}
- Stylist Formula & Execution Notes: ${s.stylistFormulaNotes}

${customBlock}
CLARITY & USER-UNDERSTANDING GUIDELINES:
- Communicate all findings clearly and empathetically so everyday salon clients easily understand their hair health, risks, and solutions.
- Avoid ungrounded jargon: explain technical terms simply (e.g. explain porosity as how well hair holds moisture; explain cuticle as the hair's protective outer shield).
- Provide a clear, cohesive 2-3 sentence executive summary ("consultationSummary") at the end to give client and stylist complete alignment.

TASK:
${taskPhotoInstruction}
2. Formulate diagnostic findings: Identify all current hair/scalp issues present with clear, client-friendly explanations.
3. Determine what to do today in chair (actionable salon formula, clipper/cut technique, chemical safeguard).
4. Provide trichologist food & nutrition suggestions (Biotin, Zinc, Protein, Vitamin D3, Omega-3, Iron, hydration).
5. Prescribe at-home clinical treatments (bonding masks, scalp balancing serums, washing routine).
6. Provide an Executive Consultation Summary: Write 2-3 clear sentences in plain English summarizing the hair diagnosis, today's service execution, and the expected outcome for client peace of mind.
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
    "Dietary protein (eggs, fish, legumes) for keratin bond synthesis",
    "Biotin and Zinc (pumpkin seeds, spinach) to strengthen follicle anchoring",
    "Omega-3 fatty acids and Vitamin D3 to soothe scalp inflammation"
  ],
  "treatmentSuggestions": [
    "Weekly acidic bonding deep repair mask for 10 minutes",
    "Topical Rosemary / Niacinamide scalp stimulation serum 3x/week",
    "Thermal heat defense spray before any heat tools"
  ],
  "consultationSummary": "2-3 clear, conversational sentences in plain English for client understanding...",
  "detectedConflicts": [
    {
      "title": "Conflict Title",
      "severity": "Critical" | "Warning" | "Notice",
      "desc": "Explanation of structural or aesthetic risk in plain English",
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
