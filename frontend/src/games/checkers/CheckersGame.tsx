import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { useSound } from '../../contexts/SoundContext';

interface CheckersPiece {
  p: number;
  k: boolean;
}

interface CheckersMove {
  from: number;
  to: number;
  captured: number | null;
  promotes: boolean;
  capture: boolean;
}

interface CheckersState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  board: Array<CheckersPiece | null>;
  turn_player_id: number | null;
  winner_player_id: number | null;
  is_draw: boolean;
  draw_reason: string | null;
  forced_piece_index: number | null;
  last_move: { from: number; to: number; captured: number | null; promoted: boolean; player_id: number } | null;
  move_count: number;
  ply_without_capture: number;
  forfeited_by: number | null;
  legal_moves: CheckersMove[];
}

const SEAT_STYLES = [
  {
    piece: 'bg-gradient-to-br from-[#FF9A8A] via-[#F86B5B] to-[#D94335] shadow-[inset_0_3px_0_rgba(255,255,255,0.35),inset_0_-4px_0_rgba(120,20,15,0.25),0_3px_6px_rgba(80,40,10,0.3)]',
    crown: 'text-white',
    dot: 'bg-coral',
    label: 'Fichas coral',
    soft: 'bg-coral-soft text-[#A93027]',
  },
  {
    piece: 'bg-gradient-to-br from-[#8FB4FF] via-[#5A83F5] to-[#3558CF] shadow-[inset_0_3px_0_rgba(255,255,255,0.35),inset_0_-4px_0_rgba(15,25,100,0.28),0_3px_6px_rgba(40,40,90,0.3)]',
    crown: 'text-white',
    dot: 'bg-[#5A83F5]',
    label: 'Fichas azules',
    soft: 'bg-sky-soft text-[#0F6E8E]',
  },
];

