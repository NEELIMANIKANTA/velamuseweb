// Port of lib/data/models/consultation_state.dart: the live state of the 10-step consultation
// flow, the record payload the server stores (toCaseRecord) and the offline fallback rules.

export type Gender = 'Women' | 'Men' | 'Unisex';

export interface Conflict {
  title: string;
  severity: string; // 'Critical' | 'Warning' | 'Notice'
  desc: string;
  action: string;
}

export interface Buckets {
  serviceToday: string;
  targetShape: string;
  maintenance: string;
  atHomeRoutine: string;
  roadmap: string;
  investment: string;
}

export const BUCKET_KEYS: (keyof Buckets)[] = ['serviceToday', 'targetShape', 'maintenance', 'atHomeRoutine', 'roadmap', 'investment'];

/** Titles of the six summary cards (step 08). */
export const BUCKET_TITLES: Record<keyof Buckets, string> = {
  serviceToday: 'Agreed service today',
  targetShape: 'Target shape & framing',
  maintenance: 'Maintenance commitment',
  atHomeRoutine: 'At-home daily routine',
  roadmap: 'Multi-session roadmap',
  investment: 'Investment & chair time',
};

/** Who wrote the step 07 analysis: the AI, the AI then changed by staff, or staff by hand. */
export type AnalysisSource = 'AI' | 'AI_EDITED' | 'MANUAL';

export const SEVERITIES = ['Critical', 'Warning', 'Notice'] as const;

/** A consultation record as the server stores and returns it (ConsultationCase.toJson + server facts). */
export interface CaseRecord {
  id: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  clientGender?: string;
  imageAnalysisNotes?: string | null;
  clientSummary?: string | null;
  stylistConclusion?: string | null;
  assignedChairNumber?: number | null;
  salonId?: number | null;
  salonName?: string;
  stylistId?: number | null;
  stylistName?: string;
  service?: string;
  servicePrice?: number;
  durationMinutes?: number;
  clarityScore?: number;
  clientConfidence?: number;
  proConfidence?: number;
  date?: string;
  time?: string;
  notes?: string;
  agreedFormula?: string;
  conflicts?: Conflict[];
  summary?: Buckets | null;
  prescribedProducts?: string[];
  issuesPresent?: string[];
  whatToDoToday?: string | null;
  foodAndDietSuggestions?: string[];
  treatmentSuggestions?: string[];
  maintenanceCycle?: string | null;
  analysisSource?: AnalysisSource | null;
  status?: string;
  // read-only facts from the server
  locked?: boolean;
  signedAt?: string | null;
  signedByName?: string | null;
  clientSignerName?: string | null;
  contentHash?: string | null;
  supervisionStatus?: string | null;
  supervisorName?: string | null;
  supervisorEdited?: string[];
}

export interface Photo {
  base64: string; // JPEG, no data: prefix (what the AI endpoint expects)
  name: string;
}

export interface ChairStation {
  chairNumber: number;
  stylistName: string;
  stylistId?: number | null;
  clientName: string;
  clientEmail: string;
  service: string;
  servicePrice: number;
  estimatedDurationMinutes: number;
  stage: string;
  alert: string;
  minutesElapsed: number;
  hasConflict: boolean;
  isChairActive: boolean;
  startTime?: string | null; // local ISO (no zone), like the mobile app writes it
}

export interface ConsultState {
  caseId: string;
  consultationDate: string; // ISO
  salonId: number | null;
  salonName: string;
  stylistId: number | null;
  assignedStylist: string;

  // 01
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientGender: Gender;
  selectedServiceId: number | null;
  serviceCategory: string;
  servicePrice: number;
  estimatedDurationMinutes: number;
  language: string;

  // 02
  transformationLevel: number;
  currentLoves: string[];
  selectedVibes: string[];
  dealbreakers: string[];
  customNotes: string;
  menHairLength: string;
  fadeProfile: string;
  beardStyle: string;
  hairlineRecession: string;
  beardDensity: string;
  groomingProduct: string;
  grayPercentage: number;

  // 03
  likedFeatures: string[];
  dislikedFeatures: string[];
  inspirationImage: Photo | null;
  scalpImage: Photo | null;
  currentHairImage: Photo | null;
  aiImageAnalysisSummary: string | null;
  photoAiConsent: boolean | null;

  // student supervision
  performedByStudent: boolean;
  supervisionStatus: string | null;
  supervisorName: string | null;
  supervisionNote: string | null;
  supervisorEdited: string[];

  // 04
  stylingMinutes: number;
  ponytailFrequency: string;
  ponytailHeight: string;
  frontMustReachPonytail: boolean;
  heatToolUsage: string;
  womenWashFrequency: string;
  workoutSweatFrequency: string;
  capHelmetUsage: string;
  menWashFrequency: string;

  // 05
  chemicalHistory: string[];

  // 06
  elasticityScore: number;
  porosity: string;
  density: string;
  scalpHealth: string;
  currentLevel: number;
  stylistFormulaNotes: string;

  // 07
  isAiEvaluating: boolean;
  hasAiEvaluated: boolean;
  isAiKeyMissing: boolean;
  aiError: string | null;
  aiClarityScore: number;
  aiConflicts: Conflict[];
  isOverriddenByStylist: boolean;
  stylistOverrideReason: string;
  aiIssuesPresent: string[];
  aiWhatToDoToday: string;
  aiDietSuggestions: string[];
  aiTreatmentSuggestions: string[];
  aiClientSummary: string;
  stylistConclusion: string;
  isIssuesEditedByStylist: boolean;
  isWhatToDoEditedByStylist: boolean;
  isDietEditedByStylist: boolean;
  isTreatmentEditedByStylist: boolean;
  /** Set once there is an analysis: 'AI', 'AI_EDITED' or 'MANUAL'. */
  analysisSource: AnalysisSource | null;

  // 08
  agreedFormula: string;
  bucketSummary: Buckets | null;
  prescribedProducts: string[];
  maintenanceCycle: string;

