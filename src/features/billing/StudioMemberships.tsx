import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgePercent, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Banner, Empty, ErrorState, PageHeader, Section, Spinner } from '@/components/ui';
import { PlanCard, PlanEditor } from './Plans';
import type { Plan } from './types';
import './billing.css';

/** Manager "Memberships": the optional memberships their studio sells to its clients. */
export default function StudioMemberships() {
  const { user } = useAuth();
  const salonId = user?.salonId ?? null;
  const studioName = user?.salonName ?? null;
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const plans = useQuery({
    queryKey: ['billing', 'studio-plans', salonId],
    queryFn: () => api.get<Plan[]>(`/billing/studio-plans?salonId=${salonId}`),
    enabled: salonId != null,
  });

  if (salonId == null) {
    return <Empty title="No studio yet" message="You need to belong to a studio to offer memberships." />;
  }
  const list = plans.data ?? [];
  const newButton = (
    <button className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
      <Plus size={16} /> New membership
    </button>
  );

  return (
    <div style={{ maxWidth: 1080 }}>
      <PageHeader
        eyebrow={studioName ?? 'Your studio'}
        title="Memberships"
        sub="Optional memberships your clients can join for perks, like money off services, no deposit when booking, or booking further ahead."
        actions={newButton}
      />
      <Banner tone="info">
        <span>
          Clients pay your studio directly by card, through your studio's own Stripe account. If your studio doesn't take card
          payments yet, clients can see a membership but can't join until your Vela Muse admin connects your studio's Stripe.
        </span>
      </Banner>

      <div style={{ marginTop: 16 }}>
        <Section title="Your memberships" count={plans.data ? list.length : undefined}>
          {plans.isLoading ? <Spinner /> : plans.error ? (
            <ErrorState error={errorText(plans.error)} onRetry={() => plans.refetch()} />
          ) : list.length === 0 ? (
            <Empty
              icon={<BadgePercent size={40} />}
              title="No memberships yet"
              message="Create one to reward regular clients. For example: 10% off every visit for a monthly fee."
              action={newButton}
            />
          ) : (
            <div className="bl-grid">
              {list.map((p) => <PlanCard key={p.id} p={p} showAudience={false} onEdit={() => setEditing(p)} />)}
            </div>
          )}
        </Section>
      </div>

      {editing && (
        <PlanEditor
          plan={editing === 'new' ? null : editing}
          features={{}}
          currency={editing === 'new' ? null : editing.currency}
          studio={{ salonId, name: studioName }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
