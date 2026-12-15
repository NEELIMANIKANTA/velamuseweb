// Managers and directors: which parts of Vela Muse their business uses (booking, discovery, reviews, practice,
// portfolios), on top of the admin's platform switches.
import './growth.css';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, FlaskConical, Images, MapPinned, Send, Star } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { FEATURES_KEY } from '@/lib/features';
import { Banner, Card, Load, PageHeader, Switch, useToast } from '@/components/ui';

type Key = 'booking' | 'studioDiscovery' | 'reviews' | 'practiceMode' | 'portfolios' | 'marketing';

interface SalonFeatures {
  salonId: number;
  salonName: string;
  salonType: string;
  switches: Record<Key, boolean>;
  platform: Record<Key, boolean>;
  canEdit: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

const ITEMS: { key: Key; title: string; text: string; icon: LucideIcon; school?: boolean }[] = [
  { key: 'booking', title: 'Online booking', text: 'Clients book and reschedule visits in the app. Staff can always add walk-ins.', icon: CalendarCheck },
  { key: 'studioDiscovery', title: 'Public discovery', text: 'Your business shows in the studio list, and your stylists can appear in client search. Off: only your own people and clients see you.', icon: MapPinned },
  { key: 'reviews', title: 'Reviews', text: 'Clients rate their visits and read reviews.', icon: Star },
  { key: 'practiceMode', title: 'Practice consultations', text: 'Students and stylists practise consultations with sample clients.', icon: FlaskConical },
  { key: 'portfolios', title: 'Portfolio sharing', text: 'Students and stylists can share a link to their portfolio. Off: portfolios stay inside your business.', icon: Images },
  { key: 'marketing', title: 'Marketing', text: 'Send offers and news to your clients by app, email, text or WhatsApp, and automatic messages like Happy birthday.', icon: Send },
];

export function BusinessFeatures() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const salonId = user?.salonId;
  const q = useQuery({ queryKey: ['salon-features', salonId], queryFn: () => api.get<SalonFeatures>(`/salon-features/${salonId}`), enabled: salonId != null });
  const save = useMutation({
    mutationFn: (patch: Partial<Record<Key, boolean>>) => api.put<SalonFeatures>(`/salon-features/${salonId}`, patch),
    onSuccess: (d, patch) => {
      if (d) qc.setQueryData(['salon-features', salonId], d);
      qc.invalidateQueries({ queryKey: FEATURES_KEY });
      const [k, v] = Object.entries(patch)[0] ?? [];
      const item = ITEMS.find((x) => x.key === k);
      toast(item ? `${item.title} ${v ? 'on' : 'off'}` : 'Saved');
    },
    onError: (e) => toast(errorText(e), true),
  });
  if (salonId == null) return <Banner tone="warn">Your account isn't linked to a business.</Banner>;
  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader eyebrow="Business" title="Features" sub="Turn parts of Vela Muse on or off for your business." />
      <Load q={q}>{(d) => (
        <div className="stack">
          {ITEMS.map(({ key, title, text, icon: Icon }) => {
            const own = d.switches[key];
            const platform = d.platform[key];
            return (
              <Card key={key}>
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div className="row" style={{ alignItems: 'flex-start', minWidth: 0 }}>
                    <Icon size={22} color="var(--bronze)" aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                    <div style={{ minWidth: 0 }}>
                      <p className="bold">{title}</p>
                      <p className="small muted">{text}</p>
                      <p className="tiny bold" style={{ marginTop: 4, color: own && platform ? 'var(--ok-text)' : 'var(--muted)' }}>
                        {!platform ? 'Off for everyone right now (set by Vela Muse)' : own ? 'On' : 'Off'}
                      </p>
                    </div>
                  </div>
                  <Switch label={title} checked={own} disabled={!d.canEdit || save.isPending} onChange={(v) => save.mutate({ [key]: v })} />
                </div>
              </Card>
            );
          })}
          {d.updatedAt && <p className="tiny muted">Last changed {dateTime(d.updatedAt)}{d.updatedBy ? ` by ${d.updatedBy}` : ''}</p>}
        </div>
      )}</Load>
    </div>
  );
}
