// HTTP client for the VELA server (/api/v1). Every response is { success, message, data }.

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';
export const API_ROOT = `${BASE}/api/v1`;

const TOKEN_KEY = 'vela.token';
const REMEMBER_KEY = 'vela.remember';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function store(remember: boolean): Storage {
  return remember ? localStorage : sessionStorage;
}

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string, remember: boolean) {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      store(remember).setItem(TOKEN_KEY, token);
      localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    } catch {
      /* private mode: the session lasts for this tab only */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

/** Stable id for this browser, sent as X-Device-* headers (the server lists signed-in devices). */
export function deviceInfo() {
  let id = '';
  try {
    id = localStorage.getItem('vela.deviceId') ?? '';
    if (!id) {
      id = 'WEB-' + crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
      localStorage.setItem('vela.deviceId', id);
    }
  } catch {
    id = 'WEB-SESSION';
  }
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'Web';
  return { deviceUniqueId: id, deviceName: `${browser} on ${os}`, deviceModel: browser, deviceType: 'WEB', osVersion: os, appVersion: '1.0.0-web' };
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

/** Called when the server answers 402: subscriptions are required and this person's plan doesn't cover it. */
let onPaymentRequired: ((message: string) => void) | null = null;
export function setPaymentRequiredHandler(fn: ((message: string) => void) | null) {
  onPaymentRequired = fn;
}

type Opts = { auth?: boolean; signal?: AbortSignal };

async function request<T>(method: string, path: string, body?: unknown, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const d = deviceInfo();
  headers['X-Device-Id'] = d.deviceUniqueId;
  headers['X-Device-Name'] = d.deviceName;
  headers['X-Device-Model'] = d.deviceModel;
  headers['X-Device-Type'] = d.deviceType;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (opts.auth !== false) {
    const t = tokenStore.get();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  let res: Response;
  try {
    res = await fetch(`${API_ROOT}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const text = await res.text();
  let json: { success?: boolean; message?: string; data?: unknown; error?: string } = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON */
  }
  if (!res.ok || json.success === false) {
    if (res.status === 401 && opts.auth !== false && onUnauthorized) onUnauthorized();
    const msg = json.message || json.error || (res.status === 403 ? "You don't have access to that." : `Something went wrong (${res.status}).`);
    if (res.status === 402 && onPaymentRequired) onPaymentRequired(msg);
    throw new ApiError(msg, res.status);
  }
  return json.data as T;
}

export const api = {
  get: <T>(path: string, opts?: Opts) => request<T>('GET', path, undefined, opts),
  post: <T>(path: string, body?: unknown, opts?: Opts) => request<T>('POST', path, body ?? {}, opts),
  put: <T>(path: string, body?: unknown, opts?: Opts) => request<T>('PUT', path, body ?? {}, opts),
  patch: <T>(path: string, body?: unknown, opts?: Opts) => request<T>('PATCH', path, body ?? {}, opts),
  del: <T>(path: string, opts?: Opts) => request<T>('DELETE', path, undefined, opts),
  upload: <T>(path: string, form: FormData, opts?: Opts) => request<T>('POST', path, form, opts),
};

/** Full URL for a server path (images, signed links). */
export function serverUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith('/api/')) return `${BASE}${path}`;
  return `${API_ROOT}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Something went wrong. Please try again.';
}
