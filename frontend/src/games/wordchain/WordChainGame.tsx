import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { BookOpen, Clock, Heart, Send, Sparkles, Timer } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface ChainEntry {
  word: string;
  player_id: number;
  letter: string;
  points: number;
}

interface WordChainState {
  phase: 'playing' | 'finished';
  player_ids: number[];
  lives: Record<string, number>;
  scores: Record<string, number>;
  turn_player_id: number | null;
  required_letter: string | null;
  last_word: string | null;
  last_player_id: number | null;
  chain: ChainEntry[];
  used_words: string[];
  turn_ms: number;
  deadline_at: number | null;
  winner_player_id: number | null;
  forfeited_by: string | number | null;
  dictionary: string[];
}

const START_LIVES = 3;

function normalizeWord(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n')
    .replace(/[^a-z]/g, '');
}

export function WordChainGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as WordChainState | undefined;
  if (!state) return null;
  return <WordChainBoard snapshot={props.snapshot} state={state} clockOffset={props.clockOffset} onAction={props.onAction} />;
}

function WordChainBoard({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: WordChainState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const viewerId = snapshot.viewer.player_id;
  const finished = state.phase === 'finished';
  const myLives = num(state.lives, viewerId);
  const isMyTurn = !finished && state.turn_player_id === viewerId && myLives > 0;
  const turnPlayer = displayPlayer(snapshot, state.turn_player_id);
  const lastPlayer = displayPlayer(snapshot, state.last_player_id);
  const { remainingMs, seconds } = useCountdown(state.deadline_at, clockOffset);

  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasMyTurn = useRef(false);

  useEffect(() => {
    setInput('');
  }, [state.turn_player_id, state.chain.length]);

  useEffect(() => {
    if (isMyTurn && !wasMyTurn.current) {
      inputRef.current?.focus({ preventScroll: true });
    }
    wasMyTurn.current = isMyTurn;
  }, [isMyTurn]);

  const usedSet = useMemo(() => new Set(state.used_words ?? []), [state.used_words]);
  const suggestions = useMemo(() => {
    const dictionary = state.dictionary ?? [];
    if (state.required_letter === null) {
      // Primera palabra: ideas variadas para empezar.
      return dictionary.slice(0, 24);
    }
    const letter = state.required_letter;
    return dictionary.filter((word) => {
      const normalized = normalizeWord(word);
      return normalized.startsWith(letter) && !usedSet.has(normalized);
    });
  }, [state.dictionary, state.required_letter, usedSet]);

  const progress = state.deadline_at !== null ? Math.min(100, Math.max(0, (remainingMs / Math.max(1, state.turn_ms)) * 100)) : 0;
  const urgent = isMyTurn && seconds <= 7;

  const playWord = async (raw: string) => {
    const word = raw.trim();
    if (!isMyTurn || pending || finished || word === '') return;
    setPending(true);
    const result = await onAction('word', { word });
    setPending(false);
    if (result) {
      setInput('');
      play('move');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await playWord(input);
  };

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Jugadores: vidas y puntos */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const lives = num(state.lives, playerId);
          const score = num(state.scores, playerId);
          const isTurn = !finished && state.turn_player_id === playerId;
          const eliminated = lives <= 0;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[142px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2 transition-all',
                isTurn && !eliminated && 'border-grape/50 bg-grape-soft/35 shadow-[0_4px_0_0_#D9C9FF]',
                eliminated && 'border-ink/[0.04] bg-cream/50 opacity-60',
                !isTurn && !eliminated && 'border-ink/[0.06]',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">
                  {player.nickname}
                  {player.is_you && <span className="ml-1 text-[10px] text-muted">(Tú)</span>}
                </p>
                <div className="mt-0.5 flex items-center gap-1" aria-label={`${lives} vidas`}>
                  {Array.from({ length: START_LIVES }, (_, index) => (
                    <Heart
                      key={index}
                      className={clsx('size-3.5', index < lives && !eliminated ? 'fill-coral text-coral' : 'fill-ink/10 text-ink/10')}
                      aria-hidden
                    />
                  ))}
                  {eliminated && <span className="ml-1 text-[10px] font-extrabold text-muted">Sin vidas</span>}
                </div>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-grape-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      {/* Panel principal */}
      <div className="rounded-[30px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-grape-soft text-grape-dark">
            <Sparkles className="size-3.5" aria-hidden />
            {finished ? 'Partida terminada' : isMyTurn ? '¡Tu turno!' : `Turno de ${turnPlayer.nickname}`}
          </span>
          {!finished && state.deadline_at !== null && (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
              )}
            >
              {urgent ? <Timer className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}
              {seconds} s
            </span>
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

        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {/* Letra obligatoria */}
          <div className="flex shrink-0 flex-col items-center">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">
              {state.required_letter ? 'Empieza con' : 'Primera palabra'}
            </span>
            <div
              className={clsx(
                'mt-1.5 grid size-[74px] place-items-center rounded-[24px] font-display text-[44px] font-bold uppercase leading-none shadow-[0_6px_0_0_rgba(43,36,64,0.12)] ring-2 ring-white/60 sm:size-[86px] sm:text-[54px]',
                state.required_letter ? 'bg-grape text-white' : 'bg-mint text-white',
              )}
            >
              {state.required_letter ?? 'A'}
            </div>
            {!state.required_letter && (
              <span className="mt-1.5 pill bg-mint-soft text-[9px] text-mint-dark">Cualquiera</span>
            )}
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            {finished ? (
              <p className="font-display text-xl font-bold text-ink">La cadena ha terminado.</p>
            ) : isMyTurn ? (
              <>
                <h2 className="font-display text-2xl font-bold leading-tight text-ink sm:text-[28px]">
                  {state.required_letter
                    ? `Escribe una palabra que empiece con «${state.required_letter.toUpperCase()}»`
                    : 'Empieza la cadena con cualquier palabra'}
                </h2>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">
                  {state.required_letter
                    ? 'La última letra de tu palabra será la letra con la que empiece el siguiente jugador.'
                    : 'Elige una palabra del diccionario de 3 letras o más. La última letra marcará el turno del siguiente.'}
                </p>
              </>
            ) : myLives <= 0 ? (
              <>
                <h2 className="font-display text-2xl font-bold leading-tight text-ink">Te quedaste sin vidas</h2>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">
                  Sigue mirando la partida: si quedan dos o más jugadores, la cadena continúa. Puedes enviar ánimos con las reacciones.
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display text-2xl font-bold leading-tight text-ink">
                  {turnPlayer.nickname} está pensando una palabra…
                </h2>
                <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">
                  {state.required_letter
                    ? `Debe empezar con «${state.required_letter.toUpperCase()}». Si se queda sin tiempo pierde una vida.`
                    : 'La primera palabra puede empezar con cualquier letra.'}
                  {turnPlayer.online ? '' : ' Está desconectado, pero su turno sigue corriendo.'}
                </p>
              </>
            )}

            {state.last_word && (
              <div className="mt-3 inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl bg-cream/70 px-3.5 py-2 sm:justify-start">
                <Avatar avatar={lastPlayer.avatar} size="xs" className="size-7 text-base ring-0" />
                <span className="text-xs font-bold text-muted">
                  {state.last_player_id === viewerId ? 'Tú dijiste' : `${lastPlayer.nickname} dijo`}
                </span>
                <span className="font-display text-lg font-bold text-ink">«{state.last_word}»</span>
              </div>
            )}
          </div>
        </div>

        {/* Formulario de palabra */}
        {!finished && isMyTurn && (
          <form onSubmit={handleSubmit} className="mt-4" noValidate>
            <label htmlFor="chain-word" className="sr-only">
              Escribe tu palabra
            </label>
            <div className="flex gap-2">
              <input
                ref={inputRef}
                id="chain-word"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value.slice(0, 20))}
                maxLength={20}
                disabled={pending}
                placeholder={state.required_letter ? `Palabra con «${state.required_letter.toUpperCase()}»…` : 'Escribe una palabra…'}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="input-field min-w-0 flex-1 text-base"
              />
              <button type="submit" disabled={pending || input.trim() === ''} className="btn btn-primary btn-md shrink-0">
                {pending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                Enviar
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Cadena de palabras */}
      <section className="card mt-3.5 p-4 sm:p-5" aria-labelledby="chain-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="chain-title" className="font-display text-lg font-bold text-ink">
            Cadena de palabras
          </h2>
          <span className="pill bg-cream text-[10px] text-muted">
            {state.chain?.length ?? 0} {(state.chain?.length ?? 0) === 1 ? 'palabra' : 'palabras'}
          </span>
        </div>
        {!state.chain || state.chain.length === 0 ? (
          <p className="mt-2 rounded-2xl border-2 border-dashed border-ink/10 bg-cream/40 px-4 py-4 text-center text-xs font-semibold text-muted">
            La cadena está vacía. La primera persona en jugar elige la palabra inicial.
          </p>
        ) : (
          <ol className="mt-2.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {state.chain.map((entry, index) => {
              const author = displayPlayer(snapshot, entry.player_id);
              const isLatest = index === state.chain.length - 1;
              return (
                <li
                  key={`${index}-${entry.word}`}
                  className={clsx(
                    'flex shrink-0 items-center gap-2 rounded-2xl border-2 px-3 py-2',
                    isLatest ? 'border-grape/45 bg-grape-soft/40' : 'border-ink/[0.05] bg-cream/50',
                  )}
                >
                  <Avatar avatar={author.avatar} size="xs" className="size-7 text-base ring-0" />
                  <div>
                    <p className="font-display text-base font-bold leading-none text-ink">{entry.word}</p>
                    <p className="mt-0.5 text-[10px] font-bold text-muted">
                      {author.is_you ? 'Tú' : author.nickname} · +{entry.points}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Ideas del diccionario */}
      <section className="card mt-3.5 p-4 sm:p-5" aria-labelledby="ideas-title">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-grape-soft text-grape-dark">
            <BookOpen className="size-4" aria-hidden />
          </span>
          <div>
            <h2 id="ideas-title" className="font-display text-lg font-bold leading-tight text-ink">
              {state.required_letter
                ? `Ideas con «${state.required_letter.toUpperCase()}»`
                : 'Ideas para empezar'}
            </h2>
            <p className="mt-0.5 text-xs font-semibold leading-relaxed text-muted">
              Toca una palabra para usarla o escribe otra que esté en el diccionario del juego. No se pueden repetir palabras.
            </p>
          </div>
        </div>
        <div className="mt-3 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {suggestions.map((word) => (
            <button
              key={word}
              type="button"
              disabled={!isMyTurn || pending}
              onClick={() => void playWord(word)}
              className="rounded-full border-2 border-ink/[0.07] bg-white px-3 py-1.5 text-sm font-extrabold text-ink transition hover:-translate-y-0.5 hover:border-grape/50 hover:bg-grape-soft/40 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:border-ink/[0.07] disabled:hover:bg-white"
            >
              {word}
            </button>
          ))}
          {suggestions.length === 0 && (
            <p className="w-full rounded-2xl bg-cream/60 px-3 py-3 text-center text-xs font-bold text-muted">
              No quedan palabras disponibles con esa letra. Escribe una palabra del diccionario o espera el siguiente turno.
            </p>
          )}
        </div>
      </section>

      <p className="mt-4 text-center text-sm font-semibold leading-relaxed text-muted">
        Cada acierto suma 2 puntos por letra. Si el tiempo llega a cero pierdes una vida; con 3 vidas menos quedas fuera.
        Gana el último jugador que conserve vidas.
      </p>
    </div>
  );
}
