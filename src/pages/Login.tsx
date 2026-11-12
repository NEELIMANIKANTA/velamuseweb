import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, Store } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { errorText } from '@/lib/api';
import { LEGAL } from '@/lib/legal';
import { COUNTRY_CODES, phoneExample } from '@/features/admin/shared';
import { useFeatures } from '@/lib/features';
import { homePath } from '@/shell/nav';
import { BrandMark } from '@/components/BrandMark';
import { Banner, Field, Modal } from '@/components/ui';

const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/** Sign in or create a client account (all roles sign in here). */
export default function Login({ signUp: startSignUp = false }: { signUp?: boolean }) {
  const { user, login, register, googleLogin } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [signUp, setSignUp] = useState(startSignUp);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCode, setPhoneCode] = useState('+1');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);

  if (user) return <Navigate to={(loc.state as { from?: string } | null)?.from ?? homePath(user.activeRole)} replace />;

  const done = (role: Parameters<typeof homePath>[0]) => navigate(homePath(role), { replace: true });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (signUp) {
      if (!fullName.trim()) return setError('Enter your full name.');
      if (password.length < 6) return setError('Use at least 6 characters for your password.');
      if (!agree) return setError('Please agree to the Terms of Service and Privacy Policy.');
    }
    setBusy(true);
    try {
      const u = signUp ? await register({ fullName, email, password, phone, countryCode: phoneCode }) : await login(email, password, remember);
      done(u.activeRole);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-art" aria-hidden="true">
        <div className="row">
          <img src="/emblem.png" alt="" style={{ width: 44, height: 44, background: '#F7F3ED', borderRadius: 12, padding: 4 }} />
          <span style={{ font: '600 18px var(--display)', letterSpacing: '.2em' }}>VELA MUSE</span>
        </div>
        <div className="stack-lg">
          <h1>
            Every visit, <em>remembered</em>.
          </h1>
          <p>Book visits, run guided consultations with AI analysis, sign service plans and train your team, all in one place.</p>
        </div>
        <p className="small">Clients · Stylists · Students · Salon managers · Admins</p>
      </aside>

      <main className="auth-form">
        <div className="auth-card">
          <div className="row" style={{ marginBottom: 22 }}>
            <BrandMark size={40} />
            <span style={{ font: '600 17px var(--display)', letterSpacing: '.18em' }}>VELA MUSE</span>
          </div>
          <h1 style={{ fontSize: 34 }}>{signUp ? 'Create your account' : 'Sign in'}</h1>
          <p className="muted" style={{ margin: '6px 0 22px' }}>
            {signUp ? 'Free for clients. Book visits and keep your hair history.' : 'Welcome back. Your role decides what you see.'}
          </p>

          <form className="stack" onSubmit={submit} noValidate>
            {error && <Banner tone="danger">{error}</Banner>}
            {signUp && (
              <Field label="Full name" htmlFor="name">
                <input id="name" className="input" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </Field>
            )}
            <Field label="Email" htmlFor="email">
              <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            {signUp && (
              <Field label="Mobile number (optional)" htmlFor="phone">
                <div className="phone-with-code">
                  <select className="select" aria-label="Country code" value={phoneCode} onChange={(e) => setPhoneCode(e.target.value)}>
                    {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                  </select>
                  <input id="phone" className="input" type="tel" autoComplete="tel-national" placeholder={phoneExample(phoneCode)} value={phone}
                    onChange={(e) => setPhone(e.target.value)} />
                </div>
              </Field>
            )}
            <Field label="Password" htmlFor="password">
              <div style={{ position: 'relative' }}>
                <input
                  id="password"
                  className="input"
                  type={show ? 'text' : 'password'}
                  autoComplete={signUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ paddingRight: 52 }}
                />
                <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}
                  style={{ position: 'absolute', right: 2, top: 1, border: 0, background: 'transparent' }}>
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </Field>
            {!signUp ? (
              <div className="row between">
                <label className="check small">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me
                </label>
                <button type="button" className="btn btn-text btn-sm" onClick={() => setForgot(true)}>
                  Forgot password?
                </button>
              </div>
            ) : (
              <label className="check small">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  I agree to the <a href={LEGAL.terms} target="_blank" rel="noreferrer">Terms of Service</a> and{' '}
                  <a href={LEGAL.privacy} target="_blank" rel="noreferrer">Privacy Policy</a>.
                </span>
              </label>
            )}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Please wait…' : signUp ? 'Create account' : 'Sign in'}
            </button>
          </form>

          {GOOGLE_ID && (
            <>
              <div className="row" style={{ margin: '18px 0' }}>
                <hr className="sep grow" style={{ margin: 0 }} />
                <span className="tiny soft bold">OR</span>
                <hr className="sep grow" style={{ margin: 0 }} />
              </div>
              <div className="row center">
                <GoogleLogin
                  text={signUp ? 'signup_with' : 'signin_with'}
                  shape="pill"
                  width="320"
                  onSuccess={async (c) => {
                    if (!c.credential) return;
                    setBusy(true);
                    setError(null);
                    try {
                      done((await googleLogin(c.credential, remember)).activeRole);
                    } catch (err) {
                      setError(errorText(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  onError={() => setError('Google sign-in did not finish. Please try again.')}
                />
              </div>
            </>
          )}

          <p className="center small muted" style={{ marginTop: 20 }}>
            {signUp ? 'Already have an account? ' : 'New client? '}
            <button type="button" className="btn btn-text btn-sm" onClick={() => { setSignUp((s) => !s); setError(null); }}>
              {signUp ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <BrowseLink />
          <p className="row center small" style={{ marginTop: 18, gap: 4 }}>
            <a className="btn btn-text btn-sm" href={LEGAL.privacy} target="_blank" rel="noreferrer">Privacy</a>
            <a className="btn btn-text btn-sm" href={LEGAL.terms} target="_blank" rel="noreferrer">Terms</a>
            <a className="btn btn-text btn-sm" href={LEGAL.support} target="_blank" rel="noreferrer">Help</a>
          </p>
        </div>
      </main>

      <Modal open={forgot} onClose={() => setForgot(false)} title="Forgot your password?"
        actions={<button className="btn btn-primary" onClick={() => setForgot(false)}>OK</button>}>
        <p className="muted">
          Salon staff and students: ask your salon manager to reset it. Clients: visit <a href={LEGAL.support} target="_blank" rel="noreferrer">Help &amp; support</a> and
          we'll help you get back in.
        </p>
      </Modal>
    </div>
  );
}

/** "Browse without signing in", hidden when the admin turned studio discovery off. */
function BrowseLink() {
  const features = useFeatures();
  if (!features.studioDiscovery) return null;
  return (
    <Link to="/browse" className="btn btn-ghost btn-block" style={{ marginTop: 8 }}>
      <Store size={18} /> Browse salons and services without signing in
    </Link>
  );
}
