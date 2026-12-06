import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { Spinner } from '@/components/ui';
import { HomePage } from '@/pages/HomePage';

const RoomPage = lazy(() =>
  import('@/pages/RoomPage').then((module) => ({ default: module.RoomPage })),
);

function RouteFallback() {
  return (
    <div className="app-bg grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <Logo />
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <Spinner className="h-3.5 w-3.5" />
          Unfolding the map…
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
