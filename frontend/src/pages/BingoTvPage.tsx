import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Crown, Maximize2, Minimize2, Pause, Sparkles, Timer, Trophy, Tv } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { BingoTvSnapshot } from '../types';
import { BINGO_LETTERS, bingoLetterForNumber, bingoModalityLabel } from '../lib/bingo';
import { Avatar } from '../components/Avatar';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/Spinner';

export function BingoTvPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = (rawCode ?? '').trim().toUpperCase();
  const [data, setData] = useState<BingoTvSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const previousNumber = useRef<number | null>(null);
  const [numberPulse, setNumberPulse] = useState(0);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!code) {
      setLoading(false);
      setError('Falta el código de la sala en la dirección.');
      return;
    }
    let active = true;
    let timer: number | null = null;
    setLoading(true);
    const load = async () => {
      try {
        const snapshot = await api.getBingoTvState(code);
        if (!active) return;
        setData(snapshot);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'No pudimos conectar con la sala.');
        setLoading(false);
      }
      if (active) {
        timer = window.setTimeout(() => void load(), 1100);
      }
    };
    void load();
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [code, reloadKey]);

  const state = data?.state ?? null;
  const lastNumber = state?.last_number ?? null;

  useEffect(() => {
    if (lastNumber !== null && previousNumber.current !== null && lastNumber !== previousNumber.current) {
      setNumberPulse((value) => value + 1);
    }
    previousNumber.current = lastNumber;
  }, [lastNumber]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const players = data?.players ?? [];
  const playerById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const drawnSet = useMemo(() => new Set(state?.drawn ?? []), [state?.drawn]);
  const scores = state?.scores ?? {};
  const rankedPlayers = useMemo(() => {
    return [...players].sort((a, b) => Number(scores[String(b.id)] ?? 0) - Number(scores[String(a.id)] ?? 0));
  }, [players, scores]);
  const leaders = useMemo(() => {
    const max = Math.max(0, ...players.map((player) => Number(scores[String(player.id)] ?? 0)));
    if (max <= 0) return [];
    return players.filter((player) => Number(scores[String(player.id)] ?? 0) === max);
  }, [players, scores]);

  if (loading && !data) {
    return (
      <div className="grid min-h-dvh place-items-center bg-cream px-6 text-center">
        <div>
          <Logo size="lg" linked={false} />
          <p className="mt-5 flex items-center justify-center gap-2 text-sm font-bold text-muted">
            <Spinner className="size-5 text-grape" />
            Conectando con la pantalla de Bingo…
          </p>
        </div>
      </div>
    );
  }

  if (!data && error) {
    return (
      <div className="grid min-h-dvh place-items-center bg-cream px-6 text-center">
        <div className="card max-w-md p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-coral-soft text-3xl" aria-hidden>
            📺
          </span>
          <h1 className="mt-4 text-2xl font-bold text-ink">No pudimos abrir el Modo TV</h1>
          <p className="mt-2 text-sm font-semibold text-muted">{error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn btn-primary btn-md mt-5">
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (!state) {
    return (
      <div className="flex min-h-dvh flex-col bg-cream">
        <TvHeader code={data.room.code} fullscreen={fullscreen} onToggleFullscreen={toggleFullscreen} />
        <main className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <span className="pill bg-grape-soft text-grape-dark">
            <Tv className="size-3.5" aria-hidden />
            Modo TV · Bingo familiar
          </span>
          <h1 className="mt-4 text-balance font-display text-5xl font-bold leading-none text-ink sm:text-7xl">
            La partida está por comenzar
          </h1>
          <p className="mt-4 max-w-2xl text-lg font-semibold text-muted">
            Comparte el código <span className="font-display text-2xl font-bold text-sun">{data.room.code}</span> y
            espera a que el anfitrión inicie el Bingo. Esta pantalla se actualizará sola.
          </p>
          {players.length > 0 && (
            <ul className="mt-8 flex max-w-4xl flex-wrap items-center justify-center gap-3">
              {players.map((player) => (
                <li key={player.id} className="flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 ring-1 ring-white/10">
                  <Avatar avatar={player.avatar} size="sm" />
                  <span className="text-base font-extrabold text-ink">{player.nickname}</span>
                  {player.is_host && <Crown className="size-4 text-sun" aria-label="Anfitrión" />}
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    );
  }

  const lastLetter = lastNumber !== null ? bingoLetterForNumber(lastNumber) : null;
  const currentModality = state.current_modality ?? state.modalities[state.round_index] ?? 'linea_horizontal';
  const currentModalityLabel = bingoModalityLabel(currentModality);
  const roundWinners = state.round_winners.map((id) => playerById.get(id)).filter((player): player is NonNullable<typeof player> => Boolean(player));
  const paused = state.paused && state.phase === 'playing';
  const finished = state.phase === 'finished';
  const roundFinished = state.phase === 'round_finished';
  const history = [...state.drawn].reverse();

  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <TvHeader code={data.room.code} fullscreen={fullscreen} onToggleFullscreen={toggleFullscreen} />

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-5 px-4 py-5 sm:px-8 sm:py-7">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-white/[0.07] bg-surface px-5 py-4 sm:px-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="pill bg-grape-soft text-grape-dark">Ronda {state.round_number} de {state.total_rounds}</span>
            <span className="pill bg-sun-soft text-sun-dark">
              <Trophy className="size-4" aria-hidden />
              {currentModalityLabel}
            </span>
            {paused && (
              <span className="pill animate-pulse bg-coral-soft text-coral-dark">
                <Pause className="size-4" aria-hidden />
                Partida en pausa
              </span>
            )}
            {state.auto_draw && !paused && state.phase === 'playing' && (
              <span className="pill bg-sky-soft text-sky-dark">
                <Timer className="size-4" aria-hidden />
                Sorteo automático
              </span>
            )}
          </div>
          <p className="text-base font-extrabold text-ink sm:text-lg" role="status" aria-live="polite">
            {finished
              ? leaders.length > 0
                ? `¡${leaders.map((player) => player.nickname).join(' y ')} ${leaders.length === 1 ? 'gana' : 'ganan'} la partida!`
                : 'Partida finalizada'
              : roundFinished
                ? roundWinners.length > 0
                  ? `¡BINGO de ${roundWinners.map((player) => player.nickname).join(' y ')}!`
                  : 'Ronda terminada sin ganador'
                : paused
                  ? 'El anfitrión pausó el sorteo'
                  : 'Sigue el sorteo en directo'}
          </p>
        </section>

        <div className="grid flex-1 gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Último número */}
          <section className="relative flex flex-col items-center justify-center overflow-hidden rounded-[32px] border border-white/[0.07] bg-surface px-6 py-8 text-center shadow-card sm:py-10">
            <div className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-grape/20 blur-3xl" aria-hidden />
            <div className="pointer-events-none absolute -bottom-24 -right-16 size-72 rounded-full bg-sky/15 blur-3xl" aria-hidden />
            <p className="relative text-sm font-extrabold uppercase tracking-[0.24em] text-muted">Último número</p>
            {lastNumber !== null && lastLetter ? (
              <>
                <div
                  key={numberPulse}
                  className="animate-pop-in relative mt-5 grid size-[min(62vw,340px)] place-items-center rounded-full bg-gradient-to-br from-grape via-[#7c3aed] to-[#4c1d95] text-white shadow-[0_22px_0_0_#2e1065,0_0_80px_rgba(139,92,246,0.32)] ring-[10px] ring-white/10"
                >
                  <div className="absolute inset-5 rounded-full border-2 border-dashed border-white/20" aria-hidden />
                  <span className="absolute top-[17%] font-display text-4xl font-bold text-sky sm:text-5xl">{lastLetter}</span>
                  <span className="font-display text-[clamp(6rem,16vw,11rem)] font-bold leading-none tracking-tight tabular-nums">
                    {lastNumber}
                  </span>
                </div>
                <p className="relative mt-8 font-display text-3xl font-bold text-ink sm:text-4xl">
                  {lastLetter} · {lastNumber}
                </p>
              </>
            ) : (
              <div className="mt-7 grid size-[min(52vw,260px)] place-items-center rounded-full border-4 border-dashed border-white/15 text-muted">
                <span className="font-display text-7xl font-bold text-sky/70">?</span>
              </div>
            )}
            <p className="relative mt-4 text-base font-bold text-muted sm:text-lg">
              {state.drawn.length} de 75 números cantados
            </p>
            {roundFinished && roundWinners.length > 0 && (
              <div className="relative mt-5 rounded-2xl border-2 border-sun/50 bg-sun-soft/70 px-5 py-3">
                <p className="font-display text-4xl font-bold text-sun-dark sm:text-5xl">¡BINGO!</p>
                <p className="mt-1 text-base font-extrabold text-ink">
                  {roundWinners.map((player) => player.nickname).join(' y ')} completó {currentModalityLabel.toLowerCase()}.
                </p>
              </div>
            )}
          </section>

          {/* Tablero 75 */}
          <section className="rounded-[32px] border border-white/[0.07] bg-surface p-4 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-ink sm:text-3xl">
                <Sparkles className="size-6 text-sky" aria-hidden />
                Tablero del 1 al 75
              </h2>
              <span className="pill bg-white/5 text-xs text-muted">En directo</span>
            </div>
            <div className="mt-3 rounded-[24px] bg-[#0d1120] p-2 ring-1 ring-white/[0.06] sm:p-3">
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2" aria-hidden>
                {BINGO_LETTERS.map((letter, index) => (
                  <span
                    key={letter}
                    className={clsx(
                      'grid h-9 place-items-center rounded-xl font-display text-lg font-bold text-white sm:text-xl',
                      ['bg-coral', 'bg-sky text-[#06222a]', 'bg-mint text-[#04231b]', 'bg-sun text-[#241604]', 'bg-grape'][index],
                    )}
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5 sm:gap-2">
                {Array.from({ length: 15 }, (_, row) =>
                  BINGO_LETTERS.map((_, col) => {
                    const number = col * 15 + row + 1;
                    const called = drawnSet.has(number);
                    const isLast = lastNumber === number;
                    return (
                      <span
                        key={number}
                        className={clsx(
                          'grid h-8 place-items-center rounded-lg font-display text-sm font-bold tabular-nums transition-colors sm:h-10 sm:text-lg',
                          isLast
                            ? 'animate-pop-in bg-sun text-[#241604] shadow-[0_0_0_3px_rgba(245,158,11,0.35)]'
                            : called
                              ? 'bg-grape/75 text-white'
                              : 'bg-white/[0.04] text-muted/40',
                        )}
                      >
                        {number}
                      </span>
                    );
                  }),
                )}
              </div>
            </div>
            <div className="mt-3">
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted">Historial reciente</p>
              <div className="mt-1.5 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                {history.length === 0 ? (
                  <p className="text-sm font-semibold text-muted">Aún no ha salido ningún número.</p>
                ) : (
                  history.map((number) => (
                    <span key={number} className="rounded-full bg-white/[0.06] px-2.5 py-1 font-display text-sm font-bold text-ink tabular-nums">
                      {bingoLetterForNumber(number)}
                      <span className="ml-1 text-muted">{number}</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Jugadores y ganadores */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <section className="rounded-[28px] border border-white/[0.07] bg-surface p-4 shadow-card sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">Jugadores</h2>
              <span className="pill bg-white/5 text-xs text-muted">{players.length} en sala</span>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {rankedPlayers.map((player) => {
                const score = Number(scores[String(player.id)] ?? 0);
                const isWinner = state.round_winners.includes(player.id);
                return (
                  <li
                    key={player.id}
                    className={clsx(
                      'flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5',
                      isWinner ? 'border-sun/50 bg-sun-soft/60' : 'border-white/[0.06] bg-white/[0.03]',
                    )}
                  >
                    <Avatar avatar={player.avatar} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-base font-extrabold text-ink sm:text-lg">
                        <span className="truncate">{player.nickname}</span>
                        {player.is_host && <Crown className="size-4 shrink-0 text-sun" aria-label="Anfitrión" />}
                      </p>
                      <p className="text-xs font-bold text-muted sm:text-sm">
                        {score} {score === 1 ? 'bingo' : 'bingos'}
                      </p>
                    </div>
                    {isWinner && <span className="pill bg-sun px-3 py-1 text-[10px] text-[#241604]">¡BINGO!</span>}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-[28px] border border-white/[0.07] bg-surface p-4 shadow-card sm:p-5">
            <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">Ganadores de las rondas</h2>
            {state.rounds_history.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-white/[0.04] px-4 py-4 text-sm font-semibold text-muted">
                Todavía no hay rondas ganadas. ¡La primera está en juego!
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {state.rounds_history.map((entry) => {
                  const names = entry.winner_player_ids.map((id) => playerById.get(id)?.nickname ?? 'Jugador');
                  return (
                    <li key={`${entry.round}-${entry.modality}`} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/[0.04] px-4 py-2.5">
                      <span className="text-sm font-bold text-muted">
                        Ronda {entry.round} · {bingoModalityLabel(entry.modality)}
                      </span>
                      <span className="text-base font-extrabold text-sun-dark">{names.length > 0 ? names.join(', ') : 'Sin ganador'}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {finished && (
              <div className="mt-4 rounded-2xl border-2 border-sun/50 bg-sun-soft/70 px-4 py-3 text-center">
                <p className="font-display text-2xl font-bold text-sun-dark">Fin de la partida</p>
                <p className="mt-1 text-sm font-extrabold text-ink">
                  {leaders.length > 0 ? `Campeón: ${leaders.map((player) => player.nickname).join(' y ')}` : 'Sin ganadores esta vez'}
                </p>
              </div>
            )}
          </section>
        </div>

        {error && (
          <p className="fixed right-4 top-4 z-30 flex items-center gap-2 rounded-full bg-coral-soft px-4 py-2 text-xs font-extrabold text-coral-dark shadow-card">
            <Spinner className="size-4" />
            Reconectando con la sala…
          </p>
        )}
      </main>
    </div>
  );
}

function TvHeader({ code, fullscreen, onToggleFullscreen }: { code: string; fullscreen: boolean; onToggleFullscreen: () => void }) {
  return (
    <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-cream/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:h-20 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Logo linked={false} size="sm" />
          <span className="hidden h-7 w-px bg-white/10 sm:block" aria-hidden />
          <span className="hidden items-center gap-2 text-sm font-extrabold uppercase tracking-[0.16em] text-muted sm:flex">
            <Tv className="size-4 text-sky" aria-hidden />
            Modo TV · Bingo familiar
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-sm font-bold tracking-[0.2em] text-ink">
            {code}
          </span>
          <button type="button" onClick={onToggleFullscreen} className="btn btn-white btn-sm">
            {fullscreen ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
            <span className="hidden sm:inline">{fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
