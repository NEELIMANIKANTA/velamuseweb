// Add / edit a person (same fields and rules as the app's user management dialogs).
import { useEffect, useState } from 'react';
import { useMentorWords } from '@/lib/features';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Role, User } from '@/lib/types';
import { Banner, Field, Modal, Switch, useToast } from '@/components/ui';
import { isManager, useSalons, type StylistLite } from './shared';
import { useAccess } from '@/lib/access';
import { ROLES_KEY, useRoleList, type BaseRole } from './Roles';

export const COUNTRY_CODES = [
  ['+1', 'US/CA (+1)'], ['+44', 'UK (+44)'], ['+91', 'IN (+91)'], ['+61', 'AU (+61)'], ['+971', 'UAE (+971)'], ['+33', 'FR (+33)'],
  ['+49', 'DE (+49)'], ['+81', 'JP (+81)'], ['+65', 'SG (+65)'], ['+39', 'IT (+39)'], ['+34', 'ES (+34)'], ['+52', 'MX (+52)'],
  ['+55', 'BR (+55)'], ['+27', 'ZA (+27)'], ['+82', 'KR (+82)'], ['+86', 'CN (+86)'], ['+966', 'SA (+966)'], ['+64', 'NZ (+64)'],
  ['+41', 'CH (+41)'], ['+31', 'NL (+31)'],
] as const;

const ROLE_DEFS: { role: Role; name: string; desc: string }[] = [
  { role: 'ROLE_CLIENT', name: 'Client', desc: 'Book appointments & hair consultations.' },
  { role: 'ROLE_ADMIN', name: 'System Administrator', desc: 'Master governance, all studios & user roster.' },
  { role: 'ROLE_STYLIST', name: 'Stylist', desc: 'Diagnostic atelier, chair schedule & formulas.' },
  { role: 'ROLE_STUDENT', name: 'Academy Student', desc: 'Academy curriculum & supervised trials.' },
  { role: 'ROLE_MANAGER', name: 'Salon Manager', desc: 'Manage operations, roster & inventory.' },
];

/** Managers can't hand out the admin or manager roles. */
function allowedRoles(me: User | null) {
  return isManager(me) ? ROLE_DEFS.filter((r) => r.role !== 'ROLE_ADMIN' && r.role !== 'ROLE_MANAGER') : ROLE_DEFS;
}

interface FormState {
  fullName: string;
  email: string;
  countryCode: string;
  phone: string;
  password: string;
  active: boolean;
  salonId: number | null;
  roles: Role[];
  mentorId: number | null;
}

function initial(me: User | null, u?: User): FormState {
  let code = u?.countryCode?.trim() || '+1';
  let phone = u?.phone ?? '';
  if (phone.startsWith('+')) {
    const m = COUNTRY_CODES.find(([c]) => phone.startsWith(c));
    if (m) {
      code = m[0];
      phone = phone.slice(m[0].length).trim();
    }
  }
  return {
    fullName: u?.fullName ?? '',
    email: u?.email ?? '',
    countryCode: code,
    phone,
    password: '',
    active: u?.active ?? true,
    salonId: isManager(me) ? me?.salonId ?? null : u?.salonId ?? null,
    roles: u?.roles?.length ? [...u.roles] : ['ROLE_CLIENT'],
    mentorId: null,
  };
}

