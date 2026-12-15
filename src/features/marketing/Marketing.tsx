// Marketing for a business: campaigns, automatic messages and the sending setup. Staff with "Run marketing" see their
// own business; the admin picks one (every call then carries ?salonId=).
import './marketing.css';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, Mail, MessageCircle, MessageSquare, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Banner, Load, PageHeader, Segmented } from '@/components/ui';
import { useSalonChoice } from '@/features/manager/shared';
import { CHANNEL_LABEL, SOURCE_LABEL, useOverview, type Channel, type Overview, type Scope } from './shared';
import { Campaigns } from './Campaigns';
import { Automations } from './Automations';
import { SendingSetup } from './Setup';

type Tab = 'campaigns' | 'auto' | 'setup';
const TABS: { value: Tab; label: string }[] = [
  { value: 'campaigns', label: 'Campaigns' },
  { value: 'auto', label: 'Automatic' },
  { value: 'setup', label: 'Sending setup' },
];

export function Marketing() {
  const { user } = useAuth();
  const { admin, salonId, picker } = useSalonChoice(user);
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'campaigns') as Tab;
  const setTab = (t: Tab) => setParams(t === 'campaigns' ? {} : { tab: t });
  const head = <PageHeader eyebrow="Clients" title="Marketing" sub="Send offers and news to your clients, and set up messages that go out on their own." actions={picker} />;
  if (salonId === undefined) return head;
  if (salonId == null) return <>{head}<Banner tone="warn">{admin ? 'Choose a business.' : "Your account isn't linked to a business."}</Banner></>;
  const scope: Scope = { salonId, admin };
  return (
    <div className="mk" style={{ maxWidth: 980 }}>
      {head}
      <Body key={salonId} scope={scope} tab={tab} setTab={setTab} />
    </div>
  );
}

function Body({ scope, tab, setTab }: { scope: Scope; tab: Tab; setTab: (t: Tab) => void }) {
  const q = useOverview(scope);
  return (
    <Load q={q}>{(o) => (
      <div className="stack-lg">
        <OverviewHeader o={o} scope={scope} />
        <div className="mk-tabs"><Segmented<Tab> label="Marketing sections" value={tab} onChange={setTab} options={TABS} /></div>
        {tab === 'campaigns' && <Campaigns scope={scope} overview={o} goSetup={() => setTab('setup')} />}
        {tab === 'auto' && <Automations scope={scope} overview={o} goSetup={() => setTab('setup')} />}
        {tab === 'setup' && <SendingSetup scope={scope} />}
      </div>
    )}</Load>
  );
}

const ICON: Record<Channel, typeof Mail> = { IN_APP: Bell, EMAIL: Mail, SMS: MessageSquare, WHATSAPP: MessageCircle };

function OverviewHeader({ o, scope }: { o: Overview; scope: Scope }) {
  return (
    <div className="stack">
      {!o.featureOn && (
        <Banner tone="warn">
          <span>
            Marketing is off for {o.salonName}. You can look around, but nothing can be saved or sent.{' '}
            {scope.admin ? 'Turn it on in Features.' : <Link to="/app/business-features">Turn it on in Features</Link>}
          </span>
        </Banner>
      )}
      {!o.hasAddress && (
        <Banner tone="info">
          <span>Add your business address in Settings: emails show it at the bottom (US law).</span>
        </Banner>
      )}
      <div className="mk-reach" aria-label="Who you can reach">
        <div className="mk-reach-item">
          <Users size={18} aria-hidden="true" />
          <div><p className="n">{o.audience.clients}</p><p className="l">Clients</p></div>
        </div>
        {(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'] as Channel[]).map((c) => {
          const Icon = ICON[c];
          const ch = o.channels[c];
          return (
            <div key={c} className={`mk-reach-item ${ch?.ready ? '' : 'off'}`} title={SOURCE_LABEL[ch?.source ?? 'NONE']}>
              <Icon size={18} aria-hidden="true" />
              <div>
                <p className="n">{ch?.ready ? o.audience.reach[c] ?? 0 : '–'}</p>
                <p className="l">{CHANNEL_LABEL[c]}</p>
                <p className="s">{!ch?.ready ? 'Not set up' : c === 'IN_APP' ? 'Free' : c === 'EMAIL' ? (ch.source === 'OWN' ? 'Your own email' : 'Vela Muse email') : SOURCE_LABEL[ch.source]}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="tiny muted">Numbers show how many clients can get each kind of message (they allow it and have an email or mobile number).</p>
    </div>
  );
}
