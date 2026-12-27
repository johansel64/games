import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { useSound } from '../../contexts/SoundContext';

interface MemoryCardState {
  icon: string | null;
  face_up: boolean;
  matched: boolean;
}

interface MemoryLogEntry {
  player_id: number;
  indices: number[];
  icons: string[];
  matched: boolean;
  at: number;
}

interface MemoryState {
  phase: 'playing' | 'resolve' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  turn_player_id: number | null;
  flipped: number[];
  resolve_at: number | null;
  cards: MemoryCardState[];
  last_match: { player_id: number; indices: number[]; icon: string } | null;
  log: MemoryLogEntry[];
  pairs_total: number;
  pairs_found: number;
  card_count: number;
}

export function MemoryGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as MemoryState | undefined;
  const { play } = useSound();
  const [pending, setPending] = useState<number | null>(null);
  const previousPairs = useRef(state?.pairs_found ?? 0);

  useEffect(() => {
    if (!state) return;
    if (state.pairs_found > previousPairs.current) {
      play('match');
    }
    previousPairs.current = state.pairs_found;
  }, [state, play]);

  if (!state) return null;

  const viewerId = snapshot.viewer.player_id;
  const finished = state.phase === 'finished';
  const isResolve = state.phase === 'resolve';
  const myTurn = state.phase === 'playing' && state.turn_player_id === viewerId && pending === null;
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const progress = Math.min(100, Math.round((state.pairs_found / Math.max(1, state.pairs_total)) * 100));
  const lastIndices = state.last_match?.indices ?? [];
  const recentLog = [...(state.log ?? [])].reverse().slice(0, 4);
  const lastLog = recentLog[0] ?? null;

  const flip = async (index: number) => {
    if (!myTurn) return;
    const card = state.cards[index];
    if (!card || card.matched || card.face_up) return;
    setPending(index);
    const ok = await onAction('flip', { index });
    if (ok) play('move');
    setPending(null);
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className={clsx('grid gap-2.5', state.player_ids.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4')}>
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const pairs = num(state.scores, playerId);
          const isTurn = !finished && state.turn_player_id === playerId;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2.5 rounded-[22px] border-2 bg-white p-3 transition-all',
                isTurn
                  ? 'border-mint bg-mint-soft/35 shadow-[0_4px_0_0_#B5ECDF]'
                  : 'border-ink/[0.06]',
              )}
            >
              <Avatar avatar={player.avatar} size="sm" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-ink">
                  <span className="truncate">{player.nickname}</span>
                  {player.is_you && <span className="text-[10px] font-extrabold text-muted">(Tú)</span>}
                </p>
                <p className="mt-0.5 text-[11px] font-bold text-muted">
                  {pairs} {pairs === 1 ? 'pareja' : 'parejas'}
                </p>
              </div>
              {isTurn && (
                <span className="pill shrink-0 bg-mint px-2 py-0.5 text-[10px] text-white">Turno</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-between px-1 text-xs font-extrabold text-muted">
        <span>Parejas encontradas</span>
        <span>
          {state.pairs_found} de {state.pairs_total}
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
        <div className="h-full rounded-full bg-mint transition-[width] duration-500" style={{ width: `${progress}%` }} />
      </div>

      <TurnIndicator
        className="mt-3"
        active={myTurn}
        tone="mint"
        text={
          finished
            ? '¡Tablero completado! Todas las parejas están encontradas.'
            : isResolve
              ? lastLog
                ? `${displayPlayer(snapshot, lastLog.player_id).nickname} volteó ${lastLog.icons.join(' y ')}: no coinciden.`
                : 'No coinciden… en un instante se voltean y cambia el turno.'
              : myTurn
                ? '¡Tu turno! Voltea dos cartas y busca una pareja.'
                : `Turno de ${turnPlayer.nickname}${turnPlayer.online ? '' : ' (desconectado)'}…`
        }
        icon={myTurn ? <span aria-hidden>🔎</span> : undefined}
      />

      {recentLog.length > 0 && (
        <div className="mt-3 rounded-[22px] border border-white/[0.07] bg-surface p-3" aria-label="Últimas jugadas">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Últimas jugadas</p>
            <span className="pill bg-white/[0.05] px-2 py-0.5 text-[9px] text-muted">Se ve lo que hizo cada jugador</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {recentLog.map((entry, index) => {
              const actor = displayPlayer(snapshot, entry.player_id);
              return (
                <li
                  key={`${entry.at}-${entry.indices.join('-')}-${index}`}
                  className={clsx(
                    'flex flex-wrap items-center gap-2 rounded-2xl border px-2.5 py-1.5 text-xs font-bold',
                    index === 0 ? 'animate-pop-in border-white/15 bg-white/[0.05]' : 'border-white/[0.05] bg-white/[0.02] opacity-75',
                    entry.matched ? 'text-ink' : 'text-muted',
                  )}
                >
                  <Avatar avatar={actor.avatar} size="xs" className="!size-7 !text-base ring-2 ring-white/10" />
                  <span className="min-w-0 flex-1">
                    <strong className="text-ink">{actor.is_you ? 'Tú' : actor.nickname}</strong> volteó{' '}
                    <span className="inline-flex items-center gap-1 align-middle text-base" aria-hidden>
                      {entry.icons.map((icon, iconIndex) => (
                        <span key={`${icon}-${iconIndex}`}>{icon}</span>
                      ))}
                    </span>
                  </span>
                  <span
                    className={clsx(
                      'pill shrink-0 px-2 py-0.5 text-[9px]',
                      entry.matched ? 'bg-mint-soft text-mint-dark' : 'bg-coral-soft text-coral-dark',
                    )}
                  >
                    {entry.matched ? '¡Pareja!' : 'No coincide'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mx-auto mt-4 grid max-w-[400px] grid-cols-4 gap-2 sm:gap-2.5" role="grid" aria-label="Tablero de memoria">
        {state.cards.map((card, index) => {
          const faceUp = card.face_up;
          const matched = card.matched;
          const isPending = pending === index;
          const canClick = myTurn && !faceUp && !matched && pending === null;
          const isLastMatch = matched && lastIndices.includes(index);
          return (
            <button
              key={index}
              type="button"
              role="gridcell"
              disabled={!canClick}
              onClick={() => flip(index)}
              aria-label={
                faceUp
                  ? `Carta ${index + 1}${matched ? ' emparejada' : ' volteada'}${card.icon ? `: ${card.icon}` : ''}`
                  : `Carta ${index + 1} boca abajo`
              }
              className={clsx(
                'memory-card relative aspect-square rounded-[20px] border-0 bg-transparent p-0 outline-none sm:rounded-[22px]',
                faceUp && 'is-up',
                canClick &&
                  'cursor-pointer transition-transform duration-200 hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-mint/45',
              )}
            >
              <span className={clsx('memory-card-inner block size-full', isLastMatch && 'animate-match')}>
                <span
                  className={clsx(
                    'memory-face memory-face-back ring-2 ring-white/45 shadow-[0_5px_0_0_rgba(12,88,75,0.32)]',
                    state.turn_player_id === viewerId && !finished
                      ? 'bg-gradient-to-br from-[#3BD2B4] to-[#1B9B84]'
                      : 'bg-gradient-to-br from-[#2DB79E] to-[#157D6B]',
                  )}
                >
                  <span className="absolute inset-1.5 rounded-[15px] border-2 border-dashed border-white/25 sm:rounded-[17px]" aria-hidden />
                  <span className="grid size-9 place-items-center rounded-2xl bg-white/20 font-display text-xl font-bold text-white sm:size-11 sm:text-2xl">
                    <span aria-hidden>?</span>
                  </span>
                  {isPending && <Spinner className="absolute size-6 text-white" />}
                </span>
                <span
                  className={clsx(
                    'memory-face memory-face-front border-2',
                    matched
                      ? 'border-mint/50 bg-mint-soft shadow-[0_4px_0_0_#A6E9DA]'
                      : 'border-white bg-white shadow-[0_5px_0_0_rgba(43,36,64,0.12)]',
                  )}
                >
                  {card.icon && (
                    <span className="text-[34px] leading-none sm:text-5xl" aria-hidden>
                      {card.icon}
                    </span>
                  )}
                  {matched && (
                    <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-mint text-white">
                      <Check className="size-3" strokeWidth={3.5} aria-hidden />
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-5 text-center text-sm font-semibold text-muted">
        Si encuentras una pareja, sigues jugando. Si fallas, el turno pasa al siguiente.
      </p>
    </div>
  );
}
