import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  DoorOpen,
  KeyRound,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { getGameTheme } from '../lib/games';
import { loadProfile, saveProfile } from '../lib/profile';
import { pushRecentGame } from '../lib/recent';
import { useSound } from '../contexts/SoundContext';
import type { AvatarKey, RoomPreview } from '../types';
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

export function JoinPage() {
  const { code: rawCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const { play } = useSound();

  const [codeInput, setCodeInput] = useState('');

  if (!rawCode) {
    const submitCode = (event: FormEvent) => {
      event.preventDefault();
      if (codeInput.length !== 6) return;
      play('click');
      navigate(`/unirse/${codeInput}`);
    };

    return (
      <JoinShell>
        <div className="card p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-sun-soft text-sun-dark">
            <KeyRound className="size-8" strokeWidth={2.3} aria-hidden />
          </span>
          <h1 className="mt-4 text-3xl font-bold text-ink">Unirme a una sala</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] font-semibold leading-relaxed text-muted">
            Escribe el código de 6 letras que te compartieron. También puedes abrir directamente el enlace de la
            invitación.
          </p>
          <form onSubmit={submitCode} className="mt-6 space-y-4">
            <label htmlFor="join-code" className="sr-only">
              Código de sala
            </label>
            <input
              id="join-code"
              data-autofocus
              type="text"
              value={codeInput}
              onChange={(event) => setCodeInput(cleanCode(event.target.value))}
              placeholder="ABC234"
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="input-field py-4 text-center font-display text-3xl font-bold uppercase tracking-[0.28em] placeholder:text-ink/20 sm:text-4xl"
            />
            <button type="submit" disabled={codeInput.length !== 6} className="btn btn-primary btn-lg w-full">
              Buscar sala
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </form>
          <p className="mt-4 text-xs font-semibold text-muted">
            ¿No tienes el código? Pídele el enlace de la invitación al anfitrión.
          </p>
          <Link to="/" className="btn btn-ghost btn-sm mt-4 text-muted">
            <ArrowLeft className="size-4" aria-hidden />
            Volver al inicio
          </Link>
        </div>
      </JoinShell>
    );
  }

  return <JoinRoomByCode key={rawCode} rawCode={rawCode} />;
}

function JoinShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -left-24 top-16 size-72 rounded-full bg-coral-soft/70 blur-3xl" />
        <div className="absolute -right-24 bottom-0 size-80 rounded-full bg-sun-soft/80 blur-3xl" />
        <div className="bg-dots absolute left-1/2 top-24 h-48 w-72 -translate-x-1/2 opacity-30" />
      </div>
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
        <SoundToggle />
      </header>
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 pb-12 sm:px-6">
        {children}
      </main>
      <footer className="relative z-10 pb-5 text-center text-xs font-bold text-muted/75">
        Sin registro · Sin pagos · Solo diversión
      </footer>
    </div>
  );
}

