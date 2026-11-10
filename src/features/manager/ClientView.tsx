import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Eye, Scissors, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { minutesLabel, usd } from '@/lib/format';
import type { Category, Service } from '@/lib/types';
import { Banner, Card, Chips, Empty, Load, PageHeader, Pill, Thumb } from '@/components/ui';
import { SalonPicker, useSalons } from './shared';

const AUDIENCES = ['All', 'Unisex', 'Women', 'Men', 'Kids'] as const;

const effective = (s: Service) => (s.discountPrice != null && s.discountPrice < s.price ? s.discountPrice : s.price);
const hasDiscount = (s: Service) => s.discountPrice != null && s.discountPrice < s.price;

/** The service menu exactly as clients see it (bookable services only), per salon. */
export default function ClientView() {
  const { user } = useAuth();
  const salons = useSalons();
  const [picked, setPicked] = useState<number | null>(null);
  const salonId = picked ?? (salons.data?.some((s) => s.salonId === user?.salonId) ? user?.salonId : salons.data?.[0]?.salonId) ?? user?.salonId ?? null;
  const [category, setCategory] = useState('All');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('All');
  const [search, setSearch] = useState('');

  const cats = useQuery({ queryKey: ['manager', 'categories'], queryFn: () => api.get<Category[]>('/catalog/categories'), staleTime: 60_000 });
  const services = useQuery({
    queryKey: ['manager', 'client-view', salonId],
    queryFn: () => api.get<Service[]>(`/catalog/services${salonId ? `?salonId=${salonId}` : ''}`),
    enabled: !salons.isLoading,
  });
  const categories = ['All', ...(cats.data ?? []).filter((c) => c.active !== false).sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map((c) => c.name)];

  const list = useMemo(() => {
    let l = (services.data ?? []).filter((s) => s.active);
    if (category !== 'All') l = l.filter((s) => s.category.toLowerCase() === category.toLowerCase());
    if (audience !== 'All') l = l.filter((s) => (s.targetAudience ?? '').toLowerCase() === audience.toLowerCase() || s.targetAudience === 'Unisex');
    const q = search.trim().toLowerCase();
    if (q) {
      l = l.filter((s) => s.name.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q)
        || s.category.toLowerCase().includes(q) || (s.tags ?? []).some((t) => t.toLowerCase().includes(q)));
    }
    return [...l].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || Number(!!b.popular) - Number(!!a.popular) || a.name.localeCompare(b.name));
  }, [services.data, category, audience, search]);
  const featured = list.filter((s) => s.featured);

  return (
    <>
      <PageHeader eyebrow="Client view" title="Book your hair journey"
        actions={<SalonPicker salons={salons.data ?? []} value={salonId} onChange={setPicked} loading={salons.isLoading} />} />
      <Banner tone="info"><Eye size={18} aria-hidden="true" /> This is the service menu exactly as clients see it. Menus vary by salon.</Banner>

      <div className="stack" style={{ margin: '18px 0' }}>
        <div className="row">
          <div className="grow" style={{ position: 'relative' }}>
            <Search size={18} aria-hidden="true" style={{ position: 'absolute', left: 14, top: 14, color: 'var(--soft)' }} />
            <input className="input" type="search" aria-label="Search services" placeholder="Search cuts, colors, blowouts, treatments…"
              style={{ paddingLeft: 42 }} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {search && <button className="icon-btn" aria-label="Clear search" onClick={() => setSearch('')}><X size={18} /></button>}
        </div>
        <div className="scroll-x" role="group" aria-label="Category">
          {categories.map((c) => (
            <button key={c} type="button" className="chip" style={{ flex: '0 0 auto' }} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
        <div className="row wrap">
          <span className="eyebrow">Gender</span>
          <Chips label="Gender" value={audience} onChange={setAudience} options={AUDIENCES.map((a) => ({ value: a, label: a }))} />
        </div>
      </div>

      <Load q={services}>
        {() =>
          list.length === 0 ? (
            <Empty icon={<Scissors size={40} />} title="No services in this category"
              message="Try selecting another category or check back soon as our stylists update their menus." />
          ) : (
            <div className="stack-lg">
              {featured.length > 0 && category === 'All' && (
                <div>
                  <p className="eyebrow" style={{ marginBottom: 10 }}>Featured specialties</p>
                  <div className="scroll-x" style={{ gap: 12, paddingBottom: 8 }}>
                    {featured.map((s) => (
                      <div key={s.id} className="hero mgr-feature">
                        <div className="row between">
                          <span className="eyebrow">{s.category}</span>
                          <span className="tiny row" style={{ gap: 4, color: '#CDBFAE' }}><Clock size={13} aria-hidden="true" /> {minutesLabel(s.durationMinutes)}</span>
                        </div>
                        <div className="grow2">
                          <h3 style={{ fontSize: 19 }} className="ellipsis">{s.name}</h3>
                          {s.description && <p className="small muted ellipsis">{s.description}</p>}
                        </div>
                        <div className="row between">
                          <span className="bold" style={{ fontSize: 18 }}>{usd(effective(s))}</span>
                          <Link className="btn btn-gold btn-sm" to={`/app/book?serviceId=${s.id}${salonId ? `&salonId=${salonId}` : ''}`}>Book</Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <p className="eyebrow" style={{ marginBottom: 10 }}>All available services</p>
                <div className="grid-2">
                  {list.map((s) => <ServiceCard key={s.id} s={s} salonId={salonId} />)}
                </div>
              </div>
            </div>
          )
        }
      </Load>
    </>
  );
}

function ServiceCard({ s, salonId }: { s: Service; salonId: number | null }) {
  return (
    <Card>
      <div className="row between wrap" style={{ gap: 6 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone="dark">{s.category}</Pill>
          {s.targetAudience && <Pill>{s.targetAudience}</Pill>}
          {s.salonName && <Pill tone="info">{s.salonName}</Pill>}
        </div>
        {s.stylistName && <span className="tiny muted" style={{ fontStyle: 'italic' }}>Offered by {s.stylistName}</span>}
      </div>
      <div className="row-top" style={{ marginTop: 12 }}>
        <Thumb url={s.imageUrl} size={72} label={s.name} />
        <div className="grow">
          <p className="bold">{s.name}</p>
          {s.description && <p className="small muted" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{s.description}</p>}
        </div>
      </div>
      <div className="row between wrap" style={{ marginTop: 12 }}>
        <div className="row" style={{ gap: 10 }}>
          <span className="bold" style={{ fontSize: 18 }}>{usd(effective(s))}</span>
          {hasDiscount(s) && <span className="mgr-strike" aria-label={`was ${usd(s.price)}`}>{usd(s.price)}</span>}
          <span className="tiny muted row" style={{ gap: 4 }}><Clock size={13} aria-hidden="true" /> {minutesLabel(s.durationMinutes)}</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn btn-ghost btn-sm" to={`/app/services/${s.id}`}>Details</Link>
          <Link className="btn btn-primary btn-sm" to={`/app/book?serviceId=${s.id}${salonId ? `&salonId=${salonId}` : ''}`}>Book</Link>
        </div>
      </div>
    </Card>
  );
}
