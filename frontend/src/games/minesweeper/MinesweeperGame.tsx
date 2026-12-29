import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Flag, FlagTriangleRight, Gauge, Sparkles } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { TurnIndicator } from '../../components/TurnIndicator';
import { useSound } from '../../contexts/SoundContext';

interface Competitor {
  player_id: number;
  status: 'playing' | 'lost' | 'won' | 'abandoned';
  revealed_count: number | null;
  flag_count: number | null;
}

interface MinesweeperState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  difficulty: 'easy' | 'normal' | 'hard';
  board_size?: number;
  board_width?: number;
  board_height?: number;
  mine_count: number;
  safe_cells_total: number;
  your_status: Competitor['status'];
  revealed: number[];
  flags: number[];
  numbers: Record<string, number>;
  players: Competitor[];
  winner_player_id: number | null;
  is_draw: boolean;
  end_reason: 'all_safe' | 'last_survivor' | 'todos_eliminados' | 'mine_hit' | null;
  hit_mine: number | null;
  mine_indices?: number[];
}

const NUMBER_STYLES: Record<number, string> = {
  1: 'text-[#52B6FF]',
  2: 'text-[#42C982]',
  3: 'text-[#FF7568]',
  4: 'text-[#AE8BFF]',
  5: 'text-[#F574B9]',
  6: 'text-[#36CED4]',
  7: 'text-[#EBB72F]',
  8: 'text-[#F4F4F5]',
};

