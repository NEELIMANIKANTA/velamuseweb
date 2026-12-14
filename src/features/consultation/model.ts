// Port of lib/data/models/consultation_state.dart: the live state of the 10-step consultation
// flow, the record payload the server stores (toCaseRecord) and the offline fallback rules.

export type Gender = 'Women' | 'Men' | 'Unisex';

import {
  AIR_DRY_ONLY, COND_DAMAGED, COND_FRAGILE, COND_OVER_PROCESSED, COND_POROUS, DAMAGE_MODERATE, DAMAGE_SEVERE, DEFAULT_ZONE_NAMES, FINISH_HEAT, PAST_BOX_DYE, PAST_HENNA, TP_AS_EXPECTED,
  TP_DAMAGE, TP_REACTION, TP_UNEVEN,
} from './options';
import { defaultPlantDiet, plantBasedOnly } from './plantBased';

export interface Conflict {
  title: string;
  severity: string; // 'Critical' | 'Warning' | 'Notice'
  desc: string;
  action: string;
}

export type ResolutionOutcome = 'RECOMMENDED' | 'ALTERNATIVE' | 'ACCEPTED_RISK';

/** A conflict the stylist talked through with the client (step 07), and what they agreed. */
export interface ConflictResolution {
  title: string;
  severity: string;
  outcome: ResolutionOutcome;
  agreed: string;
  at: string; // ISO
}

export const OUTCOMES: { value: ResolutionOutcome; label: string }[] = [
  { value: 'RECOMMENDED', label: 'Agreed to the recommended plan' },
  { value: 'ALTERNATIVE', label: 'Chose an alternative' },
  { value: 'ACCEPTED_RISK', label: 'Accepts the risk' },
];
export const outcomeLabel = (o?: string | null) => OUTCOMES.find((x) => x.value === o)?.label ?? (o || '—');

export interface TextureProfile {
  curlPattern: string;
  damageLevel: string;
  heatHistory: string;
}

export interface RollerSet {
  planned: boolean;
  foam: 'YES' | 'NO' | null;
  expectations: string;
  declinedStatement: string;
  /** Step 09: the client ticked that they continue without setting foam. */
  clientAgreed?: boolean;
}

export interface MenCutDetails {
  guardSides: string;
  guardBack: string;
  guardTop: string;
  fadeHeight: string;
  fadeStart: string;
  neckline: string;
  topLengthInches: number | null;
  notes: string;
}

/** One of the three color zones (1 roots, 2 mid-lengths, 3 ends), each with its own formula and timing. */
export interface ColorZone {
  zone: 1 | 2 | 3;
  name: string;
  level: number | null;
  condition: string;
  pastColor: string;
  formula: string;
  developer: string;
  minutes: number | null;
}

/** What the stylist records about the test piece (strand test). */
export interface TestPieceInput {
  done: boolean;
  result: string;
  minutes: number | null;
  notes: string;
  skippedReason: string;
}

/** The test piece as saved: whether the rules require it, and why. */
export interface TestPiece extends TestPieceInput {
  required: boolean;
  reasons: string[];
}

export const emptyZones = (): ColorZone[] => ([1, 2, 3] as const).map((zone) => ({
  zone, name: DEFAULT_ZONE_NAMES[zone - 1], level: null, condition: '', pastColor: '', formula: '', developer: '', minutes: null,
}));
export const emptyTestPiece = (): TestPieceInput => ({ done: false, result: '', minutes: null, notes: '', skippedReason: '' });

export const ROLLER_EXPECTATIONS =
  'A roller set gives soft, rounded volume. Humidity and sleep relax it over a few days. Results vary with hair texture.';
export const FOAM_DECLINED_STATEMENT =
  'I understand that without setting foam my set may not hold as long or be as defined. I choose to continue without it.';

export const emptyTexture = (): TextureProfile => ({ curlPattern: '', damageLevel: '', heatHistory: '' });
export const emptyMenCut = (): MenCutDetails => ({
  guardSides: '', guardBack: '', guardTop: '', fadeHeight: '', fadeStart: '', neckline: '', topLengthInches: null, notes: '',
});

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
  language?: string;
  inspirationFinish?: string;
  conflictResolutions?: ConflictResolution[];
  textureProfile?: TextureProfile | null;
  rollerSet?: RollerSet | null;
  menCutDetails?: MenCutDetails | null;
  /** Color plan (step 06): on for color services unless the stylist switched it off. */
  colorPlanned?: boolean;
  colorTargetLevel?: number | null;
  colorZones?: ColorZone[];
  applicationOrder?: string;
  testPiece?: TestPiece | null;
  /** Step 06: the stylist explained the hair integrity risk (over-processed or fragile zones) to the client. */
  hairIntegrityAck?: boolean;
  /** Step 06: allergies and the patch test (left out when nothing was asked). */
  allergy?: AllergyInfo | null;
  /** Step 09: the client ticked that they understand the Critical risks and agree to the plan. */
  riskClientAgreed?: boolean;
  /** Step 03: gallery looks and the client's own board photos picked as references (max 5). */
  inspirationRefs?: InspirationRef[];
  /** A practice consultation with a sample client (left out of salon analytics). */
  practice?: boolean;
  /** The catalog service the visit was booked as (used to book the next visit). */
  serviceId?: number | null;
  /** Every service of the visit, in the order they're done (cut + colour + blow-dry). "service" holds the names joined. */
  services?: ServicePick[];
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

/** A reference picked on step 03 from the style gallery or the client's inspiration board. */
export interface InspirationRef {
  kind: 'LOOK' | 'CLIENT_PHOTO';
  id: number;
  title: string;
  /** Gallery picture; null for client photos (their links expire). */
  imageUrl: string | null;
}

