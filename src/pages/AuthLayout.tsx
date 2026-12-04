import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/BrandMark';

/** Split layout for the public account pages (sign in, reset password): brand panel on wide screens, the form on the right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-art">
        <Link to="/" className="row auth-art-brand" aria-label="Back to Vela Muse home">
          <img src="/emblem-sm.png" alt="" decoding="async" style={{ width: 44, height: 44, background: '#F7F3ED', borderRadius: 12, padding: 4 }} />
          <span style={{ font: '600 18px var(--display)', letterSpacing: '.2em' }}>VELA MUSE</span>
        </Link>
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
          {/* Shown on phones only; wide screens have the brand on the left panel. */}
          <Link to="/" className="row auth-brand" style={{ marginBottom: 18, color: 'inherit', textDecoration: 'none' }} aria-label="Back to Vela Muse home">
            <BrandMark size={40} />
            <span style={{ font: '600 17px var(--display)', letterSpacing: '.18em' }}>VELA MUSE</span>
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