  // 09
  clientConfidence: number;
  stylistConfidence: number;
  termsAccepted: boolean;
  isSignedAndLocked: boolean;
  signedAt: string | null;
  esignConsentAccepted: boolean;
  clientSignerName: string;
  signatureHash: string | null;

  // 10
  assignedChairNumber: number;
  isChairActive: boolean;
  isChairPaused: boolean;
  chairStartTime: number | null; // epoch ms
  chairEndTime: number | null;
  actualChairMinutesElapsed: number;
  actualChairSecondsElapsed: number;

  /** The payload as signed (or as stored on the server): later saves only change the fields allowed after signing. */
  signedRecord: CaseRecord | null;
  updatedAt: number;
}

export function newCaseId(): string {
  return 'VM-' + String(Date.now()).substring(7);
}

export function emptyState(): ConsultState {
  return {
    caseId: newCaseId(),
    consultationDate: new Date().toISOString(),
    salonId: null,
    salonName: 'Vela Flagship Atelier',
    stylistId: null,
    assignedStylist: 'Master Stylist',
    clientName: '',
    clientEmail: '',
    clientPhone: '',
    clientGender: 'Women',
    selectedServiceId: null,
    serviceCategory: 'Cut & Color Transformation',
    servicePrice: 120,
    estimatedDurationMinutes: 90,
    language: 'English',
    transformationLevel: 3,
    currentLoves: [],
    selectedVibes: [],
    dealbreakers: [],
    customNotes: '',
    menHairLength: '',
    fadeProfile: '',
    beardStyle: '',
    hairlineRecession: '',
    beardDensity: '',
    groomingProduct: '',
    grayPercentage: 0,
    likedFeatures: [],
    dislikedFeatures: [],
    inspirationImage: null,
    scalpImage: null,
    currentHairImage: null,
    aiImageAnalysisSummary: null,
    photoAiConsent: null,
    performedByStudent: false,
    supervisionStatus: null,
    supervisorName: null,
    supervisionNote: null,
    supervisorEdited: [],
    stylingMinutes: 15,
    ponytailFrequency: '',
    ponytailHeight: '',
    frontMustReachPonytail: false,
    heatToolUsage: '',
    womenWashFrequency: '',
    workoutSweatFrequency: '',
    capHelmetUsage: '',
    menWashFrequency: '',
    chemicalHistory: [],
    elasticityScore: 3,
    porosity: '',
    density: '',
    scalpHealth: '',
    currentLevel: 5,
    stylistFormulaNotes: '',
    isAiEvaluating: false,
    hasAiEvaluated: false,
    isAiKeyMissing: false,
    aiError: null,
    aiClarityScore: 90,
    aiConflicts: [],
    isOverriddenByStylist: false,
    stylistOverrideReason: '',
    aiIssuesPresent: [],
    aiWhatToDoToday: '',
    aiDietSuggestions: [],
    aiTreatmentSuggestions: [],
    aiClientSummary: '',
    stylistConclusion: '',
    isIssuesEditedByStylist: false,
    isWhatToDoEditedByStylist: false,
    isDietEditedByStylist: false,
    isTreatmentEditedByStylist: false,
    analysisSource: null,
    agreedFormula: '',
    bucketSummary: null,
    prescribedProducts: [],
    maintenanceCycle: '',
    clientConfidence: 5,
    stylistConfidence: 5,
    termsAccepted: false,
    isSignedAndLocked: false,
    signedAt: null,
    esignConsentAccepted: false,
    clientSignerName: '',
    signatureHash: null,
    assignedChairNumber: 1,
    isChairActive: false,
    isChairPaused: false,
    chairStartTime: null,
    chairEndTime: null,
    actualChairMinutesElapsed: 0,
    actualChairSecondsElapsed: 0,
    signedRecord: null,
    updatedAt: Date.now(),
  };
}

export interface ServiceLite {
  id: number;
  name: string;
  price: number;
  discountPrice?: number | null;
  durationMinutes: number;
  targetAudience?: string;
  description?: string;
}

export const effectivePrice = (s: ServiceLite) => s.discountPrice ?? s.price;

/** ConsultationState.fromModels + setGender + performedByStudent, as the walk-in intake does. */
export function startState(opts: {
  client: { fullName: string; email: string; phone?: string | null };
  stylist: { userId: number; fullName: string; salonId?: number | null; salonName?: string | null };
  service: ServiceLite | null;
  salonName?: string | null;
  gender: Gender;
  student: boolean;
}): ConsultState {
  const { client, stylist, service, gender } = opts;
  // fromModels: without an explicit gender the service audience decides; the intake then applies its choice.
  const g: Gender = service?.targetAudience === 'Men' ? 'Men' : 'Women';
  let s: ConsultState = {
    ...emptyState(),
    clientName: client.fullName,
    clientEmail: client.email,
    clientPhone: client.phone ?? '',
    clientGender: g,
    salonId: stylist.salonId ?? null,
    salonName: opts.salonName ?? stylist.salonName ?? 'Vela Flagship Atelier',
    stylistId: stylist.userId,
    assignedStylist: stylist.fullName,
    selectedServiceId: service?.id ?? null,
    serviceCategory: service?.name ?? (g === 'Men' ? 'Precision Haircut & Beard Sculpt' : 'Cut & Color Transformation'),
    servicePrice: service ? effectivePrice(service) : g === 'Men' ? 55 : 120,
    estimatedDurationMinutes: service?.durationMinutes ?? (g === 'Men' ? 45 : 90),
    stylingMinutes: g === 'Men' ? 5 : 15,
    customNotes: '',
  };
  s = setGender(s, gender);
  s.performedByStudent = opts.student;
  return s;
}

export function setGender(s: ConsultState, gender: Gender): ConsultState {
  const n = { ...s, clientGender: gender };
  if (gender === 'Men') {
    n.stylingMinutes = 5;
    if (n.serviceCategory === 'Cut & Color Transformation') {
      n.serviceCategory = 'Precision Haircut & Beard Sculpt';
      n.servicePrice = 55;
      n.estimatedDurationMinutes = 45;
    }
  } else {
    n.stylingMinutes = 15;
  }
  return n;
}

export const isMen = (s: ConsultState) => s.clientGender === 'Men';