export const MAX_INSPIRATION_REFS = 5;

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
  /** The services picked for this visit, in order. serviceCategory/Group, price and minutes are built from them. */
  services: ServicePick[];
  serviceCategory: string;
  /** The service's catalog category (e.g. "Color & Highlights"); empty when not known. */
  serviceGroup: string;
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
  menCutDetails: MenCutDetails;

  // 03
  likedFeatures: string[];
  dislikedFeatures: string[];
  inspirationImage: Photo | null;
  scalpImage: Photo | null;
  currentHairImage: Photo | null;
  inspirationRefs: InspirationRef[];
  aiImageAnalysisSummary: string | null;
  photoAiConsent: boolean | null;
  inspirationFinish: string;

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
  textureProfile: TextureProfile;
  /** null = decided by the service name and the wet-set rule; true/false = the stylist switched it. */
  rollerSetSwitch: boolean | null;
  rollerFoam: 'YES' | 'NO' | null;
  rollerExpectations: string;
  rollerClientAgreed: boolean;
  /** null = decided by the service; true/false = the stylist switched the color plan. */
  colorPlanSwitch: boolean | null;
  colorTargetLevel: number | null;
  colorZones: ColorZone[];
  applicationOrder: string;
  testPiece: TestPieceInput;
  /** The stylist ticked that the hair integrity risk was explained (only matters while a zone is flagged). */
  hairIntegrityAck: boolean;
  allergyStatus: AllergyStatus;
  allergyNotes: string;
  patchTest: PatchTest;
  riskClientAgreed: boolean;

  // 07
  isAiEvaluating: boolean;
  /** Split analysis: the first half is shown, the plan half is still being written (never saved). */
  aiPlanPending: boolean;
  /** Split analysis: the plan half failed; the first half and the defaults are shown (never saved). */
  aiPlanFailed: boolean;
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
  conflictResolutions: ConflictResolution[];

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

  /** Practice consultation with a sample client. */
  practice: boolean;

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
    services: [],
    serviceCategory: 'Cut & Color Transformation',
    serviceGroup: '',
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
    menCutDetails: emptyMenCut(),
    likedFeatures: [],
    dislikedFeatures: [],
    inspirationImage: null,
    scalpImage: null,
    currentHairImage: null,
    inspirationRefs: [],
    aiImageAnalysisSummary: null,
    photoAiConsent: null,
    inspirationFinish: '',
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
    textureProfile: emptyTexture(),
    rollerSetSwitch: null,
    rollerFoam: null,
    rollerExpectations: ROLLER_EXPECTATIONS,
    rollerClientAgreed: false,
    colorPlanSwitch: null,
    colorTargetLevel: null,
    colorZones: emptyZones(),
    applicationOrder: '',
    testPiece: emptyTestPiece(),
    hairIntegrityAck: false,
    allergyStatus: '',
    allergyNotes: '',
    patchTest: '',
    riskClientAgreed: false,
    isAiEvaluating: false,
    aiPlanPending: false,
    aiPlanFailed: false,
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
    conflictResolutions: [],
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
    practice: false,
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
  category?: string;
}

export const effectivePrice = (s: ServiceLite) => s.discountPrice ?? s.price;

/** One service of a visit, as saved with the consultation. */
export interface ServicePick {
  id: number | null;
  name: string;
  price: number;
  durationMinutes: number;
  category?: string;
}

export const MAX_SERVICES = 6;

export const toPick = (s: ServiceLite): ServicePick => ({
  id: s.id, name: s.name, price: effectivePrice(s), durationMinutes: s.durationMinutes, ...(s.category ? { category: s.category } : {}),
});

/**
 * Puts the visit's services on the state: the names joined ("Haircut + Colour + Blow-dry") are what the
 * colour, chemical and roller checks, the AI and the summary read, so any service in the mix switches its
 * questions on. Price and chair time are the totals.
 */
export function withServices(s: ConsultState, picks: ServicePick[]): ConsultState {
  if (!picks.length) return { ...s, services: [] };
  return {
    ...s,
    services: picks,
    selectedServiceId: picks[0].id,
    serviceCategory: picks.map((p) => p.name).join(' + '),
    serviceGroup: [...new Set(picks.map((p) => p.category).filter(Boolean))].join(' / '),
    servicePrice: picks.reduce((t, p) => t + (p.price || 0), 0),
    estimatedDurationMinutes: picks.reduce((t, p) => t + (p.durationMinutes || 0), 0),
  };
}

/** Adds or removes a catalog service; the last one can't be removed. */
export function toggleService(s: ConsultState, svc: ServiceLite): ConsultState {
  const has = s.services.some((p) => p.id === svc.id);
  if (has) return s.services.length > 1 ? withServices(s, s.services.filter((p) => p.id !== svc.id)) : s;
  if (s.services.length >= MAX_SERVICES) return s;
  return withServices(s, [...s.services, toPick(svc)]);
}

/** Moves a service earlier (-1) or later (+1) in the visit. */
export function moveService(s: ConsultState, index: number, by: -1 | 1): ConsultState {
  const j = index + by;
  if (j < 0 || j >= s.services.length) return s;
  const next = [...s.services];
  [next[index], next[j]] = [next[j], next[index]];
  return withServices(s, next);
}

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
    services: service ? [toPick(service)] : [],
    serviceCategory: service?.name ?? (g === 'Men' ? 'Precision Haircut & Beard Sculpt' : 'Cut & Color Transformation'),
    serviceGroup: service?.category ?? '',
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
    if (framingVsPonytail(s)) score -= 10;
    if (isHighPorosity(s) && s.transformationLevel >= 4) score -= 8;
  }
  if (styledPhotoVsAirDry(s)) score -= 6;
  if (heatOnDamagedHair(s)) score -= 15;
  return Math.min(100, Math.max(35, score));
}

export function detectedConflicts(s: ConsultState): Conflict[] {
  return hasResults(s) ? s.aiConflicts : ruleConflicts(s);
}

export const isHighPorosity = (s: ConsultState) => lc(s.porosity.trim()).startsWith('high');

/** The client wants face framing (or an edgy front) while the front must still reach the ponytail. */
export function framingVsPonytail(s: ConsultState): boolean {
  if (isMen(s) || !s.frontMustReachPonytail) return false;
  const likes = s.likedFeatures.map(lc);
  return likes.includes('face framing') || likes.includes('curtain fringe') || s.selectedVibes.includes('Bold & Edgy');
}

