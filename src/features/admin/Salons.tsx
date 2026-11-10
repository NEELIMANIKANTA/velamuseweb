import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Armchair, Globe, Info, MapPin, Minus, Pencil, Phone, Plus, Search, Store, Trash2, Users, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Banner, Card, Chips, Confirm, Empty, ErrorState, Modal, PageHeader, Pill, Spinner, Switch, useToast } from '@/components/ui';
import {
  CHAIR_PRESETS, clampChairs, mapsUrl, setChairCount, TYPE_LABEL, useChairCounts, useSalons, zoneName, type SalonRow,
} from './shared';
import './admin.css';

type TypeFilter = 'ALL' | 'SALON' | 'ACADEMY' | 'HYBRID';

/** Salons & academy branches: list, search, activate, chairs, delete. Add/edit is /app/salons/:id. */
export default function Salons() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const salons = useSalons();
  const chairs = useChairCounts(salons.data);
  const [query, setQuery] = useState('');
  const [type, setType] = useState<TypeFilter>('ALL');
  const [guide, setGuide] = useState(true);
  const [howOpen, setHowOpen] = useState(false);
  const [chairsFor, setChairsFor] = useState<SalonRow | null>(null);
  const [deleting, setDeleting] = useState<SalonRow | null>(null);

  const all = salons.data ?? [];
  const q = query.trim().toLowerCase();
  const shown = all.filter(
    (s) =>
      (type === 'ALL' || (s.salonType || '').toUpperCase() === type) &&
      (!q || s.name.toLowerCase().includes(q) || (s.address ?? '').toLowerCase().includes(q) || (s.phone ?? '').toLowerCase().includes(q)),
  );
  const countOf = (t: TypeFilter) => (t === 'ALL' ? all.length : all.filter((s) => (s.salonType || '').toUpperCase() === t).length);

  const toggle = useMutation({
    mutationFn: (s: SalonRow) => api.patch<SalonRow>(`/salons/${s.salonId}/toggle-status`),
    onMutate: async (s) => {
      await qc.cancelQueries({ queryKey: ['admin', 'salons'] });
      const prev = qc.getQueryData<SalonRow[]>(['admin', 'salons']);
      qc.setQueryData<SalonRow[]>(['admin', 'salons'], (x) => x?.map((r) => (r.salonId === s.salonId ? { ...r, active: !r.active } : r)));
      return { prev };
    },
    onSuccess: (u) => {
      qc.setQueryData<SalonRow[]>(['admin', 'salons'], (x) => x?.map((r) => (r.salonId === u.salonId ? { ...r, ...u } : r)));
      toast(`${u.name} is now ${u.active ? 'active' : 'inactive'}`);
    },
    onError: (e, _s, ctx) => {
      if (ctx?.prev) qc.setQueryData(['admin', 'salons'], ctx.prev);
      toast(`Couldn't update status: ${errorText(e)}`, true);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'salons'] }),
  });

  const remove = useMutation({
    mutationFn: (s: SalonRow) => api.del<string>(`/salons/${s.salonId}`),
    onSuccess: (_d, s) => {
      setDeleting(null);
      toast(`"${s.name}" deleted`);
      qc.invalidateQueries({ queryKey: ['admin', 'salons'] });
    },
    onError: (e) => toast(`Couldn't delete: ${errorText(e)}`, true),
  });

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Salons"
        sub="Configure salon branch locations, academy campuses, and assigned chair station counts."
        actions={
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => setHowOpen(true)}><Info size={16} /> How branches work</button>
            <button className="btn btn-primary" onClick={() => navigate('/app/salons/new')}><Plus size={18} /> Add branch</button>
          </>
        }
      />

      {guide && (
        <Card className="warm" style={{ marginBottom: 16 }}>
          <div className="row-top between">
            <div className="stack" style={{ gap: 6 }}>
              <p className="tiny bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>Branch assignment</p>
              <p className="small row-top" style={{ gap: 8 }}>
                <Globe size={15} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                <span><b>Clients:</b> <span className="muted">Universal across all locations. Clients can visit or book at any salon without a fixed branch.</span></span>
              </p>
              <p className="small row-top" style={{ gap: 8 }}>
                <Users size={15} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2 }} />
                <span><b>Staff & students:</b> <span className="muted">Assigned to their salon or academy campus in <Link to="/app/users">Users</Link>.</span></span>
              </p>
            </div>
            <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label="Hide this note" onClick={() => setGuide(false)}><X size={16} /></button>
          </div>
        </Card>
      )}

      <div className="row wrap" style={{ gap: 10, marginBottom: 12 }}>
        <div className="adm-search">
          <Search size={17} aria-hidden="true" />
          <input className="input" type="search" placeholder="Search by name, address, or phone" aria-label="Search salons" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {!salons.isLoading && <Pill tone="ok">{all.filter((s) => s.active).length} active</Pill>}
      </div>
      <Chips<TypeFilter>
        label="Branch type"
        value={type}
        onChange={setType}
        options={[
          { value: 'ALL', label: `All branches (${countOf('ALL')})` },
          { value: 'SALON', label: `Salons (${countOf('SALON')})` },
          { value: 'ACADEMY', label: `Academies (${countOf('ACADEMY')})` },
          { value: 'HYBRID', label: `Hybrids (${countOf('HYBRID')})` },
        ]}
      />

      <div style={{ marginTop: 16 }}>
        {salons.isLoading ? (
          <Spinner />
        ) : salons.error ? (
          <ErrorState error={errorText(salons.error)} onRetry={() => salons.refetch()} />
        ) : shown.length === 0 ? (
          <Empty
            icon={<Store size={40} />}
            title="No branches found"
            message={q || type !== 'ALL' ? 'Try clearing your filter or searching for another keyword.' : 'Get started by creating your first salon or academy branch.'}
            action={!q && type === 'ALL' ? <button className="btn btn-primary btn-sm" onClick={() => navigate('/app/salons/new')}>Add branch</button> : undefined}
          />
        ) : (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            {shown.map((s) => (
              <SalonCard
                key={s.salonId}
                salon={s}
                chairs={chairs.data?.[s.salonId] ?? 6}
                busy={toggle.isPending && toggle.variables?.salonId === s.salonId}
                onToggle={() => toggle.mutate(s)}
                onChairs={() => setChairsFor(s)}
                onDelete={() => setDeleting(s)}
              />
            ))}
          </div>
        )}
      </div>

      <Modal open={howOpen} onClose={() => setHowOpen(false)} title="How branches work"
        actions={<button className="btn btn-primary" onClick={() => setHowOpen(false)}>Got it</button>}>
        <div className="stack">
          <div>
            <p className="bold">Clients (universal across locations)</p>
            <p className="small muted">Clients have access to all salons and locations. They are not restricted to any single branch and can book services at any active salon.</p>
          </div>
          <div>
            <p className="bold">Staff & students (operating branch)</p>
            <p className="small muted">Stylists, managers, and academy students are attached to one salon. This decides their schedules, chair bookings, and academy class rosters. Change branch assignments in Users.</p>
          </div>
        </div>
      </Modal>

      {chairsFor && (
        <ChairsDialog salon={chairsFor} current={chairs.data?.[chairsFor.salonId] ?? 6} onClose={() => setChairsFor(null)} />
      )}

      <Confirm
        open={!!deleting}
        title="Remove salon branch"
        danger
        confirm="Delete branch"
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        message={deleting ? `Are you sure you want to remove "${deleting.name}"? This can't be undone and will unassign any staff or clients mapped to this branch.` : ''}
      />
    </>
  );
}