export function audienceMatches(svc: ServiceLite, gender: Gender): boolean {
  if (gender === 'Unisex') return true;
  const aud = (svc.targetAudience ?? '').toLowerCase();
  return aud === 'unisex' || aud === 'all' || aud === gender.toLowerCase();
}

export function servicesFor(list: ServiceLite[], gender: Gender): ServiceLite[] {
  const f = list.filter((s) => audienceMatches(s, gender));
  return f.length ? f : list;
}

// ------------------------------------------------------------------ names

export function displayClientName(name: string, phone?: string | null): string {
  const n = (name ?? '').trim();
  const p = (phone ?? '').trim();
  if (n && n.toLowerCase() !== 'walk-in guest') return n;
  if (p) return p;
  return n || 'Walk-in Guest';
}

export function isWalkInGuest(s: ConsultState): boolean {
  const email = s.clientEmail.trim().toLowerCase();
  return !email || email.includes('@vela.salon') || email.startsWith('guest_') || s.clientName.toLowerCase() === 'walk-in guest' || !s.clientName;
}

export function displayClientSubtitle(s: ConsultState): string {
  const name = s.clientName.trim();
  const phone = s.clientPhone.trim();
  const email = s.clientEmail.trim();
  const phoneUsedAsName = (!name || name.toLowerCase() === 'walk-in guest') && !!phone;
  if (!phoneUsedAsName && phone) return phone;
  if (!isWalkInGuest(s) && email) return email;
  return 'Walk-in Guest • Consultation Intake';
}

// ------------------------------------------------------------------ photos

export const hasPhoto = (p: Photo | null) => !!p && !!p.base64;
export const hasUploadedImages = (s: ConsultState) => hasPhoto(s.inspirationImage) || hasPhoto(s.scalpImage) || hasPhoto(s.currentHairImage);
export const uploadedImageCount = (s: ConsultState) =>
  (hasPhoto(s.inspirationImage) ? 1 : 0) + (hasPhoto(s.scalpImage) ? 1 : 0) + (hasPhoto(s.currentHairImage) ? 1 : 0);
/** Photos are only analyzed (and mentioned to the AI) when uploaded AND the client agreed. */
export const photosSharedWithAi = (s: ConsultState) => hasUploadedImages(s) && s.photoAiConsent === true;

export const needsSupervisorApproval = (s: ConsultState) => s.performedByStudent && s.supervisionStatus !== 'APPROVED';

// ------------------------------------------------------------------ fallback engine

const lc = (x: string) => x.toLowerCase();

/** There are step 07 results (from the AI or written by hand). */
export const hasResults = (s: ConsultState) => s.hasAiEvaluated || s.analysisSource === 'MANUAL';
/** Staff wrote or changed the analysis: show their lists as they are, even when empty. */
const handWritten = (s: ConsultState) => s.analysisSource === 'MANUAL' || s.analysisSource === 'AI_EDITED';

export function clarityScore(s: ConsultState): number {
  if (hasResults(s)) return s.aiClarityScore;
  let score = 95;
  if (isMen(s)) {
    if (s.hairlineRecession.includes('Norwood 3') && s.fadeProfile.includes('High Fade')) score -= 15;
    if (s.grayPercentage >= 35 && s.selectedVibes.some((v) => lc(v).includes('black') || lc(v).includes('dark'))) score -= 12;
    if (s.beardDensity.includes('Patchy') && s.beardStyle.includes('Full')) score -= 10;
    if (s.stylingMinutes <= 3 && s.fadeProfile.includes('Scissor Classic')) score -= 8;
  } else {
    if (s.chemicalHistory.some((h) => lc(h).includes('box dark dye') || lc(h).includes('henna'))) score -= 18;
    if (s.elasticityScore < 3) score -= 15;
    if (s.frontMustReachPonytail && (s.selectedVibes.includes('Short Bangs') || s.selectedVibes.includes('Bold & Edgy'))) score -= 10;
    if (lc(s.porosity) === 'high' && s.transformationLevel >= 4) score -= 8;
  }
  return Math.min(100, Math.max(35, score));
}

export function detectedConflicts(s: ConsultState): Conflict[] {
  return hasResults(s) ? s.aiConflicts : ruleConflicts(s);
}

