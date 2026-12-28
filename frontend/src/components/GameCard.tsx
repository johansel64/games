import clsx from 'clsx';
import { ArrowRight, Clock, Keyboard, Smartphone, Sparkles, Users } from 'lucide-react';
import type { Game } from '../types';
import { getGameIcon, getGameTheme, playersLabel } from '../lib/games';
import { engineLabel, getGameModule, isInstantGame } from '../lib/gameModules';
import { GameArt } from './GameArt';

interface GameCardProps {
  game: Game;
  onPlay: (game: Game) => void;
}

export function GameCard({ game, onPlay }: GameCardProps) {
  const theme = getGameTheme(game.theme);
  const Icon = getGameIcon(game.icon);
  const meta = getGameModule(game);
  const dimmed = game.status !== 'available';
  const instant = isInstantGame(game);

  return (
    <article
      className={clsx(
        'group relative flex flex-col overflow-hidden rounded-[30px] border border-white/[0.07] bg-surface shadow-card transition-all duration-300',
        !dimmed && 'hover:-translate-y-1.5 hover:border-grape/40 hover:shadow-[0_28px_60px_-26px_rgba(0,0,0,0.9)]',
        dimmed && 'opacity-90',
      )}
      data-game-slug={game.slug}
    >
      <div className="relative h-44 overflow-hidden sm:h-48">
        <GameArt slug={game.slug} theme={game.theme} />
        <span className={clsx('pill absolute left-4 top-4 shadow-sm backdrop-blur-sm', theme.chip)}>
          <Icon className="size-3.5" aria-hidden />
          {game.category}
        </span>
        {dimmed ? (
          <span className="pill absolute right-4 top-4 bg-ink/85 text-white shadow-sm">
            <Clock className="size-3.5" aria-hidden />
            Próximamente
          </span>
        ) : (
          <span className="pill absolute right-4 top-4 border border-white/15 bg-[#0d1120]/85 text-[10px] text-sky shadow-sm backdrop-blur-sm">
            {instant ? <Sparkles className="size-3.5" aria-hidden /> : <Users className="size-3" aria-hidden />}
            {engineLabel(meta)}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-1">
            <Users className="size-3.5" aria-hidden />
            {playersLabel(game.min_players, game.max_players)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-1 text-sky">
            {game.supports_bot ? 'Individual + IA' : instant ? 'Solo · sin sala' : 'Multijugador'}
          </span>
          {game.supports_bot && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-soft px-2.5 py-1 text-[10px] text-sky-dark">
              <Sparkles className="size-3" aria-hidden />
              Con IA
            </span>
          )}
        </div>
        <h3 className="text-[26px] font-bold leading-[1.08] text-ink">{game.name}</h3>
        <p className="mt-2.5 flex-1 text-[15px] font-semibold leading-relaxed text-muted">{game.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-extrabold uppercase tracking-wide text-muted/80">
          {meta.controls.includes('touch') && (
            <span className="inline-flex items-center gap-1">
              <Smartphone className="size-3.5" aria-hidden />
              Táctil
            </span>
          )}
          {meta.controls.includes('keyboard') && (
            <span className="inline-flex items-center gap-1">
              <Keyboard className="size-3.5" aria-hidden />
              Teclado
            </span>
          )}
          {instant && <span className="text-sky-dark">Sin sala · juego instantáneo</span>}
        </div>

        {dimmed ? (
          <div className="mt-5 flex h-11 items-center justify-center gap-2 rounded-full border-2 border-dashed border-white/10 px-4 text-sm font-extrabold text-muted">
            <Clock className="size-4" aria-hidden />
            En preparación
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onPlay(game)}
            className={clsx(
              'btn btn-md mt-5 w-full justify-between pl-5 pr-3.5 text-base active:translate-y-[2px] active:shadow-none',
              theme.button,
            )}
            aria-label={`Jugar ${game.name}`}
          >
            <span>Jugar ahora</span>
            <span className="grid size-8 place-items-center rounded-full bg-black/15 transition-transform duration-300 group-hover:translate-x-0.5">
              <ArrowRight className="size-4" strokeWidth={2.8} aria-hidden />
            </span>
          </button>
        )}
      </div>
    </article>
  );
}

export function ComingSoonCard({ game }: { game: Game }) {
  const theme = getGameTheme(game.theme);
  const Icon = getGameIcon(game.icon);

  return (
    <article className="relative overflow-hidden rounded-[26px] border border-white/[0.06] bg-surface/80 p-3 shadow-card">
      <div className="relative h-32 overflow-hidden rounded-[20px]">
        <GameArt slug={game.slug} theme={game.theme} compact />
        <span className="pill absolute left-3 top-3 bg-white/90 text-ink shadow-sm">
          <Clock className="size-3" aria-hidden />
          Próximamente
        </span>
      </div>
      <div className="px-1.5 pb-1 pt-4">
        <div className={clsx('mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide', theme.text)}>
          <Icon className="size-3.5" aria-hidden />
          {game.category}
        </div>
        <h3 className="text-xl font-bold leading-tight text-ink">{game.name}</h3>
        <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">{game.description}</p>
        <p className="mt-3 flex items-center gap-1.5 text-xs font-extrabold text-muted/80">
          <span className="text-sm" aria-hidden>
            🛠️
          </span>
          Lo estamos preparando con cariño
        </p>
      </div>
    </article>
  );
}