/** The inspiration photo is heat-styled, but the client air-dries or spends little time styling. */
export function styledPhotoVsAirDry(s: ConsultState): boolean {
  if (s.inspirationFinish !== FINISH_HEAT) return false;
  return s.heatToolUsage === AIR_DRY_ONLY || s.stylingMinutes <= 10;
}

/** Damaged hair (or weak and porous) that would get heat today or at home: a wet set is safer. */
export function heatOnDamagedHair(s: ConsultState): boolean {
  const dmg = s.textureProfile?.damageLevel ?? '';
  const damaged = dmg === DAMAGE_MODERATE || dmg === DAMAGE_SEVERE || /^(moderate|severe)/i.test(dmg) || (s.elasticityScore <= 2 && isHighPorosity(s));
  if (!damaged) return false;
  const heat = lc(s.textureProfile?.heatHistory ?? '');
  return heat.includes('daily') || heat.includes('damage') || s.inspirationFinish === FINISH_HEAT;
}

export const WET_SET_TITLE = 'Heat styling on damaged hair';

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
    if (framingVsPonytail(s)) {
      // Says the same as the general ponytail rule, but about the framing the client asked for: show this one instead.
      list.push({
        title: 'Face framing vs ponytail reach',
        severity: 'Warning',
        desc: "Cheekbone-length framing pieces won't reach a ponytail.",
        action: 'Agree on chin-length framing that still ties back, or accept that the front pieces will fall out of the ponytail.',
      });
    } else if (s.frontMustReachPonytail && s.ponytailHeight) {
      list.push({
        title: 'Lifestyle Ponytail Reach Constraint',
        severity: 'Warning',
        desc: `Client exercises with ${s.ponytailHeight} ponytail daily. Shorter cheekbone layers will fall out and cause frustration.`,
        action: 'Anchor face-framing layers at chin-length to ensure 100% hair-tie reach.',
      });
    }
    if (isHighPorosity(s) && s.transformationLevel >= 4) {
      list.push({
        title: 'High Porosity Fast Absorption',
        severity: 'Warning',
        desc: 'Open cuticle scales absorb developer unpredictably, risking over-processing.',
        action: 'Pre-treat with porosity equalizer and use demi-permanent toner.',
      });
    }
  }
  if (styledPhotoVsAirDry(s)) {
    list.push({
      title: 'Styled photo vs air-dry routine',
      severity: 'Warning',
      desc: 'The inspiration photo is heat-styled, but the client usually air-dries. At home it will look softer and less polished than the photo.',
      action: 'Show how the cut looks air-dried, or agree on a quick styling routine and the tools needed.',
    });
  }
  if (heatOnDamagedHair(s)) {
    list.push({
      title: WET_SET_TITLE,
      severity: 'Critical',
      desc: 'The hair is already damaged. More heat today can cause breakage.',
      action: 'Recommend a wet set (roller set) instead of heat styling today.',
    });
  }
  list.push(...colorConflicts(s));
  return [...allergyConflicts(s), ...list];
}

// ------------------------------------------------------------------ allergies & patch test (step 06)

export type AllergyStatus = '' | 'NONE' | 'YES' | 'UNSURE';
export type PatchTest = '' | 'CLEAR' | 'REACTION' | 'NOT_DONE';
export interface AllergyInfo { status: AllergyStatus; notes: string; patchTest: PatchTest }

const CHEMICAL_WORDS = /colou?r|bleach|balayage|highlight|lighten|tone|toner|gloss|perm|relax|smooth|keratin|straighten|dye|gr[ae]y blend|tint/i;
/** Color, bleach, perm, relaxer, smoothing and the like: products that can cause a skin reaction. */
export const chemicalService = (s: ConsultState) => colorPlanned(s) || CHEMICAL_WORDS.test(s.serviceCategory ?? '');

export const ALLERGY_TITLE = "Allergy risk with today's chemical service";
export const PATCH_TEST_TITLE = 'Patch test needed before color';

export function allergyConflicts(s: ConsultState): Conflict[] {
  if (!chemicalService(s)) return [];
  if (s.allergyStatus === 'YES' || s.patchTest === 'REACTION') {
    return [{
      title: ALLERGY_TITLE,
      severity: 'Critical',
      desc: 'The client has reacted to hair products before, or the patch test reacted. The same products can cause a stronger reaction: itching, swelling or burns on the scalp.',
      action: 'Do not apply color, bleach or chemical products today. Only go ahead after a clear patch test 48 hours before with a product that does not contain the trigger ingredient, or offer a service without chemicals.',
    }];
  }
  if (s.patchTest !== 'CLEAR') {
    return [{
      title: PATCH_TEST_TITLE,
      severity: 'Warning',
      desc: 'A skin allergy test 48 hours before color or chemical services shows a reaction before it happens on the whole scalp.',
      action: 'Do a patch test today and book the chemical service after 48 hours, or record that the client had a clear patch test recently.',
    }];
  }
  return [];
}

export function allergyOf(s: ConsultState): AllergyInfo | null {
  const notes = s.allergyNotes.trim();
  return s.allergyStatus || notes || s.patchTest ? { status: s.allergyStatus, notes, patchTest: s.patchTest } : null;
}

function readAllergy(v: unknown): Pick<ConsultState, 'allergyStatus' | 'allergyNotes' | 'patchTest'> {
  const a = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const status = ['NONE', 'YES', 'UNSURE'].includes(String(a.status)) ? (a.status as AllergyStatus) : '';
  const patch = ['CLEAR', 'REACTION', 'NOT_DONE'].includes(String(a.patchTest)) ? (a.patchTest as PatchTest) : '';
  return { allergyStatus: status, allergyNotes: typeof a.notes === 'string' ? a.notes : '', patchTest: patch };
}

/** Any Critical risk on screen: the red banner on step 07 and the client's tick on step 09. */
export const criticalConflicts = (s: ConsultState) => shownConflicts(s).filter((c) => /^critical$/i.test((c.severity || '').trim()));
export const riskTickMissing = (s: ConsultState) => criticalConflicts(s).length > 0 && !s.riskClientAgreed;

