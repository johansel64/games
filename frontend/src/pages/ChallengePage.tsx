import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Crown,
  DoorOpen,
  LogIn,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { loadProfile, saveProfile } from '../lib/profile';
import { pushRecentGame } from '../lib/recent';
import { useSound } from '../contexts/SoundContext';
import type { AvatarKey, ChallengeParticipant, ChallengeSnapshot } from '../types';
import { Logo } from '../components/Logo';
import { SoundToggle } from '../components/SoundToggle';
import { GameArt } from '../components/GameArt';
import { Avatar } from '../components/Avatar';
import { ProfileFields } from '../components/ProfileFields';
import { Spinner } from '../components/Spinner';

function cleanCode(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function fallbackCopy(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Probar el método clásico.
  }
  return fallbackCopy(text);
}

function detailsText(details: Record<string, string | number | boolean> | null): string {
  if (!details) return '';
  return Object.entries(details)
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(' · ');
}

function positionClass(position: number | null): string {
  if (position === 1) return 'bg-sun/20 text-sun';
  if (position === 2) return 'bg-white/15 text-white';
  if (position === 3) return 'bg-[#4a2c1d] text-[#fdba74]';
  return 'bg-white/[0.06] text-muted';
}

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

export function ChallengePage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = cleanCode(rawCode ?? '');
  const { play } = useSound();
  const initialProfile = useMemo(() => loadProfile(), []);

  const [snapshot, setSnapshot] = useState<ChallengeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code: string; title: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [nickname, setNickname] = useState(initialProfile.nickname);
  const [avatar, setAvatar] = useState<AvatarKey>(initialProfile.avatar);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (code.length !== 6) {
      setLoading(false);
      setError({
        code: 'INVALID_CODE',
        title: 'Ese código no parece válido',
        message: 'El código de un reto tiene 6 letras o números. Revísalo e inténtalo de nuevo.',
      });
      return;
    }
    let active = true;
    let stopped = false;
    let timer: number | null = null;

    const load = async (initial: boolean) => {
      if (initial) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await api.getChallenge(code);
        if (!active) return;
        setSnapshot(data);
        setError(null);
        if (data.challenge.status === 'closed') {
          stopped = true;
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 410)) {
          stopped = true;
          setSnapshot(null);
          setError({
            code: err.code,
            title: err.code === 'CHALLENGE_CLOSED' ? 'Este reto ya terminó' : 'No encontramos ese reto',
            message: err.message,
          });
          return;
        }
        if (initial) {
          setError({
            code: 'NETWORK_ERROR',
            title: 'No pudimos cargar el reto',
            message: err instanceof ApiError ? err.message : 'Revisa tu conexión e inténtalo de nuevo.',
          });
        }
      } finally {
        if (active && initial) setLoading(false);
        if (active && !stopped) {
          timer = window.setTimeout(() => void load(false), 2600);
        }
      }
    };

    void load(true);
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [code, reloadKey]);

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault();
    if (joining) return;
    const clean = nickname.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setJoinError('Escribe un apodo de al menos 2 caracteres para unirte.');
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const data = await api.joinChallenge(code, { nickname: clean, avatar });
      saveProfile({ nickname: clean, avatar });
      pushRecentGame(data.snapshot.challenge.game.slug);
      play('start');
      setSnapshot(data.snapshot);
    } catch (err) {
      setJoinError(
        err instanceof ApiError ? err.message : 'No pudimos unirte al reto. Revisa tu conexión e inténtalo de nuevo.',
      );
    } finally {
      setJoining(false);
    }
  };

  const handleCopy = async (text: string, what: 'link' | 'code') => {
    const ok = await copyToClipboard(text);
    if (!ok) {
      setActionError('No pudimos copiar automáticamente. Selecciona y copia el texto manualmente.');
      return;
    }
    play('click');
    setCopied(what);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const handleClose = async () => {
    if (closing) return;
    setClosing(true);
    setActionError(null);
    try {
      await api.closeChallenge(code);
      const data = await api.getChallenge(code);
      setSnapshot(data);
      setConfirmClose(false);
      play('click');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'No pudimos cerrar el reto. Inténtalo de nuevo.');
    } finally {
      setClosing(false);
    }
  };

  if (loading) {
    return (
      <ChallengeShell>
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <Spinner className="size-8 text-sun" />
          <p className="font-display text-xl font-bold text-ink">Buscando el reto {code}…</p>
          <p className="text-sm font-semibold text-muted">Un segundito, estamos abriendo la invitación.</p>
        </div>
      </ChallengeShell>
    );
  }

  if (error || !snapshot) {
    return (
      <ChallengeShell>
        <div className="card p-6 text-center sm:p-8">
          <span
            className={clsx(
              'mx-auto grid size-16 place-items-center rounded-[22px]',
              error?.code === 'CHALLENGE_CLOSED' ? 'bg-sun-soft text-sun-dark' : 'bg-coral-soft text-coral',
            )}
          >
            {error?.code === 'CHALLENGE_CLOSED' ? (
              <DoorOpen className="size-8" strokeWidth={2.3} aria-hidden />
            ) : (
              <Trophy className="size-8" strokeWidth={2.3} aria-hidden />
            )}
          </span>
          <h1 className="mt-4 text-3xl font-bold text-ink">{error?.title ?? 'No encontramos ese reto'}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] font-semibold leading-relaxed text-muted">
            {error?.message ?? 'Revisa el enlace e inténtalo de nuevo.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {(error?.code === 'NETWORK_ERROR' || error?.code === 'UNKNOWN') && (
              <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn btn-white btn-md">
                <RefreshCw className="size-4" aria-hidden />
                Reintentar
              </button>
            )}
            <Link to="/#juegos" className="btn btn-primary btn-md">
              <ArrowLeft className="size-4" aria-hidden />
              Ir al catálogo
            </Link>
          </div>
        </div>
      </ChallengeShell>
    );
  }

  const { challenge, participants, viewer } = snapshot;
  const { game } = challenge;
  const isOpen = challenge.status === 'open';
  const inviteUrl = `${window.location.origin}/reto/${challenge.code}`;
  const shareText = `¿Aceptas el reto de ${game.name}? Abre mi reto en Game Hub, juega y compite conmigo: ${inviteUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const host = challenge.host;
  const pendingCount = participants.filter((participant) => participant.score === null).length;
  const expiresLabel = formatDate(challenge.expires_at);

  return (
    <ChallengeShell>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill bg-grape-soft text-grape-dark">
              <Trophy className="size-3.5" aria-hidden />
              Reto familiar
            </span>
            <span className="pill bg-sky-soft text-sky-dark">{game.category}</span>
            {isOpen ? (
              <span className="pill bg-mint-soft text-mint-dark">
                <span className="size-1.5 rounded-full bg-mint" aria-hidden />
                Abierto
              </span>
            ) : (
              <span className="pill bg-coral-soft text-coral-dark">Cerrado</span>
            )}
          </div>
          <h1 className="mt-2.5 text-[34px] font-bold leading-none text-ink sm:text-5xl">Reto de {game.name}</h1>
          <p className="mt-2.5 max-w-2xl text-[15px] font-semibold leading-relaxed text-muted">{game.description}</p>
        </div>
        <Link to="/#juegos" className="btn btn-white btn-sm shrink-0 self-start sm:self-auto">
          <ArrowLeft className="size-4" aria-hidden />
          Catálogo
        </Link>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="card overflow-hidden" aria-label={`Invitación al reto de ${game.name}`}>
            <div className="relative h-40 sm:h-48">
              <GameArt slug={game.slug} theme={game.theme} />
              <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-1.5 sm:inset-x-4">
                <span className="pill bg-white/90 px-3 py-1 text-xs text-ink shadow-sm">
                  Código <span className="font-display text-sm tracking-[0.12em]">{challenge.code}</span>
                </span>
                <span className="pill bg-white/90 px-2.5 py-1 text-[11px] text-ink shadow-sm">
                  <Users className="size-3.5" aria-hidden />
                  {challenge.players_count} de {challenge.max_players} participantes
                </span>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Avatar avatar={host?.avatar ?? 'zorro'} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">Reto creado por {host?.nickname ?? 'tu familia'}</p>
                  <p className="text-xs font-semibold text-muted">
                    Comparte el enlace; cada persona juega a su ritmo y envía su mejor marca.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-[1.2fr_1fr_1fr]">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-whatsapp btn-md w-full"
                  onClick={() => play('click')}
                >
                  Compartir por WhatsApp
                </a>
                <button type="button" onClick={() => void handleCopy(inviteUrl, 'link')} className="btn btn-white btn-md">
                  {copied === 'link' ? (
                    <Check className="size-4 text-mint-dark" strokeWidth={3} aria-hidden />
                  ) : (
                    <Copy className="size-4" aria-hidden />
                  )}
                  {copied === 'link' ? '¡Enlace copiado!' : 'Copiar enlace'}
                </button>
                <button type="button" onClick={() => void handleCopy(challenge.code, 'code')} className="btn btn-white btn-md">
                  {copied === 'code' ? (
                    <Check className="size-4 text-mint-dark" strokeWidth={3} aria-hidden />
                  ) : (
                    <Copy className="size-4" aria-hidden />
                  )}
                  {copied === 'code' ? '¡Código copiado!' : 'Copiar código'}
                </button>
              </div>
              {isOpen && expiresLabel && (
                <p className="mt-2.5 text-[11px] font-bold text-muted">
                  El reto está disponible hasta el {expiresLabel}. Solo guardamos la mejor marca de cada participante.
                </p>
              )}
            </div>
          </section>

          {viewer ? (
            <section className="card p-5 sm:p-6" aria-labelledby="challenge-play-title">
              <div className="flex items-start gap-3">
                <Avatar avatar={viewer.avatar} size="md" />
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Tu participación</p>
                  <h2 id="challenge-play-title" className="font-display text-2xl font-bold leading-tight text-ink">
                    Estás dentro, {viewer.nickname}
                  </h2>
                  <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
                    {!isOpen
                      ? 'El reto está cerrado. Esta es la clasificación final.'
                      : viewer.has_result
                        ? 'Ya tienes una marca. Puedes volver a jugar cuando quieras para mejorarla.'
                        : 'Aún no tienes marca. Juega cuando quieras y tu resultado se enviará al terminar.'}
                  </p>
                </div>
              </div>

              {isOpen && (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/jugar/${game.slug}?reto=${challenge.code}`}
                    onClick={() => play('click')}
                    className="btn btn-primary btn-lg flex-1 sm:flex-none"
                  >
                    <Play className="size-5 fill-current" aria-hidden />
                    {viewer.has_result ? 'Volver a jugar' : 'Jugar y enviar mi marca'}
                  </Link>
                  {viewer.is_host &&
                    (confirmClose ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-coral-soft px-3 py-2">
                        <span className="text-xs font-extrabold text-coral-dark">¿Cerrar el reto para todos?</span>
                        <button
                          type="button"
                          onClick={() => void handleClose()}
                          disabled={closing}
                          className="btn btn-danger btn-sm"
                        >
                          {closing ? 'Cerrando…' : 'Sí, cerrar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClose(false)}
                          disabled={closing}
                          className="btn btn-white btn-sm"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setConfirmClose(true)} className="btn btn-white btn-md">
                        <DoorOpen className="size-4" aria-hidden />
                        Cerrar reto
                      </button>
                    ))}
                </div>
              )}
              {!isOpen && (
                <div className="mt-4">
                  <Link to="/#juegos" className="btn btn-primary btn-md">
                    <Sparkles className="size-4" aria-hidden />
                    Descubrir más juegos
                  </Link>
                </div>
              )}
              {actionError && (
                <p
                  role="alert"
                  className="animate-shake mt-3 flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {actionError}
                </p>
              )}
            </section>
          ) : isOpen ? (
            <section className="card p-5 sm:p-7" aria-labelledby="challenge-join-title">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Únete al reto</p>
              <h2 id="challenge-join-title" className="mt-1 font-display text-2xl font-bold text-ink">
                Escribe tu apodo y juega
              </h2>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
                Sin cuenta ni contraseña. Al terminar tu partida, tu marca se enviará a este reto.
              </p>
              <form onSubmit={handleJoin} className="mt-5 space-y-5" noValidate>
                <ProfileFields
                  nickname={nickname}
                  onNicknameChange={(value) => {
                    setNickname(value);
                    if (joinError) setJoinError(null);
                  }}
                  avatar={avatar}
                  onAvatarChange={setAvatar}
                  disabled={joining}
                />
                {joinError && (
                  <p
                    role="alert"
                    className="animate-shake flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {joinError}
                  </p>
                )}
                <button type="submit" disabled={joining} className="btn btn-primary btn-lg w-full">
                  {joining ? (
                    <>
                      <Spinner className="size-5" />
                      Entrando al reto…
                    </>
                  ) : (
                    <>
                      <LogIn className="size-5" aria-hidden />
                      Unirme al reto
                    </>
                  )}
                </button>
              </form>
            </section>
          ) : (
            <section className="card p-5 text-center sm:p-7">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sun-soft text-sun-dark">
                <DoorOpen className="size-6" strokeWidth={2.3} aria-hidden />
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold text-ink">Este reto está cerrado</h2>
              <p className="mx-auto mt-1 max-w-md text-sm font-semibold leading-relaxed text-muted">
                Ya no se aceptan nuevos participantes ni marcas, pero puedes ver la clasificación final.
              </p>
              <Link to="/#juegos" className="btn btn-primary btn-md mt-5">
                <Sparkles className="size-4" aria-hidden />
                Descubrir más juegos
              </Link>
            </section>
          )}

          <section className="card p-5 sm:p-6" aria-labelledby="challenge-board-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-2xl bg-sun-soft text-sun-dark">
                  <Trophy className="size-4.5" aria-hidden />
                </span>
                <div>
                  <h2 id="challenge-board-title" className="font-display text-lg font-bold leading-tight text-ink">
                    Clasificación del reto
                  </h2>
                  <p className="text-[11px] font-bold text-muted">Mejor marca de cada participante</p>
                </div>
              </div>
              <span className="pill bg-white/[0.06] text-muted">
                <Users className="size-3.5" aria-hidden />
                {challenge.players_count}/{challenge.max_players}
              </span>
            </div>

            {participants.length === 0 ? (
              <p className="mt-4 text-sm font-semibold text-muted">Todavía no hay participantes en este reto.</p>
            ) : (
              <ol className="mt-4 space-y-2">
                {participants.map((participant: ChallengeParticipant, index) => {
                  const detailLine = detailsText(participant.details);
                  return (
                    <li
                      key={`${participant.nickname}-${index}`}
                      className={clsx(
                        'flex items-center gap-3 rounded-2xl border px-3 py-2.5',
                        participant.is_you
                          ? 'border-sky/35 bg-sky/[0.08]'
                          : 'border-white/[0.07] bg-white/[0.03]',
                      )}
                    >
                      <span
                        className={clsx(
                          'grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold',
                          positionClass(participant.position),
                        )}
                        aria-label={participant.position ? `Posición ${participant.position}` : 'Sin posición'}
                      >
                        {participant.position ?? '—'}
                      </span>
                      <Avatar avatar={participant.avatar} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-ink">
                          <span className="truncate">{participant.nickname}</span>
                          {participant.is_host && (
                            <span className="pill bg-grape-soft px-2 py-0.5 text-[9px] text-grape-dark">
                              <Crown className="size-3" aria-hidden />
                              Anfitrión
                            </span>
                          )}
                          {participant.is_you && (
                            <span className="pill bg-sky-soft px-2 py-0.5 text-[9px] text-sky-dark">Tú</span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-muted">
                          {detailLine || (participant.score === null ? 'Sin marca todavía' : 'Marca enviada')}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {participant.score !== null ? (
                          <p className="font-display text-lg font-bold leading-none text-sun">
                            {participant.score} <span className="text-xs font-bold text-muted">pts</span>
                          </p>
                        ) : (
                          <p className="text-xs font-bold text-muted">Pendiente</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {pendingCount > 0 && isOpen && (
              <p className="mt-3 text-[11px] font-bold leading-relaxed text-muted">
                Los participantes sin marca aparecen al final. La clasificación se actualiza automáticamente mientras el
                reto esté abierto.
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-5" aria-labelledby="challenge-how-title">
            <h2 id="challenge-how-title" className="font-display text-lg font-bold text-ink">
              Cómo funciona el reto
            </h2>
            <ol className="mt-3 space-y-3 text-sm font-semibold leading-relaxed text-muted">
              {[
                'Comparte el enlace o el código con tu familia. Se unen con un apodo, sin crear cuenta.',
                'Cada persona juega cuando quiera desde su dispositivo y envía su marca al terminar.',
                'La clasificación guarda la mejor marca de cada participante (hasta 8). El reto dura 7 días o hasta que el anfitrión lo cierre.',
              ].map((text, index) => (
                <li key={text} className="flex gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[10px] font-extrabold text-ink">
                    {index + 1}
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-5" aria-labelledby="challenge-game-title">
            <h2 id="challenge-game-title" className="font-display text-lg font-bold text-ink">
              Juego del reto
            </h2>
            <Link
              to={`/jugar/${game.slug}`}
              onClick={() => play('click')}
              className="mt-3 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 transition hover:border-grape/45 hover:bg-white/[0.06]"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-grape-soft text-grape-dark">
                <Trophy className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold text-ink">{game.name}</span>
                <span className="block text-xs font-bold text-muted">{game.category} · Juego instantáneo</span>
              </span>
            </Link>
            <p className="mt-3 text-xs font-semibold leading-relaxed text-muted">
              Puedes practicar libremente, pero para sumar tu marca entra desde el botón «Jugar y enviar mi marca» de
              este reto.
            </p>
          </section>
        </aside>
      </div>
    </ChallengeShell>
  );
}

function ChallengeShell({ children }: { children: ReactNode }) {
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
            <SoundToggle />
          </div>
        </div>
      </header>
      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div
          className="pointer-events-none absolute -right-20 top-24 -z-0 size-72 rounded-full bg-sky/10 blur-3xl"
          aria-hidden
        />
        <div className="relative">{children}</div>
      </main>
    </div>
  );
}
