import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Lightbulb, Puzzle, RotateCcw } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Kbd } from '../../components/Kbd';
import { Spinner } from '../../components/Spinner';
import { useGameKeys } from '../../hooks/useGameKeys';
import { useSound } from '../../contexts/SoundContext';

interface HangmanState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  turn_player_id: number | null;
  category: string;
  pattern: string;
  length: number;
  guessed_letters: string[];
  wrong_letters: string[];
  mistakes: number;
  max_mistakes: number;
  last_action: { player_id: number; letter: string; correct: boolean } | null;
  end_reason: string | null;
  forfeited_by: number | null;
  word: string | null;
}

const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');

export function AhorcadoGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as HangmanState | undefined;
  if (!state) return null;
  return <HangmanBoard snapshot={props.snapshot} state={state} onAction={props.onAction} />;
}

function HangmanDrawing({ mistakes }: { mistakes: number }) {
  const stroke = '#E2E8F0';
  return (
    <svg
      viewBox="0 0 220 230"
      role="img"
      aria-label={`Muñeco del ahorcado: ${mistakes} de 6 fallos`}
      className="mx-auto h-44 w-auto sm:h-52"
    >
      <g stroke={stroke} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1="20" y1="212" x2="130" y2="212" />
        <line x1="55" y1="212" x2="55" y2="24" />
        <line x1="55" y1="24" x2="155" y2="24" />
        <line x1="155" y1="24" x2="155" y2="48" />
        {mistakes >= 1 && <circle cx="155" cy="70" r="22" fill="#243049" />}
        {mistakes >= 1 && (
          <>
            <circle cx="147" cy="66" r="2.6" fill={stroke} stroke="none" />
            <circle cx="163" cy="66" r="2.6" fill={stroke} stroke="none" />
            {mistakes >= 2 ? (
              <path d="M147 80 Q155 73 163 80" strokeWidth="3.5" />
            ) : (
              <line x1="148" y1="78" x2="162" y2="78" strokeWidth="3.5" />
            )}
          </>
        )}
        {mistakes >= 2 && <line x1="155" y1="92" x2="155" y2="148" />}
        {mistakes >= 3 && <line x1="155" y1="106" x2="118" y2="132" />}
        {mistakes >= 4 && <line x1="155" y1="106" x2="192" y2="132" />}
        {mistakes >= 5 && <line x1="155" y1="148" x2="126" y2="186" />}
        {mistakes >= 6 && <line x1="155" y1="148" x2="184" y2="186" />}
      </g>
    </svg>
  );
}

