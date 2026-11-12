import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, MapPin, Navigation, Phone, Search, SearchX, Sparkles, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { DISCOVERY_OFF_NOTE, useFeatures } from '@/lib/features';
import { minutesLabel, usd } from '@/lib/format';
import { LEGAL } from '@/lib/legal';
import type { Salon, Service } from '@/lib/types';
import { Empty, ErrorState, Modal, Pill, Section, Spinner, Thumb } from '@/components/ui';
import { HomeCarousel, PackageInfo, PackageRow, isOneVisit, usePackage, usePublicHome } from '@/features/packages/shared';
import type { Slide } from '@/features/packages/types';
import { BrandMark } from '@/components/BrandMark';
import { ServiceGrid } from '@/features/client/ClientHome';
import {
  SalonPicker, directionsUrl, distanceLabel, photoSrc, pickSalon, priceOf, savedSalonId, telUrl, todayLabel, useAutoLocate, useCoords,
} from '@/features/client/shared';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** The first page for visitors (no account needed): nearest studio, its menu and search. Booking needs an account. */
export default function Guest() {
  const navigate = useNavigate();
  const features = useFeatures();
  useAutoLocate();
  const c = useCoords();
  const salonsQ = useQuery({
    queryKey: ['public', 'salons', c?.lat, c?.lng],
    queryFn: () => api.get<Salon[]>(`/public/catalog/salons${c ? `?lat=${c.lat}&lng=${c.lng}` : ''}`, { auth: false }),
    placeholderData: keepPreviousData,
  });
  const [chosenId, setChosenId] = useState<number | null>(savedSalonId);
  const [picking, setPicking] = useState(false);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Service | null>(null);
  const [openPkgId, setOpenPkgId] = useState<number | null>(null);

  const salons = salonsQ.data ?? [];
  const salon = pickSalon(salons, chosenId, null);
  const salonId = salon?.salonId ?? null;
  const servicesQ = useQuery({
    queryKey: ['public', 'services', salonId],
    queryFn: () => api.get<Service[]>(`/public/catalog/services${salonId ? `?salonId=${salonId}` : ''}`, { auth: false }),
    enabled: !salonsQ.isLoading,
  });
  const services = useMemo(
    () =>
      [...(servicesQ.data ?? [])]
        .filter((s) => s.active !== false)
        .sort((a, b) => {
          if (!!a.featured !== !!b.featured) return a.featured ? -1 : 1;
          if (!!a.popular !== !!b.popular) return a.popular ? -1 : 1;
          return a.name.localeCompare(b.name);
        }),
    [servicesQ.data],
  );
  const cats = useMemo(() => [...new Set(services.map((s) => s.category))], [services]);
  const q = search.trim().toLowerCase();
  const matches = services.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q),
  );
  const popular = services.filter((s) => s.featured || s.popular);
  const carousel = (popular.length >= 3 ? popular : [...popular, ...services.filter((s) => !popular.includes(s))]).slice(0, 8);
  const shown = category === 'All' ? cats.flatMap((cat) => services.filter((s) => s.category === cat)) : services.filter((s) => s.category === category);
  const loading = salonsQ.isLoading || servicesQ.isLoading;
  const homeQ = usePublicHome(salonId, !salonsQ.isLoading);
  const slides = homeQ.data?.banners ?? [];
  const packages = homeQ.data?.packages ?? [];
  const pkgQ = usePackage(openPkgId);
  const openPkg = openPkgId != null ? pkgQ.data ?? packages.find((p) => p.id === openPkgId) ?? null : null;
  const openSlide = (s: Slide) => {
    if (s.linkType === 'SERVICE') {
      const svc = services.find((x) => String(x.id) === s.linkValue);
      if (svc) setOpen(svc);
    } else if (s.linkType === 'PACKAGE' && Number(s.linkValue) > 0) setOpenPkgId(Number(s.linkValue));
    else if (s.linkType === 'MEMBERSHIP' || s.linkType === 'BOOK') navigate('/signup');
  };

  const topBar = (
    <header className="guest-top">
      <Link to="/" className="row" style={{ gap: 10, color: 'inherit' }} aria-label="Vela Muse home">
        <BrandMark size={34} />
        <span className="guest-word">VELA MUSE</span>
      </Link>
      <span className="grow" />
      <Link to="/login" className="btn btn-ghost btn-sm">Sign in</Link>
      <Link to="/signup" className="btn btn-primary btn-sm">Create account</Link>
    </header>
  );

  if (!features.studioDiscovery) {
    return (
      <div className="guest">
        {topBar}
        <div className="content" style={{ maxWidth: 720 }}>
          <Empty icon={<MapPin size={40} />} title="Browsing is off" message={DISCOVERY_OFF_NOTE} />
        </div>
      </div>
    );
  }

  return (
    <div className="guest">
      {topBar}
      <main className="content" id="main">
        <header className="page-head" style={{ marginBottom: 0 }}>
          <div style={{ minWidth: 0, width: '100%' }}>
            <h1>{greeting()}</h1>
            <button className="cl-salon-line" onClick={() => salons.length && setPicking(true)} aria-label="Choose a studio">
              <MapPin size={18} aria-hidden="true" />
              <span>
                {salon
                  ? `${salon.distanceMiles != null ? 'Near you: ' : ''}${salon.name}${distanceLabel(salon) ? ` · ${distanceLabel(salon)}` : ''}`
                  : 'Choose a studio'}
              </span>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="cl-search">
          <Search size={18} />
          <input className="input" type="search" aria-label="Search services" placeholder="Search haircut, color, blowout…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {!q && <HomeCarousel key={salonId ?? 0} slides={slides} onAction={openSlide} />}

        {loading ? (
          <Spinner />
        ) : servicesQ.error ? (
          <ErrorState error={(servicesQ.error as Error).message} onRetry={() => servicesQ.refetch()} />
        ) : q ? (
          <Section title="Results" count={matches.length}>
            {matches.length ? <ServiceGrid services={matches} onOpen={setOpen} showRating={features.reviews} />
              : <Empty icon={<SearchX size={40} />} title="No services match" message="Try another word." />}
          </Section>
        ) : (
          <>
            {salon && (
              <div className="hero cl-hero">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <span className="label">{salon.distanceMiles != null ? `Your nearest studio · ${distanceLabel(salon)}` : 'Our studio'}</span>
                  <Pill tone={salon.openNow ? 'ok' : 'neutral'}>{salon.openNow ? 'Open now' : 'Closed now'}</Pill>
                </div>
                <h2 style={{ fontSize: 24, marginTop: 8 }}>{salon.name}</h2>
                {salon.address && <p className="muted small" style={{ marginTop: 4 }}>{salon.address}</p>}
                <p className="muted small" style={{ marginTop: 2 }}>{todayLabel(salon)}</p>
                <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
                  {features.booking && <Link to="/signup" className="btn btn-gold btn-sm">Book a visit</Link>}
                  <a className="btn btn-ghost btn-sm" href={directionsUrl(salon)} target="_blank" rel="noreferrer"><Navigation size={16} /> Directions</a>
                  {telUrl(salon.phone) && <a className="btn btn-ghost btn-sm" href={telUrl(salon.phone)!}><Phone size={16} /> Call</a>}
                  {salons.length > 1 && <button className="btn btn-text btn-sm" onClick={() => setPicking(true)}>Change studio</button>}
                </div>
              </div>
            )}

            {carousel.length > 0 && (
              <Section title={salon ? `Popular at ${salon.name.replace('Vela Muse ', '')}` : 'Popular now'}>
                <div className="cl-carousel">
                  {carousel.map((s) => {
                    const src = photoSrc(s.imageUrl);
                    return (
                      <button key={s.id} className="cl-pop" style={src ? { backgroundImage: `url("${src}")` } : undefined} onClick={() => setOpen(s)}
                        aria-label={`${s.name}, ${minutesLabel(s.durationMinutes)}, ${usd(priceOf(s))}`}>
                        {!src && <span className="ph" aria-hidden="true">VELA</span>}
                        {(s.popular || s.featured) && <span className="tag"><Pill tone="warn">Popular</Pill></span>}
                        <span className="info">
                          <span className="title">{s.name}</span>
                          <span className="meta">
                            <span>{minutesLabel(s.durationMinutes)} · {usd(priceOf(s))}</span>
                            {features.reviews && s.rating != null && (
                              <span className="row" style={{ gap: 3 }}>
                                <Star size={15} fill="var(--champagne)" color="var(--champagne)" aria-hidden="true" /> {s.rating.toFixed(1)}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}

            {packages.length > 0 && (
              <Section title="Packages" count={packages.length}>
                <PackageRow packages={packages} onOpen={(p) => setOpenPkgId(p.id)} />
              </Section>
            )}

            {cats.length > 0 && (
              <div className="scroll-x" style={{ marginTop: 22 }} role="group" aria-label="Category">
                {['All', ...cats].map((cat) => (
                  <button key={cat} type="button" className="chip" style={{ flex: '0 0 auto' }} aria-pressed={category === cat} onClick={() => setCategory(cat)}>
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {services.length === 0 ? (
              <Empty icon={<Sparkles size={40} />} title="No services at this studio yet" message="Try another studio." />
            ) : (
              <Section title={category === 'All' ? 'All services' : category} count={shown.length}>
                <ServiceGrid services={shown} onOpen={setOpen} showRating={features.reviews} showCategory={category === 'All'} />
              </Section>
            )}
          </>
        )}

        <p className="row center small" style={{ marginTop: 32 }}>
          <a className="btn btn-text btn-sm" href={LEGAL.privacy} target="_blank" rel="noreferrer">Privacy Policy</a>
          <a className="btn btn-text btn-sm" href={LEGAL.terms} target="_blank" rel="noreferrer">Terms of Service</a>
          <a className="btn btn-text btn-sm" href={LEGAL.support} target="_blank" rel="noreferrer">Help</a>
        </p>
      </main>

      <SalonPicker open={picking} onClose={() => setPicking(false)} salons={salons} selectedId={salon?.salonId}
        onPick={(s) => { setChosenId(s.salonId); setCategory('All'); }} />

      <Modal open={openPkgId != null} onClose={() => setOpenPkgId(null)} title={openPkg?.name ?? 'Package'}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setOpenPkgId(null)}>Close</button>
          {openPkg && (isOneVisit(openPkg) ? features.booking : true) && (
            <button className="btn btn-gold" onClick={() => navigate('/login')}>{openPkg && isOneVisit(openPkg) ? 'Sign in to book' : 'Sign in to buy'}</button>
          )}
        </>}>
        {openPkg ? (
          <div className="stack">
            <PackageInfo p={openPkg} />
            <p className="small muted">New here? <Link to="/signup" className="bold">Create a free account</Link> to {isOneVisit(openPkg) ? 'book it' : 'buy it'}.</p>
          </div>
        ) : pkgQ.error ? (
          <ErrorState error={(pkgQ.error as Error).message} onRetry={() => pkgQ.refetch()} />
        ) : <Spinner />}
      </Modal>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button>
          {features.booking && <button className="btn btn-gold" onClick={() => navigate('/login')}>Sign in to book</button>}
        </>}>
        {open && (
          <div className="stack">
            <Thumb url={open.imageUrl} w="100%" h={200} radius={16} label={open.name} />
            <p className="muted small">
              {[open.category, minutesLabel(open.durationMinutes), features.reviews && open.rating ? `★ ${open.rating} (${open.reviewCount})` : null,
                salon?.name ?? open.salonName].filter(Boolean).join(' · ')}
            </p>
            {open.description && <p>{open.description}</p>}
            <p style={{ font: '600 26px var(--display)' }}>
              {usd(priceOf(open))}
              {open.discountPrice != null && <span className="soft" style={{ fontSize: 15, textDecoration: 'line-through', marginLeft: 8 }}>{usd(open.price)}</span>}
            </p>
            {features.booking && (
              <p className="small muted">New here? <Link to="/signup" className="bold">Create a free account</Link> to book.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
