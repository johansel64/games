import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Home } from 'lucide-react';
import { Logo } from './components/Logo';
import { SoundToggle } from './components/SoundToggle';

const HomePage = lazy(() => import('./pages/HomePage').then(({ HomePage }) => ({ default: HomePage })));
const JoinPage = lazy(() => import('./pages/JoinPage').then(({ JoinPage }) => ({ default: JoinPage })));
const RoomPage = lazy(() => import('./pages/RoomPage').then(({ RoomPage }) => ({ default: RoomPage })));
const BingoTvPage = lazy(() => import('./pages/BingoTvPage').then(({ BingoTvPage }) => ({ default: BingoTvPage })));
const InstantGamePage = lazy(() =>
  import('./pages/InstantGamePage').then(({ InstantGamePage }) => ({ default: InstantGamePage })),
);
const ChallengePage = lazy(() =>
  import('./pages/ChallengePage').then(({ ChallengePage }) => ({ default: ChallengePage })),
);

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense
        fallback={
          <main className="flex min-h-[50dvh] items-center justify-center px-4" role="status">
            <div className="card px-5 py-4 text-sm font-bold text-muted">Cargando página…</div>
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/unirse" element={<JoinPage />} />
          <Route path="/unirse/:code" element={<JoinPage />} />
          <Route path="/sala/:code" element={<RoomPage />} />
          <Route path="/jugar/:slug" element={<InstantGamePage />} />
          <Route path="/reto/:code" element={<ChallengePage />} />
          <Route path="/tv/:code" element={<BingoTvPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}

function NotFoundPage() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-cream">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -left-24 top-16 size-72 rounded-full bg-coral-soft/70 blur-3xl" />
        <div className="absolute -right-24 bottom-0 size-80 rounded-full bg-sun-soft/80 blur-3xl" />
      </div>
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
        <SoundToggle />
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-16">
        <div className="card w-full max-w-md p-7 text-center sm:p-9">
          <span className="mx-auto grid size-20 place-items-center rounded-[26px] bg-grape-soft text-4xl" aria-hidden>
            🧩
          </span>
          <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">Error 404</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight text-ink">Esta página se perdió</h1>
          <p className="mt-2 text-[15px] font-semibold leading-relaxed text-muted">
            La dirección no existe o cambió de lugar. Vuelve al inicio para elegir un juego y crear una sala.
          </p>
          <Link to="/" className="btn btn-primary btn-lg mt-6 w-full">
            <Home className="size-5" aria-hidden />
            Volver al inicio
          </Link>
        </div>
      </main>
    </div>
  );
}
