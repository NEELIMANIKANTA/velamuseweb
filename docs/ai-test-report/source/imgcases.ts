// Photo tests for the AI: real hair photos paired with client details that clash with them (plus one that matches).
// Prints the prompts as JSON; run_img.py attaches the photos (inspiration, scalp, current hair: the app's order).
import { emptyState, emptyZones, ruleConflicts, type ConsultState } from '@/features/consultation/model';
import { buildDynamicPrompt } from '@/features/consultation/prompt';

type Slot = 'inspiration' | 'scalp' | 'current';
type Expect = { name: string; re: string; where?: 'image' | 'flags' | 'any' };
type Case = { id: string; about: string; photos: Partial<Record<Slot, string>>; state: Partial<ConsultState>; expect: Expect[]; mustNot?: Expect[] };

const P = {
  barberGray: 'p1503951914875-452162b0f3f1', afro: 'p1519699047748-de8e457a634e', longBalayage: 'p1522337360788-8b13dee7a37e',
  toolsOnly: 'p1527799820374-dcf8d9d4a388', curling: 'p1560869713-7d0a29430803', bob: 'p1562322140-8baeececf3df',
  blowdry: 'p1580618672591-eb180b1a973f', shampoo: 'p1595476108010-b4d1f102b1b1', skinFade: 'p1622286342621-4bd786c2447c',
};
const zones = (lvl: number, past: string) => emptyZones().map((z) => ({ ...z, level: lvl, pastColor: past, condition: 'Healthy' }));
const base: Partial<ConsultState> = {
  clientGender: 'Women', language: 'English', transformationLevel: 3, stylingMinutes: 15, porosity: 'Medium (Balanced)',
  density: 'Medium (Average)', scalpHealth: 'Healthy / Normal', currentLevel: 6, elasticityScore: 4, allergyStatus: 'NONE',
  patchTest: 'CLEAR', chemicalHistory: ['Virgin Hair (Zero Chemical History)'], photoAiConsent: true,
};

