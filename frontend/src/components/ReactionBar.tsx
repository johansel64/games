import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { MessageCircle, X } from 'lucide-react';
import { REACTION_EMOJIS, REACTION_PHRASES } from '../lib/reactions';
import { useSound } from '../contexts/SoundContext';

interface ReactionBarProps {
  onReact: (kind: 'emoji' | 'quick', content: string) => void;
  className?: string;
}

export function ReactionBar({ onReact, className }: ReactionBarProps) {
  const [quickOpen, setQuickOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { play } = useSound();

  useEffect(() => {
    if (!quickOpen) return;
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setQuickOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQuickOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [quickOpen]);

  return (
    <div
      className={clsx(
        'pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(0.8rem,env(safe-area-inset-bottom))]',
        className,
      )}
    >
      <div ref={containerRef} className="pointer-events-auto relative">
        {quickOpen && (
          <div className="animate-pop-in absolute bottom-full left-1/2 mb-3 w-[min(88vw,340px)] -translate-x-1/2 rounded-[26px] border-2 border-ink/[0.06] bg-white p-3 shadow-[0_20px_45px_-18px_rgba(43,36,64,0.45)] sm:left-auto sm:right-0 sm:translate-x-0">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="font-display text-base font-bold text-ink">Mensajes rápidos</p>
              <button
                type="button"
                onClick={() => setQuickOpen(false)}
                className="grid size-7 place-items-center rounded-full text-muted transition hover:bg-ink/5 hover:text-ink"
                aria-label="Cerrar mensajes rápidos"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {REACTION_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    play('reaction');
                    onReact('quick', phrase);
                    setQuickOpen(false);
                  }}
                  className="rounded-2xl bg-cream px-3 py-2.5 text-sm font-extrabold text-ink transition hover:-translate-y-0.5 hover:bg-sun-soft active:translate-y-0 active:scale-95"
                >
                  {phrase}
                </button>
              ))}
            </div>
            <p className="mt-2 px-1 text-center text-[11px] font-bold text-muted/80">
              Solo mensajes predefinidos, para cuidar la convivencia.
            </p>
          </div>
        )}

        <div
          className="flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border-2 border-ink/[0.07] bg-white/95 p-1.5 shadow-[0_16px_38px_-16px_rgba(43,36,64,0.45)] backdrop-blur"
          role="toolbar"
          aria-label="Reacciones y mensajes rápidos"
        >
          <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto no-scrollbar">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                title={`Reaccionar con ${emoji}`}
                aria-label={`Reaccionar con ${emoji}`}
                onClick={() => {
                  play('reaction');
                  onReact('emoji', emoji);
                }}
                className="grid size-8 shrink-0 place-items-center rounded-full text-lg leading-none transition duration-150 hover:-translate-y-1 hover:scale-110 hover:bg-cream active:scale-95 sm:size-10 sm:text-[22px]"
              >
                <span aria-hidden>{emoji}</span>
              </button>
            ))}
          </div>
          <span className="h-6 w-px shrink-0 bg-ink/10" aria-hidden />
          <button
            type="button"
            onClick={() => setQuickOpen((open) => !open)}
            aria-expanded={quickOpen}
            aria-haspopup="dialog"
            aria-label="Enviar un mensaje rápido"
            title="Enviar un mensaje rápido"
            className={clsx(
              'flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-sm font-extrabold text-white transition active:scale-95 sm:h-10 sm:w-auto sm:px-3.5',
              quickOpen ? 'bg-coral' : 'bg-ink hover:bg-ink/90',
            )}
          >
            <MessageCircle className="size-4" aria-hidden />
            <span className="hidden sm:inline">Decir algo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
