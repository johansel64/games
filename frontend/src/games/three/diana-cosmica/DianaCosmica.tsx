import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { MousePointer2, Target } from 'lucide-react';
import { useSound } from '../../../contexts/SoundContext';
import { Spinner } from '../../../components/Spinner';
import type { InstantGameProps } from '../../instant';
import {
  createDianaCosmica,
  type DianaControls,
  type DianaGame,
} from './dianaCosmicaEngine';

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

export function DianaCosmica({
  paused,
  fullscreen = false,
  restartToken,
  onProgress,
  onFinish,
}: InstantGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<DianaGame | null>(null);
  const controlsRef = useRef<DianaControls>({
    left: false,
    right: false,
    up: false,
    down: false,
    firePressed: false,
  });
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
      controlsRef.current.up = false;
      controlsRef.current.down = false;
      controlsRef.current.firePressed = false;
    }
  }, [paused]);

  useEffect(() => {
    const clearControls = () => {
      controlsRef.current.left = false;
      controlsRef.current.right = false;
      controlsRef.current.up = false;
      controlsRef.current.down = false;
      controlsRef.current.firePressed = false;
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
      } else if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        if (!pausedRef.current) controls.up = true;
        event.preventDefault();
      } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        if (!pausedRef.current) controls.down = true;
        event.preventDefault();
      } else if (event.code === 'Space') {
        if (!pausedRef.current && !event.repeat) controls.firePressed = true;
        event.preventDefault();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') controlsRef.current.left = false;
      if (event.code === 'ArrowRight' || event.code === 'KeyD') controlsRef.current.right = false;
      if (event.code === 'ArrowUp' || event.code === 'KeyW') controlsRef.current.up = false;
      if (event.code === 'ArrowDown' || event.code === 'KeyS') controlsRef.current.down = false;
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
    controlsRef.current.up = false;
    controlsRef.current.down = false;
    controlsRef.current.firePressed = false;
    endedRef.current = false;
    setReady(false);
    setError(null);

    let cancelled = false;
    let game: DianaGame | null = null;

    createDianaCosmica({
      host,
      controls: controlsRef.current,
      pausedRef,
      callbacks: {
        onProgress: (progress) => callbacksRef.current.onProgress(progress),
        onFinish: (result) => {
          endedRef.current = true;
          callbacksRef.current.onFinish(result);
        },
        onShot: () => playRef.current('click'),
        onHit: () => playRef.current('match'),
        onWin: () => playRef.current('win'),
        onLose: () => playRef.current('lose'),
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
        console.error('Diana Cósmica 3D:', reason);
        setError('No pudimos iniciar la diana 3D. Comprueba que tu navegador permita WebGL.');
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

  const requestFire = () => {
    if (!canControl) return;
    tactileTick();
    controlsRef.current.firePressed = true;
  };

  const controls = (
    <>
      <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-[#080e22]/70 px-3 py-2 text-[10px] font-bold text-white/70 backdrop-blur-md">
        <MousePointer2 className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Mueve el puntero para apuntar</span>
        <span className="sm:hidden">Toca para lanzar · desliza para apuntar</span>
      </div>

      <button
        type="button"
        disabled={!canControl}
        aria-label="Lanzar esfera"
        aria-keyshortcuts="Space"
        title="Lanzar (Espacio)"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          event.preventDefault();
          requestFire();
        }}
        onClick={(event) => {
          if (event.detail === 0) requestFire();
        }}
        className="pointer-events-auto flex size-16 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 border-white/60 bg-gradient-to-br from-[#fde047] via-[#fb923c] to-[#fb7185] text-[#2b0b1c] shadow-[0_8px_0_0_#9f1239,0_14px_26px_-10px_rgba(190,24,93,0.9)] transition-all duration-100 hover:brightness-105 active:translate-y-1 active:scale-95 active:shadow-[0_4px_0_0_#9f1239] disabled:cursor-not-allowed disabled:opacity-40 sm:size-20"
      >
        <Target className="size-6" strokeWidth={2.8} aria-hidden />
        <span className="text-[10px] font-black uppercase tracking-wide">Lanzar</span>
      </button>
    </>
  );

  return (
    <div className={clsx('w-full', fullscreen && 'flex h-full min-h-0 flex-col')}>
      <div
        className={clsx(
          'relative w-full overflow-hidden bg-[#040615]',
          fullscreen ? 'min-h-0 flex-1 rounded-none' : 'aspect-video rounded-[22px]',
        )}
      >
        <div ref={containerRef} className="absolute inset-0 [&>canvas]:!block" />

        {!ready && !error && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-[#040615]">
            <div className="flex items-center gap-2 text-sm font-bold text-white/75" role="status">
              <Spinner className="size-5 text-sun" />
              Preparando diana 3D…
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 z-30 grid place-items-center bg-[#040615] p-6 text-center">
            <div>
              <p className="text-2xl" aria-hidden>
                🎯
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
            <span className="font-extrabold text-ink">Apunta</span> con el ratón, el dedo o las flechas y{' '}
            <span className="font-extrabold text-ink">lanza</span> tocando una diana, con el botón o con Espacio. Cada
            diana suma 100 puntos; los aciertos seguidos añaden bonus de racha.
          </p>
        </>
      )}
      {ready && !error && (
        <span className="sr-only">
          Diana 3D lista. Mueve el puntero o desliza el dedo para apuntar y pulsa Lanzar para disparar.
        </span>
      )}
    </div>
  );
}
