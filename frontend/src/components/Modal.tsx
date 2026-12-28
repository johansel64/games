import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import clsx from 'clsx';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  maxWidth?: string;
  /** Evita cerrar con Escape/backdrop mientras hay una operación en curso. */
  locked?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg', locked = false }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      // Si la persona ya enfocó un campo del modal (o Playwright/teclado lo hizo),
      // no le robamos el foco demoradamente: el autofoco solo actúa si el foco
      // sigue fuera del panel.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== panel && panel.contains(active)) return;
      const preferred = panel.querySelector<HTMLElement>('[data-autofocus]');
      const first = panel.querySelector<HTMLElement>(FOCUSABLE);
      (preferred ?? first ?? panel).focus({ preventScroll: true });
    }, 60);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !lockedRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        window.setTimeout(() => previouslyFocused.focus({ preventScroll: true }), 0);
      }
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar ventana"
        className="animate-fade-in absolute inset-0 cursor-default bg-ink/45 backdrop-blur-[3px]"
        onClick={() => {
          if (!lockedRef.current) onCloseRef.current();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={clsx(
          'animate-slide-up relative z-10 max-h-[93dvh] w-full overflow-y-auto rounded-t-[32px] bg-paper p-5 shadow-[0_30px_80px_-20px_rgba(43,36,64,0.55)] outline-none sm:animate-pop-in sm:rounded-[32px] sm:p-7',
          'pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-7',
          maxWidth,
        )}
      >
        <button
          type="button"
          onClick={() => {
            if (!lockedRef.current) onCloseRef.current();
          }}
          className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-ink/5 text-ink transition hover:rotate-6 hover:bg-ink/10"
          aria-label="Cerrar"
        >
          <X className="size-5" aria-hidden />
        </button>
        {title && (
          <div className="mb-5 pr-11">
            <h2 id={titleId} className="text-2xl font-bold leading-tight text-ink sm:text-[28px]">
              {title}
            </h2>
            {subtitle && <p className="mt-1.5 text-[15px] font-semibold leading-relaxed text-muted">{subtitle}</p>}
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}
