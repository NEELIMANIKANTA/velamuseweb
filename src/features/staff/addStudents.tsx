// Adding students to a school: one by one (with a welcome email to choose a password), from a CSV or Excel file
// (checked first, then added), or with the school's registration link and QR code (sign-ups wait for approval).
// The same duplicate checks run everywhere: one email is one person.
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, CheckCircle2, Copy, Download, FileSpreadsheet, Link2, Printer, QrCode, RefreshCw, UserPlus, X } from 'lucide-react';
import { api, errorText, serverUrl, tokenStore } from '@/lib/api';
import { longDate } from '@/lib/format';
import { Banner, Card, Empty, Field, Load, Modal, Pill, Section, Switch, useToast, type Tone } from '@/components/ui';

/** A switch with its words beside it. */
export function Toggle(p: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="row" style={{ gap: 12, cursor: p.disabled ? 'default' : 'pointer', alignItems: 'center' }}>
      <Switch {...p} />
      <span className="small">{p.label}</span>
    </label>
  );
}

const withSalon = (path: string, salonId?: number | null) =>
  salonId == null ? path : `${path}${path.includes('?') ? '&' : '?'}salonId=${salonId}`;

interface FormData {
  salonId: number;
  schoolName: string;
  instructors: { userId: number; fullName: string }[];
  programmeWord: string;
  emailReady: boolean;
}

interface CheckResult {
  /** INVITE: an account at another school; they can be invited and join when they accept. INVITED: already invited. */
  result: 'NEW' | 'CLIENT' | 'STUDENT' | 'PAST' | 'PENDING' | 'OTHER' | 'PHONE' | 'INVALID' | 'INVITE' | 'INVITED';
  ok: boolean;
  message: string;
  userId: number | null;
  sameName: { userId: number; fullName: string; email: string }[];
}

interface AddResult {
  userId: number;
  fullName: string;
  result: string;
  emailSent: boolean;
  setPasswordLink?: string;
  linkDays?: number;
  message: string;
}

function useForm(salonId?: number | null) {
  return useQuery({
    queryKey: ['school', 'student-form', salonId ?? 'mine'],
    queryFn: () => api.get<FormData>(withSalon('/school/students/new', salonId)),
  });
}

/** A set-password link the school shares itself (when email isn't set up or wasn't wanted). */
export function ShareLink({ link, days }: { link: string; days?: number }) {
  const toast = useToast();
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 8 }}>
        <input className="input" readOnly value={link} aria-label="Set-password link" onFocus={(e) => e.currentTarget.select()} />
        <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(link).then(() => toast('Link copied'))}>
          <Copy size={16} /> Copy
        </button>
      </div>
      <p className="tiny muted">It works once{days ? `, for ${days} days` : ''}. Send it only to the student.</p>
    </div>
  );
}

// ------------------------------------------------------------------ one by one

