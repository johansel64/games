import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Clock, Lock, Timer } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num, strMap } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Kbd } from '../../components/Kbd';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useGameKeys } from '../../hooks/useGameKeys';
import { useSound } from '../../contexts/SoundContext';

type ChoiceKey = 'piedra' | 'papel' | 'tijera';

interface RoundResult {
  round: number;
  choices: Record<string, ChoiceKey | null>;
  gains: Record<string, number>;
  winners: number[];
  is_draw: boolean;
}

interface RpsState {
  phase: 'choosing' | 'reveal' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  round: number;
  total_rounds: number;
  submitted_player_ids: number[];
  you_chose: boolean;
  round_result: RoundResult | null;
  choose_ms: number;
  reveal_ms: number;
  deadline_at: number | null;
}

const CHOICES: Array<{
  key: ChoiceKey;
  label: string;
  emoji: string;
  bar: string;
  hover: string;
  soft: string;
}> = [
  {
    key: 'piedra',
    label: 'Piedra',
    emoji: '✊',
    bar: 'bg-sun',
    hover: 'hover:border-sun/70 hover:bg-sun-soft/30',
    soft: 'bg-sun-soft',
  },
  {
    key: 'papel',
    label: 'Papel',
    emoji: '✋',
    bar: 'bg-sky',
    hover: 'hover:border-sky/70 hover:bg-sky-soft/40',
    soft: 'bg-sky-soft',
  },
  {
    key: 'tijera',
    label: 'Tijera',
    emoji: '✌️',
    bar: 'bg-coral',
    hover: 'hover:border-coral/70 hover:bg-coral-soft/40',
    soft: 'bg-coral-soft',
  },
];

const CHOICE_BY_KEY: Record<string, (typeof CHOICES)[number]> = Object.fromEntries(
  CHOICES.map((choice) => [choice.key, choice]),
);

