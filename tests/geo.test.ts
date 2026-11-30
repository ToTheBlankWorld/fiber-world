import { describe, expect, it } from 'vitest';
import { formatInt, formatMs, formatPercent } from '../src/lib/format';
import {
  densifyGreatCirclePolyline,
  haversineKm,
  unwrapPolylineLongitudes,
} from '../src/lib/geo';

describe('geo and formatting utilities', () => {
  it('computes accurate haversine distance for known city pairs', () => {
    const lonNyc = haversineKm(-0.128, 51.507, -74.006, 40.713);
    expect(lonNyc).toBeGreaterThan(5500);
    expect(lonNyc).toBeLessThan(5650);

    const lonTyo = haversineKm(-0.128, 51.507, 139.65, 35.676);
    expect(lonTyo).toBeGreaterThan(9500);
    expect(lonTyo).toBeLessThan(9650);
  });

  it('unwraps and densifies dateline-crossing polylines without spanning 0 deg longitude', () => {
    const raw: [number, number][] = [
      [172, 35],
      [-174, 38],
    ];
    const unwrapped = unwrapPolylineLongitudes(raw);
    expect(unwrapped[1][0]).toBeCloseTo(186, 5);

    const dense = densifyGreatCirclePolyline(unwrapped, 1.5);
    expect(dense.length).toBeGreaterThan(5);
    for (const [lon] of dense) {
      expect(Math.abs(lon)).toBeGreaterThan(165);
    }
  });

  it('formats integers, latencies, and percentages cleanly', () => {
    expect(formatInt(19893)).toBe('19,893');
    expect(formatInt(1286)).toBe('1,286');
    expect(formatMs(206.64)).toBe('206.6');
    expect(formatPercent(35.02)).toBe('35.0%');
  });
});
