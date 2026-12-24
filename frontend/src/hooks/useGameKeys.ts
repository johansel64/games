import { useEffect, useRef } from 'react';

/**
 * Atajos de teclado para los juegos.
 * Ignora pulsaciones cuando el foco está en un campo de texto/diálogo o si se usan modificadores.
 * El manejador debe devolver `true` cuando consume la tecla (para evitar el comportamiento por defecto).
 */
export function useGameKeys(handler: (key: string) => boolean | void, enabled = true): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (handlerRef.current(key) === true) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
