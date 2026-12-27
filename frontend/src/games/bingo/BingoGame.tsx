import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import confetti from 'canvas-confetti';
import {
  Check,
  Crown,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import type { BingoPublicState } from '../../types';
import {
  BINGO_LETTERS,
  BINGO_MODALITIES,
  bingoLetterForNumber,
  bingoModalityLabel,
  type BingoLetter,
} from '../../lib/bingo';
import { Avatar } from '../../components/Avatar';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface BingoState extends BingoPublicState {
  player_ids: number[];
  last_drawn_at: number | null;
  draw_interval_ms: number;
  your_card: Array<number | null> | null;
  your_marks: number[];
  modality_catalog: Array<{ id: string; label: string; description: string }>;
}

const LETTER_STYLES: Record<BingoLetter, string> = {
  B: 'from-[#fb7185] to-[#be123c] shadow-[0_10px_0_0_#7f1d1d]',
  I: 'from-[#38bdf8] to-[#0284c7] shadow-[0_10px_0_0_#075985]',
  N: 'from-[#34d399] to-[#059669] shadow-[0_10px_0_0_#065f46]',
  G: 'from-[#fbbf24] to-[#d97706] shadow-[0_10px_0_0_#92400e]',
  O: 'from-[#a78bfa] to-[#7c3aed] shadow-[0_10px_0_0_#4c1d95]',
};

const LETTER_CHIP: Record<BingoLetter, string> = {
  B: 'bg-coral-soft text-coral-dark',
  I: 'bg-sky-soft text-sky-dark',
  N: 'bg-mint-soft text-mint-dark',
  G: 'bg-sun-soft text-sun-dark',
  O: 'bg-grape-soft text-grape-dark',
};

export function BingoGame({ snapshot, clockOffset, onAction, onUpdateBingoHelp }: GameComponentProps) {
  const state = snapshot.session?.state as BingoState | undefined;
  const { play } = useSound();
  const [pending, setPending] = useState<string | null>(null);
  const [helpPending, setHelpPending] = useState(false);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [cardNotice, setCardNotice] = useState<string | null>(null);
  const [shakeIndex, setShakeIndex] = useState<number | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const noticeTimer = useRef<number | null>(null);
  const celebrateTimer = useRef<number | null>(null);
  const previousNumber = useRef<number | null>(state?.last_number ?? null);
  const previousWinnerKey = useRef<string>('');

  const activeAuto = Boolean(state && state.phase === 'playing' && state.auto_draw && !state.paused && state.next_draw_at);
  const { remainingMs } = useCountdown(activeAuto ? state?.next_draw_at ?? null : null, clockOffset);

  useEffect(
    () => () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
      if (celebrateTimer.current !== null) window.clearTimeout(celebrateTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!state) return;
    if (previousNumber.current !== null && state.last_number !== null && state.last_number !== previousNumber.current) {
      play('move');
    }
    previousNumber.current = state.last_number ?? null;
  }, [state?.last_number, state, play]);

  const roundWinnersKey = state ? `${state.round_index}-${state.phase}-${state.round_winners.join(',')}` : '';
  useEffect(() => {
    if (!state) return;
    const hasWinner = state.round_winners.length > 0 && (state.phase === 'round_finished' || state.phase === 'finished');
    if (hasWinner && previousWinnerKey.current !== roundWinnersKey) {
      previousWinnerKey.current = roundWinnersKey;
      setCelebrating(true);
      play('win');
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        confetti({ particleCount: 90, spread: 85, startVelocity: 44, origin: { y: 0.45 }, zIndex: 105 });
      }
      if (celebrateTimer.current !== null) window.clearTimeout(celebrateTimer.current);
      celebrateTimer.current = window.setTimeout(() => setCelebrating(false), 2800);
    } else if (!hasWinner) {
      previousWinnerKey.current = roundWinnersKey;
    }
  }, [state, roundWinnersKey, play]);

  const players = useMemo(() => {
    if (!state) return [];
    return state.player_ids.map((id) => ({
      ...displayPlayer(snapshot, id),
      online: snapshot.players.find((player) => player.id === id)?.online ?? false,
      score: Number(state.scores[String(id)] ?? state.scores[id as unknown as string] ?? 0),
    }));
  }, [snapshot, state]);

  if (!state) return null;

  const viewerId = snapshot.viewer.player_id;
  const hostId = state.host_player_id;
  const host = displayPlayer(snapshot, hostId);
  const isHost = viewerId === hostId;
  const phase = state.phase;
  const finished = phase === 'finished';
  const roundFinished = phase === 'round_finished';
  const playing = phase === 'playing';
  const drawnSet = new Set(state.drawn);
  const marksSet = new Set([12, ...state.your_marks]);
  const card = state.your_card ?? [];
  const lastNumber = state.last_number;
  const lastLetter = lastNumber !== null ? bingoLetterForNumber(lastNumber) : null;
  const currentModality = state.current_modality ?? state.modalities[state.round_index] ?? 'linea_horizontal';
  const currentModalityLabel = bingoModalityLabel(currentModality);
  const nextModality = state.modalities[state.round_index + 1] ?? null;
  const highlightCalled = snapshot.settings?.bingo_highlight_called === true;
  const busy = pending !== null || pendingIndex !== null || helpPending;
  const winnerPlayers = state.round_winners.map((id) => displayPlayer(snapshot, id));
  const lastWinnersNames = winnerPlayers.map((player) => player.nickname).join(' y ');
  const roundHistory = state.rounds_history ?? [];
  const history = [...state.drawn].reverse();
  const yourMarksCount = Math.max(0, marksSet.size - 1);
  const autoSeconds = activeAuto ? Math.max(1, Math.ceil(remainingMs / 1000)) : null;
  const allNumbersDrawn = state.drawn.length >= 75;
  const cardPlayer = displayPlayer(snapshot, viewerId);

  const showNotice = (message: string) => {
    setCardNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setCardNotice(null), 2600);
  };

  const runAction = async (key: string, type: string, payload: Record<string, unknown> = {}) => {
    if (busy) return null;
    setPending(key);
    const result = await onAction(type, payload);
    setPending(null);
    return result;
  };

  const drawNumber = async () => {
    const result = await runAction('draw', 'draw');
    if (result) play('click');
  };

  const toggleAuto = async () => {
    await runAction('auto', 'auto', { enabled: !state.auto_draw });
  };

  const togglePause = async () => {
    await runAction('pause', 'pause', { paused: !state.paused });
  };

  const nextRound = async () => {
    const result = await runAction('next_round', 'next_round');
    if (result) play('click');
  };

  const finishGame = async () => {
    setFinishConfirmOpen(false);
    await runAction('finish', 'finish');
  };

  const toggleHelp = async () => {
    if (busy || !onUpdateBingoHelp) return;
    setHelpPending(true);
    const ok = await onUpdateBingoHelp(!highlightCalled);
    setHelpPending(false);
    if (ok) play('click');
  };

  const toggleMark = async (index: number) => {
    if (busy || !playing) return;
    if (index === 12) return;
    const number = card[index];
    if (typeof number !== 'number') return;
    if (!drawnSet.has(number)) {
      setShakeIndex(index);
      showNotice('Ese número todavía no ha salido. Espera a que lo canten.');
      window.setTimeout(() => setShakeIndex((current) => (current === index ? null : current)), 420);
      return;
    }
    setPendingIndex(index);
    const result = await onAction('mark', { index });
    setPendingIndex(null);
    if (result) play('click');
  };

  const declareBingo = async () => {
    if (busy || !playing) return;
    const result = await runAction('bingo', 'bingo');
    if (!result) {
      setCardNotice('Todavía no completas la modalidad. Revisa tu cartón y sigue marcando.');
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
      noticeTimer.current = window.setTimeout(() => setCardNotice(null), 3600);
    }
  };

  const bingoButtonLabel = roundFinished
    ? 'Ronda finalizada'
    : finished
      ? 'Partida finalizada'
      : state.paused
        ? 'Partida en pausa'
        : '¡BINGO!';

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Cabecera de ronda y controles del anfitrión */}
      <section className="card relative overflow-hidden p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-14 -top-20 size-56 rounded-full bg-grape/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 size-52 rounded-full bg-sky/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill bg-grape-soft text-grape-dark">
                <Sparkles className="size-3.5" aria-hidden />
                Ronda {state.round_number} de {state.total_rounds}
              </span>
              <span className="pill bg-sun-soft text-sun-dark">
                <Trophy className="size-3.5" aria-hidden />
                {currentModalityLabel}
              </span>
              {state.paused && playing && (
                <span className="pill animate-pulse bg-coral-soft text-coral-dark">
                  <Pause className="size-3.5" aria-hidden />
                  En pausa
                </span>
              )}
              {state.auto_draw && playing && !state.paused && (
                <span className="pill bg-sky-soft text-sky-dark">
                  <Timer className="size-3.5" aria-hidden />
                  Automático {autoSeconds !== null ? `· ${autoSeconds} s` : ''}
                </span>
              )}
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">
              {finished ? '¡Partida de bingo terminada!' : roundFinished ? '¡Ronda completada!' : state.paused ? 'Partida en pausa' : 'Ronda en curso'}
            </h2>
            <p className="mt-1 text-sm font-semibold text-muted" role="status" aria-live="polite">
              {finished
                ? `Ganadores: ${winnerPlayers.length > 0 ? lastWinnersNames : 'sin ganadores'}`
                : roundFinished
                  ? winnerPlayers.length > 0
                    ? `¡${lastWinnersNames} ${winnerPlayers.length === 1 ? 'cantó' : 'cantaron'} BINGO en ${currentModalityLabel.toLowerCase()}!`
                    : 'La ronda terminó sin ganadores.'
                  : state.paused
                    ? 'El anfitrión pausó el sorteo. Respiren y sigan cuando quieran.'
                    : `${currentModalityLabel}: ${BINGO_MODALITIES.find((m) => m.id === currentModality)?.description ?? ''} El anfitrión canta los números.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/tv/${snapshot.room.code}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-white btn-sm"
              title="Abrir la pantalla grande de Bingo en otra pestaña"
            >
              <Tv className="size-4 text-sky" aria-hidden />
              Modo TV
            </a>
            {isHost && !finished && onUpdateBingoHelp && (
              <button
                type="button"
                onClick={() => void toggleHelp()}
                disabled={busy}
                aria-pressed={highlightCalled}
                title={
                  highlightCalled
                    ? 'Ocultar la ayuda que resalta los números cantados'
                    : 'Resaltar en el tablero y en tu cartón los números que ya salieron'
                }
                className={clsx('btn btn-sm', highlightCalled ? 'btn-primary' : 'btn-white')}
              >
                {helpPending ? <Spinner className="size-4" /> : highlightCalled ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                Ayuda: {highlightCalled ? 'ON' : 'OFF'}
              </button>
            )}
            {isHost && playing && (
              <>
                <button
                  type="button"
                  onClick={() => void toggleAuto()}
                  disabled={busy}
                  className={clsx(
                    'btn btn-sm',
                    state.auto_draw ? 'btn-primary' : 'btn-white',
                  )}
                  aria-pressed={state.auto_draw}
                >
                  {pending === 'auto' ? <Spinner className="size-4" /> : state.auto_draw ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
                  {state.auto_draw ? 'Automático ON' : 'Automático OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => void togglePause()}
                  disabled={busy}
                  className="btn btn-white btn-sm"
                >
                  {pending === 'pause' ? <Spinner className="size-4" /> : state.paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
                  {state.paused ? 'Reanudar' : 'Pausar'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Panel principal del anfitrión / estado */}
        {playing && (
          <div className="relative mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/[0.07] pt-4">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={() => void drawNumber()}
                  disabled={busy || state.paused || allNumbersDrawn}
                  className="btn btn-sun btn-lg flex-1 sm:flex-none sm:min-w-[250px]"
                >
                  {pending === 'draw' ? <Spinner className="size-5" /> : <Sparkles className="size-5" aria-hidden />}
                  {allNumbersDrawn ? 'Todos los números cantados' : 'Sacar siguiente número'}
                </button>
                <button
                  type="button"
                  onClick={() => setFinishConfirmOpen(true)}
                  disabled={busy}
                  className="btn btn-ghost btn-sm text-muted"
                >
                  Finalizar partida
                </button>
                {state.paused && (
                  <p className="w-full text-xs font-bold text-coral-dark sm:w-auto">Pulsa “Reanudar” para seguir cantando números.</p>
                )}
              </>
            ) : (
              <p className="flex items-center gap-2 rounded-full bg-white/5 px-4 py-2.5 text-sm font-extrabold text-ink/80">
                <span className="grid size-7 place-items-center rounded-full bg-grape-soft text-grape-dark">
                  <Crown className="size-3.5" aria-hidden />
                </span>
                {host.nickname} controla el sorteo{state.paused ? ' · partida en pausa' : ''}
              </p>
            )}
          </div>
        )}

        {roundFinished && (
          <div className="relative mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/[0.07] pt-4">
            {isHost ? (
              <>
                {nextModality && (
                  <button
                    type="button"
                    onClick={() => void nextRound()}
                    disabled={busy}
                    className="btn btn-primary btn-lg flex-1 sm:flex-none sm:min-w-[260px]"
                  >
                    {pending === 'next_round' ? <Spinner className="size-5" /> : <RotateCcw className="size-5" aria-hidden />}
                    Siguiente ronda: {bingoModalityLabel(nextModality)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFinishConfirmOpen(true)}
                  disabled={busy}
                  className="btn btn-white btn-md"
                >
                  Finalizar partida
                </button>
              </>
            ) : (
              <p className="rounded-full bg-white/5 px-4 py-2.5 text-sm font-extrabold text-ink/80">
                {nextModality
                  ? `${host.nickname} iniciará la siguiente ronda: ${bingoModalityLabel(nextModality)}.`
                  : 'El anfitrión puede finalizar la partida para ver los resultados.'}
              </p>
            )}
          </div>
        )}

        {finished && (
          <div className="relative mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/[0.07] pt-4">
            <p className="text-sm font-extrabold text-ink">
              <Trophy className="mr-1.5 inline size-4 text-sun" aria-hidden />
              {winnerPlayers.length === 1 ? `Campeón: ${lastWinnersNames}` : winnerPlayers.length > 1 ? `Campeones: ${lastWinnersNames}` : 'Partida finalizada sin ganadores'}
            </p>
          </div>
        )}
      </section>

      {/* Último número sorteado */}
      <section className="card relative mt-4 overflow-hidden p-5 sm:p-6" aria-label="Último número cantado">
        <div className="flex flex-col items-center justify-between gap-5 sm:flex-row sm:gap-8">
          <div className="flex items-center gap-4 sm:gap-6">
            <div
              key={lastNumber ?? 'none'}
              className={clsx(
                'relative grid size-32 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white shadow-[0_14px_0_0_rgba(0,0,0,0.28)] ring-4 ring-white/15 sm:size-40',
                lastNumber !== null && lastLetter
                  ? clsx('animate-pop-in', LETTER_STYLES[lastLetter])
                  : 'from-surface-2 to-[#121726] text-muted',
              )}
              role="status"
              aria-live="polite"
              aria-label={lastNumber !== null && lastLetter ? `Último número: ${lastLetter} ${lastNumber}` : 'Todavía no ha salido ningún número'}
            >
              {lastNumber !== null && lastLetter ? (
                <div className="text-center leading-none">
                  <span className="block font-display text-2xl font-bold opacity-90 sm:text-3xl">{lastLetter}</span>
                  <span className="mt-1 block font-display text-6xl font-bold tracking-tight sm:text-7xl">{lastNumber}</span>
                </div>
              ) : (
                <div className="text-center leading-none">
                  <span className="block font-display text-5xl font-bold text-sky/80">?</span>
                  <span className="mt-1 block text-[10px] font-extrabold uppercase tracking-widest text-muted">Listo</span>
                </div>
              )}
            </div>
            <div className="min-w-0 text-center sm:text-left">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted">Último número cantado</p>
              <p className="mt-1 font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">
                {lastNumber !== null && lastLetter ? `${lastLetter} · ${lastNumber}` : 'Esperando el primer número'}
              </p>
              <p className="mt-1 text-sm font-semibold text-muted">
                {state.drawn.length} de 75 números cantados · {currentModalityLabel}
              </p>
              {state.auto_draw && !state.paused && playing && autoSeconds !== null && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sky-soft px-3 py-1 text-xs font-extrabold text-sky-dark">
                  <Timer className="size-3.5" aria-hidden />
                  Próximo número en {autoSeconds} s
                </div>
              )}
            </div>
          </div>

          <div className="w-full max-w-xs sm:w-auto sm:max-w-[300px]">
            <p className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
              <span>Historial</span>
              <span className="tabular-nums">{history.length}</span>
            </p>
            <div className="flex max-h-[132px] flex-wrap gap-1.5 overflow-y-auto rounded-2xl bg-[#121726] p-2 ring-1 ring-white/[0.06]">
              {history.length === 0 ? (
                <p className="w-full px-1 py-3 text-center text-xs font-semibold text-muted">Aún no salió ningún número.</p>
              ) : (
                history.map((number) => {
                  const letter = bingoLetterForNumber(number);
                  return (
                    <span
                      key={number}
                      className={clsx(
                        'inline-flex items-center gap-1 rounded-full px-2 py-1 font-display text-xs font-bold tabular-nums',
                        LETTER_CHIP[letter],
                      )}
                    >
                      <span className="text-[9px] opacity-70">{letter}</span>
                      {number}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
        {/* Columna del cartón (primero en móvil) */}
        <div className="order-1 space-y-4 lg:order-2">
          <section className="card p-4 sm:p-5" aria-labelledby="bingo-card-title">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 id="bingo-card-title" className="flex items-center gap-2 font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                  Tu cartón
                  <span className="pill bg-grape-soft text-[10px] text-grape-dark">{cardPlayer.nickname}</span>
                </h2>
                <p className="mt-1 text-xs font-semibold text-muted">
                  {highlightCalled
                    ? 'Marca los números que ya salieron. Toca de nuevo para desmarcar si te equivocas.'
                    : 'Escucha el número que cante el anfitrión, búscalo en tu cartón y tócalo para marcarlo. Toca de nuevo para desmarcar.'}
                </p>
              </div>
              <span className="pill shrink-0 bg-white/5 text-[10px] text-muted">
                {yourMarksCount} de 24 marcados
              </span>
            </div>

            <div className="mt-3 rounded-2xl bg-sun-soft/70 px-3.5 py-2.5 text-xs font-bold leading-snug text-sun-dark">
              <Sparkles className="mr-1.5 inline size-3.5" aria-hidden />
              Modalidad de la ronda: <span className="font-extrabold">{currentModalityLabel}</span>.{' '}
              {BINGO_MODALITIES.find((item) => item.id === currentModality)?.description}
            </div>

            {card.length === 25 ? (
              <div className="mt-3 overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2a3150] to-[#171c2b] p-2.5 ring-1 ring-white/10 sm:p-3">
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2" role="grid" aria-label="Tu cartón de bingo">
                  {BINGO_LETTERS.map((letter) => (
                    <div
                      key={letter}
                      className="grid h-8 place-items-center rounded-xl bg-grape font-display text-lg font-bold text-white shadow-[0_3px_0_0_#4c1d95]"
                      aria-hidden
                    >
                      {letter}
                    </div>
                  ))}
                  {card.map((value, index) => {
                    const isFree = index === 12;
                    const marked = marksSet.has(index);
                    const isDrawn = typeof value === 'number' && drawnSet.has(value);
                    const canMark = playing && highlightCalled && isDrawn && !isFree;
                    const isPending = pendingIndex === index;
                    const isShaking = shakeIndex === index;
                    const row = Math.floor(index / 5);
                    const col = index % 5;
                    const letter = BINGO_LETTERS[col];
                    return (
                      <button
                        key={index}
                        type="button"
                        role="gridcell"
                        onClick={() => void toggleMark(index)}
                        disabled={finished || isFree || busy || !playing}
                        aria-pressed={marked}
                        aria-label={
                          isFree
                            ? `Centro, casilla libre`
                            : highlightCalled
                              ? `Casilla ${letter}${row + 1}: ${value}. ${marked ? 'Marcada' : isDrawn ? 'Disponible para marcar' : 'Sin salir'}`
                              : `Casilla ${letter}${row + 1}: ${value}. ${marked ? 'Marcada' : 'Sin marcar'}`
                        }
                        className={clsx(
                          'relative grid aspect-square min-h-[48px] place-items-center rounded-[16px] border-2 font-display text-xl font-bold tabular-nums transition-all duration-150 sm:text-2xl',
                          isFree
                            ? 'border-sun/50 bg-sun-soft text-sun-dark'
                            : marked
                              ? 'border-[#C7B5FF] bg-gradient-to-br from-[#9B80F2] via-grape to-[#573BB5] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.24),0_5px_0_0_#39277E,0_8px_14px_-8px_rgba(0,0,0,0.6)]'
                              : highlightCalled
                                ? isDrawn
                                  ? 'cursor-pointer border-sun/60 bg-[#2b2a21] text-ink hover:-translate-y-0.5 hover:border-sun'
                                  : 'border-white/[0.05] bg-white/[0.035] text-muted/45'
                                : 'cursor-pointer border-white/10 bg-white/[0.045] text-ink/90 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.08]',
                          canMark && !marked && 'ring-2 ring-sun/30',
                          isPending && 'opacity-70',
                          isShaking && 'animate-shake border-coral bg-coral-soft text-coral-dark',
                        )}
                      >
                        {isFree ? (
                          <span className="flex flex-col items-center leading-none">
                            <Star className="size-5 fill-sun text-sun sm:size-6" aria-hidden />
                            <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider">Libre</span>
                          </span>
                        ) : (
                          value
                        )}
                        {marked && !isFree && (
                          <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full border border-white/50 bg-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_2px_4px_rgba(25,11,71,0.24)] sm:size-5">
                            <Check className="size-2.5 sm:size-3" strokeWidth={4} aria-hidden />
                          </span>
                        )}
                        {isPending && (
                          <span className="absolute inset-0 grid place-items-center rounded-[14px] bg-black/20">
                            <Spinner className="size-4 text-white" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="mt-3 rounded-2xl bg-coral-soft px-3.5 py-3 text-sm font-bold text-coral-dark">
                No se encontró tu cartón. Vuelve a entrar a la sala con el mismo enlace.
              </p>
            )}

            {cardNotice && (
              <p role="status" className="animate-shake mt-3 rounded-2xl bg-coral-soft px-3.5 py-2.5 text-center text-xs font-extrabold text-coral-dark">
                {cardNotice}
              </p>
            )}

            {(roundFinished || finished) && winnerPlayers.length > 0 && (
              <div className="animate-pop-in mt-3 rounded-[22px] border-2 border-sun/50 bg-sun-soft/70 px-4 py-4 text-center">
                <p className="font-display text-4xl font-bold tracking-tight text-sun-dark sm:text-5xl">¡BINGO!</p>
                <p className="mt-1 text-sm font-extrabold text-ink">
                  {winnerPlayers.length === 1 ? `${lastWinnersNames} completó ${currentModalityLabel.toLowerCase()}.` : `${lastWinnersNames} completaron ${currentModalityLabel.toLowerCase()}.`}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void declareBingo()}
              disabled={!playing || busy}
              className="btn btn-sun btn-lg mt-3 w-full"
            >
              {pending === 'bingo' ? <Spinner className="size-5" /> : <Trophy className="size-5" aria-hidden />}
              {bingoButtonLabel}
            </button>
            <p className="mt-2 text-center text-[11px] font-semibold text-muted">
              El servidor comprueba tu cartón y los números cantados antes de dar el BINGO por válido.
            </p>
          </section>
        </div>

        {/* Tablero de números + participantes */}
        <div className="order-2 space-y-4 lg:order-1">
          <section className="card p-4 sm:p-5" aria-labelledby="bingo-board-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="bingo-board-title" className="font-display text-xl font-bold leading-tight text-ink">
                  Tablero del 1 al 75
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-muted">
                  {highlightCalled
                    ? 'Ayuda activada: los números iluminados ya salieron.'
                    : 'Ayuda desactivada: sigue el sorteo y busca cada número en tu cartón.'}
                </p>
              </div>
              <span className="pill bg-white/5 text-[10px] text-muted">{state.drawn.length}/75 cantados</span>
            </div>
            <div className="mt-3 rounded-2xl bg-[#121726] p-2 ring-1 ring-white/[0.06] sm:p-2.5" role="grid" aria-label="Tablero de números cantados del 1 al 75">
              <div className="grid grid-cols-5 gap-1 sm:gap-1.5" aria-hidden>
                {BINGO_LETTERS.map((letter) => (
                  <span key={letter} className="grid h-7 place-items-center rounded-lg bg-white/[0.06] font-display text-sm font-bold text-ink">
                    {letter}
                  </span>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1 sm:gap-1.5">
                {Array.from({ length: 15 }, (_, row) =>
                  BINGO_LETTERS.map((_, col) => {
                    const number = col * 15 + row + 1;
                    const called = drawnSet.has(number);
                    const isLast = state.last_number === number;
                    const letter = BINGO_LETTERS[col];
                    return (
                      <span
                        key={number}
                        role="gridcell"
                        aria-label={highlightCalled ? `${letter} ${number}${called ? ', cantado' : ', pendiente'}` : `${letter} ${number}`}
                        className={clsx(
                          'grid h-7 place-items-center rounded-lg font-display text-xs font-bold tabular-nums transition-colors sm:h-8 sm:text-sm',
                          highlightCalled && isLast
                            ? 'animate-pop-in bg-sun text-[#241604] shadow-[0_0_0_2px_rgba(245,158,11,0.35)]'
                            : highlightCalled && called
                              ? 'bg-grape/75 text-white'
                              : 'bg-white/[0.035] text-muted/55',
                        )}
                      >
                        {number}
                      </span>
                    );
                  }),
                )}
              </div>
            </div>
          </section>

          <section className="card p-4 sm:p-5" aria-labelledby="bingo-players-title">
            <div className="flex items-center justify-between gap-2">
              <h2 id="bingo-players-title" className="font-display text-xl font-bold leading-tight text-ink">
                Jugadores
              </h2>
              <span className="pill bg-white/5 text-[10px] text-muted">{players.length} en sala</span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {players.map((player) => {
                const isRoundWinner = state.round_winners.includes(player.id);
                return (
                  <li
                    key={player.id}
                    className={clsx(
                      'flex items-center gap-2.5 rounded-2xl border-2 px-2.5 py-2 transition-colors',
                      isRoundWinner
                        ? 'border-sun/50 bg-sun-soft/60'
                        : player.id === viewerId
                          ? 'border-grape/40 bg-grape-soft/35'
                          : 'border-white/[0.06] bg-white/[0.03]',
                    )}
                  >
                    <Avatar avatar={player.avatar} size="sm" online={player.online} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-ink">
                        <span className="truncate">{player.nickname}</span>
                        {player.id === hostId && <Crown className="size-3.5 shrink-0 text-sun" aria-label="Anfitrión" />}
                        {player.id === viewerId && <span className="pill bg-white/10 px-1.5 py-0 text-[9px] text-muted">Tú</span>}
                      </p>
                      <p className="text-[11px] font-bold text-muted">
                        {player.id === hostId ? 'Anfitrión' : 'Jugador'} · {player.score} {player.score === 1 ? 'bingo' : 'bingos'}
                      </p>
                    </div>
                    {isRoundWinner && (
                      <span className="pill shrink-0 bg-sun px-2 py-0.5 text-[9px] text-[#241604]">
                        ¡BINGO!
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>

            {roundHistory.length > 0 && (
              <div className="mt-4 border-t border-white/[0.07] pt-3">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Ganadores de las rondas</p>
                <ul className="mt-2 space-y-1.5">
                  {roundHistory.map((entry) => {
                    const names = entry.winner_player_ids.map((id) => displayPlayer(snapshot, id).nickname);
                    return (
                      <li key={`${entry.round}-${entry.modality}`} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-1.5 text-xs font-bold">
                        <span className="text-muted">
                          Ronda {entry.round} · {bingoModalityLabel(entry.modality)}
                        </span>
                        <span className="text-sun-dark">{names.length > 0 ? names.join(', ') : 'Sin ganador'}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      {celebrating && (
        <div className="pointer-events-none fixed inset-0 z-[80] grid place-items-center bg-ink/45 px-4">
          <div className="animate-pop-in rounded-[36px] border-4 border-sun bg-paper px-8 py-7 text-center shadow-[0_30px_90px_-20px_rgba(0,0,0,0.8)] sm:px-14 sm:py-10">
            <p className="font-display text-6xl font-bold leading-none tracking-tight text-sun sm:text-8xl">¡BINGO!</p>
            <p className="mt-3 text-lg font-extrabold text-ink sm:text-xl">
              {lastWinnersNames || '¡Alguien completó el cartón!'}
            </p>
            <p className="mt-1 text-sm font-semibold text-muted">{currentModalityLabel}</p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={finishConfirmOpen}
        title="¿Finalizar la partida?"
        message="Se cerrará la partida actual y se mostrarán los resultados con las rondas ganadas hasta ahora."
        confirmLabel="Finalizar partida"
        loading={pending === 'finish'}
        onConfirm={() => void finishGame()}
        onClose={() => {
          if (pending === null) setFinishConfirmOpen(false);
        }}
      />

      <p className="mt-4 text-center text-xs font-semibold text-muted">
        {finished || roundFinished ? null : isHost
          ? 'Tú controlas el bombo: saca números manualmente o activa el sorteo automático. Puedes pausar o activar la ayuda cuando quieras.'
          : highlightCalled
            ? 'Marca los números de tu cartón cuando salgan. Cuando completes la modalidad, pulsa ¡BINGO!.'
            : 'Sigue el sorteo: el tablero no resalta los números cantados. Busca cada número en tu cartón y márcalo.'}
      </p>
    </div>
  );
}