function JoinRoomByCode({ rawCode }: { rawCode: string }) {
  const navigate = useNavigate();
  const { play } = useSound();
  const code = cleanCode(rawCode);

  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<{ code: string; title: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const initialProfile = loadProfile();
  const [nickname, setNickname] = useState(initialProfile.nickname);
  const [avatar, setAvatar] = useState<AvatarKey>(initialProfile.avatar);
  const [formError, setFormError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingPreview(true);
    setPreviewError(null);
    if (code.length !== 6) {
      setLoadingPreview(false);
      setPreviewError({
        code: 'INVALID_CODE',
        title: 'Ese código no parece válido',
        message: 'El código de una sala tiene 6 letras o números. Revísalo e inténtalo de nuevo.',
      });
      return;
    }
    api
      .previewRoom(code)
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setPreviewError({
            code: err.code,
            title: err.code === 'ROOM_CLOSED' ? 'Esta sala ya cerró' : 'No encontramos esa sala',
            message: err.message,
          });
        } else {
          setPreviewError({
            code: 'UNKNOWN',
            title: 'No pudimos buscar la sala',
            message: 'Revisa tu conexión e inténtalo de nuevo.',
          });
        }
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [code, reloadKey]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (joining) return;
    const clean = nickname.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setFormError('Escribe un apodo de al menos 2 caracteres para entrar.');
      return;
    }
    setJoining(true);
    setFormError(null);
    try {
      const data = await api.joinRoom(code, { nickname: clean, avatar });
      saveProfile({ nickname: clean, avatar });
      if (preview) pushRecentGame(preview.game.slug);
      play('start');
      navigate(`/sala/${data.code}`, { replace: true });
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'No pudimos entrar a la sala. Revisa tu conexión e inténtalo de nuevo.',
      );
    } finally {
      setJoining(false);
    }
  };

  if (loadingPreview) {
    return (
      <JoinShell>
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <Spinner className="size-8 text-coral" />
          <p className="font-display text-xl font-bold">Buscando la sala {code}…</p>
          <p className="text-sm font-semibold text-muted">Un segundito, estamos abriendo la puerta.</p>
        </div>
      </JoinShell>
    );
  }

  if (previewError || !preview) {
    return (
      <JoinShell>
        <div className="card p-6 text-center sm:p-8">
          <span
            className={clsx(
              'mx-auto grid size-16 place-items-center rounded-[22px]',
              previewError?.code === 'ROOM_CLOSED' ? 'bg-sun-soft text-sun-dark' : 'bg-coral-soft text-coral',
            )}
          >
            {previewError?.code === 'ROOM_CLOSED' ? (
              <DoorOpen className="size-8" strokeWidth={2.3} aria-hidden />
            ) : (
              <KeyRound className="size-8" strokeWidth={2.3} aria-hidden />
            )}
          </span>
          <h1 className="mt-4 text-3xl font-bold text-ink">{previewError?.title ?? 'No encontramos esa sala'}</h1>
          <p className="mx-auto mt-2 max-w-sm text-[15px] font-semibold leading-relaxed text-muted">
            {previewError?.message ?? 'Revisa el enlace e inténtalo de nuevo.'}
          </p>
          {code && code.length === 6 && previewError?.code !== 'ROOM_CLOSED' && (
            <button
              type="button"
              onClick={() => {
                if (previewError?.code === 'NOT_FOUND' || previewError?.code === 'ROOM_NOT_FOUND' || previewError?.code === 'UNKNOWN') {
                  setReloadKey((key) => key + 1);
                } else {
                  navigate('/unirse');
                }
              }}
              className="btn btn-white btn-md mt-6"
            >
              <RefreshCw className="size-4" aria-hidden />
              Reintentar
            </button>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link to="/unirse" className="btn btn-ghost btn-sm text-muted">
              Probar otro código
            </Link>
            <Link to="/" className="btn btn-ghost btn-sm text-muted">
              <ArrowLeft className="size-4" aria-hidden />
              Volver al inicio
            </Link>
          </div>
        </div>
      </JoinShell>
    );
  }

  const theme = getGameTheme(preview.game.theme);
  const inProgress = preview.status !== 'lobby';
  const hostName = preview.host?.nickname ?? 'tu familia';

  return (
    <JoinShell>
      <div className="card overflow-hidden">
        <div className="relative h-36 sm:h-40">
          <GameArt slug={preview.game.slug} theme={preview.game.theme} />
          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-1.5 sm:inset-x-4">
            <span className={clsx('pill max-w-[58%] truncate whitespace-nowrap px-2.5 py-0.5 text-[9px] shadow-sm backdrop-blur-sm sm:text-[11px]', theme.chip)}>
              {preview.game.category}
            </span>
            <span className="pill whitespace-nowrap bg-white/90 px-2.5 py-0.5 text-[9px] text-ink shadow-sm sm:text-[11px]">
              <Users className="size-3" aria-hidden />
              {preview.players_count} de {preview.max_players} jugadores
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Te invitaron a jugar</p>
          <h1 className="mt-1 text-[30px] font-bold leading-tight text-ink sm:text-4xl">{preview.game.name}</h1>
          <p className="mt-2 text-[15px] font-semibold leading-relaxed text-muted">{preview.game.description}</p>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-cream px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Avatar avatar={preview.host?.avatar ?? 'zorro'} size="xs" />
              Sala de {hostName}
            </span>
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-muted">
              <span className="size-1.5 rounded-full bg-mint" aria-hidden />
              Código {preview.code}
            </span>
          </div>

          {inProgress && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-bold leading-snug text-ink">
              <Clock className="mt-0.5 size-4 shrink-0 text-sun-dark" aria-hidden />
              <span>
                {preview.status === 'playing'
                  ? 'La partida ya comenzó. Si ya estabas jugando, entra con el mismo apodo y avatar para reconectarte. Si eres nuevo, pide que te inviten a la próxima.'
                  : 'La partida ya terminó. Si ya estabas en la sala, vuelve a entrar para ver los resultados; si no, pide una nueva invitación.'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
            <ProfileFields
              nickname={nickname}
              onNicknameChange={(value) => {
                setNickname(value);
                if (formError) setFormError(null);
              }}
              avatar={avatar}
              onAvatarChange={setAvatar}
              disabled={joining}
            />

            {formError && (
              <p
                role="alert"
                className="animate-shake flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {formError}
              </p>
            )}

            <button type="submit" disabled={joining} className="btn btn-primary btn-lg w-full">
              {joining ? (
                <>
                  <Spinner className="size-5" />
                  Entrando a la sala…
                </>
              ) : (
                <>
                  <LogIn className="size-5" aria-hidden />
                  {inProgress ? 'Volver a entrar' : 'Entrar a la sala'}
                  <ArrowRight className="size-5" aria-hidden />
                </>
              )}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between gap-2 text-xs font-bold text-muted">
            <Link to="/unirse" className="inline-flex items-center gap-1 rounded-full px-2 py-1 transition hover:text-ink">
              <ArrowLeft className="size-3.5" aria-hidden />
              Usar otro código
            </Link>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-mint-dark" aria-hidden />
              Sin registro
            </span>
          </div>
        </div>
      </div>
    </JoinShell>
  );
}