export function RockPaperScissorsGame({ snapshot, clockOffset, onAction }: GameComponentProps) {
  const state = snapshot.session?.state as RpsState | undefined;
  const { play } = useSound();
  const [pending, setPending] = useState<ChoiceKey | null>(null);
  const [picked, setPicked] = useState<ChoiceKey | null>(null);
  const { remainingMs, seconds } = useCountdown(state?.deadline_at, clockOffset);

  useEffect(() => {
    setPicked(null);
  }, [state?.round, state?.phase === 'choosing']);

  const isChoosing = state?.phase === 'choosing';
  const expired = Boolean(isChoosing && remainingMs <= 0);

  const choose = async (choice: ChoiceKey) => {
    if (!state || pending !== null || state.you_chose || !isChoosing || expired) return;
    setPending(choice);
    const ok = await onAction('choose', { choice });
    if (ok) {
      setPicked(choice);
      play('move');
    }
    setPending(null);
  };

  useGameKeys((key) => {
    if (!state || pending !== null || state.you_chose || !isChoosing || expired) return false;
    const shortcut: Record<string, ChoiceKey> = { '1': 'piedra', '2': 'papel', '3': 'tijera' };
    const choice = shortcut[key];
    if (!choice) return false;
    void choose(choice);
    return true;
  });

  if (!state) return null;

  const finished = state.phase === 'finished';
  const submitted = state.submitted_player_ids ?? [];
  const totalChooseMs = Math.max(1, state.choose_ms || 30000);
  const totalRevealMs = Math.max(1, state.reveal_ms || 3000);
  const progress = isChoosing
    ? Math.min(100, Math.max(0, (remainingMs / totalChooseMs) * 100))
    : Math.min(100, Math.max(0, (remainingMs / totalRevealMs) * 100));

  const result = state.round_result;
  const isLastRound = state.round >= state.total_rounds;
  const pickedMeta = picked ? CHOICE_BY_KEY[picked] : null;

  let revealHeadline = '';
  if (result) {
    if (result.is_draw || result.winners.length === 0) {
      revealHeadline = 'Nadie suma puntos en esta ronda';
    } else if (result.winners.length === 1) {
      revealHeadline = `¡${displayPlayer(snapshot, result.winners[0]).nickname} gana la ronda!`;
    } else if (result.winners.length >= state.player_ids.length) {
      revealHeadline = '¡Todos ganan la ronda!';
    } else {
      revealHeadline = '¡Empate en la ronda!';
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Marcador */}
      <div className={clsx('grid gap-2.5', state.player_ids.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3')}>
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const wasSubmitted = isChoosing && submitted.includes(playerId);
          const roundWinner = state.phase === 'reveal' && Boolean(result?.winners.includes(playerId));
          return (
            <div
              key={playerId}
              className={clsx(
                'flex items-center gap-2.5 rounded-[22px] border-2 bg-white px-3 py-2.5 transition-all',
                player.is_you ? 'border-ink/10' : 'border-ink/[0.05]',
                wasSubmitted && 'border-mint/45 bg-mint-soft/35',
                roundWinner && 'border-sun bg-sun-soft/65',
              )}
            >
              <Avatar avatar={player.avatar} size="sm" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-ink">
                  {player.nickname}
                  {player.is_you && <span className="ml-1 text-[11px] font-extrabold text-muted">(Tú)</span>}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-bold text-muted">
                  {isChoosing ? (wasSubmitted ? 'Listo ✓' : 'Eligiendo…') : finished ? 'Final' : 'Revelado'}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-display text-2xl font-bold leading-none text-ink">{num(state.scores, playerId)}</p>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">pts</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Panel principal */}
      <div className="mt-4 rounded-[30px] border border-ink/[0.06] bg-white/85 p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-grape-soft text-grape-dark">
            Ronda {state.round} de {state.total_rounds}
          </span>
          {!finished && (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                seconds <= 5 ? 'bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
              )}
            >
              {isChoosing ? <Timer className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}
              {isChoosing ? `${seconds} s para elegir` : `${seconds} s`}
            </span>
          )}
        </div>

        {!finished && (
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <div
              className={clsx(
                'h-full rounded-full transition-[width] duration-200 ease-linear',
                seconds <= 5 ? 'bg-coral' : isChoosing ? 'bg-grape' : 'bg-sun',
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {isChoosing && (
          <>
            <h2 className="mt-4 text-center font-display text-2xl font-bold leading-tight text-ink sm:text-[28px]">
              ¿Piedra, papel o tijera?
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-center text-sm font-semibold leading-relaxed text-muted">
              Todos eligen a la vez. Nadie verá tu elección hasta que todos estén listos.
            </p>

            {state.you_chose ? (
              <div className="animate-pop-in mx-auto mt-5 max-w-md rounded-[26px] border-2 border-mint/25 bg-mint-soft/45 px-5 py-6 text-center">
                <span
                  className={clsx(
                    'mx-auto grid size-20 place-items-center rounded-full bg-white text-5xl shadow-sm',
                    pickedMeta ? pickedMeta.soft : 'bg-white',
                  )}
                >
                  <span aria-hidden>{pickedMeta?.emoji ?? '🔒'}</span>
                </span>
                <p className="mt-3 font-display text-xl font-bold text-ink">
                  {pickedMeta ? `Elegiste ${pickedMeta.label}` : '¡Elección enviada!'}
                </p>
                <p className="mt-1 text-sm font-bold text-muted">
                  Esperando a los demás… ({submitted.length} de {state.player_ids.length} listos)
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {state.player_ids.map((id) => {
                    const p = displayPlayer(snapshot, id);
                    const ready = submitted.includes(id);
                    return (
                      <span
                        key={id}
                        className={clsx('relative transition-all', ready ? 'opacity-100' : 'opacity-45 grayscale')}
                        title={`${p.nickname}${ready ? ': listo' : ': eligiendo'}`}
                      >
                        <Avatar avatar={p.avatar} size="xs" className="ring-2 ring-white" />
                        <span
                          className={clsx(
                            'absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full border-2 border-white text-[8px] font-black',
                            ready ? 'bg-mint text-white' : 'bg-white text-muted',
                          )}
                          aria-hidden
                        >
                          {ready ? '✓' : '…'}
                        </span>
                      </span>
                    );
                  })}
                </div>
                <p className="mt-4 text-xs font-bold text-muted/85">
                  {expired ? 'Se acabó el tiempo. Enseguida verás el resultado.' : 'En cuanto todos elijan se revelarán las manos.'}
                </p>
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
                  {CHOICES.map((choice, index) => (
                    <button
                      key={choice.key}
                      type="button"
                      disabled={pending !== null || expired}
                      onClick={() => choose(choice.key)}
                      aria-label={choice.label}
                      aria-keyshortcuts={String(index + 1)}
                      className={clsx(
                        'group relative flex flex-col items-center gap-2 rounded-[26px] border-2 border-ink/[0.07] bg-white px-2 py-5 shadow-[0_6px_0_0_rgba(43,36,64,0.08)] transition-all duration-200 hover:-translate-y-1.5 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-55 sm:py-7',
                        choice.hover,
                      )}
                    >
                      <Kbd className="absolute right-3 top-3 hidden sm:inline-grid">{index + 1}</Kbd>
                      {pending === choice.key ? (
                        <span className="grid h-[52px] place-items-center sm:h-[72px]">
                          <Spinner className="size-10 text-coral" />
                        </span>
                      ) : (
                        <span className="text-[46px] leading-none transition-transform duration-200 group-hover:scale-110 sm:text-[68px]" aria-hidden>
                          {choice.emoji}
                        </span>
                      )}
                      <span className="font-display text-base font-bold text-ink sm:text-xl">{choice.label}</span>
                      <span className={clsx('h-1.5 w-8 rounded-full', choice.bar)} aria-hidden />
                    </button>
                  ))}
                </div>
                <p className="mt-4 text-center text-xs font-bold text-muted">
                  {expired
                    ? 'Se acabó el tiempo de esta ronda. Espera el resultado…'
                    : 'Piedra vence a tijera · Tijera vence a papel · Papel vence a piedra'}
                  <span className="hidden sm:inline"> · Teclas 1, 2 y 3</span>
                </p>
              </>
            )}
          </>
        )}

        {(state.phase === 'reveal' || finished) && result && (
          <div className="animate-fade-in mt-4">
            <div className="text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">Manos a la vista</p>
              <h2 className="mt-1 font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">
                {finished ? '¡Ronda final revelada!' : revealHeadline}
              </h2>
              {finished && <p className="mt-1 text-sm font-bold text-muted">{revealHeadline}</p>}
            </div>

            <div className={clsx('mt-4 grid gap-2.5', state.player_ids.length <= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3')}>
              {state.player_ids.map((playerId) => {
                const player = displayPlayer(snapshot, playerId);
                const choice = strMap(result.choices, playerId) ?? null;
                const meta = choice ? CHOICE_BY_KEY[choice] : null;
                const gain = num(result.gains, playerId);
                const isWinner = result.winners.includes(playerId);
                return (
                  <div
                    key={playerId}
                    className={clsx(
                      'flex items-center gap-3 rounded-[22px] border-2 px-3 py-2.5 transition-all',
                      isWinner
                        ? 'animate-pop-in border-sun bg-sun-soft/65 shadow-[0_4px_0_0_#FFE29A]'
                        : 'border-ink/[0.06] bg-cream/60',
                    )}
                  >
                    <Avatar avatar={player.avatar} size="sm" online={player.online} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-ink">
                        {player.nickname}
                        {player.is_you && <span className="ml-1 text-[11px] text-muted">(Tú)</span>}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-bold text-muted">
                        {meta ? (
                          <>
                            <span className="mr-1" aria-hidden>
                              {meta.emoji}
                            </span>
                            {meta.label}
                          </>
                        ) : (
                          'Sin elección'
                        )}
                        {isWinner && ' · Ronda ganada'}
                      </p>
                    </div>
                    <span
                      className={clsx(
                        'pill shrink-0 text-xs tabular-nums',
                        gain > 0 ? 'bg-mint text-white' : 'bg-ink/[0.06] text-muted',
                      )}
                    >
                      {gain > 0 ? `+${gain}` : '0'}
                    </span>
                  </div>
                );
              })}
            </div>

            {!finished && (
              <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs font-bold text-muted">
                <Lock className="size-3.5" aria-hidden />
                {isLastRound
                  ? `La clasificación final aparece en ${seconds} s…`
                  : `Siguiente ronda en ${seconds} s…`}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