// ------------------------------------------------------------------ conflicts talked through with the client

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every conflict step 07 shows: the analysis' risks plus the built-in rules (same title only once). */
export function shownConflicts(s: ConsultState): Conflict[] {
  const out: Conflict[] = [];
  for (const c of [...(hasResults(s) ? s.aiConflicts : []), ...ruleConflicts(s)]) {
    if (c.title && !out.some((x) => sameTitle(x.title, c.title))) out.push(c);
  }
  return out;
}

export const needsConfirm = (c: Conflict) => /^(critical|high|warning)$/i.test((c.severity || '').trim());
export const resolutionFor = (list: ConflictResolution[] | undefined, title: string) => (list ?? []).find((r) => sameTitle(r.title, title));
/** "What was agreed" is needed unless the client took the recommended plan. */
export const resolutionComplete = (r?: ConflictResolution | null) => !!r && !!r.outcome && (r.outcome === 'RECOMMENDED' || !!r.agreed.trim());

/** Critical and Warning conflicts not yet confirmed with the client. */
export function unconfirmedConflicts(s: ConsultState): Conflict[] {
  return shownConflicts(s).filter((c) => needsConfirm(c) && !resolutionComplete(resolutionFor(s.conflictResolutions, c.title)));
}

export function unconfirmedMessage(list: Conflict[]): string {
  return list.length === 1
    ? `Confirm "${list[0].title}" with the client first: tick "Discussed with client" and choose what they agreed.`
    : `Confirm the ${list.length} Critical and Warning conflicts with the client first: tick "Discussed with client" on each and choose what they agreed.`;
}

/** Resolutions kept with the record: complete ones for conflicts still shown. */
export function keptResolutions(s: ConsultState): ConflictResolution[] {
  const shown = shownConflicts(s);
  return s.conflictResolutions
    .filter((r) => resolutionComplete(r) && shown.some((c) => sameTitle(c.title, r.title)))
    .map((r) => ({ ...r, agreed: r.agreed.trim() }));
}

// ------------------------------------------------------------------ roller set

export function rollerSetAuto(s: ConsultState): boolean {
  const svc = lc(s.serviceCategory);
  return svc.includes('roller') || svc.includes('wet set') || heatOnDamagedHair(s);
}
export const rollerSetPlanned = (s: ConsultState) => s.rollerSetSwitch ?? rollerSetAuto(s);
/** Step 09 needs the client's tick: a roller set without setting foam. */
export const foamDeclined = (s: ConsultState) => rollerSetPlanned(s) && s.rollerFoam === 'NO';

export function rollerSetOf(s: ConsultState): RollerSet | null {
  if (!rollerSetPlanned(s)) return null;
  return {
    planned: true,
    foam: s.rollerFoam,
    expectations: s.rollerExpectations.trim(),
    declinedStatement: s.rollerFoam === 'NO' ? FOAM_DECLINED_STATEMENT : '',
    ...(s.rollerFoam === 'NO' && s.rollerClientAgreed ? { clientAgreed: true } : {}),
  };
}

// ------------------------------------------------------------------ color plan (zones 1-3) and test piece

const COLOR_WORDS = /colou?r|balayage|highlight|gloss|toner|lighten|bleach/i;

/** The service is color work (by its catalog category or its name). */
export const colorAuto = (s: ConsultState) => /colou?r/i.test(s.serviceGroup ?? '') || COLOR_WORDS.test(s.serviceCategory ?? '');
export const colorPlanned = (s: ConsultState) => s.colorPlanSwitch ?? colorAuto(s);

/** Always three zones, in order (older drafts or records may have fewer). */
export function normalizeZones(list: ColorZone[] | null | undefined): ColorZone[] {
  const base = emptyZones();
  return base.map((z) => {
    const found = (list ?? []).find((x) => x && x.zone === z.zone);
    return found ? { ...z, ...found, zone: z.zone, name: found.name || z.name } : z;
  });
}

/** The lowest current level across the zones (the natural base level when no zone has one). */
export function lowestZoneLevel(s: ConsultState): number | null {
  const levels = normalizeZones(s.colorZones).map((z) => z.level).filter((l): l is number => typeof l === 'number');
  return levels.length ? Math.min(...levels) : s.colorTargetLevel != null ? s.currentLevel : null;
}

/** Levels to lift: target level minus the lowest zone level (null when either is unknown). */
export function colorLift(s: ConsultState): number | null {
  const low = lowestZoneLevel(s);
  return s.colorTargetLevel != null && low != null ? s.colorTargetLevel - low : null;
}

export const isTexturedHair = (s: ConsultState) => /curly|coily/i.test(s.textureProfile?.curlPattern ?? '');
/** Curly or coily hair with any lift planned. */
export const texturedLift = (s: ConsultState) => colorPlanned(s) && isTexturedHair(s) && (colorLift(s) ?? 0) > 0;

const sameWord = (a: string, b: string) => lc(a.trim()) === lc(b);

/** "Zone 2", "Zones 2 and 3", "Zones 1, 2 and 3". */
export const zonesText = (zs: number[]) => (zs.length === 1 ? `Zone ${zs[0]}` : `Zones ${zs.slice(0, -1).join(', ')} and ${zs[zs.length - 1]}`);

// ------------------------------------------------------------------ hair integrity (over-processed or fragile zones)

/** Which zones are over-processed or fragile (empty lists = none). */
export interface HairIntegrity {
  overProcessed: number[];
  fragile: number[];
}

export function hairIntegrityOfZones(zones: ColorZone[] | null | undefined): HairIntegrity | null {
  const list = normalizeZones(zones);
  const overProcessed = list.filter((z) => sameWord(z.condition, COND_OVER_PROCESSED)).map((z) => z.zone);
  const fragile = list.filter((z) => sameWord(z.condition, COND_FRAGILE)).map((z) => z.zone);
  return overProcessed.length || fragile.length ? { overProcessed, fragile } : null;
}

