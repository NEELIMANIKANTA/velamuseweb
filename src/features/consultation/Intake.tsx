import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Search, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useSupervised } from '@/lib/features';
import { usd } from '@/lib/format';
import { Avatar, Banner, Card, Field, PageHeader, useToast } from '@/components/ui';
import { consultApi, saveDraft } from './data';
import { PlanBanner, blockedMessage, planBlocked, useBillingMe } from '@/features/billing/shared';
import { effectivePrice, servicesFor, startState, type Gender, type ServiceLite } from './model';
import './consult.css';

interface FoundClient {
  fullName: string;
  email: string;
  phone?: string | null;
}

/** Walk-in client intake (WalkInClientIntakeDialog): find or register the client, pick focus and service, launch the flow. */
export default function ConsultIntake() {
  const { user } = useAuth();
  const supervised = useSupervised();
  const nav = useNavigate();
  const toast = useToast();
  const billing = useBillingMe();
  const salonName = user?.salonName ?? 'Vela Flagship Atelier';
  const services = useQuery({ queryKey: ['consult', 'services', user?.salonId ?? null], queryFn: () => consultApi.services(user?.salonId) });

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [found, setFound] = useState<FoundClient | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<Gender>('Women');
  const [serviceId, setServiceId] = useState<number | null>(null);

  const list = services.data ?? [];
  const shown = servicesFor(list, gender);
  const selected: ServiceLite | null = shown.find((s) => s.id === serviceId) ?? shown[0] ?? null;

  async function search() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearched(true);
    setFound(null);
    let match: FoundClient | null = null;
    try {
      const res = await consultApi.searchUsers(q);
      const users = res?.users ?? [];
      const m = users.find((u) => u.email.toLowerCase() === q.toLowerCase() || (u.phone ?? '').includes(q)) ?? users[0];
      if (m) match = { fullName: m.fullName, email: m.email, phone: m.phone };
    } catch {
      // Stylists and students can't search the user directory: look through this salon's consultation history instead.
      try {
        const cases = await consultApi.list(user?.salonId);
        const ql = q.toLowerCase();
        const digits = q.replace(/\D/g, '');
        const c = cases.find(
          (x) => (x.clientEmail ?? '').toLowerCase() === ql || (digits.length >= 4 && (x.clientPhone ?? '').replace(/\D/g, '').includes(digits)),
        );
        if (c) match = { fullName: c.clientName, email: c.clientEmail, phone: c.clientPhone };
      } catch {
        /* offline: register as a walk-in below */
      }
    }
    setFound(match);
    if (!match) {
      if (q.includes('@')) setEmail(q);
      else setPhone(q);
    }
    setSearching(false);
  }

  function start() {
    if (!user) return;
    if (planBlocked(billing.data)) {
      // The server would refuse to save it (HTTP 402), so say so now rather than at the end.
      const student = user.activeRole === 'ROLE_STUDENT';
      toast(blockedMessage(student), true, { label: student ? 'See details' : 'See plans', onClick: () => nav('/app/plan') });
      return;
    }
    let client: FoundClient;
    if (found) {
      client = found;
    } else {
      const n = name.trim();
      const e = email.trim().toLowerCase();
      const p = phone.trim();
      if (e && (!e.includes('@') || !e.includes('.'))) {
        toast('Please enter a valid email address or leave blank for a walk-in guest.', true);
        return;
      }
      client = {
        fullName: n || p || 'Walk-in Guest',
        email: e || `guest_${Date.now() % 1000000}@vela.salon`,
        phone: p || null,
      };
    }
    const s = startState({
      client,
      stylist: { userId: user.userId, fullName: user.fullName, salonId: user.salonId, salonName: user.salonName },
      service: selected,
      salonName,
      gender,
      student: supervised,
    });
    saveDraft(s);
    nav(`/app/consult/${encodeURIComponent(s.caseId)}/edit`, { replace: true });
  }

  return (
    <>
      <PageHeader
        eyebrow={`${salonName} • Walk-in intake`}
        title="Client Onboarding & Intake"
        actions={<button className="btn btn-ghost btn-sm" onClick={() => nav('/app/consult')}><ArrowLeft size={16} /> Back</button>}
      />
      <div style={{ maxWidth: 640 }}>
        <PlanBanner />
        <Card>
          <div className="stack-lg">
            <div>
              <p className="cs-label" id="lookup-l">Lookup existing client (global search)</p>
              <form className="row" onSubmit={(e) => { e.preventDefault(); search(); }}>
                <input className="input grow" aria-labelledby="lookup-l" placeholder="Enter Email or Phone number..." value={query}
                  onChange={(e) => setQuery(e.target.value)} type="search" />
                <button className="btn btn-primary" type="submit" disabled={searching || !query.trim()}>
                  <Search size={16} /> {searching ? '…' : 'Find'}
                </button>
              </form>
            </div>

            {found ? (
              <div className="card warm tight row">
                <Avatar name={found.fullName} size={40} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <p className="bold ellipsis">{found.fullName}</p>
                  <p className="small muted ellipsis">{found.email}</p>
                  {found.phone && <p className="small muted">{found.phone}</p>}
                </div>
                <button className="btn btn-text btn-sm" onClick={() => { setFound(null); setQuery(''); setSearched(false); }}>Change</button>
              </div>
            ) : searched && !searching ? (
              <Banner tone="info"><UserPlus size={18} /> No existing account found. Register walk-in guest below:</Banner>
            ) : null}

            {!found && (
              <div className="stack">
                <Field label="Client name (optional for walk-in)" htmlFor="in-name">
                  <input id="in-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off"
                    placeholder="Client Name (or leave empty to use Phone / Guest)" />
                </Field>
                <Field label="Phone number (optional)" htmlFor="in-phone">
                  <input id="in-phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off"
                    placeholder="+1 555-0199 (Used as name if name is empty)" />
                </Field>
                <Field label="Email (optional for walk-in)" htmlFor="in-email">
                  <input id="in-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off"
                    placeholder="guest@example.com (or leave empty)" />
                </Field>
              </div>
            )}

            <div>
              <p className="cs-label">Consultation focus & gender</p>
              <div className="cs-seg3" role="group" aria-label="Consultation focus">
                {(['Women', 'Men', 'Unisex'] as Gender[]).map((g) => (
                  <button key={g} type="button" aria-pressed={gender === g} onClick={() => {
                    setGender(g);
                    const f = servicesFor(list, g);
                    if (f.length && !f.some((s) => s.id === serviceId)) setServiceId(f[0].id);
                  }}>{g}</button>
                ))}
              </div>
            </div>

            <div>
              <div className="row between">
                <label className="cs-label" htmlFor="in-service">Select service catalog item</label>
                <span className="tiny muted">{gender} Catalog</span>
              </div>
              {services.isLoading ? (
                <div className="progress" aria-label="Loading services"><span style={{ width: '40%' }} /></div>
              ) : !list.length ? (
                <p className="small muted">No services configured for this salon.</p>
              ) : (
                <select id="in-service" className="select" value={selected?.id ?? ''} onChange={(e) => setServiceId(Number(e.target.value))}>
                  {shown.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.durationMinutes}m • {usd(effectivePrice(s))})</option>
                  ))}
                </select>
              )}
            </div>

            <button className="btn btn-gold btn-block" onClick={start}>
              <Sparkles size={18} /> Launch 10-Screen Consultation Flow
            </button>
          </div>
        </Card>
      </div>
    </>
  );
}
