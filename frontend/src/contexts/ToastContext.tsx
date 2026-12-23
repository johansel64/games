import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastTone = 'error' | 'success' | 'info';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 3800);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-4 z-[120] flex flex-col items-center gap-2 px-4"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={`animate-pop-in pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl border-2 px-4 py-3 text-sm font-bold shadow-card ${
              item.tone === 'error'
                ? 'border-coral/30 bg-white text-ink'
                : item.tone === 'success'
                  ? 'border-mint/35 bg-white text-ink'
                  : 'border-sky/35 bg-white text-ink'
            }`}
          >
            {item.tone === 'error' ? (
              <AlertCircle className="mt-0.5 size-5 shrink-0 text-coral" aria-hidden />
            ) : item.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" aria-hidden />
            ) : (
              <Info className="mt-0.5 size-5 shrink-0 text-sky-dark" aria-hidden />
            )}
            <span className="leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="-mr-1 ml-1 rounded-full p-1 text-muted transition hover:bg-ink/5 hover:text-ink"
              aria-label="Cerrar notificación"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider');
  return ctx;
}