function HangmanBoard({
  snapshot,
  state,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: HangmanState;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const viewerId = snapshot.viewer.player_id;
  const finished = state.phase === 'finished';
  const isMyTurn = !finished && state.turn_player_id === viewerId;
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const [pending, setPending] = useState<string | null>(null);
  const guessed = useMemo(() => new Set(state.guessed_letters.map((l) => l.toLowerCase())), [state.guessed_letters]);
  const wrong = useMemo(() => new Set(state.wrong_letters.map((l) => l.toLowerCase())), [state.wrong_letters]);
  const tokens = state.pattern.split(' ');

  useEffect(() => {
    setPending(null);
  }, [state.turn_player_id, state.phase, state.guessed_letters.length]);

  const guess = async (letter: string) => {
    if (pending !== null || !isMyTurn) return;
    const key = letter.toLowerCase();
    if (guessed.has(key)) return;
    setPending(letter);
    const result = await onAction('guess_letter', { letter: key });
    setPending(null);
    if (!result) return;
    const next = result.session?.state as Partial<HangmanState> | undefined;
    if (next?.phase === 'finished') {
      play(next.end_reason === 'completada' ? 'win' : 'lose');
    } else if (next?.last_action?.correct) {
      play('win');
    } else {
      play('lose');
    }
  };

  useGameKeys((key) => {
    if (!isMyTurn || pending !== null || finished) return false;
    if (!/^[a-zñ]$/.test(key)) return false;
    const letter = LETTERS.find((item) => item.toLowerCase() === key);
    if (!letter || guessed.has(key)) return false;
    void guess(letter);
    return true;
  });

  const lastPlayer = state.last_action ? displayPlayer(snapshot, state.last_action.player_id) : null;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Puntuaciones */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const isTurn = !finished && state.turn_player_id === playerId;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[132px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2 transition-colors',
                isTurn ? 'border-sky/55 bg-sky-soft/35' : 'border-ink/[0.06]',
                player.is_you && 'ring-2 ring-ink/5',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                <p className="text-[10px] font-bold text-muted">
                  {isTurn ? (player.is_you ? '🎯 Tu turno' : '🎯 Su turno') : player.is_you ? 'Tú' : 'Espera'}
                </p>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-sky-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-sky-soft text-sky-dark">
            <Puzzle className="size-3.5" aria-hidden />
            Categoría: {state.category}
          </span>
          <span className="pill bg-white text-muted">
            Fallos: {state.mistakes} de {state.max_mistakes}
          </span>
        </div>

        <div className="mt-4 grid items-center gap-4 sm:grid-cols-[220px_1fr]">
          <div className="rounded-[24px] bg-sky-soft/45 p-3">
            <HangmanDrawing mistakes={state.mistakes} />
            <div className="mt-2 flex justify-center gap-1.5">
              {Array.from({ length: state.max_mistakes }, (_, index) => (
                <span
                  key={index}
                  className={clsx(
                    'size-2.5 rounded-full transition-colors',
                    index < state.mistakes ? 'bg-coral' : 'bg-white ring-1 ring-ink/10',
                  )}
                  aria-hidden
                />
              ))}
            </div>
          </div>

          <div className="text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
              {finished ? 'La palabra era' : `Palabra de ${state.length} letras`}
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 sm:gap-2" aria-label={state.pattern}>
              {tokens.map((token, index) => (
                <span
                  key={`${index}-${token}`}
                  className={clsx(
                    'grid size-10 place-items-center rounded-2xl border-b-4 font-display text-2xl font-bold uppercase sm:size-12 sm:text-3xl',
                    token === '_'
                      ? 'border-ink/15 bg-cream/70 text-ink/30'
                      : finished
                        ? 'animate-pop-in border-mint bg-mint-soft text-ink'
                        : 'animate-pop-in border-sky/60 bg-sky-soft text-sky-dark',
                  )}
                >
                  {token === '_' ? '·' : token}
                </span>
              ))}
            </div>

            {finished ? (
              <div className="animate-pop-in mt-4 rounded-2xl bg-cream/75 px-4 py-3">
                <p className="font-display text-xl font-bold text-ink">
                  {state.end_reason === 'completada'
                    ? '¡Palabra completada! 🎉'
                    : state.end_reason === 'abandono'
                      ? 'La partida terminó por abandono'
                      : '¡Se agotaron los intentos! 💔'}
                </p>
                {state.word && (
                  <p className="mt-1 text-sm font-semibold text-muted">
                    La palabra secreta era <span className="font-display text-lg font-bold capitalize text-sky-dark">{state.word}</span>
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4">
                {isMyTurn ? (
                  <p className="inline-flex items-center gap-2 rounded-full bg-sky-soft px-4 py-2 text-sm font-extrabold text-sky-dark">
                    <Lightbulb className="size-4" aria-hidden />
                    ¡Es tu turno, {turnPlayer.nickname}! Elige una letra.
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-2 rounded-full bg-cream px-4 py-2 text-sm font-extrabold text-muted">
                    <Spinner className="size-4" />
                    Turno de {turnPlayer.nickname}…
                  </p>
                )}
              </div>
            )}

            {state.last_action && !finished && (
              <p
                key={`${state.last_action.letter}-${state.guessed_letters.length}`}
                className={clsx(
                  'animate-pop-in mt-3 inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold',
                  state.last_action.correct ? 'bg-mint-soft text-mint-dark' : 'bg-coral-soft text-coral-dark',
                )}
              >
                {state.last_action.correct ? '✅' : '❌'} {lastPlayer?.nickname} probó la{' '}
                <span className="font-display text-lg">{state.last_action.letter}</span>
                {state.last_action.correct ? ' y acertó' : ' y falló'}
              </p>
            )}
          </div>
        </div>

        {wrong.size > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wide text-muted">Letras falladas:</span>
            {[...state.wrong_letters].map((letter) => (
              <span
                key={letter}
                className="grid size-7 place-items-center rounded-full bg-coral-soft font-display text-sm font-bold uppercase text-coral-dark"
              >
                {letter}
              </span>
            ))}
          </div>
        )}

        <div className="mt-5 grid grid-cols-7 gap-1.5 sm:grid-cols-10" role="group" aria-label="Teclado de letras">
          {LETTERS.map((letter) => {
            const key = letter.toLowerCase();
            const used = guessed.has(key);
            const wasWrong = wrong.has(key);
            return (
              <button
                key={letter}
                type="button"
                onClick={() => void guess(letter)}
                disabled={used || !isMyTurn || pending !== null}
                aria-label={`Letra ${letter}`}
                aria-keyshortcuts={letter}
                className={clsx(
                  'grid h-10 place-items-center rounded-xl font-display text-lg font-bold transition-all sm:h-11',
                  used
                    ? wasWrong
                      ? 'bg-coral-soft text-coral-dark/70'
                      : 'bg-mint-soft text-mint-dark'
                    : isMyTurn
                      ? 'bg-white text-ink shadow-[0_3px_0_0_rgba(43,36,64,0.12)] hover:-translate-y-0.5 hover:bg-sky-soft active:translate-y-0 active:shadow-none'
                      : 'bg-cream/60 text-muted/50',
                )}
              >
                {pending === letter ? <Spinner className="size-4" /> : letter}
              </button>
            );
          })}
        </div>
        {finished ? null : isMyTurn ? (
          <p className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-center text-xs font-semibold text-muted">
            <Kbd>A</Kbd>–<Kbd>Z</Kbd>
            También puedes pulsar una letra en tu teclado físico. Si aciertas, sigues jugando.
          </p>
        ) : (
          <p className="mt-3 text-center text-xs font-semibold text-muted">
            <RotateCcw className="mr-1 inline size-3.5" aria-hidden />
            Cuando aciertas una letra sigues jugando; si fallas, pasa el turno.
          </p>
        )}
      </div>
    </div>
  );
}
