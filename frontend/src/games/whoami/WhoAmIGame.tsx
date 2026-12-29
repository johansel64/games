import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, RotateCcw, Send, Target, Timer, X } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Modal } from '../../components/Modal';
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

interface WhoQuestionEvent {
  id: string;
  type: 'question';
  player_id: number;
  text: string;
  answer: boolean | null;
  answered_by: number | null;
  at: number;
  answered_at: number | null;
}

interface WhoGuessEvent {
  id: string;
  type: 'guess';
  player_id: number;
  character_id: number;
  name: string;
  correct: boolean;
  at: number;
}

type WhoChatEvent = WhoQuestionEvent | WhoGuessEvent;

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
  eliminated: number[];
  chat: WhoChatEvent[];
  your_solved: boolean;
  your_score: number;
  your_character_id: number | null;
  your_guess_blocked_until: number;
  forfeited_by: number | null;
}

const CARD_TONES = [
  'from-grape/25 to-surface',
  'from-sky/20 to-surface',
  'from-mint/20 to-surface',
  'from-sun/20 to-surface',
  'from-rose/20 to-surface',
  'from-coral/20 to-surface',
];

function isSolvedFor(state: WhoState, playerId: number): boolean {
  return Boolean(state.solved[String(playerId)] ?? state.solved[playerId as unknown as string]);
}

