import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { playSound, type SoundName } from '../lib/sound';

const SOUND_KEY = 'gamehub.sound';

interface SoundContextValue {
  enabled: boolean;
  toggle: () => void;
  play: (name: SoundName) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
    } catch {
      // Sin persistencia si el navegador la bloquea.
    }
  }, [enabled]);

  const toggle = useCallback(() => {
    setEnabled((current) => !current);
  }, []);

  const play = useCallback(
    (name: SoundName) => {
      if (enabled) playSound(name);
    },
    [enabled],
  );

  const value = useMemo(() => ({ enabled, toggle, play }), [enabled, toggle, play]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error('useSound debe usarse dentro de SoundProvider');
  return ctx;
}
