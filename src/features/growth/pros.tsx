// Clients: find a stylist by specialty, see their shared work, and answer photo permission requests.
import './growth.css';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, Check, ImageOff, Images, MapPin, Search, ShieldCheck, X } from 'lucide-react';
import { api, errorText, serverUrl } from '@/lib/api';
import { Avatar, Card, Empty, Load, PageHeader, Pill, Section, useToast } from '@/components/ui';
import { bookLink, useCoords } from '@/features/client/shared';
import { useFeatures } from '@/lib/features';
import { WorkCard } from './portfolio';
import type { ProProfile, Work } from './types';

/** Clients: professionals by specialty, nearest first. */
export function FindPro() {
  const navigate = useNavigate();
  const c = useCoords();
  const features = useFeatures();
  const [spec, setSpec] = useState('');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const specs = useQuery({ queryKey: ['pros', 'specialties'], queryFn: () => api.get<string[]>('/pros/specialties'), staleTime: 10 * 60_000 });
  const params = new URLSearchParams();
  if (spec) params.set('specialty', spec);
  if (q) params.set('q', q);
  if (c) { params.set('lat', String(c.lat)); params.set('lng', String(c.lng)); }
  const list = useQuery({ queryKey: ['pros', spec, q, c?.lat, c?.lng], queryFn: () => api.get<ProProfile[]>(`/pros?${params}`) });
  if (!features.studioDiscovery) {
    return <div className="growth"><PageHeader title="Find a stylist" /><Empty icon={<Search />} title="Not available right now" message="Ask your studio who would suit you." /></div>;
  }
  return (
    <div className="growth">
      <PageHeader eyebrow="Discover" title="Find a stylist" sub="Search by what you need: textured hair, extensions, corrective color and more." />
      <form className="row" style={{ gap: 8, marginBottom: 10 }} onSubmit={(e) => { e.preventDefault(); setQ(text.trim()); }}>
        <input className="input" aria-label="Search by name, studio or specialty" placeholder="Name, studio or specialty" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary" type="submit"><Search size={16} /> Search</button>
      </form>
      <div className="row wrap" style={{ gap: 6, marginBottom: 16 }} role="group" aria-label="Specialty">
        <button type="button" className="chip" aria-pressed={spec === ''} onClick={() => setSpec('')}>All</button>
        {(specs.data ?? []).map((s) => <button key={s} type="button" className="chip" aria-pressed={spec === s} onClick={() => setSpec(spec === s ? '' : s)}>{s}</button>)}
      </div>
      <Load q={list}>{(pros) => pros.length === 0 ? (
        <Empty icon={<Search />} title="No one found" message={spec ? `No one lists ${spec} yet. Try another specialty.` : 'Try another search.'} />
      ) : (
        <div className="pf-grid">
          {pros.map((p) => (
            <Card key={p.userId} className="pf-card" onClick={() => navigate(`/app/pros/${p.userId}`)}>
              {p.coverUrl ? <img className="pf-media" style={{ height: 170 }} src={serverUrl(p.coverUrl)} alt={`Work by ${p.fullName}`} loading="lazy" />
                : <div className="pf-media pf-noimg" style={{ height: 170 }}><ImageOff aria-hidden="true" /></div>}
              <div className="row" style={{ gap: 10, marginTop: 10 }}>
                <Avatar name={p.fullName} url={p.avatarUrl} size={40} />
                <div style={{ minWidth: 0 }}>
                  <p className="bold">{p.fullName}</p>
                  <p className="tiny muted"><MapPin size={12} aria-hidden="true" /> {p.salonName}{p.distanceMiles != null ? ` · ${p.distanceMiles} mi` : ''}</p>
                </div>
              </div>
              {p.specialties.length > 0 && <div className="row wrap" style={{ gap: 4, marginTop: 8 }}>{p.specialties.slice(0, 4).map((s) => <Pill key={s}>{s}</Pill>)}</div>}
              <p className="tiny muted" style={{ marginTop: 6 }}>{!p.workCount ? 'No shared work yet' : p.workCount === 1 ? '1 piece of work' : `${p.workCount} pieces of work`}{p.licensed ? ' · Licensed' : ''}</p>
            </Card>
          ))}
        </div>
      )}</Load>
    </div>
  );
}

