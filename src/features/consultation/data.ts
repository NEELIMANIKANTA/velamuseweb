// Server calls (same paths and bodies as ConsultationHistoryService / ConsultationAiService in the mobile app)
// and the per-tab draft store for consultations in progress.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { emptyState, type CaseRecord, type ChairStation, type ConsultState, type ServiceLite, type Supervision } from './model';

const enc = encodeURIComponent;

/** Version of the consent wording shown on step 09. Change it whenever the wording changes. */
export const CONSENT_VERSION = 'us-esign-2026-11-07';

export interface SignatureRecord {
  id: string;
  signedAt?: string | null;
  signedByName?: string | null;
  clientSignerName?: string | null;
  consentVersion?: string | null;
  photoConsent?: boolean;
  contentHash?: string | null;
  clientSignature?: string | null;
  stylistSignature?: string | null;
  signedIp?: string | null;
  signedDevice?: string | null;
  /** Set when a student (or a stylist whose work needs approval) did the consultation. */
  performerName?: string | null;
  performerConfirmedAt?: string | null;
  approvedByName?: string | null;
}

export interface Amendment {
  id: number;
  createdAt?: string;
  authorName?: string;
  authorRole?: string;
  reason?: string;
  changes?: Record<string, unknown> | null;
}

export interface AiConfig {
  provider?: string;
  hasGeminiKey?: boolean;
  hasOpenAiKey?: boolean;
  multimodalEnabled?: boolean;
}

/** GET /ai/status: whether staff can use the AI for this salon. message is shown as-is when it is off. */
/** When the client's next visit is due, from the consultation's upkeep plan (GET /consultations/{id}/next-visit). */
export interface NextVisit {
  consultationId: string;
  clientEmail?: string | null;
  clientName?: string | null;
  clientHasAccount?: boolean;
  serviceId: number | null;
  serviceName?: string | null;
  stylistId: number | null;
  stylistName?: string | null;
  salonId: number | null;
  weeks: number | null;
  suggestedDate: string | null;
  booking: { id: string; date: string; startTime: string; serviceName: string; stylistName: string; when: string } | null;
  /** Client only (GET /me/next-visit). */
  dueDate?: string | null;
  booked?: boolean;
}

export interface AiStatus {
  enabled: boolean;
  reason: null | 'ADMIN_OFF' | 'SALON_OFF' | 'NO_KEY';
  message: string | null;
  provider?: string;
}

export const hasActiveKey = (c: AiConfig) => ((c.provider ?? '').toLowerCase().includes('open') ? !!c.hasOpenAiKey : !!c.hasGeminiKey);

const salonQuery = (salonId?: number | null) => (salonId != null ? `?salonId=${salonId}` : '');

