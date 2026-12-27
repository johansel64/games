import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { useSound } from '../../contexts/SoundContext';
import { MemoryCreature } from './MemoryCreature';

interface MemoryCardState {
  icon: string | null;
  face_up: boolean;
  matched: boolean;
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
  const botTurn = snapshot.players.some((player) => player.id === state.turn_player_id && player.is_bot);
  const aiRevealIndices = new Set(
    botTurn
      ? state.flipped.length > 0
        ? state.flipped
        : state.last_match?.player_id === state.turn_player_id
          ? state.last_match.indices
          : []
      : [],
  );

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
              ? 'No coinciden… las cartas se quedan visibles un momento y luego cambia el turno.'
              : myTurn
                ? '¡Tu turno! Voltea dos cartas y busca una pareja.'
                : botTurn && state.flipped.length === 1
                  ? `${turnPlayer.nickname} volteó una carta. Busca su pareja…`
                  : botTurn && state.last_match?.player_id === state.turn_player_id
                    ? `¡${turnPlayer.nickname} encontró pareja! Sigue jugando.`
                    : `Turno de ${turnPlayer.nickname}${turnPlayer.online ? '' : ' (desconectado)'}…`
        }
        icon={myTurn ? <span aria-hidden>🔎</span> : undefined}
      />

      <div className="mx-auto mt-4 grid max-w-[400px] grid-cols-4 gap-2 sm:gap-2.5" role="grid" aria-label="Tablero de memoria">
        {state.cards.map((card, index) => {
          const faceUp = card.face_up;
          const matched = card.matched;
          const isPending = pending === index;
          const canClick = myTurn && !faceUp && !matched && pending === null;
          const isLastMatch = matched && lastIndices.includes(index);
          const revealedByAi = aiRevealIndices.has(index) && faceUp;
          return (
            <button
              key={index}
              type="button"
              role="gridcell"
              data-ai-reveal={revealedByAi ? 'true' : undefined}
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
                    'memory-face memory-face-back ring-2 ring-white/45 shadow-[inset_0_2px_0_rgba(255,255,255,0.24),0_6px_0_0_rgba(12,88,75,0.35),0_12px_24px_-12px_rgba(4,20,34,0.55)]',
                    state.turn_player_id === viewerId && !finished
                      ? 'bg-gradient-to-br from-[#3BD2B4] to-[#1B9B84]'
                      : 'bg-gradient-to-br from-[#2DB79E] to-[#157D6B]',
                  )}
                >
                  <span className="absolute inset-1.5 rounded-[15px] border-2 border-dashed border-white/30 sm:rounded-[17px]" aria-hidden />
                  <span className="absolute -left-2 -top-3 size-10 rounded-full bg-white/10 blur-sm" aria-hidden />
                  <span className="absolute bottom-1.5 right-2 size-1.5 rounded-full bg-white/70 shadow-[0_0_10px_2px_rgba(255,255,255,0.55)]" aria-hidden />
                  <span className="grid size-10 place-items-center rounded-[17px] bg-white/20 shadow-[inset_0_1px_2px_rgba(255,255,255,0.4),0_4px_9px_rgba(5,68,67,0.16)] sm:size-12 sm:rounded-[19px]">
                    <svg viewBox="0 0 40 40" className="size-7 text-white drop-shadow sm:size-8" aria-hidden>
                      <path d="m20 3 4.1 11.6L36 19l-11.9 4.2L20 35l-4.1-11.8L4 19l11.9-4.4L20 3Z" fill="currentColor" />
                      <circle cx="31.5" cy="7" r="2" fill="currentColor" opacity=".8" />
                    </svg>
                  </span>
                  {isPending && <Spinner className="absolute size-6 text-white" />}
                </span>
                <span
                  className={clsx(
                    'memory-face memory-face-front border-2 border-white/80 bg-gradient-to-br from-[#FFFDF4] via-[#F4FCFF] to-[#E7F7F1] shadow-[inset_0_2px_0_rgba(255,255,255,0.85),0_6px_0_rgba(31,67,73,0.14)]',
                    matched
                      ? 'ring-2 ring-mint/70 ring-offset-1 ring-offset-white'
                      : 'ring-1 ring-[#B8D7D1]/60',
                  )}
                >
                  {card.icon && (
                    <span className="relative grid size-full place-items-center">
                      <span className="absolute inset-[12%] rounded-full bg-white/70 shadow-[0_4px_14px_rgba(60,102,112,0.13)]" aria-hidden />
                      <MemoryCreature icon={card.icon} className="relative z-10 size-[84%] p-1" />
                    </span>
                  )}
                  {matched && (
                    <span className="absolute right-1.5 top-1.5 z-20 grid size-5 place-items-center rounded-full bg-mint text-white shadow-[0_2px_6px_rgba(15,100,77,0.3)]">
                      <Check className="size-3" strokeWidth={3.5} aria-hidden />
                    </span>
                  )}
                  {revealedByAi && (
                    <span className="absolute bottom-1 left-1 z-20 rounded-full border border-white/70 bg-grape px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-white shadow">
                      IA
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
