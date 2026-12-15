// Automatic messages: We miss you, Happy birthday and Welcome after the first visit. Each can be switched on, sent by
// chosen channels after a wait, with its own words, a test, numbers and who got it.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cake, FlaskConical, HeartHandshake, Save, Sparkles, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { Card, Field, Load, Switch, useToast } from '@/components/ui';
import { CHANNELS, CHANNEL_LABEL, PLACEHOLDERS, mk, url, type AutoKind, type Automation, type Channel, type Overview, type RecipientRow, type Scope, type TestResult } from './shared';
import { RecipientsDialog, TestResults } from './Campaigns';

const INFO: Record<AutoKind, { icon: LucideIcon; text: string; wait?: { label: string; unit: string; max: number } }> = {
  WE_MISS_YOU: { icon: HeartHandshake, text: "Goes to clients who haven't visited for a while and have nothing booked.", wait: { label: 'Weeks without a visit', unit: 'weeks', max: 104 } },
  BIRTHDAY: { icon: Cake, text: "Goes out on the client's birthday. Clients add their birthday in their profile." },
  WELCOME: { icon: Sparkles, text: 'Thanks a new client after their first visit.', wait: { label: 'Days after the first visit', unit: 'days', max: 60 } },
};

export function Automations({ scope, overview, goSetup }: { scope: Scope; overview: Overview; goSetup: () => void }) {
  const q = useQuery({ queryKey: mk(scope, 'automations'), queryFn: () => api.get<Automation[]>(url(scope, '/marketing/automations')) });
  return (
    <div className="stack-lg">
      <p className="small muted">These go out by themselves, 10 AM–6 PM your time. Each client gets each one once per occasion. They are off until you turn them on.</p>
      <Load q={q}>{(list) => (
        <div className="stack-lg">
          {list.map((a) => <AutoCard key={a.kind} a={a} scope={scope} overview={overview} goSetup={goSetup} />)}
        </div>
      )}</Load>
    </div>
  );
}

