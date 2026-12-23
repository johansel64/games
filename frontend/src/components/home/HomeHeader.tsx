import { Plus } from 'lucide-react';
import { Logo } from '../Logo';
import { SoundToggle } from '../SoundToggle';

export function HomeHeader({ onCreate }: { onCreate: () => void }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Navegación principal">
          <a
            href="#juegos"
            className="rounded-full px-4 py-2 text-sm font-extrabold text-muted transition hover:bg-white hover:text-ink"
          >
            Juegos
          </a>
          <a
            href="#como-funciona"
            className="rounded-full px-4 py-2 text-sm font-extrabold text-muted transition hover:bg-white hover:text-ink"
          >
            Cómo funciona
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <SoundToggle className="hidden sm:inline-flex" />
          <button type="button" onClick={onCreate} className="btn btn-primary btn-sm sm:btn-md">
            <Plus className="size-4" strokeWidth={3} aria-hidden />
            <span className="hidden min-[380px]:inline">Crear sala</span>
            <span className="min-[380px]:hidden">Crear</span>
          </button>
        </div>
      </div>
    </header>
  );
}
