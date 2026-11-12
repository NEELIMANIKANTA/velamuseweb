import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, MapPin, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { DISCOVERY_OFF_NOTE, useFeatures } from '@/lib/features';
import { minutesLabel, time12, usd } from '@/lib/format';
import { LEGAL } from '@/lib/legal';
import type { Salon, Service } from '@/lib/types';
import { Card, Chips, Empty, Load, Modal, PageHeader, Pill, Section, Thumb } from '@/components/ui';

/** Look around without an account: salons and the service menu. Booking needs an account. */
export default function Guest() {
  const navigate = useNavigate();
  const salons = useQuery({ queryKey: ['public', 'salons'], queryFn: () => api.get<Salon[]>('/public/catalog/salons', { auth: false }) });
  const services = useQuery({ queryKey: ['public', 'services'], queryFn: () => api.get<Service[]>('/public/catalog/services', { auth: false }) });
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState<Service | null>(null);
  const cats = useMemo(() => ['All', ...new Set((services.data ?? []).map((s) => s.category))], [services.data]);
  const shown = (services.data ?? []).filter((s) => cat === 'All' || s.category === cat);
  const features = useFeatures();

  if (!features.studioDiscovery) {
    return (
      <div className="content" style={{ maxWidth: 720 }}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <Link to="/login" className="btn btn-text"><ArrowLeft size={18} /> Sign in</Link>
          <Link to="/signup" className="btn btn-primary btn-sm">Create account</Link>
        </div>
        <Empty icon={<MapPin size={40} />} title="Browsing is off" message={DISCOVERY_OFF_NOTE} />
      </div>
    );
  }

  return (
    <div className="content" style={{ maxWidth: 1100 }}>
      <div className="row between" style={{ marginBottom: 12 }}>
        <Link to="/login" className="btn btn-text"><ArrowLeft size={18} /> Sign in</Link>
        <Link to="/signup" className="btn btn-primary btn-sm">Create account</Link>
      </div>
      <PageHeader eyebrow="Welcome" title="Explore Vela Muse" sub="Look around our salons and menu. Create a free account when you're ready to book." />
      {features.booking && <div className="hero row between" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => navigate('/signup')} onKeyDown={(e) => e.key === 'Enter' && navigate('/signup')}>
        <div>
          <h2 style={{ fontSize: 24 }}>Book your first visit</h2>
          <p className="muted small">Free account · reminders · your hair history</p>
        </div>
        <span className="icon-btn" style={{ background: 'var(--champagne)', border: 0, color: '#17130F' }}><ArrowRight size={20} /></span>
      </div>}

      <Section title="Salons" count={salons.data?.length}>
        <Load q={salons}>
          {(list) => (
            <div className="grid-auto">
              {list.map((s) => (
                <Card key={s.salonId}>
                  <div className="row-top between">
                    <h3 style={{ fontSize: 18 }}>{s.name}</h3>
                    <Pill tone={s.openNow ? 'ok' : 'neutral'}>{s.openNow ? 'Open now' : 'Closed now'}</Pill>
                  </div>
                  <p className="muted small" style={{ marginTop: 6 }}>{s.address}</p>
                  <p className="soft small">{s.todayOpen ? `Today ${time12(s.todayOpen)} – ${time12(s.todayClose)}` : 'Closed today'}</p>
                  <div className="row wrap" style={{ marginTop: 10 }}>
                    <a className="btn btn-text btn-sm" target="_blank" rel="noreferrer"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address ?? ''}`)}`}>
                      <MapPin size={16} /> Directions
                    </a>
                    {s.phone && <a className="btn btn-text btn-sm" href={`tel:${s.phone}`}><Phone size={16} /> Call</a>}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Load>
      </Section>

      <Section title="Services" count={shown.length}>
        <div style={{ marginBottom: 14 }}>
          <Chips label="Category" options={cats.map((c) => ({ value: c, label: c }))} value={cat} onChange={setCat} />
        </div>
        <Load q={services}>
          {() => (
            <div className="grid-auto">
              {shown.map((s) => (
                <Card key={s.id} onClick={() => setOpen(s)}>
                  <div className="row">
                    <Thumb url={s.imageUrl} size={72} label={s.name} />
                    <div className="grow">
                      <p className="bold">{s.name}</p>
                      <p className="small muted">{minutesLabel(s.durationMinutes)}{features.reviews && s.rating ? ` · ★ ${s.rating}` : ''}</p>
                    </div>
                    <span style={{ font: '600 18px var(--display)' }}>{usd(s.discountPrice ?? s.price)}</span>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Load>
      </Section>

      <p className="row center small" style={{ marginTop: 32 }}>
        <a className="btn btn-text btn-sm" href={LEGAL.privacy} target="_blank" rel="noreferrer">Privacy Policy</a>
        <a className="btn btn-text btn-sm" href={LEGAL.terms} target="_blank" rel="noreferrer">Terms of Service</a>
        <a className="btn btn-text btn-sm" href={LEGAL.support} target="_blank" rel="noreferrer">Help</a>
      </p>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button>
          <button className="btn btn-gold" onClick={() => navigate('/signup')}>Sign in to book</button>
        </>}>
        {open && (
          <div className="stack">
            <Thumb url={open.imageUrl} w="100%" h={200} radius={16} label={open.name} />
            <p className="muted small">
              {[open.category, minutesLabel(open.durationMinutes), features.reviews && open.rating ? `★ ${open.rating} (${open.reviewCount})` : null, open.salonName ?? 'Every salon'].filter(Boolean).join(' · ')}
            </p>
            {open.description && <p>{open.description}</p>}
            <p style={{ font: '600 26px var(--display)' }}>
              {usd(open.discountPrice ?? open.price)}
              {open.discountPrice != null && <span className="soft" style={{ fontSize: 15, textDecoration: 'line-through', marginLeft: 8 }}>{usd(open.price)}</span>}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
