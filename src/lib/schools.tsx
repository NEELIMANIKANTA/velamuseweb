import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { AuthResponse } from '@/lib/types';
import { Modal, useToast } from '@/components/ui';

// One login across several schools: the school picker, the invite banner, and switching.

export interface MySchool {
  salonId: number;
  name: string;
  salonType?: string | null;
  current: boolean;
  roleName: string;
}

export interface MyInvite {
  id: number;
  salonId: number;
  salonName: string;
  roleName: string;
  invitedByName?: string | null;
  invitedAt?: string | null;
}

export interface MySchools {
  currentSalonId?: number | null;
  schools: MySchool[];
  invites: MyInvite[];
}

/** The person's schools and open invites (the Admin has none: they pick a school on each screen). */
export function useMySchools() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-schools', user?.userId, user?.salonId],
    queryFn: () => api.get<MySchools>('/memberships/mine'),
    enabled: !!user && user.activeRole !== 'ROLE_ADMIN',
    staleTime: 60_000,
  });
}

/** Switches to another of the person's schools: a new sign-in, fresh data, and their home screen there. */
export function useSwitchSchool() {
  const { adopt } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  return useMutation({
    mutationFn: (salonId: number) => api.post<AuthResponse>('/memberships/switch', { salonId }),
    onSuccess: (r) => {
      adopt(r);
      qc.clear(); // everything on screen belonged to the other school
      navigate('/app');
      toast(`Now working at ${r.user.salonName ?? 'your other school'}`);
    },
    onError: (e) => toast((e as Error).message, true),
  });
}

/** The picker in the top bar. Shown only to people who belong to two or more schools. */
export function SchoolPicker() {
  const q = useMySchools();
  const sw = useSwitchSchool();
  const [open, setOpen] = useState(false);
  const schools = q.data?.schools ?? [];
  if (schools.length < 2) return null;
  const current = schools.find((s) => s.current);
  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)} aria-label={`School: ${current?.name ?? ''}. Switch school`}
        title="Switch school" style={{ maxWidth: 260 }}>
        <Building2 size={16} />
        <span className="hide-sm ellipsis">{current?.name ?? 'Choose school'}</span>
      </button>
      {/* At page level: the top bar's blur would otherwise trap the window inside it. */}
      {createPortal(<Modal open={open} onClose={() => setOpen(false)} title="Switch school">
        <p className="muted">You belong to more than one school. Everything you see and do is for the school you choose.</p>
        <div className="stack" style={{ marginTop: 16 }}>
          {schools.map((s) => (
            <button key={s.salonId} className={`card ${s.current ? '' : 'link'}`} disabled={s.current || sw.isPending}
              style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: s.current ? 'default' : 'pointer', borderColor: s.current ? 'var(--champagne)' : undefined }}
              onClick={() => sw.mutate(s.salonId, { onSuccess: () => setOpen(false) })}>
              <span className="avatar"><Building2 size={18} /></span>
              <span className="grow">
                <span className="bold" style={{ display: 'block' }}>{s.name}</span>
                <span className="small muted">{s.roleName}</span>
              </span>
              {s.current ? <span className="pill ok">Current</span> : sw.isPending && sw.variables === s.salonId ? <span className="spinner" style={{ width: 18, height: 18 }} /> : null}
            </button>
          ))}
        </div>
      </Modal>, document.body)}
    </>
  );
}

/** "X invited you to join Y": shown at the top of every screen until answered. */
export function InviteBanner() {
  const q = useMySchools();
  const { adopt } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const invites = q.data?.invites ?? [];
  if (invites.length === 0) return null;

  async function answer(inv: MyInvite, yes: boolean) {
    setBusy(inv.id);
    try {
      if (yes) {
        const r = await api.post<{ switched: boolean; message: string; auth?: AuthResponse }>(`/memberships/${inv.id}/accept`);
        if (r.auth) {
          adopt(r.auth);
          qc.clear();
          navigate('/app');
        } else {
          qc.invalidateQueries({ queryKey: ['my-schools'] });
        }
        toast(r.message);
      } else {
        await api.post(`/memberships/${inv.id}/decline`);
        qc.invalidateQueries({ queryKey: ['my-schools'] });
        toast(`Invite to ${inv.salonName} declined`);
      }
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack" style={{ marginBottom: 16 }} role="region" aria-label="School invites">
      {invites.map((inv) => (
        <div key={inv.id} className="card row wrap" style={{ gap: 12, background: 'var(--warm)', borderColor: 'var(--champagne)' }}>
          <span className="avatar"><Building2 size={18} /></span>
          <span className="grow" style={{ minWidth: 200 }}>
            <span className="bold" style={{ display: 'block' }}>{inv.salonName} invited you</span>
            <span className="small muted">
              {inv.invitedByName ? `${inv.invitedByName} asked you to join as ${inv.roleName}.` : `Join as ${inv.roleName}.`} You keep the same sign-in, and your other schools stay as they are.
            </span>
          </span>
          <span className="row" style={{ gap: 8 }}>
            <button className="btn btn-ghost btn-sm" disabled={busy === inv.id} onClick={() => answer(inv, false)}><X size={16} /> Decline</button>
            <button className="btn btn-primary btn-sm" disabled={busy === inv.id} onClick={() => answer(inv, true)}><Check size={16} /> Accept</button>
          </span>
        </div>
      ))}
    </div>
  );
}
