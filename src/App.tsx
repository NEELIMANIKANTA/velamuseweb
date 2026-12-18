import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Spinner } from '@/components/ui';
import { homePath } from '@/shell/nav';
import Login from '@/pages/Login';

const AppShell = lazy(() => import('@/shell/AppShell'));
const Guest = lazy(() => import('@/pages/Guest'));
const PaymentReturn = lazy(() => import('@/features/billing/PaymentReturn'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const PublicSummary = lazy(() => import('@/features/consultation/Summary').then((m) => ({ default: m.PublicSummary })));
const PublicPortfolio = lazy(() => import('@/features/growth/portfolio').then((m) => ({ default: m.PublicPortfolio })));
const Unsubscribe = lazy(() => import('@/features/marketing/Unsubscribe'));
const JoinSchool = lazy(() => import('@/pages/JoinSchool'));
const SchoolInvite = lazy(() => import('@/pages/SchoolInvite'));

export default function App() {
  const { user, ready } = useAuth();
  if (!ready && user) return <Spinner />;
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={user ? <Navigate to={homePath(user.activeRole)} replace /> : <Guest />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Login signUp />} />
        <Route path="/browse" element={<Navigate to="/" replace />} />
        <Route path="/payment/return" element={<PaymentReturn />} />
        {/* Public, and open to signed-in people too (the emailed link may be opened in a signed-in browser). */}
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* The client's consultation summary from an emailed or texted link (the token is the key). */}
        <Route path="/s/:token" element={<PublicSummary />} />
        {/* A student's or stylist's shared portfolio (the token is the key; turned off or renewed by its owner). */}
        <Route path="/p/:token" element={<PublicPortfolio />} />
        {/* Unsubscribe from a business's offers, from the link at the bottom of a marketing email (the token is the key). */}
        <Route path="/u/:token" element={<Unsubscribe />} />
        {/* A school's student registration link (from its QR code); the token is the key and the school can turn it off. */}
        <Route path="/join/:token" element={<JoinSchool />} />
        {/* An invite to join another school with the same sign-in, from the invite email (the token is the key). */}
        <Route path="/school-invite/:token" element={<SchoolInvite />} />
        <Route path="/app/*" element={<AppShell />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