/** The hair integrity warning for this plan (null when color isn't planned or no zone is flagged). */
export const hairIntegrityOf = (s: ConsultState): HairIntegrity | null => (colorPlanned(s) ? hairIntegrityOfZones(s.colorZones) : null);

/** The warning shows, but the stylist hasn't ticked that the risk was explained (signing waits). */
export const hairIntegrityMissing = (s: ConsultState) => !!hairIntegrityOf(s) && !s.hairIntegrityAck;

export const HAIR_INTEGRITY_MISSING =
  'Hair integrity warning: confirm on step 06 that you explained the risk to the client before signing.';
export const HAIR_INTEGRITY_SIGNS =
  "Signs of compromised hair: feels gummy or mushy when wet; stretches and doesn't spring back; snaps easily; rough, see-through ends; color looks patchy or banded.";
export const HAIR_INTEGRITY_ACK = 'I explained the hair integrity risk to the client and we agreed on the plan.';
export const HAIR_INTEGRITY_OVER_TITLE = 'Hair integrity: over-processed hair';
export const HAIR_INTEGRITY_OVER_ACTION =
  'Avoid lightening this zone. Choose deposit-only color or a gloss, use a bond builder, trim damaged ends, or postpone. Do a test piece first.';
export const HAIR_INTEGRITY_FRAGILE_TITLE = 'Hair integrity: fragile hair (breakage risk)';
export const HAIR_INTEGRITY_FRAGILE_ACTION =
  "Don't apply lightener or permanent color to this zone today. Offer a conditioning or bond treatment and a trim, and re-check at the next visit.";

/** Plain words for the client summary and the record (the cards translate them). */
export const HAIR_INTEGRITY_CLIENT_OVER =
  'Over-processed hair may not handle more lightening or strong color, so we keep this part of the hair gentle today.';
export const HAIR_INTEGRITY_CLIENT_FRAGILE =
  "Fragile hair can break with more chemical work, so we won't use lightener or permanent color on this part today.";
export const HAIR_INTEGRITY_EXPLAINED = 'The stylist explained this risk and the plan was agreed together.';
export const HAIR_INTEGRITY_NOT_EXPLAINED = 'Not yet explained to the client.';

/** The two hair integrity conflicts, worded for the zones flagged. */
export function hairIntegrityConflicts(h: HairIntegrity | null): Conflict[] {
  if (!h) return [];
  const list: Conflict[] = [];
  if (h.overProcessed.length) {
    list.push({
      title: HAIR_INTEGRITY_OVER_TITLE,
      severity: 'High',
      desc: `${zonesText(h.overProcessed)} looks over-processed from earlier chemical services. It may not handle more lightening or strong color: it can break, turn gummy or take color unevenly.`,
      action: HAIR_INTEGRITY_OVER_ACTION,
    });
  }
  if (h.fragile.length) {
    list.push({
      title: HAIR_INTEGRITY_FRAGILE_TITLE,
      severity: 'Critical',
      desc: `${zonesText(h.fragile)} is fragile and may not tolerate any further chemical service today.`,
      action: HAIR_INTEGRITY_FRAGILE_ACTION,
    });
  }
  return list;
}

/** Why a test piece is needed, as plain sentences (empty = not required). */
export function testPieceReasons(s: ConsultState): string[] {
  if (!colorPlanned(s)) return [];
  const out: string[] = [];
  const zones = normalizeZones(s.colorZones);
  const add = (label: string, hit: (z: ColorZone) => boolean) => {
    const zs = zones.filter(hit).map((z) => z.zone);
    if (zs.length) out.push(`${label} in ${zonesText(zs)}`);
  };
  add('Box dye', (z) => sameWord(z.pastColor, PAST_BOX_DYE));
  add('Henna or metallic dye', (z) => sameWord(z.pastColor, PAST_HENNA));
  add('Porous hair', (z) => sameWord(z.condition, COND_POROUS));
  add('Damaged hair', (z) => sameWord(z.condition, COND_DAMAGED));
  add('Over-processed hair', (z) => sameWord(z.condition, COND_OVER_PROCESSED));
  add('Fragile hair', (z) => sameWord(z.condition, COND_FRAGILE));
  const lift = colorLift(s);
  if (lift != null && lift > 3) out.push(`Lifting ${lift} levels`);
  const history = s.chemicalHistory.map(lc);
  if (history.some((h) => h.includes('box'))) out.push('Box dye in the hair history');
  if (history.some((h) => h.includes('henna'))) out.push('Henna in the hair history');
  if (history.some((h) => h.includes('relaxer'))) out.push('Relaxer in the hair history');
  if (history.some((h) => h.includes('perm'))) out.push('Perm in the hair history');
  if (texturedLift(s)) out.push('Textured hair with lift');
  const dmg = s.textureProfile?.damageLevel ?? '';
  if (dmg === DAMAGE_SEVERE || /^severe/i.test(dmg)) out.push('Severe hair damage');
  else if (dmg === DAMAGE_MODERATE || /^moderate/i.test(dmg)) out.push('Moderate hair damage');
  return out;
}

export function testPieceOf(s: ConsultState): TestPiece {
  const reasons = testPieceReasons(s);
  const tp = { ...emptyTestPiece(), ...(s.testPiece ?? {}) };
  return {
    required: reasons.length > 0,
    reasons,
    done: tp.done,
    result: tp.done ? tp.result.trim() : '',
    minutes: tp.done ? tp.minutes : null,
    notes: tp.notes.trim(),
    // A reason to skip only means something while the rules require a test piece.
    skippedReason: reasons.length && !(tp.done && tp.result.trim()) ? tp.skippedReason.trim() : '',
  };
}

/** A test piece is required, but there is neither a result nor a reason to skip it (signing waits). */
export function testPieceMissing(s: ConsultState): boolean {
  if (!colorPlanned(s)) return false;
  const tp = testPieceOf(s);
  return tp.required && !tp.result && !tp.skippedReason;
}

