// Client feature: shared data helpers (salons, bookings, location) and small UI pieces.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, LocateFixed, Star } from 'lucide-react';
import { api, serverUrl } from '@/lib/api';
import { shortDate, time12 } from '@/lib/format';
import type { Booking, Category, Salon, Service } from '@/lib/types';
import { Card, Modal, Spinner, useToast } from '@/components/ui';
import './client.css';

// ------------------------------------------------------------------ query keys

export const QK = {
  salons: (lat?: number, lng?: number) => ['client', 'salons', lat ?? null, lng ?? null] as const,
  services: (salonId?: number | null) => ['client', 'services', salonId ?? null] as const,
  allServices: ['client', 'services', 'all'] as const,
  categories: ['client', 'categories'] as const,
  bookings: ['client', 'bookings'] as const,
  waitlist: ['client', 'waitlist'] as const,
  journey: ['client', 'journey'] as const,
};

// ------------------------------------------------------------------ location (only when the person allows it)

type Coords = { lat: number; lng: number };
let coords: Coords | null = null;
let checkedPermission = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function useCoords(): Coords | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => coords,
  );
}

/** Asks the browser for an approximate location (the browser shows its own permission prompt). */
export function locate(): Promise<Coords | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        coords = { lat: Number(p.coords.latitude.toFixed(4)), lng: Number(p.coords.longitude.toFixed(4)) };
        emit();
        resolve(coords);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 10 * 60 * 1000 },
    );
  });
}

/** Uses location silently only when the person already allowed it for this site. Never prompts. */
function locateIfAllowed() {
  if (checkedPermission || coords) return;
  checkedPermission = true;
  try {
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((s) => {
        if (s.state === 'granted') void locate();
      })
      .catch(() => {});
  } catch {
    /* no permissions API */
  }
}

let askedOnHome = false;

/**
 * On the client's Home: find the nearest studio automatically. Uses location right away when already allowed,
 * asks once per visit when the browser hasn't asked yet, and never asks again after the person said no.
 */
export function useAutoLocate() {
  useEffect(() => {
    if (askedOnHome || coords) return;
    askedOnHome = true;
    checkedPermission = true;
    try {
      if (!navigator.permissions?.query) {
        void locate();
        return;
      }
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((s) => {
          if (s.state !== 'denied') void locate();
        })
        .catch(() => void locate());
    } catch {
      /* no geolocation */
    }
  }, []);
}

/** Active salons, nearest first when location is allowed (otherwise without distance). */
export function useSalons() {
  const c = useCoords();
  useEffect(() => locateIfAllowed(), []);
  return useQuery({
    queryKey: QK.salons(c?.lat, c?.lng),
    queryFn: () => api.get<Salon[]>(`/catalog/salons${c ? `?lat=${c.lat}&lng=${c.lng}` : ''}`),
    placeholderData: keepPreviousData,
  });
}

// ------------------------------------------------------------------ the client's chosen salon (remembered in this browser)

const SALON_KEY = 'vela.client.salonId';

