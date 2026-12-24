import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, CircleQuestionMark, MessageCircle, Search, Sparkles, Target, Timer, UserRound } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface WhoCharacter {
  id: number;
  name: string;
  emoji: string;
  attrs: Record<string, string>;
}

interface WhoQuestion {
  id: string;
  label: string;
}

type WhoEvent =
  | { type: 'question'; question_id: string; label: string; answer: boolean }
  | { type: 'guess'; character_id: number; name: string; correct: boolean };

interface WhoState {
  phase: 'playing' | 'finished';
  category: string;
  category_label: string;
  player_ids: number[];
  characters: WhoCharacter[];
  questions: WhoQuestion[];
  scores: Record<string, number>;
  solved: Record<string, boolean>;
  solved_order: number[];
  deadline_at: number | null;
  duration_ms: number;
  others_secrets: Record<string, number>;
  candidates: number[];
  history: WhoEvent[];
  your_solved: boolean;
  your_score: number;
  your_character_id: number | null;
  your_guess_blocked_until: number;
  forfeited_by: number | null;
}

function isSolvedFor(state: WhoState, playerId: number): boolean {
  return Boolean(state.solved[String(playerId)] ?? state.solved[playerId as unknown as string]);
}

function secretOf(state: WhoState, playerId: number): number | null {
  const value = state.others_secrets[String(playerId)] ?? state.others_secrets[playerId as unknown as string];
  return typeof value === 'number' ? value : null;
}

export function WhoAmIGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as WhoState | undefined;
  if (!state) return null;
  return (
    <WhoAmIBoard
      snapshot={props.snapshot}
      state={state}
      clockOffset={props.clockOffset}
      onAction={props.onAction}
    />
  );
}

