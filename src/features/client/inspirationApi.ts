// Style gallery (looks set by Vela Muse or a studio) and the client's inspiration board: types, server calls
// and picture links. Used by the client's Inspiration page, the Home & packages "Style gallery" tab and
// consultation step 03.
import { api, serverUrl } from '@/lib/api';

export type LookAudience = 'Women' | 'Men' | 'Unisex';

export interface Look {
  id: number;
  /** null = every studio */
  salonId: number | null;
  salonName?: string | null;
  title: string;
  /** "/catalog/images/<id>" or an https link */
  imageUrl: string | null;
  category: string;
  audience: LookAudience | string;
  length: string;
  tags: string[];
  description?: string | null;
  active: boolean;
  sortOrder: number;
  /** Manage list only: false = set by Vela Muse for every studio (read-only for managers). */
  canEdit?: boolean;
  savedByClients?: number;
}

export interface StyleGallery {
  looks: Look[];
  categories: string[];
  audiences: string[];
  lengths: string[];
}

export interface BoardItem {
  id: number;
  kind: 'PHOTO' | 'LOOK';
  title: string;
  note?: string | null;
  /** PHOTO: a signed link that lasts an hour (refetch the board for fresh ones). LOOK: the gallery picture. */
  imageUrl: string | null;
  lookId?: number | null;
  category?: string | null;
  createdAt?: string | null;
}

export interface ClientBoard {
  found: boolean;
  clientName?: string | null;
  items: BoardItem[];
}

export interface LookInput {
  salonId: number | null;
  title: string;
  imageUrl: string;
  category: string;
  audience: string;
  length: string;
  /** comma-separated */
  tags: string;
  description: string | null;
  active: boolean;
  sortOrder: number;
}

export const STYLE_CATEGORIES = ['Haircut', 'Color', 'Texture & curls', 'Styling', 'Braids & updos', "Men's grooming"];
export const STYLE_AUDIENCES: LookAudience[] = ['Women', 'Men', 'Unisex'];
export const STYLE_LENGTHS = ['Short', 'Medium', 'Long', 'Any'];

export const MAX_BOARD_PHOTOS = 10;
export const MAX_BOARD_LOOKS = 30;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const IQK = {
  gallery: (salonId: number | null, category: string, audience: string, q: string) => ['styles', 'public', salonId, category, audience, q] as const,
  manage: (salonId: number | null) => ['styles', 'manage', salonId] as const,
  board: ['inspiration', 'mine'] as const,
  client: (email: string) => ['inspiration', 'client', email] as const,
};

const enc = encodeURIComponent;

function query(params: Record<string, string | number | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v != null && String(v).trim() !== '')
    .map(([k, v]) => `${k}=${enc(String(v).trim())}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export const inspoApi = {
  gallery: (p: { salonId?: number | null; category?: string; audience?: string; q?: string }) =>
    api.get<StyleGallery>(`/public/styles${query({ salonId: p.salonId, category: p.category, audience: p.audience, q: p.q })}`, { auth: false }),
  manage: (salonId: number | null) => api.get<Look[]>(`/styles/manage${query({ salonId })}`),
  create: (body: LookInput) => api.post<Look>('/styles', body),
  update: (id: number, body: LookInput) => api.put<Look>(`/styles/${id}`, body),
  remove: (id: number) => api.del<unknown>(`/styles/${id}`),
  board: () => api.get<BoardItem[]>('/me/inspiration'),
  addPhoto: (file: File, note: string) => {
    const form = new FormData();
    form.append('file', file);
    if (note.trim()) form.append('note', note.trim());
    return api.upload<BoardItem>('/me/inspiration/photos', form);
  },
  saveLook: (lookId: number, note?: string) => api.post<BoardItem>('/me/inspiration/looks', { lookId, ...(note && note.trim() ? { note: note.trim() } : {}) }),
  removeItem: (id: number) => api.del<unknown>(`/me/inspiration/${id}`),
  clientBoard: (email: string) => api.get<ClientBoard>(`/inspiration/client${query({ email })}`),
};

/** Gallery picture: server images or https links only. */
export function lookSrc(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('/catalog/images/')) return serverUrl(url);
  return /^https:\/\//.test(url) ? url : null;
}

/** Board picture: the client's signed photo link, or the look's picture. */
export function boardSrc(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('/public/inspiration/')) return serverUrl(url);
  return lookSrc(url);
}

/** "Women · Long · Color" style line for a look. */
export const lookMeta = (l: Pick<Look, 'category' | 'audience' | 'length'>) =>
  [l.category, l.audience, l.length && l.length !== 'Any' ? l.length : ''].filter(Boolean).join(' · ');

/** Problem with a photo before upload (null = fine). */
export function photoProblem(f: File): string | null {
  if (!PHOTO_TYPES.includes(f.type)) return 'Please choose a JPEG, PNG or WebP photo.';
  if (f.size > MAX_PHOTO_BYTES) return 'This photo is larger than 5 MB. Please pick a smaller one.';
  return null;
}
