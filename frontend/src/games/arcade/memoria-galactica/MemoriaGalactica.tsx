import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import Phaser from 'phaser';
import { useSound } from '../../../contexts/SoundContext';
import type { InstantGameProps } from '../../instant';
import { MemoriaGalacticaScene } from './MemoriaGalacticaScene';

export function MemoriaGalactica({ paused, fullscreen = false, restartToken, onProgress, onFinish }: InstantGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const pausedRef = useRef(paused);
  const callbacksRef = useRef({ onProgress, onFinish });
  const { play } = useSound();
  const playRef = useRef(play);

  callbacksRef.current = { onProgress, onFinish };
  playRef.current = play;

  useEffect(() => {
    pausedRef.current = paused;
    const game = gameRef.current;
    if (!game) return;
    game.registry.set('app-paused', paused);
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
    container.replaceChildren();
    const host = document.createElement('div');
    host.className = 'absolute inset-0';
    container.appendChild(host);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scene = new MemoriaGalacticaScene({
      onProgress: (progress) => callbacksRef.current.onProgress(progress),
      onFinish: (result) => callbacksRef.current.onFinish(result),
      onFlip: () => playRef.current('click'),
      onMatch: () => playRef.current('match'),
      onMiss: () => playRef.current('move'),
      onWin: () => playRef.current('win'),
      onLose: () => playRef.current('lose'),
      reducedMotion,
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: 960,
      height: 600,
      backgroundColor: '#050716',
      banner: false,
      disableContextMenu: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 960,
        height: 600,
      },
      input: {
        activePointers: 2,
        touch: { capture: true },
      },
      callbacks: {
        preBoot: (instance) => {
          instance.registry.set('app-paused', pausedRef.current);
        },
        postBoot: (instance) => {
          instance.canvas.setAttribute(
            'aria-label',
            'Memoria Galáctica: toca dos cartas para encontrar las ocho parejas espaciales antes de que termine el tiempo.',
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

  return (
    <div className={clsx('w-full', fullscreen && 'flex h-full min-h-0 flex-col')}>
      <div
        className={clsx(
          'relative w-full overflow-hidden bg-[#050716]',
          fullscreen ? 'min-h-0 flex-1 rounded-none' : 'aspect-[16/10] rounded-[22px]',
        )}
      >
        <div ref={containerRef} className="absolute inset-0 [&>canvas]:!block" />
      </div>
      {!fullscreen && (
        <p className="mt-3 text-xs font-semibold leading-relaxed text-muted">
          Toca dos cartas para descubrir una pareja. Encuentra las <span className="font-extrabold text-ink">8 parejas</span>{' '}
          espaciales antes de que se agoten los 60 segundos; cada fallo resta puntos y el tiempo restante suma bonus.
        </p>
      )}
    </div>
  );
}
