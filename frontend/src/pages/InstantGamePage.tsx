import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock3,
  Gamepad2,
  Keyboard,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sparkles,
  Star,
  Trophy,
  UserRound,
} from 'lucide-react';
import type { ChallengeSnapshot, Game } from '../types';
import { api, ApiError } from '../lib/api';
import { loadProfile, type LocalProfile } from '../lib/profile';
import { pushRecentGame } from '../lib/recent';
import {
  engineLabel,
  gameCompatibility,
  getGameModule,
  isInstantGame,
} from '../lib/gameModules';
import {
  loadInstantScores,
  recordInstantScore,
  type InstantScoreEntry,
  type InstantScoreRecord,
} from '../lib/instantScores';
import type { InstantGameProgress, InstantGameResult } from '../games/instant';
import { INSTANT_GAME_COMPONENTS } from '../games/instantRegistry';
import { useSound } from '../contexts/SoundContext';
import { Logo } from '../components/Logo';
import { SoundToggle } from '../components/SoundToggle';
import { Avatar } from '../components/Avatar';
import { Spinner } from '../components/Spinner';
import { ProfileModal } from '../components/ProfileModal';

function formatScoreDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export function InstantGamePage() {
  const { slug: rawSlug } = useParams<{ slug: string }>();
  const slug = (rawSlug ?? '').trim().toLowerCase();
  const navigate = useNavigate();
  const { play } = useSound();
  const [searchParams] = useSearchParams();
  const rawChallengeCode = (searchParams.get('reto') ?? '').trim().toUpperCase();
  const challengeCode = /^[A-HJ-NP-Z2-9]{6}$/.test(rawChallengeCode) ? rawChallengeCode : null;

  const [games, setGames] = useState<Game[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [profile, setProfile] = useState<LocalProfile>(() => loadProfile());
  const [profileOpen, setProfileOpen] = useState(false);
  const [runToken, setRunToken] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState<InstantGameProgress>({ score: 0 });
  const [result, setResult] = useState<InstantGameResult | null>(null);
  const [scores, setScores] = useState<InstantScoreEntry[]>([]);
  const [record, setRecord] = useState<InstantScoreRecord | null>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [challengeActionError, setChallengeActionError] = useState<string | null>(null);
  const [linkedChallenge, setLinkedChallenge] = useState<ChallengeSnapshot | null>(null);
  const [challengeSubmission, setChallengeSubmission] = useState<
    | { status: 'idle' }
    | { status: 'saving' }
    | { status: 'saved'; improved: boolean }
    | { status: 'error'; message: string }
  >({ status: 'idle' });
  const submissionAttemptRef = useRef(0);
  const submittedRunRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const isFullscreen = nativeFullscreen || pseudoFullscreen;

  useEffect(() => {
    let active = true;
    setLoadingGames(true);
    setLoadError(null);
    api
      .getGames()
      .then((list) => {
        if (!active) return;
        setGames(list);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(error instanceof ApiError ? error.message : 'No pudimos cargar el catálogo.');
      })
      .finally(() => {
        if (active) setLoadingGames(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const game = useMemo(
    () => games.find((item) => item.slug === slug && item.status === 'available') ?? null,
    [games, slug],
  );
  const meta = game ? getGameModule(game) : null;
  const GameComponent = game && isInstantGame(game) ? INSTANT_GAME_COMPONENTS[slug] : undefined;
  const validGame = Boolean(game && meta && GameComponent);

  useEffect(() => {
    if (!validGame || !game) return;
    pushRecentGame(game.slug);
    setScores(loadInstantScores(game.slug));
    setProgress({ score: 0 });
    setResult(null);
    setRecord(null);
    setRunToken(0);
    setPaused(false);
    setPseudoFullscreen(false);
    submissionAttemptRef.current += 1;
    submittedRunRef.current = null;
    setChallengeSubmission({ status: 'idle' });
    setChallengeActionError(null);
    document.title = `${game.name} · Game Hub`;
    return () => {
      document.title = 'Game Hub · Juegos para compartir en familia';
    };
  }, [validGame, game]);

  useEffect(() => {
    let active = true;
    setLinkedChallenge(null);
    if (!challengeCode) return;
    api
      .getChallenge(challengeCode)
      .then((data) => {
        if (active) setLinkedChallenge(data);
      })
      .catch(() => {
        if (active) setLinkedChallenge(null);
      });
    return () => {
      active = false;
    };
  }, [challengeCode, slug]);

  useEffect(() => {
    const onChange = () => setNativeFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement === stageRef.current) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    if (!pseudoFullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [pseudoFullscreen]);

  useEffect(() => {
    if (!validGame || result) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setPaused((value) => !value);
      } else if (event.key === 'Escape') {
        if (pseudoFullscreen) {
          event.preventDefault();
          setPseudoFullscreen(false);
          return;
        }
        if (document.fullscreenElement) return;
        setPaused(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [validGame, result, pseudoFullscreen]);

  useEffect(() => {
    if (!validGame || result) return;
    const onVisibility = () => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [validGame, result]);

  const handleProgress = useCallback((next: InstantGameProgress) => {
    setProgress(next);
  }, []);

  const submitToChallenge = useCallback(
    async (next: InstantGameResult) => {
      if (!challengeCode) return;
      const attempt = ++submissionAttemptRef.current;
      setChallengeSubmission({ status: 'saving' });
      try {
        const current = await api.getChallenge(challengeCode);
        if (attempt !== submissionAttemptRef.current) return;
        if (current.challenge.game.slug !== slug) {
          setChallengeSubmission({ status: 'error', message: 'Este reto pertenece a otro juego.' });
          return;
        }
        if (!current.viewer) {
          setChallengeSubmission({
            status: 'error',
            message: 'Únete al reto con tu apodo para enviar tu marca.',
          });
          return;
        }
        const data = await api.submitChallengeScore(challengeCode, {
          score: next.score,
          details: next.details,
        });
        if (attempt !== submissionAttemptRef.current) return;
        setLinkedChallenge(data.snapshot);
        setChallengeSubmission({ status: 'saved', improved: data.improved });
      } catch (error) {
        if (attempt !== submissionAttemptRef.current) return;
        setChallengeSubmission({
          status: 'error',
          message: error instanceof ApiError ? error.message : 'No pudimos enviar tu marca al reto.',
        });
      }
    },
    [challengeCode, slug],
  );

  const handleFinish = useCallback(
    (next: InstantGameResult) => {
      setResult(next);
      const recorded = recordInstantScore(slug, profile, next.score, next.details);
      setScores(recorded.entries);
      setRecord(recorded);
      if (recorded.isNewBest && next.score > 0) play('win');
      if (challengeCode && submittedRunRef.current !== runToken) {
        submittedRunRef.current = runToken;
        void submitToChallenge(next);
      }
    },
    [play, profile, runToken, slug, challengeCode, submitToChallenge],
  );

  const handleRestart = useCallback(() => {
    submissionAttemptRef.current += 1;
    submittedRunRef.current = null;
    setChallengeSubmission({ status: 'idle' });
    setRunToken((value) => value + 1);
    setProgress({ score: 0 });
    setResult(null);
    setRecord(null);
    setPaused(false);
    play('start');
  }, [play]);

  const handleCreateChallenge = useCallback(async () => {
    if (!game || creatingChallenge) return;
    setCreatingChallenge(true);
    setChallengeActionError(null);
    try {
      play('click');
      const data = await api.createChallenge({
        game_slug: game.slug,
        nickname: profile.nickname.trim() || 'Invitado',
        avatar: profile.avatar,
      });
      navigate(`/reto/${data.code}`);
    } catch (error) {
      setChallengeActionError(
        error instanceof ApiError ? error.message : 'No pudimos crear el reto. Inténtalo de nuevo.',
      );
    } finally {
      setCreatingChallenge(false);
    }
  }, [creatingChallenge, game, navigate, play, profile]);

  const toggleFullscreen = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    play('click');
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Si el navegador ya salió, no hay nada que hacer.
      }
      return;
    }
    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      return;
    }
    if (typeof stage.requestFullscreen === 'function') {
      try {
        await stage.requestFullscreen({ navigationUI: 'hide' });
        setNativeFullscreen(document.fullscreenElement === stage);
        return;
      } catch {
        // iOS/Safari o permisos restringidos: usar pantalla completa CSS.
      }
    }
    setPseudoFullscreen(true);
  }, [play, pseudoFullscreen]);

  const bestScore = scores[0]?.score ?? 0;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-cream">
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-cream/88 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo size="sm" />
            <span className="hidden h-6 w-px bg-white/10 sm:block" aria-hidden />
            <Link
              to="/#juegos"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-extrabold text-muted transition hover:bg-white/[0.06] hover:text-ink sm:inline-flex"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Catálogo
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:block">
              <SoundToggle />
            </span>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Editar perfil de jugador"
              title="Tu perfil"
              className="inline-flex items-center gap-2 rounded-full border-2 border-white/10 bg-white/[0.05] p-1 text-sm font-extrabold text-ink transition hover:border-sky/50 hover:bg-white/[0.08]"
            >
              <Avatar avatar={profile.avatar} size="xs" className="ring-2 ring-white/20" />
              <span className="hidden max-w-[120px] truncate pr-2 sm:inline">
                {profile.nickname || 'Tu perfil'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="pointer-events-none absolute -left-24 top-0 -z-0 size-80 rounded-full bg-grape/15 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -right-20 top-40 -z-0 size-72 rounded-full bg-sky/10 blur-3xl" aria-hidden />

        {loadingGames && (
          <div className="card relative flex items-center justify-center gap-3 p-12 text-sm font-bold text-muted">
            <Spinner className="size-5" />
            Cargando juego…
          </div>
        )}

        {!loadingGames && loadError && (
          <div className="card relative flex flex-col items-center gap-4 p-10 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-coral-soft text-2xl" aria-hidden>
              🙈
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold text-ink">No pudimos cargar el juego</h1>
              <p className="mt-1 text-sm font-semibold text-muted">{loadError}</p>
            </div>
            <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn btn-white btn-md">
              <RefreshCw className="size-4" aria-hidden />
              Reintentar
            </button>
          </div>
        )}

        {!loadingGames && !loadError && !validGame && (
          <div className="card relative flex flex-col items-center gap-4 p-10 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-grape-soft text-2xl" aria-hidden>
              🎮
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold text-ink">Este juego no está disponible aquí</h1>
              <p className="mt-1 max-w-md text-sm font-semibold text-muted">
                {game
                  ? `${game.name} se juega creando una sala con tus amigos desde el catálogo.`
                  : 'El enlace no corresponde a un juego instantáneo disponible.'}
              </p>
            </div>
            <Link to="/#juegos" className="btn btn-primary btn-md">
              <ArrowLeft className="size-4" aria-hidden />
              Volver al catálogo
            </Link>
          </div>
        )}

        {!loadingGames && !loadError && validGame && game && meta && GameComponent && (
          <div className="relative">
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="pill bg-sky-soft text-sky-dark">
                    <Sparkles className="size-3.5" aria-hidden />
                    Juego instantáneo
                  </span>
                  <span className="pill bg-grape-soft text-grape-dark">{game.category}</span>
                  <span className="pill bg-white/5 text-muted">{engineLabel(meta)}</span>
                </div>
                <h1 className="mt-2.5 text-[34px] font-bold leading-none text-ink sm:text-5xl">{game.name}</h1>
                <p className="mt-2.5 max-w-2xl text-[15px] font-semibold leading-relaxed text-muted">
                  {game.description}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => void handleCreateChallenge()}
                  disabled={creatingChallenge}
                  className="btn btn-primary btn-sm"
                >
                  {creatingChallenge ? (
                    <Spinner className="size-4" />
                  ) : (
                    <Trophy className="size-4" aria-hidden />
                  )}
                  {creatingChallenge ? 'Creando reto…' : 'Crear reto familiar'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/#juegos')}
                  className="btn btn-white btn-sm"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  Catálogo
                </button>
              </div>
            </div>

            {challengeActionError && (
              <p
                role="alert"
                className="animate-shake mb-4 flex items-center gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold text-coral-dark"
              >
                <AlertCircle className="size-4 shrink-0" aria-hidden />
                {challengeActionError}
              </p>
            )}

            {challengeCode && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-grape/25 bg-grape-soft/60 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-ink">
                  <Trophy className="size-4 shrink-0 text-sun-dark" aria-hidden />
                  {linkedChallenge ? (
                    linkedChallenge.challenge.game.slug === slug ? (
                      linkedChallenge.viewer ? (
                        <span>
                          Reto familiar{' '}
                          <span className="font-display tracking-[0.08em]">{challengeCode}</span>
                        </span>
                      ) : (
                        <span>
                          Reto familiar{' '}
                          <span className="font-display tracking-[0.08em]">{challengeCode}</span> · aún no estás
                          dentro
                        </span>
                      )
                    ) : (
                      <span>Este código de reto pertenece a otro juego</span>
                    )
                  ) : (
                    <span>
                      Reto familiar{' '}
                      <span className="font-display tracking-[0.08em]">{challengeCode}</span>
                    </span>
                  )}
                </div>
                <Link to={`/reto/${challengeCode}`} onClick={() => play('click')} className="btn btn-white btn-sm">
                  {linkedChallenge?.viewer ? 'Ver clasificación' : 'Ir al reto'}
                </Link>
              </div>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section
                ref={stageRef}
                className={clsx(
                  'relative overflow-hidden',
                  isFullscreen
                    ? 'fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-[#050818] p-0'
                    : 'card p-2.5 sm:p-3',
                )}
                aria-label={`Partida de ${game.name}`}
              >
                <div className={clsx('relative', isFullscreen && 'flex min-h-0 flex-1 flex-col')}>
                  <GameComponent
                    profile={profile}
                    paused={paused}
                    fullscreen={isFullscreen}
                    restartToken={runToken}
                    onProgress={handleProgress}
                    onFinish={handleFinish}
                  />

                  <div
                    className={clsx(
                      'pointer-events-none absolute z-10 flex items-start justify-between gap-2',
                      isFullscreen
                        ? 'inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] sm:inset-x-5'
                        : 'inset-x-3 top-3',
                    )}
                  >
                    <div className="rounded-[18px] border border-white/10 bg-[#080e22]/80 px-3.5 py-2 shadow-card backdrop-blur-md">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                        Puntuación
                      </p>
                      <p
                        className="font-display text-2xl font-bold leading-none text-white"
                        data-testid="instant-score"
                      >
                        {progress.score}
                      </p>
                      {progress.detail && (
                        <p className="mt-1 text-[10px] font-bold text-white/60">{progress.detail}</p>
                      )}
                    </div>
                    {!result && (
                      <div className="pointer-events-auto flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            play('click');
                            setPaused((value) => !value);
                          }}
                          aria-label={paused ? 'Continuar partida' : 'Pausar partida'}
                          title={paused ? 'Continuar (P)' : 'Pausar (P)'}
                          className="grid size-10 place-items-center rounded-2xl border border-white/15 bg-[#080e22]/80 text-ink backdrop-blur-md transition hover:border-sky/60 hover:bg-[#0d1734]"
                        >
                          {paused ? (
                            <Play className="size-4 fill-current" aria-hidden />
                          ) : (
                            <Pause className="size-4 fill-current" aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleRestart}
                          aria-label="Reiniciar partida"
                          title="Reiniciar partida"
                          className="grid size-10 place-items-center rounded-2xl border border-white/15 bg-[#080e22]/80 text-ink backdrop-blur-md transition hover:border-sky/60 hover:bg-[#0d1734]"
                        >
                          <RotateCcw className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFullscreen()}
                          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                          className="grid size-10 place-items-center rounded-2xl border border-white/15 bg-[#080e22]/80 text-ink backdrop-blur-md transition hover:border-sky/60 hover:bg-[#0d1734]"
                        >
                          {isFullscreen ? (
                            <Minimize2 className="size-4" aria-hidden />
                          ) : (
                            <Maximize2 className="size-4" aria-hidden />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {paused && !result && (
                    <div className="absolute inset-0 z-20 grid place-items-center bg-[#060a18]/75 p-4 backdrop-blur-sm">
                      <div className="w-full max-w-sm rounded-[26px] border border-white/10 bg-surface p-6 text-center shadow-card">
                        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sky-soft text-sky">
                          <Pause className="size-6 fill-current" aria-hidden />
                        </span>
                        <h2 className="mt-3 font-display text-2xl font-bold text-ink">Partida en pausa</h2>
                        <p className="mt-1 text-sm font-semibold text-muted">
                          Respira, estira los dedos y vuelve cuando quieras.
                        </p>
                        <div className="mt-5 grid gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => {
                              play('click');
                              setPaused(false);
                            }}
                            className="btn btn-primary btn-md"
                          >
                            <Play className="size-4 fill-current" aria-hidden />
                            Continuar
                          </button>
                          <button type="button" onClick={handleRestart} className="btn btn-white btn-md">
                            <RotateCcw className="size-4" aria-hidden />
                            Reiniciar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {result && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="instant-result-title"
                      className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#060a18]/82 p-3 backdrop-blur-sm sm:p-5"
                    >
                      <div className="my-auto w-full max-w-md rounded-[28px] border border-white/10 bg-surface p-5 text-center shadow-card sm:p-6">
                        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sun-soft text-sun">
                          <Trophy className="size-7" aria-hidden />
                        </span>
                        <p className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.16em] text-sun">
                          Resultado
                        </p>
                        <h2 id="instant-result-title" className="mt-1 font-display text-2xl font-bold text-ink">
                          {result.title ?? 'Partida terminada'}
                        </h2>
                        <p className="mt-1.5 font-display text-4xl font-bold leading-none text-sun">
                          {result.score} <span className="text-xl text-muted">{result.metricLabel ?? 'puntos'}</span>
                        </p>
                        {record?.isNewBest && result.score > 0 && (
                          <span className="pill mx-auto mt-2 bg-mint-soft text-mint-dark">
                            <Star className="size-3.5 fill-current" aria-hidden />
                            ¡Nuevo récord local!
                          </span>
                        )}
                        {result.details && Object.keys(result.details).length > 0 && (
                          <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                            {Object.entries(result.details).map(([label, value]) => (
                              <span
                                key={label}
                                className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11px] font-extrabold text-muted"
                              >
                                {label}: <span className="text-ink">{value}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-4 text-xs font-bold text-muted">
                          Mejor marca en este dispositivo: <span className="text-ink">{Math.max(bestScore, result.score)}</span>
                          {record?.rank ? ` · Puesto #${record.rank}` : ''}
                        </p>
                        {challengeCode && (
                          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-bold">
                            {challengeSubmission.status === 'saving' && (
                              <p className="flex items-center justify-center gap-2 text-muted">
                                <Spinner className="size-4" />
                                Enviando tu marca al reto…
                              </p>
                            )}
                            {challengeSubmission.status === 'saved' && (
                              <p className="flex items-center justify-center gap-2 text-mint-dark">
                                <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden />
                                {challengeSubmission.improved
                                  ? '¡Marca enviada al reto!'
                                  : 'Marca recibida; tu mejor marca del reto sigue siendo la que cuenta.'}
                              </p>
                            )}
                            {challengeSubmission.status === 'error' && (
                              <p role="alert" className="flex items-start gap-2 text-left text-coral-dark">
                                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                                {challengeSubmission.message}
                              </p>
                            )}
                            {challengeSubmission.status === 'idle' && (
                              <p className="text-muted">Este reto guardará tu mejor marca al terminar.</p>
                            )}
                          </div>
                        )}
                        <div className="mt-5 grid gap-2 sm:grid-cols-2">
                          {challengeCode && (
                            <Link
                              to={`/reto/${challengeCode}`}
                              onClick={() => play('click')}
                              className="btn btn-primary btn-md sm:col-span-2"
                            >
                              <Trophy className="size-4" aria-hidden />
                              Ver clasificación del reto
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={handleRestart}
                            className={clsx('btn btn-md', challengeCode ? 'btn-white' : 'btn-primary')}
                          >
                            <RotateCcw className="size-4" aria-hidden />
                            Jugar otra vez
                          </button>
                          <Link to="/#juegos" className="btn btn-white btn-md">
                            Volver al catálogo
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <aside className="space-y-4">
                <section className="card p-5" aria-labelledby="instant-how-title">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 place-items-center rounded-2xl bg-grape-soft text-grape-dark">
                      <Gamepad2 className="size-4.5" aria-hidden />
                    </span>
                    <div>
                      <h2 id="instant-how-title" className="font-display text-lg font-bold leading-tight text-ink">
                        Cómo jugar
                      </h2>
                      <p className="text-[11px] font-bold text-muted">Partida instantánea, sin sala</p>
                    </div>
                  </div>
                  {meta.instructions?.length ? (
                    <ol className="mt-3.5 space-y-2.5">
                      {meta.instructions.map((instruction, index) => (
                        <li key={instruction} className="flex gap-2.5 text-sm font-semibold leading-relaxed text-muted">
                          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[10px] font-extrabold text-ink">
                            {index + 1}
                          </span>
                          <span>{instruction}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">{game.description}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {meta.controls.includes('touch') && (
                      <span className="pill bg-sky-soft text-sky-dark">
                        <Smartphone className="size-3.5" aria-hidden />
                        Táctil
                      </span>
                    )}
                    {meta.controls.includes('keyboard') && (
                      <span className="pill bg-mint-soft text-mint-dark">
                        <Keyboard className="size-3.5" aria-hidden />
                        Teclado
                      </span>
                    )}
                    {gameCompatibility(game)
                      .filter((badge) => badge === 'Solo' || badge === 'Con IA')
                      .map((badge) => (
                        <span key={badge} className="pill bg-white/[0.06] text-muted">
                          {badge}
                        </span>
                      ))}
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <Keyboard className="size-3.5" aria-hidden />
                    Pausa o reanuda con <span className="rounded bg-white/10 px-1.5 py-0.5 text-ink">P</span> o{' '}
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-ink">Esc</span>.
                  </p>
                </section>

                <section className="card p-5" aria-labelledby="instant-score-title">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 id="instant-score-title" className="font-display text-lg font-bold leading-tight text-ink">
                        Mejores marcas
                      </h2>
                      <p className="mt-0.5 text-[11px] font-bold text-muted">Solo en este dispositivo</p>
                    </div>
                    <span className="pill shrink-0 bg-sun-soft text-sun-dark">
                      <Trophy className="size-3.5" aria-hidden />
                      {bestScore} pts
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                    <Avatar avatar={profile.avatar} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-ink">
                        {profile.nickname || 'Invitado'}
                      </p>
                      <p className="text-[11px] font-bold text-muted">Tu perfil local</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfileOpen(true)}
                      className="btn btn-white btn-sm shrink-0 px-3 py-1.5 text-xs"
                    >
                      <UserRound className="size-3.5" aria-hidden />
                      Editar
                    </button>
                  </div>

                  {scores.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-5 text-center">
                      <Star className="mx-auto size-5 text-sun/80" aria-hidden />
                      <p className="mt-2 text-sm font-extrabold text-ink">Aún no hay marcas</p>
                      <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
                        Termina una partida para estrenar tu tabla local.
                      </p>
                    </div>
                  ) : (
                    <ol className="mt-3 space-y-1.5">
                      {scores.slice(0, 5).map((entry, index) => (
                        <li
                          key={`${entry.playedAt}-${index}`}
                          className={clsx(
                            'flex items-center gap-2 rounded-2xl px-2.5 py-2',
                            entry.nickname === (profile.nickname || 'Invitado') && entry.score === bestScore
                              ? 'bg-sun-soft/55'
                              : 'bg-white/[0.03]',
                          )}
                        >
                          <span className="w-5 shrink-0 text-center font-display text-sm font-bold text-muted">
                            {index + 1}
                          </span>
                          <Avatar avatar={entry.avatar} size="xs" />
                          <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-ink">
                            {entry.nickname}
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-muted">
                            <Clock3 className="size-3" aria-hidden />
                            {formatScoreDate(entry.playedAt)}
                          </span>
                          <span className="w-12 shrink-0 text-right font-display text-sm font-bold text-sun">
                            {entry.score}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="mt-3 text-[11px] font-semibold leading-relaxed text-muted/80">
                    Las marcas se guardan en tu navegador y no se envían al servidor. Sin cuentas ni rankings públicos.
                  </p>
                </section>
              </aside>
            </div>
          </div>
        )}
      </main>

      <ProfileModal
        open={profileOpen}
        recentGames={[]}
        onClose={() => setProfileOpen(false)}
        onSaved={(next) => setProfile(next)}
        onPlayGame={() => undefined}
      />
    </div>
  );
}
