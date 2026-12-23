import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, MessageCircle, RotateCcw, Search } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import type { Snapshot } from '../../types';
import { Avatar } from '../../components/Avatar';
import { TurnIndicator } from '../../components/TurnIndicator';
import { Spinner } from '../../components/Spinner';
import { Modal } from '../../components/Modal';
import { useSound } from '../../contexts/SoundContext';
import { CharacterAvatar, characterAttributes, type GuessCharacter } from './CharacterAvatar';

interface GuessQuestion {
  id: string;
  label: string;
}

interface GuessEvent {
  type: 'question' | 'guess';
  player_id: number;
  question_id?: string;
  label?: string;
  answer?: boolean;
  character_id?: number;
  name?: string;
  correct?: boolean;
}

interface GuessState {
  phase: 'asking' | 'deciding' | 'finished';
  player_ids: number[];
  turn_player_id: number | null;
  winner_player_id: number | null;
  forfeited_by: number | null;
  characters: GuessCharacter[];
  questions: GuessQuestion[];
  your_secret_id: number | null;
  opponent_secret_id: number | null;
  eliminated: number[];
  history: GuessEvent[];
}

export function GuessWhoGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as GuessState | undefined;
  if (!state) return null;
  return <GuessWhoBoard key={`${state.player_ids.join('-')}`} snapshot={props.snapshot} state={state} onAction={props.onAction} />;
}

function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x - y);
  const sortedB = [...b].sort((x, y) => x - y);
  return sortedA.every((value, index) => value === sortedB[index]);
}

