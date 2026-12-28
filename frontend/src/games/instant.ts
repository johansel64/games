import type { ComponentType, LazyExoticComponent } from 'react';
import type { LocalProfile } from '../lib/profile';

export interface InstantGameResult {
  score: number;
  metricLabel?: string;
  title?: string;
  details?: Record<string, number | string>;
}

export interface InstantGameProgress {
  score: number;
  detail?: string;
}

/**
 * Contrato común de los juegos instantáneos. El anfitrión (InstantGamePage)
 * gestiona pausa, reinicio, puntuaciones y resultados; el módulo solo dibuja
 * su escena y llama a estos callbacks.
 */
export interface InstantGameProps {
  profile: LocalProfile;
  paused: boolean;
  fullscreen?: boolean;
  restartToken: number;
  onProgress: (progress: InstantGameProgress) => void;
  onFinish: (result: InstantGameResult) => void;
}

export type InstantGameComponent = ComponentType<InstantGameProps>;

export type InstantGameLoader = LazyExoticComponent<InstantGameComponent>;
