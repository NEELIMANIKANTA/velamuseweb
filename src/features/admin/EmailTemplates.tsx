import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, FileText, Pencil, RotateCcw, Save } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { Banner, Card, Empty, ErrorState, Field, Modal, Pill, Section, Segmented, Spinner, useToast } from '@/components/ui';

/** GET /admin/email/templates. Placeholders are written {{name}}; only the ones in `variables` are allowed. */
export interface EmailTemplate {
  code: string;
  name: string;
  description?: string | null;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  variables: string[];
  customized: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

interface Preview {
  subject: string;
  html: string;
  text: string;
}

type Draft = Pick<EmailTemplate, 'subject' | 'bodyHtml' | 'bodyText'>;
type Slot = 'subject' | 'bodyHtml' | 'bodyText';

const QK = ['admin', 'email', 'templates'] as const;

export function EmailTemplates() {
  const q = useQuery({ queryKey: QK, queryFn: () => api.get<EmailTemplate[]>('/admin/email/templates') });
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const list = q.data ?? [];
  const editing = list.find((t) => t.code === open) ?? null;
  return (
    <Section title="Email templates" count={q.data?.length}>
      <p className="small muted" style={{ marginBottom: 12 }}>
        What each email says. Words in double braces, like {'{{name}}'}, are filled in for each person when the email is sent.
      </p>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : list.length === 0 ? (
        <Empty icon={<FileText size={36} />} title="No templates" message="The server didn't send any email templates." />
      ) : (
        <Card className="adm-tpls">
          <ul className="adm-tpl-list">
            {list.map((t) => (
              <li key={t.code} className="adm-tpl-row">
                <span className="adm-ico" aria-hidden="true"><FileText size={18} /></span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 8 }}>
                    <p className="bold">{t.name}</p>
                    {t.customized ? <Pill tone="info">Edited</Pill> : <Pill tone="neutral">Original</Pill>}
                  </div>
                  {t.description && <p className="small muted" style={{ marginTop: 2 }}>{t.description}</p>}
                  {t.customized && t.updatedAt && (
                    <p className="tiny soft" style={{ marginTop: 2 }}>Edited {dateTime(t.updatedAt)}{t.updatedBy ? ` by ${t.updatedBy}` : ''}</p>
                  )}
                </div>
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Edit ${t.name}`} onClick={() => setOpen(t.code)}>
                  <Pencil size={15} /> Edit
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <TemplateEditor key={editing.code} t={editing} onClose={close} />}
    </Section>
  );
}

function TemplateEditor({ t, onClose }: { t: EmailTemplate; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [d, setD] = useState<Draft>({ subject: t.subject, bodyHtml: t.bodyHtml, bodyText: t.bodyText });
  const [error, setError] = useState<string | null>(null);
  const [askReset, setAskReset] = useState(false);
  const [view, setView] = useState<'html' | 'text'>('html');
  const refs = {
    subject: useRef<HTMLInputElement>(null),
    bodyHtml: useRef<HTMLTextAreaElement>(null),
    bodyText: useRef<HTMLTextAreaElement>(null),
  };
  const last = useRef<Slot>('bodyHtml');
  const dirty = d.subject !== t.subject || d.bodyHtml !== t.bodyHtml || d.bodyText !== t.bodyText;

  // Live preview of the draft with sample details (debounced).
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => {
      setPreviewBusy(true);
      api
        .post<Preview>(`/admin/email/templates/${t.code}/preview`, d, { signal: ctl.signal })
        .then((p) => {
          setPreview(p);
          setPreviewErr(null);
        })
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') setPreviewErr(errorText(e));
        })
        .finally(() => !ctl.signal.aborted && setPreviewBusy(false));
    }, 450);
    return () => {
      window.clearTimeout(timer);
      ctl.abort();
    };
  }, [d, t.code]);

  const putInList = (saved: EmailTemplate | null | undefined) => {
    if (saved && typeof saved.subject === 'string') qc.setQueryData<EmailTemplate[]>(QK, (old) => (old ?? []).map((x) => (x.code === saved.code ? saved : x)));
    qc.invalidateQueries({ queryKey: QK });
  };

  const save = useMutation({
    mutationFn: () => api.put<EmailTemplate>(`/admin/email/templates/${t.code}`, d),
    onMutate: () => setError(null),
    onSuccess: (saved) => {
      putInList(saved);
      toast(`"${t.name}" email saved.`);
      onClose();
    },
    onError: (e) => setError(errorText(e)),
  });

  const reset = useMutation({
    mutationFn: () => api.post<EmailTemplate>(`/admin/email/templates/${t.code}/reset`),
    onMutate: () => setError(null),
    onSuccess: (orig) => {
      putInList(orig);
      if (orig && typeof orig.subject === 'string') setD({ subject: orig.subject, bodyHtml: orig.bodyHtml, bodyText: orig.bodyText });
      setAskReset(false);
      toast(`"${t.name}" email is back to the original wording.`);
    },
    onError: (e) => {
      setAskReset(false);
      setError(errorText(e));
    },
  });

  /** Puts {{name}} where the cursor was in the last field used (the HTML body if none yet). */
  function insert(name: string) {
    const slot = last.current;
    const el = refs[slot].current;
    const token = `{{${name}}}`;
    const value = d[slot];
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    setD((x) => ({ ...x, [slot]: next }));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const track = (slot: Slot) => () => {
    last.current = slot;
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Edit "${t.name}"`}
      actions={
        <>
          {t.customized && !askReset && (
            <button type="button" className="btn btn-danger-text adm-tpl-reset" onClick={() => setAskReset(true)}>
              <RotateCcw size={16} /> Reset to original
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {dirty ? 'Cancel' : 'Close'}
          </button>
          <button type="button" className="btn btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            <Save size={17} /> {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      {t.description && <p className="small muted" style={{ marginBottom: 14 }}>{t.description}</p>}
      {error && (
        <div style={{ marginBottom: 14 }}>
          <Banner tone="danger">
            <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />
            <span style={{ overflowWrap: 'anywhere' }}>{error}</span>
          </Banner>
        </div>
      )}
      {askReset && (
        <div className="adm-box" style={{ marginBottom: 14 }} role="alertdialog" aria-label="Reset to original?">
          <p className="bold">Reset to the original wording?</p>
          <p className="small muted" style={{ marginTop: 2 }}>Your changes to this email will be replaced. This can't be undone.</p>
          <div className="row wrap end" style={{ marginTop: 10, gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskReset(false)}>Keep my changes</button>
            <button type="button" className="btn btn-danger btn-sm" disabled={reset.isPending} onClick={() => reset.mutate()}>
              {reset.isPending ? 'Resetting…' : 'Reset'}
            </button>
          </div>
        </div>
      )}

      <div className="adm-tpl-edit">
        <div className="stack">
          <Field label="Subject" htmlFor="tpl-subject">
            <input id="tpl-subject" ref={refs.subject} className="input" value={d.subject} onFocus={track('subject')}
              onChange={(e) => setD((x) => ({ ...x, subject: e.target.value }))} />
          </Field>
          <div className="field">
            <span className="label" id="tpl-vars">Placeholders</span>
            <div className="adm-vars" role="group" aria-labelledby="tpl-vars">
              {t.variables.map((v) => (
                <button key={v} type="button" className="chip adm-mono" title={`Insert {{${v}}}`} aria-label={`Insert ${v}`}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => insert(v)}>
                  {`{{${v}}}`}
                </button>
              ))}
            </div>
            <span className="hint">Tap one to add it where your cursor is.{t.variables.includes('resetLink') ? ' The reset email must keep {{resetLink}}.' : ''}</span>
          </div>
          <Field label="Email body (HTML)" htmlFor="tpl-html">
            <textarea id="tpl-html" ref={refs.bodyHtml} className="textarea adm-code-area" rows={13} spellCheck={false} value={d.bodyHtml}
              onFocus={track('bodyHtml')} onChange={(e) => setD((x) => ({ ...x, bodyHtml: e.target.value }))} />
          </Field>
          <Field label="Plain-text version" htmlFor="tpl-text" hint="For mail apps that don't show HTML.">
            <textarea id="tpl-text" ref={refs.bodyText} className="textarea adm-code-area" rows={7} value={d.bodyText}
              onFocus={track('bodyText')} onChange={(e) => setD((x) => ({ ...x, bodyText: e.target.value }))} />
          </Field>
        </div>

        <div className="stack adm-tpl-preview">
          <div className="row between wrap" style={{ gap: 8 }}>
            <p className="label">Preview <span className="tiny muted" style={{ fontWeight: 600 }}>with sample details</span></p>
            <Segmented<'html' | 'text'> label="Preview type" value={view} onChange={setView} options={[{ value: 'html', label: 'Email' }, { value: 'text', label: 'Plain text' }]} />
          </div>
          {previewErr && (
            <Banner tone="warn">
              <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span style={{ overflowWrap: 'anywhere' }}>{previewErr}</span>
            </Banner>
          )}
          {preview ? (
            <div className={`adm-tpl-mail ${previewBusy ? 'busy' : ''}`} aria-busy={previewBusy}>
              <p className="small adm-tpl-subj"><span className="muted">Subject:</span> <strong>{preview.subject}</strong></p>
              {view === 'html' ? (
                // Rendered in a sandboxed frame (no scripts, no access to this page).
                <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="adm-tpl-frame" />
              ) : (
                <pre className="adm-tpl-text">{preview.text}</pre>
              )}
            </div>
          ) : !previewErr ? <Spinner /> : null}
        </div>
      </div>
    </Modal>
  );
}
