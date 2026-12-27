import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Gamepad2, ShieldCheck, UserRound } from 'lucide-react';
import type { AvatarKey, Game } from '../types';
import type { LocalProfile } from '../lib/profile';
import { loadProfile, saveProfile } from '../lib/profile';
import { useToast } from '../contexts/ToastContext';
import { Modal } from './Modal';
import { ProfileFields } from './ProfileFields';
import { Avatar } from './Avatar';

interface ProfileModalProps {
  open: boolean;
  recentGames: Game[];
  onClose: () => void;
  onSaved: (profile: LocalProfile) => void;
  onPlayGame: (game: Game) => void;
}

export function ProfileModal({ open, recentGames, onClose, onSaved, onPlayGame }: ProfileModalProps) {
  const { toast } = useToast();
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarKey>('zorro');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const current = loadProfile();
    setNickname(current.nickname);
    setAvatar(current.avatar);
    setError(null);
  }, [open]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const clean = nickname.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setError('Escribe un apodo de al menos 2 caracteres.');
      return;
    }
    const next = { nickname: clean, avatar };
    saveProfile(next);
    setError(null);
    onSaved(next);
    toast('Perfil guardado en este dispositivo.', 'success');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-lg"
      title="Tu perfil de jugador"
      subtitle="Tu apodo y avatar se guardan solo en este dispositivo. No necesitas cuenta."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="flex items-center gap-3 rounded-[22px] border border-white/[0.07] bg-white/[0.04] p-3.5">
          <Avatar avatar={avatar} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Perfil local</p>
            <p className="truncate font-display text-xl font-bold leading-tight text-ink">
              {nickname.trim() || 'Invitado'}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold text-muted">
              <ShieldCheck className="size-3.5 text-mint" aria-hidden />
              Sin registro ni historial en la nube
            </p>
          </div>
        </div>

        <ProfileFields
          nickname={nickname}
          onNicknameChange={(value) => {
            setNickname(value);
            if (error) setError(null);
          }}
          avatar={avatar}
          onAvatarChange={setAvatar}
        />

        {error && (
          <p role="alert" className="animate-shake flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-lg w-full">
          <CheckCircle2 className="size-5" aria-hidden />
          Guardar perfil
        </button>

        <div className="rounded-[22px] border border-white/[0.07] bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <Gamepad2 className="size-4 text-sky" aria-hidden />
            <p className="text-sm font-extrabold text-ink">Juegos recientes</p>
          </div>
          {recentGames.length === 0 ? (
            <p className="mt-2 text-xs font-semibold leading-relaxed text-muted">
              Cuando crees una sala o entres a una partida, tus juegos recientes aparecerán aquí y en la página principal.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-1.5">
              {recentGames.slice(0, 4).map((game) => (
                <li key={game.slug}>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPlayGame(game);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-left text-xs font-extrabold text-ink transition hover:bg-grape/20"
                  >
                    <span className="truncate">{game.name}</span>
                    <span className="shrink-0 text-grape-dark">Jugar de nuevo →</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="flex items-start gap-2 text-[11px] font-semibold leading-relaxed text-muted">
          <UserRound className="mt-0.5 size-3.5 shrink-0 text-grape-dark" aria-hidden />
          Game Hub no tiene cuentas ni estadísticas globales: las salas y resultados se guardan solo mientras la sala sigue activa.
        </p>
      </form>
    </Modal>
  );
}
