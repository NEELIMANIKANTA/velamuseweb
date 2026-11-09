import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Spinner, Empty } from '@/components/ui';
import type { FeatureRoute } from '@/features/routes';
import { loadFeatureRoutes } from './pages';

let cache: FeatureRoute[] | null = null;

/** Detail pages and flows the features add (e.g. /app/book, /app/consult/:id). */
export function FeatureRouter() {
  const [routes, setRoutes] = useState<FeatureRoute[] | null>(cache);
  useEffect(() => {
    if (cache) return;
    loadFeatureRoutes().then((r) => {
      cache = r;
      setRoutes(r);
    });
  }, []);
  if (!routes) return <Spinner />;
  return (
    <Routes>
      {routes.map((r) => (
        <Route key={r.path} path={r.path} element={<r.Component />} />
      ))}
      <Route path="*" element={<Empty title="Page not found" message="That page doesn't exist or isn't available for your role." />} />
    </Routes>
  );
}
