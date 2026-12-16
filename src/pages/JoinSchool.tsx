import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Eye, EyeOff, KeyRound } from 'lucide-react';
import { api, errorText, serverUrl } from '@/lib/api';
import { COUNTRY_CODES, phoneExample } from '@/features/admin/shared';
import { Banner, Field, Spinner } from '@/components/ui';
import { AuthLayout } from './AuthLayout';

interface Page {
  schoolName: string;
  imageUrl: string | null;
  open: boolean;
  requireApproval: boolean;
  programmeWord: string;
  emailReady: boolean;
  codeMinutes: number;
}

type Step = 'email' | 'details' | 'done';

/** /join/:token: a school's registration link (from its QR code). Email first, proven with a code, then name and password. */
export default function JoinSchool() {
  const { token = '' } = useParams();
  const [page, setPage] = useState<Page | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneCode, setPhoneCode] = useState('+1');
  const [phone, setPhone] = useState('');
  const [programme, setProgramme] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: 'ACTIVE' | 'PENDING'; message: string } | null>(null);

  useEffect(() => {
    api.get<Page>(`/public/join/${encodeURIComponent(token)}`, { auth: false })
      .then(setPage)
      .catch((e) => setLoadError(errorText(e)));
  }, [token]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const r = await api.post<{ message: string }>(`/public/join/${encodeURIComponent(token)}/code`, { email: email.trim() }, { auth: false });
      setNote(r.message);
      setStep('details');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function signUp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (code.replace(/\D/g, '').length !== 6) return setError('Enter the 6-digit code from the email.');
    if (fullName.trim().length < 2) return setError('Enter your full name.');
    if (password.length < 6) return setError('Choose a password of at least 6 characters.');
    setBusy(true);
    try {
      const r = await api.post<{ status: 'ACTIVE' | 'PENDING'; message: string }>(`/public/join/${encodeURIComponent(token)}`, {
        email: email.trim(), code, fullName: fullName.trim(), countryCode: phone.trim() ? phoneCode : null,
        phone: phone.trim() || null, password, programme: programme.trim() || null,
      }, { auth: false });
      setPassword('');
      setResult(r);
      setStep('done');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <AuthLayout>
        <div className="stack" style={{ justifyItems: 'start' }}>
          <span className="auth-state warn" aria-hidden="true"><KeyRound size={28} /></span>
          <h1 style={{ fontSize: 34 }}>This link doesn't work</h1>
          <p className="muted">{loadError} Ask your school for its current registration link.</p>
          <Link to="/login" className="btn btn-ghost btn-block">Go to sign in</Link>
        </div>
      </AuthLayout>
    );
  }
  if (!page) return <AuthLayout><Spinner /></AuthLayout>;

  const head = (
    <div className="row" style={{ gap: 14, marginBottom: 6 }}>
      {page.imageUrl && <img src={serverUrl(page.imageUrl)} alt="" width={52} height={52} style={{ borderRadius: 12, objectFit: 'cover' }} />}
      <div>
        <p className="eyebrow">Student sign-up</p>
        <h1 style={{ fontSize: 30 }}>{page.schoolName}</h1>
      </div>
    </div>
  );

  if (!page.open || !page.emailReady) {
    return (
      <AuthLayout>
        {head}
        <Banner tone="warn">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{!page.open ? "This school isn't taking sign-ups right now. Ask the school to add you." : "This school can't send sign-up codes by email yet. Ask the school to add you."}</span>
        </Banner>
        <p className="small muted" style={{ marginTop: 16 }}>Already a student? <Link to="/login">Sign in</Link></p>
      </AuthLayout>
    );
  }

  if (step === 'done' && result) {
    const active = result.status === 'ACTIVE';
    return (
      <AuthLayout>
        <div className="stack" style={{ justifyItems: 'start' }}>
          <span className={`auth-state ${active ? 'ok' : 'warn'}`} aria-hidden="true">{active ? <CheckCircle2 size={30} /> : <Clock size={28} />}</span>
          <h1 style={{ fontSize: 34 }}>{active ? "You're in" : 'Thanks for signing up'}</h1>
          <p className="muted" style={{ overflowWrap: 'anywhere' }}>{result.message}</p>
          {active
            ? <Link to="/login" className="btn btn-primary btn-block">Sign in</Link>
            : <p className="small muted">You can close this page.</p>}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      {head}
      <p className="muted" style={{ margin: '4px 0 18px' }}>
        {step === 'email'
          ? `Sign up as a student. First we email you a code to confirm your address.${page.requireApproval ? ' The school approves each sign-up.' : ''}`
          : note}
      </p>
      {error && (
        <Banner tone="danger">
          <AlertCircle size={18} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />
          <span style={{ overflowWrap: 'anywhere' }}>{error}</span>
        </Banner>
      )}
      {step === 'email' ? (
        <form className="stack" onSubmit={sendCode} noValidate style={{ marginTop: error ? 12 : 0 }}>
          <Field label="Email" htmlFor="jn-email" hint="You'll sign in with this email.">
            <input id="jn-email" className="input" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
          <p className="center small muted">Already a student? <Link to="/login">Sign in</Link></p>
        </form>
      ) : (
        <form className="stack" onSubmit={signUp} noValidate style={{ marginTop: error ? 12 : 0 }}>
          <Field label="6-digit code" htmlFor="jn-code" hint="Check your inbox, and spam if it isn't there.">
            <input id="jn-code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label="Full name" htmlFor="jn-name">
            <input id="jn-name" className="input" autoComplete="name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Mobile number (optional)" htmlFor="jn-phone">
            <div className="phone-with-code">
              <select className="select" aria-label="Country code" value={phoneCode} onChange={(e) => setPhoneCode(e.target.value)}>
                {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <input id="jn-phone" className="input" type="tel" autoComplete="tel-national" placeholder={phoneExample(phoneCode)} value={phone}
                onChange={(e) => setPhone(e.target.value)} />
            </div>
          </Field>
          <Field label={`${page.programmeWord} (optional)`} htmlFor="jn-prog" hint="What you're enrolling in, e.g. Cosmetology.">
            <input id="jn-prog" className="input" maxLength={80} value={programme} onChange={(e) => setProgramme(e.target.value)} />
          </Field>
          <Field label="Choose a password" htmlFor="jn-pw" hint="At least 6 characters.">
            <div style={{ position: 'relative' }}>
              <input id="jn-pw" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={password}
                onChange={(e) => setPassword(e.target.value)} style={{ paddingRight: 52 }} />
              <button type="button" className="btn btn-text btn-sm" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}
                style={{ position: 'absolute', right: 6, top: 6 }}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing up…' : 'Sign up'}</button>
          <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={() => { setCode(''); sendCode(); }}>Send a new code</button>
          <button type="button" className="btn btn-text btn-sm" onClick={() => { setStep('email'); setCode(''); setError(null); }}>Use another email</button>
        </form>
      )}
    </AuthLayout>
  );
}