function SalonCard({ salon, chairs, busy, onToggle, onChairs, onDelete }: {
  salon: SalonRow; chairs: number; busy: boolean; onToggle: () => void; onChairs: () => void; onDelete: () => void;
}) {
  const type = (salon.salonType || 'SALON').toUpperCase();
  const map = mapsUrl(salon.latitude, salon.longitude);
  return (
    <Card>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone={type === 'ACADEMY' ? 'info' : type === 'HYBRID' ? 'warn' : 'ok'}>{TYPE_LABEL[type] ?? type}</Pill>
          <span className="tiny muted">Branch #{salon.salonId}</span>
        </div>
        <label className="row" style={{ gap: 8 }}>
          <span className="tiny bold" style={{ color: salon.active ? 'var(--ok-text)' : 'var(--muted)' }}>{salon.active ? 'Active' : 'Inactive'}</span>
          <Switch label={`${salon.name} active`} checked={salon.active} disabled={busy} onChange={onToggle} />
        </label>
      </div>
      <h3 style={{ fontSize: 19, marginTop: 10 }}>{salon.name}</h3>
      <div className="stack" style={{ gap: 6, marginTop: 8 }}>
        {salon.address && (
          <p className="small row-top" style={{ gap: 6 }}><MapPin size={15} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 2, color: 'var(--bronze)' }} /><span>{salon.address}</span></p>
        )}
        {map && (
          <p className="small row wrap" style={{ gap: 6 }}>
            <span className="muted adm-mono tiny">GPS: {salon.latitude!.toFixed(5)}°, {salon.longitude!.toFixed(5)}°</span>
            <a href={map} target="_blank" rel="noopener noreferrer" className="small bold">Open in Google Maps</a>
          </p>
        )}
        {salon.phone && <p className="small row" style={{ gap: 6 }}><Phone size={15} aria-hidden="true" style={{ color: 'var(--bronze)' }} /> {salon.phone}</p>}
        <p className="small muted">Time zone: {zoneName(salon.timeZone)}</p>
      </div>
      <hr className="sep" style={{ margin: '14px 0 10px' }} />
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill tone="neutral"><Users size={13} aria-hidden="true" /> {salon.memberCount ?? 0} assigned</Pill>
          <Pill tone="neutral"><Armchair size={13} aria-hidden="true" /> {chairs} chairs</Pill>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" style={{ width: 38, height: 38 }} aria-label={`Set chairs for ${salon.name} (${chairs} chairs)`} title="Chair capacity" onClick={onChairs}><Armchair size={17} /></button>
          <Link className="icon-btn" style={{ width: 38, height: 38 }} aria-label={`Edit ${salon.name}`} title="Edit branch" to={`/app/salons/${salon.salonId}`}><Pencil size={17} /></Link>
          <button className="icon-btn" style={{ width: 38, height: 38, color: 'var(--danger-text)' }} aria-label={`Delete ${salon.name}`} title="Delete branch" onClick={onDelete}><Trash2 size={17} /></button>
        </div>
      </div>
    </Card>
  );
}