/** The built-in safety rules (they read the answers from steps 02-06). */
export function ruleConflicts(s: ConsultState): Conflict[] {
  const list: Conflict[] = [];
  if (isMen(s)) {
    if (s.hairlineRecession.includes('Norwood 3') && s.fadeProfile.includes('High Fade')) {
      list.push({
        title: 'High Fade vs Receding Temples Contrast',
        severity: 'Warning',
        desc: 'High skin fade removes parietal ridge bulk and exaggerates temporal recession.',
        action: 'Switch to a Mid or Low Taper to preserve natural density and frame the forehead.',
      });
    }
    if (s.grayPercentage >= 30 && s.selectedVibes.some((v) => lc(v).includes('black') || lc(v).includes('dark'))) {
      list.push({
        title: 'Harsh Demarcation vs Salt-and-Pepper Roots',
        severity: 'Warning',
        desc: 'Permanent single-process dark color creates a stark horizontal regrowth line in 10-14 days.',
        action: 'Apply a 5-minute demi-permanent Gray Blending Foam for a natural pepper gradient.',
      });
    }
    if (s.beardDensity.includes('Patchy') && s.beardStyle.includes('Full')) {
      list.push({
        title: 'Cheek Density vs Full Beard Profile',
        severity: 'Notice',
        desc: 'Sparse upper cheek hair will look uneven if shaped into a high-perimeter full beard.',
        action: 'Lower the cheekline contour and blend with a 1.5 guard sideburn taper.',
      });
    }
    if (s.stylingMinutes <= 3 && (s.fadeProfile.includes('Scissor Classic') || s.selectedVibes.includes('Pompadour'))) {
      list.push({
        title: 'Lifestyle Routine vs High-Maintenance Volume',
        severity: 'Notice',
        desc: 'Classic blow-dry styles require 8-10 minutes with a round brush.',
        action: 'Cut a textured quiff or crop that can be finger-styled with matte clay in 2 minutes.',
      });
    }
  } else {
    if (s.chemicalHistory.some((h) => lc(h).includes('box dark dye'))) {
      list.push({
        title: 'Chemical Banding & Lift Resistance',
        severity: 'Critical',
        desc: 'Prior box dye contains metallic pigments. Lifting to high blonde in 1 session causes uneven banding and breakage.',
        action: 'Recommend 2-stage transition lift with gentle developer and bond-building additive.',
      });
    }
    if (s.chemicalHistory.some((h) => lc(h).includes('henna'))) {
      list.push({
        title: 'Henna Mineral Deposition Risk',
        severity: 'Critical',
        desc: 'Henna contains metallic salts that cause rapid exothermic heating and hair melting when contact with bleach occurs.',
        action: 'Mandatory strand test required. Lift with non-ammonia lightener or avoid bleach.',
      });
    }
    if (s.elasticityScore <= 2) {
      list.push({
        title: 'Severely Depleted Tensile Elasticity',
        severity: 'Critical',
        desc: `Strand snapped immediately under tension test (Elasticity Level ${s.elasticityScore}/5). Cuticle cortex is compromised.`,
        action: 'Perform bond-reconstruction service before any chemical lightening.',
      });
    }
    if (s.frontMustReachPonytail && s.ponytailHeight) {
      list.push({
        title: 'Lifestyle Ponytail Reach Constraint',
        severity: 'Warning',
        desc: `Client exercises with ${s.ponytailHeight} ponytail daily. Shorter cheekbone layers will fall out and cause frustration.`,
        action: 'Anchor face-framing layers at chin-length to ensure 100% hair-tie reach.',
      });
    }
    if (lc(s.porosity) === 'high' && s.transformationLevel >= 4) {
      list.push({
        title: 'High Porosity Fast Absorption',
        severity: 'Warning',
        desc: 'Open cuticle scales absorb developer unpredictably, risking over-processing.',
        action: 'Pre-treat with porosity equalizer and use demi-permanent toner.',
      });
    }
  }
  return list;
}

export function effectiveIssuesPresent(s: ConsultState): string[] {
  if (s.aiIssuesPresent.length || handWritten(s)) return s.aiIssuesPresent;
  const list: string[] = [];
  if (isMen(s)) {
    if (s.hairlineRecession && s.hairlineRecession.includes('Norwood')) list.push(`Hairline & Temple Recession (${s.hairlineRecession})`);
    if (s.workoutSweatFrequency.includes('Daily')) list.push('Daily workout scalp sweat & sebum accumulation');
    if (s.capHelmetUsage.includes('Daily')) list.push('Helmet/Cap friction around crown and parietal ridge');
    if (s.scalpHealth && !s.scalpHealth.includes('Healthy')) list.push(`Scalp barrier condition: ${s.scalpHealth}`);
    if (!list.length) list.push('Active follicle strain & environmental exposure');
  } else {
    if (s.elasticityScore <= 2) list.push(`Depleted tensile elasticity (Level ${s.elasticityScore}/5 snaps under tension)`);
    if (s.chemicalHistory.length) list.push(`Prior chemical processing: ${s.chemicalHistory.join(', ')}`);
    if (lc(s.porosity) === 'high') list.push('Elevated cuticle porosity (rapid chemical absorption risk)');
    if (s.scalpHealth && !s.scalpHealth.includes('Healthy')) list.push(`Scalp barrier condition: ${s.scalpHealth}`);
    if (s.heatToolUsage.includes('Daily')) list.push('Thermal cuticle dehydration from daily hot tools');
    if (!list.length) list.push('Mild surface cuticle dehydration & styling fatigue');
  }
  return list;
}

export function effectiveWhatToDoToday(s: ConsultState): string {
  if (s.aiWhatToDoToday || handWritten(s)) return s.aiWhatToDoToday;
  if (isMen(s)) {
    const style = s.fadeProfile || 'custom barber fade';
    const product = s.groomingProduct || 'matte clay';
    return `Perform precision cut tailored to ${style}, sculpting density and hairline contours, finishing with a soothing scalp refresh and ${product}.`;
  }
  if (s.agreedFormula) return s.agreedFormula;
  return 'Perform salon chair service using bond-preserving developer, targeted cuticle moisture prep, and face-framing calibrated to client lifestyle.';
}

export function effectiveClientSummary(s: ConsultState): string {
  return s.stylistConclusion || baseClientSummary(s);
}

/** The client summary without the stylist's own conclusion. */
export function baseClientSummary(s: ConsultState): string {
  if (s.aiClientSummary) return s.aiClientSummary;
  if (s.aiWhatToDoToday) return s.aiWhatToDoToday;
  if (isMen(s)) {
    const style = s.fadeProfile || 'tailored cut';
    return `Today we are crafting a clean, low-maintenance ${style} with balanced crown density, paired with a strengthening scalp routine to protect follicle longevity.`;
  }
  return `Today we are executing your personalized ${s.serviceCategory} with bond protection to maintain healthy strand elasticity, paired with an easy home-care routine.`;
}

export function effectiveDietSuggestions(s: ConsultState): string[] {
  if (s.aiDietSuggestions.length || handWritten(s)) return s.aiDietSuggestions;
  return isMen(s)
    ? [
        'Pumpkin seeds, oysters & lean meat (Zinc & Iron to support follicle anchoring & DHT balance)',
        'Eggs, salmon & legumes (Biotin & Keratin-synthesizing amino acids)',
        'Omega-3 fatty acids (flaxseeds, walnuts) to soothe scalp sweat inflammation',
        'Hydration: Minimum 2.5L water daily to maintain follicle cellular health',
      ]
    : [
        'Eggs, salmon, berries & Greek yogurt (Protein & Biotin for cortex tensile rebuild)',
        'Spinach, lentils & pumpkin seeds (Iron & Zinc to oxygenate hair roots)',
        'Avocados, walnuts & chia seeds (Omega-3 fatty acids for lipid envelope barrier)',
        'Citrus fruits & bell peppers (Vitamin C for collagen synthesis and iron absorption)',
      ];
}

