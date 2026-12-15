// Sending setup: the business's own email account (or the Vela Muse email), and its text and WhatsApp keys. The
// key forms are built from the server's list of services and their fields, so a new service needs no new screen.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Mail, MessageCircle, MessageSquare, Save, Send, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { Banner, Card, Confirm, Field, Load, Pill, Section, Switch, useToast } from '@/components/ui';
import { ServerCard, TestCard, type MailSettings, type Target } from '@/features/admin/EmailSettings';
import { SOURCE_LABEL, mk, url, type Provider, type ProviderView, type Scope, type Source } from './shared';

type EmailView = MailSettings & { hasOwn: boolean; usesDefault: boolean; inUse: 'OWN' | 'DEFAULT' | 'NONE' };
interface Channels { salonId: number; email: EmailView; sms: ProviderView; whatsapp: ProviderView }

const sourceTone = (s: Source) => (s === 'OWN' ? 'ok' : s === 'NONE' ? 'warn' : 'info');

export function SendingSetup({ scope }: { scope: Scope }) {
  const qc = useQueryClient();
  const key = mk(scope, 'channels');
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Channels>(url(scope, '/marketing/channels')) });
  const changed = (r: unknown) => {
    qc.setQueryData(key, r);
    qc.invalidateQueries({ queryKey: mk(scope, 'overview') });
  };
  return (
    <Load q={q}>{(c) => (
      <div className="stack-lg">
        <EmailSetup scope={scope} c={c} onChanged={changed} onSaved={() => qc.invalidateQueries({ queryKey: mk(scope, 'overview') })} />
        {(['sms', 'whatsapp'] as const).map((k) => (
          <Section key={k} title={k === 'sms' ? 'Text messages' : 'WhatsApp'}>
            <ProviderCard view={c[k]} base={`/marketing/channels/${k === 'sms' ? 'SMS' : 'WHATSAPP'}`} query={url(scope, '')} onChanged={changed} />
          </Section>
        ))}
      </div>
    )}</Load>
  );
}

// ------------------------------------------------------------------ email

