import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, RotateCcw, Send, X } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import type { Snapshot } from '../../types';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { Modal } from '../../components/Modal';
import { useSound } from '../../contexts/SoundContext';
import { CharacterAvatar, characterAttributes, type GuessCharacter } from './CharacterAvatar';

interface GuessQuestion {
  id: string;
  label: string;
}

interface PendingQuestion {
  id: string;
  asker_id: number;
  text: string;
  asked_at: number;
}

interface GuessEvent {
  type: 'question' | 'guess' | 'pass';
  id?: string;
  player_id: number;
  text?: string;
  bank_id?: string | null;
  answer?: boolean;
  answered_by?: number;
  asked_at?: number;
  answered_at?: number;
  character_id?: number;
  name?: string;
  correct?: boolean;
  at?: number;
}

interface GuessState {
  phase: 'asking' | 'answering' | 'deciding' | 'finished';
  player_ids: number[];
  turn_player_id: number | null;
  winner_player_id: number | null;
  forfeited_by: number | null;
  characters: GuessCharacter[];
  questions: GuessQuestion[];
  pending_question: PendingQuestion | null;
  answerer_player_id: number | null;
  your_secret_id: number | null;
  opponent_secret_id: number | null;
  eliminated: number[];
  history: GuessEvent[];
}

export function GuessWhoGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as GuessState | undefined;
  if (!state) return null;
  return (
    <GuessWhoBoard
      key={`${state.player_ids.join('-')}`}
      snapshot={props.snapshot}
      state={state}
      onAction={props.onAction}
    />
  );
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x - y);
  const sortedB = [...b].sort((x, y) => x - y);
  return sortedA.every((value, index) => value === sortedB[index]);
}

