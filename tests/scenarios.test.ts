import { describe, expect, it } from 'vitest';
import { cableIntersectsScenario, computeScenarioCableMap } from '../src/lib/scenarios';
import type { Cable, Scenario } from '../src/types/atlas';

describe('Outage scenario corridor intersection', () => {
  const redSea: Scenario = {
    id: 'red-sea',
    label: 'Red Sea Cut',
    description: 'Severs Suez and Red Sea',
    corridor: [[32, 30], [44, 30], [44, 12], [32, 12]],
  };

  const transpacific: Scenario = {
    id: 'transpacific',
    label: 'Transpacific Cut',
    description: 'Antimeridian split',
    corridor: [[140, 55], [180, 55], [180, 20], [140, 20]],
    corridors: [
      [[140, 55], [180, 55], [180, 20], [140, 20]],
      [[-180, 55], [-130, 55], [-130, 20], [-180, 20]],
    ],
  };

  it('matches cables crossing the Red Sea corridor and excludes Atlantic cables', () => {
    const seamewe: Cable = {
      id: 'smw5',
      name: 'SeaMeWe-5',
      kind: 'subsea',
      lengthKm: 20000,
      polylines: [[[5.37, 43.3], [32.5, 29.9], [43.3, 12.6], [72.88, 19.08]]],
    };
    const atlantic: Cable = {
      id: 'atl',
      name: 'Atlantic Express',
      kind: 'subsea',
      lengthKm: 6000,
      polylines: [[[-74, 40.7], [-40, 45], [-0.13, 51.5]]],
    };

    expect(cableIntersectsScenario(seamewe, redSea)).toBe(true);
    expect(cableIntersectsScenario(atlantic, redSea)).toBe(false);

    const map = computeScenarioCableMap([seamewe, atlantic], [redSea]);
    expect(map.get('red-sea')?.has('smw5')).toBe(true);
    expect(map.get('red-sea')?.has('atl')).toBe(false);
  });

  it('handles split antimeridian corridors for Transpacific Cut', () => {
    const juno: Cable = {
      id: 'juno',
      name: 'JUNO',
      kind: 'subsea',
      lengthKm: 9500,
      polylines: [[[139.65, 35.68], [175, 40], [-165, 41], [-118.24, 34.05]]],
    };
    expect(cableIntersectsScenario(juno, transpacific)).toBe(true);
  });
});