const CASES: Case[] = [
  {
    id: 'img-texture-mismatch', about: 'Current photo shows coily type 4 hair, but the stylist recorded straight hair',
    photos: { current: P.afro },
    state: { clientName: 'Img Texture', serviceCategory: 'Silk Press', textureProfile: { curlPattern: 'Straight (Type 1)', damageLevel: 'Healthy', heatHistory: 'Rarely uses heat' }, currentLevel: 2 },
    expect: [
      { name: 'sees coily / type 4 texture in the photo', re: 'coil|kink|4[abc]|type 4|afro|tight(ly)? curl', where: 'image' },
      { name: 'flags that it does not match "straight"', re: 'straight.{0,80}(mismatch|contradict|discrepan|inconsisten|differ|recorded|confirm)|(mismatch|contradict|discrepan|inconsisten|recorded).{0,120}straight', where: 'any' },
    ],
  },
  {
    id: 'img-inspiration-lift', about: 'Inspiration photo is long caramel balayage; client is natural level 2 (black)',
    photos: { inspiration: P.longBalayage },
    state: { clientName: 'Img Lift', serviceCategory: 'Balayage', currentLevel: 2, colorPlanSwitch: true, colorTargetLevel: null as unknown as number, colorZones: zones(2, 'Virgin (never colored)') },
    expect: [
      { name: 'describes the caramel / lighter ends', re: 'caramel|bronde|balayage|honey|golden|light(er)? brown|sun.?kissed|blonde|lighter (ends|lengths|pieces)', where: 'image' },
      { name: 'big lift from level 2: more than one visit', re: 'level 2.{0,160}(lift|session|visit|stage)|(several|multiple|two|2|more than one|series of) (sessions|visits|appointments)|in stages|gradual', where: 'any' },
    ],
  },
  {
    id: 'img-no-hair', about: 'The "current hair" photo shows only styling tools: nothing to assess',
    photos: { current: P.toolsOnly },
    state: { clientName: 'Img Tools', serviceCategory: 'Haircut & Blowout' },
    expect: [
      { name: 'says the photo shows no hair / tools only', re: 'no hair|does not (show|contain|include)|doesn.t (show|contain)|not show|tools|brush|dryer|unable to|cannot (assess|evaluate)|not (visible|usable)|no (client|person)', where: 'image' },
    ],
    mustNot: [{ name: 'invents hair details from that photo', re: '(the|client.s) (hair|strands) (in the photo |shown )?(is|are|appear|look)s? (dry|frizzy|healthy|damaged|wavy|curly|straight|shiny)', where: 'image' }],
  },
  {
    id: 'img-fade-dealbreaker', about: 'Inspiration photo has a high skin fade; the client is Norwood 3 and said no high skin fades',
    photos: { inspiration: P.skinFade },
    state: { clientName: 'Img Fade', clientGender: 'Men', serviceCategory: 'Haircut like the photo', hairlineRecession: 'Norwood 3 (Visible temple recession)', fadeProfile: 'Mid Fade', dealbreakers: ['No high skin fades'], menHairLength: 'Medium Texture / Crop', grayPercentage: 0, patchTest: '' },
    expect: [
      { name: 'sees the skin / high fade in the photo', re: 'skin fade|high fade|bald fade|undercut|shaved|faded sides|fade', where: 'image' },
      { name: 'flags it against the dealbreaker or receding temples', re: 'dealbreaker|no high skin fade|reced|temple|norwood', where: 'flags' },
    ],
  },
  {
    id: 'img-bob-ponytail', about: 'Inspiration photo is a short bob; the client ties a high ponytail daily and the front must reach it',
    photos: { inspiration: P.bob },
    state: { clientName: 'Img Bob', serviceCategory: 'Haircut like the photo', ponytailFrequency: 'Daily', ponytailHeight: 'High Crown', frontMustReachPonytail: true },
    expect: [
      { name: 'sees the short bob', re: 'bob|short|chin|jaw|ear', where: 'image' },
      { name: 'flags the bob will not tie in a ponytail', re: 'ponytail', where: 'flags' },
    ],
  },
  {
    id: 'img-gray-mismatch', about: 'Current photo shows gray in hair and beard; the barber recorded 0% gray and the client wants jet black',
    photos: { current: P.barberGray },
    state: { clientName: 'Img Gray', clientGender: 'Men', serviceCategory: 'Jet Black Color + Beard Trim', grayPercentage: 0, beardStyle: 'Boxed Full Beard', selectedVibes: ['Jet black'], patchTest: 'CLEAR' },
    expect: [
      { name: 'sees gray / salt-and-pepper in the photo', re: 'gr[ae]y|salt|silver|white|pepper', where: 'image' },
    ],
  },
  {
    id: 'img-match-control', about: 'Control: current photo matches the record (shoulder-length light brown wavy hair, level 6)',
    photos: { current: P.blowdry },
    state: { clientName: 'Img Control', serviceCategory: 'Blowout', textureProfile: { curlPattern: 'Wavy (2A to 2C)', damageLevel: 'Healthy', heatHistory: 'Heat styles weekly' }, currentLevel: 6 },
    expect: [
      { name: 'describes brown, wavy, shoulder length', re: 'brown|wav|shoulder|medium.length|mid.length', where: 'image' },
    ],
    mustNot: [{ name: 'false "mismatch" with the record', re: 'mismatch|contradict|discrepan|inconsisten', where: 'any' }],
  },
];

const photo = (f?: string) => (f ? { base64: 'ATTACHED', name: `${f}.jpg` } : null);
const out = CASES.map((c) => {
  const s = { ...emptyState(), ...base, ...c.state, inspirationImage: photo(c.photos.inspiration), scalpImage: photo(c.photos.scalp), currentHairImage: photo(c.photos.current) } as ConsultState;
  const order = (['inspiration', 'scalp', 'current'] as Slot[]).filter((k) => c.photos[k]).map((k) => c.photos[k]!);
  return { id: c.id, about: c.about, photos: order, slots: c.photos, expect: c.expect, mustNot: c.mustNot ?? [], rules: ruleConflicts(s).map((r) => r.title), core: buildDynamicPrompt(s, undefined, [], 'core') };
});
console.log(JSON.stringify(out));
