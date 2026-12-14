import { useState } from 'react';
import { useAccess } from '@/lib/access';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, GraduationCap, RefreshCw } from 'lucide-react';
import { ApiError, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { Banner, Card, Field, Modal, useToast } from '@/components/ui';
import { consultApi } from './data';
import type { Supervision } from './model';

/** "What should the student change?" — the note is required to send a consultation back. */
export function SendBackModal({ open, busy, onClose, onSend }: { open: boolean; busy?: boolean; onClose: () => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="What should the student change?"
      actions={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !note.trim()} onClick={() => onSend(note.trim())}>
            {busy ? 'Sending…' : 'Send back'}
          </button>
        </>
      }
    >
      <Field label="Note for the student" htmlFor="sv-note" hint={`${note.length}/300`}>
        <textarea id="sv-note" className="textarea" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Redo the elasticity test on the crown" />
      </Field>
    </Modal>
  );
}

/**
 * "Student consultations waiting for you" for licensed stylists, managers and admins.
 * Hides itself when there is nothing to approve; tells unlicensed stylists why they can't supervise.
 */
export function SupervisionQueue() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const [sendBack, setSendBack] = useState<Supervision | null>(null);
  const mayApprove = useAccess().can('CONSULT_APPROVE');
  const q = useQuery({ queryKey: ['consult', 'pending'], queryFn: consultApi.pending, retry: false, enabled: mayApprove });
  const decide = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => consultApi.decide(id, false, note),
    onSuccess: () => {
      toast('Sent back to the student.');
      setSendBack(null);
      qc.invalidateQueries({ queryKey: ['consult'] });
    },
    onError: (e) => toast(errorText(e), true),
  });

  if (!mayApprove || q.isLoading) return null;
  if (q.error) {
    const e = q.error;
    if (e instanceof ApiError && e.status === 403 && hasRole(user, 'ROLE_STYLIST')) {
      return (
        <Banner tone="warn">
          <BadgeCheck size={18} />
          <span>
            {e.message.replace(/\.$/, '')}. Add it under <Link to="/app/profile">Profile → Cosmetology License</Link>.
          </span>
        </Banner>
      );
    }
    return null;
  }
  const pending = q.data ?? [];
  if (!pending.length) return null;

  return (
    <Card style={{ borderColor: 'var(--info)' }}>
      <div className="row between">
        <div className="row" style={{ minWidth: 0 }}>
          <GraduationCap size={20} color="var(--info)" />
          <h2 style={{ fontSize: 18 }}>Student consultations waiting for you ({pending.length})</h2>
        </div>
        <button className="icon-btn" aria-label="Refresh" onClick={() => q.refetch()}><RefreshCw size={16} /></button>
      </div>
      <p className="small muted" style={{ marginTop: 6 }}>
        Review the student's finished consultation (photos, assessment and AI results). You can correct it before approving; the client sees it only after you approve.
      </p>
      <div className="stack" style={{ marginTop: 12 }}>
        {pending.map((item) => (
          <div key={item.id} className="card warm tight">
            <p className="bold">{item.clientName ?? 'Client'} • {item.service ?? ''}</p>
            <p className="tiny muted">Student: {item.requestedByName ?? '-'}{item.requestedAt ? ` • ${dateTime(item.requestedAt)}` : ''}</p>
            <div className="grid-2" style={{ marginTop: 10, gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setSendBack(item)}>Send back</button>
              <button className="btn btn-primary btn-sm" onClick={() => nav(`/app/consult/${encodeURIComponent(item.id)}/review`)}>Review</button>
            </div>
          </div>
        ))}
      </div>
      <SendBackModal
        key={sendBack?.id ?? 'none'}
        open={!!sendBack}
        busy={decide.isPending}
        onClose={() => setSendBack(null)}
        onSend={(note) => sendBack && decide.mutate({ id: sendBack.id, note })}
      />
    </Card>
  );
}