export function AddStudentModal({ open, onClose, salonId }: { open: boolean; onClose: () => void; salonId?: number | null }) {
  const qc = useQueryClient();
  const form = useForm(salonId);
  const empty = { fullName: '', email: '', phone: '', programme: '', startDate: '', mentorUserId: '' };
  const [v, setV] = useState(empty);
  const [sendWelcome, setSendWelcome] = useState(true);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [done, setDone] = useState<AddResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setV(empty);
    setCheck(null);
    setDone(null);
    setError(null);
    setSendWelcome(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    if (k === 'email' || k === 'phone') setCheck(null);
  };
  const body = () => ({
    salonId: salonId ?? null,
    fullName: v.fullName.trim(),
    email: v.email.trim(),
    phone: v.phone.trim() || null,
    programme: v.programme.trim() || null,
    startDate: v.startDate || null,
    mentorUserId: v.mentorUserId ? Number(v.mentorUserId) : null,
    sendWelcome,
  });
  // Checks the email (and phone) as soon as it's typed, so problems show before saving.
  const runCheck = async () => {
    if (!v.email.trim()) return;
    try {
      setCheck(await api.post<CheckResult>('/school/students/check', body()));
    } catch (e) {
      setError(errorText(e));
    }
  };
  const add = useMutation({
    mutationFn: () => api.post<AddResult>('/school/students', body()),
    onSuccess: (r) => {
      setDone(r);
      qc.invalidateQueries({ queryKey: ['school'] });
      qc.invalidateQueries({ queryKey: ['manager'] });
    },
    onError: (e) => setError(errorText(e)),
  });
  // An account at another school: one login across schools, so they're invited and join when they accept.
  const invite = useMutation({
    mutationFn: () => api.post<{ message: string; emailed: boolean; fullName: string }>('/memberships/invite', {
      email: v.email.trim(), role: 'ROLE_STUDENT', salonId: salonId ?? undefined,
      programme: v.programme.trim() || null, startDate: v.startDate || null,
    }),
    onSuccess: (r) => {
      setDone({ userId: 0, fullName: r.fullName, result: 'INVITED', emailSent: r.emailed, message: r.message });
      qc.invalidateQueries({ queryKey: ['memberships'] });
    },
    onError: (e) => setError(errorText(e)),
  });
  const inviting = check?.result === 'INVITE';
  const f = form.data;
  const blocked = check != null && !check.ok;
  const canSave = v.fullName.trim().length >= 2 && v.email.trim().length > 3 && !blocked && !add.isPending;

  return (
    <Modal open={open} onClose={onClose} title={done ? (done.result === 'INVITED' ? `${done.fullName} is invited` : `${done.fullName} is added`) : 'Add a student'}
      actions={done ? <>
        <button className="btn btn-ghost" onClick={() => { setDone(null); setV(empty); setCheck(null); }}><UserPlus size={16} /> Add another</button>
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      </> : <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        {inviting ? (
          <button className="btn btn-primary" disabled={invite.isPending} onClick={() => { setError(null); invite.mutate(); }}>
            {invite.isPending ? 'Sending…' : 'Send invite'}
          </button>
        ) : (
          <button className="btn btn-primary" disabled={!canSave} onClick={() => { setError(null); add.mutate(); }}>
            {add.isPending ? 'Adding…' : 'Add student'}
          </button>
        )}
      </>}>
      {done ? (
        <div className="stack">
          <Banner tone="ok"><CheckCircle2 size={18} aria-hidden="true" /> <span>{done.message}</span></Banner>
          {done.setPasswordLink && <ShareLink link={done.setPasswordLink} days={done.linkDays} />}
        </div>
      ) : (
        <div className="stack">
          {error && <Banner tone="danger">{error}</Banner>}
          <Field label="Full name" htmlFor="as-name">
            <input id="as-name" className="input" autoFocus maxLength={120} value={v.fullName} onChange={set('fullName')} />
          </Field>
          <Field label="Email" htmlFor="as-email" hint="Required. It's how the student signs in; one email is one person.">
            <input id="as-email" className="input" type="email" maxLength={200} value={v.email} onChange={set('email')} onBlur={runCheck} />
          </Field>
          {check && check.result !== 'NEW' && (
            <Banner tone={check.ok ? 'info' : 'warn'}><AlertTriangle size={18} aria-hidden="true" /> <span>{check.message}</span></Banner>
          )}
          {check && check.sameName.length > 0 && (
            <Banner tone="warn">
              <AlertTriangle size={18} aria-hidden="true" />
              <span>Already a current student with this name: {check.sameName.map((s) => `${s.fullName} (${s.email})`).join(', ')}. Make sure it's not the same person.</span>
            </Banner>
          )}
          <Field label="Phone (optional)" htmlFor="as-phone">
            <input id="as-phone" className="input" type="tel" maxLength={25} value={v.phone} onChange={set('phone')} onBlur={runCheck} />
          </Field>
          <div className="grid-2" style={{ gap: 12 }}>
            <Field label={`${f?.programmeWord ?? 'Programme'} (optional)`} htmlFor="as-prog">
              <input id="as-prog" className="input" maxLength={80} placeholder="e.g. Cosmetology" value={v.programme} onChange={set('programme')} />
            </Field>
            <Field label="Start date (optional)" htmlFor="as-start">
              <input id="as-start" className="input" type="date" value={v.startDate} onChange={set('startDate')} />
            </Field>
          </div>
          <Field label="Instructor (optional)" htmlFor="as-mentor">
            <select id="as-mentor" className="input" value={v.mentorUserId} onChange={set('mentorUserId')}>
              <option value="">None yet</option>
              {f?.instructors.map((i) => <option key={i.userId} value={i.userId}>{i.fullName}</option>)}
            </select>
          </Field>
          {check?.result !== 'CLIENT' && !inviting && (
            <Toggle checked={sendWelcome} onChange={setSendWelcome}
              label={f && !f.emailReady ? 'Send a welcome email (email isn\'t set up: you\'ll get a link to share)' : 'Send a welcome email with a link to choose a password'} />
          )}
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ from a file

interface ImportRow {
  row: number;
  status: 'NEW' | 'CLIENT' | 'STUDENT' | 'PAST' | 'PENDING' | 'OTHER' | 'PHONE' | 'ERROR' | 'INVITE' | 'INVITED';
  message: string;
  warning?: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  programme: string | null;
  startDate: string | null;
  instructor: string | null;
}

interface ImportResult {
  saved: boolean;
  counts: Record<string, number>;
  toAdd: number;
  added: number;
  emailed: number;
  emailReady: boolean;
  rows: ImportRow[];
}

const ROW_LABEL: Record<ImportRow['status'], [string, Tone]> = {
  NEW: ['New', 'ok'],
  CLIENT: ['Client here', 'info'],
  STUDENT: ['Already a student', 'neutral'],
  PAST: ['Past student', 'neutral'],
  PENDING: ['Waiting approval', 'warn'],
  OTHER: ['Has an account', 'warn'],
  // at another school: skipped here, invite them one by one (Add a student)
  INVITE: ['At another school', 'warn'],
  INVITED: ['Invited', 'neutral'],
  PHONE: ['Phone in use', 'warn'],
  ERROR: ['Problem', 'danger'],
};

export function ImportStudentsModal({ open, onClose, salonId }: { open: boolean; onClose: () => void; salonId?: number | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sendWelcome, setSendWelcome] = useState(true);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setResult(null);
    setError(null);
    setSendWelcome(true);
  }, [open]);

  const send = async (f: File, commit: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const form = new window.FormData();
      form.append('file', f);
      const q = new URLSearchParams({ commit: String(commit), sendWelcome: String(sendWelcome) });
      if (salonId != null) q.set('salonId', String(salonId));
      const r = await api.upload<ImportResult>(`/school/students/import?${q}`, form);
      setResult(r);
      if (commit) {
        qc.invalidateQueries({ queryKey: ['school'] });
        qc.invalidateQueries({ queryKey: ['manager'] });
        toast(`${r.added} student${r.added === 1 ? '' : 's'} added`);
      }
    } catch (e) {
      setError(errorText(e));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };
  const template = async () => {
    try {
      const r = await fetch(serverUrl('/school/students/import/template'), { headers: { Authorization: `Bearer ${tokenStore.get() ?? ''}` } });
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'students-template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast(errorText(e), true);
    }
  };
  const skipped = result ? result.rows.length - result.toAdd : 0;

  return (
    <Modal open={open} onClose={onClose} wide title={result?.saved ? 'Students added' : 'Add students from a file'}
      actions={result?.saved ? <button className="btn btn-primary" onClick={onClose}>Done</button> : <>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!file || !result || result.toAdd === 0 || busy} onClick={() => file && send(file, true)}>
          {busy && result ? 'Adding…' : result ? `Add ${result.toAdd} student${result.toAdd === 1 ? '' : 's'}` : 'Add students'}
        </button>
      </>}>
      <div className="stack">
        {!result?.saved && (
          <>
            <p className="small">
              Use a CSV or Excel (.xlsx) file with one student per row. Columns: <b>Name</b> (or First name and Last name) and <b>Email</b> are
              needed; <b>Phone</b>, <b>Programme</b>, <b>Start date</b> and <b>Instructor</b> (their email or name) are optional.
              Nothing is added until you check the list and press Add.
            </p>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}><FileSpreadsheet size={16} /> {file ? 'Choose another file' : 'Choose a file'}</button>
              <button className="btn btn-text btn-sm" onClick={template}><Download size={16} /> Sample file</button>
              {file && <span className="small muted">{file.name}</span>}
            </div>
            <input ref={fileRef} type="file" hidden accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                e.target.value = '';
                setFile(f);
                if (f) send(f, false);
              }} />
            <Toggle checked={sendWelcome} onChange={setSendWelcome} label="Send each new student a welcome email to choose a password" />
          </>
        )}
        {error && <Banner tone="danger">{error}</Banner>}
        {busy && !result && <p className="small muted">Checking the file…</p>}
        {result && (
          <>
            {result.saved ? (
              <Banner tone="ok">
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  {result.added} added{result.emailed ? `, ${result.emailed} welcome email${result.emailed === 1 ? '' : 's'} sent` : ''}.
                  {skipped > 0 ? ` ${skipped} row${skipped === 1 ? ' was' : 's were'} skipped (see below).` : ''}
                  {sendWelcome && !result.emailReady ? ' Email isn\'t set up, so no welcome emails went out: send each one from the student\'s page.' : ''}
                </span>
              </Banner>
            ) : (
              <Banner tone={result.toAdd ? 'info' : 'warn'}>
                <span>{result.toAdd} to add, {skipped} skipped. Check the list, then press Add.</span>
              </Banner>
            )}
            <div className="table-wrap" style={{ maxHeight: 420, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>Row</th><th>Student</th><th>Programme</th><th>Start</th><th>Result</th></tr></thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.row}>
                      <td className="small num">{r.row}</td>
                      <td>
                        <span className="small bold" style={{ display: 'block' }}>{r.name ?? '–'}</span>
                        <span className="tiny muted">{r.email ?? 'No email'}</span>
                      </td>
                      <td className="small">{r.programme ?? '–'}</td>
                      <td className="small">{r.startDate ?? '–'}</td>
                      <td>
                        <Pill tone={ROW_LABEL[r.status][1]}>{ROW_LABEL[r.status][0]}</Pill>
                        <span className="tiny muted" style={{ display: 'block', maxWidth: 280 }}>{r.message}</span>
                        {r.warning && <span className="tiny" style={{ display: 'block', maxWidth: 280, color: 'var(--warn-text)' }}>{r.warning}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ registration link and sign-ups

interface LinkInfo {
  salonId: number;
  schoolName: string;
  link: null | {
    url: string;
    token: string;
    qrPath: string;
    active: boolean;
    requireApproval: boolean;
    signUps: number;
    createdAt: string;
    createdByName: string | null;
  };
  pending: number;
  emailReady: boolean;
}

interface SignUp {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  programme: string | null;
  status: 'PENDING' | 'APPROVED' | 'DECLINED';
  createdAt: string;
  decidedAt: string | null;
  decidedByName: string | null;
  reason: string | null;
  check?: string;
  checkMessage?: string | null;
  sameName?: { fullName: string; email: string }[];
}

interface SignUpList {
  pending: SignUp[];
  decided: SignUp[];
}

export function useJoinLink(salonId?: number | null, enabled = true) {
  return useQuery({
    queryKey: ['school', 'join-link', salonId ?? 'mine'],
    queryFn: () => api.get<LinkInfo>(withSalon('/school/join-link', salonId)),
    enabled,
  });
}

/** The registration link (copy, QR, print, approval on or off) and the sign-ups waiting for approval. */
export function SignUps({ salonId }: { salonId?: number | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const link = useJoinLink(salonId);
  const list = useQuery({
    queryKey: ['school', 'join-requests', salonId ?? 'mine'],
    queryFn: () => api.get<SignUpList>(withSalon('/school/join-requests', salonId)),
  });
  const [renew, setRenew] = useState(false);
  const [approving, setApproving] = useState<SignUp | null>(null);
  const [declining, setDeclining] = useState<SignUp | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['school'] });
  const make = useMutation({
    mutationFn: () => api.post<LinkInfo>(withSalon('/school/join-link', salonId)),
    onSuccess: (d) => {
      qc.setQueryData(['school', 'join-link', salonId ?? 'mine'], d);
      setRenew(false);
      toast('New link ready');
    },
    onError: (e) => toast(errorText(e), true),
  });
  const update = useMutation({
    mutationFn: (b: { active?: boolean; requireApproval?: boolean }) => api.put<LinkInfo>(withSalon('/school/join-link', salonId), b),
    onSuccess: (d) => qc.setQueryData(['school', 'join-link', salonId ?? 'mine'], d),
    onError: (e) => toast(errorText(e), true),
  });
  const print = (l: NonNullable<LinkInfo['link']>, school: string) => {
    const w = window.open('', '_blank', 'width=720,height=900');
    if (!w) return;
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
    w.document.write(`<!doctype html><title>Join ${esc(school)}</title><body style="font-family:Georgia,serif;text-align:center;padding:48px">
      <h1 style="font-size:34px;margin:0 0 8px">Join ${esc(school)}</h1>
      <p style="font-family:Arial,sans-serif;font-size:18px;color:#444">Scan to sign up as a student</p>
      <img src="${serverUrl(`${l.qrPath}?size=900`)}" alt="" style="width:420px;height:420px;margin:24px auto;display:block" onload="window.print()">
      <p style="font-family:Arial,sans-serif;font-size:14px;color:#555;word-break:break-all">${esc(l.url)}</p></body>`);
    w.document.close();
  };

  return (
    <div className="stack-lg">
      <Load q={link}>
        {(d) => (
          <Section title="Registration link">
            <Card>
              {!d.link ? (
                <Empty icon={<Link2 size={36} />} title="No registration link yet"
                  message="Make a link and QR code that new students use to sign up themselves. Each sign-up waits for your approval."
                  action={<button className="btn btn-primary" disabled={make.isPending} onClick={() => make.mutate()}><QrCode size={16} /> Make a registration link</button>} />
              ) : (
                <div className="row wrap" style={{ gap: 24, alignItems: 'flex-start' }}>
                  <img src={serverUrl(d.link.qrPath)} alt={`QR code for ${d.schoolName}'s student registration link`} width={180} height={180}
                    style={{ borderRadius: 12, border: '1px solid var(--line)', background: '#fff', opacity: d.link.active ? 1 : 0.35 }} />
                  <div className="stack grow" style={{ minWidth: 260 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <input className="input" readOnly value={d.link.url} aria-label="Registration link" onFocus={(e) => e.currentTarget.select()} />
                      <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(d.link!.url).then(() => toast('Link copied'))}><Copy size={16} /> Copy</button>
                    </div>
                    <div className="row wrap" style={{ gap: 8 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => print(d.link!, d.schoolName)}><Printer size={16} /> Print the QR code</button>
                      <a className="btn btn-ghost btn-sm" href={serverUrl(`${d.link.qrPath}?size=900`)} download="registration-qr.png"><Download size={16} /> Download QR</a>
                      <button className="btn btn-text btn-sm" onClick={() => setRenew(true)}><RefreshCw size={16} /> New link</button>
                    </div>
                    <Toggle checked={d.link.active} onChange={(v) => update.mutate({ active: v })} label="Taking sign-ups" disabled={update.isPending} />
                    <Toggle checked={d.link.requireApproval} onChange={(v) => update.mutate({ requireApproval: v })} disabled={update.isPending}
                      label="Approve each sign-up before they can sign in" />
                    {!d.link.requireApproval && <Banner tone="warn">Anyone with the link becomes a student right away. Keep it within your school.</Banner>}
                    {!d.emailReady && <Banner tone="warn">Email isn't set up, so sign-ups can't get their email code yet. Ask the Vela Muse admin to set up email.</Banner>}
                    <p className="tiny muted">{d.link.signUps} sign-up{d.link.signUps === 1 ? '' : 's'} so far · made {longDate(d.link.createdAt)}{d.link.createdByName ? ` by ${d.link.createdByName}` : ''}. Sign-ups confirm their email with a code first.</p>
                  </div>
                </div>
              )}
            </Card>
          </Section>
        )}
      </Load>

      <Load q={list}>
        {(l) => (
          <>
            <Section title="Waiting for approval" count={l.pending.length}>
              {l.pending.length === 0 ? (
                <Card><p className="small muted">No one is waiting. New sign-ups appear here, and you get a notification.</p></Card>
              ) : (
                <div className="stack">
                  {l.pending.map((s) => (
                    <Card key={s.id}>
                      <div className="row wrap between" style={{ gap: 12 }}>
                        <div style={{ minWidth: 0 }}>
                          <p className="bold">{s.fullName}</p>
                          <p className="small muted">{[s.email, s.phone, s.programme].filter(Boolean).join(' · ')}</p>
                          <p className="tiny muted">Signed up {longDate(s.createdAt)}</p>
                          {s.check && s.check !== 'NEW' && <p className="tiny" style={{ color: 'var(--warn-text)' }}>{s.checkMessage}</p>}
                          {s.sameName && s.sameName.length > 0 && (
                            <p className="tiny" style={{ color: 'var(--warn-text)' }}>Same name as a current student: {s.sameName.map((x) => x.email).join(', ')}</p>
                          )}
                        </div>
                        <div className="row" style={{ gap: 8 }}>
                          <button className="btn btn-ghost btn-sm" onClick={() => setDeclining(s)}><X size={16} /> Decline</button>
                          <button className="btn btn-primary btn-sm" onClick={() => setApproving(s)}><Check size={16} /> Approve</button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Section>
            {l.decided.length > 0 && (
              <Section title="Decided">
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Name</th><th>Result</th><th>By</th><th>When</th></tr></thead>
                    <tbody>
                      {l.decided.map((s) => (
                        <tr key={s.id}>
                          <td><span className="small bold" style={{ display: 'block' }}>{s.fullName}</span><span className="tiny muted">{s.email}</span></td>
                          <td>
                            <Pill tone={s.status === 'APPROVED' ? 'ok' : 'neutral'}>{s.status === 'APPROVED' ? 'Approved' : 'Declined'}</Pill>
                            {s.reason && <span className="tiny muted" style={{ display: 'block' }}>{s.reason}</span>}
                          </td>
                          <td className="small">{s.decidedByName ?? '–'}</td>
                          <td className="small">{s.decidedAt ? longDate(s.decidedAt) : '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}
          </>
        )}
      </Load>

      <Modal open={renew} onClose={() => setRenew(false)} title="Make a new link?"
        actions={<>
          <button className="btn btn-ghost" onClick={() => setRenew(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={make.isPending} onClick={() => make.mutate()}>Make a new link</button>
        </>}>
        <p className="small">The current link and QR code stop working at once, including printed ones. Use this if the link was shared too widely.</p>
      </Modal>
      <ApproveModal salonId={salonId} signUp={approving} onClose={() => setApproving(null)} onDone={refresh} />
      <DeclineModal signUp={declining} onClose={() => setDeclining(null)} onDone={refresh} />
    </div>
  );
}

function ApproveModal({ salonId, signUp, onClose, onDone }: { salonId?: number | null; signUp: SignUp | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const form = useForm(salonId);
  const [programme, setProgramme] = useState('');
  const [startDate, setStartDate] = useState('');
  const [mentor, setMentor] = useState('');
  useEffect(() => {
    if (!signUp) return;
    setProgramme(signUp.programme ?? '');
    setStartDate('');
    setMentor('');
  }, [signUp]);
  const m = useMutation({
    mutationFn: () => api.post<{ message: string }>(`/school/join-requests/${signUp?.id}/approve`,
      { programme: programme.trim() || null, startDate: startDate || null, mentorUserId: mentor ? Number(mentor) : null }),
    onSuccess: (r) => {
      toast(r.message);
      onDone();
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  if (!signUp) return null;
  return (
    <Modal open={!!signUp} onClose={onClose} title={`Approve ${signUp.fullName}`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={m.isPending} onClick={() => m.mutate()}>Approve</button>
      </>}>
      <div className="stack">
        <p className="small">{signUp.email}{signUp.phone ? ` · ${signUp.phone}` : ''}. They become a current student and can sign in with the password they chose. We email them.</p>
        <Field label={`${form.data?.programmeWord ?? 'Programme'} (optional)`} htmlFor="ap-prog">
          <input id="ap-prog" className="input" maxLength={80} value={programme} onChange={(e) => setProgramme(e.target.value)} />
        </Field>
        <Field label="Start date (optional)" htmlFor="ap-start">
          <input id="ap-start" className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="Instructor (optional)" htmlFor="ap-mentor">
          <select id="ap-mentor" className="input" value={mentor} onChange={(e) => setMentor(e.target.value)}>
            <option value="">None yet</option>
            {form.data?.instructors.map((i) => <option key={i.userId} value={i.userId}>{i.fullName}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

function DeclineModal({ signUp, onClose, onDone }: { signUp: SignUp | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [signUp]);
  const m = useMutation({
    mutationFn: () => api.post<{ message: string }>(`/school/join-requests/${signUp?.id}/decline`, { reason: reason.trim() || null }),
    onSuccess: (r) => {
      toast(r.message);
      onDone();
      onClose();
    },
    onError: (e) => toast(errorText(e), true),
  });
  if (!signUp) return null;
  return (
    <Modal open={!!signUp} onClose={onClose} title={`Decline ${signUp.fullName}?`}
      actions={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-danger" disabled={m.isPending} onClick={() => m.mutate()}>Decline</button>
      </>}>
      <div className="stack">
        <p className="small">No account is made, and the email stays free to use. We email them; your note is included.</p>
        <Field label="Note to them (optional)" htmlFor="dc-reason">
          <textarea id="dc-reason" className="input" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Our spring class is full. Please apply again in June." />
        </Field>
      </div>
    </Modal>
  );
}
