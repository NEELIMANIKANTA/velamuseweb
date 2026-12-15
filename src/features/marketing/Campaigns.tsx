// Campaigns: the list with numbers, the new / edit form (who gets it, the message, test, send or schedule) and one
// campaign's details (numbers, who got it and why not, copy, stop, delete).
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Copy, Eye, FlaskConical, Pencil, Plus, Save, Send, Square, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { zoneLabel } from '@/lib/format';
import { Banner, Card, Confirm, Empty, Field, Load, Modal, Pill, Section, Switch, useToast } from '@/components/ui';
import {
  AUDIENCES, CHANNELS, CHANNEL_LABEL, PLACEHOLDERS, StatusPill, audienceText, fill, localText, mk, textParts, url,
  type Audience, type Campaign, type Channel, type Counts, type Overview, type Reach, type RecipientRow, type Scope, type Stats, type TestResult,
} from './shared';

interface Props { scope: Scope; overview: Overview; goSetup: () => void }

export function Campaigns(props: Props) {
  const [params, setParams] = useSearchParams();
  const edit = params.get('edit');
  const open = params.get('c');
  const go = (p: Record<string, string>) => setParams(p);
  if (edit) return <CampaignForm key={edit} {...props} id={edit === 'new' ? null : Number(edit)} onDone={(id) => go(id ? { c: String(id) } : {})} />;
  if (open) return <CampaignDetail key={open} {...props} id={Number(open)} onBack={() => go({})} onEdit={(id) => go({ edit: String(id) })} />;
  return <CampaignList {...props} onNew={() => go({ edit: 'new' })} onOpen={(id) => go({ c: String(id) })} />;
}

const busy = (list?: Campaign[]) => !!list?.some((c) => c.status === 'SENDING' || c.status === 'SCHEDULED');

// ------------------------------------------------------------------ list

