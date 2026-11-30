import type { AtlasDataset, Cable, Graph, Hub, Scenario } from '../types/atlas';
import { computeScenarioCableMap } from './scenarios';

let cachedDataset: AtlasDataset | null = null;
let cachedCoastlines: number[][] = [];
let cachedLandPolys: number[][] = [];

export function getCachedCoastlines(): number[][] {
  return cachedCoastlines;
}

export function setCachedCoastlines(lines: number[][]): void {
  cachedCoastlines = lines;
}

export function getCachedLandPolys(): number[][] {
  return cachedLandPolys;
}

export function setCachedLandPolys(polys: number[][]): void {
  cachedLandPolys = polys;
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadAtlasDataset(signal: AbortSignal): Promise<AtlasDataset> {
  if (cachedDataset) return cachedDataset;

  const [rawHubs, rawCables, rawGraph, rawScenarios] = await Promise.all([
    fetchJson<Hub[]>('/data/hubs.json', signal),
    fetchJson<Cable[]>('/data/cables.json', signal),
    fetchJson<Graph>('/data/graph.json', signal),
    fetchJson<Scenario[]>('/data/scenarios.json', signal),
  ]);

  if (!Array.isArray(rawHubs) || rawHubs.length === 0) {
    throw new Error('Invalid hubs dataset');
  }
  if (!Array.isArray(rawCables) || !rawGraph || !Array.isArray(rawGraph.nodes) || !Array.isArray(rawGraph.edges)) {
    throw new Error('Invalid backbone graph dataset');
  }

  const hubById = new Map<string, Hub>();
  const hubs: Hub[] = [];
  for (const h of rawHubs) {
    if (!h?.id || !h?.code || !Number.isFinite(h.lat) || !Number.isFinite(h.lon)) {
      console.warn('Skipping invalid hub entry', h);
      continue;
    }
    if (!hubById.has(h.id)) {
      hubById.set(h.id, h);
      hubs.push(h);
    }
  }

  const cableById = new Map<string, Cable>();
  const cables: Cable[] = [];
  for (const c of rawCables) {
    if (!c?.id || !c?.name || !Array.isArray(c.polylines)) {
      console.warn('Skipping malformed cable entry', c);
      continue;
    }
    const validPolys = c.polylines.filter((p) => Array.isArray(p) && p.length >= 2);
    if (validPolys.length === 0) continue;
    if (cableById.has(c.id)) {
      console.warn(`Duplicate cable id skipped: ${c.id}`);
      continue;
    }
    const cleanCable: Cable = { ...c, polylines: validPolys };
    cableById.set(cleanCable.id, cleanCable);
    cables.push(cleanCable);
  }

  const hubNodeMap = new Map<string, number>();
  const endpointById = new Map<string, Hub>(hubById);
  const endpointNodeMap = new Map<string, number>();
  const stations: Hub[] = [];
  const nodeIds = new Set<number>();

  for (const n of rawGraph.nodes) {
    nodeIds.add(n.id);
    if (n.kind === 'hub' && n.cityId && hubById.has(n.cityId)) {
      hubNodeMap.set(n.cityId, n.id);
      endpointNodeMap.set(n.cityId, n.id);
    } else if (n.kind === 'station' && n.stationId) {
      const stHub: Hub = {
        id: n.stationId,
        code: n.countryCode ?? 'ST',
        name: n.label ?? 'Station',
        country: n.country ?? '',
        ixp: '',
        ixpNets: 0,
        lat: n.lat,
        lon: n.lon,
      };
      stations.push(stHub);
      endpointById.set(stHub.id, stHub);
      endpointNodeMap.set(stHub.id, n.id);
    }
  }

  const validEdges = rawGraph.edges.filter((e) => nodeIds.has(e.u) && nodeIds.has(e.v));
  const graph: Graph = { nodes: rawGraph.nodes, edges: validEdges };

  const scenarios = Array.isArray(rawScenarios) ? rawScenarios : [];
  const scenarioCableMap = computeScenarioCableMap(cables, scenarios);

  cachedDataset = {
    hubs,
    stations,
    cables,
    graph,
    scenarios,
    scenarioCableMap,
    cableById,
    hubById,
    endpointById,
    hubNodeMap,
    endpointNodeMap,
  };
  return cachedDataset;
}
