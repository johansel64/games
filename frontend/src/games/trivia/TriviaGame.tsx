import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, CheckCircle2, Clock, Timer, XCircle } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num, strMap } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Kbd } from '../../components/Kbd';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useGameKeys } from '../../hooks/useGameKeys';
import { useSound } from '../../contexts/SoundContext';

interface TriviaRevealAnswer {
  choice: number | null;
  correct: boolean;
  points: number;
}

interface TriviaReveal {
  question_index: number;
  correct: number;
  answers: Record<string, TriviaRevealAnswer>;
}

interface TriviaState {
  phase: 'question' | 'reveal' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  question_index: number;
  total_questions: number;
  question_ms: number;
  reveal_ms: number;
  deadline_at: number | null;
  your_answer: number | null;
  answered_player_ids: number[];
  reveal: TriviaReveal | null;
  question: { prompt: string; options: string[] } | null;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function TriviaGame({ snapshot, clockOffset, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as TriviaState | undefined;
  const { play } = useSound();
  const [pendingChoice, setPendingChoice] = useState<number | null>(null);
  const prevPhase = useRef<string | null>(null);
  const { remainingMs, seconds } = useCountdown(state?.deadline_at, clockOffset);

  useEffect(() => {
    if (!state) return;
    if (prevPhase.current === 'question' && state.phase === 'reveal') {
      const mine = strMap(state.reveal?.answers, snapshot.viewer.player_id);
      if (mine?.correct) play('match');
    }
    prevPhase.current = state.phase;
  }, [state, snapshot.viewer.player_id, play]);

  const phaseNow = state?.phase;
  const isQuestionNow = phaseNow === 'question';
  const expired = Boolean(isQuestionNow && remainingMs <= 0);
  const hasAnswered = Boolean(isQuestionNow && state && state.your_answer !== null);

  const answer = async (choice: number) => {
    if (!state || !isQuestionNow || hasAnswered || pendingChoice !== null || expired) return;
    setPendingChoice(choice);
    const ok = await onAction('answer', { choice });
    if (ok) play('move');
    setPendingChoice(null);
  };

  useGameKeys((key) => {
    if (!state || !state.question || !isQuestionNow || hasAnswered || pendingChoice !== null || expired) return false;
    const shortcut: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
    const choice = shortcut[key];
    if (choice === undefined || choice >= state.question.options.length) return false;
    void answer(choice);
    return true;
  });

  if (!state || !state.question) return null;

  const viewerId = snapshot.viewer.player_id;
  const phase = state.phase;
  const isQuestion = phase === 'question';
  const isReveal = phase === 'reveal' || phase === 'finished';
  const answeredIds = state.answered_player_ids ?? [];
  const options = state.question.options;

  const totalMs = Math.max(1, isQuestion ? state.question_ms : state.reveal_ms);
  const progress = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const urgent = isQuestion && seconds <= 5;
  const isLastQuestion = state.question_index + 1 >= state.total_questions;
  const reveal = isReveal ? state.reveal : null;
  const myReveal = reveal ? strMap(reveal.answers, viewerId) : undefined;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Marcador de jugadores */}
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const answered = isQuestion && answeredIds.includes(playerId);
          const revealAnswer = reveal ? strMap(reveal.answers, playerId) : undefined;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2 rounded-2xl border-2 bg-white/90 py-1.5 pl-1.5 pr-3 transition-colors',
                player.is_you ? 'border-grape/35' : 'border-ink/[0.06]',
                answered && 'border-mint/45 bg-mint-soft/35',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <span className="max-w-[92px] truncate text-xs font-extrabold text-ink sm:max-w-[130px] sm:text-sm">
                {player.nickname}
              </span>
              <span
                key={score}
                className="animate-pop-in font-display text-base font-bold leading-none text-grape-dark sm:text-lg"
              >
                {score}
              </span>
              {answered && (
                <span
                  className="grid size-4 place-items-center rounded-full bg-mint text-white"
                  title="Ya respondió"
                >
                  <Check className="size-2.5" strokeWidth={4} aria-hidden />
                </span>
              )}
              {revealAnswer && isReveal && (
                <span
                  className={clsx(
                    'grid size-4 place-items-center rounded-full',
                    revealAnswer.choice === null
                      ? 'bg-ink/10 text-muted'
                      : revealAnswer.correct
                        ? 'bg-mint text-white'
                        : 'bg-coral text-white',
                  )}
                  title={revealAnswer.correct ? 'Respuesta correcta' : revealAnswer.choice === null ? 'Sin respuesta' : 'Respuesta incorrecta'}
                >
                  {revealAnswer.choice === null ? (
                    <span className="text-[9px] font-black">–</span>
                  ) : revealAnswer.correct ? (
                    <Check className="size-2.5" strokeWidth={4} aria-hidden />
                  ) : (
                    <span className="text-[9px] font-black">✕</span>
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-[30px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-grape-soft text-grape-dark">
            {isQuestion ? 'Pregunta' : 'Respuesta'} {state.question_index + 1} de {state.total_questions}
          </span>
          {isQuestion && (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-grape-soft text-grape-dark',
              )}
              aria-label={`${seconds} segundos restantes`}
            >
              <Timer className="size-3.5" aria-hidden />
              {seconds} s
            </span>
          )}
          {isReveal && !(phase === 'finished') && (
            <span className="pill gap-1.5 bg-sun-soft text-sun-dark tabular-nums">
              <Clock className="size-3.5" aria-hidden />
              {isLastQuestion ? 'Resultados' : 'Siguiente'} en {seconds} s
            </span>
          )}
        </div>

        {phase !== 'finished' && (
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <div
              className={clsx(
                'h-full rounded-full transition-[width] duration-200 ease-linear',
                isQuestion ? (urgent ? 'bg-coral' : 'bg-grape') : 'bg-sun',
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        <h2 className="text-balance mt-5 font-display text-[26px] font-bold leading-[1.16] text-ink sm:text-[32px]">
          {state.question.prompt}
        </h2>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 sm:gap-3">
          {options.map((option, index) => {
            const letter = LETTERS[index] ?? String(index + 1);
            const isCorrect = reveal?.correct === index;
            const isMine = state.your_answer === index;
            const isPending = pendingChoice === index;
            const selected = isQuestion && isMine;

            const revealClass = isReveal
              ? isCorrect
                ? 'border-mint bg-mint-soft/75 shadow-[0_4px_0_0_#A6E9DA]'
                : isMine
                  ? 'border-coral bg-coral-soft/65'
                  : 'border-ink/[0.05] bg-white/50 opacity-60'
              : selected
                ? 'border-grape bg-grape-soft/70 ring-4 ring-grape/15'
                : hasAnswered
                  ? 'border-ink/[0.05] bg-white/55 opacity-65'
                  : isPending
                    ? 'border-grape bg-grape-soft/55'
                    : 'border-ink/[0.07] bg-white hover:-translate-y-0.5 hover:border-grape/50 hover:bg-grape-soft/25';

            return (
              <button
                key={index}
                type="button"
                data-option-index={index}
                data-correct={isReveal && isCorrect ? 'true' : undefined}
                disabled={!isQuestion || hasAnswered || pendingChoice !== null || expired}
                aria-keyshortcuts={`${letter} ${index + 1}`}
                onClick={() => answer(index)}
                className={clsx(
                  'group flex min-h-[68px] w-full items-center gap-3 rounded-[22px] border-2 px-3 py-3 text-left transition-all duration-150 disabled:cursor-default sm:px-3.5',
                  revealClass,
                )}
              >
                <span
                  className={clsx(
                    'relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-[15px] border font-display text-base font-black shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_3px_0_rgba(51,38,86,0.1)] transition-colors',
                    isReveal
                      ? isCorrect
                        ? 'border-white/30 bg-gradient-to-br from-[#78E6BB] to-[#219C7D] text-white'
                        : isMine
                          ? 'border-white/25 bg-gradient-to-br from-[#FF9D8F] to-[#D84B5A] text-white'
                          : 'border-ink/[0.04] bg-ink/[0.06] text-muted'
                      : selected || isPending
                        ? 'border-white/20 bg-gradient-to-br from-[#A78BFA] to-[#6D55CF] text-white'
                        : 'border-white/80 bg-gradient-to-br from-[#FFFDF4] to-[#E7EAF7] text-muted group-hover:from-white group-hover:to-[#F2EBFF] group-hover:text-grape-dark',
                  )}
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-1.5 top-1 h-1.5 w-4 rotate-[-35deg] rounded-full bg-white/40" />
                  {letter}
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-extrabold leading-snug text-ink sm:text-base">
                  {option}
                </span>
                {isPending && <Spinner className="size-5 shrink-0 text-grape" />}
                {selected && !isPending && <Check className="size-5 shrink-0 text-grape" strokeWidth={3} aria-hidden />}
                {isReveal && isCorrect && (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-extrabold text-mint-dark">
                    <CheckCircle2 className="size-5" aria-hidden />
                    <span className="hidden sm:inline">Correcta</span>
                  </span>
                )}
                {isReveal && isMine && !isCorrect && (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-extrabold text-coral-dark">
                    <XCircle className="size-5" aria-hidden />
                    <span className="hidden sm:inline">Tu respuesta</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isQuestion && !hasAnswered && !expired && (
          <p className="mt-4 hidden items-center justify-center gap-1.5 text-center text-[11px] font-bold text-muted/85 sm:flex">
            Atajos de teclado: pulsa
            <Kbd>A</Kbd>
            <Kbd>B</Kbd>
            <Kbd>C</Kbd>
            <Kbd>D</Kbd>
            o
            <Kbd>1</Kbd>–<Kbd>4</Kbd>
            para responder.
          </p>
        )}

        {isQuestion && hasAnswered && (
          <div className="animate-pop-in mt-4 flex items-center justify-center gap-2 rounded-2xl bg-mint-soft/50 px-4 py-3 text-center text-sm font-extrabold text-mint-dark">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            ¡Respuesta enviada! Esperando a los demás… ({answeredIds.length} de {state.player_ids.length})
          </div>
        )}
        {isQuestion && !hasAnswered && expired && (
          <p className="mt-4 rounded-2xl bg-coral-soft/60 px-4 py-3 text-center text-sm font-extrabold text-coral-dark">
            Se acabó el tiempo. Enseguida veremos la respuesta correcta…
          </p>
        )}

        {isReveal && reveal && (
          <div className="animate-fade-in mt-5">
            <div
              data-trivia-reveal="true"
              className={clsx(
                'animate-pop-in flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-extrabold leading-snug',
                myReveal?.correct
                  ? 'bg-mint-soft/70 text-mint-dark'
                  : myReveal?.choice === null || !myReveal
                    ? 'bg-cream text-muted'
                    : 'bg-coral-soft/60 text-coral-dark',
              )}
            >
              <span className="text-lg leading-none" aria-hidden>
                {myReveal?.correct ? '🎉' : myReveal?.choice === null || !myReveal ? '⏳' : '💪'}
              </span>
              <span>
                {myReveal?.correct
                  ? '¡Respuesta correcta! Sumaste 100 puntos.'
                  : myReveal?.choice === null || !myReveal
                    ? 'Esta vez no hubo respuesta. La respuesta correcta está marcada en verde.'
                    : 'Casi… La respuesta correcta está marcada en verde. ¡La próxima es tuya!'}
              </span>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {state.player_ids.map((playerId) => {
                const player = displayPlayer(snapshot, playerId);
                const info = strMap(reveal.answers, playerId);
                const choiceText =
                  info && info.choice !== null ? `${LETTERS[info.choice] ?? info.choice + 1}. ${options[info.choice]}` : 'Sin respuesta';
                return (
                  <div
                    key={playerId}
                    className={clsx(
                      'flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2',
                      info?.correct ? 'border-mint/30 bg-mint-soft/35' : 'border-ink/[0.05] bg-cream/60',
                    )}
                  >
                    <Avatar avatar={player.avatar} size="xs" online={player.online} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-ink sm:text-sm">
                        {player.nickname}
                        {player.is_you && <span className="ml-1 text-[10px] text-muted">(Tú)</span>}
                      </p>
                      <p className="truncate text-[11px] font-bold text-muted" title={choiceText}>
                        {choiceText}
                      </p>
                    </div>
                    <span
                      className={clsx(
                        'pill shrink-0 text-[11px] tabular-nums',
                        info?.correct ? 'bg-mint text-white' : 'bg-ink/[0.06] text-muted',
                      )}
                    >
                      {info?.points ? `+${info.points}` : '+0'}
                    </span>
                  </div>
                );
              })}
            </div>

            {phase === 'reveal' && (
              <p className="mt-4 text-center text-xs font-bold text-muted">
                {isLastQuestion
                  ? 'Esta fue la última pregunta. La clasificación final aparecerá en unos segundos.'
                  : 'La siguiente pregunta aparecerá automáticamente.'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
