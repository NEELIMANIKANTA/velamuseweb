// After a consultation: "How is your hair?" (the 2-day check-in, rated 1-5) and "Book your refresh" when the
// upkeep plan says the next visit is due. Both live on the client's hair journey.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CalendarPlus, HeartHandshake } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { shortDate, today, ymd } from '@/lib/format';
import { Card, Field, useToast } from '@/components/ui';
import type { NextVisit } from '../consultation/data';
import { bookLink } from './shared';

export interface CheckInItem { id: number; consultationId: string; serviceName?: string | null; stylistName?: string | null; sentAt: string }

const SCALE: { value: number; label: string }[] = [
  { value: 1, label: 'Not happy' }, { value: 2, label: '' }, { value: 3, label: '' }, { value: 4, label: '' }, { value: 5, label: 'Love it' },
];

export const useCheckIns = () => useQuery({ queryKey: ['client', 'follow-ups'], queryFn: () => api.get<CheckInItem[]>('/me/follow-ups') });
export const useNextVisit = () => useQuery({ queryKey: ['client', 'next-visit'], queryFn: () => api.get<NextVisit | null>('/me/next-visit') });

/** One check-in waiting for an answer. */
export function CheckInCard({ item }: { item: CheckInItem }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post(`/me/follow-ups/${item.id}/rating`, { rating, note: note.trim() || null }),
    onSuccess: () => {
      setSent(true);
      // The card goes away a moment after the thank-you.
      window.setTimeout(() => qc.invalidateQueries({ queryKey: ['client', 'follow-ups'] }), 2500);
    },
    onError: (e) => toast(errorText(e), true),
  });
  const about = [item.serviceName, item.stylistName ? `with ${item.stylistName}` : null].filter(Boolean).join(' ');

  return (
    <Card className="warm">
      <div className="stack" style={{ gap: 10 }} id={`checkin-${item.id}`}>
        <div className="row" style={{ gap: 8 }}>
          <HeartHandshake size={20} color="var(--bronze)" aria-hidden="true" />
          <div className="grow">
            <p className="bold">How is your hair?</p>
            {about && <p className="small muted">{about}</p>}
          </div>
        </div>
        {sent ? (
          <p className="small" role="status">Thanks! Your stylist will see this.</p>
        ) : (
          <>
            <div className="chips" role="radiogroup" aria-label="Your rating from 1 to 5">
              {SCALE.map((s) => (
                <button key={s.value} type="button" role="radio" className="chip" aria-checked={rating === s.value} aria-pressed={rating === s.value}
                  aria-label={s.label ? `${s.value}, ${s.label}` : String(s.value)} onClick={() => setRating(s.value)}>
                  {s.value}{s.label ? ` · ${s.label}` : ''}
                </button>
              ))}
            </div>
            <Field label="Anything to add? (optional)" htmlFor={`ci-note-${item.id}`}>
              <textarea id={`ci-note-${item.id}`} className="textarea" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div>
              <button className="btn btn-primary btn-sm" disabled={rating == null || send.isPending} onClick={() => send.mutate()}>
                {send.isPending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

/** "Book your refresh" (or "Your next visit is booked") by the next-visit figure. */
export function RefreshAction({ next }: { next: NextVisit | null | undefined }) {
  const navigate = useNavigate();
  if (!next) return null;
  if (next.booked) {
    return <p className="small row" style={{ gap: 6 }} id="refresh-booked"><CalendarCheck size={16} color="var(--ok)" aria-hidden="true" /> Your next visit is booked.</p>;
  }
  if (next.serviceId == null) return null;
  const t = ymd(today());
  const date = next.dueDate && next.dueDate > t ? next.dueDate : t;
  const link = bookLink({ serviceId: next.serviceId, salonId: next.salonId, date, stylistId: next.stylistId });
  return (
    <div className="row wrap" style={{ gap: 10 }}>
      <button className="btn btn-primary btn-sm" id="book-refresh" onClick={() => navigate(link)}>
        <CalendarPlus size={15} aria-hidden="true" /> Book your refresh
      </button>
      <span className="small muted">
        {next.serviceName}{next.stylistName ? ` with ${next.stylistName}` : ''}{next.dueDate ? ` · due ${shortDate(next.dueDate)}` : ''}
      </span>
    </div>
  );
}

