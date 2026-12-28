import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { AlertCircle, ArrowRight, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type { BotDifficulty, Game } from '../types';
import { api, ApiError } from '../lib/api';
import { BOT_DIFFICULTIES } from '../lib/bot';
import { getGameIcon, getGameTheme, playersLabel, isAvailable } from '../lib/games';
import { isRoomGame } from '../lib/gameModules';
import { loadProfile, saveProfile } from '../lib/profile';
import { useToast } from '../contexts/ToastContext';
import { useSound } from '../contexts/SoundContext';
import { Modal } from './Modal';
import { ProfileFields } from './ProfileFields';
import { Spinner } from './Spinner';

interface CreateRoomModalProps {
  open: boolean;
  games: Game[];
  initialGame: Game | null;
  loadingGames?: boolean;
  onClose: () => void;
  onGameCreated?: (slug: string) => void;
}

export function CreateRoomModal({
  open,
  games,
  initialGame,
  loadingGames = false,
  onClose,
  onGameCreated,
}: CreateRoomModalProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { play } = useSound();

  const [step, setStep] = useState<'game' | 'profile'>('game');
  const [selected, setSelected] = useState<Game | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(loadProfile().avatar);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [playWithBot, setPlayWithBot] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');

  const initialSlug = initialGame?.slug ?? null;

  useEffect(() => {
    if (!open) return;
    const profile = loadProfile();
    const preselected = initialSlug
      ? (games.find((game) => game.slug === initialSlug && isAvailable(game) && isRoomGame(game)) ?? null)
      : null;
    setSelected(preselected);
    setStep(preselected ? 'profile' : 'game');
    setNickname(profile.nickname);
    setAvatar(profile.avatar);
    setError(null);
    setSubmitting(false);
    setPlayWithBot(false);
    setBotDifficulty('normal');
  }, [open, initialSlug, games]);

  useEffect(() => {
    if (selected && !selected.supports_bot) setPlayWithBot(false);
  }, [selected]);

  const handleClose = () => {
    if (!submitting) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || submitting) return;
    const clean = nickname.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setError('Escribe un apodo de al menos 2 caracteres para que te reconozcan.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const withBot = Boolean(selected.supports_bot && playWithBot);
      const data = await api.createRoom({
        game_slug: selected.slug,
        nickname: clean,
        avatar,
        ...(withBot ? { bot: true, bot_difficulty: botDifficulty } : {}),
      });
      saveProfile({ nickname: clean, avatar });
      onGameCreated?.(selected.slug);
      play('start');
      onClose();
      navigate(`/sala/${data.code}`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'No pudimos crear la sala. Inténtalo de nuevo.';
      setError(message);
      if (err instanceof ApiError && err.code === 'RATE_LIMITED') {
        toast(message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const availableGames = games.filter(isAvailable).filter(isRoomGame);
  const selectedTheme = selected ? getGameTheme(selected.theme) : null;
  const SelectedIcon = selected ? getGameIcon(selected.icon) : Sparkles;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      locked={submitting}
      maxWidth="max-w-xl"
      title={step === 'game' ? '¿A qué quieres jugar?' : 'Prepara tu sala'}
      subtitle={
        step === 'game'
          ? 'Elige un juego disponible. En el siguiente paso podrás invitar a tu familia.'
          : 'Solo necesitas un apodo y un avatar. Sin registro, sin vueltas.'
      }
    >
      {step === 'game' && (
        <div className="space-y-3">
          {availableGames.map((game) => {
            const theme = getGameTheme(game.theme);
            const Icon = getGameIcon(game.icon);
            return (
              <button
                key={game.slug}
                type="button"
                onClick={() => {
                  play('click');
                  setSelected(game);
                  setError(null);
                  setStep('profile');
                }}
                className="group flex w-full items-center gap-4 rounded-[24px] border-2 border-ink/[0.06] bg-white p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-coral/35 hover:shadow-card"
              >
                <span className={clsx('grid size-14 shrink-0 place-items-center rounded-2xl', theme.soft, theme.text)}>
                  <Icon className="size-7" strokeWidth={2.3} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-bold leading-tight text-ink">{game.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs font-extrabold text-muted">
                    <Users className="size-3.5" aria-hidden />
                    {playersLabel(game.min_players, game.max_players)}
                    <span className="text-muted/40">·</span>
                    {game.category}
                  </span>
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink/5 text-ink transition group-hover:translate-x-0.5 group-hover:bg-coral group-hover:text-white">
                  <ArrowRight className="size-4" strokeWidth={2.8} aria-hidden />
                </span>
              </button>
            );
          })}
          {loadingGames && availableGames.length === 0 && (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-sun-soft px-4 py-6 text-sm font-bold text-ink">
              <Spinner className="size-4" />
              Cargando juegos…
            </div>
          )}
          {!loadingGames && availableGames.length === 0 && (
            <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-bold text-ink">
              No pudimos cargar los juegos. Cierra esta ventana e inténtalo de nuevo.
            </p>
          )}
        </div>
      )}

      {step === 'profile' && selected && selectedTheme && (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className={clsx('flex items-center gap-3 rounded-[24px] p-3.5', selectedTheme.soft)}>
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/85 shadow-sm">
              <SelectedIcon className={clsx('size-6', selectedTheme.text)} strokeWidth={2.4} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">Juego elegido</p>
              <p className="truncate font-display text-xl font-bold leading-tight text-ink">{selected.name}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs font-extrabold text-muted">
                <Users className="size-3.5" aria-hidden />
                {playersLabel(selected.min_players, selected.max_players)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep('game');
              }}
              disabled={submitting}
              className="btn btn-ghost btn-sm shrink-0 bg-white/70 text-xs underline-offset-4 hover:underline"
            >
              Cambiar
            </button>
          </div>

          <ProfileFields
            nickname={nickname}
            onNicknameChange={(value) => {
              setNickname(value);
              if (error) setError(null);
            }}
            avatar={avatar}
            onAvatarChange={setAvatar}
            disabled={submitting}
          />

          {selected.supports_bot && (
            <div
              className={clsx(
                'rounded-[22px] border-2 p-3.5 transition',
                playWithBot
                  ? 'border-mint bg-mint-soft/40'
                  : 'border-ink/[0.06] bg-white hover:border-mint/40',
              )}
            >
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={playWithBot}
                  onChange={(event) => {
                    setPlayWithBot(event.target.checked);
                    play('click');
                  }}
                  disabled={submitting}
                  className="mt-0.5 size-5 shrink-0 accent-[#2EC4A6]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-ink">Jugar solo contra la IA</span>
                  <span className="mt-0.5 block text-xs font-semibold leading-relaxed text-muted">
                    Se agregará un bot a la sala y podrás empezar sin esperar a nadie. También puedes invitar después.
                  </span>
                </span>
              </label>
              {playWithBot && (
                <div className="mt-3 border-t border-mint/20 pt-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
                    Dificultad de la IA
                  </p>
                  <div
                    role="radiogroup"
                    aria-label="Dificultad de la IA"
                    className="mt-2 grid grid-cols-3 gap-2"
                  >
                    {BOT_DIFFICULTIES.map((option) => {
                      const active = botDifficulty === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={submitting}
                          onClick={() => {
                            setBotDifficulty(option.id);
                            play('click');
                          }}
                          title={option.hint}
                          className={clsx(
                            'rounded-2xl border-2 px-2 py-2 text-center transition disabled:opacity-60',
                            active
                              ? 'border-mint bg-white shadow-sm'
                              : 'border-ink/[0.06] bg-white/70 hover:border-mint/50',
                          )}
                        >
                          <span
                            className={clsx(
                              'block text-xs font-extrabold',
                              active ? 'text-mint-dark' : 'text-ink',
                            )}
                          >
                            {option.label}
                          </span>
                          <span className="mt-0.5 block text-[10px] font-semibold leading-tight text-muted">
                            {option.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="animate-shake flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn btn-primary btn-lg w-full">
            {submitting ? (
              <>
                <Spinner className="size-5" />
                Creando sala…
              </>
            ) : (
              <>
                <Sparkles className="size-5" aria-hidden />
                Crear sala y jugar
              </>
            )}
          </button>
          <p className="flex items-center justify-center gap-1.5 text-center text-xs font-bold text-muted">
            <ShieldCheck className="size-4 text-mint-dark" aria-hidden />
            Sin registro. Después podrás compartir el enlace por WhatsApp.
          </p>
        </form>
      )}
    </Modal>
  );
}
