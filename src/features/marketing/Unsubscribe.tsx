// Public (no sign-in): the unsubscribe link at the bottom of a business's marketing email. The token is the key.
import './marketing.css';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { BrandMark } from '@/components/BrandMark';
import { Banner, Card, Load } from '@/components/ui';
import { CHANNEL_LABEL, type Channel } from './shared';

interface Info { businessName: string; channel: Channel; unsubscribed: boolean; unsubscribedAll: boolean }

const WHAT: Record<Channel, string> = { EMAIL: 'emails', SMS: 'texts', WHATSAPP: 'WhatsApp messages', IN_APP: 'app messages' };

export default function Unsubscribe() {
  const { token = '' } = useParams();
  const qc = useQueryClient();
  const key = ['unsubscribe', token];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Info>(`/public/marketing/u/${encodeURIComponent(token)}`, { auth: false }), retry: false });
  const act = useMutation({
    mutationFn: (body: { all?: boolean; undo?: boolean }) => api.post<Info>(`/public/marketing/u/${encodeURIComponent(token)}`, body, { auth: false }),
    onSuccess: (d) => qc.setQueryData(key, d),
  });
  return (
    <main className="mk-public">
      <div className="mk-public-brand"><BrandMark size={44} /><span>VELA MUSE</span></div>
      <Card>
        <Load q={q}>{(d) => {
          const what = WHAT[d.channel] ?? `${CHANNEL_LABEL[d.channel] ?? ''} messages`;
          const done = d.unsubscribed || d.unsubscribedAll;
          return done ? (
            <div className="stack" aria-live="polite">
              <CheckCircle2 size={36} color="var(--ok)" aria-hidden="true" />
              <h1 className="mk-public-title">Done.</h1>
              <p>{d.unsubscribedAll ? `You won't get offers from ${d.businessName} any more.` : `You won't get ${what} with offers from ${d.businessName} any more.`}</p>
              <p className="small muted">Booking reminders and receipts still come as before.</p>
              {!d.unsubscribedAll && (
                <button className="btn btn-ghost mk-wrap-btn" disabled={act.isPending} onClick={() => act.mutate({ all: true })}>Stop everything from {d.businessName}</button>
              )}
              <p className="small">Changed your mind?{' '}
                <button className="btn btn-text btn-sm" disabled={act.isPending} onClick={() => act.mutate({ undo: true, ...(d.unsubscribedAll ? { all: true } : {}) })}>Subscribe again</button>
              </p>
            </div>
          ) : (
            <div className="stack">
              <h1 className="mk-public-title">Unsubscribe from {d.businessName} {what}?</h1>
              <p className="muted">You will stop getting offers and news from {d.businessName} this way. Booking reminders are not changed.</p>
              <div className="row wrap" style={{ gap: 10 }}>
                <button className="btn btn-primary" disabled={act.isPending} onClick={() => act.mutate({})}>Unsubscribe</button>
                <button className="btn btn-ghost mk-wrap-btn" disabled={act.isPending} onClick={() => act.mutate({ all: true })}>Stop everything from {d.businessName}</button>
              </div>
            </div>
          );
        }}</Load>
        {act.error && <div style={{ marginTop: 12 }}><Banner tone="danger"><span>{errorText(act.error)}</span></Banner></div>}
      </Card>
      <p className="tiny muted" style={{ marginTop: 16, textAlign: 'center' }}>You can also choose what each business sends you in the Vela Muse app: Profile, Offers from businesses.</p>
    </main>
  );
}
