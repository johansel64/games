import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Kbd } from '../../components/Kbd';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { useGameKeys } from '../../hooks/useGameKeys';
import { useSound } from '../../contexts/SoundContext';

const ROWS = 6;
const COLS = 7;

interface ConnectFourState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  board: Array<number | null>;
  turn_player_id: number | null;
  winner_player_id: number | null;
  winning_line: number[] | null;
  is_draw: boolean;
  move_count: number;
  last_move: { index: number; row: number; column: number; player_id: number } | null;
  forfeited_by: number | null;
}

const SEAT_STYLES = [
  {
    piece: 'bg-gradient-to-br from-[#FFE680] via-[#FFD13D] to-[#FFB800]',
    soft: 'bg-sun-soft text-[#8A5C00]',
    dot: 'bg-sun',
    label: 'Fichas amarillas',
  },
  {
    piece: 'bg-gradient-to-br from-[#FFA093] via-[#FF7568] to-[#F24B3F]',
    soft: 'bg-coral-soft text-[#A93027]',
    dot: 'bg-coral',
    label: 'Fichas coral',
  },
];

export function ConnectFourGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as ConnectFourState | undefined;
  const { play } = useSound();
  const [pendingColumn, setPendingColumn] = useState<number | null>(null);

  const landingRows = useMemo(() => {
    const rows: Array<number | null> = Array(COLS).fill(null);
    if (!state) return rows;
    for (let col = 0; col < COLS; col++) {
      for (let row = ROWS - 1; row >= 0; row--) {
        if (state.board[row * COLS + col] === null) {
          rows[col] = row;
          break;
        }
      }
    }
    return rows;
  }, [state]);

  const viewerId = snapshot.viewer.player_id;
  const finished = Boolean(state && state.phase === 'finished');
  const isMyTurn = Boolean(state && !finished && state.turn_player_id === viewerId);

  const dropInColumn = async (column: number) => {
    if (!state || !isMyTurn || pendingColumn !== null || landingRows[column] === null) return;
    setPendingColumn(column);
    const ok = await onAction('move', { column });
    if (ok) play('move');
    setPendingColumn(null);
  };

  useGameKeys((key) => {
    if (!state || !isMyTurn || pendingColumn !== null) return false;
    if (!/^[1-7]$/.test(key)) return false;
    const column = Number(key) - 1;
    if (landingRows[column] === null) return false;
    void dropInColumn(column);
    return true;
  });

  if (!state) return null;

  const mySeat = state.player_ids.indexOf(viewerId);
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const winning = state.winning_line ?? [];

  return (
    <div className="mx-auto w-full max-w-[580px]">
      <div className="mb-4 grid grid-cols-2 gap-3">
        {state.player_ids.map((playerId, seat) => {
          const player = displayPlayer(snapshot, playerId);
          const style = SEAT_STYLES[seat] ?? SEAT_STYLES[0];
          const isTurn = !finished && state.turn_player_id === playerId;
          const isWinner = finished && state.winner_player_id === playerId && !state.is_draw;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2 rounded-[22px] border-2 bg-white p-2.5 transition-all sm:gap-3 sm:rounded-[24px] sm:p-4',
                isTurn && 'border-sun shadow-[0_5px_0_0_#FFE29A]',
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
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] font-bold text-muted sm:text-xs">
                  <span className={clsx('size-2.5 shrink-0 rounded-full', style.dot)} aria-hidden />
                  <span className="truncate">
                    {style.label}
                    {isWinner && ' · ¡Ganó!'}
                  </span>
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <TurnIndicator
        active={isMyTurn}
        tone="sun"
        text={
          finished
            ? state.is_draw
              ? '¡Empate! El tablero se llenó sin cuatro en línea.'
              : `¡${displayPlayer(snapshot, state.winner_player_id).nickname} conecta cuatro y gana!`
            : isMyTurn
              ? '¡Tu turno! Toca una columna para soltar tu ficha.'
              : `Turno de ${turnPlayer.nickname}${turnPlayer.online ? '' : ' (desconectado)'}…`
        }
        icon={isMyTurn ? <span aria-hidden>👇</span> : undefined}
      />

      <div className="relative mx-auto mt-4 w-full max-w-[480px]">
        <div className="rounded-[32px] bg-gradient-to-b from-[#5877FA] to-[#3F5AD9] p-2.5 shadow-[0_10px_0_0_#2D43B3] ring-4 ring-white/45 sm:p-3.5">
          <div className="mb-2 grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {Array.from({ length: COLS }, (_, col) => {
              const canPlay = isMyTurn && pendingColumn === null && landingRows[col] !== null;
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => void dropInColumn(col)}
                  disabled={!canPlay}
                  aria-label={`Soltar ficha en columna ${col + 1} desde la cabecera`}
                  title={`Soltar en columna ${col + 1}`}
                  className="flex flex-col items-center gap-1 rounded-2xl py-1 transition enabled:cursor-pointer enabled:hover:bg-white/15 disabled:cursor-default"
                >
                  <Kbd
                    className={clsx(
                      'pointer-events-none hidden sm:inline-grid',
                      canPlay ? 'text-ink' : 'opacity-45',
                    )}
                  >
                    {col + 1}
                  </Kbd>
                  <ChevronDown
                    className={clsx(
                      'pointer-events-none size-5 transition sm:size-6',
                      canPlay ? 'text-white' : 'text-white/25',
                    )}
                    strokeWidth={3}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5" role="grid" aria-label="Tablero de cuatro en línea">
            {state.board.map((cell, index) => {
              const row = Math.floor(index / COLS);
              const col = index % COLS;
              const seat = cell !== null ? state.player_ids.indexOf(cell) : -1;
              const pieceStyle = SEAT_STYLES[seat] ?? SEAT_STYLES[0];
              const isWinningCell = finished && winning.includes(index);
              const isLastMove = state.last_move?.index === index && state.last_move?.player_id === cell;
              const canPlayColumn = isMyTurn && pendingColumn === null && landingRows[col] !== null;
              const showGhost = canPlayColumn && cell === null && landingRows[col] === row;
              const isPendingColumn = pendingColumn === col;
              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  onClick={() => dropInColumn(col)}
                  disabled={!canPlayColumn}
                  aria-keyshortcuts={isMyTurn && landingRows[col] !== null ? String(col + 1) : undefined}
                  aria-label={
                    cell !== null
                      ? `Columna ${col + 1}, fila ${row + 1}, ficha de ${displayPlayer(snapshot, cell).nickname}`
                      : `Soltar ficha en columna ${col + 1}`
                  }
                  className={clsx(
                    'group relative grid aspect-square place-items-center rounded-full bg-white/95 shadow-[inset_0_4px_6px_rgba(20,34,105,0.25)] transition',
                    canPlayColumn && 'cursor-pointer hover:bg-white',
                    !canPlayColumn && 'cursor-default',
                    isWinningCell && 'win-cell',
                  )}
                >
                  {showGhost && (
                    <span
                      className={clsx(
                        'pointer-events-none absolute size-[78%] rounded-full opacity-0 transition-opacity duration-150 group-hover:opacity-55',
                        mySeat === 0 ? 'bg-gradient-to-br from-[#FFE680] to-[#FFB800]' : 'bg-gradient-to-br from-[#FFA093] to-[#F24B3F]',
                      )}
                      aria-hidden
                    />
                  )}
                  {isPendingColumn && cell === null && landingRows[col] === row && (
                    <Spinner className="size-5 text-sky-dark/70" />
                  )}
                  {cell !== null && (
                    <span
                      className={clsx(
                        'relative size-[82%] rounded-full ring-[3px] ring-white/35 shadow-[inset_0_-5px_0_rgba(0,0,0,0.13),inset_0_4px_0_rgba(255,255,255,0.3),0_4px_8px_rgba(18,28,82,0.35)]',
                        pieceStyle.piece,
                        isLastMove && 'piece-drop',
                      )}
                      aria-hidden
                    >
                      <span className="absolute left-[22%] top-[16%] size-[24%] rounded-full bg-white/45 blur-[1px]" />
                      <svg viewBox="0 0 32 32" className="absolute inset-[20%] size-[60%] opacity-20" aria-hidden>
                        <path d="m16 3 3.2 9.8L29 16l-9.8 3.2L16 29l-3.2-9.8L3 16l9.8-3.2L16 3Z" fill="white" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-5 text-center text-sm font-semibold text-muted">
        Conecta cuatro fichas en línea: horizontal, vertical o diagonal.
        <span className="hidden sm:inline"> Teclas 1–7 para soltar en cada columna.</span>
      </p>
    </div>
  );
}