export function effectiveTreatmentSuggestions(s: ConsultState): string[] {
  if (s.aiTreatmentSuggestions.length || handWritten(s)) return s.aiTreatmentSuggestions;
  return isMen(s)
    ? [
        'Clarifying tea tree scalp wash 2x/week to clear sweat & cap friction buildup',
        'Topical rosemary & caffeine scalp serum before bed to energize root circulation',
        'Water-soluble styling clay to prevent pore clogging along hairline',
      ]
    : [
        'Acidic bonding repair mask (pH 4.5–5.5) weekly for 10 minutes to seal cuticle',
        'Thermal defense spray (up to 450°F) before any blow dry or iron heat tools',
        'Scalp hydrating balancing serum 2-3x weekly on clean, towel-dried roots',
        'Silk or satin pillowcase to minimize mechanical friction and split ends',
      ];
}

export const defaultFormula = (s: ConsultState) => (isMen(s) ? 'Precision Fade with Matte Texture Finish' : 'Custom Dimensional Lift + Bond Protector');
export const defaultProducts = (s: ConsultState) =>
  isMen(s) ? ['Matte Texture Clay', 'Sulfate-Free Beard & Scalp Wash'] : ['Bond Building Treatment', 'Color Protect Shampoo'];
export const defaultMaintenance = (s: ConsultState) => (isMen(s) ? 'Barber visit every 2–3 weeks' : 'Salon visit every 8–10 weeks');

/** The six summary cards when none were written (what step 08 shows). */
export function fallbackBuckets(s: ConsultState): Buckets {
  const men = isMen(s);
  return {
    serviceToday: s.serviceCategory,
    targetShape: men ? [s.fadeProfile, s.beardStyle].filter(Boolean).join(' with ') || 'Personalized Cut & Beard Shape'
      : s.frontMustReachPonytail && s.ponytailHeight ? `Preserves ${s.ponytailHeight} Reach` : 'Personalized Cut & Styling Shape',
    maintenance: men ? 'Barber touchup every 2–3 weeks' : s.maintenanceCycle,
    atHomeRoutine: men ? `${s.stylingMinutes}-minute style${s.groomingProduct ? ` with ${s.groomingProduct}` : ''}` : `${s.stylingMinutes}-minute daily morning routine`,
    roadmap: s.chemicalHistory.some((h) => h.toLowerCase().includes('box dark dye')) ? 'Phase 1: Safe Transition Tone • Phase 2: Target Tone' : 'Primary Service Session + Maintenance Schedule',
    investment: `${(s.estimatedDurationMinutes / 60).toFixed(1)} Hours • $${s.servicePrice.toFixed(0)}`,
  };
}

/** Every step 07 result, as staff edit it by hand. */
export interface ManualAnalysis {
  clarityScore: number;
  conflicts: Conflict[];
  agreedFormula: string;
  prescribedProducts: string[];
  clientSummary: string;
  buckets: Buckets;
  issuesPresent: string[];
  whatToDoToday: string;
  treatmentSuggestions: string[];
  dietSuggestions: string[];
  maintenanceCycle: string;
  stylistConclusion: string;
}

const bucketsOf = (f: (k: keyof Buckets) => string): Buckets =>
  Object.fromEntries(BUCKET_KEYS.map((k) => [k, f(k)])) as unknown as Buckets;

/** Pre-fill for the hand-written analysis: the current results, or the built-in rules when there are none. */
export function manualFrom(s: ConsultState): ManualAnalysis {
  const fb = fallbackBuckets(s);
  const sum = s.bucketSummary;
  const maintenance = s.maintenanceCycle || defaultMaintenance(s);
  return {
    clarityScore: clarityScore(s),
    conflicts: detectedConflicts(s).map((c) => ({ ...c })),
    agreedFormula: s.agreedFormula || (hasResults(s) ? '' : s.stylistFormulaNotes || defaultFormula(s)),
    prescribedProducts: s.prescribedProducts.length || hasResults(s) ? [...s.prescribedProducts] : defaultProducts(s),
    clientSummary: baseClientSummary(s),
    buckets: bucketsOf((k) => (sum?.[k] || fb[k] || (k === 'maintenance' ? maintenance : '')).trim()),
    issuesPresent: [...effectiveIssuesPresent(s)],
    whatToDoToday: effectiveWhatToDoToday(s),
    treatmentSuggestions: [...effectiveTreatmentSuggestions(s)],
    dietSuggestions: [...effectiveDietSuggestions(s)],
    maintenanceCycle: maintenance,
    stylistConclusion: s.stylistConclusion,
  };
}

function cleanManual(v: ManualAnalysis): ManualAnalysis {
  const list = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);
  return {
    clarityScore: Math.min(100, Math.max(0, Math.round(Number(v.clarityScore) || 0))),
    conflicts: v.conflicts
      .map((c) => ({ title: c.title.trim(), severity: c.severity || 'Notice', desc: c.desc.trim(), action: c.action.trim() }))
      .filter((c) => c.title || c.desc || c.action)
      .map((c) => ({ ...c, title: c.title || 'Safety note' })),
    agreedFormula: v.agreedFormula.trim(),
    prescribedProducts: list(v.prescribedProducts),
    clientSummary: v.clientSummary.trim(),
    buckets: bucketsOf((k) => (v.buckets[k] ?? '').trim()),
    issuesPresent: list(v.issuesPresent),
    whatToDoToday: v.whatToDoToday.trim(),
    treatmentSuggestions: list(v.treatmentSuggestions),
    dietSuggestions: list(v.dietSuggestions),
    maintenanceCycle: v.maintenanceCycle.trim(),
    stylistConclusion: v.stylistConclusion.trim(),
  };
}