/** Quick chair-capacity editor (1–32), same presets as the app. */
export function ChairStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="adm-box">
      <div className="adm-stepper">
        <button type="button" className="icon-btn" aria-label="Fewer chairs" disabled={value <= 1} onClick={() => onChange(clampChairs(value - 1))}><Minus size={18} /></button>
        <div aria-live="polite">
          <div className="big num">{value}</div>
          <div className="tiny muted" style={{ textAlign: 'center' }}>{value === 1 ? 'Station chair' : 'Station chairs'}</div>
        </div>
        <button type="button" className="icon-btn" aria-label="More chairs" disabled={value >= 32} onClick={() => onChange(clampChairs(value + 1))}><Plus size={18} /></button>
      </div>
      <p className="tiny bold" style={{ margin: '12px 0 6px' }}>Quick presets</p>
      <div className="chips" role="group" aria-label="Chair presets">
        {CHAIR_PRESETS.map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={value === p} onClick={() => onChange(p)}>{p} chairs</button>
        ))}
      </div>
    </div>
  );
}

function ChairsDialog({ salon, current, onClose }: { salon: SalonRow; current: number; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [n, setN] = useState(current);
  const save = useMutation({
    mutationFn: () => setChairCount(salon.salonId, n),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'chairs'] });
      toast(`${salon.name} capacity set to ${n} styling chairs.`);
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  return (
    <Modal open onClose={onClose} title="Chair capacity"
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save capacity'}</button>
      </>}>
      <div className="stack">
        <p className="small muted">{salon.name}</p>
        <ChairStepper value={n} onChange={setN} />
        <Banner tone="info">Stylists and managers at "{salon.name}" will see this chair layout on their salon floor right away.</Banner>
      </div>
    </Modal>
  );
}
