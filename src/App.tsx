import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import Landing from './pages/Landing';

const Capture = lazy(() => import('./pages/Capture'));
const Intelligence = lazy(() => import('./pages/Intelligence'));
const Evidence = lazy(() => import('./pages/Evidence'));
const System = lazy(() => import('./pages/System'));

function Fallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-ink-soft" role="status">
      <Spinner /> <span className="ml-2 text-sm">Loading…</span>
    </div>
  );
}

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-32 text-center">
      <p className="eyebrow text-forest-600">404</p>
      <h1 className="mt-3 font-display text-5xl text-forest-900">Nothing to see here</h1>
      <p className="mt-3 text-ink-soft">That page does not exist.</p>
      <Link to="/" className="btn btn-primary mt-8">Back to WILDVEIL</Link>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route path="capture" element={<Suspense fallback={<Fallback />}><Capture /></Suspense>} />
          <Route path="intelligence" element={<Suspense fallback={<Fallback />}><Intelligence /></Suspense>} />
          <Route path="evidence" element={<Suspense fallback={<Fallback />}><Evidence /></Suspense>} />
          <Route path="system" element={<Suspense fallback={<Fallback />}><System /></Suspense>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
