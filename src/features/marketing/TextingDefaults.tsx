// Admin: the Vela Muse text and WhatsApp keys. Businesses without their own keys send their offers with these.
import './marketing.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { Empty, Load, PageHeader, Section } from '@/components/ui';
import type { ProviderView } from './shared';
import { ProviderCard } from './Setup';

export function TextingDefaults() {
  const { user } = useAuth();
  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="Only admins can change these keys." />;
  return (
    <div className="mk" style={{ maxWidth: 900 }}>
      <PageHeader eyebrow="Admin" title="Text & WhatsApp" sub="Vela Muse's own keys for texts and WhatsApp. Businesses that don't add their own keys send their offers with these." />
      <div className="stack-lg">
        <Channel channel="SMS" title="Text messages (default)" />
        <Channel channel="WHATSAPP" title="WhatsApp (default)" />
      </div>
    </div>
  );
}

function Channel({ channel, title }: { channel: 'SMS' | 'WHATSAPP'; title: string }) {
  const qc = useQueryClient();
  const key = ['admin', 'marketing', 'channel', channel];
  const base = `/admin/marketing/channels/${channel}`;
  const q = useQuery({ queryKey: key, queryFn: () => api.get<ProviderView>(base) });
  return (
    <Section title={title}>
      <Load q={q}>{(v) => <ProviderCard view={v} base={base} defaults onChanged={(r) => { qc.setQueryData(key, r); qc.invalidateQueries({ queryKey: ['marketing'] }); }} />}</Load>
    </Section>
  );
}
