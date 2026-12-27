import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Circle, X } from 'lucide-react';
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

  useEffect(() => {
    if (!state) return;
    const previous = previousBoard.current;
    if (state.board.every((cell) => cell === null)) {
      setLastMove(null);
    } else if (previous) {
      const changed = state.board.findIndex((cell, index) => cell !== null && cell !== previous[index]);
      if (changed >= 0) setLastMove(changed);
    }
    previousBoard.current = state.board;
  }, [state]);

  const viewerId = snapshot.viewer.player_id;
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
                  'grid size-8 shrink-0 place-items-center rounded-xl sm:size-10 sm:rounded-2xl',
                  symbol === 'X' ? 'bg-coral-soft text-coral' : 'bg-sky-soft text-sky-dark',
                )}
              >
                {symbol === 'X' ? (
                  <X className="size-5 sm:size-6" strokeWidth={3.4} aria-hidden />
                ) : (
                  <Circle className="size-4 sm:size-5" strokeWidth={3.4} aria-hidden />
                )}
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

      <div className="relative mx-auto mt-4 w-full max-w-[420px] rounded-[34px] border border-ink/[0.06] bg-white p-3 shadow-card sm:p-4">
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
                  'relative grid aspect-square place-items-center rounded-[24px] border-2 border-transparent bg-cream transition-all duration-200',
                  canPlay && 'cursor-pointer hover:-translate-y-0.5 hover:border-coral/30 hover:bg-coral-soft/45 active:translate-y-0',
                  !isMyTurn && !finished && 'cursor-default opacity-90',
                  cell !== null && 'bg-white/[0.04]',
                  lastMove === index && cell !== null && !finished && 'border-coral/35 bg-coral-soft/60',
                  isWinningCell && 'win-cell border-sun bg-sun-soft',
                  shake === index && 'animate-shake border-coral/50 bg-coral-soft',
                )}
              >
                {cell === null && isMyTurn && !finished && pending === null && (
                  <Kbd className="absolute left-2 top-2 hidden opacity-75 sm:inline-grid">{index + 1}</Kbd>
                )}
                {pending === index && <Spinner className="size-8 text-coral/70" />}
                {cellPlayer === 'X' && pending !== index && (
                  <X
                    className="animate-pop-in size-14 text-coral sm:size-[68px]"
                    strokeWidth={3.3}
                    aria-hidden
                  />
                )}
                {cellPlayer === 'O' && pending !== index && (
                  <Circle
                    className="animate-pop-in size-12 text-sky-dark sm:size-[58px]"
                    strokeWidth={3.3}
                    aria-hidden
                  />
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
