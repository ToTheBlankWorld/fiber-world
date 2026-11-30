export interface PulseFrame {
  active: boolean;
  progress: number; // 0..1 along route
  leg: 'outbound' | 'return';
  liveMs: number;
  effectiveKmS: number;
  percentC: number;
  activeHopIndex: number;
}

type Listener = (frame: PulseFrame) => void;

class PulseTelemetryBus {
  private listeners = new Set<Listener>();
  private lastFrame: PulseFrame = {
    active: false,
    progress: 0,
    leg: 'outbound',
    liveMs: 0,
    effectiveKmS: 0,
    percentC: 0,
    activeHopIndex: -1,
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.lastFrame);
    return () => {
      this.listeners.delete(fn);
    };
  }

  emit(frame: PulseFrame): void {
    this.lastFrame = frame;
    for (const fn of this.listeners) {
      fn(frame);
    }
  }

  getSnapshot(): PulseFrame {
    return this.lastFrame;
  }
}

export const pulseBus = new PulseTelemetryBus();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const CARD_OPEN_WAVE_STYLE = {
  anticipation: 0,
  travel: 2.35,
  easeX1: 0.24,
  easeY1: 0.74,
  easeX2: 0.36,
  easeY2: 1,
  rimFade: 2.4,
  hairlineFade: 2.5,
  particleLife: 2.1,
  amplitude: 40,
  lensWidth: 165,
  swell: 26,
  aberration: 0.95,
  blur: 18,
  rimWidth: 20,
  rimStrength: 1.0,
  rimPulse: 0.75,
  particleCount: 72,
} as const;