/** Add (no `user`) or edit a person. */
export function PersonModal({ open, onClose, user, onSaved }: { open: boolean; onClose: () => void; user?: User; onSaved?: (u: User) => void }) {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const editing = !!user;
  const manager = isManager(me);
  const [f, setF] = useState<FormState>(() => initial(me, user));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPw, setShowPw] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setF(initial(me, user));
      setErrors({});
      setSubmitError(null);
      setShowPw(false);
    }
    // Reset only when the dialog opens, so a background refresh never wipes what's being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const access = useAccess();
  // New people can start with a custom role straight away, e.g. "Instructor" instead of plain Stylist.
  const [custom, setCustom] = useState<Partial<Record<BaseRole, number>>>({});
  useEffect(() => { if (open) setCustom({}); }, [open]);
  const canGiveRoles = access.can('ROLES_MANAGE');
  const roleList = useRoleList(f.salonId, open && !editing && canGiveRoles && f.salonId != null);
  const choices = (base: BaseRole) =>
    (roleList.data?.roles ?? [])
      .filter((r) => r.baseRole === base)
      .sort((a, b) => Number(!!b.standard) - Number(!!a.standard) || a.name.localeCompare(b.name));
  const salons = useSalons(open && !manager);
  const student = f.roles.includes('ROLE_STUDENT');
  const w = useMentorWords(f.salonId);
  const mentors = useQuery({
    queryKey: ['manager', 'stylists', f.salonId],
    queryFn: () => api.get<StylistLite[]>(`/catalog/stylists?salonId=${f.salonId}`),
    enabled: open && !editing && student && f.salonId != null,
  });
  useEffect(() => {
    if (mentors.data && f.mentorId != null && !mentors.data.some((s) => s.userId === f.mentorId)) setF((x) => ({ ...x, mentorId: null }));
  }, [mentors.data, f.mentorId]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((x) => ({ ...x, [k]: v }));
  function toggleRole(r: Role) {
    if (f.roles.includes(r)) {
      if (f.roles.length === 1) {
        toast(editing ? 'User must retain at least one role.' : 'At least one role must remain selected.', true);
        return;
      }
      set('roles', f.roles.filter((x) => x !== r));
    } else set('roles', [...f.roles, r]);
  }

  const save = useMutation({
    mutationFn: async () => {
      const phone = f.phone.trim();
      if (editing) {
        return api.put<User>(`/users/${user!.userId}`, {
          fullName: f.fullName.trim(),
          email: f.email.trim().toLowerCase(),
          countryCode: f.countryCode,
          ...(phone ? { phone } : {}),
          ...(f.password ? { password: f.password } : {}),
          roles: f.roles,
          active: f.active,
          salonId: f.salonId ?? 0, // 0 = no salon
        });
      }
      const created = await api.post<User>('/users', {
        fullName: f.fullName.trim(),
        email: f.email.trim().toLowerCase(),
        password: f.password,
        countryCode: f.countryCode,
        ...(phone ? { phone } : {}),
        roles: f.roles,
        ...(f.salonId != null ? { salonId: f.salonId } : {}),
      });
      for (const base of ['ROLE_MANAGER', 'ROLE_STYLIST', 'ROLE_STUDENT'] as BaseRole[]) {
        const id = custom[base];
        if (id == null || !f.roles.includes(base)) continue;
        try {
          await api.put(`/roles/assignments/${created.userId}`, { baseRole: base, customRoleId: id });
        } catch (e) {
          toast(`${created.fullName} was created, but their role was not saved. Set it on their page. (${errorText(e)})`, true);
        }
      }
      if (Object.keys(custom).length) qc.invalidateQueries({ queryKey: ROLES_KEY });
      if (student && f.mentorId != null) {
        try {
          await api.put(`/leave/mentors/${created.userId}`, { mentorUserId: f.mentorId });
        } catch (e) {
          toast(`${created.fullName} was created, but the mentor was not saved. Set it in Student mentors. (${errorText(e)})`, true);
        }
      }
      return created;
    },
    onSuccess: (u) => {
      toast(editing ? `Updated details for ${u.fullName}` : `${u.fullName} was added with ${u.roles.length} role${u.roles.length === 1 ? '' : 's'}`);
      qc.invalidateQueries({ queryKey: ['manager'] });
      onSaved?.(u);
      onClose();
    },
    onError: (e) => setSubmitError(errorText(e)),
  });

  function submit() {
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = 'Enter at least 2 characters';
    if (!f.email.includes('@') || !f.email.includes('.')) e.email = 'Enter a valid email address';
    if (editing ? f.password.length > 0 && f.password.length < 6 : f.password.length < 6) e.password = 'Password must be at least 6 characters';
    setErrors(e);
    if (Object.keys(e).length) return;
    if (!f.roles.length) return setSubmitError(editing ? 'At least one role is required' : 'Please select at least one role');
    setSubmitError(null);
    save.mutate();
  }

  const onlyClient = f.roles.length === 1 && f.roles[0] === 'ROLE_CLIENT';
  const staffNoSalon = f.salonId == null && f.roles.some((r) => r === 'ROLE_STYLIST' || r === 'ROLE_MANAGER' || r === 'ROLE_STUDENT');
  const id = editing ? 'pe' : 'pa';

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit person' : 'Add a person'} wide
      actions={<>
        <button className="btn btn-ghost" disabled={save.isPending} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending} onClick={submit}>
          {save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Create user'}
        </button>
      </>}>
      <div className="stack">
        {submitError && <Banner tone="danger">{submitError}</Banner>}
        <div className="grid-2">
          <Field label="Full name" htmlFor={`${id}-name`} error={errors.fullName}>
            <input id={`${id}-name`} className="input" autoComplete="off" placeholder="e.g. Julian Vance" value={f.fullName} onChange={(e) => set('fullName', e.target.value)} />
          </Field>
          <Field label="Email address" htmlFor={`${id}-email`} error={errors.email}>
            <input id={`${id}-email`} className="input" type="email" autoComplete="off" placeholder="e.g. julian@velamuse.com" value={f.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
        </div>
        <div className="grid-2">
          <Field label="Phone number (optional)" htmlFor={`${id}-phone`}>
            <div className="mgr-phone">
              <select className="select" aria-label="Country code" value={f.countryCode} onChange={(e) => set('countryCode', e.target.value)}>
                {COUNTRY_CODES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
              <input id={`${id}-phone`} className="input" type="tel" placeholder="e.g. 555-019-9123" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
          </Field>
          <Field label={editing ? 'New password (optional)' : 'Initial password (min 6 characters)'} htmlFor={`${id}-pw`} error={errors.password}
            hint={editing ? 'Leave blank to keep the current password.' : undefined}>
            <div className="row" style={{ gap: 6 }}>
              <input id={`${id}-pw`} className="input" type={showPw ? 'text' : 'password'} autoComplete="new-password"
                placeholder={editing ? 'Leave blank to keep current' : ''} value={f.password} onChange={(e) => set('password', e.target.value)} />
              <button type="button" className="icon-btn" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw((v) => !v)}>
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
        </div>

        {editing && (
          <div className="card flat tight row between">
            <div>
              <p className="bold small">Account status</p>
              <p className="tiny muted">{f.active ? 'User can log in and access features' : 'Access blocked'}</p>
            </div>
            <Switch label="Account active" checked={f.active} onChange={(v) => set('active', v)} />
          </div>
        )}

        <div className="field">
          <label htmlFor={`${id}-salon`}>Salon</label>
          <span className="hint">
            {onlyClient
              ? 'Clients can visit and book at any salon. Leave as "Any salon" unless mapping to a preferred home salon.'
              : 'The salon or academy where this staff member works.'}
          </span>
          {manager ? (
            <p className="input" id={`${id}-salon`} style={{ display: 'flex', alignItems: 'center', background: 'var(--warm)' }}>
              {me?.salonName ?? 'Current salon'} (assigned)
            </p>
          ) : (
            <select id={`${id}-salon`} className="select" disabled={salons.isLoading} value={f.salonId ?? ''}
              onChange={(e) => setF((x) => ({ ...x, salonId: e.target.value === '' ? null : Number(e.target.value), mentorId: null }))}>
              <option value="">{salons.isLoading ? 'Loading salons…' : 'Any salon / no branch (client)'}</option>
              {(salons.data ?? []).map((s) => <option key={s.salonId} value={s.salonId}>{s.name}{s.salonType ? ` (${s.salonType.toLowerCase()})` : ''}</option>)}
              {f.salonId != null && salons.data && !salons.data.some((s) => s.salonId === f.salonId) && (
                <option value={f.salonId}>{user?.salonName ?? `Salon ${f.salonId}`}</option>
              )}
            </select>
          )}
          {staffNoSalon && (
            <p className="tiny row" style={{ color: 'var(--warn-text)', gap: 6 }}>
              <AlertTriangle size={14} aria-hidden="true" /> Staff without a salon show as "Unassigned" until you pick one.
            </p>
          )}
        </div>

        {!editing && student && (
          <Field label={w.MentorStylist} htmlFor={`${id}-mentor`}
            hint={f.salonId == null
              ? `Choose the student's salon first, then pick a stylist there as their ${w.mentor}.`
              : `The ${w.mentor} reviews this student's consultations and approves their leave. You can change it later in Student ${w.mentor}s.`}>
            <select id={`${id}-mentor`} className="select" disabled={f.salonId == null || mentors.isLoading} value={f.mentorId ?? ''}
              onChange={(e) => set('mentorId', e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Choose later</option>
              {(mentors.data ?? []).map((s) => (
                <option key={s.userId} value={s.userId}>{s.fullName}{s.licensed ? '' : ' (license not verified)'}</option>
              ))}
            </select>
          </Field>
        )}

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 4 }}>Roles</legend>
          <p className="tiny muted" style={{ marginBottom: 8 }}>Select one or more roles this person can switch between.</p>
          <div className="grid-2">
            {allowedRoles(me).map((r) => (
              <label key={r.role} className="mgr-role-opt">
                <input type="checkbox" checked={f.roles.includes(r.role)} onChange={() => toggleRole(r.role)} />
                <span>
                  <span className="bold small" style={{ display: 'block' }}>{r.name}</span>
                  <span className="tiny muted">{r.desc}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {!editing && canGiveRoles && (['ROLE_MANAGER', 'ROLE_STYLIST', 'ROLE_STUDENT'] as BaseRole[])
          .filter((base) => f.roles.includes(base) && choices(base).length > 0)
          .map((base) => (
            <Field key={base} htmlFor={`custom-role-${base}`} label={`Role as ${base === 'ROLE_MANAGER' ? 'manager' : base === 'ROLE_STYLIST' ? 'stylist' : 'student'}`}
              hint="What they can do at this salon. You can change it later on their page.">
              {(
                <select id={`custom-role-${base}`} className="select" value={custom[base] ?? ''}
                  onChange={(e) => setCustom((c) => ({ ...c, [base]: e.target.value ? Number(e.target.value) : undefined }))}>
                  <option value="">{base === 'ROLE_MANAGER' ? 'Salon Manager' : base === 'ROLE_STYLIST' ? 'Stylist' : 'Student'} (standard)</option>
                  {choices(base).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              )}
            </Field>
          ))}
      </div>
    </Modal>
  );
}
