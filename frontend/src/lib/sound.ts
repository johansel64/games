export type SoundName = 'click' | 'move' | 'match' | 'win' | 'lose' | 'reaction' | 'start' | 'turn';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => undefined);
    }
    return audioCtx;
  } catch {
    return null;
  }
}

interface Tone {
  freq: number;
  at: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
}

const SOUNDS: Record<SoundName, Tone[]> = {
  click: [{ freq: 540, at: 0, duration: 0.06, type: 'sine', gain: 0.05 }],
  move: [
    { freq: 430, at: 0, duration: 0.09, type: 'triangle', gain: 0.07, slideTo: 580 },
  ],
  match: [
    { freq: 660, at: 0, duration: 0.11, type: 'sine', gain: 0.08 },
    { freq: 880, at: 0.09, duration: 0.14, type: 'sine', gain: 0.08 },
  ],
  win: [
    { freq: 523.25, at: 0, duration: 0.14, type: 'triangle', gain: 0.09 },
    { freq: 659.25, at: 0.12, duration: 0.14, type: 'triangle', gain: 0.09 },
    { freq: 783.99, at: 0.24, duration: 0.14, type: 'triangle', gain: 0.09 },
    { freq: 1046.5, at: 0.36, duration: 0.28, type: 'triangle', gain: 0.1 },
  ],
  lose: [
    { freq: 392, at: 0, duration: 0.16, type: 'sine', gain: 0.06 },
    { freq: 329.63, at: 0.15, duration: 0.24, type: 'sine', gain: 0.06 },
  ],
  reaction: [
    { freq: 720, at: 0, duration: 0.08, type: 'sine', gain: 0.055, slideTo: 980 },
  ],
  start: [
    { freq: 440, at: 0, duration: 0.1, type: 'triangle', gain: 0.07 },
    { freq: 660, at: 0.09, duration: 0.14, type: 'triangle', gain: 0.08 },
  ],
  turn: [
    { freq: 620, at: 0, duration: 0.08, type: 'sine', gain: 0.055 },
    { freq: 820, at: 0.08, duration: 0.1, type: 'sine', gain: 0.055 },
  ],
};

export function playSound(name: SoundName): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    for (const tone of SOUNDS[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type ?? 'sine';
      osc.frequency.setValueAtTime(tone.freq, now + tone.at);
      if (tone.slideTo) {
        osc.frequency.exponentialRampToValueAtTime(tone.slideTo, now + tone.at + tone.duration);
      }
      const peak = tone.gain ?? 0.06;
      gain.gain.setValueAtTime(0.0001, now + tone.at);
      gain.gain.exponentialRampToValueAtTime(peak, now + tone.at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.at + tone.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + tone.at);
      osc.stop(now + tone.at + tone.duration + 0.03);
    }
  } catch {
    // El sonido es opcional: si el navegador lo bloquea, no afecta al juego.
  }
}