/** Save the hand-written (or hand-edited) analysis: 'MANUAL' without an AI result, 'AI_EDITED' when an AI result changed. */
export function applyManual(s: ConsultState, input: ManualAnalysis): ConsultState {
  const v = cleanManual(input);
  const before = cleanManual(manualFrom(s));
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const source: AnalysisSource = !s.hasAiEvaluated ? 'MANUAL' : same(v, before) ? s.analysisSource ?? 'AI' : 'AI_EDITED';
  return {
    ...s,
    aiClarityScore: v.clarityScore,
    aiConflicts: v.conflicts,
    agreedFormula: v.agreedFormula,
    prescribedProducts: v.prescribedProducts,
    aiClientSummary: v.clientSummary,
    bucketSummary: v.buckets,
    aiIssuesPresent: v.issuesPresent,
    aiWhatToDoToday: v.whatToDoToday,
    aiTreatmentSuggestions: v.treatmentSuggestions,
    aiDietSuggestions: v.dietSuggestions,
    maintenanceCycle: v.maintenanceCycle,
    stylistConclusion: v.stylistConclusion,
    isIssuesEditedByStylist: s.isIssuesEditedByStylist || !same(v.issuesPresent, before.issuesPresent),
    isWhatToDoEditedByStylist: s.isWhatToDoEditedByStylist || v.whatToDoToday !== before.whatToDoToday,
    isDietEditedByStylist: s.isDietEditedByStylist || !same(v.dietSuggestions, before.dietSuggestions),
    isTreatmentEditedByStylist: s.isTreatmentEditedByStylist || !same(v.treatmentSuggestions, before.treatmentSuggestions),
    analysisSource: source,
    aiError: null,
    isAiKeyMissing: false,
    isAiEvaluating: false,
  };
}

/** One section of an AI result was changed by staff. */
export const markEdited = (s: ConsultState): ConsultState => (s.analysisSource === 'AI' ? { ...s, analysisSource: 'AI_EDITED' } : s);

export const sourceLabel = (src: AnalysisSource | null | undefined) =>
  src === 'MANUAL' ? 'Written by staff' : src === 'AI_EDITED' ? 'AI, edited by staff' : src === 'AI' ? 'AI' : 'Not yet';

// ------------------------------------------------------------------ timers

export function timerText(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${p(h)}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}

export function timerVerbose(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const sec = String(totalSec % 60).padStart(2, '0');
  return h > 0 ? `${h}h ${m}m ${sec}s` : `${m}m ${sec}s`;
}

/** Live seconds on the chair for the running state. */
export function chairSeconds(s: ConsultState, now = Date.now()): number {
  if (s.isChairActive && !s.isChairPaused && s.chairStartTime != null) {
    return Math.max(0, Math.floor((now - s.chairStartTime) / 1000));
  }
  return s.actualChairSecondsElapsed;
}

export function stationSeconds(st: ChairStation, now = Date.now()): number {
  const start = parseLocal(st.startTime);
  if (start == null) return (st.minutesElapsed ?? 0) * 60;
  return Math.max(0, Math.floor((now - start) / 1000));
}

/** Local ISO without zone ("2026-11-08T16:23:37.011"), the format the mobile app stores for chair start times. */
export function localIso(ms: number): string {
  const d = new Date(ms);
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

export function parseLocal(v?: string | null): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
}

