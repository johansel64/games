import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useSound } from '../../../contexts/SoundContext';
import { Spinner } from '../../../components/Spinner';
import type { InstantGameProps } from '../../instant';
import {
  createCircuitoNeon,
  type CircuitoControls,
  type CircuitoGame,
} from './circuitoNeonEngine';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function tactileTick(): void {
  try {
    navigator.vibrate?.(8);
  } catch {
    // Vibración opcional; algunos navegadores la bloquean.
  }
}

export function CircuitoNeon({
  paused,
  fullscreen = false,
  restartToken,
  onProgress,
  onFinish,
}: InstantGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<CircuitoGame | null>(null);
  const controlsRef = useRef<CircuitoControls>({ left: false, right: false, jumpPressed: false });
  const pausedRef = useRef(paused);
  const endedRef = useRef(false);
  const callbacksRef = useRef({ onProgress, onFinish });
  const { play } = useSound();
  const playRef = useRef(play);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  callbacksRef.current = { onProgress, onFinish };
  playRef.current = play;

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      controlsRef.current.left = false;
      controlsRef.current.right = false;
      controlsRef.current.jumpPressed = false;
    }
  }, [paused]);

  useEffect(() => {
    const clearControls = () => {
      controlsRef.current.left = false;
      controlsRef.current.right = false;
      controlsRef.current.jumpPressed = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (pausedRef.current || endedRef.current) return;
      const controls = controlsRef.current;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        if (!pausedRef.current) controls.left = true;
        event.preventDefault();
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        if (!pausedRef.current) controls.right = true;
        event.preventDefault();
      } else if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
        if (!pausedRef.current && !event.repeat) controls.jumpPressed = true;
        event.preventDefault();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') controlsRef.current.left = false;
      if (event.code === 'ArrowRight' || event.code === 'KeyD') controlsRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearControls);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearControls);
      clearControls();
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();
    const host = document.createElement('div');
    host.className = 'absolute inset-0';
    container.appendChild(host);
    controlsRef.current.left = false;
    controlsRef.current.right = false;
    controlsRef.current.jumpPressed = false;
    endedRef.current = false;
    setReady(false);
    setError(null);

    let cancelled = false;
    let game: CircuitoGame | null = null;

    createCircuitoNeon({
      host,
      controls: controlsRef.current,
      pausedRef,
      callbacks: {
        onProgress: (progress) => callbacksRef.current.onProgress(progress),
        onFinish: (result) => {
          endedRef.current = true;
          callbacksRef.current.onFinish(result);
        },
        onJump: () => playRef.current('move'),
        onOrb: () => playRef.current('match'),
        onHit: () => playRef.current('lose'),
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      },
      isCancelled: () => cancelled,
    })
      .then((created) => {
        if (cancelled) {
          created?.dispose();
          return;
        }
        if (!created) return;
        game = created;
        gameRef.current = created;
        setReady(true);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        console.error('Circuito Neón 3D:', reason);
        setError('No pudimos iniciar el circuito 3D. Comprueba que tu navegador permita WebGL.');
      });

    return () => {
      cancelled = true;
      if (game) {
        game.dispose();
        game = null;
      }
      gameRef.current = null;
      host.remove();
      container.replaceChildren();
    };
  }, [restartToken]);

  const canControl = ready && !paused && !error;

  const pressMove = (side: 'left' | 'right', active: boolean) => {
    if (!canControl) {
      controlsRef.current[side] = false;
      return;
    }
    if (active) tactileTick();
    controlsRef.current[side] = active;
  };

  const requestJump = () => {
    if (!canControl) return;
    tactileTick();
    controlsRef.current.jumpPressed = true;
  };

  const controls = (
    <>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          disabled={!canControl}
          aria-label="Mover a la izquierda"
          aria-keyshortcuts="ArrowLeft KeyA"
          title="Mover a la izquierda (A / ←)"
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            pressMove('left', true);
          }}
          onPointerUp={() => pressMove('left', false)}
          onPointerCancel={() => pressMove('left', false)}
          onLostPointerCapture={() => pressMove('left', false)}
          className="pointer-events-auto flex size-14 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 border-white/25 bg-[#0b1226]/65 text-white shadow-[0_10px_24px_-8px_rgba(0,0,0,0.9)] backdrop-blur-md transition-all duration-100 hover:border-sky/60 active:scale-95 active:border-sky active:bg-sky/25 disabled:cursor-not-allowed disabled:opacity-40 sm:size-16"
        >
          <ArrowLeft className="size-5" strokeWidth={2.8} aria-hidden />
          <span className="text-[9px] font-extrabold uppercase tracking-wide">Izq.</span>
        </button>
        <button
          type="button"
          disabled={!canControl}
          aria-label="Mover a la derecha"
          aria-keyshortcuts="ArrowRight KeyD"
          title="Mover a la derecha (D / →)"
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            pressMove('right', true);
          }}
          onPointerUp={() => pressMove('right', false)}
          onPointerCancel={() => pressMove('right', false)}
          onLostPointerCapture={() => pressMove('right', false)}
          className="pointer-events-auto flex size-14 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 border-white/25 bg-[#0b1226]/65 text-white shadow-[0_10px_24px_-8px_rgba(0,0,0,0.9)] backdrop-blur-md transition-all duration-100 hover:border-sky/60 active:scale-95 active:border-sky active:bg-sky/25 disabled:cursor-not-allowed disabled:opacity-40 sm:size-16"
        >
          <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
          <span className="text-[9px] font-extrabold uppercase tracking-wide">Der.</span>
        </button>
      </div>

      <button
        type="button"
        disabled={!canControl}
        aria-label="Saltar"
        aria-keyshortcuts="Space ArrowUp"
        title="Saltar (Espacio / ↑)"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          event.preventDefault();
          requestJump();
        }}
        onClick={(event) => {
          if (event.detail === 0) requestJump();
        }}
        className="pointer-events-auto flex size-16 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 border-sky/70 bg-gradient-to-br from-sky to-[#38bdf8] text-[#04202b] shadow-[0_8px_0_0_#0e7490,0_14px_26px_-10px_rgba(14,116,144,0.9)] transition-all duration-100 hover:brightness-105 active:translate-y-1 active:scale-95 active:shadow-[0_4px_0_0_#0e7490] disabled:cursor-not-allowed disabled:opacity-40 sm:size-20"
      >
        <ArrowUp className="size-6" strokeWidth={3} aria-hidden />
        <span className="text-[10px] font-black uppercase tracking-wide">Saltar</span>
      </button>
    </>
  );

  return (
    <div className={clsx('w-full', fullscreen && 'flex h-full min-h-0 flex-col')}>
      <div
        className={clsx(
          'relative w-full overflow-hidden bg-[#050818]',
          fullscreen ? 'min-h-0 flex-1 rounded-none' : 'aspect-video rounded-[22px]',
        )}
      >
        <div ref={containerRef} className="absolute inset-0 [&>canvas]:!block" />

        {!ready && !error && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-[#050818]">
            <div className="flex items-center gap-2 text-sm font-bold text-white/75" role="status">
              <Spinner className="size-5 text-sky" />
              Preparando circuito 3D…
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-[#050818] p-6 text-center">
            <div>
              <p className="text-2xl" aria-hidden>
                🛸
              </p>
              <p className="mt-2 text-sm font-bold leading-relaxed text-white/80">{error}</p>
            </div>
          </div>
        )}

        {fullscreen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {controls}
          </div>
        )}
      </div>

      {!fullscreen && (
        <>
          <div className="mt-3 flex items-center justify-between gap-3">{controls}</div>
          <p className="mt-3 text-xs font-semibold leading-relaxed text-muted">
            <span className="font-extrabold text-ink">Muévete</span> con A/D o ←/→ y{' '}
            <span className="font-extrabold text-ink">salta</span> con Espacio o ↑. Esquiva los muros altos y recoge
            los orbes dorados.
          </p>
        </>
      )}
      {ready && !error && <span className="sr-only">Circuito 3D listo. Usa los controles para esquivar obstáculos.</span>}
    </div>
  );
}
