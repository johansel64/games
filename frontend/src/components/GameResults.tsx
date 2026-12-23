import { useEffect, useMemo, useRef } from 'react';
import clsx from 'clsx';
import confetti from 'canvas-confetti';
import { Eye, LogOut, RotateCcw, Users, X } from 'lucide-react';
import type { GameResult, Snapshot } from '../types';
import { getGameTheme, scoreText } from '../lib/games';
import { useSound } from '../contexts/SoundContext';
import { Avatar } from './Avatar';
import { Spinner } from './Spinner';

interface GameResultsProps {
  snapshot: Snapshot;
  resultPending: string | null;
  onHide: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
  onCloseRoom: () => void;
}

function fireConfetti() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#FF6B5E', '#FFC93C', '#45C4EC', '#2EC4A6', '#8B5CF6', '#F472B6'];
  confetti({
    particleCount: 90,
    spread: 78,
    startVelocity: 42,
    origin: { y: 0.38 },
    colors,
    zIndex: 110,
  });
  const end = Date.now() + 1300;
  const frame = () => {
    confetti({
      particleCount: 3,
      angle: 60,
      spread: 58,
      origin: { x: 0, y: 0.72 },
      colors,
      zIndex: 110,
    });
    confetti({
      particleCount: 3,
      angle: 120,
      spread: 58,
      origin: { x: 1, y: 0.72 },
      colors,
      zIndex: 110,
    });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function medal(position: number): string {
  if (position === 1) return '🥇';
  if (position === 2) return '🥈';
  if (position === 3) return '🥉';
  return String(position);
}

function resultSubline(slug: string, result: GameResult): string {
  if (result.outcome === 'win' && result.details?.reason === 'abandono') return 'Victoria por abandono';
  if (slug === 'trivia-familiar' && typeof result.details?.correct === 'number') {
    const n = result.details.correct as number;
    return `${n} ${n === 1 ? 'acierto' : 'aciertos'}`;
  }
  if (result.outcome === 'win') return '¡Ganó la partida!';
  if (result.outcome === 'draw') return 'Empate';
  return 'Buen intento';
}

export function GameResults({
  snapshot,
  resultPending,
  onHide,
  onRematch,
  onBackToLobby,
  onLeave,
  onCloseRoom,
}: GameResultsProps) {
  const { play } = useSound();
  const game = snapshot.room.game;
  const theme = getGameTheme(game.theme);
  const results = useMemo(() => snapshot.results ?? [], [snapshot.results]);
  const firedRef = useRef(false);

  const top = results.filter((result) => result.position === 1);
  const viewer = results.find((result) => result.is_you);
  const viewerWon = viewer?.outcome === 'win';
  const viewerDraw = viewer?.outcome === 'draw';
  const uniqueWinner = top.length === 1 ? top[0] : null;
  const forfeit = uniqueWinner?.details?.reason === 'abandono';

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    fireConfetti();
    play(viewerWon || viewerDraw ? 'win' : 'lose');
    // Solo al montar el panel de resultados de esta partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let headline = '¡Partida terminada!';
  let subline = 'Lo importante fue jugar juntos.';

  if (uniqueWinner) {
    if (uniqueWinner.is_you) {
      headline = `¡Ganaste, ${uniqueWinner.nickname}! 🎉`;
      subline = forfeit
        ? 'La partida terminó porque tu rival salió de la sala. ¡La victoria es tuya!'
        : '¡Qué buena partida! Disfruta tu victoria y prepárate para la revancha.';
    } else {
      headline = `¡${uniqueWinner.nickname} gana la partida!`;
      subline = forfeit
        ? 'La partida terminó antes de tiempo porque alguien salió de la sala.'
        : '¡Buen intento! La revancha puede ser tuya.';
    }
  } else if (top.length > 1) {
    const names = top.map((result) => result.nickname);
    if (top.length === results.length) {
      headline = '¡Empate!';
      subline = 'Nadie se queda atrás: todos comparten el primer lugar.';
    } else {
      headline = '¡Empate en el primer lugar!';
      subline = `Comparten la cima: ${names.join(', ')}.`;
    }
  }

  const isHost = snapshot.viewer.is_host;
  const canRematch = snapshot.players.length >= game.min_players;
  const busy = resultPending !== null;
  const trophyEmoji = viewerDraw ? '🤝' : uniqueWinner?.is_you ? '🏆' : top.length > 1 ? '🤝' : '🎉';

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-ink/60 backdrop-blur-[3px] sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="results-title"
        className="animate-slide-up relative max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-t-[34px] bg-paper p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_30px_80px_-20px_rgba(43,36,64,0.6)] sm:animate-pop-in sm:rounded-[34px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-3">
          <span className={clsx('pill', theme.soft, theme.text)}>
            <span aria-hidden>🏁</span>
            Fin de la partida
          </span>
          <button
            type="button"
            onClick={onHide}
            className="btn btn-ghost btn-sm -mr-1 -mt-1 text-xs text-muted"
            aria-label="Ver el tablero sin cerrar los resultados"
          >
            <Eye className="size-4" aria-hidden />
            Ver tablero
          </button>
        </div>

        <div className="mt-2 text-center">
          <div className={clsx('animate-trophy mx-auto grid size-20 place-items-center rounded-full text-5xl shadow-inner', theme.soft)}>
            <span aria-hidden>{trophyEmoji}</span>
          </div>
          <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
            {game.name} · Partida {snapshot.session?.round_number ?? 1}
          </p>
          <h2 id="results-title" className="text-balance mt-1 text-[30px] font-bold leading-[1.08] text-ink sm:text-[38px]">
            {headline}
          </h2>
          <p className="text-balance mx-auto mt-2 max-w-md text-[15px] font-semibold leading-relaxed text-muted">
            {subline}
          </p>
        </div>

        <ol className="mt-5 space-y-2.5" aria-label="Clasificación final">
          {results.map((result, index) => {
            const isTop = result.position === 1;
            const points = scoreText(game.slug, result.score);
            return (
              <li
                key={`${result.player_id}-${index}`}
                className={clsx(
                  'flex items-center gap-3 rounded-[22px] border-2 px-3 py-2.5 sm:px-4',
                  isTop ? theme.leaderRow : 'border-transparent bg-white/80',
                )}
              >
                <span
                  className={clsx(
                    'grid size-9 shrink-0 place-items-center rounded-full font-display text-base font-bold shadow-sm',
                    isTop ? 'bg-white text-ink' : 'bg-cream text-muted',
                  )}
                  aria-label={`Posición ${result.position}`}
                >
                  {medal(result.position)}
                </span>
                <Avatar avatar={result.avatar} size="sm" className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-extrabold text-ink">
                    <span className="truncate">{result.nickname}</span>
                    {result.is_you && (
                      <span className="pill shrink-0 bg-ink/5 px-2 py-0.5 text-[10px] text-muted">Tú</span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-muted">{resultSubline(game.slug, result)}</p>
                </div>
                {points ? (
                  <span className={clsx('shrink-0 font-display text-lg font-bold sm:text-xl', isTop ? theme.text : 'text-muted')}>
                    {points}
                  </span>
                ) : (
                  <span
                    className={clsx(
                      'pill shrink-0 px-2.5 py-1 text-[10px]',
                      result.outcome === 'win'
                        ? 'bg-sun-soft text-[#8A5C00]'
                        : result.outcome === 'draw'
                          ? 'bg-sky-soft text-[#0F6E8E]'
                          : 'bg-ink/5 text-muted',
                    )}
                  >
                    {result.outcome === 'win' ? 'Ganó' : result.outcome === 'draw' ? 'Empate' : 'Participó'}
                  </span>
                )}
              </li>
            );
          })}
          {results.length === 0 && (
            <li className="rounded-2xl bg-white/80 px-4 py-5 text-center text-sm font-bold text-muted">
              No hay resultados disponibles para esta partida.
            </li>
          )}
        </ol>

        {isHost ? (
          <div className="mt-5 space-y-3">
            {!canRematch && (
              <p className="rounded-2xl bg-sun-soft px-4 py-3 text-center text-sm font-bold leading-snug text-ink">
                Falta al menos un jugador para la revancha. Vuelve a la sala para invitar a alguien más.
              </p>
            )}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onRematch}
                disabled={!canRematch || busy}
                className="btn btn-primary btn-lg flex-1"
              >
                {resultPending === 'rematch' ? <Spinner className="size-5" /> : <RotateCcw className="size-5" aria-hidden />}
                Jugar revancha
              </button>
              <button
                type="button"
                onClick={onBackToLobby}
                disabled={busy}
                className="btn btn-white btn-lg flex-1"
              >
                {resultPending === 'lobby' ? <Spinner className="size-5" /> : <Users className="size-5" aria-hidden />}
                Volver a la sala
              </button>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onHide}
                disabled={busy}
                className="btn btn-ghost btn-sm text-muted"
              >
                <Eye className="size-4" aria-hidden />
                Ver tablero
              </button>
              <span className="text-muted/30">·</span>
              <button
                type="button"
                onClick={onCloseRoom}
                disabled={busy}
                className="btn btn-ghost btn-sm text-coral-dark"
              >
                <X className="size-4" aria-hidden />
                Cerrar sala
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="rounded-2xl bg-cream px-4 py-3 text-center text-sm font-bold leading-snug text-muted">
              El anfitrión puede iniciar la revancha o volver a la sala. Mientras tanto, puedes mirar el tablero o
              salir cuando quieras.
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button type="button" onClick={onHide} disabled={busy} className="btn btn-primary btn-lg flex-1">
                <Eye className="size-5" aria-hidden />
                Ver tablero
              </button>
              <button type="button" onClick={onLeave} disabled={busy} className="btn btn-white btn-lg flex-1">
                {resultPending === 'leave' ? <Spinner className="size-5" /> : <LogOut className="size-5" aria-hidden />}
                Salir de la sala
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
