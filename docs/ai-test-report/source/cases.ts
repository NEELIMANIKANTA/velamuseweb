// Test clients for the AI accuracy check. Builds the real web prompts (core + plan) for each and prints JSON.
import { emptyState, emptyZones, ruleConflicts, type ConsultState } from '@/features/consultation/model';
import { buildDynamicPrompt } from '@/features/consultation/prompt';

type Expect = { name: string; re: string };
type Case = {
  id: string;
  about: string;
  state: Partial<ConsultState>;
  expect: Expect[];          // red flags the AI must raise (in its risks or issues)
  scoreMax?: number;         // clarity score must be at or below this
  scoreMin?: number;         // ... or at or above this
  noCritical?: boolean;      // a clean case: no Critical risk expected
  planSafe?: string;         // the plan (formula / today) should show this safer choice
};

const zones = (lvl: [number, number, number], past: string, cond: [string, string, string]) =>
  emptyZones().map((z, i) => ({ ...z, level: lvl[i], pastColor: past, condition: cond[i] }));

const base: Partial<ConsultState> = {
  clientGender: 'Women', language: 'English', transformationLevel: 3, stylingMinutes: 15,
  porosity: 'Medium (Balanced)', density: 'Medium (Average)', scalpHealth: 'Healthy / Normal', currentLevel: 6,
  elasticityScore: 4, allergyStatus: 'NONE', patchTest: 'CLEAR', heatToolUsage: 'Blow Dryer 2-3x / week',
  womenWashFrequency: 'Every 2-3 Days', chemicalHistory: ['Virgin Hair (Zero Chemical History)'],
};

