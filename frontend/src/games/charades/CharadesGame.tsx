import { useEffect, useRef, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { Clock, Drama, Send, SkipForward, Timer } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface CharadeOption {
  word: string;
  category: string;
}

interface CharadesState {
  phase: 'choosing' | 'acting' | 'reveal' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  round: number;
  total_rounds: number;
  actor_player_id: number;
  is_actor: boolean;
  deadline_at: number | null;
  choose_ms: number;
  act_ms: number;
  reveal_ms: number;
  guessed_player_id: number | null;
  round_reason: string | null;
  forfeited_by: number | null;
  revealed: boolean;
  word: string | null;
  category: string | null;
  word_options: CharadeOption[];
  word_pattern: string | null;
  word_count: number | null;
}

export function CharadesGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as CharadesState | undefined;
  if (!state) return null;
  return (
    <CharadesBoard
      snapshot={props.snapshot}
      state={state}
      clockOffset={props.clockOffset}
      onAction={props.onAction}
    />
  );
}

function CharadesBoard({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: CharadesState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const actor = displayPlayer(snapshot, state.actor_player_id);
  const isActor = state.is_actor;
  const finished = state.phase === 'finished';
  const { remainingMs, seconds } = useCountdown(state.deadline_at, clockOffset);
  const [choosePending, setChoosePending] = useState(false);
  const [skipPending, setSkipPending] = useState(false);
  const [guessText, setGuessText] = useState('');
  const [guessPending, setGuessPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const feedbackTimer = useRef<number | null>(null);

  useEffect(() => {
    setGuessText('');
    setFeedback(null);
    setGuessPending(false);
    setChoosePending(false);
    setSkipPending(false);
  }, [state.round, state.phase]);

  useEffect(
    () => () => {
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    },
    [],
  );

  const chooseWord = async (index: number) => {
    if (choosePending || state.phase !== 'choosing') return;
    setChoosePending(true);
    const result = await onAction('choose_word', { word_index: index });
    if (result) play('click');
    setChoosePending(false);
  };

  const skip = async () => {
    if (skipPending || !isActor || state.phase !== 'acting') return;
    setSkipPending(true);
    const result = await onAction('skip', {});
    if (result) play('click');
    setSkipPending(false);
  };

  const submitGuess = async (event: FormEvent) => {
    event.preventDefault();
    if (isActor || state.phase !== 'acting' || guessPending) return;
    const text = guessText.trim();
    if (text.length === 0) {
      setFeedback('Escribe lo que crees que está actuando.');
      return;
    }
    setGuessPending(true);
    setFeedback(null);
    const result = await onAction('guess', { text });
    setGuessPending(false);
    if (!result) return;
    const next = result.session?.state as Partial<CharadesState> | undefined;
    if (next && next.phase !== 'acting') {
      setGuessText('');
      setFeedback(null);
      play('win');
    } else {
      setFeedback('No es esa palabra. ¡Sigue intentando!');
      setShakeKey((key) => key + 1);
      play('lose');
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = window.setTimeout(() => setFeedback(null), 3500);
    }
  };

  const totalMs = Math.max(1, state.phase === 'choosing' ? state.choose_ms : state.phase === 'acting' ? state.act_ms : state.reveal_ms);
  const progress = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const urgent = state.phase === 'acting' && seconds <= 10;
  const guessedPlayer = state.guessed_player_id !== null ? displayPlayer(snapshot, state.guessed_player_id) : null;
  const roundTone = state.phase === 'acting' ? 'bg-sun' : state.phase === 'reveal' ? 'bg-mint' : 'bg-rose';

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Puntuaciones y actor */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const acting = playerId === state.actor_player_id;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[132px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2 transition-colors',
                acting ? 'border-sun/60 bg-sun-soft/35' : 'border-ink/[0.06]',
                player.is_you && 'ring-2 ring-ink/5',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                <p className="text-[10px] font-bold text-muted">
                  {acting ? '🎭 Actuando' : player.is_you ? 'Tú adivinas' : 'Adivina'}
                </p>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-sun-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-sun-soft text-sun-dark">
            Ronda {state.round} de {state.total_rounds}
          </span>
          {!finished && state.deadline_at !== null && (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
              )}
            >
              {state.phase === 'reveal' ? <Clock className="size-3.5" aria-hidden /> : <Timer className="size-3.5" aria-hidden />}
              {state.phase === 'reveal'
                ? `${state.round >= state.total_rounds ? 'Resultados' : 'Siguiente ronda'} en ${seconds} s`
                : `${seconds} s`}
            </span>
          )}
        </div>

        {!finished && (
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <div
              className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-coral' : roundTone)}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {state.phase === 'choosing' && (
          <div className="mt-4">
            {isActor ? (
              <>
                <h2 className="text-center font-display text-2xl font-bold leading-tight text-ink sm:text-[28px]">
                  Elige una charada para actuar
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-center text-sm font-semibold leading-relaxed text-muted">
                  Represéntala sin hablar (o descríbela sin decir la palabra) para que los demás la adivinen en la app.
                </p>
                <div className="mx-auto mt-4 grid max-w-xl gap-2.5 sm:grid-cols-3">
                  {state.word_options.map((option, index) => (
                    <button
                      key={`${option.word}-${index}`}
                      type="button"
                      disabled={choosePending}
                      onClick={() => void chooseWord(index)}
                      className="group flex flex-col items-center gap-1.5 rounded-[24px] border-2 border-ink/[0.07] bg-white px-4 py-4 shadow-[0_5px_0_0_rgba(43,36,64,0.08)] transition-all hover:-translate-y-1 hover:border-sun/70 hover:bg-sun-soft/35 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-sun-soft text-sun-dark transition-transform group-hover:scale-110">
                        <Drama className="size-5" aria-hidden />
                      </span>
                      <span className="text-center font-display text-xl font-bold leading-tight text-ink">{option.word}</span>
                      <span className="pill bg-cream px-2 py-0.5 text-[10px] text-muted">{option.category}</span>
                    </button>
                  ))}
                </div>
                {choosePending && (
                  <p className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-muted">
                    <Spinner className="size-4" /> Preparando la actuación…
                  </p>
                )}
              </>
            ) : (
              <div className="mt-2 py-4 text-center">
                <span className="animate-soft-bounce mx-auto grid size-14 place-items-center rounded-full bg-sun-soft text-sun-dark">
                  <Drama className="size-6" aria-hidden />
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-ink">
                  {actor.nickname} está eligiendo una charada…
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm font-semibold leading-relaxed text-muted">
                  En cuanto la elija empezará a actuar y podrás escribir tu respuesta.
                </p>
                <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="grid size-9 place-items-center rounded-xl bg-white font-display text-lg font-bold text-sun-dark shadow-sm ring-1 ring-ink/5"
                      style={{ animation: `soft-bounce 1.4s ease-in-out ${i * 0.15}s infinite` }}
                    >
                      ?
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {state.phase === 'acting' && (
          <div className="mt-3 text-center">
            {isActor ? (
              <>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Tu charada secreta es</p>
                <h2 className="mt-1 font-display text-[30px] font-bold leading-tight text-ink sm:text-[38px]">
                  {state.word}
                </h2>
                {state.category && (
                  <span className="pill mt-1.5 bg-sun-soft text-sun-dark">{state.category}</span>
                )}
                <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-muted">
                  Actúa o descríbela sin decir la palabra ni palabras de la misma familia. ¡Tienes 60 segundos!
                </p>
                <button
                  type="button"
                  onClick={() => void skip()}
                  disabled={skipPending}
                  className="btn btn-white btn-sm mt-3"
                >
                  {skipPending ? <Spinner className="size-4" /> : <SkipForward className="size-4" aria-hidden />}
                  Me rindo con esta
                </button>
              </>
            ) : (
              <>
                <h2 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
                  ¿Qué está actuando {actor.nickname}?
                </h2>
                <p className="mt-1 font-display text-2xl font-bold leading-tight text-ink sm:text-[28px]">
                  {state.word_pattern ?? '_ _ _'}
                </p>
                <p className="mt-1 text-xs font-semibold text-muted sm:text-sm">
                  {state.word_count ? `${state.word_count} ${state.word_count === 1 ? 'palabra' : 'palabras'} · ` : ''}
                  Escribe abajo tu respuesta. ¡El primero en acertar suma 100 puntos y quien actúa recibe 50!
                </p>
              </>
            )}
          </div>
        )}

        {state.phase === 'reveal' && (
          <div className="animate-pop-in mt-3 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Charada revelada</p>
            <h2 className="mt-0.5 font-display text-[22px] font-bold leading-tight sm:text-[28px]">
              {state.round_reason === 'acierto' && guessedPlayer
                ? `¡${guessedPlayer.nickname} lo adivinó!`
                : state.round_reason === 'rendido'
                  ? `${actor.nickname} se rindió`
                  : state.round_reason === 'abandono'
                    ? `${actor.nickname} salió de la ronda`
                    : '¡Se acabó el tiempo!'}
            </h2>
            {state.word && (
              <p className="mt-1 text-base font-extrabold text-ink sm:text-lg">
                La charada era <span className="font-display text-xl text-sun-dark sm:text-2xl">«{state.word}»</span>
              </p>
            )}
            <p className="mt-0.5 text-xs font-semibold text-muted sm:text-sm">
              {state.round_reason === 'acierto' && guessedPlayer
                ? `+100 para ${guessedPlayer.nickname} · +50 para ${actor.nickname}`
                : 'Nadie suma puntos en esta ronda. ¡La próxima es tuya!'}
            </p>
          </div>
        )}

        {state.phase === 'acting' && !isActor && (
          <form onSubmit={submitGuess} className="mx-auto mt-4 max-w-[420px]" noValidate>
            <label htmlFor="charade-guess" className="sr-only">
              Tu respuesta
            </label>
            <div className="flex gap-2">
              <input
                id="charade-guess"
                type="text"
                value={guessText}
                onChange={(event) => setGuessText(event.target.value.slice(0, 60))}
                maxLength={60}
                disabled={guessPending}
                placeholder="Escribe la charada…"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="input-field min-w-0 flex-1 py-2.5 text-base"
              />
              <button type="submit" disabled={guessPending || guessText.trim() === ''} className="btn btn-primary btn-md shrink-0">
                {guessPending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                Adivinar
              </button>
            </div>
            {feedback && (
              <p
                key={shakeKey}
                role="status"
                className={clsx(
                  'mt-2 flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold',
                  feedback.startsWith('No es') || feedback.startsWith('Escribe')
                    ? 'animate-shake bg-coral-soft text-coral-dark'
                    : 'bg-mint-soft text-mint-dark',
                )}
              >
                {feedback}
              </p>
            )}
          </form>
        )}
      </div>

      <p className="mt-3 text-center text-xs font-semibold leading-relaxed text-muted sm:text-sm">
        Quien actúa elige una charada y la representa sin hablar. Los demás escriben sus respuestas: el primer acierto
        suma 100 puntos y quien actúa recibe 50.
      </p>
    </div>
  );
}
