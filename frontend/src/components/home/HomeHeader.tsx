import { Plus, UserRound } from 'lucide-react';
import type { LocalProfile } from '../../lib/profile';
import { Avatar } from '../Avatar';
import { Logo } from '../Logo';
import { SoundToggle } from '../SoundToggle';

interface HomeHeaderProps {
  profile: LocalProfile;
  onCreate: () => void;
  onOpenProfile: () => void;
}

export function HomeHeader({ profile, onCreate, onOpenProfile }: HomeHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-cream/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Navegación principal">
          <a
            href="#juegos"
            className="rounded-full px-4 py-2 text-sm font-extrabold text-muted transition hover:bg-white/[0.06] hover:text-ink"
          >
            Juegos
          </a>
          <a
            href="#recientes"
            className="rounded-full px-4 py-2 text-sm font-extrabold text-muted transition hover:bg-white/[0.06] hover:text-ink"
          >
            Recientes
          </a>
          <a
            href="#como-funciona"
            className="rounded-full px-4 py-2 text-sm font-extrabold text-muted transition hover:bg-white/[0.06] hover:text-ink"
          >
            Cómo funciona
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden sm:block">
            <SoundToggle />
          </span>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Abrir perfil de jugador"
            title="Tu perfil"
            className="inline-flex items-center gap-2 rounded-full border-2 border-white/10 bg-white/[0.05] p-1 text-sm font-extrabold text-ink transition hover:border-grape/50 hover:bg-white/[0.08] lg:py-1 lg:pl-1 lg:pr-2.5"
          >
            {profile.nickname ? (
              <Avatar avatar={profile.avatar} size="xs" className="ring-2 ring-white/20" />
            ) : (
              <span className="grid size-8 place-items-center rounded-full bg-grape/20 text-grape-dark">
                <UserRound className="size-4" aria-hidden />
              </span>
            )}
            <span className="hidden max-w-[110px] truncate lg:inline">{profile.nickname || 'Tu perfil'}</span>
          </button>
          <button type="button" onClick={onCreate} className="btn btn-primary btn-sm whitespace-nowrap sm:btn-md">
            <Plus className="size-4" strokeWidth={3} aria-hidden />
            <span className="hidden min-[380px]:inline">Crear sala</span>
            <span className="min-[380px]:hidden">Crear</span>
          </button>
        </div>
      </div>
    </header>
  );
}
