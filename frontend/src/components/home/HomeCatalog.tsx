import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Dices, Layers3, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import type { Game } from '../../types';
import { isAvailable } from '../../lib/games';
import { isRoomGame, searchGames } from '../../lib/gameModules';
import { ComingSoonCard, GameCard } from '../GameCard';
import { CategoryArt, categoryPalette } from '../CategoryArt';
import { Spinner } from '../Spinner';

interface HomeCatalogProps {
  games: Game[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPlay: (game: Game) => void;
}

const CATEGORY_ORDER = [
  'Familiares',
  'Arcade',
  'Mundo 3D',
  'Trivia y conocimiento',
  'Palabras',
  'Estrategia',
  'Competitivos',
  'Fiesta y reuniones',
];

export function HomeCatalog({ games, loading, error, onRetry, onPlay }: HomeCatalogProps) {
  const [category, setCategory] = useState('Todos');
  const [onlyBot, setOnlyBot] = useState(false);
  const [query, setQuery] = useState('');

  const available = useMemo(() => games.filter(isAvailable), [games]);
  const comingSoon = useMemo(() => games.filter((game) => !isAvailable(game)), [games]);
  const categories = useMemo(() => {
    const present = new Set(available.map((game) => game.category));
    const ordered = CATEGORY_ORDER.filter((item) => present.has(item));
    for (const category of present) {
      if (!ordered.includes(category)) ordered.push(category);
    }
    return ['Todos', ...ordered];
  }, [available]);

  useEffect(() => {
    if (!categories.includes(category)) setCategory('Todos');
  }, [categories, category]);

  const searched = useMemo(() => searchGames(available, query), [available, query]);

  const filtered = useMemo(() => {
    let list = category === 'Todos' ? searched : searched.filter((game) => game.category === category);
    if (onlyBot) list = list.filter((game) => game.supports_bot === true);
    return list;
  }, [searched, category, onlyBot]);

  const randomPool = useMemo(() => filtered.filter(isRoomGame), [filtered]);
  const hasActiveFilters = query.trim() !== '' || onlyBot || category !== 'Todos';

  const clearFilters = () => {
    setQuery('');
    setOnlyBot(false);
    setCategory('Todos');
  };

  const playRandom = () => {
    if (randomPool.length === 0) return;
    onPlay(randomPool[Math.floor(Math.random() * randomPool.length)]);
  };

  return (
    <section id="juegos" className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="pill bg-grape-soft text-grape-dark">
              <Sparkles className="size-3.5" aria-hidden />
              Catálogo de juegos
            </span>
            <h2 className="text-balance mt-3 text-3xl font-bold leading-tight text-ink sm:text-[42px]">
              Elige tu próximo juego
            </h2>
            <p className="mt-3 text-base font-semibold leading-relaxed text-muted sm:text-lg">
              Partidas cortas, reglas claras y mucha complicidad. Todos se juegan desde el navegador, sin descargar
              nada.
            </p>
          </div>
          {!loading && !error && available.length > 0 && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm font-extrabold text-muted">
              <span className="pill bg-mint-soft text-mint-dark">{available.length} listos para jugar</span>
              {comingSoon.length > 0 && (
                <span className="pill bg-sun-soft text-sun-dark">{comingSoon.length} en camino</span>
              )}
              <button
                type="button"
                onClick={playRandom}
                disabled={randomPool.length === 0}
                className="btn btn-white btn-sm"
                title="Elige un juego de sala al azar y abre la creación de sala"
              >
                <Dices className="size-4 text-grape-dark" aria-hidden />
                Sorpréndeme
              </button>
            </div>
          )}
        </div>

        {loading && (
          <div className="mt-8" aria-live="polite" aria-busy="true">
            <div className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-9 w-24 animate-pulse rounded-full bg-white/[0.06]" />
              ))}
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="overflow-hidden rounded-[30px] border border-white/[0.06] bg-surface shadow-card">
                  <div className="h-44 animate-pulse bg-white/[0.05] sm:h-48" />
                  <div className="space-y-3 p-6">
                    <div className="h-3 w-24 animate-pulse rounded-full bg-white/10" />
                    <div className="h-7 w-2/3 animate-pulse rounded-full bg-white/10" />
                    <div className="h-3 w-full animate-pulse rounded-full bg-white/[0.06]" />
                    <div className="h-3 w-4/5 animate-pulse rounded-full bg-white/[0.06]" />
                    <div className="mt-5 h-11 w-full animate-pulse rounded-full bg-white/10" />
                  </div>
                </div>
              ))}
            </div>
            <span className="sr-only">Cargando juegos…</span>
          </div>
        )}

        {!loading && error && (
          <div className="mt-8 flex flex-col items-center gap-4 rounded-[28px] border-2 border-dashed border-coral/30 bg-coral-soft/40 px-6 py-10 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-white/[0.06] text-2xl" aria-hidden>
              🙈
            </span>
            <div>
              <p className="font-display text-xl font-bold text-ink">No pudimos cargar los juegos</p>
              <p className="mt-1 text-sm font-semibold text-muted">{error}</p>
            </div>
            <button type="button" onClick={onRetry} className="btn btn-white btn-md">
              <RefreshCw className="size-4" aria-hidden />
              Reintentar
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            <div className="mt-7 space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <label className="relative block w-full flex-1">
                  <span className="sr-only">Buscar juegos</span>
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-muted"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar juegos, categorías o retos…"
                    aria-label="Buscar juegos"
                    className="input-field !pl-11 !pr-11"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-white/[0.07] hover:text-ink"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  )}
                </label>
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  {query.trim() && (
                    <span className="text-xs font-extrabold text-muted" aria-live="polite">
                      {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-pressed={onlyBot}
                    onClick={() => setOnlyBot((value) => !value)}
                    title="Mostrar solo juegos con modo contra la IA"
                    className={clsx(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-4 py-2 text-sm font-extrabold transition-all duration-200',
                      onlyBot
                        ? 'border-sky/60 bg-sky-soft text-sky-dark shadow-[0_4px_0_0_rgba(34,211,238,0.25)]'
                        : 'border-white/10 bg-surface text-muted hover:-translate-y-0.5 hover:border-sky/40 hover:text-sky-dark',
                    )}
                  >
                    <Sparkles className="size-4" aria-hidden />
                    Con IA
                    <span className={clsx('rounded-full px-1.5 py-0.5 text-[10px] leading-none', onlyBot ? 'bg-white/10' : 'bg-sky-soft text-sky-dark')}>
                      {available.filter((game) => game.supports_bot === true).length}
                    </span>
                  </button>
                </div>
              </div>
              <div
                className="flex min-w-0 gap-2 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0 lg:grid-cols-5 xl:grid-cols-9"
                role="group"
                aria-label="Filtrar juegos por categoría"
              >
                {categories.map((item) => {
                  const active = item === category;
                  const count = item === 'Todos' ? available.length : available.filter((game) => game.category === item).length;
                  const palette = categoryPalette(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${item}, ${count} ${count === 1 ? 'juego' : 'juegos'}`}
                      onClick={() => setCategory(item)}
                      className={clsx(
                        'group relative flex h-[104px] w-[132px] shrink-0 flex-col justify-between overflow-hidden rounded-[22px] border-2 bg-gradient-to-br p-2.5 text-left transition-all duration-200 sm:w-auto sm:min-w-0',
                        palette.bg,
                        active
                          ? 'border-grape shadow-[0_5px_0_0_#4c1d95] sm:-translate-y-0.5'
                          : 'border-white/[0.07] hover:-translate-y-0.5 hover:border-grape/45',
                      )}
                    >
                      <CategoryArt
                        category={item}
                        className="pointer-events-none absolute -right-3 -top-1 h-[88px] w-[118px] opacity-95 transition-transform duration-300 group-hover:scale-105"
                      />
                      <span
                        className={clsx(
                          'relative z-10 inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[9px] font-extrabold leading-none backdrop-blur-sm',
                          active ? 'bg-grape text-white' : 'bg-black/35 text-white/85',
                        )}
                      >
                        {count} {count === 1 ? 'juego' : 'juegos'}
                      </span>
                      <span className="relative z-10 max-w-[96px] text-[12px] font-extrabold leading-[1.12] text-white drop-shadow-sm">
                        {item}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filtered.length > 0 ? (
              <div
                key={`${category}-${onlyBot ? 'bot' : 'all'}-${query.trim().toLowerCase()}`}
                className="animate-fade-in mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {filtered.map((game) => (
                  <GameCard key={game.slug} game={game} onPlay={onPlay} />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-3xl border-2 border-dashed border-white/10 bg-surface/60 p-10 text-center">
                <Layers3 className="mx-auto size-8 text-muted/60" aria-hidden />
                <p className="mt-3 font-display text-xl font-bold text-ink">
                  {query.trim()
                    ? `No encontramos juegos para «${query.trim()}».`
                    : onlyBot
                      ? 'No hay juegos con IA en esta categoría.'
                      : 'No hay juegos en esta categoría.'}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {query.trim()
                    ? 'Prueba con otras palabras, categoría o quita el filtro “Con IA”.'
                    : onlyBot
                      ? 'Prueba con otra categoría o quita el filtro “Con IA”.'
                      : 'Prueba con otra categoría o mira todos los juegos.'}
                </p>
                {hasActiveFilters && (
                  <button type="button" onClick={clearFilters} className="btn btn-white btn-sm mt-4">
                    Ver todos los juegos
                  </button>
                )}
              </div>
            )}

            {comingSoon.length > 0 && (
              <div className="mt-14 sm:mt-16">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <span className="pill bg-grape-soft text-grape-dark">
                      <Sparkles className="size-3.5" aria-hidden />
                      Muy pronto
                    </span>
                    <h3 className="mt-2.5 text-2xl font-bold text-ink sm:text-3xl">Lo que viene en camino</h3>
                    <p className="mt-1.5 max-w-2xl text-[15px] font-semibold text-muted">
                      Estamos puliendo estos juegos para que lleguen con la misma calidad que los demás.
                    </p>
                  </div>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {comingSoon.map((game) => (
                    <ComingSoonCard key={game.slug} game={game} />
                  ))}
                </div>
              </div>
            )}

            {games.length === 0 && (
              <div className="mt-6 flex items-center justify-center gap-2 rounded-3xl bg-surface/70 p-8 text-sm font-bold text-muted">
                <Spinner className="size-4" />
                El catálogo está vacío por ahora.
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
