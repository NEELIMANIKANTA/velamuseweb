// Bringing a business over from another system: clients and appointments from a CSV spreadsheet (checked first,
// then saved), and many lesson files at once into the academy library.
import './growth.css';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Download, FileUp, Upload } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Banner, Card, Modal, PageHeader, Pill, Segmented, Switch, useToast, type Tone } from '@/components/ui';
import { uploadVideo } from '@/features/staff/shared';
import { LESSON_FILE_ACCEPT, uploadAcademyFile } from '@/features/staff/academyFiles';

type Kind = 'clients' | 'appointments';

interface Row { row: number; status: 'NEW' | 'EXISTS' | 'SKIPPED' | 'ERROR'; message: string; [k: string]: unknown }
interface Result { saved: boolean; counts: Record<string, number>; rows: Row[] }

const TEMPLATES: Record<Kind, string> = {
  clients: 'First name,Last name,Email,Phone\nMary,Jones,mary@example.com,555-123-4567\n',
  appointments: 'Date,Time,Service,Duration,Price,Stylist,Client name,Client email,Client phone,Notes,Status\n'
    + '2027-01-15,10:00 AM,Women\'s haircut,60,65,Ivy Instructor,Mary Jones,mary@example.com,555-123-4567,Prefers a quiet chair,\n',
};

const TONE: Record<Row['status'], Tone> = { NEW: 'ok', EXISTS: 'info', SKIPPED: 'neutral', ERROR: 'danger' };
const STATUS: Record<Row['status'], string> = { NEW: 'Will add', EXISTS: 'Already here', SKIPPED: 'Skipped', ERROR: 'Problem' };