export const consultApi = {
  list: (salonId?: number | null) => api.get<CaseRecord[]>(`/consultations${salonQuery(salonId)}`),
  save: (rec: CaseRecord) => api.post<CaseRecord>('/consultations', rec),
  sign: (id: string, body: Record<string, unknown>) => api.post<SignatureRecord>(`/consultations/${enc(id)}/sign`, body),
  signature: (id: string) => api.get<SignatureRecord>(`/consultations/${enc(id)}/signature`),
  amendments: (id: string) => api.get<Amendment[]>(`/consultations/${enc(id)}/amendments`),
  addAmendment: (id: string, reason: string, changes?: Record<string, unknown>) =>
    api.post<Amendment[]>(`/consultations/${enc(id)}/amendments`, { reason, changes: changes ?? null }),
  requestSupervision: (rec: CaseRecord) => api.post<Supervision>(`/consultations/${enc(rec.id)}/supervision`, rec),
  supervision: (id: string) => api.get<Supervision>(`/consultations/${enc(id)}/supervision`),
  pending: () => api.get<Supervision[]>('/consultations/supervision/pending'),
  decide: (id: string, approve: boolean, note?: string, edits?: Record<string, unknown>) =>
    api.post<Supervision>(`/consultations/${enc(id)}/supervision/decision`, {
      approve,
      ...(note != null ? { note } : {}),
      ...(edits != null ? { consultation: edits } : {}),
    }),
  chairs: (salonId?: number | null) => api.get<ChairStation[]>(`/consultations/chairs${salonQuery(salonId)}`),
  saveChair: (st: ChairStation) => api.put<ChairStation>(`/consultations/chairs/${st.chairNumber}`, st),
  chairCount: (salonId?: number | null) => api.get<number>(`/consultations/chairs/count${salonQuery(salonId)}`),
  nextVisit: (id: string) => api.get<NextVisit>(`/consultations/${enc(id)}/next-visit`),
  aiConfig: () => api.get<AiConfig>('/ai/config'),
  aiStatus: (salonId?: number | null) => api.get<AiStatus>(`/ai/status${salonQuery(salonId)}`),
  evaluate: (body: { prompt: string; images: string[]; photoConsent: boolean; consultationId: string; salonId?: number | null }) =>
    api.post<Record<string, unknown>>('/ai/consultation/evaluate', body),
  services: (salonId?: number | null) => api.get<ServiceLite[]>(`/catalog/services${salonId && salonId > 0 ? `?salonId=${salonId}` : ''}`),
  searchUsers: (q: string) => api.get<{ users: User[] }>(`/users?page=0&size=10&search=${enc(q)}`),
  // the client's summary of a signed consultation (print / PDF, email, text link)
  summary: (id: string) => api.get<ConsultSummary>(`/consultations/${enc(id)}/summary`),
  summaryLink: (id: string) => api.post<SummaryLink>(`/consultations/${enc(id)}/summary/link`),
  emailSummary: (id: string, to?: string) => api.post<SummaryLink>(`/consultations/${enc(id)}/summary/email`, to ? { to } : {}),
  textSummary: (id: string, phone?: string) => api.post<SummaryLink>(`/consultations/${enc(id)}/summary/text`, phone ? { phone } : {}),
  summarySent: (id: string) => api.get<SummarySent[]>(`/consultations/${enc(id)}/summary/sent`),
  revokeSummaryLinks: (id: string) => api.del<{ revoked: number }>(`/consultations/${enc(id)}/summary/links`),
  publicSummary: (token: string) => api.get<ConsultSummary>(`/public/consultation-summary/${enc(token)}`, { auth: false }),
};

/** What the client sees: the services, the agreed plan, colour formula, aftercare and who signed. Never the internal formula or photo notes. */
export interface ConsultSummary {
  id: string;
  salon: { name?: string | null; address?: string | null; phone?: string | null };
  clientName?: string | null;
  date?: string | null;
  signedOn?: string | null;
  services: { name: string; price?: number | null; durationMinutes?: number | null }[];
  totalPrice?: number | null;
  totalMinutes?: number | null;
  stylistName?: string | null;
  approvedBy?: string | null;
  clientSummary?: string | null;
  plan: { title: string; text: string }[];
  agreedFormula?: string | null;
  color?: { targetLevel?: number | null; zones: { name?: string | null; formula?: string | null; developer?: string | null; minutes?: number | null }[]; applicationOrder?: string | null } | null;
  menCut: { label: string; value: string }[];
  rollerSet?: string | null;
  whatToDoToday?: string | null;
  products: string[];
  treatments: string[];
  nutrition: string[];
  maintenanceCycle?: string | null;
  /** The stylist's notes for the client after the service. */
  stylistNotes?: string | null;
  risks: { severity: string; title: string; action?: string }[];
  signed: { clientSignerName?: string | null; professionalName?: string | null; at?: string | null; fingerprint?: string | null };
  linkExpiresAt?: string | null;
}

export interface SummaryLink {
  url: string;
  expiresAt: string;
  days: number;
  sentTo?: string;
}

export interface SummarySent {
  channel: 'LINK' | 'EMAIL' | 'TEXT';
  sentTo?: string | null;
  createdByName?: string | null;
  createdAt: string;
  expiresAt: string;
  active: boolean;
  views: number;
}

