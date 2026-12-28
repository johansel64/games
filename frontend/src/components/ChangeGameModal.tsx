import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { AlertCircle, ArrowRight, Check, RefreshCw, Users } from 'lucide-react';
import type { Game, Snapshot } from '../types';
import { api, ApiError } from '../lib/api';
import { getGameIcon, getGameTheme, isAvailable, playersLabel } from '../lib/games';
import { isRoomGame } from '../lib/gameModules';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

interface ChangeGameModalProps {
  open: boolean;
  snapshot: Snapshot;
  pending: boolean;
  onClose: () => void;
  onSelect: (gameSlug: string) => Promise<boolean>;
}

export function ChangeGameModal({ open, snapshot, pending, onClose, onSelect }: ChangeGameModalProps) {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPicking(null);
    api
      .getGames()
      .then((data) => {
        if (!cancelled) setGames(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'No pudimos cargar los juegos.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, reloadKey]);

  const activeCount = snapshot.players.length;
  const hasBot = snapshot.players.some((player) => player.is_bot) || snapshot.mode?.has_bot;
  const currentSlug = snapshot.room.game.slug;
  const busy = pending || picking !== null;

  const eligibility = (game: Game): { ok: boolean; reason: string | null } => {
    if (!isAvailable(game)) return { ok: false, reason: 'Próximamente' };
    if (game.slug === currentSlug) return { ok: false, reason: 'Juego actual' };
    if (hasBot && !game.supports_bot) return { ok: false, reason: 'Sin modo IA' };
    if (activeCount < game.min_players) {
      const missing = game.min_players - activeCount;
      return { ok: false, reason: `Falta${missing === 1 ? '' : 'n'} ${missing} ${missing === 1 ? 'jugador' : 'jugadores'}` };
    }
    if (activeCount > game.max_players) {
      return { ok: false, reason: `Máximo ${game.max_players} jugadores` };
    }
    return { ok: true, reason: null };
  };

  const handlePick = async (game: Game) => {
    if (busy || !eligibility(game).ok) return;
    setPicking(game.slug);
    const ok = await onSelect(game.slug);
    setPicking(null);
    if (ok) onClose();
  };

  const evaluated = games.filter(isRoomGame).map((game) => ({ game, ...eligibility(game) }));
  const compatible = evaluated.filter((item) => item.ok);
  const unavailable = evaluated.filter((item) => !item.ok);
  const playersWord = activeCount === 1 ? 'jugador' : 'jugadores';

  const renderGame = (game: Game, ok: boolean, reason: string | null) => {
    const theme = getGameTheme(game.theme);
    const Icon = getGameIcon(game.icon);
    const isPicking = picking === game.slug;
    return (
      <button
        key={game.slug}
        type="button"
        disabled={!ok || busy}
        onClick={() => void handlePick(game)}
        className={clsx(
          'group flex w-full items-center gap-4 rounded-[24px] border-2 p-3.5 text-left transition-all',
          ok
            ? 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-mint/50 hover:shadow-card disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:border-ink/[0.06] disabled:hover:shadow-none'
            : 'cursor-not-allowed border-transparent bg-cream/50 opacity-60',
          isPicking && 'border-mint/60 bg-mint-soft/30',
        )}
      >
        <span className={clsx('grid size-12 shrink-0 place-items-center rounded-2xl', theme.soft, theme.text)}>
          <Icon className="size-6" strokeWidth={2.3} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-display text-lg font-bold leading-tight text-ink sm:text-xl">{game.name}</span>
            {game.supports_bot && (
              <span className="pill bg-mint-soft px-2 py-0.5 text-[9px] text-mint-dark">Con IA</span>
            )}
            {ok && (
              <span className="pill bg-sky-soft px-2 py-0.5 text-[9px] text-sky-dark">Compatible</span>
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-extrabold text-muted">
            <Users className="size-3.5" aria-hidden />
            {playersLabel(game.min_players, game.max_players)}
            <span className="text-muted/40">·</span>
            {game.category}
            {!ok && reason && (
              <>
                <span className="text-muted/40">·</span>
                <span className="text-coral-dark">{reason}</span>
              </>
            )}
          </span>
        </span>
        {isPicking ? (
          <Spinner className="size-5 shrink-0 text-mint-dark" />
        ) : ok ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink/5 text-ink transition group-hover:translate-x-0.5 group-hover:bg-mint group-hover:text-white">
            <ArrowRight className="size-4" strokeWidth={2.8} aria-hidden />
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      locked={busy}
      maxWidth="max-w-xl"
      title="Cambiar de juego"
      subtitle={
        <>
          Se mantienen los {activeCount} {activeCount === 1 ? 'jugador' : 'jugadores'} de la sala
          {hasBot ? ' (incluida la IA)' : ''}. Solo se pueden elegir juegos compatibles con esa cantidad.
        </>
      }
    >
      <div className="space-y-3">
        {loading && (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-sun-soft px-4 py-6 text-sm font-bold text-ink">
            <Spinner className="size-4" />
            Cargando juegos…
          </div>
        )}
        {!loading && error && (
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-coral-soft px-4 py-5 text-center">
            <p className="flex items-center gap-2 text-sm font-extrabold text-coral-dark">
              <AlertCircle className="size-4" aria-hidden />
              {error}
            </p>
            <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn btn-white btn-sm">
              <RefreshCw className="size-4" aria-hidden />
              Reintentar
            </button>
          </div>
        )}
        {!loading && !error && compatible.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-2 px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
              <span className="grid size-5 place-items-center rounded-full bg-mint-soft text-mint-dark">
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>
              Listos para {activeCount} {playersWord} · {compatible.length}
            </p>
            <div className="space-y-2.5">{compatible.map(({ game }) => renderGame(game, true, null))}</div>
          </div>
        )}
        {!loading && !error && unavailable.length > 0 && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
              No disponibles · {unavailable.length}
            </p>
            <div className="space-y-2.5">
              {unavailable.map(({ game, reason }) => renderGame(game, false, reason))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
