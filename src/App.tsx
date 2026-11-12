import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { Spinner } from '@/components/ui';
import { homePath } from '@/shell/nav';
import Login from '@/pages/Login';

const AppShell = lazy(() => import('@/shell/AppShell'));
const Guest = lazy(() => import('@/pages/Guest'));
const PaymentReturn = lazy(() => import('@/features/billing/PaymentReturn'));

export default function App() {
  const { user, ready } = useAuth();
  if (!ready && user) return <Spinner />;
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Navigate to={user ? homePath(user.activeRole) : '/login'} replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Login signUp />} />
        <Route path="/browse" element={<Guest />} />
        <Route path="/payment/return" element={<PaymentReturn />} />
        <Route path="/app/*" element={<AppShell />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
