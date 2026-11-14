import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Banner, Field, Modal } from '@/components/ui';

interface ForgotResult {
  available: boolean;
  message: string;
}

export const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/**
 * "Forgot password?": asks the server to email a reset link (POST /public/auth/forgot-password).
 * The server's answer is shown as is: it never says whether an account exists, and explains who to ask when email isn't set up.
 */
export function ForgotPasswordDialog({ open, onClose, initialEmail = '' }: { open: boolean; onClose: () => void; initialEmail?: string }) {
  const id = useId();
  const formId = `${id}-forgot`;
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotResult | null>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setEmail(looksLikeEmail(initialEmail) ? initialEmail.trim() : '');
    setError(null);
    setInvalid(null);
    setResult(null);
    setBusy(false);
    // Fill the field each time the dialog opens, not while the sign-in email changes behind it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (result) doneRef.current?.focus();
  }, [result]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInvalid(null);
    if (!looksLikeEmail(email)) return setInvalid('Enter the email you sign in with, like name@example.com.');
    setBusy(true);
    try {
      setResult(await api.post<ForgotResult>('/public/auth/forgot-password', { email: email.trim() }, { auth: false }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Forgot your password?"
      actions={
        result ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => { setResult(null); setTimeout(() => inputRef.current?.focus()); }}>
              Use a different email
            </button>
            <button type="button" className="btn btn-primary" ref={doneRef} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </>
        )
      }
    >
      {result ? (
        <div aria-live="polite">
          <Banner tone={result.available ? 'ok' : 'info'}>
            {result.available ? <CheckCircle2 size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} /> : <Info size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />}
            <span style={{ overflowWrap: 'anywhere' }}>{result.message}</span>
          </Banner>
          {result.available && <p className="small muted" style={{ marginTop: 12 }}>Didn't get it? Check your spam folder, or try again in a few minutes.</p>}
        </div>
      ) : (
        <form id={formId} className="stack" onSubmit={send} noValidate>
          {error && <Banner tone="danger">{error}</Banner>}
          <p className="muted">Enter the email you sign in with. We'll send you a link to choose a new password.</p>
          <Field label="Email" htmlFor={`${id}-email`} error={invalid}>
            <input
              id={`${id}-email`}
              ref={inputRef}
              className="input"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!invalid}
              required
            />
          </Field>
        </form>
      )}
    </Modal>
  );
}