function CampaignList({ scope, overview, onNew, onOpen }: Props & { onNew: () => void; onOpen: (id: number) => void }) {
  const q = useQuery({
    queryKey: mk(scope, 'campaigns'),
    queryFn: () => api.get<Campaign[]>(url(scope, '/marketing/campaigns')),
    refetchInterval: (qq) => (busy(qq.state.data) ? 5000 : false),
  });
  return (
    <Section title="Campaigns" action={<button className="btn btn-primary btn-sm" disabled={!overview.featureOn} onClick={onNew}><Plus size={16} /> New campaign</button>}>
      <Load q={q}>{(list) => list.length === 0 ? (
        <Empty icon={<Send />} title="No campaigns yet" message="A campaign is one message to a group of clients, like a holiday offer." />
      ) : (
        <div className="stack">
          {list.map((c) => (
            <Card key={c.id} onClick={() => onOpen(c.id)} className="mk-camp">
              <div className="row between" style={{ alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <p className="bold ellipsis">{c.name}</p>
                  <p className="tiny muted">
                    {c.channels.map((x) => CHANNEL_LABEL[x]).join(', ')} · {audienceText(c.audience, c.audienceWeeks, c.audienceServiceName)}
                    {whenText(c) ? ` · ${whenText(c)}` : ''}
                  </p>
                </div>
                <StatusPill s={c.status} />
              </div>
              {(c.status !== 'DRAFT' && c.status !== 'SCHEDULED') && <ChannelNumbers stats={c.stats} channels={c.channels} compact />}
            </Card>
          ))}
        </div>
      )}</Load>
    </Section>
  );
}

function whenText(c: Campaign) {
  if (c.status === 'SCHEDULED' && c.scheduledAt) return `Goes out ${localText(c.scheduledAt)}`;
  if (c.status === 'SENDING') return 'Sending now';
  if (c.status === 'SENT' && c.finishedAt) return `Sent ${localText(c.finishedAt)}`;
  if (c.status === 'CANCELLED' && c.finishedAt) return `Stopped ${localText(c.finishedAt)}`;
  return c.createdByName ? `By ${c.createdByName}` : '';
}

/** Per channel: sent, opened (email), failed, skipped, waiting. */
function ChannelNumbers({ stats, channels, compact }: { stats: Stats; channels: Channel[]; compact?: boolean }) {
  const rows = CHANNELS.filter((c) => channels.includes(c) || stats.byChannel[c]);
  const zero: Counts = { queued: 0, sent: 0, failed: 0, skipped: 0, opened: 0 };
  return (
    <div className={compact ? 'mk-nums compact' : 'mk-nums'}>
      {rows.map((ch) => {
        const s = stats.byChannel[ch] ?? zero;
        return (
          <div key={ch} className="mk-num-row">
            <span className="bold small mk-num-ch">{CHANNEL_LABEL[ch]}</span>
            <span className="mk-num"><b>{s.sent}</b> sent</span>
            {ch === 'EMAIL' && <span className="mk-num"><b>{s.opened}</b> opened</span>}
            <span className={`mk-num ${s.failed ? 'bad' : ''}`}><b>{s.failed}</b> failed</span>
            <span className="mk-num"><b>{s.skipped}</b> skipped</span>
            {s.queued > 0 && <span className="mk-num"><b>{s.queued}</b> waiting</span>}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ form

interface Draft {
  name: string;
  channels: Channel[];
  audience: Audience;
  weeks: string;
  serviceId: string;
  subject: string;
  body: string;
  shortBody: string;
  bookButton: boolean;
}

const EMPTY: Draft = { name: '', channels: ['IN_APP', 'EMAIL'], audience: 'ALL_CLIENTS', weeks: '', serviceId: '', subject: '', body: '', shortBody: '', bookButton: true };

const fromCampaign = (c: Campaign): Draft => ({
  name: c.name, channels: c.channels, audience: c.audience, weeks: c.audienceWeeks != null ? String(c.audienceWeeks) : '',
  serviceId: c.audienceServiceId != null ? String(c.audienceServiceId) : '', subject: c.subject ?? '', body: c.body ?? '', shortBody: c.shortBody ?? '',
  bookButton: c.bookButton !== false,
});

const usesWeeks = (a: Audience) => a === 'LAPSED' || a === 'RECENT' || a === 'NEW_CLIENTS' || a === 'SERVICE';

function CampaignForm({ scope, overview, goSetup, id, onDone }: Props & { id: number | null; onDone: (id: number | null) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const existing = useQuery({
    queryKey: mk(scope, 'campaign', id),
    queryFn: () => api.get<Campaign>(url(scope, `/marketing/campaigns/${id}`)),
    enabled: id != null,
  });
  const [d, setD] = useState<Draft>(EMPTY);
  const [savedId, setSavedId] = useState<number | null>(id);
  const [loaded, setLoaded] = useState(id == null);
  useEffect(() => {
    if (existing.data && !loaded) { setD(fromCampaign(existing.data)); setLoaded(true); }
  }, [existing.data, loaded]);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const services = useQuery({
    queryKey: mk(scope, 'services'),
    queryFn: () => api.get<{ id: number; name: string }[]>(url(scope, '/marketing/services')),
    enabled: d.audience === 'SERVICE',
  });
  const weeks = usesWeeks(d.audience) ? d.weeks || String(AUDIENCES.find((a) => a.value === d.audience)?.weeks ?? '') : '';
  const count = useQuery({
    queryKey: mk(scope, 'audience', d.audience, weeks, d.serviceId),
    queryFn: () => api.get<Reach>(url(scope, '/marketing/audience', { audience: d.audience, weeks, serviceId: d.audience === 'SERVICE' ? d.serviceId : '' })),
    enabled: d.audience !== 'SERVICE' || !!d.serviceId,
    placeholderData: (prev) => prev,
  });

  // Insert buttons put a placeholder where the cursor was in the last field used.
  const refs = { subject: useRef<HTMLInputElement>(null), body: useRef<HTMLTextAreaElement>(null), shortBody: useRef<HTMLTextAreaElement>(null) };
  const [focus, setFocus] = useState<'subject' | 'body' | 'shortBody'>('body');
  function insert(token: string) {
    const el = refs[focus].current;
    const cur = d[focus];
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    set({ [focus]: cur.slice(0, start) + token + cur.slice(end) } as Partial<Draft>);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + token.length, start + token.length); });
  }

  const email = d.channels.includes('EMAIL');
  const texts = d.channels.includes('SMS') || d.channels.includes('WHATSAPP');
  const toggleChannel = (c: Channel, on: boolean) => set({ channels: on ? CHANNELS.filter((x) => x === c || d.channels.includes(x)) : d.channels.filter((x) => x !== c) });

  const problem = (() => {
    if (!d.name.trim()) return 'Give the campaign a name.';
    if (d.channels.length === 0) return 'Choose at least one way to send it.';
    if (d.audience === 'SERVICE' && !d.serviceId) return 'Choose the service.';
    if (email && !d.subject.trim()) return 'Add an email subject.';
    if (!d.body.trim()) return 'Write the message.';
    if (texts && !d.shortBody.trim() && d.body.length > 320) return 'Add a short text (up to 320 characters) for texts and WhatsApp.';
    return null;
  })();

  const body = () => ({
    name: d.name.trim(), channels: d.channels, subject: email ? d.subject : '', body: d.body, shortBody: texts ? d.shortBody : '', bookButton: d.bookButton,
    audience: d.audience, audienceWeeks: usesWeeks(d.audience) && weeks ? Number(weeks) : null,
    audienceServiceId: d.audience === 'SERVICE' && d.serviceId ? Number(d.serviceId) : null,
  });
  async function saveNow(): Promise<Campaign> {
    const c = savedId == null
      ? await api.post<Campaign>(url(scope, '/marketing/campaigns'), body())
      : await api.put<Campaign>(url(scope, `/marketing/campaigns/${savedId}`), body());
    setSavedId(c.id);
    qc.setQueryData(mk(scope, 'campaign', c.id), c);
    qc.invalidateQueries({ queryKey: mk(scope, 'campaigns') });
    return c;
  }

  const save = useMutation({ mutationFn: saveNow, onSuccess: () => toast('Draft saved'), onError: (e) => toast(errorText(e), true) });
  const [testOut, setTestOut] = useState<TestResult | null>(null);
  const test = useMutation({
    mutationFn: async () => {
      const c = await saveNow();
      return api.post<TestResult>(url(scope, `/marketing/campaigns/${c.id}/test`), { channels: d.channels });
    },
    onMutate: () => setTestOut(null),
    onSuccess: (r) => setTestOut(r),
    onError: (e) => toast(errorText(e), true),
  });
  const [later, setLater] = useState(false);
  const [sendAt, setSendAt] = useState('');
  const [asking, setAsking] = useState(false);
  const send = useMutation({
    mutationFn: async () => {
      const c = await saveNow();
      return api.post<Campaign>(url(scope, `/marketing/campaigns/${c.id}/send`), later ? { sendAt } : {});
    },
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: mk(scope, 'campaigns') });
      qc.setQueryData(mk(scope, 'campaign', c.id), c);
      setAsking(false);
      toast(later ? `Scheduled for ${localText(c.scheduledAt)}` : 'Sending. It starts within a minute.');
      onDone(c.id);
    },
    onError: (e) => { setAsking(false); toast(errorText(e), true); },
  });

  useEffect(() => {
    if (existing.data && existing.data.status === 'SCHEDULED' && existing.data.scheduledAt && !sendAt) { setLater(true); setSendAt(existing.data.scheduledAt.slice(0, 16)); }
  }, [existing.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (id != null && !loaded) return <Load q={existing}>{() => null}</Load>;
  if (existing.data && existing.data.status !== 'DRAFT' && existing.data.status !== 'SCHEDULED') {
    return <Banner tone="info">This campaign was already sent. Make a copy to change it.</Banner>;
  }
  const reach = count.data;
  const pending = save.isPending || test.isPending || send.isPending;
  const offFeature = !overview.featureOn;
  const shortLen = d.shortBody.length;
  const textPreview = fill(d.shortBody.trim() ? d.shortBody : d.body, overview.salonName);

  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <button className="btn btn-text btn-sm" onClick={() => onDone(savedId)}><ArrowLeft size={16} /> {savedId ? 'Back to the campaign' : 'Back to campaigns'}</button>
        {existing.data?.status === 'SCHEDULED' && <Pill tone="info">Scheduled for {localText(existing.data.scheduledAt)}</Pill>}
      </div>
      <div className="mk-form">
        <div className="stack-lg">
          <Card>
            <div className="stack">
              <Field label="Campaign name" htmlFor="mk-name" hint="Only you and your team see this.">
                <input id="mk-name" className="input" maxLength={120} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Winter offer" />
              </Field>
              <div className="field">
                <span className="label" id="mk-ch">Send by</span>
                <div className="mk-channels" role="group" aria-labelledby="mk-ch">
                  {CHANNELS.map((c) => {
                    const ready = overview.channels[c]?.ready;
                    return (
                      <label key={c} className={`mk-channel ${ready ? '' : 'off'}`}>
                        <input type="checkbox" checked={d.channels.includes(c)} disabled={!ready && !d.channels.includes(c)} onChange={(e) => toggleChannel(c, e.target.checked)} />
                        <span>
                          <span className="bold small">{CHANNEL_LABEL[c]}</span>
                          {ready
                            ? <span className="tiny muted">{reach ? `${reach.reach[c] ?? 0} can get it` : c === 'IN_APP' ? 'Free' : ' '}</span>
                            : <button type="button" className="btn-link tiny" onClick={goSetup}>Set up in Sending setup</button>}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {texts && <span className="hint">Texts and WhatsApp only go out 9 AM–8 PM your time. Outside those hours they wait.</span>}
              </div>
            </div>
          </Card>

          <Card>
            <div className="stack">
              <p className="bold">Who gets it</p>
              <div className="mk-audience">
                <Field label="Clients" htmlFor="mk-aud">
                  <select id="mk-aud" className="select" value={d.audience} onChange={(e) => set({ audience: e.target.value as Audience, weeks: '' })}>
                    {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </Field>
                {d.audience === 'SERVICE' && (
                  <Field label="Service" htmlFor="mk-svc">
                    <select id="mk-svc" className="select" value={d.serviceId} onChange={(e) => set({ serviceId: e.target.value })}>
                      <option value="">{services.isLoading ? 'Loading…' : 'Choose a service'}</option>
                      {(services.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </Field>
                )}
                {usesWeeks(d.audience) && (
                  <Field label={d.audience === 'LAPSED' ? 'No visit for (weeks)' : 'In the last (weeks)'} htmlFor="mk-weeks">
                    <input id="mk-weeks" className="input" inputMode="numeric" value={weeks} onChange={(e) => set({ weeks: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                  </Field>
                )}
              </div>
              <p className="small" aria-live="polite">
                {count.isError ? <span className="muted">{errorText(count.error)}</span> : reach ? (
                  <>
                    <b>{reach.clients}</b> client{reach.clients === 1 ? '' : 's'} · {audienceText(d.audience, weeks ? Number(weeks) : null, services.data?.find((s) => String(s.id) === d.serviceId)?.name)}
                    {d.channels.length > 0 && <span className="muted"> · {d.channels.map((c) => `${CHANNEL_LABEL[c]} ${reach.reach[c] ?? 0}`).join(', ')}</span>}
                  </>
                ) : <span className="muted">Counting…</span>}
              </p>
              {d.audience === 'LAPSED' && <p className="tiny muted">Clients with a visit already booked are left out.</p>}
              {d.audience === 'BIRTHDAY_MONTH' && <p className="tiny muted">Only clients who added their birthday in their profile.</p>}
            </div>
          </Card>

          <Card>
            <div className="stack">
              <div className="row between wrap" style={{ gap: 8 }}>
                <p className="bold">Message</p>
                <div className="row wrap" style={{ gap: 6 }} role="group" aria-label="Insert">
                  <span className="tiny muted">Insert:</span>
                  {PLACEHOLDERS.map((p) => (
                    <button key={p.token} type="button" className="chip mk-insert" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(p.token)}>{p.label}</button>
                  ))}
                </div>
              </div>
              {email && (
                <Field label="Email subject" htmlFor="mk-subject">
                  <input id="mk-subject" ref={refs.subject} className="input" maxLength={160} value={d.subject} onFocus={() => setFocus('subject')}
                    onChange={(e) => set({ subject: e.target.value })} placeholder="A winter treat for you, {{firstName}}" />
                </Field>
              )}
              <Field label="Message" htmlFor="mk-body" hint={`${d.body.length} of 5000. Used for the app${email ? ' and email' : ''}${texts ? ', and for texts when there is no short text' : ''}.`}>
                <textarea id="mk-body" ref={refs.body} className="textarea" rows={7} maxLength={5000} value={d.body} onFocus={() => setFocus('body')}
                  onChange={(e) => set({ body: e.target.value })} placeholder={'Hi {{firstName}},\n\n…'} />
              </Field>
              {texts && (
                <Field label="Short text for Text and WhatsApp" htmlFor="mk-short"
                  hint={`${shortLen} of 320${shortLen ? ` (${textParts(d.shortBody)} text part${textParts(d.shortBody) === 1 ? '' : 's'})` : ''}. ${d.body.length > 320 ? 'Needed, because the message is long.' : 'Optional. Without it the message is used.'}`}>
                  <textarea id="mk-short" ref={refs.shortBody} className="textarea" rows={3} maxLength={320} value={d.shortBody} onFocus={() => setFocus('shortBody')}
                    onChange={(e) => set({ shortBody: e.target.value })} placeholder="20% off this week, {{firstName}}! Book: {{bookLink}}" />
                </Field>
              )}
              {email && (
                <div className="row between">
                  <div><p className="small bold">"Book a visit" button</p><p className="tiny muted">Adds a button to the email that opens booking.</p></div>
                  <Switch label="Book a visit button" checked={d.bookButton} onChange={(v) => set({ bookButton: v })} />
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="stack-lg mk-side">
          <Preview d={d} business={overview.salonName} textPreview={textPreview} />
          <Card>
            <div className="stack">
              <div className="row between">
                <div><p className="small bold">Send later</p><p className="tiny muted">In your business's time ({zoneLabel(overview.timeZone)}), up to 90 days ahead.</p></div>
                <Switch label="Send later" checked={later} onChange={setLater} />
              </div>
              {later && (
                <Field label="Send on" htmlFor="mk-at">
                  <input id="mk-at" className="input" type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} />
                </Field>
              )}
              {problem && <p className="tiny muted">{problem}</p>}
              <div className="mk-actions">
                <button className="btn btn-ghost" disabled={pending || offFeature || !d.name.trim()} onClick={() => save.mutate()}><Save size={17} /> {save.isPending ? 'Saving…' : 'Save draft'}</button>
                <button className="btn btn-ghost" disabled={pending || offFeature || !!problem} onClick={() => test.mutate()}><FlaskConical size={17} /> {test.isPending ? 'Sending…' : 'Send me a test'}</button>
                <button className="btn btn-primary" disabled={pending || offFeature || !!problem || (later && !sendAt) || reach?.clients === 0} onClick={() => setAsking(true)}>
                  {later ? <><CalendarClock size={17} /> Schedule</> : <><Send size={17} /> Send now</>}
                </button>
              </div>
              {testOut && <TestResults r={testOut} />}
            </div>
          </Card>
        </div>
      </div>
      <Confirm open={asking} title={later ? 'Schedule this campaign?' : 'Send this campaign now?'} busy={send.isPending} confirm={later ? 'Schedule' : 'Send now'}
        onConfirm={() => send.mutate()} onClose={() => setAsking(false)}
        message={<p>
          {later ? `It goes out ${localText(sendAt)}` : 'It goes out within a minute'} to {reach?.clients ?? 0} client{reach?.clients === 1 ? '' : 's'}
          {' '}by {d.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}. Clients who turned offers off are skipped.
        </p>} />
    </div>
  );
}

function Preview({ d, business, textPreview }: { d: Draft; business: string; textPreview: string }) {
  const email = d.channels.includes('EMAIL');
  const texts = d.channels.includes('SMS') || d.channels.includes('WHATSAPP');
  return (
    <Card>
      <div className="row" style={{ gap: 8, marginBottom: 10 }}><Eye size={18} aria-hidden="true" /><p className="bold">Preview</p></div>
      <p className="tiny muted" style={{ marginBottom: 10 }}>Shown for a client called Alex.</p>
      {(email || d.channels.includes('IN_APP')) && (
        <div className="mk-preview">
          <p className="tiny bold muted">{email ? 'EMAIL' : 'APP'}</p>
          {email && <p className="bold">{fill(d.subject, business) || <span className="muted">No subject yet</span>}</p>}
          {!email && <p className="bold">{business}</p>}
          <p className="small mk-pre">{fill(d.body, business) || <span className="muted">Your message shows here.</span>}</p>
          {email && d.bookButton && <span className="mk-fake-btn">Book a visit</span>}
          {email && <p className="tiny muted" style={{ marginTop: 10 }}>{business} · Unsubscribe link at the bottom</p>}
        </div>
      )}
      {texts && (
        <div className="mk-preview mk-bubble">
          <p className="tiny bold muted">TEXT / WHATSAPP</p>
          <p className="small mk-pre">{textPreview || <span className="muted">Your text shows here.</span>}</p>
        </div>
      )}
    </Card>
  );
}

export function TestResults({ r }: { r: TestResult }) {
  const rows = Object.entries(r.results) as [Channel, { sent: boolean; message?: string }][];
  const allOk = rows.every(([, v]) => v.sent);
  return (
    <div aria-live="polite">
      <Banner tone={allOk ? 'ok' : 'warn'}>
        <span>
          {rows.map(([c, v]) => (
            <span key={c} style={{ display: 'block' }}>
              <b>{CHANNEL_LABEL[c]}:</b> {v.sent ? (c === 'IN_APP' ? 'sent to your app inbox' : c === 'EMAIL' ? 'sent to your email' : 'sent to your mobile') : v.message ?? "couldn't send"}
            </span>
          ))}
        </span>
      </Banner>
    </div>
  );
}

// ------------------------------------------------------------------ detail

const R_STATUS: Record<RecipientRow['status'], [string, 'ok' | 'danger' | 'neutral' | 'info']> = {
  SENT: ['Sent', 'ok'], FAILED: ['Failed', 'danger'], SKIPPED: ['Skipped', 'neutral'], QUEUED: ['Waiting', 'info'],
};

function CampaignDetail({ scope, overview, id, onBack, onEdit }: Props & { id: number; onBack: () => void; onEdit: (id: number) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: mk(scope, 'campaign', id),
    queryFn: () => api.get<Campaign>(url(scope, `/marketing/campaigns/${id}`)),
    refetchInterval: (qq) => (busy(qq.state.data ? [qq.state.data] : []) ? 4000 : false),
  });
  const sending = q.data?.status === 'SENDING';
  const [filter, setFilter] = useState<RecipientRow['status'] | ''>('');
  const people = useQuery({
    // the status is part of the key, so the list loads again once a campaign starts and finishes
    queryKey: mk(scope, 'recipients', id, filter, q.data?.status),
    queryFn: () => api.get<RecipientRow[]>(url(scope, `/marketing/campaigns/${id}/recipients`, { status: filter })),
    enabled: !!q.data && q.data.status !== 'DRAFT',
    refetchInterval: sending ? 5000 : false,
  });
  const refresh = (c?: Campaign) => {
    if (c) qc.setQueryData(mk(scope, 'campaign', c.id), c);
    qc.invalidateQueries({ queryKey: mk(scope, 'campaigns') });
  };
  const copy = useMutation({
    mutationFn: () => api.post<Campaign>(url(scope, `/marketing/campaigns/${id}/copy`)),
    onSuccess: (c) => { refresh(c); toast('Copy made. It is a draft.'); onEdit(c.id); },
    onError: (e) => toast(errorText(e), true),
  });
  const [stopAsk, setStopAsk] = useState(false);
  const stop = useMutation({
    mutationFn: () => api.post<Campaign>(url(scope, `/marketing/campaigns/${id}/cancel`)),
    onSuccess: (c) => { refresh(c); setStopAsk(false); toast(c.status === 'DRAFT' ? 'Not scheduled any more. It is a draft again.' : 'Stopped'); },
    onError: (e) => { setStopAsk(false); toast(errorText(e), true); },
  });
  const [delAsk, setDelAsk] = useState(false);
  const del = useMutation({
    mutationFn: () => api.del(url(scope, `/marketing/campaigns/${id}`)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: mk(scope, 'campaigns') }); toast('Campaign deleted'); onBack(); },
    onError: (e) => { setDelAsk(false); toast(errorText(e), true); },
  });
  const [testOut, setTestOut] = useState<TestResult | null>(null);
  const test = useMutation({
    mutationFn: () => api.post<TestResult>(url(scope, `/marketing/campaigns/${id}/test`), { channels: q.data?.channels }),
    onMutate: () => setTestOut(null),
    onSuccess: setTestOut,
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div className="stack-lg">
      <div><button className="btn btn-text btn-sm" onClick={onBack}><ArrowLeft size={16} /> All campaigns</button></div>
      <Load q={q}>{(c) => {
        const editable = c.status === 'DRAFT' || c.status === 'SCHEDULED';
        const total = c.stats.sent + c.stats.failed + c.stats.skipped + c.stats.queued;
        return (
          <div className="stack-lg">
            <Card>
              <div className="row between wrap" style={{ alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <h2 className="mk-title">{c.name}</h2>
                  <p className="small muted">
                    {c.channels.map((x) => CHANNEL_LABEL[x]).join(', ')} · {audienceText(c.audience, c.audienceWeeks, c.audienceServiceName)}
                    {whenText(c) ? ` · ${whenText(c)}` : ''}
                  </p>
                </div>
                <StatusPill s={c.status} />
              </div>
              <div className="mk-actions" style={{ marginTop: 14 }}>
                {editable && <button className="btn btn-primary btn-sm" disabled={!overview.featureOn} onClick={() => onEdit(c.id)}><Pencil size={16} /> {c.status === 'DRAFT' ? 'Edit and send' : 'Edit'}</button>}
                <button className="btn btn-ghost btn-sm" disabled={test.isPending} onClick={() => test.mutate()}><FlaskConical size={16} /> Send me a test</button>
                <button className="btn btn-ghost btn-sm" disabled={copy.isPending || !overview.featureOn} onClick={() => copy.mutate()}><Copy size={16} /> Copy</button>
                {(c.status === 'SCHEDULED' || c.status === 'SENDING') && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setStopAsk(true)}><Square size={16} /> {c.status === 'SCHEDULED' ? 'Unschedule' : 'Stop'}</button>
                )}
                {(c.status === 'DRAFT' || c.status === 'CANCELLED') && (
                  <button className="btn btn-danger-text btn-sm" onClick={() => setDelAsk(true)}><Trash2 size={16} /> Delete</button>
                )}
              </div>
              {testOut && <div style={{ marginTop: 12 }}><TestResults r={testOut} /></div>}
            </Card>

            {c.status !== 'DRAFT' && (
              <Section title="Numbers">
                <Card>
                  {sending && <p className="small" style={{ marginBottom: 10 }} aria-live="polite">Sending now… {c.stats.queued} waiting. This page updates by itself.</p>}
                  {c.status === 'SCHEDULED' && <p className="small" style={{ marginBottom: 10 }}>Goes out {localText(c.scheduledAt)}. Numbers show once it starts.</p>}
                  <div className="mk-totals">
                    {([['Sent', c.stats.sent], ['Opened', c.stats.opened], ['Failed', c.stats.failed], ['Skipped', c.stats.skipped]] as [string, number][]).map(([l, n]) => (
                      <div key={l} className="stat"><span className="label">{l}</span><span className="value">{n}</span></div>
                    ))}
                  </div>
                  {total > 0 && <ChannelNumbers stats={c.stats} channels={c.channels} />}
                  <p className="tiny muted" style={{ marginTop: 10 }}>Opened counts emails only, and only when the email app loads pictures. Skipped: the client turned offers off, or has no email or mobile number.</p>
                </Card>
              </Section>
            )}

            {c.status !== 'DRAFT' && (
              <Section title="Who got it" count={people.data?.length}>
                <div className="chips" role="group" aria-label="Show" style={{ marginBottom: 10 }}>
                  {([['', 'All'], ['SENT', 'Sent'], ['FAILED', 'Failed'], ['SKIPPED', 'Skipped'], ['QUEUED', 'Waiting']] as [RecipientRow['status'] | '', string][]).map(([v, l]) => (
                    <button key={l} type="button" className="chip" aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>
                  ))}
                </div>
                <RecipientList q={people} />
              </Section>
            )}
            {c.status === 'DRAFT' && <Banner tone="info"><span>This is a draft. Choose Edit and send to finish it.</span></Banner>}
          </div>
        );
      }}</Load>
      <Confirm open={stopAsk} title={q.data?.status === 'SCHEDULED' ? 'Unschedule this campaign?' : 'Stop sending?'} busy={stop.isPending}
        confirm={q.data?.status === 'SCHEDULED' ? 'Unschedule' : 'Stop'} danger={q.data?.status === 'SENDING'} onConfirm={() => stop.mutate()} onClose={() => setStopAsk(false)}
        message={q.data?.status === 'SCHEDULED' ? 'It goes back to a draft. Nothing is sent.' : 'Clients still waiting will not get it. Messages already sent stay sent.'} />
      <Confirm open={delAsk} danger title="Delete this campaign?" busy={del.isPending} confirm="Delete" onConfirm={() => del.mutate()} onClose={() => setDelAsk(false)}
        message="It is removed for good, with its list of clients." />
    </div>
  );
}

export function RecipientList({ q }: { q: { isLoading: boolean; error: unknown; data: RecipientRow[] | undefined; refetch: () => unknown } }) {
  const [more, setMore] = useState(false);
  return (
    <Load q={q}>{(rows) => rows.length === 0 ? <p className="small muted">Nobody here.</p> : (
      <Card style={{ padding: 0 }}>
        <ul className="mk-people">
          {(more ? rows : rows.slice(0, 100)).map((r) => (
            <li key={r.id}>
              <div style={{ minWidth: 0 }}>
                <p className="small bold ellipsis">{r.clientName}</p>
                <p className="tiny muted">{CHANNEL_LABEL[r.channel]}{r.sentAt ? ` · ${localText(r.sentAt)}` : ''}{r.opened ? ' · opened' : ''}{r.reason ? ` · ${r.reason}` : ''}</p>
              </div>
              <Pill tone={R_STATUS[r.status]?.[1] ?? 'neutral'}>{R_STATUS[r.status]?.[0] ?? r.status}</Pill>
            </li>
          ))}
        </ul>
        {!more && rows.length > 100 && <div style={{ padding: 12 }}><button className="btn btn-ghost btn-sm" onClick={() => setMore(true)}>Show all {rows.length}</button></div>}
      </Card>
    )}</Load>
  );
}

/** "Who got it" for an automatic message, in a dialog. */
export function RecipientsDialog({ open, onClose, title, q }: { open: boolean; onClose: () => void; title: string; q: Parameters<typeof RecipientList>[0]['q'] }) {
  return (
    <Modal open={open} onClose={onClose} title={title} wide actions={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      <RecipientList q={q} />
    </Modal>
  );
}
