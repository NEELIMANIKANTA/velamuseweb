import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, MapPin } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Spinner, Switch, useToast } from '@/components/ui';
import { ChairStepper } from './Salons';
import {
  COUNTRY_CODES, DEFAULT_TIME_ZONE, formatPhone, mapsUrl, phoneExample, phoneRequirement, setChairCount, splitPhone, TYPE_OPTIONS,
  US_TIME_ZONES, validatePhone, type SalonRow,
} from './shared';
import './admin.css';

/** /app/salons/:id — add (id = "new") or edit a salon branch. */
export default function SalonEdit() {
  const { id = 'new' } = useParams();
  const { user } = useAuth();
  const isNew = id === 'new';
  const salonId = Number(id);
  const salon = useQuery({
    queryKey: ['admin', 'salon', salonId],
    enabled: !isNew && Number.isFinite(salonId),
    queryFn: () => api.get<SalonRow>(`/salons/${salonId}`),
  });
  const chairs = useQuery({
    queryKey: ['admin', 'salon-chairs', salonId],
    enabled: !isNew && Number.isFinite(salonId),
    queryFn: () => api.get<number>(`/consultations/chairs/count?salonId=${salonId}`).then((n) => (n > 0 ? n : 6)).catch(() => 6),
  });

  if (!hasRole(user, 'ROLE_ADMIN')) {
    return <Empty title="Admins only" message="Only platform admins can add or edit salon branches." />;
  }
  if (!isNew && !Number.isFinite(salonId)) return <Empty title="Salon not found" message="That salon doesn't exist." />;
  if (!isNew && (salon.isLoading || chairs.isLoading)) return <Spinner />;
  if (!isNew && salon.error) return <ErrorState error={errorText(salon.error)} onRetry={() => salon.refetch()} />;

  return <SalonForm key={id} existing={isNew ? undefined : salon.data} initialChairs={isNew ? 6 : chairs.data ?? 6} />;
}

