import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Link2, Mail, MessageSquare, Printer, ShieldOff } from 'lucide-react';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, usd } from '@/lib/format';
import { Banner, Confirm, Field, Load, Modal, Pill, Section, Spinner, useToast } from '@/components/ui';
import { consultApi, type ConsultSummary } from './data';
import './summary.css';

const STAFF = ['ROLE_MANAGER', 'ROLE_STYLIST', 'ROLE_STUDENT', 'ROLE_ADMIN'];

const mins = (m?: number | null) => {
  if (!m) return null;
  const h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} mins`;
};

const List = ({ title, items }: { title: string; items: string[] }) =>
  items.length ? (
    <div className="sum-block">
      <h3>{title}</h3>
      <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  ) : null;

/** The summary itself: one printable page (Print → Save as PDF gives the PDF). */
export function SummaryDoc({ d }: { d: ConsultSummary }) {
  return (
    <article className="sum-doc" aria-label="Consultation summary">
      <header className="sum-head">
        <div>
          <p className="sum-eyebrow">Consultation summary</p>
          <h1>{d.salon?.name ?? 'Your salon'}</h1>
          {(d.salon?.address || d.salon?.phone) && <p className="sum-muted">{[d.salon.address, d.salon.phone].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="sum-right">
          <p className="bold">{d.clientName}</p>
          <p className="sum-muted">{d.date}</p>
        </div>
      </header>

      <div className="sum-block">
        <h3>{d.services.length > 1 ? `Your ${d.services.length} services today` : 'Your service today'}</h3>
        <table className="sum-table">
          <tbody>
            {d.services.map((s, i) => (
              <tr key={`${s.name}-${i}`}>
                <td>{d.services.length > 1 ? `${i + 1}. ` : ''}{s.name}</td>
                <td className="num">{mins(s.durationMinutes) ?? ''}</td>
                <td className="num">{s.price != null ? usd(s.price) : ''}</td>
              </tr>
            ))}
          </tbody>
          {(d.totalPrice != null || d.totalMinutes != null) && d.services.length > 1 && (
            <tfoot>
              <tr><td>Total</td><td className="num">{mins(d.totalMinutes) ?? ''}</td><td className="num">{d.totalPrice != null ? usd(d.totalPrice) : ''}</td></tr>
            </tfoot>
          )}
        </table>
        {d.stylistName && <p className="sum-muted">With {d.stylistName}{d.approvedBy && d.approvedBy !== d.stylistName ? `, approved by ${d.approvedBy}` : ''}</p>}
      </div>

      {d.clientSummary && <div className="sum-block"><h3>Our plan in short</h3><p className="pre">{d.clientSummary}</p></div>}

      {d.plan.length > 0 && (
        <div className="sum-grid">
          {d.plan.map((p) => <div key={p.title} className="sum-card"><h4>{p.title}</h4><p className="pre">{p.text}</p></div>)}
        </div>
      )}

      {d.whatToDoToday && <div className="sum-block"><h3>What we do today</h3><p className="pre">{d.whatToDoToday}</p></div>}

      {(d.color || d.agreedFormula) && (
        <div className="sum-block">
          <h3>Colour plan</h3>
          {d.agreedFormula && <p className="pre">{d.agreedFormula}</p>}
          {d.color?.targetLevel != null && <p className="sum-muted">Target level {d.color.targetLevel}</p>}
          {!!d.color?.zones.length && (
            <table className="sum-table">
              <thead><tr><th>Zone</th><th>Formula</th><th>Developer</th><th className="num">Time</th></tr></thead>
              <tbody>
                {d.color.zones.map((z, i) => (
                  <tr key={i}><td>{z.name}</td><td>{z.formula}</td><td>{z.developer}</td><td className="num">{z.minutes ? `${z.minutes} min` : ''}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {d.color?.applicationOrder && <p className="sum-muted">Order: {d.color.applicationOrder}</p>}
        </div>
      )}

      {d.menCut.length > 0 && (
        <div className="sum-block">
          <h3>Cut details</h3>
          <dl className="sum-kv">{d.menCut.map((m) => <div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}</dl>
        </div>
      )}
      {d.rollerSet && <div className="sum-block"><h3>Roller set</h3><p>{d.rollerSet}</p></div>}

      {d.risks.length > 0 && (
        <div className="sum-block">
          <h3>What we talked through</h3>
          <ul>{d.risks.map((r) => <li key={r.title}><b>{r.title}</b>{r.action ? ` — ${r.action}` : ''}</li>)}</ul>
        </div>
      )}

      <List title="Products for home" items={d.products} />
      <List title="Treatments we suggest" items={d.treatments} />
      <List title="Plant-based food for healthy hair" items={d.nutrition} />
      {d.maintenanceCycle && <div className="sum-block"><h3>Next visit</h3><p>{d.maintenanceCycle}</p></div>}
      {d.stylistNotes && <div className="sum-block"><h3>Notes from your stylist</h3><p className="pre">{d.stylistNotes}</p></div>}

      <footer className="sum-foot">
        <p>Signed by {d.signed.clientSignerName ?? 'the client'} and {d.signed.professionalName ?? 'the professional'}{d.signedOn ? ` on ${d.signedOn}` : ''}.</p>
        {d.signed.fingerprint && <p className="sum-muted">Record fingerprint {d.signed.fingerprint}</p>}
      </footer>
    </article>
  );
}

const CHANNEL = { LINK: 'Link', EMAIL: 'Email', TEXT: 'Text' } as const;

/** /app/consult/:id/summary — print or save as PDF; staff can also email it, text a link, or turn links off. */
export default function SummaryPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const staff = STAFF.includes(user?.activeRole ?? '');
  const q = useQuery({ queryKey: ['consult', 'summary', id], queryFn: () => consultApi.summary(id) });
  return (
    <div className="sum-page">
      <div className="row between no-print" style={{ marginBottom: 14, gap: 8, flexWrap: 'wrap' }}>
        <Link to={staff ? `/app/consult/${encodeURIComponent(id)}` : `/app/journey/${encodeURIComponent(id)}`} className="btn btn-ghost btn-sm"><ArrowLeft size={16} /> Back</Link>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>
      </div>
      <Load q={q}>{(d) => (
        <>
          {staff && <ShareActions id={id} d={d} />}
          <SummaryDoc d={d} />
        </>
      )}</Load>
    </div>
  );
}

function ShareActions({ id, d }: { id: string; d: ConsultSummary }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [ask, setAsk] = useState<null | 'email' | 'text'>(null);
  const [to, setTo] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [off, setOff] = useState(false);
  const sent = useQuery({ queryKey: ['consult', 'summary-sent', id], queryFn: () => consultApi.summarySent(id) });
  const done = (msg: string) => {
    toast(msg);
    setAsk(null);
    setTo('');
    qc.invalidateQueries({ queryKey: ['consult', 'summary-sent', id] });
  };
  const email = useMutation({ mutationFn: () => consultApi.emailSummary(id, to.trim() || undefined), onSuccess: (r) => done(`Summary emailed to ${r.sentTo}`), onError: (e) => toast(errorText(e), true) });
  const text = useMutation({ mutationFn: () => consultApi.textSummary(id, to.trim() || undefined), onSuccess: (r) => done(`Link texted to ${r.sentTo}`), onError: (e) => toast(errorText(e), true) });
  const make = useMutation({
    mutationFn: () => consultApi.summaryLink(id),
    onSuccess: async (r) => {
      setLink(r.url);
      qc.invalidateQueries({ queryKey: ['consult', 'summary-sent', id] });
      try {
        await navigator.clipboard.writeText(r.url);
        toast('Secure link copied');
      } catch {
        toast('Secure link ready');
      }
    },
    onError: (e) => toast(errorText(e), true),
  });
  const revoke = useMutation({
    mutationFn: () => consultApi.revokeSummaryLinks(id),
    onSuccess: (r) => { setLink(null); setOff(false); done(r.revoked ? `${r.revoked} link${r.revoked === 1 ? '' : 's'} turned off` : 'No open links'); },
    onError: (e) => toast(errorText(e), true),
  });
  const active = (sent.data ?? []).filter((s) => s.active).length;
  return (
    <div className="no-print" style={{ marginBottom: 16 }}>
      <Section title="Send to the client" count={sent.data?.length}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setAsk('email')}><Mail size={16} /> Email summary</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setAsk('text')}><MessageSquare size={16} /> Text a secure link</button>
          <button className="btn btn-ghost btn-sm" disabled={make.isPending} onClick={() => make.mutate()}><Link2 size={16} /> Copy secure link</button>
          {active > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setOff(true)}><ShieldOff size={16} /> Turn off links</button>}
        </div>
        {link && (
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <input className="input grow" readOnly value={link} aria-label="Secure link" onFocus={(e) => e.currentTarget.select()} />
            <button className="icon-btn" aria-label="Copy link" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Copied'))}><Copy size={16} /></button>
          </div>
        )}
        <p className="tiny muted" style={{ marginTop: 8 }}>Links work for 30 days and show only what the client signed and your notes for them, never your internal formula or photo notes.</p>
        {sent.isLoading ? <Spinner /> : !!sent.data?.length && (
          <div className="list" style={{ marginTop: 10 }}>
            {sent.data.map((s, i) => (
              <div key={i} className="list-row">
                <span className="grow small">{CHANNEL[s.channel]}{s.sentTo ? ` to ${s.sentTo}` : ''} · {s.createdByName} · {dateTime(s.createdAt)}</span>
                <span className="tiny muted">{s.views ? `Opened ${s.views}×` : 'Not opened'}</span>
                <Pill tone={s.active ? 'ok' : 'neutral'}>{s.active ? 'Active' : 'Off'}</Pill>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Modal open={ask != null} onClose={() => setAsk(null)} title={ask === 'email' ? 'Email the summary' : 'Text a secure link'} actions={
        <>
          <button className="btn btn-ghost" onClick={() => setAsk(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={email.isPending || text.isPending} onClick={() => (ask === 'email' ? email.mutate() : text.mutate())}>
            {email.isPending || text.isPending ? 'Sending…' : 'Send'}
          </button>
        </>
      }>
        <p className="small muted" style={{ marginBottom: 10 }}>
          {ask === 'email'
            ? `${d.clientName ?? 'The client'} gets a short email with a secure link to this summary.`
            : `${d.clientName ?? 'The client'} gets a text with a secure link to this summary.`}
        </p>
        <Field label={ask === 'email' ? 'Email address (leave empty for the one on file)' : 'Mobile number (leave empty for the one on file)'} htmlFor="sum-to">
          <input id="sum-to" className="input" type={ask === 'email' ? 'email' : 'tel'} value={to} onChange={(e) => setTo(e.target.value)}
            placeholder={ask === 'email' ? 'client@example.com' : '(555) 123-4567'} />
        </Field>
      </Modal>
      <Confirm open={off} onClose={() => setOff(false)} onConfirm={() => revoke.mutate()} title="Turn off every link?" danger busy={revoke.isPending}
        message="Links already sent to the client stop working. You can send a new one any time." confirm="Turn off links" />
    </div>
  );
}

/** /s/:token — the page behind an emailed or texted link. No sign-in. */
export function PublicSummary() {
  const { token = '' } = useParams();
  const q = useQuery({ queryKey: ['public-summary', token], queryFn: () => consultApi.publicSummary(token), retry: false });
  return (
    <div className="sum-public">
      <meta name="referrer" content="no-referrer" />
      <div className="sum-page">
        <div className="row between no-print" style={{ marginBottom: 14 }}>
          <span className="sum-brand">VELA MUSE</span>
          {q.data && <button className="btn btn-primary btn-sm" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>}
        </div>
        {q.isLoading ? <Spinner /> : q.error ? (
          <Banner tone="warn">{errorText(q.error)}</Banner>
        ) : q.data && (
          <>
            <SummaryDoc d={q.data} />
            {q.data.linkExpiresAt && <p className="tiny muted no-print" style={{ marginTop: 12 }}>This private link works until {dateTime(q.data.linkExpiresAt)}. Please don't share it.</p>}
          </>
        )}
      </div>
    </div>
  );
}
