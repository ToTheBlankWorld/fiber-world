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