export const TEST_PIECE_MISSING =
  'A test piece is needed. Record its result, or a reason to skip it, on step 06 (Pro Assessment) before signing.';

/** Safety rules from the color plan: textured hair with lift, and a test piece that went wrong. */
export function colorConflicts(s: ConsultState): Conflict[] {
  if (!colorPlanned(s)) return [];
  const list: Conflict[] = [...hairIntegrityConflicts(hairIntegrityOf(s))];
  if (texturedLift(s)) {
    list.push({
      title: 'Color on textured hair',
      severity: 'Warning',
      desc: 'Curly and coily hair is more fragile. Lifting color can dry it out or cause breakage.',
      action: 'Use bond protection and the lowest developer that works; do a test piece first.',
    });
  }
  const tp = testPieceOf(s);
  if (sameWord(tp.result, TP_DAMAGE)) {
    list.push({
      title: 'Test piece: damage or breakage',
      severity: 'Critical',
      desc: 'The test strand was damaged or broke.',
      action: "Don't proceed with this formula. Choose a gentler plan or postpone.",
    });
  } else if (sameWord(tp.result, TP_REACTION)) {
    list.push({
      title: 'Test piece: skin or scalp reaction',
      severity: 'Critical',
      desc: 'The skin or scalp reacted to the product.',
      action: "Stop. Don't apply this product. Refer the client to a doctor if needed.",
    });
  } else if (sameWord(tp.result, TP_UNEVEN)) {
    list.push({
      title: 'Test piece: uneven lift',
      severity: 'Warning',
      desc: 'The test strand lifted unevenly.',
      action: 'Adjust the formula or timing per zone and test again.',
    });
  }
  return list;
}

/** The color plan as shown on the summary, the record and the review. */
export interface ColorPlan {
  targetLevel: number | null;
  zones: ColorZone[];
  applicationOrder: string;
  testPiece: TestPiece | null;
  /** Over-processed or fragile zones (null = none). */
  hairIntegrity: HairIntegrity | null;
  /** The stylist explained the hair integrity risk to the client. */
  hairIntegrityAck: boolean;
}

const cleanZones = (zones: ColorZone[]) => normalizeZones(zones).map((z) => ({ ...z, name: z.name.trim(), formula: z.formula.trim() }));

export function colorPlanOf(s: ConsultState): ColorPlan | null {
  if (!colorPlanned(s)) return null;
  const integrity = hairIntegrityOf(s);
  return {
    targetLevel: s.colorTargetLevel, zones: cleanZones(s.colorZones), applicationOrder: s.applicationOrder, testPiece: testPieceOf(s),
    hairIntegrity: integrity, hairIntegrityAck: !!integrity && s.hairIntegrityAck,
  };
}

/** Plain words for the client about the test piece (English; the cards translate them). */
export const TEST_PIECE_TEXT: Record<string, string> = {
  [TP_AS_EXPECTED]: 'The test strand lifted as expected.',
  [TP_UNEVEN]: 'The test strand lifted unevenly. We adjust the formula and test again.',
  [TP_DAMAGE]: "The test strand was damaged. We won't use this formula.",
  [TP_REACTION]: "Your skin or scalp reacted. We won't use this product.",
};

export function testPieceText(tp: TestPiece | null | undefined): { text: string; extra?: string } {
  if (!tp) return { text: 'Not needed.' };
  if (tp.skippedReason) return { text: 'Skipped.', extra: tp.skippedReason };
  if (tp.result) {
    const key = Object.keys(TEST_PIECE_TEXT).find((k) => sameWord(tp.result, k));
    return key ? { text: TEST_PIECE_TEXT[key] } : { text: tp.result };
  }
  if (tp.done) return { text: 'Test piece done.' };
  return { text: tp.required ? 'A test piece is needed before color.' : 'Not needed.' };
}

const numOrNull = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

export function readColorZones(v: unknown): ColorZone[] | null {
  if (!Array.isArray(v)) return null;
  const list = (v as Record<string, unknown>[])
    .filter((x) => x && typeof x === 'object')
    .map((x) => {
      const zone = numOrNull(x.zone);
      return {
        zone: (zone === 1 || zone === 2 || zone === 3 ? zone : 0) as 1 | 2 | 3,
        name: typeof x.name === 'string' ? x.name : '',
        level: numOrNull(x.level),
        condition: typeof x.condition === 'string' ? x.condition : '',
        pastColor: typeof x.pastColor === 'string' ? x.pastColor : '',
        formula: typeof x.formula === 'string' ? x.formula : '',
        developer: typeof x.developer === 'string' ? x.developer : '',
        minutes: numOrNull(x.minutes),
      };
    })
    .filter((z) => z.zone > 0);
  return normalizeZones(list);
}

export function readTestPiece(v: unknown): TestPiece | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  return {
    required: m.required === true,
    reasons: Array.isArray(m.reasons) ? m.reasons.map(String) : [],
    done: m.done === true,
    result: s(m.result),
    minutes: numOrNull(m.minutes),
    notes: s(m.notes),
    skippedReason: s(m.skippedReason),
  };
}

/** The color plan stored on a record (null when there is none). */
export function readColorPlan(r: CaseRecord): ColorPlan | null {
  if (r.colorPlanned !== true) return null;
  const zones = readColorZones(r.colorZones) ?? emptyZones();
  const integrity = hairIntegrityOfZones(zones);
  return {
    targetLevel: numOrNull(r.colorTargetLevel),
    zones,
    applicationOrder: typeof r.applicationOrder === 'string' ? r.applicationOrder : '',
    testPiece: readTestPiece(r.testPiece),
    hairIntegrity: integrity,
    hairIntegrityAck: !!integrity && r.hairIntegrityAck === true,
  };
}