function questionTarget(questionId: string): { attr: 'skin' | 'hair' | 'accessory'; value: string } {
  if (questionId.startsWith('piel_')) {
    const suffix = questionId.slice(5);
    return { attr: 'skin', value: suffix === 'amarilla' ? 'amarillo' : suffix === 'morada' ? 'morado' : suffix };
  }
  if (questionId.startsWith('pelo_')) {
    return { attr: 'hair', value: questionId.slice(5) };
  }
  return { attr: 'accessory', value: questionId };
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
  const revealedOpponent = finished && state.opponent_secret_id !== null
    ? characters.find((character) => character.id === state.opponent_secret_id) ?? null
    : null;

  const [questionChoice, setQuestionChoice] = useState('');
  const [askPending, setAskPending] = useState(false);
  const [passPending, setPassPending] = useState(false);
  const [markPending, setMarkPending] = useState(false);
  const markPendingRef = useRef(false);
  const [marks, setMarks] = useState<number[]>(state.eliminated ?? []);
  const [guessTarget, setGuessTarget] = useState<GuessCharacter | null>(null);
  const [guessPending, setGuessPending] = useState(false);

  useEffect(() => {
    if (markPendingRef.current) return;
    setMarks((previous) => (sameIds(previous, state.eliminated ?? []) ? previous : state.eliminated ?? []));
  }, [state.eliminated]);

  const answeredQuestions = useMemo(
    () => history.filter((event) => event.type === 'question'),
    [history],
  );
  const myAskedIds = useMemo(
    () => new Set(answeredQuestions.filter((event) => event.player_id === viewerId).map((event) => event.question_id)),
    [answeredQuestions, viewerId],
  );
  const availableQuestions = useMemo(
    () => state.questions.filter((question) => !myAskedIds.has(question.id)),
    [state.questions, myAskedIds],
  );
  const activeQuestionId = availableQuestions.some((q) => q.id === questionChoice)
    ? questionChoice
    : availableQuestions[0]?.id ?? '';
  const myAnswered = useMemo(
    () => answeredQuestions.filter((event) => event.player_id === viewerId),
    [answeredQuestions, viewerId],
  );
  const lastPublicQuestion = [...answeredQuestions].reverse()[0] ?? null;
  const lastMine = myAnswered[myAnswered.length - 1] ?? null;

  if (opponent === null || opponentId === null) return null;

  const ask = async () => {
    if (!isMyTurn || state.phase !== 'asking' || askPending || activeQuestionId === '') return;
    setAskPending(true);
    const result = await onAction('ask', { question_id: activeQuestionId });
    if (result) play('click');
    setAskPending(false);
  };

  const pass = async () => {
    if (!isMyTurn || finished || passPending) return;
    setPassPending(true);
    const result = await onAction('pass', {});
    if (result) play('click');
    setPassPending(false);
  };

  const applyMarks = async (next: number[]) => {
    if (markPendingRef.current || finished) return;
    const previous = marks;
    markPendingRef.current = true;
    setMarkPending(true);
    setMarks(next);
    const result = await onAction('set_eliminated', { ids: next });
    if (!result) setMarks(previous);
    markPendingRef.current = false;
    setMarkPending(false);
  };

  const toggleMark = (id: number) => {
    if (markPendingRef.current || finished) return;
    const next = marks.includes(id) ? marks.filter((value) => value !== id) : [...marks, id];
    void applyMarks(next);
  };

  const applyHints = () => {
    if (myAnswered.length === 0 || markPendingRef.current || finished) return;
    const wrong = characters
      .filter((character) =>
        myAnswered.some((event) => {
          const target = questionTarget(event.question_id ?? '');
          const matches = character[target.attr] === target.value;
          return matches !== Boolean(event.answer);
        }),
      )
      .map((character) => character.id)
      .filter((id) => id !== state.your_secret_id);
    play('click');
    void applyMarks(wrong);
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
  const busy = askPending || passPending || markPending || guessPending;

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Secreto propio + panel de turno */}
      <div className="grid gap-3.5 md:grid-cols-[240px_1fr]">
        <div className="flex items-center gap-3 rounded-[26px] bg-sky-soft p-3.5 ring-1 ring-sky/20">
          {mySecret && <CharacterAvatar character={mySecret} className="w-[78px] shrink-0" />}
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-sky-dark">Tu personaje secreto</p>
            <p className="mt-0.5 font-display text-2xl font-bold leading-none text-ink">{mySecret?.name ?? '—'}</p>
            {mySecret && <p className="mt-1 text-[11px] font-bold leading-snug text-ink/65">{characterAttributes(mySecret)}</p>}
            {revealedOpponent && (
              <p className="mt-2 rounded-xl bg-white/70 px-2 py-1 text-[11px] font-extrabold text-ink">
                Rival: {revealedOpponent.name}
              </p>
            )}
          </div>
        </div>

        <div className="card flex flex-col justify-center p-4 sm:p-5">
          {finished ? (
            <p className="text-center font-display text-xl font-bold text-ink">
              {state.winner_player_id === viewerId ? '¡Descubriste el personaje secreto!' : 'Partida terminada'}
            </p>
          ) : isMyTurn && state.phase === 'asking' ? (
            <>
              <p className="font-display text-lg font-bold leading-tight text-ink sm:text-xl">Haz una pregunta sobre el personaje rival</p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
                La respuesta será <strong>Sí</strong> o <strong>No</strong>. Después podrás acusar o pasar el turno.
              </p>
              {availableQuestions.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <label htmlFor="guess-question" className="sr-only">
                    Pregunta
                  </label>
                  <select
                    id="guess-question"
                    value={activeQuestionId}
                    onChange={(event) => setQuestionChoice(event.target.value)}
                    disabled={askPending || busy}
                    className="input-field min-w-0 flex-1 py-2.5 text-sm"
                  >
                    {availableQuestions.map((question) => (
                      <option key={question.id} value={question.id}>
                        {question.label}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => void ask()} disabled={busy || activeQuestionId === ''} className="btn btn-primary btn-md shrink-0">
                    {askPending ? <Spinner className="size-4" /> : <MessageCircle className="size-4" aria-hidden />}
                    Preguntar
                  </button>
                </div>
              ) : (
                <p className="mt-3 rounded-2xl bg-sun-soft px-3 py-2 text-xs font-bold text-ink">
                  Ya hiciste todas las preguntas posibles. ¡Es hora de acusar!
                </p>
              )}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-muted">También puedes arriesgarte a acusar sin preguntar.</p>
                <button type="button" onClick={() => void pass()} disabled={busy} className="btn btn-white btn-sm shrink-0">
                  Pasar turno
                </button>
              </div>
            </>
          ) : isMyTurn && state.phase === 'deciding' ? (
            <>
              <p className="font-display text-lg font-bold leading-tight text-ink sm:text-xl">
                {lastMine?.answer ? 'La respuesta fue ¡SÍ!' : 'La respuesta fue NO'}
              </p>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
                «{lastMine?.label ?? ''}» →{' '}
                <span className={clsx('font-extrabold', lastMine?.answer ? 'text-mint-dark' : 'text-coral-dark')}>
                  {lastMine?.answer ? 'Sí' : 'No'}
                </span>
                . ¿Ya sabes quién es? Toca <strong>Acusar</strong> en su tarjeta o pasa el turno.
              </p>
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => void pass()} disabled={busy} className="btn btn-white btn-sm">
                  {passPending ? <Spinner className="size-4" /> : null}
                  Pasar turno
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 font-display text-lg font-bold leading-tight text-ink sm:text-xl">
                <Spinner className="size-4 text-sky-dark" />
                Turno de {opponent.nickname}…
              </p>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
                Está pensando su pregunta. Mientras tanto puedes ir tachando personajes en tu tablero.
              </p>
            </>
          )}
        </div>
      </div>

      <TurnIndicator
        className="mt-3.5"
        active={isMyTurn}
        tone="sky"
        text={
          finished
            ? state.winner_player_id !== null
              ? `¡${displayPlayer(snapshot, state.winner_player_id).nickname} descubre al personaje secreto y gana!`
              : 'Partida terminada'
            : isMyTurn
              ? state.phase === 'asking'
                ? '¡Tu turno! Elige una pregunta y pulsa «Preguntar».'
                : '¡Tu turno! Decide: ¿acuso a alguien o paso?'
              : `Turno de ${opponent.nickname}…`
        }
        icon={isMyTurn ? <Search className="size-4" aria-hidden /> : undefined}
      />

      {lastPublicQuestion && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/75 px-3 py-2 text-center text-xs font-bold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Avatar
              avatar={displayPlayer(snapshot, lastPublicQuestion.player_id).avatar}
              size="xs"
              className="size-6 text-sm ring-0"
            />
            <span className="text-ink">{displayPlayer(snapshot, lastPublicQuestion.player_id).nickname}</span>
            preguntó: «{lastPublicQuestion.label}»
          </span>
          <span
            className={clsx(
              'pill px-2.5 py-0.5 text-[10px]',
              lastPublicQuestion.answer ? 'bg-mint text-white' : 'bg-coral text-white',
            )}
          >
            {lastPublicQuestion.answer ? 'Sí' : 'No'}
          </span>
        </div>
      )}

      {/* Tablero de personajes */}
      <section className="card mt-4 p-4 sm:p-5" aria-labelledby="guess-board-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="guess-board-title" className="font-display text-xl font-bold leading-tight text-ink">
              Personajes
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-muted">
              Toca una tarjeta para tacharla si crees que no es. Quedan <strong>{remaining}</strong> sin tachar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={applyHints}
              disabled={finished || markPending || myAnswered.length === 0}
              className="btn btn-ghost btn-sm text-[12px] text-sky-dark"
              title="Tacha automáticamente los personajes que no coinciden con tus preguntas respondidas"
            >
              <Search className="size-3.5" aria-hidden />
              Aplicar mis pistas
            </button>
            <button
              type="button"
              onClick={() => void applyMarks([])}
              disabled={finished || markPending || marks.length === 0}
              className="btn btn-ghost btn-sm text-[12px] text-muted"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Limpiar
            </button>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
          {characters.map((character) => {
            const eliminated = markSet.has(character.id);
            const isMine = character.id === state.your_secret_id;
            const isRevealedOpponent = revealedOpponent?.id === character.id;
            const canAccuse = !finished && !eliminated && !isMine;
            return (
              <div
                key={character.id}
                className={clsx(
                  'flex flex-col rounded-[20px] border-2 p-2 text-center transition-all',
                  eliminated
                    ? 'border-ink/[0.04] bg-cream/45 opacity-50'
                    : isRevealedOpponent
                      ? 'border-sun bg-sun-soft/70 shadow-[0_3px_0_0_#F3D27B]'
                      : isMine
                        ? 'border-mint/50 bg-mint-soft/30'
                        : 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-sky/40',
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleMark(character.id)}
                  disabled={finished || markPending}
                  aria-pressed={eliminated}
                  aria-label={`${eliminated ? 'Quitar tachado de' : 'Tachar a'} ${character.name}. ${characterAttributes(character)}`}
                  className="group block w-full rounded-2xl disabled:cursor-default"
                >
                  <CharacterAvatar character={character} eliminated={eliminated} />
                  <span
                    className={clsx(
                      'mt-1 block font-display text-[15px] font-bold leading-none text-ink',
                      eliminated && 'line-through',
                    )}
                  >
                    {character.name}
                  </span>
                  <span className="mt-1 flex min-h-[18px] flex-wrap items-center justify-center gap-1">
                    {isMine && <span className="pill bg-mint px-2 py-0.5 text-[9px] text-white">Tú</span>}
                    {isRevealedOpponent && <span className="pill bg-sun px-2 py-0.5 text-[9px] text-ink">Rival</span>}
                  </span>
                </button>
                {canAccuse && (
                  <button
                    type="button"
                    onClick={() => setGuessTarget(character)}
                    disabled={!isMyTurn || busy}
                    className="mt-1 w-full rounded-full bg-ink/[0.06] py-1.5 text-[11px] font-extrabold text-ink transition hover:bg-coral hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                    aria-label={`Acusar a ${character.name}`}
                  >
                    Acusar
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Historial */}
      <section className="card mt-4 p-4 sm:p-5" aria-labelledby="guess-history-title">
        <h2 id="guess-history-title" className="font-display text-lg font-bold text-ink">
          Preguntas y acusaciones
        </h2>
        {history.length === 0 ? (
          <p className="mt-2 rounded-2xl border-2 border-dashed border-ink/10 bg-cream/40 px-4 py-4 text-center text-xs font-semibold text-muted">
            Aún no hay preguntas. El anfitrión empieza preguntando.
          </p>
        ) : (
          <ul className="mt-2.5 max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {[...history].reverse().map((event, index) => {
              const actor = displayPlayer(snapshot, event.player_id);
              const isQuestion = event.type === 'question';
              return (
                <li key={`${history.length}-${index}`} className="flex items-start gap-2 rounded-2xl bg-cream/60 px-3 py-2 text-xs font-semibold text-ink/80">
                  <Avatar avatar={actor.avatar} size="xs" className="size-6 text-sm ring-0" />
                  <span className="min-w-0 flex-1 leading-snug">
                    <strong className="text-ink">{actor.nickname}</strong>{' '}
                    {isQuestion ? (
                      <>
                        preguntó «{event.label}»{' '}
                        <span
                          className={clsx(
                            'pill ml-0.5 px-2 py-0.5 text-[9px]',
                            event.answer ? 'bg-mint text-white' : 'bg-coral text-white',
                          )}
                        >
                          {event.answer ? 'Sí' : 'No'}
                        </span>
                      </>
                    ) : (
                      <>
                        acusó a <strong className="text-ink">{event.name}</strong>{' '}
                        <span
                          className={clsx(
                            'pill ml-0.5 px-2 py-0.5 text-[9px]',
                            event.correct ? 'bg-mint text-white' : 'bg-ink/10 text-muted',
                          )}
                        >
                          {event.correct ? '¡Correcto!' : 'Fallo'}
                        </span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