function AutoCard({ a, scope, overview, goSetup }: { a: Automation; scope: Scope; overview: Overview; goSetup: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const info = INFO[a.kind];
  const Icon = info.icon;
  const [open, setOpen] = useState(false);
  const [channels, setChannels] = useState<Channel[]>(a.channels);
  const [wait, setWait] = useState(a.waitValue != null ? String(a.waitValue) : '');
  const [subject, setSubject] = useState(a.subject ?? '');
  const [body, setBody] = useState(a.body ?? '');
  const [shortBody, setShortBody] = useState(a.shortBody ?? '');
  const [bookButton, setBookButton] = useState(a.bookButton);
  const dirty = channels.join() !== a.channels.join() || wait !== (a.waitValue != null ? String(a.waitValue) : '') || subject !== (a.subject ?? '')
    || body !== (a.body ?? '') || shortBody !== (a.shortBody ?? '') || bookButton !== a.bookButton;

  const put = (patch: Record<string, unknown>) => api.put<Automation>(url(scope, `/marketing/automations/${a.kind}`), patch);
  const store = (r: Automation) => qc.setQueryData<Automation[]>(mk(scope, 'automations'), (list) => list?.map((x) => (x.kind === r.kind ? r : x)));
  const content = () => ({ channels, subject, body, shortBody, bookButton, ...(info.wait && wait ? { waitValue: Number(wait) } : {}) });

  const toggle = useMutation({
    mutationFn: (on: boolean) => put(dirty ? { ...content(), enabled: on } : { enabled: on }),
    onSuccess: (r) => { store(r); toast(`${a.name}: ${r.enabled ? 'on' : 'off'}`); },
    onError: (e) => toast(errorText(e), true),
  });
  const save = useMutation({
    mutationFn: () => put(content()),
    onSuccess: (r) => { store(r); toast('Saved'); },
    onError: (e) => toast(errorText(e), true),
  });
  const [testOut, setTestOut] = useState<TestResult | null>(null);
  const test = useMutation({
    mutationFn: async () => {
      if (dirty) store(await put(content()));
      return api.post<TestResult>(url(scope, `/marketing/automations/${a.kind}/test`), { channels });
    },
    onMutate: () => setTestOut(null),
    onSuccess: setTestOut,
    onError: (e) => toast(errorText(e), true),
  });
  const [who, setWho] = useState(false);
  const people = useQuery({
    queryKey: mk(scope, 'auto-recipients', a.kind),
    queryFn: () => api.get<RecipientRow[]>(url(scope, `/marketing/automations/${a.kind}/recipients`)),
    enabled: who,
  });

  const texts = channels.includes('SMS') || channels.includes('WHATSAPP');
  const email = channels.includes('EMAIL');
  const s = a.stats;
  const off = !overview.featureOn;
  return (
    <Card>
      <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div className="row" style={{ alignItems: 'flex-start', minWidth: 0 }}>
          <span className="mk-ico" aria-hidden="true"><Icon size={20} /></span>
          <div style={{ minWidth: 0 }}>
            <p className="bold">{a.name}</p>
            <p className="small muted">{info.text}</p>
            <p className="tiny bold" style={{ marginTop: 4, color: a.enabled ? 'var(--ok-text)' : 'var(--muted)' }}>
              {a.enabled ? `On · ${a.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}${info.wait && a.waitValue ? ` · after ${a.waitValue} ${info.wait.unit}` : ''}` : 'Off'}
            </p>
          </div>
        </div>
        <Switch label={a.name} checked={a.enabled} disabled={toggle.isPending || off} onChange={(v) => toggle.mutate(v)} />
      </div>

      {s && (
        <p className="small" style={{ marginTop: 12 }}>
          <b>{s.sent}</b> sent · <b>{s.opened}</b> opened · <b>{s.failed}</b> failed · <b>{s.skipped}</b> skipped
          {' '}<button type="button" className="btn-link small" onClick={() => setWho(true)}><Users size={14} aria-hidden="true" /> Who got it</button>
        </p>
      )}

      <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        {open ? 'Hide settings' : 'Change channels and words'}
      </button>

      {open && (
        <div className="stack" style={{ marginTop: 14 }}>
          <div className="field">
            <span className="label" id={`ch-${a.kind}`}>Send by</span>
            <div className="mk-channels" role="group" aria-labelledby={`ch-${a.kind}`}>
              {CHANNELS.map((c) => {
                const ready = overview.channels[c]?.ready;
                return (
                  <label key={c} className={`mk-channel ${ready ? '' : 'off'}`}>
                    <input type="checkbox" checked={channels.includes(c)} disabled={!ready && !channels.includes(c)}
                      onChange={(e) => setChannels(e.target.checked ? CHANNELS.filter((x) => x === c || channels.includes(x)) : channels.filter((x) => x !== c))} />
                    <span>
                      <span className="bold small">{CHANNEL_LABEL[c]}</span>
                      {!ready && <button type="button" className="btn-link tiny" onClick={goSetup}>Set up in Sending setup</button>}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          {info.wait && (
            <Field label={info.wait.label} htmlFor={`wait-${a.kind}`} hint={`1 to ${info.wait.max}`}>
              <input id={`wait-${a.kind}`} className="input" style={{ maxWidth: 140 }} inputMode="numeric" value={wait} onChange={(e) => setWait(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </Field>
          )}
          <p className="tiny muted">You can use {PLACEHOLDERS.map((p) => p.token).join(', ')} in the words.</p>
          {email && (
            <Field label="Email subject" htmlFor={`sub-${a.kind}`}>
              <input id={`sub-${a.kind}`} className="input" maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
          )}
          <Field label="Message" htmlFor={`body-${a.kind}`} hint={`${body.length} of 5000`}>
            <textarea id={`body-${a.kind}`} className="textarea" rows={5} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          {texts && (
            <Field label="Short text for Text and WhatsApp" htmlFor={`short-${a.kind}`} hint={`${shortBody.length} of 320`}>
              <textarea id={`short-${a.kind}`} className="textarea" rows={2} maxLength={320} value={shortBody} onChange={(e) => setShortBody(e.target.value)} />
            </Field>
          )}
          {email && (
            <div className="row between">
              <div><p className="small bold">"Book a visit" button</p><p className="tiny muted">In the email.</p></div>
              <Switch label={`Book a visit button for ${a.name}`} checked={bookButton} onChange={setBookButton} />
            </div>
          )}
          <div className="mk-actions">
            <button className="btn btn-primary btn-sm" disabled={!dirty || save.isPending || off} onClick={() => save.mutate()}><Save size={16} /> {save.isPending ? 'Saving…' : 'Save'}</button>
            <button className="btn btn-ghost btn-sm" disabled={test.isPending || off || channels.length === 0} onClick={() => test.mutate()}><FlaskConical size={16} /> {test.isPending ? 'Sending…' : dirty ? 'Save and send me a test' : 'Send me a test'}</button>
          </div>
          {testOut && <TestResults r={testOut} />}
          {a.updatedAt && <p className="tiny muted">Last changed {dateTime(a.updatedAt)}{a.updatedBy ? ` by ${a.updatedBy}` : ''}</p>}
        </div>
      )}
      <RecipientsDialog open={who} onClose={() => setWho(false)} title={`Who got "${a.name}"`} q={people} />
    </Card>
  );
}