/** Server instants come without a zone sometimes; they are UTC. */
export function parseServer(v?: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v.endsWith('Z') || /[+-]\d\d:\d\d$/.test(v) ? v : v + 'Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

// ------------------------------------------------------------------ record

const p2 = (n: number) => String(n).padStart(2, '0');
const ymdOf = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hmOf = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** ConsultationState.toCaseRecord().toJson(): the payload the server stores. */
export function toCaseRecord(s: ConsultState): CaseRecord {
  const effective = s.signedAt ? new Date(s.signedAt) : s.chairEndTime != null ? new Date(s.chairEndTime) : new Date(s.consultationDate);
  const shared = photosSharedWithAi(s);
  return {
    id: s.caseId,
    clientName: s.clientName,
    clientEmail: s.clientEmail,
    clientPhone: s.clientPhone,
    clientGender: s.clientGender,
    imageAnalysisNotes: shared ? s.aiImageAnalysisSummary : null,
    clientSummary: effectiveClientSummary(s),
    stylistConclusion: s.stylistConclusion ? s.stylistConclusion : null,
    assignedChairNumber: s.assignedChairNumber,
    salonId: s.salonId,
    salonName: s.salonName,
    stylistId: s.stylistId,
    stylistName: s.assignedStylist,
    service: s.serviceCategory,
    servicePrice: s.servicePrice,
    durationMinutes: s.actualChairMinutesElapsed > 0 ? s.actualChairMinutesElapsed : s.actualChairSecondsElapsed > 0 ? 1 : s.estimatedDurationMinutes,
    clarityScore: clarityScore(s),
    clientConfidence: s.clientConfidence,
    proConfidence: s.stylistConfidence,
    date: ymdOf(effective),
    time: hmOf(effective),
    notes: s.stylistFormulaNotes ? s.stylistFormulaNotes : s.customNotes,
    agreedFormula: s.agreedFormula,
    conflicts: detectedConflicts(s),
    summary: s.bucketSummary,
    prescribedProducts: s.prescribedProducts,
    issuesPresent: effectiveIssuesPresent(s),
    whatToDoToday: effectiveWhatToDoToday(s),
    foodAndDietSuggestions: effectiveDietSuggestions(s),
    treatmentSuggestions: effectiveTreatmentSuggestions(s),
    maintenanceCycle: s.maintenanceCycle || null,
    analysisSource: s.analysisSource ?? (s.hasAiEvaluated ? 'AI' : null),
    status: 'Completed',
  };
}

const SERVER_KEYS = ['locked', 'signedAt', 'signedByName', 'clientSignerName', 'contentHash', 'supervisionStatus', 'supervisorName'] as const;

/** The stored payload without the facts the server adds when listing (never sent back). */
export function storedPayload(r: CaseRecord): CaseRecord {
  const copy: Record<string, unknown> = { ...r };
  for (const k of SERVER_KEYS) delete copy[k];
  return copy as unknown as CaseRecord;
}

/** Record to save after signing: only the fields allowed to change after signing differ from the signed plan. */
export function afterSigningRecord(s: ConsultState): CaseRecord {
  const base = s.signedRecord ? storedPayload(s.signedRecord) : toCaseRecord(s);
  const fresh = toCaseRecord(s);
  return {
    ...base,
    status: 'Completed',
    assignedChairNumber: s.assignedChairNumber,
    durationMinutes: fresh.durationMinutes,
    date: fresh.date,
    time: fresh.time,
    stylistConclusion: base.stylistConclusion ?? null,
  };
}

const asSource = (v: unknown): AnalysisSource | null => (v === 'AI' || v === 'AI_EDITED' || v === 'MANUAL' ? v : null);

/** Rebuild a flow state from a server record (other device / after reload). Step answers not stored on the server start empty. */
export function fromRecord(r: CaseRecord, opts: { student: boolean }): ConsultState {
  const base = emptyState();
  const created = r.date ? new Date(`${r.date}T${r.time || '00:00'}:00`) : new Date();
  const gender: Gender = r.clientGender === 'Men' ? 'Men' : r.clientGender === 'Unisex' ? 'Unisex' : 'Women';
  const st = r.supervisionStatus ?? null;
  const source = asSource(r.analysisSource);
  const evaluated = source !== 'MANUAL' && (source != null || !!r.summary || !!r.locked || st === 'REQUESTED' || st === 'APPROVED' || (r.conflicts?.length ?? 0) > 0);
  const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  return {
    ...base,
    caseId: r.id,
    consultationDate: Number.isNaN(created.getTime()) ? base.consultationDate : created.toISOString(),
    salonId: r.salonId ?? null,
    salonName: r.salonName ?? base.salonName,
    stylistId: r.stylistId ?? null,
    assignedStylist: r.stylistName ?? base.assignedStylist,
    clientName: r.clientName ?? '',
    clientEmail: r.clientEmail ?? '',
    clientPhone: r.clientPhone ?? '',
    clientGender: gender,
    serviceCategory: r.service ?? base.serviceCategory,
    servicePrice: r.servicePrice ?? base.servicePrice,
    estimatedDurationMinutes: r.durationMinutes ?? base.estimatedDurationMinutes,
    stylingMinutes: gender === 'Men' ? 5 : 15,
    stylistFormulaNotes: r.notes ?? '',
    hasAiEvaluated: evaluated,
    aiClarityScore: r.clarityScore ?? 90,
    aiConflicts: r.conflicts ?? [],
    aiImageAnalysisSummary: r.imageAnalysisNotes ?? null,
    photoAiConsent: r.imageAnalysisNotes ? true : null,
    aiClientSummary: r.clientSummary ?? '',
    stylistConclusion: r.stylistConclusion ?? '',
    agreedFormula: r.agreedFormula ?? '',
    bucketSummary: r.summary ?? null,
    prescribedProducts: r.prescribedProducts ?? [],
    aiIssuesPresent: strs(r.issuesPresent),
    aiWhatToDoToday: typeof r.whatToDoToday === 'string' ? r.whatToDoToday : '',
    aiDietSuggestions: strs(r.foodAndDietSuggestions),
    aiTreatmentSuggestions: strs(r.treatmentSuggestions),
    maintenanceCycle: typeof r.maintenanceCycle === 'string' ? r.maintenanceCycle : '',
    analysisSource: source ?? (evaluated ? 'AI' : null),
    clientConfidence: r.clientConfidence ?? 5,
    stylistConfidence: r.proConfidence ?? 5,
    assignedChairNumber: r.assignedChairNumber ?? 1,
    isSignedAndLocked: !!r.locked,
    signedAt: r.signedAt ? parseServer(r.signedAt)?.toISOString() ?? null : null,
    signatureHash: r.contentHash ?? null,
    clientSignerName: r.clientSignerName ?? '',
    termsAccepted: !!r.locked,
    esignConsentAccepted: !!r.locked,
    performedByStudent: opts.student || !!st,
    supervisionStatus: st === 'NOT_REQUESTED' ? null : st,
    supervisorName: r.supervisorName ?? null,
    supervisorEdited: r.supervisorEdited ?? [],
    signedRecord: r.locked ? storedPayload(r) : null,
  };
}

/** Results of POST /ai/consultation/evaluate (ConsultationAiService._applyAiResults). */
export function applyAiResults(s: ConsultState, json: Record<string, unknown>): ConsultState {
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  const strList = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)) : null);
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const score = Math.round(num(json.clarityScore) ?? 88);
  const conflicts: Conflict[] = Array.isArray(json.detectedConflicts)
    ? (json.detectedConflicts as Record<string, unknown>[]).map((c) => ({
        title: str(c?.title) ?? 'Safety Notice',
        severity: str(c?.severity) ?? 'Notice',
        desc: str(c?.desc) ?? '',
        action: str(c?.action) ?? '',
      }))
    : [];
  const agreed = str(json.agreedFormula) ?? defaultFormula(s);
  const products = strList(json.prescribedProducts) ?? defaultProducts(s);
  const maintenance = str(json.maintenanceCycle) ?? defaultMaintenance(s);
  const whatToDo = str(json.whatToDoToday) ?? '';
  const rawSummary = str(json.consultationSummary);
  const clientSummary = rawSummary
    ? rawSummary
    : whatToDo || 'Personalized service plan formulated to protect hair integrity and achieve your aesthetic goals.';
  let buckets: Buckets | null = null;
  const sb = json.sixBuckets;
  if (sb && typeof sb === 'object' && !Array.isArray(sb)) {
    const m = sb as Record<string, unknown>;
    buckets = {
      serviceToday: str(m.serviceToday) ?? '',
      targetShape: str(m.targetShape) ?? '',
      maintenance: str(m.maintenance) ?? '',
      atHomeRoutine: str(m.atHomeRoutine) ?? '',
      roadmap: str(m.roadmap) ?? '',
      investment: str(m.investment) ?? '',
    };
  }
  const issues = strList(json.issuesPresent);
  const diet = strList(json.foodAndDietSuggestions);
  const treatments = strList(json.treatmentSuggestions);
  return {
    ...s,
    aiImageAnalysisSummary: photosSharedWithAi(s) ? str(json.imageAnalysis) : null,
    aiClarityScore: score,
    aiConflicts: conflicts,
    agreedFormula: agreed,
    prescribedProducts: products,
    maintenanceCycle: maintenance,
    bucketSummary: buckets,
    aiIssuesPresent: issues ?? s.aiIssuesPresent,
    aiWhatToDoToday: whatToDo,
    aiDietSuggestions: diet ?? s.aiDietSuggestions,
    aiTreatmentSuggestions: treatments ?? s.aiTreatmentSuggestions,
    aiClientSummary: clientSummary || s.aiClientSummary,
    analysisSource: 'AI',
    isIssuesEditedByStylist: false,
    isWhatToDoEditedByStylist: false,
    isDietEditedByStylist: false,
    isTreatmentEditedByStylist: false,
    isAiEvaluating: false,
    hasAiEvaluated: true,
    isAiKeyMissing: false,
    aiError: null,
  };
}