function readColorState(r: CaseRecord): Partial<ConsultState> {
  const out: Partial<ConsultState> = {};
  if (typeof r.colorPlanned === 'boolean') out.colorPlanSwitch = r.colorPlanned;
  if (r.colorPlanned !== true) return out;
  const tp = readTestPiece(r.testPiece);
  return {
    ...out,
    colorTargetLevel: numOrNull(r.colorTargetLevel),
    colorZones: readColorZones(r.colorZones) ?? emptyZones(),
    applicationOrder: typeof r.applicationOrder === 'string' ? r.applicationOrder : '',
    hairIntegrityAck: r.hairIntegrityAck === true,
    ...(tp ? { testPiece: { done: tp.done, result: tp.result, minutes: tp.minutes, notes: tp.notes, skippedReason: tp.skippedReason } } : {}),
  };
}

export const hasMenCut = (m?: MenCutDetails | null) =>
  !!m && (!!(m.guardSides || m.guardBack || m.guardTop || m.fadeHeight || m.fadeStart || m.neckline || (m.notes ?? '').trim()) || m.topLengthInches != null);
export const hasTexture = (t?: TextureProfile | null) => !!t && !!(t.curlPattern || t.damageLevel || t.heatHistory);

/** Rows of the men's cut card, as label / value. */
export function menCutRows(m: MenCutDetails, tr: (en: string) => string = (x) => x): [string, string][] {
  const rows: [string, string][] = [
    [tr('Sides (guard)'), m.guardSides],
    [tr('Back (guard)'), m.guardBack],
    [tr('Top (guard)'), m.guardTop],
    [tr('Fade height'), m.fadeHeight],
    [tr('Fade starts'), m.fadeStart],
    [tr('Neckline'), m.neckline],
    [tr('Length on top'), m.topLengthInches != null ? `${m.topLengthInches} in` : ''],
    [tr('Notes'), (m.notes ?? '').trim()],
  ];
  return rows.filter(([, v]) => !!v);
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
    if (isHighPorosity(s)) list.push('Elevated cuticle porosity (rapid chemical absorption risk)');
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

/** Food advice is always plant-based (the built-in list too); see plantBased.ts. */
export function effectiveDietSuggestions(s: ConsultState): string[] {
  if (s.aiDietSuggestions.length || handWritten(s)) return s.aiDietSuggestions;
  return defaultPlantDiet(s.language, isMen(s));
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
    language: s.language,
    ...(s.inspirationFinish ? { inspirationFinish: s.inspirationFinish } : {}),
    conflictResolutions: keptResolutions(s),
    ...(hasTexture(s.textureProfile) ? { textureProfile: { ...s.textureProfile } } : {}),
    ...(rollerSetPlanned(s) ? { rollerSet: rollerSetOf(s) } : {}),
    ...(isMen(s) && hasMenCut(s.menCutDetails) ? { menCutDetails: { ...s.menCutDetails, notes: s.menCutDetails.notes.trim() } } : {}),
    ...(colorPlanned(s)
      ? {
        colorPlanned: true, colorTargetLevel: s.colorTargetLevel, colorZones: cleanZones(s.colorZones), applicationOrder: s.applicationOrder, testPiece: testPieceOf(s),
        hairIntegrityAck: !!hairIntegrityOf(s) && s.hairIntegrityAck,
      }
      : colorAuto(s) ? { colorPlanned: false } : {}),
    ...(s.inspirationRefs.length ? { inspirationRefs: cleanRefs(s.inspirationRefs) } : {}),
    ...(s.practice ? { practice: true } : {}),
    ...(s.selectedServiceId != null ? { serviceId: s.selectedServiceId } : {}),
    ...(s.services.length ? { services: s.services } : {}),
    ...(allergyOf(s) ? { allergy: allergyOf(s) } : {}),
    ...(s.riskClientAgreed && criticalConflicts(s).length ? { riskClientAgreed: true } : {}),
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
/** The saved services, or the single service of a consultation made before several were allowed. */
export function readServices(r: CaseRecord): ServicePick[] {
  if (Array.isArray(r.services) && r.services.length) {
    return r.services
      .filter((p) => p && typeof p.name === 'string' && p.name.trim())
      .map((p) => ({
        id: typeof p.id === 'number' ? p.id : null, name: p.name, price: Number(p.price) || 0,
        durationMinutes: Number(p.durationMinutes) || 0, ...(p.category ? { category: p.category } : {}),
      }));
  }
  return r.service
    ? [{ id: typeof r.serviceId === 'number' ? r.serviceId : null, name: r.service, price: r.servicePrice ?? 0, durationMinutes: r.durationMinutes ?? 0 }]
    : [];
}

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
    language: typeof r.language === 'string' && r.language ? r.language : base.language,
    inspirationFinish: typeof r.inspirationFinish === 'string' ? r.inspirationFinish : '',
    conflictResolutions: readResolutions(r.conflictResolutions),
    textureProfile: readTexture(r.textureProfile) ?? base.textureProfile,
    menCutDetails: readMenCut(r.menCutDetails) ?? base.menCutDetails,
    ...readRoller(r.rollerSet),
    ...readColorState(r),
    inspirationRefs: readInspirationRefs(r.inspirationRefs),
    practice: r.practice === true,
    ...(typeof r.serviceId === 'number' ? { selectedServiceId: r.serviceId } : {}),
    services: readServices(r),
    ...readAllergy(r.allergy),
    riskClientAgreed: r.riskClientAgreed === true,
    signedRecord: r.locked ? storedPayload(r) : null,
  };
}

const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** Client photos never keep a link (it expires); at most five references. */
function cleanRefs(list: InspirationRef[]): InspirationRef[] {
  return list.slice(0, MAX_INSPIRATION_REFS).map((r) => ({
    kind: r.kind, id: r.id, title: r.title.trim(), imageUrl: r.kind === 'CLIENT_PHOTO' ? null : r.imageUrl,
  }));
}

export function readInspirationRefs(v: unknown): InspirationRef[] {
  if (!Array.isArray(v)) return [];
  return (v as Record<string, unknown>[])
    .filter((x) => x && typeof x === 'object' && (x.kind === 'LOOK' || x.kind === 'CLIENT_PHOTO') && typeof x.id === 'number')
    .map((x) => ({
      kind: x.kind as InspirationRef['kind'],
      id: x.id as number,
      title: text(x.title),
      imageUrl: x.kind === 'LOOK' && typeof x.imageUrl === 'string' && x.imageUrl ? x.imageUrl : null,
    }))
    .slice(0, MAX_INSPIRATION_REFS);
}