function secretOf(state: WhoState, playerId: number): number | null {
  const value = state.others_secrets[String(playerId)] ?? state.others_secrets[playerId as unknown as string];
  return typeof value === 'number' ? value : null;
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x - y);
  const sortedB = [...b].sort((x, y) => x - y);
  return sortedA.every((value, index) => value === sortedB[index]);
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
  const blocked = useCountdown(
    !finished && !state.your_solved && state.your_guess_blocked_until > 0 ? state.your_guess_blocked_until : null,
    clockOffset,
  );
  const [questionText, setQuestionText] = useState('');
  const [askPending, setAskPending] = useState(false);
  const [answerPending, setAnswerPending] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [guessPending, setGuessPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [markPending, setMarkPending] = useState(false);
  const markQueueRef = useRef<number[] | null>(null);
  const markSendingRef = useRef(false);
  const lastConfirmedMarksRef = useRef<number[]>(state.eliminated ?? []);
  const marksRef = useRef<number[]>(state.eliminated ?? []);
  const [marks, setMarks] = useState<number[]>(state.eliminated ?? []);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const server = state.eliminated ?? [];
    lastConfirmedMarksRef.current = server;
    if (markSendingRef.current || markQueueRef.current !== null) return;
    marksRef.current = server;
    setMarks((previous) => (sameIds(previous, server) ? previous : server));
  }, [state.eliminated]);

  useEffect(() => {
    const container = chatScrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [state.chat.length, state.chat.filter((event) => event.type === 'question' && event.answer !== null).length]);

  useEffect(() => {
    if (finished) {
      setFeedback(null);
      setSelectedId(null);
    }
  }, [finished]);

  const characterById = useMemo(() => {
    const map = new Map<number, WhoCharacter>();
    for (const character of state.characters) map.set(character.id, character);
    return map;
  }, [state.characters]);

  const myPending = useMemo(
    () => state.chat.find((event): event is WhoQuestionEvent => event.type === 'question' && event.player_id === viewerId && event.answer === null) ?? null,
    [state.chat, viewerId],
  );
  const yourCharacter = state.your_character_id !== null ? characterById.get(state.your_character_id) ?? null : null;
  const totalMs = Math.max(1, state.duration_ms || 180000);
  const progress = finished ? 0 : Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const urgent = !finished && seconds <= 30;
  const isBlocked = !finished && !state.your_solved && blocked.remainingMs > 0;
  const activeIds = useMemo(() => new Set(state.player_ids), [state.player_ids]);
  const markSet = useMemo(() => new Set(marks), [marks]);
  const remainingCandidates = state.characters.length - marks.length;
  const busy = askPending || answerPending !== null || guessPending || markPending;

  const submitQuestion = async () => {
    const clean = questionText.trim().replace(/\s+/g, ' ');
    if (clean.length < 3 || state.your_solved || finished || askPending || myPending) return;
    setAskPending(true);
    setFeedback(null);
    const result = await onAction('ask', { text: clean });
    setAskPending(false);
    if (result) {
      play('click');
      setQuestionText('');
    }
  };

  const answerQuestion = async (question: WhoQuestionEvent, answer: boolean) => {
    if (answerPending !== null || finished) return;
    setAnswerPending(`${question.id}-${answer ? 'yes' : 'no'}`);
    const result = await onAction('answer', { question_id: question.id, answer });
    setAnswerPending(null);
    if (result) play('click');
  };

  // Tachado optimista con cola: varios toques seguidos se consolidan y el
  // tablero no se bloquea esperando la respuesta del servidor.
  const flushMarks = async () => {
    if (markSendingRef.current) return;
    markSendingRef.current = true;
    setMarkPending(true);
    while (markQueueRef.current !== null) {
      const desired = markQueueRef.current;
      markQueueRef.current = null;
      const ok = await onAction('set_eliminated', { ids: desired });
      if (!ok) {
        markQueueRef.current = null;
        marksRef.current = lastConfirmedMarksRef.current;
        setMarks(lastConfirmedMarksRef.current);
        break;
      }
      lastConfirmedMarksRef.current = desired;
    }
    markSendingRef.current = false;
    setMarkPending(false);
    if (markQueueRef.current === null) {
      const confirmed = lastConfirmedMarksRef.current;
      marksRef.current = confirmed;
      setMarks((previous) => (sameIds(previous, confirmed) ? previous : confirmed));
    }
  };

  const queueMarks = (next: number[]) => {
    if (finished) return;
    marksRef.current = next;
    setMarks(next);
    markQueueRef.current = next;
    void flushMarks();
  };

  const toggleMark = (id: number) => {
    if (finished) return;
    const current = marksRef.current;
    const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
    queueMarks(next);
  };

  const confirmAccuse = async () => {
    if (selectedId === null || guessPending || state.your_solved || finished || isBlocked) return;
    const character = characterById.get(selectedId) ?? null;
    if (!character) return;
    setGuessPending(true);
    setFeedback(null);
    const result = await onAction('guess', { character_id: selectedId });
    setGuessPending(false);
    setSelectedId(null);
    if (!result) return;
    const next = result.session?.state as Partial<WhoState> | undefined;
    if (next?.your_solved) {
      const found =
        next.your_character_id !== null && next.your_character_id !== undefined
          ? characterById.get(next.your_character_id)
          : null;
      setFeedback(found ? `¡Correcto! Tu personaje era ${found.emoji} ${found.name}.` : '¡Correcto! Descubriste tu personaje.');
      play('win');
    } else if (next?.phase === 'finished') {
      play('lose');
    } else {
      setFeedback('No era ese personaje. Espera unos segundos antes de volver a acusar.');
      play('lose');
    }
  };

  const otherPlayers = state.player_ids.filter((id) => id !== viewerId);
  const selected = selectedId !== null ? characterById.get(selectedId) ?? null : null;

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Marcador de jugadores */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const solved = isSolvedFor(state, playerId);
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[146px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-surface px-2.5 py-2 transition-colors',
                solved ? 'border-mint/60 bg-mint-soft/30' : 'border-white/[0.07]',
                player.is_you && 'ring-2 ring-grape/25',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                <p className="text-[10px] font-bold text-muted">
                  {solved ? 'Descubierto' : player.is_you ? 'Tú · investigando' : 'Investigando'}
                </p>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-grape-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-[28px] border border-white/[0.07] bg-surface p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill bg-grape-soft text-grape-dark">
              Categoría: {state.category_label}
            </span>
            <span className="pill bg-white/[0.05] text-muted">{state.characters.length} personajes</span>
          </div>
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
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
            <div
              className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-coral' : 'bg-grape')}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {/* Tu personaje + personajes de los demás */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="card relative overflow-hidden p-4 sm:p-5" aria-labelledby="who-secret-title">
          <div className="pointer-events-none absolute -right-10 -top-12 size-40 rounded-full bg-grape/20 blur-3xl" aria-hidden />
          <div className="relative flex items-center justify-between gap-2">
            <h2 id="who-secret-title" className="font-display text-xl font-bold text-ink">
              Tu personaje secreto
            </h2>
            <span className="pill bg-grape-soft text-[10px] text-grape-dark">No puedes verlo</span>
          </div>

          {state.your_solved ? (
            <div className="animate-pop-in relative mt-3 flex items-center gap-4 rounded-[24px] border-2 border-mint/50 bg-mint-soft/40 p-4">
              <span className="grid size-20 shrink-0 place-items-center rounded-3xl bg-white/10 text-5xl shadow-sm" aria-hidden>
                {yourCharacter?.emoji ?? '🎉'}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-mint-dark">¡Lo descubriste!</p>
                <p className="font-display text-2xl font-bold leading-tight text-ink">{yourCharacter?.name ?? 'Tu personaje'}</p>
                <p className="mt-0.5 text-xs font-bold text-muted">
                  Sumaste {state.your_score} {state.your_score === 1 ? 'punto' : 'puntos'}
                </p>
              </div>
            </div>
          ) : (
            <div className="relative mt-3 flex items-center gap-4 rounded-[24px] border border-white/[0.07] bg-gradient-to-br from-grape-soft/70 to-surface-2 p-4">
              <span className="grid size-20 shrink-0 place-items-center rounded-3xl bg-grape/20 text-5xl shadow-inner ring-2 ring-grape/30" aria-hidden>
                ❓
              </span>
              <div className="min-w-0">
                <p className="font-display text-2xl font-bold leading-tight text-ink">¿Quién soy?</p>
                <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
                  Pregunta en el chat y responde las preguntas de los demás. Tacha personajes y acusa cuando lo tengas claro.
                </p>
              </div>
            </div>
          )}

          {finished && !state.your_solved && (
            <p className="relative mt-3 rounded-2xl bg-cream px-3.5 py-2.5 text-center text-xs font-bold text-muted">
              Se acabó el tiempo. ¡La próxima lo logras!
            </p>
          )}

          {feedback && (
            <p
              role="status"
              className={clsx(
                'animate-pop-in relative mt-3 rounded-2xl px-3.5 py-2.5 text-sm font-extrabold leading-snug',
                feedback.startsWith('¡Correcto') ? 'bg-mint-soft text-mint-dark' : 'bg-coral-soft text-coral-dark',
              )}
            >
              {feedback}
            </p>
          )}

          {isBlocked && (
            <p className="relative mt-2 text-center text-xs font-extrabold text-coral-dark">
              Espera {blocked.seconds} s antes de volver a acusar.
            </p>
          )}
        </section>

        <section className="card p-4 sm:p-5" aria-labelledby="who-others-title">
          <h2 id="who-others-title" className="font-display text-xl font-bold text-ink">
            Los personajes de los demás
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-muted">
            Ellos no ven el suyo, pero tú sí. Úsalos para responder sus preguntas con sinceridad.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {otherPlayers.map((playerId) => {
              const player = displayPlayer(snapshot, playerId);
              const secretId = secretOf(state, playerId);
              const character = secretId !== null ? characterById.get(secretId) : null;
              const solved = isSolvedFor(state, playerId);
              return (
                <div
                  key={playerId}
                  className={clsx(
                    'flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5',
                    solved ? 'border-mint/30 bg-mint-soft/25' : 'border-white/[0.06] bg-white/[0.03]',
                  )}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-grape/15 text-2xl" aria-hidden>
                    {character?.emoji ?? '❔'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                    <p className="truncate text-[11px] font-bold text-grape-dark">{character ? character.name : '—'}</p>
                  </div>
                  <Avatar avatar={player.avatar} size="xs" />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        {/* Chat de preguntas y respuestas */}
        <section className="card flex min-h-[480px] flex-col overflow-hidden" aria-labelledby="who-chat-title">
          <div className="border-b border-white/[0.07] bg-gradient-to-r from-grape-soft/80 via-surface to-surface px-4 py-3.5 sm:px-5">
            <h2 id="who-chat-title" className="font-display text-xl font-bold leading-tight text-ink">
              Chat de Sí o No
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-muted">
              Escribe una pregunta sobre tu personaje; los demás te responden con Sí o No. También puedes responder las preguntas de otros.
            </p>
          </div>

          <div ref={chatScrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" style={{ maxHeight: '440px' }}>
            {state.chat.length === 0 && (
              <div className="flex h-full min-h-[230px] flex-col items-center justify-center text-center">
                <div className="flex -space-x-2" aria-hidden>
                  <span className="grid size-12 place-items-center rounded-2xl bg-grape-soft text-2xl ring-2 ring-surface">🙋</span>
                  <span className="grid size-12 place-items-center rounded-2xl bg-sky-soft text-2xl ring-2 ring-surface">💬</span>
                </div>
                <p className="mt-3 font-display text-lg font-bold text-ink">El chat está vacío</p>
                <p className="mt-1 max-w-xs text-xs font-semibold leading-relaxed text-muted">
                  {state.your_solved
                    ? 'Ya descubriste tu personaje. Puedes ayudar respondiendo las preguntas de los demás.'
                    : 'Haz la primera pregunta sobre tu personaje. Por ejemplo: «¿Soy un animal que vuela?».'}
                </p>
              </div>
            )}

            {state.chat.map((event) => {
              if (event.type === 'guess') {
                return (
                  <div
                    key={event.id}
                    className={clsx(
                      'mx-auto max-w-[94%] rounded-2xl border px-3.5 py-2.5 text-center text-xs font-bold',
                      event.correct
                        ? 'border-mint/40 bg-mint-soft/60 text-mint-dark'
                        : 'border-coral/25 bg-coral-soft/50 text-coral-dark',
                    )}
                  >
                    <span className="font-extrabold text-ink">{displayPlayer(snapshot, event.player_id).nickname}</span>{' '}
                    acusó a <span className="font-extrabold text-ink">{event.name}</span> ·{' '}
                    {event.correct ? '¡Correcto!' : 'Fallo'}
                  </div>
                );
              }
              const asker = displayPlayer(snapshot, event.player_id);
              const mine = event.player_id === viewerId;
              const askerActive = activeIds.has(event.player_id);
              const askerSecretId = secretOf(state, event.player_id);
              const askerSecret = askerSecretId !== null ? characterById.get(askerSecretId) ?? null : null;
              const canAnswer = !mine && event.answer === null && askerActive && !finished;
              return (
                <div key={event.id} className={clsx('flex items-end gap-2', mine && 'flex-row-reverse')}>
                  <Avatar avatar={asker.avatar} size="xs" className="mb-0.5 ring-2 ring-white/10" />
                  <div className={clsx('max-w-[86%]', mine ? 'items-end text-right' : 'items-start')}>
                    <p className="mb-1 px-1 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                      {mine ? 'Tú' : asker.nickname}
                    </p>
                    <div
                      className={clsx(
                        'rounded-[20px] border px-3.5 py-2.5 text-sm font-bold leading-snug',
                        mine
                          ? 'rounded-br-md border-grape/40 bg-grape/20 text-ink'
                          : 'rounded-bl-md border-white/10 bg-white/[0.05] text-ink',
                      )}
                    >
                      {event.text}
                    </div>
                    {event.answer !== null ? (
                      <div className={clsx('mt-1.5 flex flex-wrap items-center gap-1.5', mine && 'justify-end')}>
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold',
                            event.answer ? 'bg-mint text-[#04231b]' : 'bg-coral text-[#2b0a14]',
                          )}
                        >
                          {event.answer ? <Check className="size-3" strokeWidth={3.5} aria-hidden /> : <X className="size-3" strokeWidth={3.5} aria-hidden />}
                          {event.answer ? 'Sí' : 'No'}
                        </span>
                        <span className="text-[10px] font-semibold text-muted">
                          respondió {event.answered_by !== null ? displayPlayer(snapshot, event.answered_by).nickname : 'otro jugador'}
                        </span>
                      </div>
                    ) : canAnswer ? (
                      <div className="mt-2 rounded-2xl border border-sun/35 bg-sun-soft/50 p-2.5 text-left">
                        <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-sun-dark">
                          Respuesta sobre {asker.nickname}:
                          {askerSecret && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 font-extrabold text-ink">
                              <span aria-hidden>{askerSecret.emoji}</span>
                              {askerSecret.name}
                            </span>
                          )}
                        </p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void answerQuestion(event, true)}
                            disabled={answerPending !== null || busy}
                            className="btn btn-mint btn-sm flex-1"
                            aria-label={`Responder Sí a ${asker.nickname}`}
                          >
                            {answerPending === `${event.id}-yes` ? <Spinner className="size-4" /> : <Check className="size-4" strokeWidth={3} aria-hidden />}
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => void answerQuestion(event, false)}
                            disabled={answerPending !== null || busy}
                            className="btn btn-sm flex-1 bg-coral text-[#2b0a14] shadow-[0_4px_0_0_#7f1d1d] hover:brightness-105 disabled:shadow-none"
                            aria-label={`Responder No a ${asker.nickname}`}
                          >
                            {answerPending === `${event.id}-no` ? <Spinner className="size-4" /> : <X className="size-4" strokeWidth={3} aria-hidden />}
                            No
                          </button>
                        </div>
                      </div>
                    ) : event.answer === null ? (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-muted">
                        {mine && <Spinner className="size-3.5" />}
                        {mine
                          ? 'Esperando que otro jugador responda…'
                          : askerActive
                            ? 'Esperando respuesta…'
                            : 'Sin respuesta'}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/[0.07] bg-[#121726] p-3.5 sm:p-4">
            {finished ? (
              <p className="text-center text-sm font-extrabold text-muted">La partida terminó.</p>
            ) : state.your_solved ? (
              <p className="text-center text-xs font-bold text-muted">
                Ya descubriste tu personaje. Ayuda respondiendo las preguntas pendientes de los demás.
              </p>
            ) : myPending ? (
              <p className="rounded-2xl bg-sun-soft/70 px-3.5 py-2.5 text-center text-sm font-extrabold text-sun-dark">
                Tu pregunta «{myPending.text}» está esperando respuesta.
              </p>
            ) : (
              <>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submitQuestion();
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <label htmlFor="who-question-text" className="sr-only">
                    Pregunta de Sí o No sobre tu personaje
                  </label>
                  <input
                    id="who-question-text"
                    value={questionText}
                    onChange={(event) => setQuestionText(event.target.value)}
                    maxLength={160}
                    disabled={askPending || busy}
                    placeholder="¿Soy…? Escribe tu pregunta de Sí o No"
                    className="input-field min-w-0 flex-1 py-2.5 text-sm"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    disabled={busy || questionText.trim().length < 3}
                    className="btn btn-primary btn-md shrink-0"
                  >
                    {askPending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                    Preguntar
                  </button>
                </form>
                <div className="mt-2.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
                    Ideas para preguntar ({state.questions.length})
                  </p>
                  <div className="mt-1.5 flex max-h-[84px] flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {state.questions.map((question) => (
                      <button
                        key={question.id}
                        type="button"
                        disabled={busy}
                        onClick={() => setQuestionText(question.label)}
                        className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold text-muted transition hover:border-grape/40 hover:text-ink"
                      >
                        {question.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Personajes candidatos */}
        <section className="card p-4 sm:p-5" aria-labelledby="who-candidates-title">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="who-candidates-title" className="font-display text-xl font-bold text-ink">
                Tus candidatos
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-muted">
                Toca una tarjeta para descartarla si crees que no es. Cuando estés seguro, pulsa <strong>Acusar</strong>.
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <span className="pill bg-grape-soft text-[10px] text-grape-dark">
                {remainingCandidates} de {state.characters.length} posibles
              </span>
              <button
                type="button"
                onClick={() => queueMarks([])}
                disabled={finished || marks.length === 0}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-muted transition hover:text-ink disabled:opacity-40"
              >
                <RotateCcw className="size-3" aria-hidden />
                Limpiar marcas
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {state.characters.map((character, index) => {
              const eliminated = markSet.has(character.id);
              const canAccuse = !eliminated && !state.your_solved && !finished;
              return (
                <div
                  key={character.id}
                  className={clsx(
                    'relative flex flex-col rounded-[20px] border-2 p-1.5 text-center transition-all',
                    eliminated
                      ? 'border-white/[0.04] bg-cream/45 opacity-55'
                      : 'border-white/[0.07] bg-gradient-to-br hover:-translate-y-0.5 hover:border-grape/45',
                    !eliminated && CARD_TONES[index % CARD_TONES.length],
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleMark(character.id)}
                    disabled={finished}
                    aria-pressed={eliminated}
                    aria-label={`${eliminated ? 'Quitar descartado de' : 'Descartar a'} ${character.name}`}
                    className="group relative block w-full rounded-2xl pb-1 disabled:cursor-default"
                  >
                    <span
                      className={clsx(
                        'mx-auto grid size-14 place-items-center rounded-2xl bg-white/[0.06] text-3xl shadow-inner transition sm:size-16 sm:text-4xl',
                        eliminated && 'grayscale',
                      )}
                      aria-hidden
                    >
                      {character.emoji}
                    </span>
                    {eliminated && (
                      <span className="pointer-events-none absolute left-1/2 top-7 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-md border-2 border-coral/80 bg-[#1b111d]/85 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-coral">
                        Descartado
                      </span>
                    )}
                    <span
                      title={character.name}
                      className={clsx(
                        'mt-1.5 line-clamp-2 block min-h-[2.1em] text-center text-[11px] font-extrabold leading-tight text-ink',
                        eliminated && 'line-through',
                      )}
                    >
                      {character.name}
                    </span>
                  </button>
                  {canAccuse && (
                    <button
                      type="button"
                      onClick={() => setSelectedId(character.id)}
                      disabled={busy || isBlocked}
                      className="mt-0.5 w-full rounded-full bg-white/[0.06] py-1 text-[10px] font-extrabold text-muted transition hover:bg-grape hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`Acusar a ${character.name}`}
                    >
                      Acusar
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-3 text-center text-[11px] font-semibold text-muted">
            Acertar suma por orden: 100, 80, 65, 50… Fallar bloquea 6 segundos.
          </p>
        </section>
      </div>

      <Modal
        open={selected !== null}
        onClose={() => {
          if (!guessPending) setSelectedId(null);
        }}
        locked={guessPending}
        maxWidth="max-w-md"
        title={selected ? `¿Acusar a ${selected.name}?` : ''}
      >
        {selected && (
          <div className="text-center">
            <span className="mx-auto grid size-24 place-items-center rounded-[28px] bg-grape-soft text-6xl" aria-hidden>
              {selected.emoji}
            </span>
            <p className="mt-3 text-[15px] font-semibold leading-relaxed text-muted">
              Si <strong>{selected.name}</strong> no es tu personaje, deberás esperar 6 segundos antes de volver a intentarlo.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
              <button type="button" onClick={() => setSelectedId(null)} disabled={guessPending} className="btn btn-white btn-lg sm:flex-1">
                Cancelar
              </button>
              <button type="button" onClick={() => void confirmAccuse()} disabled={guessPending || isBlocked} className="btn btn-primary btn-lg sm:flex-1">
                {guessPending ? <Spinner className="size-5" /> : <Target className="size-5" aria-hidden />}
                Sí, acusar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