/** The supervisor approved the student's consultation: use their (possibly corrected) results. */
export function applyApprovedResults(s: ConsultState, c: Record<string, unknown> | null | undefined): ConsultState {
  if (!c) return s;
  const n = { ...s };
  const src = asSource(c.analysisSource);
  if (src) n.analysisSource = src;
  if (typeof c.agreedFormula === 'string') n.agreedFormula = c.agreedFormula;
  if (typeof c.clarityScore === 'number') {
    n.aiClarityScore = Math.round(c.clarityScore);
    if (n.analysisSource !== 'MANUAL') n.hasAiEvaluated = true;
  }
  const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : null);
  if (Array.isArray(c.conflicts)) {
    n.aiConflicts = (c.conflicts as Record<string, unknown>[]).map((x) => ({
      title: String(x?.title ?? 'Safety note'), severity: String(x?.severity ?? 'Notice'), desc: String(x?.desc ?? ''), action: String(x?.action ?? ''),
    }));
  }
  if (typeof c.clientSummary === 'string') n.aiClientSummary = c.clientSummary;
  n.aiIssuesPresent = strs(c.issuesPresent) ?? n.aiIssuesPresent;
  n.aiTreatmentSuggestions = strs(c.treatmentSuggestions) ?? n.aiTreatmentSuggestions;
  n.aiDietSuggestions = strs(c.foodAndDietSuggestions) ?? n.aiDietSuggestions;
  if (typeof c.whatToDoToday === 'string') n.aiWhatToDoToday = c.whatToDoToday;
  if (typeof c.maintenanceCycle === 'string') n.maintenanceCycle = c.maintenanceCycle;
  if (c.summary && typeof c.summary === 'object') {
    const m = c.summary as Record<string, unknown>;
    n.bucketSummary = {
      serviceToday: String(m.serviceToday ?? ''),
      targetShape: String(m.targetShape ?? ''),
      maintenance: String(m.maintenance ?? ''),
      atHomeRoutine: String(m.atHomeRoutine ?? ''),
      roadmap: String(m.roadmap ?? ''),
      investment: String(m.investment ?? ''),
    };
  }
  if (typeof c.stylistConclusion === 'string') n.stylistConclusion = c.stylistConclusion;
  if (typeof c.notes === 'string') n.stylistFormulaNotes = c.notes;
  if (Array.isArray(c.prescribedProducts)) n.prescribedProducts = c.prescribedProducts.map(String);
  n.supervisorEdited = Array.isArray(c.supervisorEdited) ? c.supervisorEdited.map(String) : [];
  return n;
}

export interface Supervision {
  id: string;
  status: string; // NOT_REQUESTED | REQUESTED | APPROVED | REJECTED
  clientName?: string | null;
  service?: string | null;
  agreedFormula?: string | null;
  requestedByName?: string | null;
  requestedAt?: string | null;
  supervisorName?: string | null;
  decidedAt?: string | null;
  note?: string | null;
  consultation?: CaseRecord | null;
}

export function applySupervision(s: ConsultState, m: Supervision): ConsultState {
  const status = m.status;
  return {
    ...s,
    supervisionStatus: !status || status === 'NOT_REQUESTED' ? null : status,
    supervisorName: m.supervisorName ?? null,
    supervisionNote: m.note ?? null,
  };
}

/** Field names the supervisor may correct (REVIEWED_FIELDS), as the student sees them. */
export function fieldLabel(key: string): string {
  const m: Record<string, string> = {
    agreedFormula: 'formula',
    clarityScore: 'clarity score',
    summary: 'shared plan',
    stylistConclusion: 'client summary',
    notes: 'chair notes',
    conflicts: 'risks',
    prescribedProducts: 'products',
    service: 'service',
    servicePrice: 'price',
    durationMinutes: 'duration',
    issuesPresent: 'issues',
    whatToDoToday: 'in-chair plan',
    foodAndDietSuggestions: 'food advice',
    treatmentSuggestions: 'at-home care',
    maintenanceCycle: 'maintenance',
    analysisSource: 'analysis source',
    clientSummary: 'client summary',
  };
  return m[key] ?? key;
}

// ------------------------------------------------------------------ record helpers (hub, record view)

export function isSameDay(r: CaseRecord, d: Date): boolean {
  if (!r.date) return false;
  const [y, m, day] = r.date.split('-').map(Number);
  return d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day;
}

export function formattedTime(t?: string): string {
  if (!t) return '';
  const [hs, ms] = t.split(':');
  let h = Number(hs);
  const m = Number(ms);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  const period = h >= 12 ? 'PM' : 'AM';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, '0')} ${period}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formattedDate(date?: string): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  const rec = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - rec.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function effectiveConclusion(r: CaseRecord): string {
  if (r.stylistConclusion && r.stylistConclusion.trim()) return r.stylistConclusion;
  if (r.clientSummary && r.clientSummary.trim()) return r.clientSummary;
  if (r.agreedFormula) return r.agreedFormula;
  return r.notes ?? '';
}

export function severityTone(sev: string): 'danger' | 'warn' | 'info' {
  const v = sev.toLowerCase();
  return v === 'critical' ? 'danger' : v === 'warning' ? 'warn' : 'info';
}
