import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Images, MapPin, Navigation, Phone, Search, SearchX, Sparkles, Star, Ticket } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useFeatures } from '@/lib/features';
import { minutesLabel, parseYmd, time12, usd } from '@/lib/format';
import type { Booking, Salon, Service } from '@/lib/types';
import { Card, DateBlock, Empty, ErrorState, Pill, Section, Spinner, useToast } from '@/components/ui';
import { HomeCarousel, PackageRow, useMyPackages, usePublicHome } from '@/features/packages/shared';
import type { Slide } from '@/features/packages/types';
import {
  QK, SalonPicker, bookLink, bookingStart, directionsUrl, distanceLabel, fetchCategories, fetchMyBookings, fetchServices, isUpcoming, photoSrc, pickSalon,
  priceOf, savedSalonId, telUrl, todayLabel, useAutoLocate, useSalons,
} from './shared';

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Client home: nearest/chosen studio, next visit, popular services, the full menu by category, search. */
export default function ClientHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const salonsQ = useSalons();
  useAutoLocate();
  const features = useFeatures();
  const discovery = features.studioDiscovery;
  const reviews = features.reviews;
  const [chosenId, setChosenId] = useState<number | null>(savedSalonId);
  const [picking, setPicking] = useState(false);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const toast = useToast();

  // Back from Stripe without buying a package.
  useEffect(() => {
    if (params.get('package') === 'canceled') {
      toast("No problem, you haven't bought the package. You can buy it any time.");
      const next = new URLSearchParams(params);
      next.delete('package');
      setParams(next, { replace: true });
    }
  }, [params, setParams, toast]);

  const salons = salonsQ.data ?? [];
  const salon = pickSalon(salons, chosenId, user?.salonId);
  const salonId = salon?.salonId ?? user?.salonId ?? null;
  const homeQ = usePublicHome(salonId, !salonsQ.isLoading);
  const slides = homeQ.data?.banners ?? [];
  const packages = homeQ.data?.packages ?? [];
  const mineQ = useMyPackages(user?.activeRole === 'ROLE_CLIENT');
  const visitsLeft = (mineQ.data ?? []).filter((m) => m.status === 'ACTIVE').reduce((n, m) => n + m.visitsLeft, 0);

  const servicesQ = useQuery({ queryKey: QK.services(salonId), queryFn: () => fetchServices(salonId), enabled: !salonsQ.isLoading });
  const catsQ = useQuery({ queryKey: QK.categories, queryFn: fetchCategories });
  const bookingsQ = useQuery({ queryKey: QK.bookings, queryFn: fetchMyBookings });

  const services = useMemo(() => servicesQ.data ?? [], [servicesQ.data]);
  const q = search.trim().toLowerCase();
  const matches = services.filter(
    (s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q),
  );
  const popular = services.filter((s) => s.featured || s.popular);
  // Only what the studio's manager or an admin marked Popular / Featured; none means no Popular section.
  const carousel = popular.slice(0, 8);
  const cats = useMemo(() => {
    const named = (catsQ.data ?? []).filter((c) => services.some((s) => s.category === c));
    // Services in a category missing from the category list still show (at the end).
    const extra = [...new Set(services.map((s) => s.category))].filter((c) => !named.includes(c));
    return [...named, ...extra];
  }, [catsQ.data, services]);
  const shownCats = category === 'All' ? cats : cats.filter((c) => c === category);

  const next = useMemo(() => {
    const up = (bookingsQ.data ?? []).filter(isUpcoming).sort((a, b) => bookingStart(a) - bookingStart(b));
    return up[0] ?? null;
  }, [bookingsQ.data]);

  const openService = (s: Service) => navigate(`/app/services/${s.id}${salon ? `?salonId=${salon.salonId}` : ''}`);
  const openSlide = (s: Slide) => {
    if (s.linkType === 'SERVICE' && s.linkValue) navigate(`/app/services/${s.linkValue}${salon ? `?salonId=${salon.salonId}` : ''}`);
    else if (s.linkType === 'PACKAGE' && s.linkValue) navigate(`/app/packages/${s.linkValue}`);
    else if (s.linkType === 'MEMBERSHIP') navigate('/app/membership');
    else if (s.linkType === 'BOOK') navigate(bookLink({ salonId: salon?.salonId }));
    else if (s.linkType === 'PAGE' && s.linkValue) navigate(s.linkValue === 'packages' ? '/app/membership#packages' : `/app/${s.linkValue}`);
    else if (s.linkType === 'CATEGORY' && s.linkValue) {
      setCategory(s.linkValue);
      window.setTimeout(() => document.getElementById('all-services')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  };
  const first = (user?.fullName ?? '').trim().split(/\s+/)[0];
  const loading = salonsQ.isLoading || servicesQ.isLoading;

  return (
    <>
      <HomeBar
        title={`${greeting()}${first ? `, ${first}` : ''}`}
        salon={salon}
        canPick={discovery && salons.length > 0}
        onPick={() => setPicking(true)}
        search={search}
        onSearch={setSearch}
      />

      {!q && <HomeCarousel key={salonId ?? 0} slides={slides} onAction={openSlide} />}

      {loading ? (
        <Spinner />
      ) : servicesQ.error ? (
        <ErrorState error={(servicesQ.error as Error).message} onRetry={() => servicesQ.refetch()} />
      ) : q ? (
        <Section title="Results" count={matches.length}>
          {matches.length ? <ServiceGrid services={matches} onOpen={openService} showRating={reviews} /> : <Empty icon={<SearchX size={40} />} title="No services match" message="Try another word." />}
        </Section>
      ) : (
        <>
          {salon && <StudioLine salon={salon} />}

          {next && <NextVisit booking={next} onOpen={() => navigate('/app/bookings')} />}

          {visitsLeft > 0 && (
            <Card onClick={() => navigate('/app/membership#packages')} style={{ marginTop: 12 }}>
              <div className="row">
                <Ticket size={22} color="var(--bronze)" aria-hidden="true" />
                <div className="grow">
                  <p className="bold">My packages</p>
                  <p className="small muted">{visitsLeft} prepaid visit{visitsLeft === 1 ? '' : 's'} left</p>
                </div>
                <ChevronRight size={20} aria-hidden="true" />
              </div>
            </Card>
          )}

          <Card onClick={() => navigate('/app/inspiration')} style={{ marginTop: 12 }}>
            <div className="row">
              <Images size={22} color="var(--bronze)" aria-hidden="true" />
              <div className="grow">
                <p className="bold">My inspiration</p>
                <p className="small muted">Save looks and photos. Your stylist sees them at your consultation.</p>
              </div>
              <ChevronRight size={20} aria-hidden="true" />
            </div>
          </Card>

          {carousel.length > 0 && (
            <Section title={salon ? `Popular at ${salon.name.replace('Vela Muse ', '')}` : 'Popular now'}>
              <div className="cl-carousel">
                {carousel.map((s) => {
                  const src = photoSrc(s.imageUrl);
                  return (
                    <button
                      key={s.id}
                      className="cl-pop"
                      style={src ? { backgroundImage: `url("${src}")` } : undefined}
                      onClick={() => openService(s)}
                      aria-label={`${s.name}, ${minutesLabel(s.durationMinutes)}, ${usd(priceOf(s))}`}
                    >
                      {!src && <span className="ph" aria-hidden="true">VELA</span>}
                      {(s.popular || s.featured) && (
                        <span className="tag">
                          <Pill tone="warn">Popular</Pill>
                        </span>
                      )}
                      <span className="info">
                        <span className="title">{s.name}</span>
                        <span className="meta">
                          <span>{minutesLabel(s.durationMinutes)} · {usd(priceOf(s))}</span>
                          {reviews && s.rating != null && (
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
              <PackageRow packages={packages} onOpen={(p) => navigate(`/app/packages/${p.id}`)} />
            </Section>
          )}

          <div className="scroll-x" style={{ marginTop: 22 }} role="group" aria-label="Category">
            {['All', ...cats].map((c) => (
              <button key={c} type="button" className="chip" style={{ flex: '0 0 auto' }} aria-pressed={category === c} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>

          <div id="all-services" aria-hidden="true" />
          {services.length === 0 && (
            <Empty icon={<Sparkles size={40} />} title="No services at this studio yet" message="Try another studio." />
          )}
          {category === 'All' ? (
            services.length > 0 && (
              <Section title="All services" count={services.length}>
                <ServiceGrid
                  services={cats.flatMap((c) => services.filter((s) => s.category === c))}
                  onOpen={openService}
                  showRating={reviews}
                  showCategory
                />
              </Section>
            )
          ) : (
            shownCats.map((c) => {
              const list = services.filter((s) => s.category === c);
              return (
                <Section key={c} title={c} count={list.length}>
                  <ServiceGrid services={list} onOpen={openService} showRating={reviews} />
                </Section>
              );
            })
          )}
        </>
      )}

      <SalonPicker
        open={picking && discovery}
        onClose={() => setPicking(false)}
        salons={salons}
        selectedId={salon?.salonId}
        onPick={(s) => {
          setChosenId(s.salonId);
          setCategory('All');
        }}
      />
    </>
  );
}

/** Greeting, studio (tap to change) and search on one row; wraps to two lines on phones. */
export function HomeBar({
  title, salon, canPick, onPick, search, onSearch,
}: {
  title: string;
  salon: Salon | null;
  canPick: boolean;
  onPick: () => void;
  search: string;
  onSearch: (v: string) => void;
}) {
  const where = salon ? `${salon.name}${distanceLabel(salon) ? ` · ${distanceLabel(salon)}` : ''}` : 'Choose a studio';
  return (
    <header className="cl-topbar">
      <h1 className="cl-hello">{title}</h1>
      {canPick ? (
        <button type="button" className="cl-loc" onClick={onPick} aria-label={`Studio: ${where}. Change studio`}>
          <MapPin size={17} aria-hidden="true" />
          <span>{where}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      ) : salon ? (
        <span className="cl-loc" style={{ cursor: 'default' }}>
          <MapPin size={17} aria-hidden="true" />
          <span>{salon.name}</span>
        </span>
      ) : null}
      <div className="cl-search">
        <Search size={18} />
        <input className="input" type="search" aria-label="Search services" placeholder="Search haircut, color, blowout…"
          value={search} onChange={(e) => onSearch(e.target.value)} />
      </div>
    </header>
  );
}

/** The chosen studio in one slim line: open now, today's hours, address, and quick actions. */
export function StudioLine({ salon, bookTo }: { salon: Salon; bookTo?: string }) {
  return (
    <div className={`cl-studio${bookTo ? ' has-book' : ''}`}>
      <div className="cl-studio-info">
        <Pill tone={salon.openNow ? 'ok' : 'neutral'}>{salon.openNow ? 'Open now' : 'Closed now'}</Pill>
        <span className="small cl-studio-hours">{todayLabel(salon).replace(/^Open now · /, '')}</span>
        {salon.address && <span className="small muted cl-studio-addr">{salon.address}</span>}
      </div>
      <div className="cl-studio-actions">
        {bookTo && <Link to={bookTo} className="btn btn-gold btn-sm">Book a visit</Link>}
        <a className="btn btn-ghost btn-sm" href={directionsUrl(salon)} target="_blank" rel="noreferrer" aria-label={`Directions to ${salon.name}`}>
          <Navigation size={15} aria-hidden="true" /> <span className="lbl">Directions</span>
        </a>
        {telUrl(salon.phone) && (
          <a className="btn btn-ghost btn-sm" href={telUrl(salon.phone)!} aria-label={`Call ${salon.name}`}>
            <Phone size={15} aria-hidden="true" /> <span className="lbl">Call</span>
          </a>
        )}
      </div>
    </div>
  );
}

function NextVisit({ booking, onOpen }: { booking: Booking; onOpen: () => void }) {
  return (
    <Card onClick={onOpen} style={{ marginTop: 12 }}>
      <div className="row">
        <DateBlock date={parseYmd(booking.bookingDate)} />
        <div className="grow">
          <p className="eyebrow">Next visit</p>
          <p className="bold" style={{ marginTop: 4 }}>{booking.serviceName}</p>
          <p className="small muted">{[time12(booking.startTime), booking.stylistName].filter(Boolean).join(' · ')}</p>
        </div>
        {booking.status === 'IN_PROGRESS' ? <Pill tone="dark">In chair</Pill> : <ChevronRight size={20} aria-hidden="true" />}
      </div>
    </Card>
  );
}

export function ServiceGrid({
  services,
  onOpen,
  showRating = true,
  showCategory = false,
}: {
  services: Service[];
  onOpen: (s: Service) => void;
  showRating?: boolean;
  showCategory?: boolean;
}) {
  return (
    <div className="cl-grid">
      {services.map((s) => {
        const src = photoSrc(s.imageUrl);
        return (
          <button key={s.id} type="button" className="cl-svc" onClick={() => onOpen(s)}>
            <span className="photo" style={src ? { backgroundImage: `url("${src}")` } : undefined} role="img" aria-label={s.name}>
              {!src && 'VELA'}
              {s.discountPrice != null && <Pill tone="ok">Offer</Pill>}
            </span>
            <span className="body">
              {showCategory && <span className="cl-svc-cat">{s.category}</span>}
              <span className="name">{s.name}</span>
              <span className="small muted">{minutesLabel(s.durationMinutes)}</span>
              <span className="row" style={{ gap: 6 }}>
                <span className="cl-price">{usd(priceOf(s))}</span>
                {s.discountPrice != null && <span className="cl-strike">{usd(s.price)}</span>}
                <span className="grow" />
                {showRating && s.rating != null && (
                  <span className="row small bold" style={{ gap: 2 }}>
                    <Star size={14} fill="var(--champagne)" color="var(--champagne)" aria-hidden="true" />
                    {s.rating.toFixed(1)}
                  </span>
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
