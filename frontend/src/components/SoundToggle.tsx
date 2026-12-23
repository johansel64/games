import { Volume2, VolumeX } from 'lucide-react';
import { useSound } from '../contexts/SoundContext';
import clsx from 'clsx';

export function SoundToggle({ className }: { className?: string }) {
  const { enabled, toggle } = useSound();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={enabled ? 'Silenciar sonidos del juego' : 'Activar sonidos del juego'}
      title={enabled ? 'Sonido activado' : 'Sonido desactivado'}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border-2 border-ink/10 bg-white/85 px-3 py-2 text-sm font-extrabold text-ink shadow-[0_3px_0_0_rgba(43,36,64,0.08)] transition hover:-translate-y-0.5 hover:bg-white active:translate-y-0',
        className,
      )}
    >
      {enabled ? (
        <Volume2 className="size-4 text-mint-dark" aria-hidden />
      ) : (
        <VolumeX className="size-4 text-muted" aria-hidden />
      )}
      <span className="hidden sm:inline">{enabled ? 'Sonido' : 'Silencio'}</span>
    </button>
  );
}
