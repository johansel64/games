import { lazy } from 'react';
import type { InstantGameLoader } from './instant';

/**
 * Cada entrada es un import dinámico: el motor del juego (Phaser/Three) solo
 * se descarga cuando la persona abre ese juego concreto.
 */
export const INSTANT_GAME_COMPONENTS: Record<string, InstantGameLoader> = {
  'carrera-nube': lazy(() =>
    import('./arcade/carrera-nube/CarreraNube').then(({ CarreraNube }) => ({ default: CarreraNube })),
  ),
  'circuito-neon': lazy(() =>
    import('./three/circuito-neon/CircuitoNeon').then(({ CircuitoNeon }) => ({ default: CircuitoNeon })),
  ),
  'veintiuno-familiar': lazy(() =>
    import('./cards/veintiuno/Veintiuno').then(({ Veintiuno }) => ({ default: Veintiuno })),
  ),
  'memoria-galactica': lazy(() =>
    import('./arcade/memoria-galactica/MemoriaGalactica').then(({ MemoriaGalactica }) => ({
      default: MemoriaGalactica,
    })),
  ),
  'diana-cosmica': lazy(() =>
    import('./three/diana-cosmica/DianaCosmica').then(({ DianaCosmica }) => ({
      default: DianaCosmica,
    })),
  ),
  'saltarin-estelar': lazy(() =>
    import('./arcade/saltarin-estelar/SaltarinEstelar').then(({ SaltarinEstelar }) => ({
      default: SaltarinEstelar,
    })),
  ),
};

export function hasInstantGameComponent(slug: string): boolean {
  return slug in INSTANT_GAME_COMPONENTS;
}