function EmailSetup({ scope, c, onChanged, onSaved }: { scope: Scope; c: Channels; onChanged: (r: unknown) => void; onSaved: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const e = c.email;
  const [own, setOwn] = useState(e.hasOwn);
  const [asking, setAsking] = useState(false);
  const target: Target = {
    path: url(scope, '/marketing/channels/email'),
    testPath: url(scope, '/marketing/channels/email/test'),
    queryKey: mk(scope, 'channels'),
    id: 'mk-em',
    who: 'your business',
    note: 'When on, your offers are sent from this email account. When off, they come from the Vela Muse email.',
    offToast: 'Your own email is off. Offers come from the Vela Muse email.',
    pick: (r) => (r as Channels).email,
  };
  const remove = useMutation({
    mutationFn: () => api.del<Channels>(url(scope, '/marketing/channels/email')),
    onSuccess: (r) => { onChanged(r); setAsking(false); setOwn(false); toast('Now using the Vela Muse email'); },
    onError: (err) => { setAsking(false); toast(errorText(err), true); },
  });
  return (
    <Section title="Email">
      <div className="stack">
        <Card>
          <div className="row between wrap" style={{ gap: 10 }}>
            <div className="row" style={{ minWidth: 0 }}>
              <span className="mk-ico" aria-hidden="true"><Mail size={20} /></span>
              <div style={{ minWidth: 0 }}>
                <p className="bold">In use: {e.inUse === 'OWN' ? 'Your own email' : e.inUse === 'DEFAULT' ? 'Vela Muse email' : 'Not set up'}</p>
                <p className="small muted ellipsis">
                  {e.ready && e.fromAddress ? <>Sent from {e.fromName ? `${e.fromName} ` : ''}&lt;{e.fromAddress}&gt;</> : e.inUse === 'DEFAULT' ? 'Sent from the Vela Muse address, with your business name.' : 'Emails cannot be sent yet.'}
                </p>
              </div>
            </div>
            <Pill tone={sourceTone(e.inUse)}>{e.inUse === 'OWN' ? 'Your own' : e.inUse === 'DEFAULT' ? 'Vela Muse' : 'Not set up'}</Pill>
          </div>
          {!own && (
            <div className="row between wrap" style={{ marginTop: 14, gap: 10 }}>
              <p className="small muted">Want offers to come from your own address? Use your own email account.</p>
              <button className="btn btn-ghost btn-sm" onClick={() => setOwn(true)}>Use my own email</button>
            </div>
          )}
        </Card>
        {own && (
          <>
            {!e.hasOwn && <Banner tone="info"><span>Fill in your mail account below and save, then turn it on.</span></Banner>}
            <ServerCard key={String(e.hasOwn)} s={e} target={target} onSaved={onSaved} />
            {e.hasOwn && <TestCard s={e} target={target} defaultTo={user?.email ?? ''} />}
            <div className="row between wrap" style={{ gap: 10 }}>
              <p className="small muted">{e.hasOwn ? 'Stop using your own account. Its details are deleted.' : 'Changed your mind?'}</p>
              <button className="btn btn-danger-text btn-sm" onClick={() => (e.hasOwn ? setAsking(true) : setOwn(false))}>Use Vela Muse email</button>
            </div>
          </>
        )}
      </div>
      <Confirm open={asking} danger busy={remove.isPending} title="Use the Vela Muse email?" confirm="Use Vela Muse email"
        message="Your own mail details will be deleted, and offers will come from the Vela Muse email." onConfirm={() => remove.mutate()} onClose={() => setAsking(false)} />
    </Section>
  );
}

// ------------------------------------------------------------------ text and WhatsApp keys

interface KeyDraft { provider: string; settings: Record<string, string>; secrets: Record<string, string> }

function draftOf(v: ProviderView, code?: string): KeyDraft {
  const saved = v.saved;
  const provider = code ?? saved?.provider ?? v.providers[0]?.code ?? '';
  const p = v.providers.find((x) => x.code === provider);
  const same = saved?.provider === provider;
  const settings: Record<string, string> = {};
  for (const f of p?.fields ?? []) if (!f.secret) settings[f.key] = (same ? saved?.settings?.[f.key] : undefined) ?? f.defaultValue ?? '';
  return { provider, settings, secrets: {} };
}

/**
 * One channel's keys: choose the service, fill in its fields (secrets are never shown, only "Saved …1234"), turn on
 * or off, send a test, remove. `base` is the PUT/DELETE path, `base/test` the test; `query` is added to each
 * (the admin's ?salonId=). `onChanged` gets each answer to cache it.
 */
export function ProviderCard({ view: v, base, query = '', onChanged, defaults }: {
  view: ProviderView; base: string; query?: string; onChanged: (r: unknown) => void; defaults?: boolean;
}) {
  const toast = useToast();
  const [d, setD] = useState<KeyDraft>(() => draftOf(v));
  const [savedAt, setSavedAt] = useState(v.saved?.updatedAt ?? null);
  // Refill the form when the saved keys change (after Save or Remove).
  if ((v.saved?.updatedAt ?? null) !== savedAt) { setSavedAt(v.saved?.updatedAt ?? null); setD(draftOf(v)); }
  const p: Provider | undefined = v.providers.find((x) => x.code === d.provider);
  const saved = v.saved;
  const same = saved?.provider === d.provider;
  const chan = v.channel === 'SMS' ? 'Text' : 'WhatsApp';
  const Icon = v.channel === 'SMS' ? MessageSquare : MessageCircle;
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (enabled?: boolean) => {
      const settings: Record<string, string> = {};
      const secrets: Record<string, string> = {};
      for (const f of p?.fields ?? []) {
        if (f.secret) { if (d.secrets[f.key]?.trim()) secrets[f.key] = d.secrets[f.key].trim(); }
        else settings[f.key] = d.settings[f.key] ?? '';
      }
      return api.put(base + query, { provider: d.provider, enabled: enabled ?? (saved ? undefined : true), settings, secrets });
    },
    onMutate: () => setErr(null),
    onSuccess: (r, enabled) => { onChanged(r); toast(enabled === false ? `${chan} keys off` : enabled ? `${chan} keys on` : 'Keys saved'); },
    onError: (e) => setErr(errorText(e)),
  });
  const toggle = useMutation({
    mutationFn: (on: boolean) => api.put(base + query, { provider: saved!.provider, enabled: on }),
    onMutate: () => setErr(null),
    onSuccess: (r, on) => { onChanged(r); toast(on ? `${chan} keys on` : `${chan} keys off`); },
    onError: (e) => setErr(errorText(e)),
  });
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.del(base + query),
    onSuccess: (r) => { onChanged(r); setAsking(false); toast('Keys removed'); },
    onError: (e) => { setAsking(false); toast(errorText(e), true); },
  });
  const [to, setTo] = useState('');
  const [result, setResult] = useState<{ sent: boolean; message: string } | null>(null);
  const test = useMutation({
    mutationFn: () => api.post<{ sent: boolean; message: string }>(`${base}/test${query}`, { to: to.trim() }),
    onMutate: () => setResult(null),
    onSuccess: setResult,
    onError: (e) => setResult({ sent: false, message: errorText(e) }),
  });

  const inUse = v.inUse;
  const id = `pv-${v.channel}`;
  return (
    <Card>
      <div className="row between wrap" style={{ gap: 10, alignItems: 'flex-start' }}>
        <div className="row" style={{ minWidth: 0, alignItems: 'flex-start' }}>
          <span className="mk-ico" aria-hidden="true"><Icon size={20} /></span>
          <div style={{ minWidth: 0 }}>
            <p className="bold">{defaults ? `Vela Muse ${chan === 'Text' ? 'text' : 'WhatsApp'} account` : `In use: ${SOURCE_LABEL[inUse]}`}</p>
            <p className="small muted">
              {defaults
                ? 'Businesses without their own keys send with these.'
                : inUse === 'OWN' ? `${chan} messages go out with your own ${saved ? v.providers.find((x) => x.code === saved.provider)?.name ?? saved.provider : ''} keys.`
                  : inUse === 'NONE' ? `Add your keys below to send ${chan === 'Text' ? 'texts' : 'WhatsApp messages'}.`
                    : `${chan} messages go out with Vela Muse's account. Add your own keys to send from your own number.`}
            </p>
          </div>
        </div>
        {saved ? (
          <div className="row" style={{ gap: 8 }}>
            <span className="tiny bold" style={{ color: saved.enabled ? 'var(--ok-text)' : 'var(--muted)' }}>{saved.enabled ? 'On' : 'Off'}</span>
            <Switch label={`Use these ${chan} keys`} checked={saved.enabled} disabled={toggle.isPending} onChange={(on) => toggle.mutate(on)} />
          </div>
        ) : <Pill tone={defaults ? 'neutral' : sourceTone(inUse)}>{defaults ? 'Not set up' : SOURCE_LABEL[inUse]}</Pill>}
      </div>

      <div className="stack" style={{ marginTop: 16 }}>
        <div className="field">
          <span className="label" id={`${id}-svc`}>Service</span>
          <div className="mk-providers" role="radiogroup" aria-labelledby={`${id}-svc`}>
            {v.providers.map((x) => (
              <button key={x.code} type="button" role="radio" aria-checked={d.provider === x.code} onClick={() => setD(draftOf(v, x.code))}>
                {x.name}
              </button>
            ))}
          </div>
          {p?.description && <span className="hint">{p.description}</span>}
          {saved && !same && <span className="hint" style={{ color: 'var(--danger-text)' }}>Saving switches to {p?.name}. The saved {v.providers.find((x) => x.code === saved.provider)?.name ?? saved.provider} keys are replaced.</span>}
        </div>

        <div className="grid-2" style={{ alignItems: 'start' }}>
          {(p?.fields ?? []).map((f) => {
            const fid = `${id}-${f.key}`;
            const hint = same ? saved?.secretHints?.[f.key] : undefined;
            const label = `${f.label}${f.required ? '' : ' (optional)'}`;
            if (f.secret) {
              return (
                <div className="field" key={f.key}>
                  <label htmlFor={fid}>{label}</label>
                  {hint && (
                    <div className="mk-saved"><KeyRound size={15} aria-hidden="true" /><span className="small">Saved {hint}, leave empty to keep</span></div>
                  )}
                  <div className="mk-keyrow">
                    <input id={fid} className="input" type={shown[f.key] ? 'text' : 'password'} autoComplete="new-password" spellCheck={false}
                      placeholder={hint ? 'Type a new one to replace it' : f.placeholder ?? ''} value={d.secrets[f.key] ?? ''}
                      onChange={(e) => setD((x) => ({ ...x, secrets: { ...x.secrets, [f.key]: e.target.value } }))} />
                    <button type="button" className="icon-btn" aria-label={shown[f.key] ? `Hide ${f.label}` : `Show ${f.label}`} aria-pressed={!!shown[f.key]}
                      onClick={() => setShown((s) => ({ ...s, [f.key]: !s[f.key] }))}>
                      {shown[f.key] ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {f.help && <span className="hint">{f.help}</span>}
                </div>
              );
            }
            const value = d.settings[f.key] ?? '';
            const onChange = (val: string) => setD((x) => ({ ...x, settings: { ...x.settings, [f.key]: val } }));
            return (
              <div className="field" key={f.key} style={f.multiline ? { gridColumn: '1 / -1' } : undefined}>
                <label htmlFor={fid}>{label}</label>
                {f.multiline
                  ? <textarea id={fid} className="textarea mk-mono" rows={4} spellCheck={false} placeholder={f.placeholder ?? ''} value={value} onChange={(e) => onChange(e.target.value)} />
                  : <input id={fid} className="input" autoComplete="off" spellCheck={false} placeholder={f.placeholder ?? ''} value={value} onChange={(e) => onChange(e.target.value)} />}
                {f.help && <span className="hint">{f.help}</span>}
              </div>
            );
          })}
        </div>

        {err && <Banner tone="danger"><AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} /><span>{err}</span></Banner>}
        <div className="row between wrap" style={{ gap: 10 }}>
          <p className="tiny muted">{saved?.updatedAt ? `Last saved ${dateTime(saved.updatedAt)}${saved.updatedBy ? ` by ${saved.updatedBy}` : ''}.` : 'Not saved yet. Saving turns the keys on.'}</p>
          <div className="row wrap" style={{ gap: 8 }}>
            {saved && <button className="btn btn-danger-text btn-sm" onClick={() => setAsking(true)}><Trash2 size={16} /> Remove keys</button>}
            <button className="btn btn-primary" disabled={save.isPending || !p} onClick={() => save.mutate(undefined)}><Save size={17} /> {save.isPending ? 'Saving…' : 'Save keys'}</button>
          </div>
        </div>
      </div>

      {saved && (
        <form className="mk-test" noValidate onSubmit={(e) => { e.preventDefault(); test.mutate(); }}>
          <Field label="Send a test to" htmlFor={`${id}-to`} hint="A mobile number with the country code. Uses the saved keys.">
            <input id={`${id}-to`} className="input" type="tel" autoComplete="tel" placeholder="+15551234567" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <button className="btn btn-ghost" disabled={test.isPending || !to.trim()}><Send size={17} /> {test.isPending ? 'Sending…' : 'Send test'}</button>
        </form>
      )}
      {result && (
        <div style={{ marginTop: 12 }} aria-live="polite">
          <Banner tone={result.sent ? 'ok' : 'danger'}>
            {result.sent ? <CheckCircle2 size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} /> : <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />}
            <span style={{ overflowWrap: 'anywhere' }}>{result.message}</span>
          </Banner>
        </div>
      )}
      <Confirm open={asking} danger busy={remove.isPending} title={`Remove the ${chan} keys?`} confirm="Remove"
        message={defaults
          ? `Businesses without their own keys can't send ${chan === 'Text' ? 'texts' : 'WhatsApp messages'} until new keys are added.`
          : v.defaultAvailable ? `${chan} messages will go out with Vela Muse's account instead.` : `You won't be able to send ${chan === 'Text' ? 'texts' : 'WhatsApp messages'} until you add keys again.`}
        onConfirm={() => remove.mutate()} onClose={() => setAsking(false)} />
    </Card>
  );
}