function SalonForm({ existing, initialChairs }: { existing?: SalonRow; initialChairs: number }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const editing = !!existing;
  const phone0 = splitPhone(existing?.phone);

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState((existing?.salonType || 'SALON').toUpperCase());
  const [timeZone, setTimeZone] = useState(existing?.timeZone || DEFAULT_TIME_ZONE);
  const [address, setAddress] = useState(existing?.address ?? '');
  const [lat, setLat] = useState(existing?.latitude != null ? String(existing.latitude) : '');
  const [lng, setLng] = useState(existing?.longitude != null ? String(existing.longitude) : '');
  const [code, setCode] = useState(phone0.code);
  const [phone, setPhone] = useState(phone0.rest);
  const [chairs, setChairs] = useState(initialChairs);
  const [active, setActive] = useState(existing?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [name, address, phone, code, lat, lng]);

  const latNum = lat.trim() === '' ? null : Number(lat);
  const lngNum = lng.trim() === '' ? null : Number(lng);
  const pinSet = latNum != null && lngNum != null && !Number.isNaN(latNum) && !Number.isNaN(lngNum);
  const map = mapsUrl(pinSet ? latNum : null, pinSet ? lngNum : null, address);
  // A salon saved earlier with a zone outside the US list keeps it as an option instead of silently changing.
  const zones = US_TIME_ZONES.some((z) => z.value === timeZone) ? US_TIME_ZONES : [...US_TIME_ZONES, { value: timeZone, label: `${timeZone} (current)` }];

  function check(): string | null {
    const n = name.trim();
    if (!n) return 'Branch name is required. Please enter a name.';
    if (n.length < 2) return 'Branch name must be at least 2 characters long.';
    if (n.length > 150) return 'Branch name must be 150 characters or fewer.';
    if (!type) return 'Studio type is required. Please select a valid option.';
    const a = address.trim();
    if (!a) return 'Physical address is required. Please enter a location.';
    if (a.length < 5) return 'Please enter a complete physical address (at least 5 characters).';
    const p = validatePhone(phone, code);
    if (p) return p;
    if ((latNum == null) !== (lngNum == null)) return 'Enter both latitude and longitude, or leave both empty.';
    if (latNum != null && (Number.isNaN(latNum) || latNum < -90 || latNum > 90)) return 'Latitude must be a number between -90 and 90.';
    if (lngNum != null && (Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180)) return 'Longitude must be a number between -180 and 180.';
    return null;
  }

  const save = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {
        name: name.trim(),
        salonType: type,
        address: address.trim(),
        phone: formatPhone(phone, code),
        timeZone,
        active,
      };
      if (latNum != null && lngNum != null) {
        body.latitude = latNum;
        body.longitude = lngNum;
      }
      const saved = editing ? await api.put<SalonRow>(`/salons/${existing!.salonId}`, body) : await api.post<SalonRow>('/salons', body);
      try {
        await setChairCount(saved.salonId, chairs);
        return { saved, chairsSaved: true };
      } catch {
        return { saved, chairsSaved: false };
      }
    },
    onSuccess: ({ saved, chairsSaved }) => {
      qc.invalidateQueries({ queryKey: ['admin'] });
      qc.invalidateQueries({ queryKey: ['salons'] });
      if (chairsSaved) toast(editing ? 'Salon branch updated' : 'New salon branch added');
      else toast(`${saved.name} saved, but the chair count couldn't be saved. Try again from Salons.`, true);
      navigate('/app/salons');
    },
    onError: (e) => setError(errorText(e)),
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = check();
    if (problem) {
      setError(problem);
      return;
    }
    save.mutate();
  }

  return (
    <>
      <Link to="/app/salons" className="btn btn-text btn-sm" style={{ marginBottom: 8, paddingLeft: 0 }}><ArrowLeft size={16} /> Salons</Link>
      <PageHeader eyebrow="Admin" title={editing ? 'Edit salon branch' : 'New salon branch'} sub="Fields marked * are required." />
      <form onSubmit={submit} noValidate>
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <Card>
            <div className="stack">
              <Field label="Branch / studio name *" htmlFor="s-name">
                <input id="s-name" className="input" maxLength={150} placeholder="e.g. Vela Muse New York City" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Studio type & purpose *" htmlFor="s-type">
                <select id="s-type" className="select" value={type} onChange={(e) => setType(e.target.value)}>
                  {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="Time zone" htmlFor="s-tz" hint="Decides what “today” and opening hours mean for this salon.">
                <select id="s-tz" className="select" value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
                  {zones.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
                </select>
              </Field>
              <Field label="Physical address *" htmlFor="s-addr">
                <input id="s-addr" className="input" placeholder="e.g. 767 5th Ave, New York, NY 10153" value={address} onChange={(e) => setAddress(e.target.value)} />
              </Field>
              <div className="field">
                <div className="row between wrap" style={{ gap: 6 }}>
                  <label htmlFor="s-phone">Contact telephone *</label>
                  <Pill tone="neutral">{phoneRequirement(code)}</Pill>
                </div>
                <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                  <select className="select" aria-label="Country code" style={{ width: 'auto', flex: '0 0 auto' }} value={code} onChange={(e) => setCode(e.target.value)}>
                    {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                  </select>
                  <input id="s-phone" className="input" type="tel" autoComplete="off" placeholder={phoneExample(code)} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
            </div>
          </Card>

          <div className="stack-lg">
            <Card>
              <div className="row between wrap" style={{ gap: 8 }}>
                <p className="bold row" style={{ gap: 6 }}><MapPin size={17} aria-hidden="true" /> Map location</p>
                <Pill tone={pinSet ? 'ok' : 'neutral'}>{pinSet ? 'Pin set' : 'No pin set'}</Pill>
              </div>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>
                The exact location helps clients find the salon and get directions. Find the place in Google Maps, then copy its latitude and longitude here.
              </p>
              <div className="grid-2">
                <Field label="Latitude" htmlFor="s-lat" hint="e.g. 40.7243">
                  <input id="s-lat" className="input" type="number" inputMode="decimal" step="any" min={-90} max={90} value={lat} onChange={(e) => setLat(e.target.value)} />
                </Field>
                <Field label="Longitude" htmlFor="s-lng" hint="e.g. -74.0018">
                  <input id="s-lng" className="input" type="number" inputMode="decimal" step="any" min={-180} max={180} value={lng} onChange={(e) => setLng(e.target.value)} />
                </Field>
              </div>
              {map && (
                <a className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} href={map} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={15} /> {pinSet ? 'Open in Google Maps' : 'Find address in Google Maps'}
                </a>
              )}
            </Card>

            <Card>
              <p className="bold">Branch chair capacity *</p>
              <p className="small muted" style={{ margin: '4px 0 12px' }}>Total styling chairs and service stations in this branch.</p>
              <ChairStepper value={chairs} onChange={setChairs} />
            </Card>

            <Card>
              <div className="row between" style={{ gap: 12 }}>
                <div>
                  <p className="bold">Operational status</p>
                  <p className="small muted">{active ? 'Open for bookings and scheduling' : 'Temporarily suspended / inactive'}</p>
                </div>
                <Switch label="Branch active" checked={active} onChange={setActive} />
              </div>
            </Card>
          </div>
        </div>

        {error && <div style={{ marginTop: 16 }}><Banner tone="danger">{error}</Banner></div>}
        <div className="row wrap" style={{ justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <Link to="/app/salons" className="btn btn-ghost">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Create branch'}
          </button>
        </div>
      </form>
    </>
  );
}