function WhoAmIBoard({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: WhoState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const viewerId = snapshot.viewer.player_id;
  const finished = state.phase === 'finished';
  const { remainingMs, seconds } = useCountdown(finished ? null : state.deadline_at, clockOffset);
  const blocked = useCountdown(!finished && !state.your_solved && state.your_guess_blocked_until > 0 ? state.your_guess_blocked_until : null, clockOffset);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [pendingGuess, setPendingGuess] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const characterById = useMemo(() => {
    const map = new Map<number, WhoCharacter>();
    for (const character of state.characters) map.set(character.id, character);
    return map;
  }, [state.characters]);
  const candidateSet = useMemo(() => new Set(state.candidates), [state.candidates]);
  const askedIds = useMemo(
    () => new Set(state.history.filter((event) => event.type === 'question').map((event) => event.question_id)),
    [state.history],
  );
  const candidates = useMemo(
    () => state.characters.filter((character) => candidateSet.has(character.id)),
    [state.characters, candidateSet],
  );
  const yourCharacter = state.your_character_id !== null ? characterById.get(state.your_character_id) ?? null : null;
  const selected = selectedId !== null ? characterById.get(selectedId) ?? null : null;
  const totalMs = Math.max(1, state.duration_ms || 180000);
  const progress = finished ? 0 : Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const urgent = !finished && seconds <= 30;
  const blockedSeconds = blocked.seconds;
  const isBlocked = !finished && !state.your_solved && blocked.remainingMs > 0;

  useEffect(() => {
    if (selectedId !== null && !candidateSet.has(selectedId)) {
      setSelectedId(null);
    }
  }, [candidateSet, selectedId]);

  useEffect(() => {
    if (finished) setFeedback(null);
  }, [finished]);

  const ask = async (question: WhoQuestion) => {
    if (pendingQuestion !== null || pendingGuess || state.your_solved || finished) return;
    if (askedIds.has(question.id)) return;
    setPendingQuestion(question.id);
    setFeedback(null);
    const result = await onAction('ask', { question_id: question.id });
    setPendingQuestion(null);
    if (!result) return;
    play('click');
  };

  const accuse = async () => {
    if (pendingGuess || selected === null || state.your_solved || finished || isBlocked) return;
    setPendingGuess(true);
    setFeedback(null);
    const result = await onAction('guess', { character_id: selected.id });
    setPendingGuess(false);
    if (!result) return;
    const next = result.session?.state as Partial<WhoState> | undefined;
    if (next?.your_solved) {
      const found = next.your_character_id !== null && next.your_character_id !== undefined
        ? characterById.get(next.your_character_id)
        : null;
      setFeedback(found ? `¡Correcto! Tu personaje era ${found.emoji} ${found.name}.` : '¡Correcto! Descubriste tu personaje.');
      setSelectedId(null);
      play('win');
    } else if (next?.phase === 'finished') {
      play('lose');
    } else {
      setFeedback('No era ese personaje. Espera unos segundos antes de volver a acusar.');
      play('lose');
    }
  };

  const otherPlayers = state.player_ids.filter((id) => id !== viewerId);
  const lastGuess = [...state.history].reverse().find((event) => event.type === 'guess');
  const lastQuestion = [...state.history].reverse().find((event) => event.type === 'question');

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* Jugadores y estado */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const solved = isSolvedFor(state, playerId);
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[140px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2 transition-colors',
                solved ? 'border-mint/60 bg-mint-soft/30' : 'border-ink/[0.06]',
                player.is_you && 'ring-2 ring-ink/5',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                <p className="text-[10px] font-bold text-muted">
                  {solved ? '✅ Descubierto' : player.is_you ? 'Tú · pensando' : 'Pensando'}
                </p>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-grape-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-grape-soft text-grape-dark">
            <UserRound className="size-3.5" aria-hidden />
            Categoría: {state.category_label}
          </span>
          {!finished ? (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
              )}
            >
              <Timer className="size-3.5" aria-hidden />
              Quedan {seconds} s
            </span>
          ) : (
            <span className="pill bg-cream text-muted">Partida terminada</span>
          )}
        </div>
        {!finished && (
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <div
              className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-coral' : 'bg-grape')}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[0.92fr_1.08fr]">
        {/* Tu personaje y pistas */}
        <div className="space-y-4">
          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-ink">Tu personaje secreto</h2>
              <span className="pill bg-grape-soft text-[10px] text-grape-dark">
                <CircleQuestionMark className="size-3.5" aria-hidden />
                No puedes verlo
              </span>
            </div>

            {state.your_solved ? (
              <div className="animate-pop-in mt-3 flex items-center gap-4 rounded-[24px] border-2 border-mint/50 bg-mint-soft/40 p-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-3xl bg-white text-4xl shadow-sm" aria-hidden>
                  {yourCharacter?.emoji ?? '🎉'}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-mint-dark">¡Lo descubriste!</p>
                  <p className="font-display text-2xl font-bold leading-tight text-ink">{yourCharacter?.name ?? 'Tu personaje'}</p>
                  <p className="mt-0.5 text-xs font-bold text-muted">Sumaste {state.your_score} {state.your_score === 1 ? 'punto' : 'puntos'}</p>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-4 rounded-[24px] bg-grape-soft/50 p-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-3xl bg-white text-4xl shadow-sm" aria-hidden>
                  ❓
                </span>
                <div className="min-w-0">
                  <p className="font-display text-xl font-bold leading-tight text-ink">¿Quién soy?</p>
                  <p className="mt-0.5 text-sm font-semibold leading-snug text-muted">
                    Pregunta sobre tu personaje, descarta opciones y acúsalo cuando lo tengas claro.
                  </p>
                  <p className="mt-1.5 pill bg-white px-3 py-1 text-[11px] text-grape-dark">
                    <Search className="size-3.5" aria-hidden />
                    {state.candidates.length} {state.candidates.length === 1 ? 'candidato posible' : 'candidatos posibles'}
                  </p>
                </div>
              </div>
            )}

            {finished && !state.your_solved && (
              <p className="mt-3 rounded-2xl bg-cream px-3.5 py-2.5 text-center text-xs font-bold text-muted">
                Se acabó el tiempo. ¡La próxima lo logras!
              </p>
            )}

            {feedback && (
              <p
                role="status"
                className={clsx(
                  'animate-pop-in mt-3 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold leading-snug',
                  feedback.startsWith('¡Correcto') ? 'bg-mint-soft text-mint-dark' : 'bg-coral-soft text-coral-dark',
                )}
              >
                {feedback}
              </p>
            )}

            {otherPlayers.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
                  Los personajes de los demás (ellos no los ven)
                </p>
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {otherPlayers.map((playerId) => {
                    const player = displayPlayer(snapshot, playerId);
                    const secretId = secretOf(state, playerId);
                    const character = secretId !== null ? characterById.get(secretId) : null;
                    return (
                      <div
                        key={playerId}
                        className="flex min-w-[150px] shrink-0 items-center gap-2 rounded-2xl border-2 border-ink/[0.06] bg-cream/50 px-2.5 py-2"
                      >
                        <Avatar avatar={player.avatar} size="xs" />
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-extrabold text-ink">{player.nickname}</p>
                          <p className="text-[11px] font-bold text-grape-dark">
                            {character ? `${character.emoji} ${character.name}` : '—'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-ink">Preguntas de sí o no</h2>
              <span className="pill bg-white text-[10px] text-muted">
                {askedIds.size}/{state.questions.length} hechas
              </span>
            </div>
            {state.your_solved ? (
              <p className="mt-3 rounded-2xl bg-cream/70 px-3.5 py-3 text-sm font-semibold text-muted">
                Ya descubriste tu personaje. Ahora puedes mirar cómo avanzan los demás.
              </p>
            ) : (
              <>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {state.questions.map((question) => {
                    const asked = askedIds.has(question.id);
                    const asking = pendingQuestion === question.id;
                    return (
                      <button
                        key={question.id}
                        type="button"
                        disabled={asked || finished || pendingQuestion !== null || pendingGuess}
                        onClick={() => void ask(question)}
                        className={clsx(
                          'flex min-h-[44px] items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-xs font-extrabold leading-snug transition',
                          asked
                            ? 'cursor-default border-transparent bg-cream/60 text-muted/70'
                            : 'border-ink/[0.07] bg-white text-ink hover:-translate-y-0.5 hover:border-grape/50 hover:bg-grape-soft/30 disabled:cursor-not-allowed disabled:opacity-60',
                        )}
                      >
                        <span
                          className={clsx(
                            'grid size-6 shrink-0 place-items-center rounded-full',
                            asked ? 'bg-mint-soft text-mint-dark' : 'bg-grape-soft text-grape-dark',
                          )}
                          aria-hidden
                        >
                          {asking ? <Spinner className="size-3.5" /> : asked ? <Check className="size-3.5" strokeWidth={3} /> : <MessageCircle className="size-3.5" />}
                        </span>
                        <span className="min-w-0 flex-1">{question.label}</span>
                      </button>
                    );
                  })}
                </div>

                {(lastQuestion || lastGuess) && (
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
                    {lastQuestion && (
                      <span
                        className={clsx(
                          'animate-pop-in rounded-full px-3 py-1.5',
                          lastQuestion.answer ? 'bg-mint-soft text-mint-dark' : 'bg-coral-soft text-coral-dark',
                        )}
                      >
                        {lastQuestion.answer ? 'Sí' : 'No'} · {lastQuestion.label}
                      </span>
                    )}
                    {lastGuess && !lastGuess.correct && (
                      <span className="rounded-full bg-cream px-3 py-1.5 text-muted">
                        Fallaste con {lastGuess.name}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* Personajes candidatos */}
        <section className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Personajes</h2>
              <p className="mt-0.5 text-xs font-semibold text-muted">
                Toca uno de tus candidatos para acusarlo. Los descartados se ven apagados.
              </p>
            </div>
            <span className="pill bg-grape-soft text-[10px] text-grape-dark">
              <Sparkles className="size-3.5" aria-hidden />
              {candidates.length} posibles
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {state.characters.map((character) => {
              const possible = candidateSet.has(character.id);
              const isSelected = selectedId === character.id;
              const disabled = !possible || state.your_solved || finished || pendingGuess;
              return (
                <button
                  key={character.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedId(isSelected ? null : character.id)}
                  title={Object.values(character.attrs).join(' · ')}
                  className={clsx(
                    'relative flex flex-col items-center gap-1 rounded-[20px] border-2 px-2 py-2.5 transition-all',
                    !possible
                      ? 'border-transparent bg-cream/35 opacity-35 saturate-0'
                      : isSelected
                        ? '-translate-y-0.5 border-grape bg-grape-soft/60 shadow-card'
                        : 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-grape/40 hover:bg-grape-soft/25 disabled:hover:translate-y-0',
                  )}
                >
                  <span className="text-2xl leading-none sm:text-3xl" aria-hidden>
                    {character.emoji}
                  </span>
                  <span className="w-full truncate text-center text-[11px] font-extrabold leading-tight text-ink">
                    {character.name}
                  </span>
                  {isSelected && (
                    <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-grape text-white shadow-sm">
                      <Target className="size-3.5" aria-hidden />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 rounded-[22px] bg-cream/70 p-3">
            {state.your_solved ? (
              <p className="text-center text-sm font-extrabold text-mint-dark">
                ¡Personaje descubierto! {yourCharacter ? `${yourCharacter.emoji} ${yourCharacter.name}` : ''}
              </p>
            ) : finished ? (
              <p className="text-center text-sm font-extrabold text-muted">La partida terminó.</p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void accuse()}
                  disabled={selected === null || pendingGuess || isBlocked}
                  className="btn btn-primary btn-lg w-full"
                >
                  {pendingGuess ? (
                    <Spinner className="size-5" />
                  ) : (
                    <Target className="size-5" aria-hidden />
                  )}
                  {selected ? `Acusar a ${selected.name}` : 'Elige un personaje para acusar'}
                </button>
                {isBlocked ? (
                  <p className="mt-2 text-center text-xs font-extrabold text-coral-dark">
                    Espera {blockedSeconds} s antes de volver a acusar.
                  </p>
                ) : (
                  <p className="mt-2 text-center text-[11px] font-semibold text-muted">
                    Acertar suma por orden: 100, 80, 65, 50… Fallar bloquea 6 segundos.
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