function GuessWhoBoard({
  snapshot,
  state,
  onAction,
}: {
  snapshot: Snapshot;
  state: GuessState;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const viewerId = snapshot.viewer.player_id;
  const opponentId = state.player_ids.find((id) => id !== viewerId) ?? null;
  const opponent = opponentId !== null ? displayPlayer(snapshot, opponentId) : null;
  const history = state.history ?? [];
  const characters = state.characters;
  const finished = state.phase === 'finished';
  const isMyTurn = !finished && state.turn_player_id === viewerId;
  const mySecret = characters.find((character) => character.id === state.your_secret_id) ?? null;
  const revealedOpponent =
    finished && state.opponent_secret_id !== null
      ? characters.find((character) => character.id === state.opponent_secret_id) ?? null
      : null;

  const [questionText, setQuestionText] = useState('');
  const [bankId, setBankId] = useState<string | null>(null);
  const [askPending, setAskPending] = useState(false);
  const [answerPending, setAnswerPending] = useState<boolean | null>(null);
  const [passPending, setPassPending] = useState(false);
  const [markPending, setMarkPending] = useState(false);
  const markQueueRef = useRef<number[] | null>(null);
  const markSendingRef = useRef(false);
  const lastConfirmedMarksRef = useRef<number[]>(state.eliminated ?? []);
  const marksRef = useRef<number[]>(state.eliminated ?? []);
  const [marks, setMarks] = useState<number[]>(state.eliminated ?? []);
  const [guessTarget, setGuessTarget] = useState<GuessCharacter | null>(null);
  const [guessPending, setGuessPending] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const server = state.eliminated ?? [];
    lastConfirmedMarksRef.current = server;
    if (markSendingRef.current || markQueueRef.current !== null) return;
    marksRef.current = server;
    setMarks((previous) => (sameIds(previous, server) ? previous : server));
  }, [state.eliminated]);

  const pending = state.pending_question;
  const pendingMine = pending?.asker_id === viewerId;
  const pendingForMe = Boolean(pending && pending.asker_id !== viewerId && state.phase === 'answering');
  const lastMineQuestion = useMemo(() => {
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const event = history[index];
      if (event.type === 'question' && event.player_id === viewerId) return event;
    }
    return null;
  }, [history, viewerId]);
  const answeredQuestions = useMemo(() => history.filter((event) => event.type === 'question'), [history]);
  const chatItems = useMemo(() => history.filter((event) => event.type !== 'pass'), [history]);

  useEffect(() => {
    const container = chatScrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [history.length, pending?.id, state.phase]);

  if (opponent === null || opponentId === null) return null;

  const submitQuestion = async () => {
    const clean = questionText.trim().replace(/\s+/g, ' ');
    if (!isMyTurn || state.phase !== 'asking' || askPending || clean.length < 3) return;
    setAskPending(true);
    const payload: Record<string, unknown> = { text: clean };
    if (bankId) payload.bank_id = bankId;
    const result = await onAction('ask', payload);
    if (result) {
      play('click');
      setQuestionText('');
      setBankId(null);
    }
    setAskPending(false);
  };

  const answerQuestion = async (answer: boolean) => {
    if (!pending || state.phase !== 'answering' || answerPending !== null || pendingMine) return;
    setAnswerPending(answer);
    const result = await onAction('answer', { answer });
    if (result) play('click');
    setAnswerPending(null);
  };

  const pass = async () => {
    if (!isMyTurn || finished || passPending) return;
    setPassPending(true);
    const result = await onAction('pass', {});
    if (result) play('click');
    setPassPending(false);
  };

  // Los tachados se aplican de forma optimista y se encolan: tocar varias cartas
  // seguidas ya no se pierde mientras la petición anterior está en vuelo.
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

  const confirmGuess = async () => {
    if (!guessTarget || guessPending) return;
    const target = guessTarget;
    setGuessPending(true);
    const result = await onAction('guess', { character_id: target.id });
    setGuessPending(false);
    setGuessTarget(null);
    if (result) {
      const nextState = result.session?.state as Partial<GuessState> | undefined;
      if (nextState?.winner_player_id === viewerId) play('win');
      else play('lose');
    }
  };

  const markSet = new Set(marks);
  const remaining = characters.length - marks.length;
  const busy = askPending || answerPending !== null || passPending || markPending || guessPending;

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* Secretos y rival */}
      <div className="grid gap-3.5 md:grid-cols-2">
        <div className="relative flex items-center gap-3 overflow-hidden rounded-[26px] border border-mint/25 bg-gradient-to-br from-mint-soft to-surface p-4">
          <div className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-mint/10 blur-2xl" aria-hidden />
          {mySecret && <CharacterAvatar character={mySecret} className="w-[78px] shrink-0" />}
          <div className="relative min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-mint-dark">Tu personaje secreto</p>
            <p className="mt-0.5 font-display text-2xl font-bold leading-none text-ink">{mySecret?.name ?? '—'}</p>
            {mySecret && <p className="mt-1 text-[11px] font-bold leading-snug text-muted">{characterAttributes(mySecret)}</p>}
          </div>
        </div>
        <div className="relative flex items-center gap-3 overflow-hidden rounded-[26px] border border-sky/25 bg-gradient-to-br from-sky-soft to-surface p-4">
          <div className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-sky/10 blur-2xl" aria-hidden />
          <Avatar avatar={opponent.avatar} size="lg" />
          <div className="relative min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-sky-dark">Tu rival</p>
            <p className="mt-0.5 truncate font-display text-2xl font-bold leading-none text-ink">{opponent.nickname}</p>
            {revealedOpponent ? (
              <p className="mt-1 text-[11px] font-extrabold text-sun-dark">Su personaje era {revealedOpponent.name}</p>
            ) : (
              <p className="mt-1 text-[11px] font-bold leading-snug text-muted">
                Piensa una pregunta de Sí o No y descubre su personaje.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        {/* Chat de preguntas */}
        <section className="card flex min-h-[430px] flex-col overflow-hidden" aria-labelledby="guess-chat-title">
          <div className="border-b border-white/[0.07] bg-gradient-to-r from-grape-soft/80 via-surface to-surface px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="guess-chat-title" className="font-display text-xl font-bold leading-tight text-ink">
                  Chat de preguntas
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-muted">
                  Pregunta en voz alta o por chat; tu rival responde <strong className="text-mint-dark">Sí</strong> o{' '}
                  <strong className="text-coral-dark">No</strong>.
                </p>
              </div>
              {!finished && (
                <span
                  className={clsx(
                    'pill text-[10px]',
                    isMyTurn ? 'bg-mint-soft text-mint-dark' : 'bg-sky-soft text-sky-dark',
                  )}
                >
                  {state.phase === 'answering'
                    ? pendingMine
                      ? `Esperando a ${opponent.nickname}`
                      : 'Te toca responder'
                    : isMyTurn
                      ? 'Tu turno'
                      : `Turno de ${opponent.nickname}`}
                </span>
              )}
            </div>
          </div>

          <div ref={chatScrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5" style={{ maxHeight: '380px' }}>
            {chatItems.length === 0 && !pending && (
              <div className="flex h-full min-h-[230px] flex-col items-center justify-center text-center">
                <div className="flex -space-x-2" aria-hidden>
                  <span className="grid size-12 place-items-center rounded-2xl bg-sky-soft text-2xl ring-2 ring-surface">💬</span>
                  <span className="grid size-12 place-items-center rounded-2xl bg-grape-soft text-2xl ring-2 ring-surface">❓</span>
                </div>
                <p className="mt-3 font-display text-lg font-bold text-ink">Empieza la conversación</p>
                <p className="mt-1 max-w-xs text-xs font-semibold leading-relaxed text-muted">
                  {isMyTurn
                    ? 'Escribe tu primera pregunta de Sí o No para descubrir el personaje rival.'
                    : `${opponent.nickname} está pensando su primera pregunta.`}
                </p>
              </div>
            )}

            {history.map((event, index) => {
              if (event.type === 'pass') {
                return (
                  <p key={`pass-${index}`} className="text-center text-[11px] font-bold text-muted/80">
                    {displayPlayer(snapshot, event.player_id).nickname} pasó el turno
                  </p>
                );
              }
              if (event.type === 'guess') {
                return (
                  <div
                    key={`guess-${index}`}
                    className={clsx(
                      'mx-auto max-w-[92%] rounded-2xl border px-3.5 py-2.5 text-center text-xs font-bold',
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
              const mine = event.player_id === viewerId;
              const actor = displayPlayer(snapshot, event.player_id);
              return (
                <div key={event.id ?? `question-${index}`} className={clsx('flex items-end gap-2', mine && 'flex-row-reverse')}>
                  <Avatar avatar={actor.avatar} size="xs" className="mb-0.5 ring-2 ring-white/10" />
                  <div className={clsx('max-w-[82%]', mine ? 'items-end text-right' : 'items-start')}>
                    <p className="mb-1 px-1 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                      {mine ? 'Tú' : actor.nickname}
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
                    <div className={clsx('mt-1.5 flex items-center gap-1.5', mine && 'justify-end')}>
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
                        respondió {event.answered_by ? displayPlayer(snapshot, event.answered_by).nickname : 'el rival'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {pending && (
              <div className={clsx('flex items-end gap-2', pendingMine && 'flex-row-reverse')}>
                <Avatar
                  avatar={pendingMine ? snapshot.players.find((p) => p.id === viewerId)?.avatar ?? 'zorro' : opponent.avatar}
                  size="xs"
                  className="mb-0.5 ring-2 ring-white/10"
                />
                <div className={clsx('max-w-[84%]', pendingMine ? 'items-end text-right' : 'items-start')}>
                  <p className="mb-1 px-1 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                    {pendingMine ? 'Tú' : opponent.nickname}
                  </p>
                  <div
                    className={clsx(
                      'rounded-[20px] border px-3.5 py-2.5 text-sm font-bold leading-snug',
                      pendingMine
                        ? 'rounded-br-md border-grape/40 bg-grape/20 text-ink'
                        : 'rounded-bl-md border-sun/40 bg-sun-soft/60 text-ink',
                    )}
                  >
                    {pending.text}
                  </div>
                  {pendingMine ? (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-muted">
                      <Spinner className="size-3.5" />
                      Esperando la respuesta de {opponent.nickname}…
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void answerQuestion(true)}
                        disabled={answerPending !== null || busy}
                        className="btn btn-mint btn-sm min-w-[88px]"
                        aria-label="Responder Sí"
                      >
                        {answerPending === true ? <Spinner className="size-4" /> : <Check className="size-4" strokeWidth={3} aria-hidden />}
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => void answerQuestion(false)}
                        disabled={answerPending !== null || busy}
                        className="btn btn-sm min-w-[88px] bg-coral text-[#2b0a14] shadow-[0_4px_0_0_#7f1d1d] hover:brightness-105 disabled:shadow-none"
                        aria-label="Responder No"
                      >
                        {answerPending === false ? <Spinner className="size-4" /> : <X className="size-4" strokeWidth={3} aria-hidden />}
                        No
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Controles de turno */}
          <div className="border-t border-white/[0.07] bg-[#121726] p-3.5 sm:p-4">
            {finished ? (
              <p className="text-center text-sm font-extrabold text-muted">
                {state.winner_player_id === viewerId
                  ? '¡Descubriste el personaje secreto y ganaste!'
                  : `${state.winner_player_id ? displayPlayer(snapshot, state.winner_player_id).nickname : 'Tu rival'} descubrió tu personaje.`}
              </p>
            ) : pendingForMe ? (
              <p className="rounded-2xl bg-sun-soft/70 px-3.5 py-2.5 text-center text-sm font-extrabold text-sun-dark">
                Responde la pregunta de {opponent.nickname} con Sí o No.
              </p>
            ) : isMyTurn && state.phase === 'asking' ? (
              <>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submitQuestion();
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <label htmlFor="guess-question-text" className="sr-only">
                    Tu pregunta de Sí o No
                  </label>
                  <input
                    id="guess-question-text"
                    value={questionText}
                    onChange={(event) => {
                      setQuestionText(event.target.value);
                      setBankId(null);
                    }}
                    maxLength={160}
                    disabled={askPending || busy}
                    placeholder="Ej.: ¿Tiene el pelo rojo?"
                    className="input-field min-w-0 flex-1 py-2.5 text-sm"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    disabled={busy || questionText.trim().length < 3}
                    className="btn btn-primary btn-md shrink-0"
                  >
                    {askPending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                    Enviar pregunta
                  </button>
                </form>
                <div className="mt-2.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
                    Ideas para preguntar ({state.questions.length})
                  </p>
                  <div className="mt-1.5 flex max-h-[76px] flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {state.questions.map((question) => {
                      const active = bankId === question.id;
                      return (
                        <button
                          key={question.id}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setQuestionText(question.label);
                            setBankId(question.id);
                          }}
                          className={clsx(
                            'rounded-full border px-2.5 py-1 text-[11px] font-bold transition',
                            active
                              ? 'border-grape bg-grape-soft text-grape-dark'
                              : 'border-white/10 bg-white/[0.04] text-muted hover:border-grape/40 hover:text-ink',
                          )}
                        >
                          {question.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-muted">También puedes acusar sin preguntar.</p>
                  <button type="button" onClick={() => void pass()} disabled={busy} className="btn btn-white btn-sm shrink-0">
                    Pasar turno
                  </button>
                </div>
              </>
            ) : isMyTurn && state.phase === 'deciding' ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Última respuesta</p>
                  <p className="mt-0.5 text-sm font-extrabold text-ink">
                    {lastMineQuestion?.answer ? '¡Sí! Ahora descarta personajes o acusa.' : 'No. Descarta personajes o pasa el turno.'}
                  </p>
                </div>
                <button type="button" onClick={() => void pass()} disabled={busy} className="btn btn-white btn-sm shrink-0">
                  {passPending ? <Spinner className="size-4" /> : null}
                  Pasar turno
                </button>
              </div>
            ) : (
              <p className="flex items-center justify-center gap-2 text-center text-xs font-bold text-muted">
                <Spinner className="size-4 text-sky-dark" />
                {state.phase === 'answering' && pending
                  ? pendingMine
                    ? `Esperando la respuesta de ${opponent.nickname}…`
                    : `${opponent.nickname} está esperando tu respuesta…`
                  : `${opponent.nickname} está pensando su pregunta. Puedes ir tachando personajes.`}
              </p>
            )}
          </div>
        </section>

        {/* Tablero de personajes */}
        <section className="card p-4 sm:p-5" aria-labelledby="guess-board-title">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="guess-board-title" className="font-display text-xl font-bold leading-tight text-ink">
                Personajes
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-muted">
                Toca una tarjeta para tacharla si crees que no es. Quedan <strong>{remaining}</strong> sin tachar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => queueMarks([])}
              disabled={finished || marks.length === 0}
              className="btn btn-ghost btn-sm shrink-0 text-[11px] text-muted"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Limpiar marcas
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {characters.map((character) => {
              const eliminated = markSet.has(character.id);
              const isMine = character.id === state.your_secret_id;
              const isRevealedOpponent = revealedOpponent?.id === character.id;
              const canAccuse = !finished && !eliminated && !isMine && isMyTurn && (state.phase === 'asking' || state.phase === 'deciding');
              return (
                <div
                  key={character.id}
                  className={clsx(
                    'relative flex flex-col rounded-[20px] border-2 p-2 text-center transition-all',
                    eliminated
                      ? 'border-white/[0.04] bg-cream/45 opacity-55'
                      : isRevealedOpponent
                        ? 'border-sun bg-sun-soft/70 shadow-[0_3px_0_0_#b45309]'
                        : isMine
                          ? 'border-mint/50 bg-mint-soft/30'
                          : 'border-white/[0.07] bg-white/[0.035] hover:-translate-y-0.5 hover:border-sky/45',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleMark(character.id)}
                    disabled={finished}
                    aria-pressed={eliminated}
                    aria-label={`${eliminated ? 'Quitar tachado de' : 'Tachar a'} ${character.name}. ${characterAttributes(character)}`}
                    className="group relative block w-full rounded-2xl disabled:cursor-default"
                  >
                    <CharacterAvatar character={character} eliminated={eliminated} className="max-w-[58px]" />
                    {eliminated && (
                      <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-md border-2 border-coral/80 bg-[#1b111d]/85 px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-coral">
                        Descartado
                      </span>
                    )}
                    <span
                      className={clsx(
                        'mt-0.5 block truncate font-display text-[13px] font-bold leading-tight text-ink',
                        eliminated && 'line-through',
                      )}
                    >
                      {character.name}
                    </span>
                    <span className="mt-0.5 flex min-h-[16px] flex-wrap items-center justify-center gap-1">
                      {isMine && <span className="pill bg-mint px-2 py-0 text-[8px] text-[#04231b]">Tú</span>}
                      {isRevealedOpponent && <span className="pill bg-sun px-2 py-0 text-[8px] text-[#241604]">Rival</span>}
                    </span>
                  </button>
                  {canAccuse && (
                    <button
                      type="button"
                      onClick={() => setGuessTarget(character)}
                      disabled={busy}
                      className="mt-1 w-full rounded-full bg-coral/15 py-1 text-[10px] font-extrabold text-coral-dark transition hover:bg-coral hover:text-[#2b0a14] disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`Acusar a ${character.name}`}
                    >
                      Acusar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {answeredQuestions.length > 0 && (
            <p className="mt-3 text-center text-[11px] font-semibold text-muted">
              Llevan {answeredQuestions.length} {answeredQuestions.length === 1 ? 'pregunta' : 'preguntas'} en el chat.
            </p>
          )}
        </section>
      </div>

      <Modal
        open={guessTarget !== null}
        onClose={() => {
          if (!guessPending) setGuessTarget(null);
        }}
        locked={guessPending}
        maxWidth="max-w-md"
        title={guessTarget ? `¿Acusar a ${guessTarget.name}?` : ''}
      >
        {guessTarget && (
          <div className="text-center">
            <CharacterAvatar character={guessTarget} className="w-24" />
            <p className="mt-3 text-[15px] font-semibold leading-relaxed text-muted">
              Si <strong>{guessTarget.name}</strong> no es el personaje secreto de {opponent.nickname}, perderás el turno.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
              <button type="button" onClick={() => setGuessTarget(null)} disabled={guessPending} className="btn btn-white btn-lg sm:flex-1">
                Cancelar
              </button>
              <button type="button" onClick={() => void confirmGuess()} disabled={guessPending} className="btn btn-primary btn-lg sm:flex-1">
                {guessPending ? <Spinner className="size-5" /> : <Check className="size-5" aria-hidden />}
                Sí, acusar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
