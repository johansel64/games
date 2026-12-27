import { ArrowRight, Clock3, Gamepad2 } from 'lucide-react';
import type { Game } from '../../types';
import { getGameTheme } from '../../lib/games';
import { GameArt } from '../GameArt';

interface HomeRecentProps {
  games: Game[];
  onPlay: (game: Game) => void;
}

export function HomeRecent({ games, onPlay }: HomeRecentProps) {
  return (
    <section id="recientes" className="scroll-mt-20 pb-6 pt-2 sm:pb-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="pill bg-sky-soft text-sky-dark">
              <Clock3 className="size-3.5" aria-hidden />
              En este dispositivo
            </span>
            <h2 className="mt-2.5 text-2xl font-bold leading-tight text-ink sm:text-[32px]">Tus juegos recientes</h2>
            <p className="mt-1.5 max-w-2xl text-[15px] font-semibold text-muted">
              Accesos rápidos a los juegos que creaste o jugaste desde este navegador.
            </p>
          </div>
        </div>

        {games.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-[26px] border-2 border-dashed border-white/10 bg-surface/45 px-5 py-7 text-center sm:flex-row sm:text-left">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-grape-soft text-grape-dark">
              <Gamepad2 className="size-6" aria-hidden />
            </span>
            <div className="flex-1">
              <p className="font-display text-lg font-bold text-ink">Todavía no tienes juegos recientes</p>
              <p className="mt-0.5 text-sm font-semibold text-muted">
                Cuando crees una sala o entres a una partida, aparecerán aquí para volver en un toque.
              </p>
            </div>
            <a href="#juegos" className="btn btn-white btn-sm shrink-0">
              Ver catálogo
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {games.map((game) => {
              const theme = getGameTheme(game.theme);
              return (
                <button
                  key={game.slug}
                  type="button"
                  onClick={() => onPlay(game)}
                  aria-label={`Volver a jugar ${game.name}`}
                  className="group flex items-center gap-3 rounded-[24px] border border-white/[0.07] bg-surface p-3 text-left shadow-card transition hover:-translate-y-1 hover:border-grape/40"
                >
                  <span className="relative h-16 w-24 shrink-0 overflow-hidden rounded-2xl">
                    <GameArt slug={game.slug} theme={game.theme} compact />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-base font-bold leading-tight text-ink">{game.name}</span>
                    <span className={`mt-0.5 block truncate text-[11px] font-extrabold uppercase tracking-wide ${theme.text}`}>
                      {game.category}
                    </span>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-muted group-hover:text-ink">
                      Volver a jugar
                      <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
