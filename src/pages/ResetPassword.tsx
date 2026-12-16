import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Banner, Field, Spinner } from '@/components/ui';
import { AuthLayout } from './AuthLayout';
import { ForgotPasswordDialog } from './ForgotPassword';

type Check = { valid: true; email: string } | { valid: false; message?: string };

type State =
  | { kind: 'checking' }
  | { kind: 'missing' }
  | { kind: 'invalid'; message: string }
  | { kind: 'ready'; email: string }
  | { kind: 'done'; message: string };

const MIN = 6;
const EXPIRED = 'This link has expired or was already used. Ask for a new one.';

/** Reads the token once, then takes it out of the address bar so it doesn't stay in history. It only ever goes to the API. */
function useTokenFromLink(): { token: string; welcome: boolean } {
  const loc = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(loc.search).get('token')?.trim() ?? '');
  // welcome=1: a school added this person and they choose their first password.
  const [welcome] = useState(() => new URLSearchParams(loc.search).get('welcome') === '1');
  useEffect(() => {
    if (loc.search) navigate(loc.pathname, { replace: true });
  }, [loc.search, loc.pathname, navigate]);
  return { token, welcome };
}

/** /reset-password?token=…: the page the reset email links to. Public, and works when someone is signed in too. */
export default function ResetPassword() {
  const { token, welcome } = useTokenFromLink();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<State>(() => (token ? { kind: 'checking' } : { kind: 'missing' }));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ password?: string; confirm?: string }>({});
  const [forgot, setForgot] = useState(false);
  const closeForgot = useCallback(() => setForgot(false), []);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!token) return;
    const ctl = new AbortController();
    api
      .get<Check>(`/public/auth/reset-password?token=${encodeURIComponent(token)}`, { auth: false, signal: ctl.signal })
      .then((r) => setState(r.valid ? { kind: 'ready', email: r.email } : { kind: 'invalid', message: r.message || EXPIRED }))
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setState({ kind: 'invalid', message: errorText(e) });
      });
    return () => ctl.abort();
  }, [token]);

  // Move focus to the new heading when the page changes state, so screen readers hear it.
  useEffect(() => {
    if (state.kind !== 'checking' && state.kind !== 'ready') headRef.current?.focus();
  }, [state.kind]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errs: typeof fieldErr = {};
    if (password.length < MIN) errs.password = `Use at least ${MIN} characters.`;
    if (!errs.password && confirm !== password) errs.confirm = "The two passwords don't match.";
    setFieldErr(errs);
    if (errs.password || errs.confirm) return;
    setBusy(true);
    try {
      const r = await api.post<{ reset: boolean; message?: string }>('/public/auth/reset-password', { token, password }, { auth: false });
      setPassword('');
      setConfirm('');
      setState({ kind: 'done', message: r.message || 'Your password was changed.' });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function goSignIn() {
    // Old sign-ins stop working after a reset, so start fresh on this browser too.
    if (user) logout();
    navigate('/login', { replace: true });
  }

  const pwType = show ? 'text' : 'password';
  const toggle = (
    <button type="button" className="icon-btn" aria-label={show ? 'Hide passwords' : 'Show passwords'} aria-pressed={show} onClick={() => setShow((s) => !s)}
      style={{ position: 'absolute', right: 2, top: 1, border: 0, background: 'transparent' }}>
      {show ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );

  return (
    <AuthLayout>
      {state.kind === 'checking' && (
        <>
          <h1 style={{ fontSize: 34 }}>{welcome ? 'Welcome' : 'Reset password'}</h1>
          <p className="muted" style={{ margin: '4px 0 18px' }}>Checking your link…</p>
          <Spinner />
        </>
      )}

      {state.kind === 'ready' && (
        <>
          <h1 style={{ fontSize: 34 }}>{welcome ? 'Choose your password' : 'Choose a new password'}</h1>
          <p className="muted" style={{ margin: '4px 0 18px', overflowWrap: 'anywhere' }}>
            {welcome
              ? <>For <strong style={{ color: 'var(--ink)' }}>{state.email}</strong>. You'll sign in with this email and the password you choose.</>
              : <>For <strong style={{ color: 'var(--ink)' }}>{state.email}</strong>. You'll be signed out everywhere else, then you can sign in with the new one.</>}
          </p>
          <form className="stack" onSubmit={submit} noValidate>
            {error && (
              <Banner tone="danger">
                <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />
                <span style={{ overflowWrap: 'anywhere' }}>{error}</span>
              </Banner>
            )}
            <Field label="New password" htmlFor="rp-new" hint={`At least ${MIN} characters.`} error={fieldErr.password}>
              <div style={{ position: 'relative' }}>
                <input id="rp-new" className="input" type={pwType} autoComplete="new-password" autoFocus value={password}
                  onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fieldErr.password} required minLength={MIN} style={{ paddingRight: 52 }} />
                {toggle}
              </div>
            </Field>
            <Field label="Type it again" htmlFor="rp-confirm" error={fieldErr.confirm}>
              <input id="rp-confirm" className="input" type={pwType} autoComplete="new-password" value={confirm}
                onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!fieldErr.confirm} required />
            </Field>
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Saving…' : welcome ? 'Save my password' : 'Save new password'}
            </button>
          </form>
          <p className="center small muted" style={{ marginTop: 20 }}>
            Link not working?{' '}
            <button type="button" className="btn btn-text btn-sm" onClick={() => setForgot(true)}>Send a new link</button>
          </p>
        </>
      )}

      {state.kind === 'done' && (
        <div className="stack" style={{ justifyItems: 'start' }}>
          <span className="auth-state ok" aria-hidden="true"><CheckCircle2 size={30} /></span>
          <h1 style={{ fontSize: 34 }} tabIndex={-1} ref={headRef}>{welcome ? "You're all set" : 'Password changed'}</h1>
          <p className="muted" style={{ overflowWrap: 'anywhere' }}>{welcome ? 'Your password is saved. Sign in to get started.' : state.message}</p>
          {!welcome && <p className="small muted">For your safety, you've been signed out on your other devices.</p>}
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 8 }} onClick={goSignIn}>Sign in</button>
        </div>
      )}

      {(state.kind === 'invalid' || state.kind === 'missing') && (
        <div className="stack" style={{ justifyItems: 'start' }}>
          <span className="auth-state warn" aria-hidden="true"><KeyRound size={28} /></span>
          <h1 style={{ fontSize: 34 }} tabIndex={-1} ref={headRef}>This link doesn't work</h1>
          <p className="muted" style={{ overflowWrap: 'anywhere' }}>
            {state.kind === 'invalid' ? state.message : "This link is missing its code. Open the newest reset email and tap the button again, or ask for a new link."}
          </p>
          <p className="small muted">{welcome ? 'Welcome links work once, for 7 days. Ask your school to send a new one, or send yourself a reset link.' : 'Reset links work once, for 30 minutes.'}</p>
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 8 }} onClick={() => setForgot(true)}>Send a new link</button>
          <Link to="/login" className="btn btn-ghost btn-block">Back to sign in</Link>
        </div>
      )}

      <ForgotPasswordDialog open={forgot} onClose={closeForgot} />
    </AuthLayout>
  );
}
