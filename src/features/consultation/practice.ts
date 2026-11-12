// Practice mode: four built-in sample clients with prefilled intake answers. A practice consultation is a
// normal consultation marked practice: true (left out of salon analytics, never in a real client's journey).
import { AIR_DRY_ONLY, COND_DAMAGED, COND_POROUS, DAMAGE_SEVERE, FINISH_HEAT, FINISH_WET, PAST_BOX_DYE } from './options';
import { emptyMenCut, emptyZones, servicesFor, startState, type ColorZone, type ConsultState, type Gender, type ServiceLite } from './model';

export interface PracticeCase {
  id: 'priya' | 'marcus' | 'aisha' | 'elena';
  name: string;
  title: string;
  summary: string;
  gender: Gender;
  /** Words to look for in the salon's service names, best first. */
  serviceWords: string[];
  fill: (s: ConsultState) => ConsultState;
}

export const PRACTICE_CASES: PracticeCase[] = [
  {
    id: 'priya',
    name: 'Priya',
    title: 'Priya — butterfly layers',
    summary: 'Wants cheekbone face framing, ties a mid-height ponytail daily, air-dries. Photo is heat-styled.',
    gender: 'Women',
    serviceWords: ['layer', 'cut', 'style'],
    fill: (s) => ({
      ...s,
      transformationLevel: 3,
      currentLoves: ['Current length', 'Natural thickness'],
      selectedVibes: ['Soft', 'Effortless', 'Voluminous'],
      dealbreakers: ['No daily styling requirement'],
      customNotes: 'I want butterfly layers with face framing pieces that hit my cheekbones. I tie my hair up for the gym every day.',
      likedFeatures: ['Face Framing', 'Soft Volume'],
      dislikedFeatures: ['Blunt Ends'],
      inspirationFinish: FINISH_HEAT,
      stylingMinutes: 10,
      ponytailFrequency: 'Daily',
      ponytailHeight: 'Mid-Height',
      frontMustReachPonytail: true,
      heatToolUsage: AIR_DRY_ONLY,
      womenWashFrequency: 'Every 2-3 Days',
      chemicalHistory: ['Virgin Hair (Zero Chemical History)'],
      elasticityScore: 4,
      porosity: 'Medium',
      density: 'Medium',
      scalpHealth: 'Healthy / Normal',
      currentLevel: 4,
    }),
  },
  {
    id: 'marcus',
    name: 'Marcus',
    title: 'Marcus — skin fade',
    summary: 'Mid skin fade from the hairline, tapered neckline, about 2 inches on top.',
    gender: 'Men',
    serviceWords: ['fade', 'haircut', 'cut', 'barber'],
    fill: (s) => ({
      ...s,
      fadeProfile: 'Mid Fade',
      beardStyle: 'Heavy Stubble',
      transformationLevel: 2,
      currentLoves: ['Natural hairline', 'Thick crown density'],
      selectedVibes: ['Sharp & Crisp', 'Low Maintenance'],
      dealbreakers: ['No greasy product finish'],
      customNotes: 'Clean mid skin fade, tapered at the back, textured on top.',
      menCutDetails: {
        ...emptyMenCut(),
        guardSides: '0 (skin)', guardBack: '1', guardTop: 'Scissor only', fadeHeight: 'Mid', fadeStart: 'At the hairline (skin)', neckline: 'Tapered',
        topLengthInches: 2, notes: 'Texture the top with point cutting.',
      },
      likedFeatures: ['Clean Skin Fade', 'Tapered Neckline', 'Matte Finish'],
      inspirationFinish: 'Natural / air-dried finish',
      menHairLength: 'Short Fade / Taper',
      menWashFrequency: '2-3x / week (Balanced)',
      workoutSweatFrequency: '2-3x / week Active',
      capHelmetUsage: 'Never / Rare',
      groomingProduct: 'Matte Clay',
      hairlineRecession: '',
      elasticityScore: 4,
      porosity: 'Medium',
      density: 'Coarse',
      scalpHealth: 'Healthy / Normal',
    }),
  },
  {
    id: 'aisha',
    name: 'Aisha',
    title: 'Aisha — damaged curls',
    summary: 'Coily 4A to 4C, severe damage, heat styles daily. A roller set is planned.',
    gender: 'Women',
    serviceWords: ['roller', 'wet set', 'set', 'curl', 'treatment'],
    fill: (s) => ({
      ...s,
      transformationLevel: 2,
      currentLoves: ['Natural wave pattern', 'Natural thickness'],
      selectedVibes: ['Soft', 'Voluminous'],
      dealbreakers: ['No short choppy layers'],
      customNotes: 'My curls break when I straighten them. I want volume without more damage.',
      likedFeatures: ['Soft Volume', 'Glossy Finish'],
      inspirationFinish: FINISH_WET,
      stylingMinutes: 30,
      ponytailFrequency: 'Rarely / Special Occasions',
      heatToolUsage: 'Daily Flat Iron / Curling Wand',
      womenWashFrequency: 'Once Weekly',
      chemicalHistory: ['Chemical Relaxer / Japanese Straightening'],
      elasticityScore: 2,
      porosity: 'High',
      density: 'Fine',
      scalpHealth: 'Flaking / Dry',
      currentLevel: 2,
      textureProfile: { curlPattern: 'Coily (4A to 4C)', damageLevel: DAMAGE_SEVERE, heatHistory: 'Heat styles daily' },
      rollerSetSwitch: true,
      // A soft lift on textured, previously colored hair: the rules ask for a test piece.
      colorPlanSwitch: true,
      colorTargetLevel: 7,
      colorZones: zones([
        { level: 4, condition: 'Dry', pastColor: 'Virgin (never colored)' },
        { level: 4, condition: COND_POROUS, pastColor: 'Previously colored' },
        { level: 4, condition: COND_DAMAGED, pastColor: 'Previously colored' },
      ]),
      applicationOrder: 'Mid-lengths and ends first, roots last',
    }),
  },
  {
    id: 'elena',
    name: 'Elena',
    title: 'Elena — box dye to blonde',
    summary: 'Dark box dye on the mid-lengths and ends. Wants to go from level 4 to a level 9 blonde.',
    gender: 'Women',
    serviceWords: ['balayage', 'highlight', 'lighten', 'blonde', 'color', 'gloss'],
    fill: (s) => ({
      ...s,
      transformationLevel: 4.5,
      currentLoves: ['Current length', 'Natural thickness'],
      selectedVibes: ['Polished', 'Bold & Edgy'],
      dealbreakers: ['No warm brassy tones'],
      customNotes: 'I used box dye for two years. I want to be a cool blonde for my wedding.',
      likedFeatures: ['Glossy Finish', 'Blended Roots'],
      dislikedFeatures: ['Ashy Grey'],
      inspirationFinish: FINISH_HEAT,
      stylingMinutes: 20,
      heatToolUsage: 'Blow Dryer 2-3x / week',
      womenWashFrequency: 'Every 2-3 Days',
      chemicalHistory: ['Box Dark Dye (6-12 months ago)'],
      elasticityScore: 3,
      porosity: 'Medium',
      density: 'Medium',
      scalpHealth: 'Healthy / Normal',
      currentLevel: 4,
      textureProfile: { curlPattern: 'Wavy (2A to 2C)', damageLevel: 'Mild (some dryness or split ends)', heatHistory: 'Heat styles weekly' },
      colorPlanSwitch: true,
      colorTargetLevel: 9,
      colorZones: zones([
        { level: 4, condition: 'Healthy', pastColor: 'Virgin (never colored)' },
        { level: 4, condition: 'Dry', pastColor: PAST_BOX_DYE },
        { level: 4, condition: COND_POROUS, pastColor: PAST_BOX_DYE },
      ]),
      applicationOrder: 'Mid-lengths and ends first, roots last',
    }),
  },
];

/** The three zones with sample answers (names come from the salon's list on step 06). */
function zones(list: Partial<ColorZone>[]): ColorZone[] {
  return emptyZones().map((z, i) => ({ ...z, ...list[i], zone: z.zone }));
}

function pickService(list: ServiceLite[], c: PracticeCase): ServiceLite | null {
  const shown = servicesFor(list, c.gender);
  for (const w of c.serviceWords) {
    const hit = shown.find((x) => x.name.toLowerCase().includes(w));
    if (hit) return hit;
  }
  return shown[0] ?? null;
}

/** A new practice consultation for this staff member with the sample answers filled in. */
export function practiceState(c: PracticeCase, opts: {
  stylist: { userId: number; fullName: string; salonId?: number | null; salonName?: string | null };
  services: ServiceLite[];
  student: boolean;
}): ConsultState {
  const base = startState({
    client: { fullName: `Sample: ${c.name}`, email: 'practice@practice.velamuse.app', phone: null },
    stylist: opts.stylist,
    service: pickService(opts.services, c),
    salonName: opts.stylist.salonName,
    gender: c.gender,
    student: opts.student,
  });
  return { ...c.fill(base), clientEmail: `practice+${base.caseId}@practice.velamuse.app`, practice: true };
}