/** Empty chair, as the mobile app writes it when a service ends. */
export function openChair(n: number): ChairStation {
  return {
    chairNumber: n,
    stylistName: 'Station Available',
    clientName: 'Open Chair',
    clientEmail: '',
    service: 'Ready for Next Guest',
    servicePrice: 0,
    estimatedDurationMinutes: 60,
    stage: 'Idle / Ready',
    alert: 'Sanitized & Prepped',
    minutesElapsed: 0,
    hasConflict: false,
    isChairActive: false,
    startTime: null,
  };
}

/** Full floor: every chair 1..count, empty ones filled in. */
export async function chairGrid(salonId?: number | null): Promise<ChairStation[]> {
  const [count, stations] = await Promise.all([
    consultApi.chairCount(salonId).catch(() => 6),
    consultApi.chairs(salonId).catch(() => [] as ChairStation[]),
  ]);
  const n = count && count > 0 ? count : 6;
  const out: ChairStation[] = [];
  for (let i = 1; i <= n; i++) out.push(stations.find((s) => s.chairNumber === i) ?? openChair(i));
  return out;
}

// ------------------------------------------------------------------ drafts (this browser tab)
// The mobile app keeps a consultation in progress in memory. Here it is kept for the tab
// (survives a reload, cleared when the tab closes), so client details don't linger on shared salon devices.

const mem = new Map<string, ConsultState>();
const removed = new Set<string>();
const KEY = (id: string) => `vela.consult.${id}`;
const INDEX = 'vela.consult.drafts';

function readIndex(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(INDEX) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function writeIndex(ids: string[]) {
  try {
    sessionStorage.setItem(INDEX, JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}

export function loadDraft(id: string): ConsultState | null {
  const m = mem.get(id);
  if (m) return m;
  try {
    const raw = sessionStorage.getItem(KEY(id));
    if (!raw) return null;
    // Drafts saved by an older version may miss newer fields.
    const s: ConsultState = { ...emptyState(), ...(JSON.parse(raw) as Partial<ConsultState>), isAiEvaluating: false };
    mem.set(id, s);
    return s;
  } catch {
    return null;
  }
}

export function saveDraft(s: ConsultState) {
  if (removed.has(s.caseId)) return;
  mem.set(s.caseId, s);
  try {
    sessionStorage.setItem(KEY(s.caseId), JSON.stringify(s));
  } catch {
    // Too big for storage (photos): keep the answers, photos stay in memory for this page.
    try {
      sessionStorage.setItem(KEY(s.caseId), JSON.stringify({ ...s, inspirationImage: null, scalpImage: null, currentHairImage: null }));
    } catch {
      /* storage unavailable */
    }
  }
  const ids = readIndex();
  if (!ids.includes(s.caseId)) writeIndex([s.caseId, ...ids].slice(0, 20));
}

export function removeDraft(id: string) {
  removed.add(id);
  mem.delete(id);
  try {
    sessionStorage.removeItem(KEY(id));
  } catch {
    /* ignore */
  }
  writeIndex(readIndex().filter((x) => x !== id));
}

export function listDrafts(): ConsultState[] {
  return readIndex()
    .map((id) => loadDraft(id))
    .filter((s): s is ConsultState => !!s && !(s.isSignedAndLocked && !s.isChairActive))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export type Updater = (fn: (s: ConsultState) => ConsultState) => void;

/** State of one consultation in progress; every change is kept as a draft for this tab. */
export function useDraft(id: string, initial: ConsultState | null): [ConsultState | null, Updater, (s: ConsultState) => void] {
  const [state, setState] = useState<ConsultState | null>(initial);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state || removed.has(state.caseId)) return;
    mem.set(state.caseId, state);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saveDraft(state), 250);
    return () => window.clearTimeout(timer.current);
  }, [state]);
  useEffect(() => () => {
    const s = mem.get(id);
    if (s) saveDraft(s);
  }, [id]);
  const update = useCallback<Updater>((fn) => setState((prev) => (prev ? { ...fn(prev), updatedAt: Date.now() } : prev)), []);
  const replace = useCallback((s: ConsultState) => setState(s), []);
  return [state, update, replace];
}