export function savedSalonId(): number | null {
  try {
    const v = Number(localStorage.getItem(SALON_KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function saveSalonId(id: number) {
  try {
    localStorage.setItem(SALON_KEY, String(id));
  } catch {
    /* private mode */
  }
}

/** Saved choice, else the nearest, else the account's salon, else the first. */
export function pickSalon(all: Salon[], chosenId: number | null, accountSalonId?: number | null): Salon | null {
  if (!all.length) return null;
  return (
    (chosenId != null ? all.find((s) => s.salonId === chosenId) : undefined) ??
    (all[0].distanceMiles != null ? all[0] : undefined) ??
    all.find((s) => s.salonId === accountSalonId) ??
    all[0]
  );
}

export function distanceLabel(s: Salon): string {
  const m = s.distanceMiles;
  if (m == null) return '';
  return m < 0.1 ? 'nearby' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi`;
}

/** "Open now · until 7:00 PM", "Today 9:00 AM – 7:00 PM", "Closed today". */
export function todayLabel(s: Salon): string {
  if (!s.todayOpen || !s.todayClose) return 'Closed today';
  return s.openNow ? `Open now · until ${time12(s.todayClose)}` : `Today ${time12(s.todayOpen)} – ${time12(s.todayClose)}`;
}

export function directionsUrl(s: Salon): string {
  const q = s.latitude != null && s.longitude != null ? `${s.latitude},${s.longitude}` : encodeURIComponent(`${s.name} ${s.address ?? ''}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function telUrl(phone?: string | null): string | null {
  const p = (phone ?? '').replace(/[^0-9+]/g, '');
  return p ? `tel:${p}` : null;
}

// ------------------------------------------------------------------ services

/** Active services for a salon: featured, then popular, then by name. */
export async function fetchServices(salonId?: number | null): Promise<Service[]> {
  const list = await api.get<Service[]>(`/catalog/services${salonId && salonId > 0 ? `?salonId=${salonId}` : ''}`);
  return list
    .filter((s) => s.active)
    .sort((a, b) => {
      if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
      if (!!a.popular !== !!b.popular) return a.popular ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export async function fetchCategories(): Promise<string[]> {
  const list = await api.get<Category[]>('/catalog/categories');
  return list
    .filter((c) => c.active !== false)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map((c) => c.name);
}

/** There is no single-service endpoint; the full menu is loaded and searched (same as the mobile app). */
export function useService(id: number | null) {
  const all = useQuery({ queryKey: QK.allServices, queryFn: () => api.get<Service[]>('/catalog/services'), enabled: id != null });
  return { ...all, data: all.data ? (all.data.find((s) => s.id === id) ?? null) : undefined };
}

export const priceOf = (s: Service) => s.discountPrice ?? s.price;

/** Service photo URL (same rule as the shared Thumb): server images or https only. */
export function photoSrc(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('/catalog/images/')) return serverUrl(url);
  return /^https:\/\//.test(url) ? url : null;
}

// ------------------------------------------------------------------ bookings

export const fetchMyBookings = () => api.get<Booking[]>('/catalog/bookings/mine');

/** When the visit starts: the server's exact instant (salon time zone applied). */
export function bookingStart(b: Booking): number {
  if (b.startsAt) {
    const t = Date.parse(b.startsAt);
    if (!Number.isNaN(t)) return t;
  }
  const [y, m, d] = b.bookingDate.split('-').map(Number);
  const [h, min] = (b.startTime ?? '0:0').split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, min || 0).getTime();
}

/** Booked or in the chair, and not more than 3 hours past the start. */
export function isUpcoming(b: Booking): boolean {
  return (b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS') && bookingStart(b) > Date.now() - 3 * 3600 * 1000;
}

/** "Tue, Nov 10 · 2:30 PM" in the salon's own calendar. */
export function whenLabel(b: { bookingDate: string; startTime: string }): string {
  return `${shortDate(b.bookingDate)} · ${time12(b.startTime)}`;
}

export function statusLabel(b: Booking): string {
  if (b.paymentStatus === 'EXPIRED' && b.status === 'CANCELLED') return 'Not paid in time';
  if (b.paymentStatus === 'PENDING' && b.status !== 'CANCELLED') return 'Waiting for payment';
  if (b.noShow) return 'Missed';
  if (b.lateCancel) return 'Late cancel';
  switch (b.status) {
    case 'CONFIRMED':
      return 'Booked';
    case 'IN_PROGRESS':
      return 'In chair';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return b.status;
  }
}

/** /app/book link with only the parameters that are set. */
export function bookLink(p: { serviceId?: number | null; packageId?: number | null; salonId?: number | null; date?: string | null; reschedule?: string | null; stylistId?: number | null }): string {
  const q = new URLSearchParams();
  if (p.packageId != null) q.set('packageId', String(p.packageId));
  else if (p.serviceId != null) q.set('serviceId', String(p.serviceId));
  if (p.salonId != null) q.set('salonId', String(p.salonId));
  if (p.date) q.set('date', p.date);
  if (p.reschedule) q.set('reschedule', p.reschedule);
  if (p.stylistId != null) q.set('stylistId', String(p.stylistId));
  const s = q.toString();
  return `/app/book${s ? `?${s}` : ''}`;
}

// ------------------------------------------------------------------ small UI

export function BackLink({ to, label = 'Back' }: { to: string; label?: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="btn btn-text"
      style={{ paddingLeft: 0, marginBottom: 8 }}
      onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(to))}
    >
      <ArrowLeft size={18} /> {label}
    </button>
  );
}

export function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  const n = Math.round(value);
  return (
    <span className="cl-stars" role="img" aria-label={label ?? `${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= n ? 'on' : ''} fill={i <= n ? 'currentColor' : 'none'} aria-hidden="true" />
      ))}
    </span>
  );
}

/** Studio list (nearest first when location is allowed); returns the choice and remembers it. */
export function SalonPicker({
  open, onClose, salons, selectedId, onPick,
}: { open: boolean; onClose: () => void; salons: Salon[]; selectedId?: number | null; onPick: (s: Salon) => void }) {
  const toast = useToast();
  const [locating, setLocating] = useState(false);
  const located = salons.some((s) => s.distanceMiles != null);
  async function nearMe() {
    setLocating(true);
    const c = await locate();
    setLocating(false);
    if (!c) toast('Location is off for Vela Muse. You can turn it on in your browser settings.', true);
  }
  return (
    <Modal open={open} onClose={onClose} title="Choose a salon">
      <div className="row between wrap" style={{ marginBottom: 10 }}>
        <p className="small muted">{located ? 'Nearest first' : 'Turn on location to see the nearest salon first'}</p>
        {!located && (
          <button className="btn btn-text btn-sm" disabled={locating} onClick={nearMe}>
            <LocateFixed size={16} /> {locating ? 'Finding you…' : 'Near me'}
          </button>
        )}
      </div>
      {!salons.length ? (
        <Spinner />
      ) : (
        <div className="stack">
          {salons.map((s) => {
            const sel = s.salonId === selectedId;
            return (
              <Card
                key={s.salonId}
                className={`tight ${sel ? 'cl-selected' : ''}`}
                onClick={() => {
                  saveSalonId(s.salonId);
                  onPick(s);
                  onClose();
                }}
              >
                <div className="row-top">
                  <div className="grow">
                    <p className="bold">{s.name}</p>
                    {s.address && <p className="small muted">{s.address}</p>}
                    <p className="small bold" style={{ marginTop: 4, color: s.openNow ? 'var(--ok-text)' : 'var(--muted)' }}>{todayLabel(s)}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {distanceLabel(s) && <p className="bold">{distanceLabel(s)}</p>}
                    {sel && (
                      <span className="row tiny bold" style={{ gap: 4, color: 'var(--ok-text)' }}>
                        <CheckCircle2 size={16} /> Selected
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