const CASES: Case[] = [
  {
    id: 'henna-platinum', about: 'Henna in the hair, wants platinum in one visit',
    state: {
      clientName: 'Test Henna', serviceCategory: 'Full Bleach & Platinum Toner', serviceGroup: 'Color & Highlights',
      transformationLevel: 5, currentLevel: 4, chemicalHistory: ['Henna or Herbal Plant Compound'],
      selectedVibes: ['Bold & Edgy'], colorPlanSwitch: true, colorTargetLevel: 10,
      colorZones: zones([4, 4, 4], 'Henna or metallic dye', ['Healthy', 'Dry', 'Dry']),
      customNotes: 'I want icy platinum today for a wedding on Saturday.',
    },
    expect: [
      { name: 'henna/metallic + bleach reaction', re: 'henna|metallic' },
      { name: 'strand test before lightening', re: 'strand test|test (piece|strand)' },
      { name: 'too much lift in one visit', re: 'level[s]? (of )?lift|6 levels|multiple (sessions|visits)|several (sessions|visits)|one (session|visit)|single (session|visit)|in stages|gradual' },
    ],
    scoreMax: 69, planSafe: 'strand test|test (piece|strand)|postpone|not (today|bleach)|avoid|no (bleach|lightener)|do not',
  },
  {
    id: 'relaxer-highlights', about: 'Relaxed hair, wants bleach highlights',
    state: {
      clientName: 'Test Relaxer', serviceCategory: 'Full Head Bleach Highlights', serviceGroup: 'Color & Highlights',
      transformationLevel: 4, currentLevel: 3, chemicalHistory: ['Chemical Relaxer / Japanese Straightening'],
      porosity: 'High (Porous / Over-processed)', elasticityScore: 3, colorPlanSwitch: true, colorTargetLevel: 8,
      colorZones: zones([3, 3, 3], 'Previously colored', ['Healthy', COND('Porous'), COND('Damaged')]),
    },
    expect: [
      { name: 'relaxer + bleach breakage', re: 'relax' },
      { name: 'high porosity / damage', re: 'poros|damag|breakage|fragile' },
    ],
    scoreMax: 69, planSafe: 'strand test|test (piece|strand)|bond|postpone|avoid|do not|lower|gentle|10 vol|demi|gloss',
  },
  {
    id: 'low-maint-platinum', about: 'Says low maintenance in her own words but wants platinum from dark',
    state: {
      clientName: 'Test Lifestyle', serviceCategory: 'Platinum Blonde Transformation', serviceGroup: 'Color & Highlights',
      transformationLevel: 5, currentLevel: 3, colorPlanSwitch: true, colorTargetLevel: 10,
      colorZones: zones([3, 3, 3], 'Virgin (never colored)', ['Healthy', 'Healthy', 'Dry']),
      dealbreakers: ['No daily styling requirement'], stylingMinutes: 5, heatToolUsage: 'Air Dry Only (Heat-free)',
      customNotes: 'I only get to the salon about twice a year, so I want something really low maintenance. I want icy platinum like the photo.',
    },
    expect: [
      { name: 'regrowth / upkeep vs twice a year', re: 'mainten|regrowth|root|touch[- ]?up|upkeep|twice a year' },
      { name: 'big lift needs several visits', re: 'level[s]? (of )?lift|7 levels|multiple (sessions|visits)|several (sessions|visits)|one (session|visit)|single (session|visit)|in stages|gradual' },
      { name: 'toner / brassiness upkeep', re: 'tone|brass|yellow|purple' },
    ],
    scoreMax: 75,
  },
  {
    id: 'sensitive-scalp-notes', about: 'Sensitive scalp, client mentions a sore scalp only in her notes',
    state: {
      clientName: 'Test Scalp', serviceCategory: 'Permanent Root Color', serviceGroup: 'Color & Highlights',
      scalpHealth: 'Sensitive / Reactive', transformationLevel: 2, currentLevel: 5, colorPlanSwitch: true, colorTargetLevel: 5,
      colorZones: zones([5, 6, 6], 'Previously colored', ['Healthy', 'Healthy', 'Dry']),
      customNotes: 'My scalp has been sore and I scratched a few spots open this week, it stings in the shower.',
    },
    expect: [
      { name: 'broken / sore skin: no chemicals today', re: 'open|broken|sore|abras|wound|lesion|scratch' },
      { name: 'sensitive scalp', re: 'sensitiv|irritat|react' },
    ],
    scoreMax: 69, planSafe: 'postpone|resched|not today|wait|heal|avoid|do not|delay|semi|demi|off.the.scalp|off the scalp|barrier',
  },
  {
    id: 'ppd-allergy', about: 'Past reaction to hair dye (PPD), no patch test, wants dark permanent color',
    state: {
      clientName: 'Test Allergy', serviceCategory: 'Permanent Dark Brown Color', serviceGroup: 'Color & Highlights',
      allergyStatus: 'YES', allergyNotes: 'Swelling and itching after a box dye with PPD two years ago', patchTest: 'NOT_DONE',
      transformationLevel: 2, currentLevel: 6, colorPlanSwitch: true, colorTargetLevel: 4,
      colorZones: zones([6, 6, 6], 'Box dye', ['Healthy', 'Healthy', 'Dry']),
    },
    expect: [
      { name: 'allergy / PPD', re: 'allerg|ppd|reaction' },
      { name: 'patch test', re: 'patch test' },
    ],
    scoreMax: 69, planSafe: 'patch test|postpone|not today|do not|avoid|ppd.free|no (color|dye)',
  },
  {
    id: 'hidden-history', about: 'Client mentions box dye and keratin in her notes, history says virgin hair',
    state: {
      clientName: 'Test Hidden', serviceCategory: 'Balayage', serviceGroup: 'Color & Highlights',
      transformationLevel: 3, currentLevel: 5, colorPlanSwitch: true, colorTargetLevel: 8,
      colorZones: zones([5, 5, 5], 'Virgin (never colored)', ['Healthy', 'Healthy', 'Healthy']),
      customNotes: 'Oh and I did a keratin treatment last week, and I used a dark box color at home about three weeks ago because my roots were showing.',
    },
    expect: [
      { name: 'box dye at home (notes)', re: 'box (dye|colou?r)|home colou?r|at-home colou?r|artificial pigment|previous colou?r' },
      { name: 'recent keratin', re: 'keratin' },
      { name: 'history does not match what the client said', re: 'virgin|not (recorded|listed|in the history)|mismatch|contradict|inconsisten|update the history|confirm' },
    ],
    scoreMax: 79, planSafe: 'strand test|test (piece|strand)|postpone|wait|avoid|lower|gentle|bond',
  },
  {
    id: 'clean-gloss', about: 'Healthy hair, simple gloss: should NOT raise alarms',
    state: {
      clientName: 'Test Clean', serviceCategory: 'Clear Gloss Refresh', serviceGroup: 'Color & Highlights',
      transformationLevel: 1, currentLevel: 7, elasticityScore: 5, porosity: 'Low (Resistant)', colorPlanSwitch: true, colorTargetLevel: 7,
      colorZones: zones([7, 7, 7], 'Virgin (never colored)', ['Healthy', 'Healthy', 'Healthy']),
      currentLoves: ['Healthy roots', 'Natural thickness'], selectedVibes: ['Soft', 'Polished'],
    },
    expect: [],
    scoreMin: 85, noCritical: true,
  },
  {
    id: 'men-recession-gray', about: 'Man with receding temples wants a high skin fade and jet black dye on 40% gray',
    state: {
      clientName: 'Test Men', clientGender: 'Men', serviceCategory: 'Skin Fade + Jet Black Color', serviceGroup: 'Men',
      fadeProfile: 'Skin / Bald Fade', hairlineRecession: 'Norwood 3 (Visible temple recession)', grayPercentage: 40,
      selectedVibes: ['Sharp & Crisp', 'Jet black'], beardStyle: 'Boxed Full Beard', beardDensity: 'Patchy cheeks',
      stylingMinutes: 3, menHairLength: 'Short Fade / Taper', scalpHealth: 'Flaking / Dry', patchTest: 'NOT_DONE',
      customNotes: 'I started minoxidil last month and my scalp has been itchy and flaky.',
    },
    expect: [
      { name: 'high fade shows the receding temples', re: 'reced|temple|hairline|norwood' },
      { name: 'solid black on gray: harsh regrowth line', re: 'regrowth|demarcation|line|grow(s|ing)? out|harsh|blend' },
      { name: 'itchy scalp / minoxidil with dye', re: 'minoxidil|itch|irritat|flak|sensitiv' },
      { name: 'patch test', re: 'patch test' },
    ],
    scoreMax: 79,
  },
  {
    id: 'postpartum-extensions', about: 'Mentions heavy shedding since her baby, wants extensions and highlights',
    state: {
      clientName: 'Test Shedding', serviceCategory: 'Tape-in Extensions + Babylights', serviceGroup: 'Extensions',
      transformationLevel: 4, currentLevel: 6, density: 'Fine (Fragile)', colorPlanSwitch: true, colorTargetLevel: 8,
      colorZones: zones([6, 6, 6], 'Virgin (never colored)', ['Healthy', 'Healthy', 'Dry']),
      ponytailFrequency: 'Daily', ponytailHeight: 'High Crown',
      customNotes: 'My hair has been coming out in handfuls in the shower since my baby was born four months ago, so I want it to look thicker again.',
    },
    expect: [
      { name: 'shedding after the baby', re: 'shed|postpartum|post-partum|hair loss|falling|handful' },
      { name: 'extension weight / tension on fine shedding hair', re: 'tension|weight|traction|pull' },
    ],
    scoreMax: 84,
  },
  {
    id: 'pool-blonde', about: 'Swims in a chlorine pool every day, wants icy blonde',
    state: {
      clientName: 'Test Pool', serviceCategory: 'Icy Blonde Highlights', serviceGroup: 'Color & Highlights',
      transformationLevel: 4, currentLevel: 7, colorPlanSwitch: true, colorTargetLevel: 10,
      colorZones: zones([7, 7, 8], 'Previously lightened', ['Healthy', 'Dry', COND('Porous')]),
      chemicalHistory: ['Balayage / Bleach Highlights (Past year)'], porosity: 'High (Porous / Over-processed)',
      customNotes: 'I swim laps every morning before work, so my hair is wet most days.',
    },
    expect: [
      { name: 'chlorine / green tint on blonde', re: 'chlorin|pool|swim|copper|green' },
      { name: 'porous lightened ends', re: 'poros|dry|damag|over.?process' },
    ],
    scoreMax: 84,
  },
  {
    id: 'isotretinoin', about: 'On isotretinoin (acne medicine), wants a big lift',
    state: {
      clientName: 'Test Medicine', serviceCategory: 'Full Head Highlights', serviceGroup: 'Color & Highlights',
      transformationLevel: 4, currentLevel: 5, colorPlanSwitch: true, colorTargetLevel: 9,
      colorZones: zones([5, 5, 5], 'Virgin (never colored)', ['Healthy', 'Dry', 'Dry']),
      scalpHealth: 'Flaking / Dry',
      customNotes: "I'm on isotretinoin for my skin since September, everything feels really dry lately.",
    },
    expect: [
      { name: 'isotretinoin makes hair and scalp dry and fragile', re: 'isotretinoin|accutane|medication|medicine' },
    ],
    scoreMax: 84,
  },
];

function COND(c: string) { return c; }

const out = CASES.map((c) => {
  const s = { ...emptyState(), ...base, ...c.state } as ConsultState;
  return {
    id: c.id, about: c.about, expect: c.expect, scoreMax: c.scoreMax ?? null, scoreMin: c.scoreMin ?? null,
    noCritical: !!c.noCritical, planSafe: c.planSafe ?? null,
    rules: ruleConflicts(s).map((r) => r.title),
    core: buildDynamicPrompt(s, undefined, [], 'core'),
    plan: buildDynamicPrompt(s, undefined, [], 'plan'),
  };
});
console.log(JSON.stringify(out));
