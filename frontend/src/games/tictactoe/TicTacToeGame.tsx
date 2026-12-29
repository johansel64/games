import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Kbd } from '../../components/Kbd';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { useGameKeys } from '../../hooks/useGameKeys';
import { useSound } from '../../contexts/SoundContext';

interface TicTacToeState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  board: Array<number | null>;
  symbols: Record<string, 'X' | 'O'>;
  turn_player_id: number | null;
  winner_player_id: number | null;
  winning_line: number[] | null;
  is_draw: boolean;
  move_count: number;
  forfeited_by: number | null;
}

export function TicTacToeGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as TicTacToeState | undefined;
  const { play } = useSound();
  const [pending, setPending] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<number | null>(null);
  const previousBoard = useRef<Array<number | null> | null>(null);

  const viewerId = snapshot.viewer.player_id;

  useEffect(() => {
    if (!state) return;
    const previous = previousBoard.current;
    if (state.board.every((cell) => cell === null)) {
      setLastMove(null);
    } else if (previous) {
      // Si el snapshot trae mi jugada y la respuesta del bot a la vez, la
      // prioridad es mi ficha recién colocada (no la del bot).
      const changed: number[] = [];
      state.board.forEach((cell, index) => {
        if (cell !== null && cell !== previous[index]) changed.push(index);
      });
      const mine = changed.find((index) => state.board[index] === viewerId);
      if (mine !== undefined) setLastMove(mine);
      else if (changed.length > 0) setLastMove(changed[0]);
    }
    previousBoard.current = state.board;
  }, [state, viewerId]);
  const finished = Boolean(state && state.phase === 'finished');
  const isMyTurn = Boolean(state && !finished && state.turn_player_id === viewerId);

  const handleCell = async (index: number) => {
    if (!state || finished || !isMyTurn || pending !== null) return;
    if (state.board[index] !== null) {
      setShake(index);
      window.setTimeout(() => setShake((current) => (current === index ? null : current)), 420);
      return;
    }
    setPending(index);
    const ok = await onAction('move', { index });
    if (ok) play('move');
    setPending(null);
  };

  useGameKeys((key) => {
    if (!state || finished || !isMyTurn || pending !== null) return false;
    if (!/^[1-9]$/.test(key)) return false;
    void handleCell(Number(key) - 1);
    return true;
  });

  if (!state) return null;

  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const winning = state.winning_line ?? [];

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="mb-4 grid grid-cols-2 gap-3">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const symbol = state.symbols[String(playerId)];
          const isTurn = !finished && state.turn_player_id === playerId;
          const isWinner = finished && state.winner_player_id === playerId && !state.is_draw;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2 rounded-[22px] border-2 bg-white p-2.5 transition-all sm:gap-3 sm:rounded-[24px] sm:p-4',
                isTurn && 'border-coral shadow-[0_5px_0_0_var(--color-coral-soft)]',
                isWinner && 'border-sun bg-sun-soft/55 shadow-[0_5px_0_0_#FFE29A]',
                !isTurn && !isWinner && 'border-ink/[0.06]',
              )}
            >
              <Avatar avatar={player.avatar} size="sm" online={player.online} className="sm:size-12 sm:text-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-ink sm:text-base">
                  {player.nickname}
                  {player.is_you && <span className="ml-1 text-[10px] font-extrabold text-muted">(Tú)</span>}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-bold text-muted sm:text-xs">
                  {symbol === 'X' ? 'Fichas X' : 'Fichas O'}
                  {isWinner && ' · ¡Ganó!'}
                </p>
              </div>
              <span
                className={clsx(
                  'grid size-9 shrink-0 place-items-center rounded-2xl border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_10px_rgba(0,0,0,0.2)] sm:size-11',
                  symbol === 'X'
                    ? 'bg-gradient-to-br from-[#FF9588] to-[#D63D51]'
                    : 'bg-gradient-to-br from-[#54D9EE] to-[#287CBF]',
                )}
              >
                <MarkToken mark={symbol} className="size-6 sm:size-7" />
              </span>
            </div>
          );
        })}
      </div>

      <TurnIndicator
        active={isMyTurn}
        tone="coral"
        text={
          finished
            ? state.is_draw
              ? '¡Empate! Nadie se queda con la victoria.'
              : `¡${displayPlayer(snapshot, state.winner_player_id).nickname} gana la partida!`
            : isMyTurn
              ? '¡Tu turno! Coloca tu ficha en una casilla libre.'
              : `Turno de ${turnPlayer.nickname}${turnPlayer.online ? '' : ' (desconectado)'}…`
        }
        icon={isMyTurn ? <span aria-hidden>✨</span> : undefined}
      />

      <div className="relative mx-auto mt-4 w-full max-w-[420px] rounded-[34px] border border-[#A78BFA]/35 bg-gradient-to-br from-[#36305E] via-[#242B46] to-[#1A2E42] p-3 shadow-[0_12px_0_#17172C,0_24px_42px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.2)] ring-1 ring-white/10 sm:p-4">
        <span className="pointer-events-none absolute -right-7 -top-8 size-24 rounded-full bg-sky/15 blur-2xl" aria-hidden />
        <span className="pointer-events-none absolute -bottom-8 -left-7 size-24 rounded-full bg-grape/20 blur-2xl" aria-hidden />
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3" role="grid" aria-label="Tablero de tres en raya">
          {state.board.map((cell, index) => {
            const isWinningCell = finished && winning.includes(index);
            const canPlay = isMyTurn && pending === null && cell === null;
            const cellPlayer = cell !== null ? state.symbols[String(cell)] : null;
            return (
              <button
                key={index}
                type="button"
                role="gridcell"
                onClick={() => handleCell(index)}
                disabled={finished || pending !== null}
                aria-keyshortcuts={isMyTurn && cell === null ? String(index + 1) : undefined}
                aria-label={
                  cellPlayer ? `Casilla ${index + 1}, ocupada por ${cellPlayer}` : `Casilla ${index + 1}, libre`
                }
                className={clsx(
                  'relative grid aspect-square place-items-center overflow-hidden rounded-[24px] border-2 border-white/[0.07] bg-gradient-to-br from-[#27344A] via-[#202C3F] to-[#182337] shadow-[inset_0_3px_8px_rgba(5,12,30,0.45),inset_0_-1px_0_rgba(255,255,255,0.06)] transition-all duration-200',
                  canPlay && 'cursor-pointer hover:-translate-y-0.5 hover:border-sky/50 hover:from-[#31445B] hover:to-[#1B3448] active:translate-y-0',
                  !isMyTurn && !finished && 'cursor-default opacity-90',
                  lastMove === index && cell !== null && !finished && 'border-coral/65 bg-gradient-to-br from-[#553441] to-[#302B46]',
                  isWinningCell && 'win-cell border-sun bg-gradient-to-br from-[#615029] to-[#37334A]',
                  shake === index && 'animate-shake border-coral/60 bg-coral/15',
                )}
              >
                {cell === null && <span className="pointer-events-none absolute inset-3 rounded-[16px] border border-dashed border-white/[0.045]" aria-hidden />}
                {cell === null && isMyTurn && !finished && pending === null && (
                  <Kbd className="absolute left-2 top-2 z-10 hidden opacity-50 sm:inline-grid">{index + 1}</Kbd>
                )}
                {pending === index && <Spinner className="size-8 text-coral/70" />}
                {cellPlayer === 'X' && pending !== index && (
                  <MarkToken mark="X" className="animate-pop-in relative z-10 size-[66%] drop-shadow-[0_6px_6px_rgba(94,24,52,0.45)] sm:size-[68%]" />
                )}
                {cellPlayer === 'O' && pending !== index && (
                  <MarkToken mark="O" className="animate-pop-in relative z-10 size-[62%] drop-shadow-[0_6px_6px_rgba(7,48,90,0.5)] sm:size-[64%]" />
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-4 text-center text-sm font-semibold text-muted">
        Consigue tres en línea: horizontal, vertical o diagonal.
        <span className="hidden sm:inline"> También puedes usar las teclas 1–9.</span>
      </p>
    </div>
  );
}

function MarkToken({ mark, className }: { mark: 'X' | 'O'; className?: string }) {
  if (mark === 'X') {
    return (
      <svg viewBox="0 0 100 100" className={className} aria-hidden>
        <path d="M25 25 75 75M75 25 25 75" fill="none" stroke="#9D2C49" strokeWidth="23" strokeLinecap="round" />
        <path d="M25 22 75 72M75 22 25 72" fill="none" stroke="#FF9385" strokeWidth="16" strokeLinecap="round" />
        <path d="M29 24 48 43M71 24 52 43" fill="none" stroke="#FFD2C5" strokeWidth="4" strokeLinecap="round" opacity=".8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <circle cx="50" cy="51" r="32" fill="none" stroke="#145B88" strokeWidth="22" />
      <circle cx="50" cy="47" r="31" fill="none" stroke="#52DDF0" strokeWidth="15" />
      <path d="M30 30 A28 28 0 0 1 57 20" fill="none" stroke="#D7FBFF" strokeWidth="4" strokeLinecap="round" opacity=".9" />
    </svg>
  );
}