/** One professional: profile, specialties and shared work, with a way to book with them. */
export function ProDetail() {
  const { userId } = useParams();
  const q = useQuery({ queryKey: ['pros', 'one', userId], queryFn: () => api.get<ProProfile>(`/pros/${userId}`) });
  return (
    <div className="growth">
      <Link to="/app/find" className="btn btn-text btn-sm"><ArrowLeft size={16} /> All stylists</Link>
      <Load q={q}>{(p) => (
        <>
          <div className="row" style={{ gap: 14, margin: '10px 0 14px' }}>
            <Avatar name={p.fullName} url={p.avatarUrl} size={64} />
            <div style={{ minWidth: 0 }}>
              <h1 className="pf-name">{p.fullName}</h1>
              <p className="small muted">{p.salonName}{p.licensed ? ' · Licensed' : ''}</p>
            </div>
          </div>
          {p.bio && <p style={{ whiteSpace: 'pre-line', marginBottom: 10 }}>{p.bio}</p>}
          {p.specialties.length > 0 && <div className="row wrap" style={{ gap: 6, marginBottom: 14 }}>{p.specialties.map((s) => <Pill key={s}>{s}</Pill>)}</div>}
          {p.salonId != null && (
            <Link className="btn btn-primary" to={bookLink({ salonId: p.salonId, stylistId: p.userId })}><CalendarPlus size={18} /> Book with {p.fullName.split(' ')[0]}</Link>
          )}
          <Section title="Work" count={(p.work ?? []).length}>
            {(p.work ?? []).length === 0 ? <Empty icon={<Images />} title="No shared work yet" />
              : <div className="pf-grid">{(p.work ?? []).map((w) => <WorkCard key={w.id} w={w} />)}</div>}
          </Section>
        </>
      )}</Load>
    </div>
  );
}

/** Clients: requests to show photos of them, and the permissions they gave (which they can take back). */
export function PhotoRequests() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['photo-requests'], queryFn: () => api.get<Work[]>('/portfolio/consents') });
  const answer = useMutation({
    mutationFn: ({ id, allow }: { id: number; allow: boolean }) => api.post<Work>(`/portfolio/consents/${id}`, { allow }),
    onSuccess: (_, v) => { qc.invalidateQueries({ queryKey: ['photo-requests'] }); toast(v.allow ? 'Thanks, permission given' : 'Saved. It stays private.'); },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <div className="growth">
      <PageHeader eyebrow="Privacy" title="Photo permissions" sub="Stylists and students ask before they show photos of your hair in their portfolio. You can change your mind at any time." />
      <Load q={q}>{(list) => list.length === 0 ? <Empty icon={<ShieldCheck />} title="No requests" message="When someone asks to share a photo of you, it shows here." /> : (
        <div className="pf-grid">
          {list.map((w) => (
            <div key={w.id}>
              <WorkCard w={w} />
              <Card>
                <p className="small"><b>{w.ownerName}</b> {w.consent === 'REQUESTED' ? 'would like to show this.' : w.consent === 'GIVEN' ? 'may show this.' : 'may not show this.'}</p>
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  {w.consent !== 'GIVEN' && <button className="btn btn-primary btn-sm" disabled={answer.isPending} onClick={() => answer.mutate({ id: w.id, allow: true })}><Check size={16} /> Allow</button>}
                  {(w.consent === 'REQUESTED' || w.consent === 'GIVEN') && (
                    <button className="btn btn-ghost btn-sm" disabled={answer.isPending} onClick={() => answer.mutate({ id: w.id, allow: false })}><X size={16} /> {w.consent === 'GIVEN' ? 'Withdraw' : "Don't allow"}</button>
                  )}
                </div>
              </Card>
            </div>
          ))}
        </div>
      )}</Load>
    </div>
  );
}
