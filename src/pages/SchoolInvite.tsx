import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Banner, Load } from '@/components/ui';
import { AuthLayout } from './AuthLayout';

interface Invite {
  salonName: string;
  roleName: string;
  invitedByName?: string | null;
  name: string;
  /** masked, e.g. a•••@example.com */
  email: string;
  status: 'INVITED' | 'ACTIVE' | 'DECLINED' | 'ENDED';
}

/** /school-invite/:token, from the invite email: join another school with the same sign-in. The token is the key. */
export default function SchoolInvite() {
  const { token = '' } = useParams();
  const { user, refresh } = useAuth();
  const qc = useQueryClient();
  const url = `/public/school-invite/${encodeURIComponent(token)}`;
  const q = useQuery({ queryKey: ['school-invite', token], queryFn: () => api.get<Invite>(url, { auth: false }), retry: false });
  const [done, setDone] = useState<string | null>(null);
  const answer = useMutation({
    mutationFn: (yes: boolean) =>
      yes ? api.post<{ message: string }>(`${url}/accept`, {}, { auth: false }).then((r) => r.message)
        : api.post(`${url}/decline`, {}, { auth: false }).then(() => 'Invite declined. Nothing changed on your account.'),
    onSuccess: (m) => {
      setDone(m);
      qc.invalidateQueries({ queryKey: ['my-schools'] });
      if (user) refresh().catch(() => undefined);
    },
  });

  return (
    <AuthLayout>
      <div className="stack" style={{ maxWidth: 440 }}>
        <Load q={q}>
          {(d) => (
            <>
              <span className="avatar" style={{ width: 52, height: 52 }}><Building2 size={24} /></span>
              <h1 className="h2">Join {d.salonName}</h1>
              {done ? (
                <>
                  <Banner tone="ok"><CheckCircle2 size={18} aria-hidden="true" /> <span>{done}</span></Banner>
                  <Link className="btn btn-primary" to={user ? '/app' : '/login'}>{user ? 'Open Vela Muse' : 'Sign in'}</Link>
                </>
              ) : d.status !== 'INVITED' ? (
                <>
                  <Banner tone="info">
                    {d.status === 'ACTIVE' ? `You're already part of ${d.salonName}.` : 'This invite was already answered or cancelled.'}
                  </Banner>
                  <Link className="btn btn-ghost" to={user ? '/app' : '/login'}>{user ? 'Open Vela Muse' : 'Sign in'}</Link>
                </>
              ) : (
                <>
                  <p className="muted">
                    {d.invitedByName ? `${d.invitedByName} invited you` : 'You are invited'} to join {d.salonName} as {d.roleName}. The invite is for the
                    account {d.email}.
                  </p>
                  <p className="small muted">
                    You keep the same sign-in. Your other schools stay as they are, and when you belong to more than one you choose the school at the top of the screen.
                  </p>
                  {answer.error && <Banner tone="danger">{errorText(answer.error)}</Banner>}
                  <div className="row" style={{ gap: 10 }}>
                    <button className="btn btn-primary" disabled={answer.isPending} onClick={() => answer.mutate(true)}>Accept</button>
                    <button className="btn btn-ghost" disabled={answer.isPending} onClick={() => answer.mutate(false)}>Decline</button>
                  </div>
                </>
              )}
            </>
          )}
        </Load>
      </div>
    </AuthLayout>
  );
}
