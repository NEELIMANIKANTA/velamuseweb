import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Mail, Save, Send, Server, Store } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { Banner, Card, Confirm, Empty, ErrorState, Field, Modal, PageHeader, Pill, Section, Spinner, Switch, useToast } from '@/components/ui';
import { EmailTemplates } from './EmailTemplates';
import './admin.css';

type Security = 'STARTTLS' | 'SSL' | 'NONE';

/** GET /admin/email/settings. The password is write-only: only whether one is saved, and a hint. */
export interface MailSettings {
  enabled: boolean;
  host: string | null;
  port: number | null;
  security: Security;
  username: string | null;
  hasPassword: boolean;
  passwordHint: string | null;
  fromAddress: string | null;
  fromName: string | null;
  replyTo: string | null;
  ready: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

type MailChanges = Partial<{
  host: string; port: number; security: Security; username: string; password: string; clearPassword: boolean;
  fromAddress: string; fromName: string; replyTo: string;
}>;

interface Draft {
  host: string;
  port: string;
  security: Security;
  username: string;
  password: string;
  clearPassword: boolean;
  fromAddress: string;
  fromName: string;
  replyTo: string;
}

const QK = ['admin', 'email', 'settings'] as const;
const STUDIOS_QK = ['admin', 'email', 'studios'] as const;

/** Where a settings form reads, saves and tests: the Vela Muse default or one studio. */
export interface Target {
  path: string;
  testPath: string;
  queryKey: readonly unknown[];
  id: string;
  /** Wording for the on/off switch. */
  who: string;
  /** What the on/off switch does, when not the Vela Muse default or a studio's own email. */
  note?: string;
  /** Turning it off: the message shown. */
  offToast?: string;
  /** When the save answer holds more than these settings (it is cached whole): the settings part of it. */
  pick?: (r: unknown) => MailSettings;
}

const DEFAULT_TARGET: Target = { path: '/admin/email/settings', testPath: '/admin/email/test', queryKey: QK, id: 'em', who: 'Vela Muse' };

const studioTarget = (salonId: number): Target => ({
  path: `/admin/email/studios/${salonId}`,
  testPath: `/admin/email/studios/${salonId}/test`,
  queryKey: ['admin', 'email', 'studio', salonId],
  id: `em${salonId}`,
  who: 'this studio',
});

/** GET /admin/email/studios */
interface StudioRow {
  salonId: number;
  salonName: string;
  hasOwn: boolean;
  ownReady: boolean;
  usesDefault: boolean;
  ready: boolean;
  fromAddress: string | null;
  fromName: string | null;
}

const SECURITY: { value: Security; label: string; sub: string; port?: number }[] = [
  { value: 'STARTTLS', label: 'STARTTLS', sub: 'Port 587 · most providers', port: 587 },
  { value: 'SSL', label: 'SSL', sub: 'Port 465', port: 465 },
  { value: 'NONE', label: 'None', sub: 'Local testing only' },
];

const PROVIDERS: { name: string; host: string; port: number; security: Security; note?: string }[] = [
  { name: 'Gmail / Google Workspace', host: 'smtp.gmail.com', port: 587, security: 'STARTTLS', note: 'Use an App Password, not your normal password.' },
  { name: 'Outlook / Office 365', host: 'smtp.office365.com', port: 587, security: 'STARTTLS' },
  { name: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, security: 'SSL' },
  { name: 'Brevo', host: 'smtp-relay.brevo.com', port: 587, security: 'STARTTLS', note: 'Use your SMTP key as the password.' },
  { name: 'Amazon SES', host: 'email-smtp.us-east-1.amazonaws.com', port: 587, security: 'STARTTLS', note: 'Change us-east-1 to your SES region.' },
];

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function draftFrom(s: MailSettings): Draft {
  return {
    host: s.host ?? '',
    port: s.port != null ? String(s.port) : '',
    security: s.security ?? 'STARTTLS',
    username: s.username ?? '',
    password: '',
    clearPassword: false,
    fromAddress: s.fromAddress ?? '',
    fromName: s.fromName ?? '',
    replyTo: s.replyTo ?? '',
  };
}

/** Only what changed. The password is only sent when something was typed. */
function changesOf(d: Draft, s: MailSettings): MailChanges {
  const out: MailChanges = {};
  const text = (k: 'host' | 'username' | 'fromAddress' | 'fromName' | 'replyTo') => {
    if (d[k].trim() !== (s[k] ?? '')) out[k] = d[k].trim();
  };
  text('host');
  text('username');
  text('fromAddress');
  text('fromName');
  text('replyTo');
  const port = d.port.trim() ? Number(d.port) : null;
  if (port != null && port !== s.port) out.port = port;
  if (d.security !== s.security) out.security = d.security;
  if (d.clearPassword) out.clearPassword = true;
  else if (d.password) out.password = d.password;
  return out;
}

/** Admin "Email": the mail server that sends password reset emails, a test button, and the email templates. */
export default function EmailSettings() {
  const { user } = useAuth();
  const admin = hasRole(user, 'ROLE_ADMIN');
  const q = useQuery({ queryKey: QK, queryFn: () => api.get<MailSettings>('/admin/email/settings'), enabled: admin });
  if (!admin) return <Empty title="Admins only" message="Only admins can change email settings." />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="Email" sub="The mail servers that send password reset emails, and what each email says." />
      <div className="stack-lg">
        <Section title="Vela Muse email (default)">
          {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : q.data && (
            <div className="stack-lg">
              <ServerCard s={q.data} target={DEFAULT_TARGET} />
              <TestCard s={q.data} target={DEFAULT_TARGET} defaultTo={user?.email ?? ''} />
            </div>
          )}
        </Section>
        <StudiosSection defaultTo={user?.email ?? ''} />
        <EmailTemplates />
      </div>
    </>
  );
}

