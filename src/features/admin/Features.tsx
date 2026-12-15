// Admin: platform feature switches (PUT /features). Clients and guests see the change right away.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, FlaskConical, Images, MapPinned, Send, Star } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { FEATURES_KEY, fetchFeatures, type Features as FeatureSet } from '@/lib/features';
import { Card, ErrorState, PageHeader, Spinner, Switch, useToast } from '@/components/ui';

type Key = 'studioDiscovery' | 'booking' | 'reviews' | 'practiceMode' | 'portfolios' | 'marketing';

const ITEMS: { key: Key; title: string; text: string; icon: LucideIcon }[] = [
  { key: 'studioDiscovery', title: 'Studio discovery', text: 'Guests can browse studios and clients can change studio and see distances.', icon: MapPinned },
  { key: 'booking', title: 'Online booking', text: 'Clients can book and reschedule visits in the app.', icon: CalendarCheck },
  { key: 'reviews', title: 'Reviews', text: 'Clients can rate visits and everyone can read reviews.', icon: Star },
  { key: 'practiceMode', title: 'Practice mode', text: 'Students and stylists can practise consultations with sample clients.', icon: FlaskConical },
  { key: 'portfolios', title: 'Portfolio sharing', text: 'Students and stylists can share a link to their portfolio, and clients see shared work. Each business can also turn it off.', icon: Images },
  { key: 'marketing', title: 'Marketing', text: 'Businesses can send offers and news to their clients by app, email, text or WhatsApp, and automatic messages. Each business can also turn it off.', icon: Send },
];

export default function Features() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: FEATURES_KEY, queryFn: fetchFeatures });
  const save = useMutation({
    mutationFn: (patch: Partial<Record<Key, boolean>>) => api.put<FeatureSet>('/features', patch),
    onSuccess: (d, patch) => {
      if (d) qc.setQueryData(FEATURES_KEY, d);
      qc.invalidateQueries({ queryKey: FEATURES_KEY });
      const [k, v] = Object.entries(patch)[0] ?? [];
      const item = ITEMS.find((x) => x.key === k);
      toast(item ? `${item.title} ${v ? 'on' : 'off'}` : 'Saved');
    },
    onError: (e) => toast(errorText(e), true),
  });

  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader eyebrow="Admin" title="Features" sub="Turn parts of the app on or off for everyone. Each business can also turn its own off." />
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : q.data && (
        <div className="stack">
          {ITEMS.map(({ key, title, text, icon: Icon }) => {
            const on = !!q.data[key];
            return (
              <Card key={key}>
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div className="row" style={{ alignItems: 'flex-start', minWidth: 0 }}>
                    <Icon size={22} color="var(--bronze)" aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                    <div style={{ minWidth: 0 }}>
                      <p className="bold">{title}</p>
                      <p className="small muted">{text}</p>
                      <p className="tiny bold" style={{ marginTop: 4, color: on ? 'var(--ok-text)' : 'var(--muted)' }}>{on ? 'On' : 'Off'}</p>
                    </div>
                  </div>
                  <Switch label={title} checked={on} disabled={save.isPending} onChange={(v) => save.mutate({ [key]: v })} />
                </div>
              </Card>
            );
          })}
          {q.data.updatedAt && (
            <p className="tiny muted">Last changed {dateTime(q.data.updatedAt)}{q.data.updatedBy ? ` by ${q.data.updatedBy}` : ''}</p>
          )}
        </div>
      )}
    </div>
  );
}
