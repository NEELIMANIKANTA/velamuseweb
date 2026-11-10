import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Copy, KeyRound, Pencil, PlusCircle, Receipt, Search, Shield, Trash2, UserSearch, Users, X,
} from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { ago, ROLE_LABEL } from '@/lib/format';
import type { User } from '@/lib/types';
import { Avatar, Chips, Empty, ErrorState, Modal, PageHeader, Pill, Spinner, useToast, type Tone } from '@/components/ui';
import './admin.css';

type Op = 'CREATE' | 'UPDATE' | 'DELETE' | 'AUTH' | 'SECURITY';
type Cat = 'ALL' | 'USER_MANAGEMENT' | 'STUDIO_MANAGEMENT' | 'AUTHENTICATION' | 'PERSONA_SWITCH' | 'SYSTEM_GOVERNANCE';

interface AuditLogRow {
  auditId: number;
  operationType: Op;
  category: Exclude<Cat, 'ALL'>;
  action: string;
  description?: string | null;
  actorUserId?: number | null;
  actorEmail?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  targetEntity?: string | null;
  targetId?: string | null;
  targetName?: string | null;
  ipAddress?: string | null;
  deviceName?: string | null;
  details?: string | null;
  success: boolean;
  createdAt: string;
}

interface AuditPage {
  logs: AuditLogRow[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  summaryStats?: { totalLogs: number; createCount: number; updateCount: number; deleteCount: number; authCount: number; securityCount: number };
}

const OP_TONE: Record<string, Tone> = { CREATE: 'ok', UPDATE: 'warn', DELETE: 'danger', AUTH: 'info', SECURITY: 'dark' };
const OP_ICON: Record<string, ReactNode> = {
  CREATE: <PlusCircle size={18} />, UPDATE: <Pencil size={18} />, DELETE: <Trash2 size={18} />, AUTH: <KeyRound size={18} />, SECURITY: <Shield size={18} />,
};
const CAT_LABEL: Record<string, string> = {
  USER_MANAGEMENT: 'Users', STUDIO_MANAGEMENT: 'Studios', AUTHENTICATION: 'Auth', PERSONA_SWITCH: 'Personas', SYSTEM_GOVERNANCE: 'System',
};
const PAGE_SIZES = [10, 25, 50, 100];

/** Device shown for a log: the recorded device, one named in the details, or a fallback (same rule as the app). */
function displayDevice(l: AuditLogRow): string {
  if (l.deviceName && l.deviceName.trim()) return l.deviceName.trim();
  const m = l.details?.match(/(?:Device|Hardware|deviceModel|deviceName|Model)[:=]\s*([^\n,;}]+)/i);
  if (m?.[1]) return m[1].trim();
  return l.category === 'SYSTEM_GOVERNANCE' ? 'System Engine' : 'Mobile Device';
}

/** "USER_LOGIN_SUCCESS" -> "User login success" */
function actionLabel(a: string): string {
  const s = a.replace(/_/g, ' ').toLowerCase().trim();
  return s ? s[0].toUpperCase() + s.slice(1) : a;
}

function parseIso(iso: string): Date {
  return new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z');
}
const timeWithSeconds = (iso: string) => parseIso(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const usDate = (iso: string) => parseIso(iso).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });

/** Audit & security log (GET /audit-logs): filters, search, per-user filter, paging, details. */
export default function AuditLog() {
  const { user } = useAuth();
  const [op, setOp] = useState<Op | 'ALL'>('ALL');
  const [cat, setCat] = useState<Cat>('ALL');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [who, setWho] = useState<{ id: number; name?: string; email?: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useState<AuditLogRow | null>(null);

  // Same 350 ms pause as the app before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [searchText]);

  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (search) params.set('search', search);
  if (op !== 'ALL') params.set('operationType', op);
  if (cat !== 'ALL') params.set('category', cat);
  if (who) params.set('userId', String(who.id));

  const q = useQuery({
    queryKey: ['admin', 'audit', params.toString()],
    queryFn: () => api.get<AuditPage>(`/audit-logs?${params.toString()}`),
    placeholderData: keepPreviousData,
    enabled: hasRole(user, 'ROLE_ADMIN'),
  });

  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="Only platform admins can read the audit log." />;

  const d = q.data;
  const stats = d?.summaryStats;
  const total = d?.totalElements ?? 0;
  const totalPages = d?.totalPages ?? 0;
  const start = total === 0 ? 0 : page * size + 1;
  const end = Math.min(total, (page + 1) * size);

  const go = (p: number) => {
    setPage(Math.max(0, p));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pickOp = (v: Op | 'ALL') => {
    setOp(op === v ? 'ALL' : v);
    setPage(0);
  };

  const statItems: { label: string; n?: number; v: Op | 'ALL'; icon: ReactNode }[] = [
    { label: 'Total', n: stats?.totalLogs, v: 'ALL', icon: <Receipt size={18} /> },
    { label: 'Creates', n: stats?.createCount, v: 'CREATE', icon: OP_ICON.CREATE },
    { label: 'Updates', n: stats?.updateCount, v: 'UPDATE', icon: OP_ICON.UPDATE },
    { label: 'Deletes', n: stats?.deleteCount, v: 'DELETE', icon: OP_ICON.DELETE },
    { label: 'Auth & switch', n: stats?.authCount, v: 'AUTH', icon: OP_ICON.AUTH },
    { label: 'Security', n: stats?.securityCount, v: 'SECURITY', icon: OP_ICON.SECURITY },
  ];

  return (
    <>
      <PageHeader eyebrow="Admin" title="Audit log" sub="Record of sign-ins, role switches, user changes, and salon changes. Entries can't be edited." />

      <div className="adm-strip" role="group" aria-label="Filter by type">
        {statItems.map((s) => (
          <button key={s.v} type="button" className="adm-statbtn" aria-pressed={op === s.v} onClick={() => pickOp(s.v)}>
            <span className="adm-ico" style={{ width: 34, height: 34 }} aria-hidden="true">{s.icon}</span>
            <span>
              <span className="n num" style={{ display: 'block' }}>{s.n ?? '–'}</span>
              <span className="l" style={{ display: 'block' }}>{s.label}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="row wrap" style={{ gap: 10, margin: '16px 0 10px' }}>
        <div className="adm-search">
          <Search size={17} aria-hidden="true" />
          <input className="input" type="search" aria-label="Search audit log" placeholder="Search action, email, device, target" value={searchText}
            onChange={(e) => setSearchText(e.target.value)} />
        </div>
        <button className={`btn ${who ? 'btn-gold' : 'btn-ghost'}`} onClick={() => setPicking(true)}>
          <UserSearch size={17} /> {who ? `User #${who.id}` : 'Filter by user'}
        </button>
      </div>

      <Chips<Cat>
        label="Category"
        value={cat}
        onChange={(v) => { setCat(v); setPage(0); }}
        options={[{ value: 'ALL', label: 'All categories' }, ...Object.entries(CAT_LABEL).map(([value, label]) => ({ value: value as Cat, label }))]}
      />

      {who && (
        <div className="banner info" style={{ marginTop: 12, alignItems: 'center' }}>
          <Users size={16} aria-hidden="true" />
          <span className="grow small bold" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            Filtered by user: {who.name ?? `ID #${who.id}`}{who.email ? ` (${who.email})` : ''}
          </span>
          <button className="btn btn-text btn-sm" onClick={() => { setWho(null); setPage(0); }} aria-label="Clear user filter"><X size={15} /> Clear</button>
        </div>
      )}

      {total > 10 && (
        <div className="row between wrap" style={{ gap: 10, margin: '14px 0 0' }}>
          <div>
            <p className="small bold">{total === 0 ? 'No records' : `Showing ${start}–${end} of ${total}`}</p>
            <p className="tiny muted">Page {page + 1} of {totalPages || 1}</p>
          </div>
          <label className="row small" style={{ gap: 8 }}>
            <span className="muted">Per page</span>
            <select className="select" style={{ width: 'auto', minHeight: 38 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {q.isLoading ? (
          <Spinner />
        ) : q.error ? (
          <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} />
        ) : !d || d.logs.length === 0 ? (
          <Empty title="No audit entries found" message="Try a different search, type, category, or user filter." />
        ) : (
          <div className="table-wrap" style={{ opacity: q.isFetching ? 0.65 : 1 }} aria-busy={q.isFetching}>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">What happened</th>
                  <th scope="col">Who</th>
                  <th scope="col">Device</th>
                  <th scope="col">When</th>
                </tr>
              </thead>
              <tbody>
                {d.logs.map((l) => (
                  <tr key={l.auditId} className="clickable" tabIndex={0} onClick={() => setOpen(l)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(l); } }}>
                    <td>
                      <div className="stack" style={{ gap: 4 }}>
                        <Pill tone={OP_TONE[l.operationType] ?? 'neutral'}>{l.operationType}</Pill>
                        <span className="tiny muted">{CAT_LABEL[l.category] ?? l.category}</span>
                      </div>
                    </td>
                    <td style={{ minWidth: 240, maxWidth: 420 }}>
                      <p className="small bold">
                        {actionLabel(l.action)}
                        {!l.success && <Pill tone="danger">Failed</Pill>}
                      </p>
                      {l.description && <p className="tiny muted adm-clamp">{l.description}</p>}
                    </td>
                    <td style={{ minWidth: 160 }}>
                      <p className="small">{l.actorName ?? l.actorEmail ?? 'System'}</p>
                      {l.actorName && l.actorEmail && <p className="tiny muted">{l.actorEmail}</p>}
                    </td>
                    <td className="small" style={{ minWidth: 130 }}>{displayDevice(l)}</td>
                    <td className="small" style={{ whiteSpace: 'nowrap' }} title={`${usDate(l.createdAt)} ${timeWithSeconds(l.createdAt)}`}>{ago(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {total > 10 && (
        <nav className="row wrap" style={{ justifyContent: 'center', gap: 6, marginTop: 16 }} aria-label="Pages">
          <button className="btn btn-ghost btn-sm" disabled={!d?.hasPrevious} onClick={() => go(0)} aria-label="First page"><ChevronsLeft size={16} /><span className="hide-sm">First</span></button>
          <button className="btn btn-ghost btn-sm" disabled={!d?.hasPrevious} onClick={() => go(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /><span className="hide-sm">Prev</span></button>
          <span className="small bold" style={{ padding: '0 8px' }}>Page {page + 1} of {totalPages || 1}</span>
          <button className="btn btn-ghost btn-sm" disabled={!d?.hasNext} onClick={() => go(page + 1)} aria-label="Next page"><span className="hide-sm">Next</span><ChevronRight size={16} /></button>
          <button className="btn btn-ghost btn-sm" disabled={!d?.hasNext} onClick={() => go(Math.max(0, totalPages - 1))} aria-label="Last page"><span className="hide-sm">Last</span><ChevronsRight size={16} /></button>
        </nav>
      )}

      {picking && (
        <UserPicker
          selected={who?.id ?? null}
          onClose={() => setPicking(false)}
          onPick={(u) => {
            setWho(u);
            setPage(0);
            setPicking(false);
          }}
        />
      )}
      {open && <Detail log={open} onClose={() => setOpen(null)} onFilterUser={(u) => { setWho(u); setPage(0); setOpen(null); }} />}
    </>
  );
}

function UserPicker({ selected, onClose, onPick }: {
  selected: number | null; onClose: () => void; onPick: (u: { id: number; name?: string; email?: string } | null) => void;
}) {
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const users = useQuery({
    queryKey: ['admin', 'audit-users', term],
    queryFn: () => api.get<{ users: User[] }>(`/users?page=0&size=30${term ? `&search=${encodeURIComponent(term)}` : ''}`).then((r) => r.users ?? []),
    placeholderData: keepPreviousData,
  });
  return (
    <Modal open onClose={onClose} title="Filter by user" actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      <p className="small muted" style={{ marginBottom: 12 }}>Show actions done by, or done to, one person.</p>
      <div className="adm-search" style={{ marginBottom: 10 }}>
        <Search size={17} aria-hidden="true" />
        <input className="input" type="search" aria-label="Search users" placeholder="Search users by name, email, or role" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="list">
        <button type="button" className="list-row clickable" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', textAlign: 'left', font: 'inherit' }}
          aria-pressed={selected == null} onClick={() => onPick(null)}>
          <span className="avatar" style={{ background: 'var(--strong)', color: 'var(--on-strong)' }} aria-hidden="true"><Users size={18} /></span>
          <span className="grow bold">All users (clear user filter)</span>
          {selected == null && <Pill tone="dark">Selected</Pill>}
        </button>
        {users.isLoading ? (
          <Spinner />
        ) : users.error ? (
          <p className="small" style={{ padding: 12, color: 'var(--danger-text)' }}>{errorText(users.error)}</p>
        ) : (users.data ?? []).length === 0 ? (
          <p className="small muted" style={{ padding: 16, textAlign: 'center' }}>No users match that search.</p>
        ) : (
          (users.data ?? []).map((u) => (
            <button key={u.userId} type="button" className="list-row clickable" aria-pressed={selected === u.userId}
              style={{ width: '100%', background: 'none', border: 0, color: 'inherit', textAlign: 'left', font: 'inherit' }}
              onClick={() => onPick({ id: u.userId, name: u.fullName, email: u.email })}>
              <Avatar name={u.fullName} url={u.avatarUrl} size={38} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: 'block' }}>{u.fullName}</span>
                <span className="tiny muted" style={{ display: 'block', overflowWrap: 'anywhere' }}>{u.email} · {ROLE_LABEL[u.activeRole] ?? u.activeRole}</span>
              </span>
              {selected === u.userId && <Pill tone="dark">Selected</Pill>}
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}

function Detail({ log, onClose, onFilterUser }: {
  log: AuditLogRow; onClose: () => void; onFilterUser: (u: { id: number; name?: string; email?: string }) => void;
}) {
  const toast = useToast();
  const device = displayDevice(log);
  async function copy() {
    try {
      await navigator.clipboard.writeText(log.details ?? '');
      toast('Details copied');
    } catch {
      toast("Couldn't copy. Select the text instead.", true);
    }
  }
  const rows: [string, string][] = [
    ['Actor email', log.actorEmail ?? 'System / Anonymous'],
    ...(log.actorName ? [['Actor name', log.actorName] as [string, string]] : []),
    ...(log.actorRole ? [['Actor role', ROLE_LABEL[log.actorRole] ?? log.actorRole] as [string, string]] : []),
    ...(log.targetEntity ? [['Target', `${log.targetEntity}${log.targetId ? ` #${log.targetId}` : ''}`] as [string, string]] : []),
    ...(log.targetName ? [['Target name', log.targetName] as [string, string]] : []),
    ['Device / client', device],
    ...(log.deviceName && log.deviceName.trim() && log.deviceName.trim() !== device ? [['Device model', log.deviceName] as [string, string]] : []),
    ...(log.ipAddress ? [['Source IP', log.ipAddress] as [string, string]] : []),
    ['Result', log.success ? 'Succeeded' : 'Failed'],
    ['Time', timeWithSeconds(log.createdAt)],
    ['Date', usDate(log.createdAt)],
  ];
  return (
    <Modal open wide onClose={onClose} title={actionLabel(log.action)}
      actions={<>
        {log.actorUserId != null && (
          <button className="btn btn-ghost" onClick={() => onFilterUser({ id: log.actorUserId!, name: log.actorName ?? undefined, email: log.actorEmail ?? undefined })}>
            <UserSearch size={16} /> More from this user
          </button>
        )}
        <button className="btn btn-primary" onClick={onClose}>Close</button>
      </>}>
      <div className="row wrap" style={{ gap: 6, marginBottom: 14 }}>
        <Pill tone={OP_TONE[log.operationType] ?? 'neutral'}>{log.operationType}</Pill>
        <Pill tone="neutral">{CAT_LABEL[log.category] ?? log.category}</Pill>
        <Pill tone="neutral">#{log.auditId}</Pill>
        <Pill tone="neutral">{timeWithSeconds(log.createdAt)}</Pill>
        <Pill tone="info">{device}</Pill>
        {!log.success && <Pill tone="danger">Failed</Pill>}
      </div>
      <div className="stack">
        {log.description && (
          <div className="adm-box">
            <p className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>Summary</p>
            <p style={{ userSelect: 'text' }}>{log.description}</p>
          </div>
        )}
        <div className="adm-box">
          <p className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 }}>Who, where and when</p>
          <dl className="adm-kv">
            {rows.map(([k, v]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {log.details && (
          <div>
            <div className="row between" style={{ marginBottom: 6 }}>
              <p className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>Change details</p>
              <button className="btn btn-text btn-sm" onClick={copy}><Copy size={14} /> Copy</button>
            </div>
            <pre className="adm-code">{log.details}</pre>
          </div>
        )}
      </div>
    </Modal>
  );
}
