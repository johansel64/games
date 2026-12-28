import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Crown, RotateCw, ShieldAlert, Sparkles } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { TurnIndicator } from '../../components/TurnIndicator';
import { useSound } from '../../contexts/SoundContext';

type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';

interface ChessPiece {
  p: number;
  t: PieceType;
}

interface ChessMove {
  from: number;
  to: number;
  captured: number | null;
  promotion: PieceType | null;
  castle: 'king' | 'queen' | null;
}

interface ChessState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  board: Array<ChessPiece | null>;
  turn_player_id: number | null;
  winner_player_id: number | null;
  is_draw: boolean;
  draw_reason: string | null;
  end_reason: string | null;
  in_check: boolean;
  legal_moves: ChessMove[];
  last_move: { from: number; to: number; player_id: number; promotion: PieceType | null } | null;
}

const PIECES: Record<PieceType, { white: string; black: string; name: string }> = {
  K: { white: '♔', black: '♚', name: 'rey' },
  Q: { white: '♕', black: '♛', name: 'reina' },
  R: { white: '♖', black: '♜', name: 'torre' },
  B: { white: '♗', black: '♝', name: 'alfil' },
  N: { white: '♘', black: '♞', name: 'caballo' },
  P: { white: '♙', black: '♟', name: 'peón' },
};

const PROMOTION_LABELS: Record<PieceType, string> = {
  Q: 'Reina',
  R: 'Torre',
  B: 'Alfil',
  N: 'Caballo',
  K: 'Rey',
  P: 'Peón',
};

function squareName(index: number): string {
  return `${String.fromCharCode(97 + (index % 8))}${8 - Math.floor(index / 8)}`;
}