export function readResolutions(v: unknown): ConflictResolution[] {
  if (!Array.isArray(v)) return [];
  return (v as Record<string, unknown>[])
    .filter((x) => x && typeof x === 'object' && text(x.title))
    .map((x) => ({
      title: text(x.title),
      severity: text(x.severity) || 'Notice',
      outcome: (['RECOMMENDED', 'ALTERNATIVE', 'ACCEPTED_RISK'].includes(text(x.outcome)) ? text(x.outcome) : 'RECOMMENDED') as ResolutionOutcome,
      agreed: text(x.agreed),
      at: text(x.at),
    }));
}

export function readTexture(v: unknown): TextureProfile | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  return { curlPattern: text(m.curlPattern), damageLevel: text(m.damageLevel), heatHistory: text(m.heatHistory) };
}

export function readMenCut(v: unknown): MenCutDetails | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  const raw = m.topLengthInches;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : null;
  return {
    guardSides: text(m.guardSides), guardBack: text(m.guardBack), guardTop: text(m.guardTop), fadeHeight: text(m.fadeHeight),
    fadeStart: text(m.fadeStart), neckline: text(m.neckline), topLengthInches: n != null && Number.isFinite(n) ? n : null, notes: text(m.notes),
  };
}

export function readRollerSet(v: unknown): RollerSet | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  return {
    planned: m.planned !== false,
    foam: m.foam === 'YES' || m.foam === 'NO' ? m.foam : null,
    expectations: text(m.expectations),
    declinedStatement: text(m.declinedStatement),
    clientAgreed: m.clientAgreed === true,
  };
}

function readRoller(v: unknown): Partial<ConsultState> {
  const r = readRollerSet(v);
  if (!r) return {};
  return { rollerSetSwitch: r.planned, rollerFoam: r.foam, rollerExpectations: r.expectations || ROLLER_EXPECTATIONS, rollerClientAgreed: !!r.clientAgreed };
}

/**
 * Keeps the clarity score in line with the risks on screen (the app does the same): with a Critical risk it is at most
 * 69 (Critical Chemistry Conflict); when the worst is a Warning, at most 84 (Moderate Compromise).
 */
export function alignScore(score: number, conflicts: Conflict[]): number {
  const sev = conflicts.map((c) => (c.severity || '').trim().toLowerCase());
  let out = Math.min(100, Math.max(0, score));
  if (sev.includes('critical')) out = Math.min(out, 69);
  else if (sev.some((x) => x === 'warning' || x === 'high')) out = Math.min(out, 84);
  return out;
}

/** Results of POST /ai/consultation/evaluate (ConsultationAiService._applyAiResults). */
export function applyAiResults(s: ConsultState, json: Record<string, unknown>): ConsultState {
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  const strList = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)) : null);
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const conflicts: Conflict[] = Array.isArray(json.detectedConflicts)
    ? (json.detectedConflicts as Record<string, unknown>[]).map((c) => ({
        title: str(c?.title) ?? 'Safety Notice',
        severity: str(c?.severity) ?? 'Notice',
        desc: str(c?.desc) ?? '',
        action: str(c?.action) ?? '',
      }))
    : [];
  const score = alignScore(Math.round(num(json.clarityScore) ?? 88), [...conflicts, ...ruleConflicts(s)]);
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
    aiDietSuggestions: diet ? plantBasedOnly(diet, s.language).items : s.aiDietSuggestions,
    aiTreatmentSuggestions: treatments ?? s.aiTreatmentSuggestions,
    aiClientSummary: clientSummary || s.aiClientSummary,
    analysisSource: 'AI',
    isIssuesEditedByStylist: false,
    isWhatToDoEditedByStylist: false,
    isDietEditedByStylist: false,
    isTreatmentEditedByStylist: false,
    isAiEvaluating: false,
    aiPlanPending: false,
    aiPlanFailed: false,
    hasAiEvaluated: true,
    isAiKeyMissing: false,
    aiError: null,
  };
}

/** The supervisor approved the student's consultation: use their (possibly corrected) results. */
/**
 * Split analysis, second half: only the plan fields (formula, products, upkeep, buckets, diet, home care) are taken,
 * so anything the stylist changed on the first half meanwhile stays. A missing plan keeps today's defaults.
 */
export function applyAiPlan(s: ConsultState, core: Record<string, unknown>, plan: Record<string, unknown> | null): ConsultState {
  const full = applyAiResults(s, { ...core, ...(plan ?? {}) });
  return {
    ...s,
    agreedFormula: full.agreedFormula,
    prescribedProducts: full.prescribedProducts,
    maintenanceCycle: full.maintenanceCycle,
    bucketSummary: full.bucketSummary ?? s.bucketSummary,
    aiDietSuggestions: full.aiDietSuggestions,
    aiTreatmentSuggestions: full.aiTreatmentSuggestions,
    aiPlanPending: false,
    aiPlanFailed: !plan,
  };
}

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
  if (Array.isArray(c.conflictResolutions)) n.conflictResolutions = readResolutions(c.conflictResolutions);
  const tex = readTexture(c.textureProfile);
  if (tex) n.textureProfile = tex;
  const cut = readMenCut(c.menCutDetails);
  if (cut) n.menCutDetails = cut;
  const zones = readColorZones(c.colorZones);
  if (zones) n.colorZones = zones;
  if (typeof c.colorTargetLevel === 'number') n.colorTargetLevel = c.colorTargetLevel;
  if (typeof c.applicationOrder === 'string') n.applicationOrder = c.applicationOrder;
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
    conflictResolutions: 'what was agreed',
    textureProfile: 'texture',
    menCutDetails: 'cut details',
    colorZones: 'color zones',
    colorTargetLevel: 'target level',
    applicationOrder: 'application order',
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
  return v === 'critical' ? 'danger' : v === 'warning' || v === 'high' ? 'warn' : 'info';
}
