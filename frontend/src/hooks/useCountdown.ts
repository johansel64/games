import { useEffect, useState } from 'react';

/**
 * Cuenta atrás basada en el reloj del servidor (deadline en milisegundos UTC).
 * Devuelve milisegundos restantes y segundos redondeados hacia arriba.
 */
export function useCountdown(
  deadlineAt: number | null | undefined,
  clockOffset: number,
): { remainingMs: number; seconds: number } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadlineAt === null || deadlineAt === undefined) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [deadlineAt]);

  if (deadlineAt === null || deadlineAt === undefined) {
    return { remainingMs: 0, seconds: 0 };
  }
  const remainingMs = Math.max(0, deadlineAt - (now + clockOffset));
  return { remainingMs, seconds: Math.ceil(remainingMs / 1000) };
}