export function ChessGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as ChessState | undefined;
  const { play } = useSound();
  const [selected, setSelected] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<{ from: number; to: number } | null>(null);
  const [pending, setPending] = useState(false);

  const viewerId = snapshot.viewer.player_id;
  const finished = state?.phase === 'finished';
  const isMyTurn = Boolean(state && !finished && state.turn_player_id === viewerId);
  const mySeat = state?.player_ids.indexOf(viewerId) ?? 0;
  const indices = useMemo(
    () => Array.from({ length: 64 }, (_, visualIndex) => (mySeat === 1 ? 63 - visualIndex : visualIndex)),
    [mySeat],
  );
  const movesFrom = useMemo(
    () => (selected === null ? [] : (state?.legal_moves ?? []).filter((move) => move.from === selected)),
    [selected, state?.legal_moves],
  );
  const targetMoves = useMemo(() => {
    const targets = new Map<number, ChessMove[]>();
    for (const move of movesFrom) {
      targets.set(move.to, [...(targets.get(move.to) ?? []), move]);
    }
    return targets;
  }, [movesFrom]);

  if (!state) return null;

  const winner = displayPlayer(snapshot, state.winner_player_id);
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const promotionMoves = promotion
    ? state.legal_moves.filter((move) => move.from === promotion.from && move.to === promotion.to && move.promotion)
    : [];

  const sendMove = async (move: ChessMove) => {
    setPending(true);
    setPromotion(null);
    const result = await onAction('move', {
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    });
    if (result) {
      play(move.captured !== null ? 'match' : 'move');
      setSelected(null);
    }
    setPending(false);
  };

  const handleCell = (index: number) => {
    if (!isMyTurn || pending || promotion) return;
    const piece = state.board[index];
    if (selected !== null) {
      const options = targetMoves.get(index);
      if (options?.length) {
        const promotionMove = options.find((move) => move.promotion);
        if (promotionMove) {
          setPromotion({ from: selected, to: index });
        } else {
          void sendMove(options[0]);
        }
        return;
      }
    }
    if (piece?.p === viewerId) {
      const canMove = state.legal_moves.some((move) => move.from === index);
      setSelected(canMove ? (selected === index ? null : index) : null);
      play('click');
    } else {
      setSelected(null);
    }
  };

  const resultText = finished
    ? state.is_draw
      ? state.draw_reason === 'stalemate'
        ? '¡Tablas por ahogado!'
        : '¡Partida en tablas!'
      : `¡${winner.nickname} gana por ${state.end_reason === 'abandono' ? 'abandono' : 'jaque mate'}!`
    : isMyTurn
      ? state.in_check
        ? '¡Jaque! Mueve o protege tu rey.'
        : selected !== null
          ? 'Elige una casilla resaltada para mover.'
          : 'Tu turno. Selecciona una pieza y su destino.'
      : `Turno de ${turnPlayer.nickname}…`;

  return (
    <div className="mx-auto w-full max-w-[620px]">
      <div className="mb-4 grid grid-cols-2 gap-3">
        {state.player_ids.map((playerId, seat) => {
          const player = displayPlayer(snapshot, playerId);
          const isTurn = !finished && state.turn_player_id === playerId;
          const isWinner = finished && !state.is_draw && state.winner_player_id === playerId;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-0 items-center gap-2 rounded-[22px] border-2 bg-white p-2.5 transition-all sm:gap-3 sm:p-4',
                isTurn && 'border-sun shadow-[0_5px_0_0_#FFE29A]',
                isWinner && 'border-sun bg-sun-soft/60 shadow-[0_5px_0_0_#FFE29A]',
                !isTurn && !isWinner && 'border-ink/[0.06]',
              )}
            >
              <Avatar avatar={player.avatar} size="sm" online={player.online} className="sm:size-12 sm:text-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-ink sm:text-base">
                  {player.nickname}
                  {player.is_you && <span className="ml-1 text-[10px] font-bold text-muted">(Tú)</span>}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-bold text-muted">
                  {seat === 0 ? '♙ Blancas' : '♟ Negras'}
                  {isWinner && ' · ¡Ganó!'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <TurnIndicator
        active={isMyTurn || (finished && Boolean(state.winner_player_id === viewerId))}
        tone={state.in_check && isMyTurn ? 'coral' : 'sun'}
        text={resultText}
        icon={
          state.in_check && isMyTurn ? (
            <ShieldAlert className="size-5 shrink-0" aria-hidden />
          ) : isMyTurn ? (
            <Crown className="size-5 shrink-0" aria-hidden />
          ) : undefined
        }
      />

      <div className="relative mx-auto mt-4 w-full max-w-[520px]">
        <div className="rounded-[26px] border-[5px] border-[#76513A] bg-[#C49A6C] p-1.5 shadow-[0_10px_0_0_#5A3D2D,0_24px_40px_-20px_rgba(43,36,64,0.65)] sm:p-2">
          <div className="grid grid-cols-8 overflow-hidden rounded-[16px]" role="grid" aria-label="Tablero de ajedrez">
            {indices.map((index) => {
              const row = Math.floor(index / 8);
              const col = index % 8;
              const piece = state.board[index];
              const ownPiece = piece?.p === viewerId;
              const destinations = targetMoves.get(index) ?? [];
              const isSelected = selected === index;
              const isLastMove = state.last_move?.from === index || state.last_move?.to === index;
              const inCheckKing = state.in_check && state.turn_player_id === piece?.p && piece?.t === 'K';
              const ownerSeat = piece ? state.player_ids.indexOf(piece.p) : 0;
              const squareColor = (row + col) % 2 === 0 ? 'light' : 'dark';
              const label = piece
                ? `${squareName(index)}, ${PIECES[piece.t].name} ${ownerSeat === 0 ? 'blanco' : 'negro'} de ${displayPlayer(snapshot, piece.p).nickname}`
                : `${squareName(index)}, casilla vacía`;

              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  aria-label={label}
                  disabled={!isMyTurn || pending || Boolean(promotion)}
                  onClick={() => handleCell(index)}
                  className={clsx(
                    'relative grid aspect-square place-items-center transition-colors',
                    squareColor === 'light' ? 'bg-[#F1D9B5]' : 'bg-[#8D6049]',
                    isMyTurn && (ownPiece || destinations.length > 0) && 'cursor-pointer hover:brightness-110',
                    isLastMove && 'after:absolute after:inset-0 after:bg-[#F6CE55]/35',
                    isSelected && 'after:absolute after:inset-0 after:bg-[#F8D24E]/55',
                    inCheckKing && 'bg-[#F0706A] shadow-[inset_0_0_0_4px_#C43D3D]',
                  )}
                >
                  {isLastMove && <span className="absolute inset-0 ring-2 ring-inset ring-sun/60" aria-hidden />}
                  {ownPiece && isMyTurn && (
                    <span className="absolute inset-[8%] rounded-lg border border-dashed border-sun/75" aria-hidden />
                  )}
                  {piece && (
                    <span
                      aria-hidden
                      className={clsx(
                        'relative z-10 select-none text-[clamp(1.6rem,9vw,3.8rem)] leading-none drop-shadow-[0_3px_2px_rgba(0,0,0,0.4)] transition-transform',
                        ownerSeat === 0 ? 'text-[#FFFDF4]' : 'text-[#222631]',
                        ownPiece && isMyTurn && 'hover:scale-110',
                        isSelected && 'scale-110',
                      )}
                    >
                      {PIECES[piece.t][ownerSeat === 0 ? 'white' : 'black']}
                    </span>
                  )}
                  {!piece && destinations.length > 0 && (
                    <span
                      aria-hidden
                      className={clsx(
                        'absolute z-20 rounded-full',
                        destinations[0].captured !== null
                          ? 'inset-[12%] border-[3px] border-coral/80 bg-coral/20'
                          : 'size-[24%] bg-mint/80 ring-2 ring-white/80',
                      )}
                    />
                  )}
                  {piece && destinations.some((move) => move.captured !== null) && (
                    <span
                      aria-hidden
                      className="absolute inset-[8%] z-20 rounded-full border-[3px] border-coral/80 bg-coral/20"
                    />
                  )}
                  {pending && isSelected && <Spinner className="absolute z-30 size-5 text-ink/60" />}
                </button>
              );
            })}
          </div>
        </div>

        {promotion && (
          <div className="absolute inset-x-4 top-1/2 z-40 -translate-y-1/2 rounded-[24px] border-2 border-sun/60 bg-[#171B2A]/95 p-4 text-center shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur">
            <p className="font-display text-lg font-bold text-white">Elige tu promoción</p>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {promotionMoves.map((move) => (
                <button
                  key={move.promotion}
                  type="button"
                  disabled={pending}
                  onClick={() => void sendMove(move)}
                  className="rounded-2xl border border-white/10 bg-white/10 p-2 text-white transition hover:-translate-y-0.5 hover:bg-sun/20 disabled:opacity-50"
                  aria-label={`Promocionar a ${PROMOTION_LABELS[move.promotion!]}`}
                >
                  <span className="block text-3xl">{PIECES[move.promotion!][mySeat === 0 ? 'white' : 'black']}</span>
                  <span className="mt-1 block text-[10px] font-extrabold">{PROMOTION_LABELS[move.promotion!]}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPromotion(null)} className="mt-3 text-xs font-bold text-white/70 hover:text-white">
              Cancelar
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5">
          <Sparkles className="size-3.5 text-sun" aria-hidden />
          Enroque · captura al paso · promoción
        </span>
        {state.last_move && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5">
            <RotateCw className="size-3.5" aria-hidden />
            {squareName(state.last_move.from)} → {squareName(state.last_move.to)}
            {state.last_move.promotion ? ` · ${PROMOTION_LABELS[state.last_move.promotion]}` : ''}
          </span>
        )}
      </div>
      <p className="mt-3 text-center text-xs font-semibold leading-relaxed text-muted/80">
        Las blancas juegan primero. Protege a tu rey y da jaque mate; las tablas se reconocen por ahogado,
        repetición, regla de 50 jugadas o material insuficiente.
      </p>
    </div>
  );
}
