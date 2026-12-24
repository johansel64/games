import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Dices, RefreshCw, Sparkles } from 'lucide-react';
import type { Game } from '../../types';
import { isAvailable } from '../../lib/games';
import { ComingSoonCard, GameCard } from '../GameCard';
import { Spinner } from '../Spinner';

interface HomeCatalogProps {
  games: Game[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPlay: (game: Game) => void;
}

export function HomeCatalog({ games, loading, error, onRetry, onPlay }: HomeCatalogProps) {
  const [category, setCategory] = useState('Todos');
  const [onlyBot, setOnlyBot] = useState(false);

  const available = useMemo(() => games.filter(isAvailable), [games]);
  const comingSoon = useMemo(() => games.filter((game) => !isAvailable(game)), [games]);
  const categories = useMemo(() => {
    const unique: string[] = [];
    for (const game of available) {
      if (!unique.includes(game.category)) unique.push(game.category);
    }
    return ['Todos', ...unique];
  }, [available]);

  useEffect(() => {
    if (!categories.includes(category)) setCategory('Todos');
  }, [categories, category]);

  const filtered = useMemo(() => {
    let list = category === 'Todos' ? available : available.filter((game) => game.category === category);
    if (onlyBot) list = list.filter((game) => game.supports_bot === true);
    return list;
  }, [available, category, onlyBot]);

  const playRandom = () => {
    if (filtered.length === 0) return;
    onPlay(filtered[Math.floor(Math.random() * filtered.length)]);
  };

  return (
    <section id="juegos" className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="pill bg-coral-soft text-coral-dark">
              <Sparkles className="size-3.5" aria-hidden />
              Catálogo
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
                <span className="pill bg-sun-soft text-ink">{comingSoon.length} en camino</span>
              )}
              <button
                type="button"
                onClick={playRandom}
                disabled={filtered.length === 0}
                className="btn btn-white btn-sm"
                title="Elige un juego al azar y abre la creación de sala"
              >
                <Dices className="size-4 text-coral" aria-hidden />
                Sorpréndeme
              </button>
            </div>
          )}
        </div>

        {loading && (
          <div className="mt-8" aria-live="polite" aria-busy="true">
            <div className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-9 w-24 animate-pulse rounded-full bg-white/80" />
              ))}
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="overflow-hidden rounded-[30px] bg-white shadow-card">
                  <div className="h-44 animate-pulse bg-coral-soft/60 sm:h-48" />
                  <div className="space-y-3 p-6">
                    <div className="h-3 w-24 animate-pulse rounded-full bg-ink/10" />
                    <div className="h-7 w-2/3 animate-pulse rounded-full bg-ink/10" />
                    <div className="h-3 w-full animate-pulse rounded-full bg-ink/5" />
                    <div className="h-3 w-4/5 animate-pulse rounded-full bg-ink/5" />
                    <div className="mt-5 h-11 w-full animate-pulse rounded-full bg-ink/10" />
                  </div>
                </div>
              ))}
            </div>
            <span className="sr-only">Cargando juegos…</span>
          </div>
        )}

        {!loading && error && (
          <div className="mt-8 flex flex-col items-center gap-4 rounded-[28px] border-2 border-dashed border-coral/30 bg-coral-soft/45 px-6 py-10 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-2xl shadow-sm" aria-hidden>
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
            <div className="mt-7 flex flex-wrap items-center gap-2">
              <div
                className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 no-scrollbar"
                role="group"
                aria-label="Filtrar juegos por categoría"
              >
                {categories.map((item) => {
                  const active = item === category;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(item)}
                      className={clsx(
                        'shrink-0 rounded-full border-2 px-4 py-2 text-sm font-extrabold transition-all duration-200',
                        active
                          ? 'border-ink bg-ink text-white shadow-[0_4px_0_0_rgba(43,36,64,0.2)]'
                          : 'border-ink/10 bg-white text-muted hover:-translate-y-0.5 hover:border-ink/25 hover:text-ink',
                      )}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-pressed={onlyBot}
                onClick={() => setOnlyBot((value) => !value)}
                title="Mostrar solo juegos con modo contra la IA"
                className={clsx(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-4 py-2 text-sm font-extrabold transition-all duration-200',
                  onlyBot
                    ? 'border-mint bg-mint-soft text-mint-dark shadow-[0_4px_0_0_#A6E9DA]'
                    : 'border-ink/10 bg-white text-muted hover:-translate-y-0.5 hover:border-mint/50 hover:text-mint-dark',
                )}
              >
                <Sparkles className="size-4" aria-hidden />
                Con IA
                <span className={clsx('rounded-full px-1.5 py-0.5 text-[10px] leading-none', onlyBot ? 'bg-white/75' : 'bg-mint-soft text-mint-dark')}>
                  {available.filter((game) => game.supports_bot === true).length}
                </span>
              </button>
            </div>

            {filtered.length > 0 ? (
              <div
                key={`${category}-${onlyBot ? 'bot' : 'all'}`}
                className="animate-fade-in mt-6 grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3"
              >
                {filtered.map((game) => (
                  <GameCard key={game.slug} game={game} onPlay={onPlay} />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-3xl border-2 border-dashed border-ink/10 bg-white/70 p-10 text-center">
                <p className="font-display text-xl font-bold">
                  {onlyBot ? 'No hay juegos con IA en esta categoría.' : 'No hay juegos en esta categoría.'}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {onlyBot
                    ? 'Prueba con otra categoría o quita el filtro “Con IA”.'
                    : 'Prueba con otra categoría o mira todos los juegos.'}
                </p>
                {(onlyBot || category !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('Todos');
                      setOnlyBot(false);
                    }}
                    className="btn btn-white btn-sm mt-4"
                  >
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
              <div className="mt-6 flex items-center justify-center gap-2 rounded-3xl bg-white/70 p-8 text-sm font-bold text-muted">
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