function downloadTemplate(kind: Kind) {
  const url = URL.createObjectURL(new Blob(['﻿' + TEMPLATES[kind]], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `vela-${kind}-template.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportData() {
  const toast = useToast();
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>('clients');
  const [file, setFile] = useState<File | null>(null);
  const [reminders, setReminders] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (commit: boolean) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const q = new URLSearchParams({ commit: String(commit) });
      if (kind === 'appointments') q.set('reminders', String(reminders));
      const r = await api.upload<Result>(`/import/${kind}?${q}`, form);
      setResult(r ?? null);
      if (commit) {
        toast(`${r?.counts?.NEW ?? 0} ${(r?.counts?.NEW ?? 0) === 1 ? kind.slice(0, -1) : kind} imported`);
        qc.invalidateQueries();
      }
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  };

  const adding = result?.counts?.NEW ?? 0;
  const cols = kind === 'clients' ? ['name', 'email', 'phone'] : ['date', 'time', 'service', 'client', 'stylist'];
  return (
    <div className="growth" style={{ maxWidth: 980 }}>
      <PageHeader eyebrow="Business" title="Import" sub="Bring your clients and appointments over from another booking system. Export them there as a spreadsheet, save it as CSV, and choose it here." />
      <Card>
        <div className="stack">
          <Segmented label="What to import" value={kind} onChange={(k) => { setKind(k); setResult(null); setFile(null); }}
            options={[{ value: 'clients', label: 'Clients' }, { value: 'appointments', label: 'Appointments' }]} />
          <p className="small muted">
            {kind === 'clients'
              ? 'Columns: name (or first and last name), email and phone. Each client gets an account; they sign in with "Forgot password" or Google. Clients already in Vela Muse are left as they are.'
              : 'Columns: date, time and service (as named on your menu), and if you have them: duration, price, stylist (name or email), client name, email and phone, notes and status (completed, cancelled, no-show). Past visits become history; future ones are booked.'}
          </p>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="btn btn-ghost">
              <FileUp size={16} /> {file ? file.name : 'Choose a CSV file'}
              <input type="file" accept=".csv,text/csv" hidden aria-label="CSV file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); e.target.value = ''; }} />
            </label>
            <button className="btn btn-text btn-sm" onClick={() => downloadTemplate(kind)}><Download size={16} /> Example file</button>
          </div>
          {kind === 'appointments' && (
            <div className="row between">
              <div>
                <p className="small bold">Send the usual reminders for future visits</p>
                <p className="tiny muted">Leave off while your old system still sends reminders, so clients don't get two.</p>
              </div>
              <Switch label="Send reminders for imported visits" checked={reminders} onChange={setReminders} />
            </div>
          )}
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" disabled={!file || busy} onClick={() => run(false)}><Check size={16} /> Check the file</button>
          </div>
        </div>
      </Card>

      {result && (
        <Card style={{ marginTop: 16 }}>
          <div className="row between wrap" style={{ gap: 8 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              {Object.entries(result.counts).map(([k, n]) => <Pill key={k} tone={TONE[k as Row['status']] ?? 'neutral'}>{n} {result.saved && k === 'NEW' ? 'added' : STATUS[k as Row['status']]?.toLowerCase() ?? k}</Pill>)}
            </div>
            {!result.saved && (
              <button className="btn btn-primary" disabled={busy || adding === 0} onClick={() => run(true)}>
                <Upload size={16} /> Import {adding} {adding === 1 ? kind.slice(0, -1) : kind}
              </button>
            )}
          </div>
          {result.saved && <div style={{ marginTop: 10 }}><Banner tone="ok">Done. Rows with a problem weren't imported; fix them in the file and import it again.</Banner></div>}
          <div className="table-wrap" style={{ marginTop: 12, maxHeight: 480, overflow: 'auto' }}>
            <table className="table">
              <thead><tr><th>Row</th>{cols.map((c) => <th key={c}>{c[0].toUpperCase() + c.slice(1)}</th>)}<th>Result</th></tr></thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    {cols.map((c) => <td key={c}>{String(r[c] ?? '')}</td>)}
                    <td><Pill tone={TONE[r.status]}>{STATUS[r.status]}</Pill> <span className="tiny muted">{r.message}{r.note ? `. ${String(r.note)}` : ''}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

interface Job { name: string; state: 'waiting' | 'uploading' | 'done' | 'failed'; note?: string }

const VIDEO = /\.(mp4|mov|m4v|webm)$/i;
const titleOf = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Lesson';

/** Many lesson files at once: each video or document becomes a lesson in the library, titled from its file name. */
export function BulkLessons({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const set = (i: number, j: Partial<Job>) => setJobs((cur) => cur.map((x, k) => (k === i ? { ...x, ...j } : x)));

  const start = async (files: File[]) => {
    const list = files.slice(0, 50);
    setJobs(list.map((f) => ({ name: f.name, state: 'waiting' })));
    setRunning(true);
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      set(i, { state: 'uploading' });
      try {
        let body: { title: string; videoId?: string; fileIds?: string[] };
        if (VIDEO.test(f.name) || f.type.startsWith('video/')) {
          const v = await uploadVideo(f, 'LESSON', () => {});
          body = { title: titleOf(f.name), videoId: v.id };
        } else {
          const a = await uploadAcademyFile(f, 'FILE');
          body = { title: titleOf(f.name), fileIds: [a.id] };
        }
        await api.post('/academy/lessons', body);
        set(i, { state: 'done' });
        ok++;
      } catch (e) {
        set(i, { state: 'failed', note: errorText(e) });
      }
    }
    setRunning(false);
    qc.invalidateQueries({ queryKey: ['staff', 'lessons'] });
    toast(`${ok} of ${list.length} lessons added`);
  };

  return (
    <Modal open={open} onClose={() => !running && onClose()} title="Import lessons"
      actions={<button className="btn btn-ghost" disabled={running} onClick={() => { setJobs([]); onClose(); }}>{jobs.length && !running ? 'Done' : 'Close'}</button>}>
      <p className="small muted">Choose up to 50 files: videos (up to 100 MB) and PDFs, slides, documents or pictures (up to 25 MB). Each becomes a lesson named after the file; you can assign them afterwards. Keep this window open until it finishes.</p>
      {jobs.length === 0 ? (
        <label className="btn btn-primary" style={{ marginTop: 12 }}>
          <FileUp size={16} /> Choose files
          <input type="file" multiple hidden aria-label="Lesson files" accept={`video/*,${LESSON_FILE_ACCEPT}`}
            onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; if (fs.length) start(fs); }} />
        </label>
      ) : (
        <div className="list" style={{ marginTop: 12 }}>
          {jobs.map((j, i) => (
            <div className="list-row" key={i}>
              <div style={{ minWidth: 0 }}>
                <p className="small bold" style={{ overflowWrap: 'anywhere' }}>{j.name}</p>
                {j.note && <p className="tiny" style={{ color: 'var(--danger-text)' }}>{j.note}</p>}
              </div>
              <Pill tone={j.state === 'done' ? 'ok' : j.state === 'failed' ? 'danger' : j.state === 'uploading' ? 'info' : 'neutral'}>
                {j.state === 'done' ? 'Added' : j.state === 'failed' ? 'Failed' : j.state === 'uploading' ? 'Uploading…' : 'Waiting'}
              </Pill>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
