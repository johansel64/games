import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import Phaser from 'phaser';
import { ArrowUp, Feather } from 'lucide-react';
import { useSound } from '../../../contexts/SoundContext';
import type { InstantGameProps } from '../../instant';
import { RunnerScene } from './RunnerScene';

function tactileTick(): void {
  try {
    navigator.vibrate?.(8);
  } catch {
    // Algunos navegadores no permiten vibración; no es imprescindible.
  }
}

export function CarreraNube({ paused, fullscreen = false, restartToken, onProgress, onFinish }: InstantGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const pausedRef = useRef(paused);
  const callbacksRef = useRef({ onProgress, onFinish });
  const { play } = useSound();
  const playRef = useRef(play);
  const [glideActive, setGlideActive] = useState(false);

  callbacksRef.current = { onProgress, onFinish };
  playRef.current = play;

  useEffect(() => {
    pausedRef.current = paused;
    const game = gameRef.current;
    if (paused) setGlideActive(false);
    if (!game) return;
    game.registry.set('app-paused', paused);
    game.registry.set('glide-held', false);
    game.events.emit('app-pause', paused);
  }, [paused]);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    const frame = requestAnimationFrame(() => game.scale.refresh());
    return () => cancelAnimationFrame(frame);
  }, [fullscreen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Un contenedor hijo propio aísla el canvas de Phaser: en StrictMode el
    // efecto se monta y desmonta dos veces y el primer Game puede terminar su
    // arranque asíncrono después de destruirse. Al quitar el host completo no
    // quedan canvas duplicados ni motores huérfanos visibles.
    container.replaceChildren();
    const host = document.createElement('div');
    host.className = 'absolute inset-0';
    container.appendChild(host);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new RunnerScene({
      onProgress: (progress) => callbacksRef.current.onProgress(progress),
      onFinish: (result) => callbacksRef.current.onFinish(result),
      reducedMotion,
      onJump: () => playRef.current('move'),
      onStar: () => playRef.current('match'),
      onHit: () => playRef.current('lose'),
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: 960,
      height: 540,
      backgroundColor: '#08102d',
      banner: false,
      disableContextMenu: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 960,
        height: 540,
      },
      input: {
        activePointers: 2,
        touch: { capture: true },
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 1750 },
          debug: false,
        },
      },
      callbacks: {
        preBoot: (instance) => {
          instance.registry.set('app-paused', pausedRef.current);
          instance.registry.set('glide-held', false);
          instance.registry.set('jump-requested', false);
        },
        postBoot: (instance) => {
          instance.canvas.setAttribute(
            'aria-label',
            'Carrera Nube: salta con Espacio o la flecha arriba, planea con la flecha abajo y recoge estrellas.',
          );
          instance.canvas.style.touchAction = 'none';
        },
      },
      scene,
    });

    gameRef.current = game;
    return () => {
      gameRef.current = null;
      game.destroy(true);
      host.remove();
      container.replaceChildren();
    };
  }, [restartToken]);

  const requestJump = () => {
    if (pausedRef.current) return;
    tactileTick();
    gameRef.current?.registry.set('jump-requested', true);
  };

  const setGlide = (active: boolean) => {
    if (pausedRef.current) {
      setGlideActive(false);
      return;
    }
    if (active) tactileTick();
    setGlideActive(active);
    gameRef.current?.registry.set('glide-held', active);
  };

  return (
    <div className={clsx('w-full', fullscreen && 'flex h-full min-h-0 flex-col')}>
      <div
        className={clsx(
          'relative w-full overflow-hidden bg-[#08102d]',
          fullscreen ? 'min-h-0 flex-1 rounded-none' : 'aspect-video rounded-[22px]',
        )}
      >
        <div ref={containerRef} className="absolute inset-0 [&>canvas]:!block" />

        <div
          className={clsx(
            'pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-end gap-3 px-3',
            fullscreen ? 'px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6' : 'pb-3',
          )}
        >
          <button
            type="button"
            disabled={paused}
            aria-label="Mantener para planear"
            aria-keyshortcuts="ArrowDown Shift"
            title="Mantener para planear (↓ / Shift)"
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse' && event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setGlide(true);
            }}
            onPointerUp={() => setGlide(false)}
            onPointerCancel={() => setGlide(false)}
            onLostPointerCapture={() => setGlide(false)}
            onKeyDown={(event) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                setGlide(true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') setGlide(false);
            }}
            className={clsx(
              'pointer-events-auto flex size-14 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border-2 backdrop-blur-md transition-all duration-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:size-16',
              glideActive
                ? 'border-sky/80 bg-sky/25 text-sky shadow-[0_0_0_5px_rgba(34,211,238,0.16)]'
                : 'border-white/25 bg-[#0b1226]/65 text-white shadow-[0_10px_24px_-8px_rgba(0,0,0,0.9)]',
            )}
          >
            <Feather className="size-5" strokeWidth={2.4} aria-hidden />
            <span className="text-[9px] font-extrabold uppercase tracking-wide">Planear</span>
          </button>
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
        </div>
      </div>
      {!fullscreen && (
        <p className="mt-3 text-xs font-semibold leading-relaxed text-muted">
          <span className="font-extrabold text-ink">Salta</span> con Espacio, ↑ o el botón; pulsa dos veces para un
          salto extra. Mantén <span className="font-extrabold text-ink">Planear</span> con ↓, Shift o el botón para caer
          despacio.
        </p>
      )}
    </div>
  );
}
