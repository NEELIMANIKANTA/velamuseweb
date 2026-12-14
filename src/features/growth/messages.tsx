// Announcements and reminders: managers and directors reach staff, students and clients; instructors reach
// students or a class. Sent to the Vela Muse inbox and phones, and by email to staff and students if chosen.
import './growth.css';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Mail, Megaphone, Send, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Card, Empty, Field, Load, PageHeader, Pill, Section, Switch, useToast } from '@/components/ui';

type Audience = 'EVERYONE' | 'STAFF' | 'STUDENTS' | 'CLASS' | 'CLIENTS';

interface Options { audiences: Audience[]; school: boolean; timeZone: string; classes: { id: number; name: string }[] }
interface Message {
  id: number; title: string; body: string | null; audience: Audience; classId: number | null; className: string | null;
  email: boolean; status: 'SCHEDULED' | 'SENT' | 'CANCELLED'; senderName: string | null; sendAt: string | null; sentAt: string | null;
  recipients: number | null; emails: number | null;
}

const LABEL: Record<Audience, string> = { EVERYONE: 'Everyone', STAFF: 'Staff', STUDENTS: 'All students', CLASS: 'A class', CLIENTS: 'Clients' };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

function audienceText(m: Message, school: boolean) {
  if (m.audience === 'CLASS') return m.className ?? 'A class';
  if (m.audience === 'STAFF') return school ? 'Staff and instructors' : 'Staff';
  return LABEL[m.audience];
}

export function Messages() {
  const qc = useQueryClient();
  const toast = useToast();
  const opts = useQuery({ queryKey: ['messages', 'options'], queryFn: () => api.get<Options>('/messages/options') });
  const list = useQuery({ queryKey: ['messages'], queryFn: () => api.get<Message[]>('/messages') });
  const [audience, setAudience] = useState<Audience | ''>('');
  const [classId, setClassId] = useState<number | ''>('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [email, setEmail] = useState(false);
  const [later, setLater] = useState(false);
  const [sendAt, setSendAt] = useState('');
  useEffect(() => { if (!audience && opts.data?.audiences.length) setAudience(opts.data.audiences[0]); }, [opts.data, audience]);
  const ready = audience !== '' && (audience !== 'CLASS' || classId !== '');
  const count = useQuery({
    queryKey: ['messages', 'count', audience, classId],
    queryFn: () => api.get<{ people: number; emails: number }>(`/messages/audience?audience=${audience}${audience === 'CLASS' ? `&classId=${classId}` : ''}`),
    enabled: ready,
  });
  const send = useMutation({
    mutationFn: () => api.post<Message>('/messages', { audience, classId: audience === 'CLASS' ? classId : null, title, body, email, sendAt: later ? sendAt : null }),
    onSuccess: (m) => {
      qc.invalidateQueries({ queryKey: ['messages'] });
      toast(m?.status === 'SCHEDULED' ? `Reminder set for ${when(m.sendAt)}` : `Sent to ${m?.recipients ?? 0} people`);
      setTitle(''); setBody(''); setLater(false); setSendAt('');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const cancel = useMutation({
    mutationFn: (id: number) => api.del<Message>(`/messages/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['messages'] }); toast('Cancelled'); },
    onError: (e) => toast(errorText(e), true),
  });
  const school = !!opts.data?.school;
  return (
    <div className="growth" style={{ maxWidth: 860 }}>
      <PageHeader eyebrow="Communication" title="Announcements" sub="Send news now, or set a reminder for later. People get it in their Vela Muse inbox and on their phone." />
      <Load q={opts}>{(o) => (
        <Card>
          <div className="stack">
            <div>
              <p className="small bold">Send to</p>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }} role="group" aria-label="Send to">
                {o.audiences.map((a) => (
                  <button key={a} type="button" className="chip" aria-pressed={audience === a} onClick={() => setAudience(a)}>
                    {a === 'STAFF' && o.school ? 'Staff and instructors' : LABEL[a]}
                  </button>
                ))}
              </div>
            </div>
            {audience === 'CLASS' && (
              <Field label="Class" htmlFor="msg-class">
                <select id="msg-class" className="input" value={classId} onChange={(e) => setClassId(e.target.value ? Number(e.target.value) : '')}>
                  <option value="">Choose a class</option>
                  {o.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Title" htmlFor="msg-title"><input id="msg-title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="State board practice on Friday" /></Field>
            <Field label="Message" htmlFor="msg-body" hint={`${body.length} of 1000`}><textarea id="msg-body" className="textarea" rows={4} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
            <div className="row between">
              <div>
                <p className="small bold">Also send by email</p>
                <p className="tiny muted">To staff and students. Clients get the app notification only.</p>
              </div>
              <Switch label="Also send by email" checked={email} onChange={setEmail} />
            </div>
            <div className="row between">
              <div>
                <p className="small bold">Send later (reminder)</p>
                <p className="tiny muted">Up to 60 days ahead, in your business's time ({o.timeZone}).</p>
              </div>
              <Switch label="Send later" checked={later} onChange={setLater} />
            </div>
            {later && <Field label="Send on" htmlFor="msg-at"><input id="msg-at" className="input" type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} /></Field>}
            <div className="row between">
              <p className="small muted">{ready && count.data ? `${count.data.people} people${email ? `, ${count.data.emails} by email` : ''}` : ''}</p>
              <button className="btn btn-primary" disabled={!ready || title.trim().length < 2 || (later && !sendAt) || send.isPending || count.data?.people === 0}
                onClick={() => send.mutate()}>
                {later ? <><CalendarClock size={18} /> Set reminder</> : <><Send size={18} /> Send now</>}
              </button>
            </div>
          </div>
        </Card>
      )}</Load>
      <Section title="Sent and planned">
        <Load q={list}>{(ms) => ms.length === 0 ? <Empty icon={<Megaphone />} title="Nothing sent yet" /> : (
          <div className="list">
            {ms.map((m) => (
              <div className="list-row" key={m.id} style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <p className="bold">{m.title}</p>
                  {m.body && <p className="small" style={{ whiteSpace: 'pre-line' }}>{m.body}</p>}
                  <p className="tiny muted">
                    {audienceText(m, school)} · {m.senderName}
                    {m.status === 'SENT' ? ` · ${when(m.sentAt)} · ${m.recipients} people` : m.status === 'SCHEDULED' ? ` · for ${when(m.sendAt)}` : ''}
                    {m.email ? ' · ' : ''}{m.email && <Mail size={12} aria-label="also by email" />}
                  </p>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Pill tone={m.status === 'SENT' ? 'ok' : m.status === 'SCHEDULED' ? 'info' : 'neutral'}>{m.status === 'SENT' ? 'Sent' : m.status === 'SCHEDULED' ? 'Planned' : 'Cancelled'}</Pill>
                  {m.status === 'SCHEDULED' && (
                    <button className="btn btn-text btn-sm" aria-label={`Cancel ${m.title}`} disabled={cancel.isPending} onClick={() => cancel.mutate(m.id)}><X size={16} /> Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}</Load>
      </Section>
    </div>
  );
}
