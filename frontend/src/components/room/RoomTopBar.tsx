import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { CircleHelp, LogOut, Menu, RotateCcw, Shuffle, Users, X } from 'lucide-react';
import type { RoomStatus } from '../../types';
import { Logo } from '../Logo';
import { SoundToggle } from '../SoundToggle';
import { Spinner } from '../Spinner';

export type RoomMenuAction = 'restart' | 'lobby' | 'change-game' | 'close' | 'leave';

interface RoomTopBarProps {
  code: string;
  status: RoomStatus;
  isHost: boolean;
  canRestart?: boolean;
  pendingAction: string | null;
  onAction: (action: RoomMenuAction) => void;
  onHelp: () => void;
}

export function RoomTopBar({ code, status, isHost, canRestart = true, pendingAction, onAction, onHelp }: RoomTopBarProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const items: Array<{ action: RoomMenuAction; label: string; icon: typeof RotateCcw; danger?: boolean }> = [];
  if (isHost) {
    if (status === 'playing') {
      if (canRestart) items.push({ action: 'restart', label: 'Reiniciar partida', icon: RotateCcw });
      items.push({ action: 'lobby', label: 'Volver a la sala', icon: Users });
    } else if (status === 'finished') {
      items.push({ action: 'change-game', label: 'Cambiar de juego', icon: Shuffle });
      items.push({ action: 'lobby', label: 'Volver a la sala', icon: Users });
    } else {
      items.push({ action: 'change-game', label: 'Cambiar de juego', icon: Shuffle });
    }
    items.push({ action: 'close', label: 'Cerrar sala', icon: X, danger: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo linked={false} size="sm" />
          <span className="hidden rounded-xl border border-ink/[0.06] bg-white/80 px-2.5 py-1 font-mono text-xs font-bold tracking-widest text-muted sm:inline-block">
            {code}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <SoundToggle />
          <button
            type="button"
            onClick={onHelp}
            aria-label="Cómo jugar"
            title="Cómo jugar"
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink/10 bg-white/85 px-3 py-2 text-sm font-extrabold text-ink shadow-[0_3px_0_0_rgba(43,36,64,0.08)] transition hover:-translate-y-0.5 hover:bg-white active:translate-y-0"
          >
            <CircleHelp className="size-4 text-grape" aria-hidden />
            <span className="hidden lg:inline">Cómo jugar</span>
          </button>
          {isHost ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                className="btn btn-white btn-sm px-3.5"
              >
                {pendingAction === 'menu' ? <Spinner className="size-4" /> : <Menu className="size-4" aria-hidden />}
                <span className="hidden sm:inline">Opciones</span>
              </button>
              {open && (
                <div
                  role="menu"
                  className="animate-pop-in absolute right-0 top-full z-50 mt-2 w-56 rounded-[24px] border-2 border-ink/[0.06] bg-white p-2 shadow-[0_22px_45px_-18px_rgba(43,36,64,0.4)]"
                >
                  {items.map((item) => {
                    const Icon = item.icon;
                    const disabled = pendingAction !== null;
                    return (
                      <button
                        key={item.action}
                        type="button"
                        role="menuitem"
                        disabled={disabled}
                        onClick={() => {
                          setOpen(false);
                          onAction(item.action);
                        }}
                        className={clsx(
                          'flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50',
                          item.danger
                            ? 'text-coral-dark hover:bg-coral-soft'
                            : 'text-ink hover:bg-cream',
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAction('leave')}
              disabled={pendingAction !== null}
              className="btn btn-white btn-sm px-3.5"
            >
              <LogOut className="size-4" aria-hidden />
              Salir
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
