import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck, Camera, Download, FileText, LogOut, Monitor, Moon, Palette, Repeat, Shield, Smartphone, Sun, Trash2, MessageSquare, Plane, ChevronRight, CreditCard, BadgePercent, Images, ShieldCheck, Tag,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorText, serverUrl } from '@/lib/api';
import { useMentorWords } from '@/lib/features';
import { hasRole, useAuth } from '@/lib/auth';
import { useAccess } from '@/lib/access';
import { useTheme, type ThemeMode } from '@/lib/theme';
import { ago, longDate, ROLE_LABEL } from '@/lib/format';
import { LEGAL } from '@/lib/legal';
import type { Device, User } from '@/lib/types';
import { Avatar, Banner, Card, Field, Modal, PageHeader, Pill, Section, Segmented, Switch, useToast } from '@/components/ui';
import { RoleSwitcher } from '@/shell/AppShell';
import { COUNTRY_CODES, phoneExample } from '@/features/admin/shared';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const access = useAccess();
  const [switching, setSwitching] = useState(false);
  if (!user) return null;
  const staff = hasRole(user, 'ROLE_STYLIST', 'ROLE_MANAGER');
  return (
    <>
      <PageHeader eyebrow={ROLE_LABEL[user.activeRole]} title="Profile" />
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <Identity user={user} />
          {staff && <LicenseCard user={user} />}
          {user.activeRole === 'ROLE_STUDENT' && (
            <Card>
              <Link to="/app/leave" className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <Plane size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>My leave</span>
                  <span className="small muted"><LeaveApprover salonId={user.salonId} /></span></span>
                <ChevronRight size={18} />
              </Link>
            </Card>
          )}
          {['ROLE_STYLIST', 'ROLE_MANAGER', 'ROLE_STUDENT'].includes(user.activeRole) && (
            <Card>
              <Link to="/app/plan" className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <CreditCard size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>Your plan</span>
                  <span className="small muted">{user.activeRole === 'ROLE_STUDENT' ? "Your school's plan" : 'Status, plans and billing'}</span></span>
                <ChevronRight size={18} />
              </Link>
            </Card>
          )}
          {(user.activeRole === 'ROLE_CLIENT' || user.activeRole === 'ROLE_MANAGER') && (
            <Card>
              <Link to={user.activeRole === 'ROLE_CLIENT' ? '/app/membership' : '/app/memberships'} className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <BadgePercent size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>{user.activeRole === 'ROLE_CLIENT' ? 'Membership' : 'Client memberships'}</span>
                  <span className="small muted">{user.activeRole === 'ROLE_CLIENT' ? 'Member perks and billing' : "Memberships your studio offers clients"}</span></span>
                <ChevronRight size={18} />
              </Link>
            </Card>
          )}
          {user.activeRole === 'ROLE_CLIENT' && (
            <Card>
              <Link to="/app/inspiration" className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <Images size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>My inspiration</span>
                  <span className="small muted">Looks and photos your stylist sees at your consultation</span></span>
                <ChevronRight size={18} />
              </Link>
              <Link to="/app/photo-requests" className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <ShieldCheck size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>Photo permissions</span>
                  <span className="small muted">Say yes or no when a stylist asks to show photos of your hair</span></span>
                <ChevronRight size={18} />
              </Link>
              <Link to="/app/offers" className="list-row" style={{ color: 'inherit', textDecoration: 'none' }}>
                <Tag size={20} />
                <span className="grow"><span className="bold" style={{ display: 'block' }}>Offers from businesses</span>
                  <span className="small muted">Email, text and WhatsApp offers, and your birthday</span></span>
                <ChevronRight size={18} />
              </Link>
            </Card>
          )}
          {user.roles.length > 1 && (
            <Card>
              <div className="row between wrap">
                <div className="row"><Repeat size={18} /><div><p className="bold">Your roles</p><p className="small muted">{access.views.map((v) => v.label).join(' · ')}</p></div></div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSwitching(true)}>Switch role</button>
              </div>
            </Card>
          )}
          <Appearance />
          {user.activeRole === 'ROLE_CLIENT' && <TextMessages />}
        </div>
        <div className="stack-lg">
          <PrivacyData />
          <Devices />
          <button className="btn btn-ghost btn-block" style={{ color: 'var(--danger-text)', borderColor: 'var(--danger)' }} onClick={logout}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </div>
      <RoleSwitcher open={switching} onClose={() => setSwitching(false)} />
    </>
  );
}

