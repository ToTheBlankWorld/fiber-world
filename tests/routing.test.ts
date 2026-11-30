import { describe, expect, it } from 'vitest';
import { RoutingEngine } from '../src/lib/routing';
import type { AtlasDataset, Cable, Graph, Hub } from '../src/types/atlas';

function createFixtureDataset(): AtlasDataset {
  const hubs: Hub[] = [
    { id: 'a', code: 'AAA', name: 'Alpha', country: 'Test', ixp: 'IX-A', ixpNets: 100, lat: 0, lon: 0 },
    { id: 'b', code: 'BBB', name: 'Beta', country: 'Test', ixp: 'IX-B', ixpNets: 100, lat: 0, lon: 10 },
    { id: 'c', code: 'CCC', name: 'Gamma', country: 'Test', ixp: 'IX-C', ixpNets: 100, lat: 10, lon: 5 },
  ];

  const cables: Cable[] = [
    { id: 'c1', name: 'Direct Express', kind: 'subsea', lengthKm: 1100, polylines: [[[0, 0], [10, 0]]] },
    { id: 'c2', name: 'North Arc 1', kind: 'subsea', lengthKm: 800, polylines: [[[0, 0], [5, 10]]] },
    { id: 'c3', name: 'North Arc 2', kind: 'terrestrial', lengthKm: 800, polylines: [[[5, 10], [10, 0]]] },
  ];

  const graph: Graph = {
    nodes: [
      { id: 0, lat: 0, lon: 0, kind: 'hub', cityId: 'a' },
      { id: 1, lat: 0, lon: 10, kind: 'hub', cityId: 'b' },
      { id: 2, lat: 10, lon: 5, kind: 'hub', cityId: 'c' },
      { id: 3, lat: 0, lon: 5, kind: 'station' },
    ],
    edges: [
      // Direct path: 0 -> 3 -> 1 (total 6.0 ms, 1100 km, grouped as 1 hop)
      { u: 0, v: 3, cableId: 'c1', polyIndex: 0, distKm: 550, latencyMs: 3.0, kind: 'subsea' },
      { u: 3, v: 1, cableId: 'c1', polyIndex: 0, distKm: 550, latencyMs: 3.0, kind: 'subsea' },
      // Alternate path: 0 -> 2 -> 1 (total 10.0 ms, 1600 km, 2 hops)
      { u: 0, v: 2, cableId: 'c2', polyIndex: 0, distKm: 800, latencyMs: 5.0, kind: 'subsea' },
      { u: 2, v: 1, cableId: 'c3', polyIndex: 0, distKm: 800, latencyMs: 5.0, kind: 'terrestrial' },
    ],
  };

  return {
    hubs,
    cables,
    graph,
    scenarios: [],
    scenarioCableMap: new Map(),
    cableById: new Map(cables.map((c) => [c.id, c])),
    hubById: new Map(hubs.map((h) => [h.id, h])),
    hubNodeMap: new Map([['a', 0], ['b', 1], ['c', 2]]),
  };
}

describe('RoutingEngine', () => {
  it('computes shortest path, hop grouping, and route metrics', () => {
    const engine = new RoutingEngine(createFixtureDataset());
    const route = engine.computeRoute('a', 'b', new Set());

    expect(route.status).toBe('ok');
    expect(route.oneWayMs).toBeCloseTo(6.0, 5);
    expect(route.rttMs).toBeCloseTo(12.0, 5);
    expect(route.totalKm).toBeCloseTo(1100, 5);
    expect(route.hops).toHaveLength(1);
    expect(route.hops[0].cableName).toBe('Direct Express');
    expect(route.hops[0].cumulativeMs).toBeCloseTo(6.0, 5);
  });

  it('reroutes around severed edges and enters isolated state when disconnected', () => {
    const engine = new RoutingEngine(createFixtureDataset());
    const rerouted = engine.computeRoute('a', 'b', new Set(['c1']));

    expect(rerouted.status).toBe('ok');
    expect(rerouted.oneWayMs).toBeCloseTo(10.0, 5);
    expect(rerouted.rttMs).toBeCloseTo(20.0, 5);
    expect(rerouted.hops).toHaveLength(2);
    expect(rerouted.hops[0].cableName).toBe('North Arc 1');
    expect(rerouted.hops[1].cableName).toBe('North Arc 2');

    const isolated = engine.computeRoute('a', 'b', new Set(['c1', 'c2']));
    expect(isolated.status).toBe('isolated');
    expect(isolated.hops).toHaveLength(0);
  });
});
