import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import clsx from 'clsx';
import Phaser from 'phaser';
import { ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useSound } from '../../../contexts/SoundContext';
import type { InstantGameProps } from '../../instant';
import { SALTARIN_KEYS, SaltarinScene } from './SaltarinScene';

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

function capturePointer(event: ReactPointerEvent<HTMLButtonElement>): void {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // Punteros sintéticos o ya liberados no admiten captura.
  }
}

export function SaltarinEstelar({
  paused,
  fullscreen = false,
  restartToken,
  onProgress,
  onFinish,
}: InstantGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const pausedRef = useRef(paused);
  const endedRef = useRef(false);
  const callbacksRef = useRef({ onProgress, onFinish });
  const jumpKeyTimeoutRef = useRef<number | null>(null);
  const { play } = useSound();
  const playRef = useRef(play);
  const [leftActive, setLeftActive] = useState(false);
  const [rightActive, setRightActive] = useState(false);
  const [jumpActive, setJumpActive] = useState(false);

  callbacksRef.current = { onProgress, onFinish };
  playRef.current = play;

  const resetKeys = () => {
    const registry = gameRef.current?.registry;
    if (!registry) return;
    registry.set(SALTARIN_KEYS.left, false);
    registry.set(SALTARIN_KEYS.right, false);
    registry.set(SALTARIN_KEYS.jumpPressed, false);
    registry.set(SALTARIN_KEYS.jumpHeld, false);
  };

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      resetKeys();
      setLeftActive(false);
      setRightActive(false);
      setJumpActive(false);
    }
    const game = gameRef.current;
    if (!game) return;
    game.registry.set('app-paused', paused);
    game.events.emit('app-pause', paused);
  }, [paused]);

  useEffect(() => () => {
    if (jumpKeyTimeoutRef.current) {
      window.clearTimeout(jumpKeyTimeoutRef.current);
      jumpKeyTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    const frame = requestAnimationFrame(() => game.scale.refresh());
    return () => cancelAnimationFrame(frame);
  }, [fullscreen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (pausedRef.current || endedRef.current) return;
      const registry = gameRef.current?.registry;
      if (!registry) return;
      const active = !pausedRef.current;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        if (active) registry.set(SALTARIN_KEYS.left, true);
        event.preventDefault();
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        if (active) registry.set(SALTARIN_KEYS.right, true);
        event.preventDefault();
      } else if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
        if (active) {
          if (!event.repeat) registry.set(SALTARIN_KEYS.jumpPressed, true);
          registry.set(SALTARIN_KEYS.jumpHeld, true);
        }
        event.preventDefault();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const registry = gameRef.current?.registry;
      if (!registry) return;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') registry.set(SALTARIN_KEYS.left, false);
      if (event.code === 'ArrowRight' || event.code === 'KeyD') registry.set(SALTARIN_KEYS.right, false);
      if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
        registry.set(SALTARIN_KEYS.jumpHeld, false);
      }
    };

    const onBlur = () => {
      resetKeys();
      setLeftActive(false);
      setRightActive(false);
      setJumpActive(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      resetKeys();
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();
    const host = document.createElement('div');
    host.className = 'absolute inset-0';
    container.appendChild(host);
    setLeftActive(false);
    setRightActive(false);
    setJumpActive(false);
    endedRef.current = false;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new SaltarinScene({
      onProgress: (progress) => callbacksRef.current.onProgress(progress),
      onFinish: (result) => {
        endedRef.current = true;
        callbacksRef.current.onFinish(result);
      },
      reducedMotion,
      onJump: () => playRef.current('move'),
      onStar: () => playRef.current('match'),
      onWin: () => playRef.current('win'),
      onLose: () => playRef.current('lose'),
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: 960,
      height: 600,
      backgroundColor: '#050818',
      banner: false,
      disableContextMenu: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 960,
        height: 600,
      },
      input: {
        activePointers: 3,
        touch: { capture: true },
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 1500 },
          debug: false,
        },
      },
      callbacks: {
        preBoot: (instance) => {
          instance.registry.set('app-paused', pausedRef.current);
          instance.registry.set(SALTARIN_KEYS.left, false);
          instance.registry.set(SALTARIN_KEYS.right, false);
          instance.registry.set(SALTARIN_KEYS.jumpPressed, false);
          instance.registry.set(SALTARIN_KEYS.jumpHeld, false);
        },
        postBoot: (instance) => {
          instance.canvas.setAttribute(
            'aria-label',
            'Saltarín Estelar: muévete con izquierda y derecha, salta con el botón Saltar y recoge estrellas mientras subes por las plataformas.',
          );
          instance.canvas.style.touchAction = 'none';
        },
      },
      scene,
    });

    gameRef.current = game;
    return () => {
      if (jumpKeyTimeoutRef.current) {
        window.clearTimeout(jumpKeyTimeoutRef.current);
        jumpKeyTimeoutRef.current = null;
      }
      gameRef.current = null;
      game.destroy(true);
      host.remove();
      container.replaceChildren();
    };
  }, [restartToken]);

  const setMove = (side: 'left' | 'right', active: boolean) => {
    const registry = gameRef.current?.registry;
    const enabled = active && !pausedRef.current;
    if (enabled) tactileTick();
    if (side === 'left') setLeftActive(enabled);
    else setRightActive(enabled);
    if (!registry) return;
    registry.set(side === 'left' ? SALTARIN_KEYS.left : SALTARIN_KEYS.right, enabled);
  };

  const setJump = (active: boolean) => {
    const registry = gameRef.current?.registry;
    const enabled = active && !pausedRef.current;
    if (enabled) tactileTick();
    setJumpActive(enabled);
    if (!registry) return;
    if (enabled) registry.set(SALTARIN_KEYS.jumpPressed, true);
    registry.set(SALTARIN_KEYS.jumpHeld, enabled);
  };

  const controlClass = (active: boolean) =>
    clsx(
      'pointer-events-auto flex size-14 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 backdrop-blur-md transition-all duration-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:size-16',
      active
        ? 'border-sky/80 bg-sky/25 text-sky shadow-[0_0_0_5px_rgba(34,211,238,0.16)]'
        : 'border-white/25 bg-[#0b1226]/65 text-white shadow-[0_10px_24px_-8px_rgba(0,0,0,0.9)] hover:border-sky/60',
    );

  const controls = (
    <>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          disabled={paused}
          aria-label="Mover a la izquierda"
          aria-keyshortcuts="ArrowLeft KeyA"
          title="Mover a la izquierda (A / ←)"
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventDefault();
            capturePointer(event);
            setMove('left', true);
          }}
          onPointerUp={() => setMove('left', false)}
          onPointerCancel={() => setMove('left', false)}
          onLostPointerCapture={() => setMove('left', false)}
          className={controlClass(leftActive)}
        >
          <ArrowLeft className="size-5" strokeWidth={2.8} aria-hidden />
          <span className="text-[9px] font-extrabold uppercase tracking-wide">Izq.</span>
        </button>
        <button
          type="button"
          disabled={paused}
          aria-label="Mover a la derecha"
          aria-keyshortcuts="ArrowRight KeyD"
          title="Mover a la derecha (D / →)"
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            event.preventDefault();
            capturePointer(event);
            setMove('right', true);
          }}
          onPointerUp={() => setMove('right', false)}
          onPointerCancel={() => setMove('right', false)}
          onLostPointerCapture={() => setMove('right', false)}
          className={controlClass(rightActive)}
        >
          <ArrowRight className="size-5" strokeWidth={2.8} aria-hidden />
          <span className="text-[9px] font-extrabold uppercase tracking-wide">Der.</span>
        </button>
      </div>

      <button
        type="button"
        disabled={paused}
        aria-label="Saltar"
        aria-keyshortcuts="Space ArrowUp"
        title="Saltar (Espacio / ↑)"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          event.preventDefault();
          capturePointer(event);
          setJump(true);
        }}
        onPointerUp={() => setJump(false)}
        onPointerCancel={() => setJump(false)}
        onLostPointerCapture={() => setJump(false)}
        onClick={(event) => {
          if (event.detail !== 0) return;
          setJump(true);
          if (jumpKeyTimeoutRef.current) window.clearTimeout(jumpKeyTimeoutRef.current);
          jumpKeyTimeoutRef.current = window.setTimeout(() => {
            jumpKeyTimeoutRef.current = null;
            setJump(false);
          }, 170);
        }}
        className={clsx(
          'pointer-events-auto flex size-16 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 border-sun/70 bg-gradient-to-br from-[#fde047] via-[#fbbf24] to-[#fb923c] text-[#3b1b05] shadow-[0_8px_0_0_#b45309,0_14px_26px_-10px_rgba(180,83,9,0.9)] transition-all duration-100 hover:brightness-105 active:translate-y-1 active:scale-95 active:shadow-[0_4px_0_0_#b45309] disabled:cursor-not-allowed disabled:opacity-40 sm:size-20',
          jumpActive && 'translate-y-1 scale-95 shadow-[0_4px_0_0_#b45309]',
        )}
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
            <span className="font-extrabold text-ink">salta</span> con Espacio, ↑ o el botón Saltar. Mantén pulsado para
            saltar más alto; las plataformas se atraviesan desde abajo. Cada estrella suma 100 puntos y cada metro de
            altura, 3.
          </p>
        </>
      )}
      <span className="sr-only">
        Saltarín Estelar listo. Muévete y salta para subir por las plataformas y recoger estrellas.
      </span>
    </div>
  );
}