export function MinesweeperGame({ snapshot, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as MinesweeperState | undefined;
  const { play } = useSound();
  const [flagMode, setFlagMode] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const viewerId = snapshot.viewer.player_id;
  const finished = state?.phase === 'finished';
  const active = Boolean(state && !finished && state.your_status === 'playing');
  const revealed = useMemo(() => new Set(state?.revealed ?? []), [state?.revealed]);
  const flags = useMemo(() => new Set(state?.flags ?? []), [state?.flags]);
  const mines = useMemo(() => new Set(state?.mine_indices ?? []), [state?.mine_indices]);
  const competitors = state?.players ?? [];
  if (!state) return null;

  const boardWidth = state.board_width ?? state.board_size ?? 9;
  const boardHeight = state.board_height ?? state.board_size ?? 9;
  const solo = state.player_ids.length === 1;
  const winner = displayPlayer(snapshot, state.winner_player_id);
  const progress = state.revealed.length;
  const flagText = flagMode ? 'Modo bandera: toca una casilla oculta para marcarla.' : 'Modo revelar: busca las casillas seguras.';
  const statusText = finished
    ? state.is_draw
      ? '¡Todas las personas encontraron una mina!'
      : state.end_reason === 'all_safe'
        ? `¡${winner.nickname} despejó el campo primero!`
        : state.end_reason === 'mine_hit'
          ? 'Pisaste una mina. ¡Vuelve a intentarlo!'
          : `¡${winner.nickname} es la última persona en pie!`
    : state.your_status === 'lost'
      ? solo
        ? 'Pisaste una mina. La partida terminó.'
        : 'Pisaste una mina. Observa la carrera desde la banda.'
      : state.your_status === 'abandoned'
        ? 'Ya no participas en esta partida.'
        : `${flagText} ${solo ? 'Encuentra todas las casillas seguras.' : 'Cada quien juega en su propio tablero.'}`;

  const perform = async (type: 'reveal' | 'flag', index: number) => {
    if (!active || pending !== null || revealed.has(index)) return;
    // En modo revelar, tocar una casilla con bandera la desmarca en vez de ignorar el toque.
    const actionType = type === 'reveal' && flags.has(index) ? 'flag' : type;
    setPending(index);
    const result = await onAction(actionType, { index });
    if (result) play(actionType === 'flag' ? 'click' : 'move');
    setPending(null);
  };

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {competitors.map((competitor) => {
          const player = displayPlayer(snapshot, competitor.player_id);
          const isYou = competitor.player_id === viewerId;
          const isWinner = finished && state.winner_player_id === competitor.player_id;
          const statusLabel = isWinner
            ? '¡Ganó!'
            : competitor.status === 'lost'
              ? solo ? 'Pisaste una mina' : 'Eliminado'
              : competitor.status === 'abandoned'
                ? 'Salió de la sala'
                : finished
                  ? 'Partida finalizada'
                  : isYou
                    ? `${competitor.revealed_count ?? 0}/${state.safe_cells_total}`
                    : 'En carrera';
          return (
            <div
              key={competitor.player_id}
              className={clsx(
                'flex min-w-0 items-center gap-2 rounded-[20px] border-2 bg-white/95 p-2 transition-all',
                isWinner && 'border-sun shadow-[0_4px_0_0_#FFE29A]',
                competitor.status === 'lost' && 'border-coral/30 opacity-65',
                !isWinner && competitor.status !== 'lost' && 'border-ink/[0.06]',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} className="!size-8 !text-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-extrabold text-ink">
                  {player.nickname}
                  {player.is_you && <span className="ml-1 text-[9px] text-muted">(Tú)</span>}
                </p>
                <p className={clsx('truncate text-[10px] font-bold', competitor.status === 'lost' ? 'text-coral-dark' : 'text-muted')}>
                  {statusLabel}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <TurnIndicator
        active={active || (finished && state.winner_player_id === viewerId)}
        tone={state.your_status === 'lost' ? 'coral' : 'mint'}
        text={statusText}
        icon={<Sparkles className="size-4 shrink-0" aria-hidden />}
      />

      <div className="mt-4 rounded-[26px] border border-white/[0.08] bg-[#171C2C] p-3 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.8)] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-white/80">
            <Gauge className="size-4 text-mint" aria-hidden />
            Progreso personal
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-white">
              {progress}/{state.safe_cells_total}
            </span>
          </div>
          <span className="text-[11px] font-bold text-white/55">
            {state.mine_count} minas · {boardWidth}×{boardHeight}
          </span>
        </div>
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-mint to-sky transition-[width] duration-300"
            style={{ width: `${Math.min(100, (progress / state.safe_cells_total) * 100)}%` }}
          />
        </div>

        <div className="mx-auto w-full max-w-[510px] overflow-x-auto rounded-[20px] border-2 border-[#373E54] bg-[#232A3D] p-1.5 sm:p-2">
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${boardWidth}, minmax(0, 1fr))`,
              minWidth:
                boardWidth > 20
                  ? `${boardWidth * 23}px`
                  : boardWidth > 9
                    ? `${boardWidth * 28}px`
                    : undefined,
            }}
            role="grid"
            aria-label={`Tablero de Buscaminas ${boardWidth} por ${boardHeight}`}
          >
            {Array.from({ length: boardWidth * boardHeight }, (_, index) => {
              const isOpen = revealed.has(index);
              const isFlagged = flags.has(index);
              const isMine = mines.has(index) || state.hit_mine === index;
              const isHit = state.hit_mine === index;
              const number = state.numbers[String(index)];
              const disabled = !active || pending !== null || isOpen;
              let label = `Fila ${Math.floor(index / boardWidth) + 1}, columna ${(index % boardWidth) + 1}`;
              if (isOpen) label += number === 0 ? ', espacio vacío revelado' : `, ${number} minas alrededor`;
              else if (isFlagged) label += ', marcada con bandera';
              else if (isMine) label += ', mina';
              else label += ', oculta';

              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  aria-label={label}
                  disabled={disabled}
                  onClick={() => void perform(flagMode ? 'flag' : 'reveal', index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    if (!isOpen) void perform('flag', index);
                  }}
                  className={clsx(
                    'grid aspect-square min-w-0 place-items-center rounded-[7px] text-[clamp(0.65rem,3.6vw,1.3rem)] font-black transition-all sm:rounded-[9px]',
                    isOpen
                      ? isMine
                        ? 'bg-coral text-white shadow-inner'
                        : 'bg-[#CBD5E1]/90 shadow-inner'
                      : 'border border-white/10 bg-gradient-to-br from-[#515D78] to-[#374159] text-white shadow-[0_2px_0_0_#20283B] hover:-translate-y-px hover:brightness-125 disabled:hover:translate-y-0',
                    isHit && 'ring-2 ring-coral ring-offset-1 ring-offset-[#171C2C]',
                    isFlagged && !isOpen && 'bg-gradient-to-br from-[#E5B646] to-[#B87A27]',
                  )}
                >
                  {pending === index ? (
                    <Spinner className="size-4 text-white" />
                  ) : isMine && (isOpen || state.hit_mine === index) ? (
                    <span aria-hidden>💣</span>
                  ) : isFlagged && !isOpen ? (
                    <Flag className="size-[58%] fill-current text-[#FFF2BF]" aria-hidden />
                  ) : isOpen && number > 0 ? (
                    <span className={NUMBER_STYLES[number] ?? 'text-ink'}>{number}</span>
                  ) : isMine && finished ? (
                    <span aria-hidden>💣</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            aria-pressed={flagMode}
            disabled={!active || pending !== null}
            onClick={() => setFlagMode((current) => !current)}
            className={clsx(
              'btn btn-sm gap-2',
              flagMode ? 'bg-sun text-ink shadow-[0_4px_0_0_#A46C16]' : 'btn-white',
            )}
          >
            <Flag className="size-4" aria-hidden />
            {flagMode ? 'Volver a revelar' : 'Poner bandera'}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-2 text-xs font-bold text-white/65">
            <FlagTriangleRight className="size-3.5 text-sun" aria-hidden />
            {state.mine_count - state.flags.length} banderas tuyas disponibles
          </span>
        </div>
      </div>

      <p className="mt-3 text-center text-xs font-semibold leading-relaxed text-muted/80">
        {solo
          ? `Despeja las ${state.safe_cells_total} casillas seguras y evita las ${state.mine_count} minas. Los números cuentan cuántas minas tocan cada casilla.`
          : `Todos compiten sobre el mismo campo, con tablero y banderas privados. Despeja las ${state.safe_cells_total} casillas seguras antes que los demás y evita las ${state.mine_count} minas.`}
      </p>
    </div>
  );
}
