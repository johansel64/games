import { ArrowRight, Flame, Sparkles, Users } from 'lucide-react';
import type { Game } from '../../types';
import { isAvailable, playersLabel } from '../../lib/games';
import {
  engineLabel,
  getGameModule,
  getPopularGames,
  getRecommendedGames,
  isInstantGame,
} from '../../lib/gameModules';
import { GameArt } from '../GameArt';

interface HomeShowcaseProps {
  games: Game[];
  recentSlugs: string[];
  onPlay: (game: Game) => void;
}

interface ShowcaseCardProps {
  game: Game;
  note: string;
  onPlay: (game: Game) => void;
}

function ShowcaseCard({ game, note, onPlay }: ShowcaseCardProps) {
  const meta = getGameModule(game);
  return (
    <article className="group relative w-[250px] shrink-0 rounded-[26px] border border-white/[0.07] bg-surface p-2.5 text-left shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-sky/40 hover:shadow-[0_24px_46px_-24px_rgba(0,0,0,0.95)] focus-within:ring-2 focus-within:ring-sky/70 sm:w-auto sm:min-w-0">
      <div className="relative h-32 overflow-hidden rounded-[19px]">
        <GameArt slug={game.slug} theme={game.theme} compact />
        <span className="pill absolute left-2.5 top-2.5 border border-white/20 bg-[#0b1226]/75 text-[9px] text-white backdrop-blur-sm">
          {isInstantGame(game) ? engineLabel(meta) : game.category}
        </span>
      </div>
      <div className="px-1.5 pb-1.5 pt-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-[19px] font-bold leading-tight text-ink">{game.name}</h3>
          <ArrowRight
            className="mt-1 size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-sky"
            aria-hidden
          />
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-sky">{note}</p>
        <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-muted">
          <Users className="size-3.5" aria-hidden />
          {playersLabel(game.min_players, game.max_players)}
          {game.supports_bot && <span className="pill bg-mint-soft px-2 py-0.5 text-[9px] text-mint-dark">Con IA</span>}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onPlay(game)}
        aria-label={`Abrir ${game.name}`}
        className="absolute inset-0 rounded-[26px] focus-visible:outline-none"
      />
    </article>
  );
}

export function HomeShowcase({ games, recentSlugs, onPlay }: HomeShowcaseProps) {
  const available = games.filter(isAvailable);
  if (available.length === 0) return null;
  const popular = getPopularGames(available, 4);
  const recommended = getRecommendedGames(available, recentSlugs, 4);
  const hasLocalTaste = recentSlugs.length > 0;

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-2 pt-2 sm:px-6 sm:pb-4" aria-label="Selección destacada">
      <div className="space-y-7">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="pill bg-sun-soft text-sun-dark">
                <Flame className="size-3.5" aria-hidden />
                Populares
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-ink sm:text-[30px]">
                Los favoritos de la casa
              </h2>
            </div>
            <a href="#juegos" className="text-xs font-extrabold text-muted underline-offset-4 hover:text-ink hover:underline">
              Ver todo el catálogo
            </a>
          </div>
          <div className="no-scrollbar -mx-4 mt-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {popular.map((game) => (
              <ShowcaseCard key={game.slug} game={game} note="Elegido para empezar a jugar" onPlay={onPlay} />
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="pill bg-grape-soft text-grape-dark">
                <Sparkles className="size-3.5" aria-hidden />
                Recomendados
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-ink sm:text-[30px]">
                {hasLocalTaste ? 'Elegidos para ti' : 'Para probar hoy'}
              </h2>
              <p className="mt-1 max-w-xl text-sm font-semibold text-muted">
                {hasLocalTaste
                  ? 'Sugerencias según los juegos que ya abriste en este dispositivo.'
                  : 'Una mezcla de clásicos y novedades para tu próxima partida.'}
              </p>
            </div>
          </div>
          <div className="no-scrollbar -mx-4 mt-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {recommended.map((game) => (
              <ShowcaseCard
                key={game.slug}
                game={game}
                note={hasLocalTaste ? 'Afin a tus juegos recientes' : 'Selección editorial'}
                onPlay={onPlay}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