function StatusPill({ s }: { s: MailSettings }) {
  if (s.ready) return <Pill tone="ok">Ready</Pill>;
  if (!s.enabled) return <Pill tone="neutral">Off</Pill>;
  return <Pill tone="warn">Not set up</Pill>;
}

export function ServerCard({ s, target, onSaved }: { s: MailSettings; target: Target; onSaved?: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [d, setD] = useState<Draft>(() => draftFrom(s));
  const [portErr, setPortErr] = useState<string | null>(null);
  const [fromErr, setFromErr] = useState<string | null>(null);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  // The form keeps unsaved typing when the on/off switch saves; it's refilled from the server after Save.

  const changes = useMemo(() => changesOf(d, s), [d, s]);
  const dirty = Object.keys(changes).length > 0;

  const toggle = useMutation({
    mutationFn: (on: boolean) => api.put<MailSettings>(target.path, { enabled: on }),
    onSuccess: (res, on) => {
      qc.setQueryData(target.queryKey, res);
      onSaved?.();
      const r = target.pick ? target.pick(res) : res;
      toast(!on ? target.offToast ?? "Emails are off. Password reset links won't be sent." : r.ready ? 'Emails are on.' : "Emails are on, but the server details aren't complete yet.");
    },
    onError: (e) => toast(errorText(e), true),
  });

  const save = useMutation({
    mutationFn: () => api.put<MailSettings>(target.path, changes),
    onSuccess: (res) => {
      qc.setQueryData(target.queryKey, res);
      onSaved?.();
      setD(draftFrom(target.pick ? target.pick(res) : res));
      toast('Email settings saved.');
    },
    onError: (e) => toast(errorText(e), true),
  });

  function submit() {
    setPortErr(null);
    setFromErr(null);
    const p = d.port.trim();
    if (p && (!/^\d+$/.test(p) || Number(p) < 1 || Number(p) > 65535)) return setPortErr('Use a number from 1 to 65535.');
    if (d.fromAddress.trim() && !looksLikeEmail(d.fromAddress)) return setFromErr('Enter an email address, like noreply@yoursalon.com.');
    save.mutate();
  }

  function pickSecurity(sec: Security) {
    const def = SECURITY.find((x) => x.value === sec)?.port;
    // Move the port along with the security choice when it's empty or still a common default.
    const p = d.port.trim();
    set({ security: sec, ...(def && (!p || ['25', '465', '587', '2525'].includes(p)) ? { port: String(def) } : {}) });
  }

  return (
    <Card>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', marginBottom: 16 }}>
        <span className="adm-ico" aria-hidden="true"><Server size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <p className="bold">Send emails</p>
            <StatusPill s={s} />
          </div>
          <p className="small muted" style={{ marginTop: 2 }}>
            {target.note ?? (target === DEFAULT_TARGET
              ? 'When on, people who forget their password can get a reset link by email. Studios without their own email use this one.'
              : "When on, this studio's people get their emails from this account. When off, they get them from the Vela Muse email.")}
          </p>
        </div>
        <Switch label="Send emails" checked={s.enabled} disabled={toggle.isPending} onChange={(v) => toggle.mutate(v)} />
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack">
          <div className="adm-hostport">
            <Field label="Mail server (SMTP)" htmlFor={`${target.id}-host`}>
              <input id={`${target.id}-host`} className="input adm-mono" autoComplete="off" spellCheck={false} placeholder="smtp.example.com" value={d.host}
                onChange={(e) => set({ host: e.target.value })} />
            </Field>
            <Field label="Port" htmlFor={`${target.id}-port`} error={portErr}>
              <input id={`${target.id}-port`} className="input" inputMode="numeric" placeholder="587" value={d.port} aria-invalid={!!portErr}
                onChange={(e) => set({ port: e.target.value.replace(/[^\d]/g, '').slice(0, 5) })} />
            </Field>
          </div>
          <div className="field">
            <span className="label" id={`${target.id}-sec`}>Security</span>
            <div className="adm-sec" role="group" aria-labelledby={`${target.id}-sec`}>
              {SECURITY.map((o) => (
                <button key={o.value} type="button" aria-pressed={d.security === o.value} onClick={() => pickSecurity(o.value)}>
                  <span className="t">{o.label}</span>
                  <span className="s">{o.sub}</span>
                </button>
              ))}
            </div>
            {d.security === 'NONE' && <span className="hint">Emails and the password travel unprotected. Only use this with a test mail server on your own computer.</span>}
          </div>
          <Field label="Username" htmlFor={`${target.id}-user`} hint="Usually your full email address.">
            <input id={`${target.id}-user`} className="input" autoComplete="off" spellCheck={false} value={d.username} onChange={(e) => set({ username: e.target.value })} />
          </Field>
          <PasswordField s={s} d={d} set={set} idPrefix={target.id} />
        </div>

        <div className="stack">
          <Field label="From address" htmlFor={`${target.id}-from`} hint="Emails come from this address. Your mail provider must allow it." error={fromErr}>
            <input id={`${target.id}-from`} className="input" type="email" autoComplete="off" spellCheck={false} placeholder="noreply@yoursalon.com" value={d.fromAddress}
              aria-invalid={!!fromErr} onChange={(e) => set({ fromAddress: e.target.value })} />
          </Field>
          <Field label="From name" htmlFor={`${target.id}-name`} hint="What people see as the sender, e.g. Vela Muse.">
            <input id={`${target.id}-name`} className="input" autoComplete="off" value={d.fromName} onChange={(e) => set({ fromName: e.target.value })} />
          </Field>
          <Field label="Reply-to (optional)" htmlFor={`${target.id}-reply`} hint="Where replies go, e.g. your help desk.">
            <input id={`${target.id}-reply`} className="input" type="email" autoComplete="off" spellCheck={false} placeholder="help@yoursalon.com" value={d.replyTo}
              onChange={(e) => set({ replyTo: e.target.value })} />
          </Field>
          <details className="adm-help">
            <summary>Common providers</summary>
            <ul className="adm-prov">
              {PROVIDERS.map((p) => (
                <li key={p.name}>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p className="bold small">{p.name}</p>
                    <p className="tiny muted"><span className="adm-mono">{p.host}</span> · {p.port} · {p.security === 'SSL' ? 'SSL' : 'STARTTLS'}</p>
                    {p.note && <p className="tiny muted">{p.note}</p>}
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Fill in ${p.name} settings`}
                    onClick={() => set({ host: p.host, port: String(p.port), security: p.security })}>
                    Use
                  </button>
                </li>
              ))}
            </ul>
            <p className="tiny muted">"Use" fills in the server, port and security. Add your username and password, then save.</p>
          </details>
        </div>
      </div>

      <div className="row between wrap" style={{ marginTop: 18, gap: 10 }}>
        <p className="tiny muted">{s.updatedAt ? `Last saved ${dateTime(s.updatedAt)}${s.updatedBy ? ` by ${s.updatedBy}` : ''}.` : 'Not saved yet.'}</p>
        <button className="btn btn-primary" disabled={save.isPending || !dirty} onClick={submit}>
          <Save size={17} /> {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Card>
  );
}

/** Write-only, like the Stripe keys: shows a hint of the saved one; typing replaces it. */
function PasswordField({ s, d, set, idPrefix }: { s: MailSettings; d: Draft; set: (p: Partial<Draft>) => void; idPrefix: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={`${idPrefix}-pass`}>Password</label>
      {s.hasPassword && (
        <div className="adm-saved">
          <KeyRound size={16} aria-hidden="true" style={{ color: 'var(--bronze)' }} />
          {d.clearPassword ? (
            <>
              <span className="grow small" style={{ color: 'var(--danger-text)' }}>Will be removed when you save.</span>
              <button type="button" className="btn btn-text btn-sm" onClick={() => set({ clearPassword: false })}>Undo</button>
            </>
          ) : (
            <>
              <span className="grow small">
                Saved{s.passwordHint ? <> · ending <span className="adm-mono">{s.passwordHint.replace(/^[•*.…\s]+/, '')}</span></> : ''}
              </span>
              <button type="button" className="btn btn-danger-text btn-sm" onClick={() => set({ clearPassword: true, password: '' })}>Remove</button>
            </>
          )}
        </div>
      )}
      {!d.clearPassword && (
        <div className="adm-keyrow">
          <input
            id={`${idPrefix}-pass`}
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            spellCheck={false}
            placeholder={s.hasPassword ? 'Type a new one to replace it' : 'Password or app password'}
            value={d.password}
            onChange={(e) => set({ password: e.target.value })}
          />
          <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow((x) => !x)}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      )}
      <span className="hint">{s.hasPassword ? "Saved passwords are never shown. Leave this empty to keep the saved one." : 'For Gmail, create an App Password in your Google account.'}</span>
    </div>
  );
}

export function TestCard({ s, target, defaultTo }: { s: MailSettings; target: Target; defaultTo: string }) {
  const [to, setTo] = useState(defaultTo);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ sent: boolean; message: string } | null>(null);
  const test = useMutation({
    mutationFn: () => api.post<{ sent: boolean; message: string }>(target.testPath, { to: to.trim() }),
    onMutate: () => setResult(null),
    onSuccess: (r) => setResult(r),
    onError: (e) => setResult({ sent: false, message: errorText(e) }),
  });
  return (
    <Card>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
        <span className="adm-ico" aria-hidden="true"><Mail size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <p className="bold">Send a test email</p>
          <p className="small muted" style={{ marginTop: 2 }}>Uses the saved settings, so save your changes first. It can take up to a minute to arrive.</p>
        </div>
      </div>
      <form
        className="adm-test"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setErr(null);
          if (!looksLikeEmail(to)) return setErr('Enter an email address.');
          test.mutate();
        }}
      >
        <Field label="Send to" htmlFor={`${target.id}-test`} error={err}>
          <input id={`${target.id}-test`} className="input" type="email" autoComplete="email" value={to} aria-invalid={!!err} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <button className="btn btn-ghost" disabled={test.isPending}>
          <Send size={17} /> {test.isPending ? 'Sending…' : 'Send test email'}
        </button>
      </form>
      {!s.enabled && !result && <p className="tiny muted" style={{ marginTop: 8 }}>Emails are off. You can still send a test to check the server details.</p>}
      {result && (
        <div style={{ marginTop: 12 }} aria-live="polite">
          <Banner tone={result.sent ? 'ok' : 'danger'}>
            {result.sent ? <CheckCircle2 size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} /> : <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />}
            <span style={{ overflowWrap: 'anywhere' }}>{result.message}</span>
          </Banner>
        </div>
      )}
    </Card>
  );
}

/** Each studio can send its own emails (its own mail account); otherwise it uses the Vela Muse email. */
function StudiosSection({ defaultTo }: { defaultTo: string }) {
  const q = useQuery({ queryKey: STUDIOS_QK, queryFn: () => api.get<StudioRow[]>('/admin/email/studios') });
  const [open, setOpen] = useState<StudioRow | null>(null);
  return (
    <Section title="Studio email">
      <p className="small muted" style={{ marginBottom: 12 }}>
        Give a studio its own mail account and its people get their emails (like password reset) from it, with the studio's name.
        Studios without their own use the Vela Muse email above. You can change these any time.
      </p>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : (
        <Card className="adm-studio-mail">
          {(q.data ?? []).length === 0 ? (
            <p className="small muted">No studios yet.</p>
          ) : (q.data ?? []).map((r) => (
            <div key={r.salonId} className="row adm-studio-row">
              <span className="adm-ico" aria-hidden="true"><Store size={18} /></span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <p className="bold ellipsis">{r.salonName}</p>
                  {r.ownReady ? <Pill tone="ok">Own email</Pill> : r.hasOwn ? <Pill tone="warn">Own email off</Pill> : <Pill tone="neutral">Uses Vela Muse email</Pill>}
                </div>
                <p className="tiny muted ellipsis" style={{ marginTop: 2 }}>
                  {r.ready ? <>Sends from {r.fromName ? `${r.fromName} ` : ''}<span className="adm-mono">&lt;{r.fromAddress}&gt;</span></> : 'No email is set up for this studio yet.'}
                </p>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(r)}>{r.hasOwn ? 'Edit' : 'Set up own email'}</button>
            </div>
          ))}
        </Card>
      )}
      {open && <StudioEmailDialog row={open} defaultTo={defaultTo} onClose={() => setOpen(null)} />}
    </Section>
  );
}

function StudioEmailDialog({ row, defaultTo, onClose }: { row: StudioRow; defaultTo: string; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const target = studioTarget(row.salonId);
  const q = useQuery({ queryKey: target.queryKey, queryFn: () => api.get<MailSettings & { hasOwn: boolean }>(target.path) });
  const [asking, setAsking] = useState(false);
  const refreshList = () => qc.invalidateQueries({ queryKey: STUDIOS_QK });
  const remove = useMutation({
    mutationFn: () => api.del<MailSettings & { hasOwn: boolean }>(target.path),
    onSuccess: (r) => {
      qc.setQueryData(target.queryKey, r);
      refreshList();
      setAsking(false);
      toast(`${row.salonName} now uses the Vela Muse email.`);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const s = q.data;
  return (
    <Modal open onClose={onClose} wide title={`Email for ${row.salonName}`}
      actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : s && (
        <div className="stack-lg">
          {!s.hasOwn && (
            <Banner tone="info">
              <span>This studio uses the Vela Muse email now. Fill in its own mail account below, save, then turn it on.</span>
            </Banner>
          )}
          <ServerCard key={String(s.hasOwn)} s={s} target={target} onSaved={refreshList} />
          {s.hasOwn && <TestCard s={s} target={target} defaultTo={defaultTo} />}
          {s.hasOwn && (
            <div className="row between wrap" style={{ gap: 10 }}>
              <p className="small muted">Stop using this studio's own account. Its details are deleted.</p>
              <button className="btn btn-danger-text" onClick={() => setAsking(true)}>Use Vela Muse email instead</button>
            </div>
          )}
        </div>
      )}
      <Confirm open={asking} danger busy={remove.isPending} title="Use the Vela Muse email?"
        message={`${row.salonName}'s own mail details will be deleted, and its people will get emails from the Vela Muse email.`}
        confirm="Use Vela Muse email" onConfirm={() => remove.mutate()} onClose={() => setAsking(false)} />
    </Modal>
  );
}