export function CheckersGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as CheckersState | undefined;
  const { play } = useSound();
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const previousTurn = useRef<number | null>(null);

  const viewerId = snapshot.viewer.player_id;
  const finished = state?.phase === 'finished';
  const isMyTurn = Boolean(state && !finished && state.turn_player_id === viewerId);

  useEffect(() => {
    if (!state) return;
    const turn = state.turn_player_id;
    if (state.forced_piece_index !== null && turn === viewerId) {
      setSelected(state.forced_piece_index);
    } else if (turn !== previousTurn.current) {
      setSelected(null);
    }
    previousTurn.current = turn;
  }, [state, viewerId]);

  const movableFrom = useMemo(() => {
    if (!state || !isMyTurn) return new Set<number>();
    return new Set((state.legal_moves ?? []).map((move) => move.from));
  }, [state, isMyTurn]);

  if (!state) return null;

  const mySeat = state.player_ids.indexOf(viewerId);
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const winner = displayPlayer(snapshot, state.winner_player_id);
  const allCaptures = (state.legal_moves ?? []).length > 0 && (state.legal_moves ?? []).every((move) => move.capture);
  const targets = selected !== null ? (state.legal_moves ?? []).filter((move) => move.from === selected) : [];
  const targetMap = new Map(targets.map((move) => [move.to, move]));

  const handleCell = async (index: number) => {
    if (!isMyTurn || pending) return;
    const piece = state.board[index];
    if (piece && piece.p === viewerId) {
      if (movableFrom.has(index)) {
        if (selected === index && state.forced_piece_index === null) {
          setSelected(null);
        } else {
          setSelected(index);
        }
        play('click');
      }
      return;
    }
    if (selected !== null && targetMap.has(index)) {
      setPending(true);
      const move = targetMap.get(index)!;
      const ok = await onAction('move', { from: selected, to: index });
      if (ok) play(move.capture ? 'match' : 'move');
      setPending(false);
      return;
    }
    if (selected !== null && state.forced_piece_index === null) {
      setSelected(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="mb-4 grid grid-cols-2 gap-3">
        {state.player_ids.map((playerId, seat) => {
          const player = displayPlayer(snapshot, playerId);
          const style = SEAT_STYLES[seat] ?? SEAT_STYLES[0];
          const pieces = state.board.filter((cell) => cell && cell.p === playerId);
          const kings = pieces.filter((cell) => cell?.k).length;
          const isTurn = !finished && state.turn_player_id === playerId;
          const isWinner = finished && !state.is_draw && state.winner_player_id === playerId;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2 rounded-[22px] border-2 bg-white p-2.5 transition-all sm:gap-3 sm:rounded-[24px] sm:p-4',
                isTurn && 'border-sun shadow-[0_5px_0_0_#FFE29A]',
                isWinner && 'border-sun bg-sun-soft/60 shadow-[0_5px_0_0_#FFE29A]',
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
                    {pieces.length} fichas{kings > 0 ? ` · ${kings} ${kings === 1 ? 'reina' : 'reinas'}` : ''}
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
              ? '¡Tablas! Ninguno pudo imponerse en el tablero.'
              : `¡${winner.nickname} gana la partida de damas!`
            : isMyTurn
              ? state.forced_piece_index !== null
                ? '¡Puedes seguir comiendo! Salta de nuevo con la misma ficha.'
                : selected !== null
                  ? targets.length > 0
                    ? 'Elige una casilla resaltada para mover. Toca otra vez la ficha para deseleccionarla.'
                    : 'Esa ficha no tiene movimientos disponibles. Elige otra.'
                  : allCaptures
                    ? '¡Captura obligatoria! Elige una ficha resaltada y salta.'
                    : '¡Tu turno! Toca una ficha y luego su casilla de destino.'
              : `Turno de ${turnPlayer.nickname}${turnPlayer.online ? '' : ' (desconectado)'}…`
        }
        icon={isMyTurn ? <span aria-hidden>♟️</span> : undefined}
      />

      <div className="relative mx-auto mt-4 w-full max-w-[420px]">
        <div className="rounded-[28px] bg-gradient-to-br from-[#E2B072] to-[#C88E4E] p-2 shadow-[0_10px_0_0_#9C6A36,0_24px_40px_-20px_rgba(43,36,64,0.5)] sm:p-2.5">
          <div className="grid grid-cols-8 overflow-hidden rounded-[18px]" role="grid" aria-label="Tablero de damas">
            {state.board.map((cell, index) => {
              const row = Math.floor(index / 8);
              const col = index % 8;
              const darkSquare = (row + col) % 2 === 1;
              const piece = cell;
              const pieceSeat = piece ? state.player_ids.indexOf(piece.p) : -1;
              const pieceStyle = pieceSeat >= 0 ? SEAT_STYLES[pieceSeat] ?? SEAT_STYLES[0] : null;
              const canSelect = isMyTurn && Boolean(piece) && piece!.p === viewerId && movableFrom.has(index);
              const destination = targetMap.get(index);
              const isLastFrom = (state.last_move?.from ?? -1) === index;
              const isLastTo = (state.last_move?.to ?? -1) === index;
              const isForced = isMyTurn && state.forced_piece_index === index;
              const owner = piece ? displayPlayer(snapshot, piece.p) : null;

              const label = piece && owner
                ? `Fila ${row + 1}, columna ${col + 1}: ${piece.k ? 'reina' : 'ficha'} de ${owner.nickname}`
                : `Fila ${row + 1}, columna ${col + 1}: casilla libre`;

              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  disabled={!isMyTurn || finished || pending}
                  onClick={() => handleCell(index)}
                  aria-label={label}
                  className={clsx(
                    'relative grid aspect-square place-items-center transition-colors',
                    darkSquare ? 'bg-[#D89A5B]' : 'bg-[#FFF1DA]',
                    isMyTurn && !finished && (canSelect || (selected !== null && destination)) && 'cursor-pointer',
                    isLastFrom && 'after:absolute after:inset-0 after:bg-white/20',
                    isLastTo && 'after:absolute after:inset-0 after:bg-sun/25',
                    selected === index && 'after:absolute after:inset-0 after:bg-sun/35',
                  )}
                >
                  {isForced && selected !== index && (
                    <span className="absolute inset-1 animate-pulse rounded-xl ring-[3px] ring-sun" aria-hidden />
                  )}
                  {canSelect && selected !== index && (
                    <span className="absolute inset-1 rounded-xl border-2 border-dashed border-white/55" aria-hidden />
                  )}
                  {piece && pieceStyle && (
                    <span
                      aria-hidden
                      className={clsx(
                        'relative z-10 grid size-[76%] place-items-center rounded-full transition-transform duration-150',
                        pieceStyle.piece,
                        canSelect && 'hover:scale-105',
                        selected === index && 'scale-105 ring-[3px] ring-sun ring-offset-1 ring-offset-[#D89A5B]',
                      )}
                    >
                      <span className="pointer-events-none absolute inset-[10%] rounded-full border border-white/35" />
                      <span className="pointer-events-none absolute left-[20%] top-[14%] h-[22%] w-[42%] -rotate-[35deg] rounded-full bg-white/45 blur-[1px]" />
                      {!piece.k && (
                        <svg viewBox="0 0 32 32" className="pointer-events-none absolute size-[28%] opacity-20" aria-hidden>
                          <path d="m16 4 3.2 8.8L28 16l-8.8 3.2L16 28l-3.2-8.8L4 16l8.8-3.2L16 4Z" fill="white" />
                        </svg>
                      )}
                      {piece.k && (
                        <Crown className={clsx('relative z-10 size-[54%] drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]', pieceStyle.crown)} strokeWidth={2.6} fill="currentColor" />
                      )}
                    </span>
                  )}
                  {destination && (
                    <span
                      aria-hidden
                      className={clsx(
                        'absolute z-20 grid place-items-center rounded-full',
                        destination.capture
                          ? 'size-[38%] animate-pulse bg-coral ring-4 ring-white/70'
                          : 'size-[30%] bg-mint ring-4 ring-white/70',
                      )}
                    >
                      {destination.capture && <span className="text-[11px] font-black text-white">×</span>}
                    </span>
                  )}
                  {pending && selected === index && (
                    <Spinner className="absolute z-30 size-5 text-ink/60" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-sm font-semibold leading-relaxed text-muted">
        Avanza en diagonal. Las capturas son obligatorias y, si puedes seguir comiendo, continúas con la misma ficha.
        Corona una reina al llegar a la última fila.
      </p>
      <p className="mt-1 text-center text-xs font-bold text-muted/75">
        {mySeat === 0 ? 'Juegas con las fichas coral (empiezas abajo).' : 'Juegas con las fichas azules (empiezas arriba).'}
      </p>
    </div>
  );
}
