// Clients: which offers they get. Email offers, text offers and WhatsApp offers (each needs a yes), their birthday
// (for a birthday message), and for each business they visit, what that business may send.
import './marketing.css';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Cake, Mail, MessageCircle, MessageSquare, Store } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Banner, Card, Empty, Load, Modal, PageHeader, Pill, Section, Switch, useToast } from '@/components/ui';
import { CHANNELS, CHANNEL_LABEL, type Channel } from './shared';

interface Messaging {
  phone?: string | null;
  countryCode?: string | null;
  reminders: boolean;
  offers: boolean;
  emailOffers?: boolean;
  whatsappOffers?: boolean;
  whatsappConsentAt?: string | null;
  birthday?: string | null;
}
interface Mine {
  businesses: { salonId: number; salonName: string; allowed: Record<Channel, boolean> }[];
  emailOffers: boolean;
  smsOffers: boolean;
  whatsappOffers: boolean;
  birthday: string | null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function ClientOffers() {
  const qc = useQueryClient();
  const toast = useToast();
  const msg = useQuery({ queryKey: ['messaging'], queryFn: () => api.get<Messaging>('/me/messaging') });
  const mine = useQuery({ queryKey: ['me', 'marketing'], queryFn: () => api.get<Mine>('/me/marketing') });
  const save = useMutation({
    mutationFn: (body: Partial<Messaging>) => api.put<Messaging>('/me/messaging', body),
    onSuccess: (d) => {
      qc.setQueryData(['messaging'], d);
      qc.invalidateQueries({ queryKey: ['me', 'marketing'] });
      toast('Saved');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const m = msg.data;
  const hasPhone = !!m?.phone;
  const [askWa, setAskWa] = useState(false);

  return (
    <div className="mk" style={{ maxWidth: 760 }}>
      <Link to="/app/profile" className="btn btn-text btn-sm" style={{ marginBottom: 8 }}><ArrowLeft size={16} /> Profile</Link>
      <PageHeader eyebrow="Profile" title="Offers from businesses" sub="Choose which offers and news you get from the places you visit. Booking reminders are not changed here." />
      <div className="stack-lg">
        <Load q={msg}>{(d) => (
          <Card>
            <div className="stack">
              <Row icon={Mail} title="Email offers" text="Offers and news by email. Every email has an unsubscribe link at the bottom.">
                <Switch label="Email offers" checked={d.emailOffers !== false} disabled={save.isPending} onChange={(v) => save.mutate({ emailOffers: v })} />
              </Row>
              <Row icon={MessageSquare} title="Text offers" text={d.offers ? 'On. Change it in Text messages on your Profile.' : 'Off. Turn it on in Text messages on your Profile.'}>
                <Pill tone={d.offers ? 'ok' : 'neutral'}>{d.offers ? 'On' : 'Off'}</Pill>
              </Row>
              <Row icon={MessageCircle} title="WhatsApp offers" text={hasPhone ? `Offers and news on WhatsApp, to ${d.countryCode ?? '+1'} ${d.phone}.` : 'Needs your mobile number.'}>
                <Switch label="WhatsApp offers" checked={!!d.whatsappOffers} disabled={save.isPending || (!hasPhone && !d.whatsappOffers)}
                  onChange={(v) => (v ? setAskWa(true) : save.mutate({ whatsappOffers: false }))} />
              </Row>
              {hasPhone
                ? <p className="tiny muted">Texts and WhatsApp go to {d.countryCode ?? '+1'} {d.phone}. Change it in <Link to="/app/profile">Profile, Text messages</Link>.</p>
                : <Banner tone="info"><span>To get texts or WhatsApp, first add your mobile number in <Link to="/app/profile">Profile, Text messages</Link>.</span></Banner>}
            </div>
          </Card>
        )}</Load>

        <Load q={msg}>{(d) => <Birthday value={d.birthday ?? null} busy={save.isPending} onSave={(b) => save.mutate({ birthday: b })} />}</Load>

        <Section title="Businesses">
          <p className="small muted" style={{ marginBottom: 10 }}>Turn off what you don't want from each place. App means the Vela Muse inbox and phone notifications.</p>
          <Load q={mine}>{(x) => x.businesses.length === 0 ? (
            <Empty icon={<Store />} title="No businesses yet" message="After your first visit, the business shows here." />
          ) : (
            <div className="stack">
              {x.businesses.map((b) => <BusinessRow key={b.salonId} b={b} mine={x} />)}
            </div>
          )}</Load>
        </Section>
      </div>
      <Modal open={askWa} onClose={() => setAskWa(false)} title="WhatsApp offers"
        actions={<>
          <button className="btn btn-ghost" onClick={() => setAskWa(false)}>Not now</button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate({ whatsappOffers: true }, { onSettled: () => setAskWa(false) })}>Agree and turn on</button>
        </>}>
        <p className="muted">
          By turning this on you agree to marketing messages on WhatsApp from the businesses you visit through Vela Muse, at {m?.countryCode ?? '+1'} {m?.phone ?? ''}.
          Msg &amp; data rates may apply. Reply STOP to cancel. Not a condition of purchase. You can turn it off here at any time.
        </p>
      </Modal>
    </div>
  );
}

function Row({ icon: Icon, title, text, children }: { icon: typeof Mail; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="row-top">
      <Icon size={19} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
      <div className="grow">
        <p className="bold small">{title}</p>
        <p className="tiny muted" style={{ marginTop: 2 }}>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Birthday({ value, busy, onSave }: { value: string | null; busy: boolean; onSave: (b: string) => void }) {
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  useEffect(() => {
    const [mm, dd] = (value ?? '').split('-');
    setMonth(mm ? String(Number(mm)) : '');
    setDay(dd ? String(Number(dd)) : '');
  }, [value]);
  const max = month ? DAYS_IN[Number(month) - 1] : 31;
  const next = month && day ? `${month.padStart(2, '0')}-${day.padStart(2, '0')}` : '';
  return (
    <Card>
      <div className="row"><Cake size={18} aria-hidden="true" /><p className="bold">Birthday</p></div>
      <p className="small muted" style={{ margin: '4px 0 12px' }}>Add it and the places you visit can send you a birthday message. Only the month and day, no year.</p>
      <div className="mk-bday">
        <select className="select" aria-label="Birthday month" value={month} onChange={(e) => { setMonth(e.target.value); if (Number(day) > DAYS_IN[Number(e.target.value) - 1]) setDay(''); }}>
          <option value="">Month</option>
          {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
        </select>
        <select className="select" aria-label="Birthday day" value={day} onChange={(e) => setDay(e.target.value)}>
          <option value="">Day</option>
          {Array.from({ length: max }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <button className="btn btn-ghost" disabled={busy || !next || next === value} onClick={() => onSave(next)}>Save</button>
        {value && <button className="btn btn-text" disabled={busy} onClick={() => onSave('')}>Remove</button>}
      </div>
    </Card>
  );
}

function BusinessRow({ b, mine }: { b: Mine['businesses'][number]; mine: Mine }) {
  const qc = useQueryClient();
  const toast = useToast();
  const set = useMutation({
    mutationFn: ({ channel, allowed }: { channel: Channel; allowed: boolean }) => api.put<Mine>(`/me/marketing/${b.salonId}`, { channel, allowed }),
    onSuccess: (d, v) => { qc.setQueryData(['me', 'marketing'], d); toast(`${CHANNEL_LABEL[v.channel]} from ${b.salonName}: ${v.allowed ? 'on' : 'off'}`); },
    onError: (e) => toast(errorText(e), true),
  });
  const globalOff: Partial<Record<Channel, boolean>> = { EMAIL: !mine.emailOffers, SMS: !mine.smsOffers, WHATSAPP: !mine.whatsappOffers };
  return (
    <Card>
      <p className="bold">{b.salonName}</p>
      <div className="mk-biz">
        {CHANNELS.map((c) => (
          <div key={c} className="mk-biz-item">
            <span className="small">{CHANNEL_LABEL[c]}{globalOff[c] ? <span className="tiny muted" style={{ display: 'block' }}>Off for all</span> : null}</span>
            <Switch label={`${CHANNEL_LABEL[c]} from ${b.salonName}`} checked={b.allowed[c]} disabled={set.isPending} onChange={(v) => set.mutate({ channel: c, allowed: v })} />
          </div>
        ))}
      </div>
    </Card>
  );
}
