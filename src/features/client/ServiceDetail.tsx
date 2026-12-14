import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, CalendarCheck, Clock, Scissors, Star, ThumbsUp, User as UserIcon } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BOOKING_OFF_NOTE, useFeatures } from '@/lib/features';
import { ago, longDate, minutesLabel, usd } from '@/lib/format';
import type { Review } from '@/lib/types';
import { Avatar, Banner, Card, Empty, ErrorState, Pill, Section, Spinner, useToast } from '@/components/ui';
import { ReviewSheet } from './ClientBookings';
import { BackLink, QK, Stars, bookLink, fetchMyBookings, photoSrc, priceOf, savedSalonId, useService } from './shared';

/** Reviews summary: average, count, % who'd recommend (4+ stars), and how many of each star. */
function summarize(reviews: Review[]) {
  const dist: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  let positive = 0;
  for (const r of reviews) {
    sum += r.rating;
    dist[Math.min(5, Math.max(1, Math.round(r.rating)))]++;
    if (r.rating >= 4) positive++;
  }
  const n = reviews.length;
  return { avg: n ? Math.round((sum / n) * 10) / 10 : 0, total: n, dist, recommend: n ? Math.round((positive / n) * 100) : 0 };
}

/** One service: photo, details, price, rating summary, reviews (helpful votes), Book. */
export default function ServiceDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const serviceId = Number(id) > 0 ? Number(id) : null;
  const salonId = Number(params.get('salonId')) > 0 ? Number(params.get('salonId')) : null;
  const isClient = user?.activeRole === 'ROLE_CLIENT';
  const features = useFeatures(salonId ?? savedSalonId());

  const svcQ = useService(serviceId);
  const reviewsQ = useQuery({
    queryKey: ['client', 'reviews', serviceId],
    queryFn: () => api.get<Review[]>(`/catalog/services/${serviceId}/reviews`),
    enabled: serviceId != null && features.reviews,
  });
  const bookingsQ = useQuery({ queryKey: QK.bookings, queryFn: fetchMyBookings, enabled: isClient });
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [voted, setVoted] = useState<Set<number>>(() => new Set());
  const [rateOpen, setRateOpen] = useState(false);

  const helpful = useMutation({
    mutationFn: (r: Review) => api.post(`/catalog/reviews/${r.id}/helpful`, {}),
    onSuccess: (_d, r) => {
      setVoted((v) => new Set(v).add(r.id));
      qc.invalidateQueries({ queryKey: ['client', 'reviews', serviceId] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  const reviews = useMemo(() => reviewsQ.data ?? [], [reviewsQ.data]);
  const sum = useMemo(() => summarize(reviews), [reviews]);
  const shown = starFilter == null ? reviews : reviews.filter((r) => Math.round(r.rating) === starFilter);
  // A completed visit for this service that isn't reviewed yet (the review goes on that visit).
  const toReview = (bookingsQ.data ?? []).find((b) => b.serviceId === serviceId && b.status === 'COMPLETED' && !b.reviewed) ?? null;

  if (serviceId == null) return <Empty title="Service not found" />;
  if (svcQ.isLoading) return <Spinner />;
  if (svcQ.error) return <ErrorState error={errorText(svcQ.error)} onRetry={() => svcQ.refetch()} />;
  const s = svcQ.data;
  if (!s) {
    return (
      <>
        <BackLink to="/app/home" />
        <Empty title="This service isn't available" message="It may have been removed from the menu." />
      </>
    );
  }

  return (
    <>
      <BackLink to="/app/home" />
      <div className="grid-2" style={{ alignItems: 'start', gap: 28 }}>
        <div
          className="thumb"
          role="img"
          aria-label={s.name}
          style={{ width: '100%', aspectRatio: '4 / 3', borderRadius: 24, backgroundImage: photoSrc(s.imageUrl) ? `url("${photoSrc(s.imageUrl)}")` : undefined }}
        >
          {!photoSrc(s.imageUrl) && <span className="tiny bold">VELA</span>}
        </div>
        <div>
          <p className="eyebrow">{s.category}</p>
          <h1 style={{ fontSize: 'clamp(28px, 4vw, 36px)', marginTop: 6 }}>{s.name}</h1>
          <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
            <Pill><Clock size={13} aria-hidden="true" /> {minutesLabel(s.durationMinutes)}</Pill>
            {s.targetAudience && <Pill><UserIcon size={13} aria-hidden="true" /> {s.targetAudience}</Pill>}
            {features.reviews && s.rating != null && (
              <Pill tone="warn">
                <Star size={13} aria-hidden="true" /> {s.rating.toFixed(1)} · {s.reviewCount ?? 0} review{s.reviewCount === 1 ? '' : 's'}
              </Pill>
            )}
            {s.stylistName && <Pill><Scissors size={13} aria-hidden="true" /> with {s.stylistName}</Pill>}
          </div>
          <p className="row" style={{ alignItems: 'baseline', gap: 8, marginTop: 16 }}>
            <span style={{ font: '600 32px var(--display)' }}>{usd(priceOf(s))}</span>
            {s.discountPrice != null && <span className="cl-strike" style={{ fontSize: 15 }}>{usd(s.price)}</span>}
          </p>
          <p className="small muted" style={{ marginTop: 4 }}>{s.salonName ?? 'Bookable at any Vela Muse studio'}</p>
          {s.description && <p style={{ marginTop: 16, fontSize: 15.5 }}>{s.description}</p>}
        </div>
      </div>

      {features.reviews && (
      <Section
        title="Reviews"
        count={reviews.length}
        action={
          toReview ? (
            <button className="btn btn-ghost btn-sm" onClick={() => setRateOpen(true)}>
              <Star size={16} /> Rate your visit
            </button>
          ) : undefined
        }
      >
        {reviewsQ.isLoading ? (
          <Spinner />
        ) : reviewsQ.error ? (
          <ErrorState error={errorText(reviewsQ.error)} onRetry={() => reviewsQ.refetch()} />
        ) : reviews.length === 0 ? (
          <p className="muted">No reviews yet. Be the first after your visit.</p>
        ) : (
          <div className="stack">
            <Card>
              <div className="grid-2" style={{ alignItems: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <p style={{ font: '600 44px/1 var(--display)' }}>{sum.avg.toFixed(1)}</p>
                  <div style={{ marginTop: 6 }}>
                    <Stars value={sum.avg} label={`Average ${sum.avg.toFixed(1)} out of 5`} />
                  </div>
                  <p className="small muted" style={{ marginTop: 4 }}>{sum.total} client review{sum.total === 1 ? '' : 's'}</p>
                  <p className="small bold" style={{ color: 'var(--ok-text)' }}>{sum.recommend}% recommend</p>
                </div>
                <div className="cl-bars" role="group" aria-label="Filter by stars">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = sum.dist[n];
                    return (
                      <button
                        key={n}
                        type="button"
                        className="cl-bar"
                        aria-pressed={starFilter === n}
                        aria-label={`${n} star${n === 1 ? '' : 's'}: ${c} review${c === 1 ? '' : 's'}`}
                        onClick={() => setStarFilter(starFilter === n ? null : n)}
                      >
                        <span>{n}★</span>
                        <span className="progress"><span style={{ width: `${sum.total ? (c / sum.total) * 100 : 0}%` }} /></span>
                        <span style={{ textAlign: 'right' }}>{c}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
            {starFilter != null && (
              <div className="row between">
                <p className="small muted">Showing {starFilter}-star reviews only</p>
                <button className="btn btn-text btn-sm" onClick={() => setStarFilter(null)}>Show all</button>
              </div>
            )}
            {shown.length === 0 ? (
              <p className="muted small">No {starFilter}-star reviews yet.</p>
            ) : (
              shown.map((r) => (
                <Card key={r.id}>
                  <div className="row">
                    <Avatar name={r.clientName} size={36} />
                    <div className="grow">
                      <p className="row wrap" style={{ gap: 6 }}>
                        <span className="bold">{r.clientName}</span>
                        {r.isVerifiedClient && <Pill tone="ok"><BadgeCheck size={12} aria-hidden="true" /> Verified client</Pill>}
                      </p>
                      <p className="row" style={{ gap: 6 }}>
                        <Stars value={r.rating} size={14} />
                        {r.createdAt && <span className="tiny soft">{ago(r.createdAt)}</span>}
                      </p>
                    </div>
                  </div>
                  {r.reviewText && <p style={{ marginTop: 10 }}>{r.reviewText}</p>}
                  <div className="row between wrap" style={{ marginTop: 8 }}>
                    <span className="tiny muted">{[r.stylistName, r.serviceDate ? longDate(r.serviceDate) : null].filter(Boolean).join(' · ')}</span>
                    <button
                      className="btn btn-text btn-sm"
                      disabled={voted.has(r.id) || (helpful.isPending && helpful.variables?.id === r.id)}
                      aria-label={`Mark helpful, ${r.helpfulVotes} so far`}
                      onClick={() => helpful.mutate(r)}
                    >
                      <ThumbsUp size={14} /> Helpful ({r.helpfulVotes})
                    </button>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}
      </Section>
      )}

      {isClient && !features.booking && (
        <div style={{ marginTop: 20 }}><Banner tone="info">{BOOKING_OFF_NOTE}</Banner></div>
      )}
      {isClient && features.booking && (
        <div className="cl-sticky" style={{ maxWidth: 560, marginLeft: 'auto', marginRight: 'auto' }}>
          <button className="btn btn-primary btn-block" style={{ boxShadow: 'var(--shadow-lg)' }} onClick={() => navigate(bookLink({ serviceId: s.id, salonId: s.salonId ?? salonId }))}>
            <CalendarCheck size={18} /> Book · {usd(priceOf(s))}
          </button>
        </div>
      )}

      <ReviewSheet booking={rateOpen && features.reviews ? toReview : null} onClose={() => setRateOpen(false)} />
    </>
  );
}