function Identity({ user }: { user: User }) {
  const { setUser } = useAuth();
  const access = useAccess();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function upload(f: File) {
    if (f.size > 5 * 1024 * 1024) return toast('Choose a photo under 5 MB.', true);
    const form = new FormData();
    form.append('file', f);
    setBusy(true);
    try {
      setUser(await api.upload<User>(`/users/${user.userId}/avatar`, form));
      toast('Photo updated');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <div className="row">
        <div style={{ position: 'relative' }}>
          <Avatar name={user.fullName} url={user.avatarUrl} size={72} />
          <button className="icon-btn" aria-label="Change profile photo" disabled={busy} onClick={() => file.current?.click()}
            style={{ position: 'absolute', right: -6, bottom: -6, width: 34, height: 34 }}>
            <Camera size={16} />
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
        <div className="grow">
          <h2 style={{ fontSize: 22 }}>{user.fullName}</h2>
          <p className="muted small">{user.email}</p>
          <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
            {access.views.map((v) => <Pill key={`${v.role}:${v.customRoleId ?? ''}`} tone={v.current ? 'dark' : 'neutral'}>{v.label}</Pill>)}
          </div>
        </div>
      </div>
      <hr className="sep" />
      <div className="list">
        <Row label="Phone" value={user.phone ? `${user.countryCode ?? '+1'} ${user.phone}` : 'Not added'} />
        <Row label="Salon" value={user.activeRole === 'ROLE_CLIENT' ? 'Book at any Vela Muse salon' : user.salonName ?? 'All salons'} />
        <Row label="Sign-in" value={user.authProvider === 'GOOGLE' ? 'Google' : user.authProvider === 'APPLE' ? 'Apple' : 'Email and password'} />
        <Row label="Account" value={<Pill tone={user.active === false ? 'danger' : 'ok'}>{user.active === false ? 'Off' : 'Active'}</Pill>} />
      </div>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="list-row between">
      <span className="small muted">{label}</span>
      <span className="small bold" style={{ textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function LicenseCard({ user }: { user: User }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [num, setNum] = useState(user.licenseNumber ?? '');
  const [state, setState] = useState(user.licenseState ?? '');
  const [exp, setExp] = useState(user.licenseExpiry ?? '');
  const save = useMutation({
    mutationFn: () => api.put<User>('/users/me/license', { licenseNumber: num.trim(), licenseState: state.trim().toUpperCase(), licenseExpiry: exp || null }),
    onSuccess: (u) => {
      setUser(u);
      setOpen(false);
      toast('License sent for verification');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const s = user.licenseStatus ?? 'NONE';
  const tone = s === 'VERIFIED' ? 'ok' : s === 'EXPIRED' ? 'danger' : 'warn';
  return (
    <Card>
      <div className="row between wrap">
        <div className="row"><BadgeCheck size={20} /><p className="bold">Cosmetology license</p></div>
        <Pill tone={tone}>{s === 'VERIFIED' ? 'Verified' : s === 'PENDING' ? 'Waiting for verification' : s === 'EXPIRED' ? 'Expired' : 'Not added'}</Pill>
      </div>
      {user.licenseNumber ? (
        <p className="small muted" style={{ marginTop: 8 }}>
          {user.licenseState} · {user.licenseNumber}{user.licenseExpiry ? ` · expires ${longDate(user.licenseExpiry)}` : ''}
        </p>
      ) : (
        <p className="small muted" style={{ marginTop: 8 }}>Add your state license. Only verified stylists can sign consultations and supervise students.</p>
      )}
      <button className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => setOpen(true)}>{user.licenseNumber ? 'Update license' : 'Add license'}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Cosmetology license"
        actions={<><button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save</button></>}>
        <div className="stack">
          <p className="small muted">Changing your license sends it to your manager to verify again.</p>
          <Field label="License number" htmlFor="ln"><input id="ln" className="input" value={num} onChange={(e) => setNum(e.target.value)} /></Field>
          <div className="grid-2">
            <Field label="State" htmlFor="ls" hint="Two letters, e.g. NY"><input id="ls" className="input" maxLength={2} value={state} onChange={(e) => setState(e.target.value.toUpperCase())} /></Field>
            <Field label="Expires" htmlFor="le"><input id="le" type="date" className="input" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

function Appearance() {
  const { mode, setMode, dark } = useTheme();
  return (
    <Card>
      <div className="row"><Palette size={18} /><p className="bold">Appearance</p></div>
      <p className="small muted" style={{ margin: '4px 0 14px' }}>
        {mode === 'system' ? `Matches your device (now ${dark ? 'dark' : 'light'}).` : 'Saved in this browser.'}
      </p>
      <Segmented<ThemeMode> label="Theme" value={mode} onChange={setMode}
        options={[
          { value: 'system', label: <span className="row" style={{ gap: 6 }}><Monitor size={16} /> System</span> },
          { value: 'light', label: <span className="row" style={{ gap: 6 }}><Sun size={16} /> Light</span> },
          { value: 'dark', label: <span className="row" style={{ gap: 6 }}><Moon size={16} /> Dark</span> },
        ]} />
    </Card>
  );
}

interface Messaging { phone?: string | null; countryCode?: string | null; reminders: boolean; offers: boolean; tips?: boolean; consentAt?: string | null }

function TextMessages() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['messaging'], queryFn: () => api.get<Messaging>('/me/messaging') });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('+1');
  useEffect(() => setPhone(q.data?.phone ?? ''), [q.data?.phone]);
  useEffect(() => setCode(q.data?.countryCode || '+1'), [q.data?.countryCode]);
  const save = useMutation({
    mutationFn: (body: Partial<Messaging>) => api.put<Messaging>('/me/messaging', body),
    onSuccess: (d) => {
      qc.setQueryData(['messaging'], d);
      toast('Saved');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const m = q.data;
  const phoneChanged = phone.trim() !== (m?.phone ?? '') || code !== (m?.countryCode || '+1');
  const numberBody = { phone: phone.trim(), countryCode: code };
  const toggle = (key: 'reminders' | 'offers', v: boolean) => save.mutate({ ...(phoneChanged ? numberBody : {}), [key]: v });
  return (
    <Card>
      <div className="row"><MessageSquare size={18} /><p className="bold">Text messages</p></div>
      <p className="small muted" style={{ margin: '4px 0 14px' }}>Off unless you turn them on.</p>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div className="grow">
          <Field label="Mobile number" htmlFor="sms-phone">
            <div className="phone-with-code">
              <select className="select" aria-label="Country code" value={code} onChange={(e) => setCode(e.target.value)}>
                {!COUNTRY_CODES.some((c) => c.code === code) && <option value={code}>{code}</option>}
                {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <input id="sms-phone" className="input" type="tel" autoComplete="tel-national" placeholder={phoneExample(code)} value={phone}
                onChange={(e) => setPhone(e.target.value)} />
            </div>
          </Field>
        </div>
        <button className="btn btn-ghost" disabled={!phoneChanged || save.isPending} onClick={() => save.mutate(numberBody)}>Save</button>
      </div>
      {[
        { key: 'reminders' as const, title: 'Appointment reminders',
          text: 'Reminders the day before and 2 hours before, and when a waitlist time opens. By turning this on you agree to automated texts from VELA MUSE at this number. Message frequency varies. Msg & data rates may apply. Reply STOP to cancel, HELP for help. Not a condition of purchase.' },
        { key: 'offers' as const, title: 'Rebooking reminders and offers',
          text: "An occasional text when it's time to rebook, and salon offers. By turning this on you agree to automated marketing texts from VELA MUSE at this number. Msg & data rates may apply. Reply STOP to cancel. Not a condition of purchase." },
      ].map((o) => (
        <div key={o.key} className="row-top" style={{ marginTop: 16 }}>
          <div className="grow">
            <p className="bold small">{o.title}</p>
            <p className="tiny muted" style={{ marginTop: 2 }}>{o.text}</p>
          </div>
          <Switch label={o.title} checked={!!m?.[o.key]} disabled={save.isPending || !m} onChange={(v) => toggle(o.key, v)} />
        </div>
      ))}
      <div className="row-top" style={{ marginTop: 16 }} id="weekly-tips">
        <div className="grow">
          <p className="bold small">Weekly hair tips</p>
          <p className="tiny muted" style={{ marginTop: 2 }}>A short tip from your care plan each week, in the app. Never by text.</p>
        </div>
        <Switch label="Weekly hair tips" checked={!!m?.tips} disabled={save.isPending || !m} onChange={(v) => save.mutate({ tips: v })} />
      </div>
    </Card>
  );
}

function PrivacyData() {
  const toast = useToast();
  const { logout } = useAuth();
  const [deleting, setDeleting] = useState<null | { blockedReason?: string | null; upcomingBookings: number; signedConsultationsKept: number }>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  async function download() {
    try {
      const r = await api.post<{ path: string }>('/me/export-link');
      window.open(serverUrl(r.path), '_blank', 'noopener');
      toast('Your data is downloading as a file. The link works for 15 minutes.');
    } catch (e) {
      toast(errorText(e), true);
    }
  }
  async function startDelete() {
    try {
      setTyped('');
      setDeleting(await api.get('/me/delete-preview'));
    } catch (e) {
      toast(errorText(e), true);
    }
  }
  async function confirmDelete() {
    setBusy(true);
    try {
      await api.post('/me/delete', { confirm: 'DELETE' });
      toast('Your account was deleted.');
      logout();
    } catch (e) {
      toast(errorText(e), true);
      setBusy(false);
    }
  }
  const rows = [
    { icon: Download, title: 'Download my data', hint: 'A file with everything Vela Muse holds about you', onClick: download },
    { icon: Shield, title: 'Privacy policy', hint: 'What we collect, why, and your rights', href: LEGAL.privacy },
    { icon: FileText, title: 'Terms of service', hint: 'The rules for using Vela Muse', href: LEGAL.terms },
    { icon: Trash2, title: 'Delete my account', hint: 'Removes your profile and personal data', onClick: startDelete, danger: true },
  ];
  return (
    <Card>
      <div className="row"><Shield size={18} /><p className="bold">Privacy &amp; data</p></div>
      <div className="list" style={{ marginTop: 6 }}>
        {rows.map((r) => {
          const inner = (
            <>
              <r.icon size={19} color={r.danger ? 'var(--danger)' : undefined} />
              <span className="grow">
                <span className="bold small" style={{ display: 'block', color: r.danger ? 'var(--danger-text)' : undefined }}>{r.title}</span>
                <span className="tiny muted">{r.hint}</span>
              </span>
            </>
          );
          return r.href ? (
            <a key={r.title} className="list-row" href={r.href} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>{inner}</a>
          ) : (
            <button key={r.title} className="list-row" onClick={r.onClick} style={{ width: '100%', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }}>{inner}</button>
          );
        })}
      </div>

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title={deleting?.blockedReason ? "Can't delete yet" : 'Delete your account?'}
        actions={deleting?.blockedReason
          ? <button className="btn btn-primary" onClick={() => setDeleting(null)}>OK</button>
          : <>
              <button className="btn btn-ghost" onClick={() => setDeleting(null)}>Keep my account</button>
              <button className="btn btn-danger" disabled={typed.trim() !== 'DELETE' || busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Delete account'}</button>
            </>}>
        {deleting?.blockedReason ? (
          <p className="muted">{deleting.blockedReason}</p>
        ) : deleting && (
          <div className="stack">
            <p>This removes your profile, reviews, waitlist spots, messages and signed-in devices. It can't be undone.</p>
            {deleting.upcomingBookings > 0 && <p>Your {deleting.upcomingBookings} upcoming visit{deleting.upcomingBookings === 1 ? '' : 's'} will be cancelled.</p>}
            {deleting.signedConsultationsKept > 0 && (
              <Banner tone="info">The salon keeps {deleting.signedConsultationsKept} signed consultation record{deleting.signedConsultationsKept === 1 ? '' : 's'} (your record of an agreed service) for legal and safety reasons.</Banner>
            )}
            <p className="small muted">Want a copy first? Use Download my data.</p>
            <Field label="Type DELETE to confirm" htmlFor="del"><input id="del" className="input" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} /></Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Devices() {
  const qc = useQueryClient();
  const toast = useToast();
  const { logout } = useAuth();
  const q = useQuery({ queryKey: ['devices'], queryFn: () => api.get<{ totalDevices: number; devices: Device[] }>('/auth/devices') });
  const mine = (() => {
    try {
      return localStorage.getItem('vela.deviceId');
    } catch {
      return null;
    }
  })();
  const off = useMutation({
    mutationFn: (d: Device) => api.post(`/auth/devices/${d.deviceId}/deactivate`),
    onSuccess: (_r, d) => {
      if (d.deviceUniqueId === mine) return logout();
      qc.invalidateQueries({ queryKey: ['devices'] });
      toast('Device signed out');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const list = (q.data?.devices ?? []).filter((d) => d.active !== false);
  return (
    <Section title="Signed-in devices" count={list.length}>
      <Card>
        {list.length === 0 && <p className="muted small">No devices yet.</p>}
        <div className="list">
          {list.map((d) => {
            const Icon = d.deviceType === 'WEB' || /Browser|Web/.test(d.deviceModel ?? '') ? Monitor : Smartphone;
            const self = d.deviceUniqueId === mine;
            return (
              <div key={d.deviceId} className="list-row">
                <span className="avatar"><Icon size={18} /></span>
                <span className="grow">
                  <span className="bold small" style={{ display: 'block' }}>{d.deviceName ?? d.deviceModel ?? 'Device'} {self && <Pill tone="info">This device</Pill>}</span>
                  <span className="tiny muted">{[d.osVersion, d.lastLoginAt ? `last sign-in ${ago(d.lastLoginAt)}` : null].filter(Boolean).join(' · ')}</span>
                </span>
                <button className="btn btn-danger-text btn-sm" disabled={off.isPending} onClick={() => off.mutate(d)}>{self ? 'Sign out' : 'Switch off'}</button>
              </div>
            );
          })}
        </div>
      </Card>
    </Section>
  );
}

/** "Approved by your mentor stylist or the manager" ("instructor" at an academy). */
function LeaveApprover({ salonId }: { salonId?: number | null }) {
  const w = useMentorWords(salonId);
  return <>Approved by your {w.mentorStylist} or the manager</>;
}
