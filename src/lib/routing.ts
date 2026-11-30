import type {
  AtlasDataset,
  Cable,
  GraphEdge,
  Hop,
  Hub,
  NetworkStats,
  Route,
  RouteSegmentSpeed,
} from '../types/atlas';
import { SPEED_OF_LIGHT_KM_S } from './constants';
import { buildAdjacency, type AdjacencyList } from './graph';

interface HeapItem {
  nodeId: number;
  cost: number;
  edges: number;
  dist: number;
}

class MinHeap {
  private items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapItem): void {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): HeapItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private isLess(a: HeapItem, b: HeapItem): boolean {
    if (Math.abs(a.cost - b.cost) > 1e-9) return a.cost < b.cost;
    if (a.edges !== b.edges) return a.edges < b.edges;
    return a.dist < b.dist;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.isLess(this.items[idx], this.items[parent])) {
        const tmp = this.items[idx];
        this.items[idx] = this.items[parent];
        this.items[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(idx: number): void {
    const n = this.items.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = left + 1;
      if (left < n && this.isLess(this.items[left], this.items[smallest])) smallest = left;
      if (right < n && this.isLess(this.items[right], this.items[smallest])) smallest = right;
      if (smallest === idx) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[smallest];
      this.items[smallest] = tmp;
      idx = smallest;
    }
  }
}

export class RoutingEngine {
  private dataset: AtlasDataset;
  private graphIndex: AdjacencyList;
  private cache = new Map<string, Route>();

  constructor(dataset: AtlasDataset) {
    this.dataset = dataset;
    this.graphIndex = buildAdjacency(dataset.graph);
  }

  clearCache(): void {
    this.cache.clear();
  }

  computeRoute(fromHubId: string, toHubId: string, severedCableIds: ReadonlySet<string>): Route {
    const endpointMap = this.dataset.endpointById ?? this.dataset.hubById;
    const fromHub = endpointMap.get(fromHubId) ?? this.dataset.hubs[0];
    const toHub = endpointMap.get(toHubId) ?? this.dataset.hubs[1];
    const severedKey = severedCableIds.size === 0 ? '' : Array.from(severedCableIds).sort().join(',');
    const cacheKey = `${fromHub.id}|${toHub.id}|${severedKey}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const route = this.runDijkstra(fromHub, toHub, severedCableIds);
    if (this.cache.size > 200) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) this.cache.delete(firstKey);
    }
    this.cache.set(cacheKey, route);
    return route;
  }

  computeReachableHubs(fromHubId: string, severedCableIds: ReadonlySet<string>): Set<string> {
    const nodeMap = this.dataset.endpointNodeMap ?? this.dataset.hubNodeMap;
    const startNode = nodeMap.get(fromHubId);
    const reachable = new Set<string>();
    if (startNode === undefined) return reachable;

    const visited = new Set<number>([startNode]);
    const queue: number[] = [startNode];
    let head = 0;

    while (head < queue.length) {
      const u = queue[head++];
      const node = this.graphIndex.nodesById.get(u);
      if (node?.kind === 'hub' && node.cityId) {
        reachable.add(node.cityId);
      }
      const edges = this.graphIndex.adj.get(u);
      if (!edges) continue;
      for (const edge of edges) {
        if (edge.kind !== 'metro' && severedCableIds.has(edge.cableId)) continue;
        if (!visited.has(edge.v)) {
          visited.add(edge.v);
          queue.push(edge.v);
        }
      }
    }
    return reachable;
  }

  computeStats(originHubId: string, severedCableIds: ReadonlySet<string>): NetworkStats {
    let totalSubsea = 0;
    let totalTerrestrial = 0;
    let severedSubsea = 0;
    let severedTerrestrial = 0;

    for (const cable of this.dataset.cables) {
      if (cable.kind === 'subsea') {
        totalSubsea++;
        if (severedCableIds.has(cable.id)) severedSubsea++;
      } else {
        totalTerrestrial++;
        if (severedCableIds.has(cable.id)) severedTerrestrial++;
      }
    }

    const totalStations = this.graphIndex.stationAdjacentCables.size;
    let severedStations = 0;
    if (severedCableIds.size > 0) {
      for (const cablesAtStation of this.graphIndex.stationAdjacentCables.values()) {
        if (cablesAtStation.size === 0) continue;
        let allSevered = true;
        for (const cid of cablesAtStation) {
          if (!severedCableIds.has(cid)) {
            allSevered = false;
            break;
          }
        }
        if (allSevered) severedStations++;
      }
    }

    let isolatedIxps = 0;
    if (severedCableIds.size > 0) {
      const reachable = this.computeReachableHubs(originHubId, severedCableIds);
      for (const hub of this.dataset.hubs) {
        if (!reachable.has(hub.id)) isolatedIxps++;
      }
    }

    return {
      totalStations,
      totalSubsea,
      totalIxps: this.dataset.hubs.length,
      totalTerrestrial,
      severedStations,
      severedSubsea,
      isolatedIxps,
      severedTerrestrial,
    };
  }

  private runDijkstra(fromHub: Hub, toHub: Hub, severedCableIds: ReadonlySet<string>): Route {
    const nodeMap = this.dataset.endpointNodeMap ?? this.dataset.hubNodeMap;
    const startNode = nodeMap.get(fromHub.id);
    const endNode = nodeMap.get(toHub.id);

    if (startNode === undefined || endNode === undefined || startNode === endNode) {
      return this.makeIsolatedRoute(fromHub, toHub, severedCableIds.size > 0 ? 'severed' : 'no-link');
    }

    const bestCost = new Map<number, number>([[startNode, 0]]);
    const bestEdges = new Map<number, number>([[startNode, 0]]);
    const bestDist = new Map<number, number>([[startNode, 0]]);
    const prevEdge = new Map<number, GraphEdge>();
    const settled = new Set<number>();

    const heap = new MinHeap();
    heap.push({ nodeId: startNode, cost: 0, edges: 0, dist: 0 });

    let found = false;
    while (heap.size > 0) {
      const curr = heap.pop()!;
      if (settled.has(curr.nodeId)) continue;
      settled.add(curr.nodeId);

      if (curr.nodeId === endNode) {
        found = true;
        break;
      }

      const edges = this.graphIndex.adj.get(curr.nodeId);
      if (!edges) continue;

      for (const edge of edges) {
        if (edge.kind !== 'metro' && severedCableIds.has(edge.cableId)) continue;
        if (settled.has(edge.v)) continue;

        const nextCost = curr.cost + edge.latencyMs;
        const nextEdges = curr.edges + 1;
        const nextDist = curr.dist + edge.distKm;

        const prevC = bestCost.get(edge.v);
        const prevE = bestEdges.get(edge.v) ?? Infinity;
        const prevD = bestDist.get(edge.v) ?? Infinity;

        const better =
          prevC === undefined ||
          nextCost < prevC - 1e-9 ||
          (Math.abs(nextCost - prevC) <= 1e-9 &&
            (nextEdges < prevE || (nextEdges === prevE && nextDist < prevD)));

        if (better) {
          bestCost.set(edge.v, nextCost);
          bestEdges.set(edge.v, nextEdges);
          bestDist.set(edge.v, nextDist);
          prevEdge.set(edge.v, edge);
          heap.push({ nodeId: edge.v, cost: nextCost, edges: nextEdges, dist: nextDist });
        }
      }
    }

    if (!found) {
      return this.makeIsolatedRoute(fromHub, toHub, severedCableIds.size > 0 ? 'severed' : 'no-link');
    }

    // Reconstruct path
    const edgePath: GraphEdge[] = [];
    let cursor = endNode;
    while (cursor !== startNode) {
      const e = prevEdge.get(cursor);
      if (!e) break;
      edgePath.push(e);
      cursor = e.u;
    }
    edgePath.reverse();

    return this.buildRouteFromEdges(fromHub, toHub, edgePath);
  }

  private buildRouteFromEdges(fromHub: Hub, toHub: Hub, edgePath: GraphEdge[]): Route {
    let totalKm = 0;
    let oneWayMs = 0;
    for (const e of edgePath) {
      totalKm += e.distKm;
      oneWayMs += e.latencyMs;
    }
    const rttMs = oneWayMs * 2;
    const effectiveVelocityKmS = oneWayMs > 0 ? totalKm / (oneWayMs / 1000) : 0;
    const percentC = (effectiveVelocityKmS / SPEED_OF_LIGHT_KM_S) * 100;

    // Group consecutive edges by cableId (keeping metro/junction segments grouped as "Metro Backhaul")
    const hops: Hop[] = [];
    const cableIdsSet = new Set<string>();
    let cumulativeMs = 0;
    let cumulativeKm = 0;

    for (let i = 0; i < edgePath.length; ) {
      const first = edgePath[i];
      const isMetro = first.kind === 'metro';
      const groupKey = isMetro ? '__metro__' : first.cableId;
      let groupMs = 0;
      let groupKm = 0;
      const startKm = cumulativeKm;

      while (i < edgePath.length) {
        const cur = edgePath[i];
        const curKey = cur.kind === 'metro' ? '__metro__' : cur.cableId;
        if (curKey !== groupKey) break;
        groupMs += cur.latencyMs;
        groupKm += cur.distKm;
        i++;
      }

      cumulativeMs += groupMs;
      cumulativeKm += groupKm;
      const cable: Cable | undefined = isMetro ? undefined : this.dataset.cableById.get(first.cableId);
      if (!isMetro) cableIdsSet.add(first.cableId);

      hops.push({
        cableId: isMetro ? `metro-${hops.length}` : first.cableId,
        cableName: isMetro ? 'Metro Backhaul' : (cable?.name ?? first.cableId),
        kind: isMetro ? 'metro' : (cable?.kind ?? first.kind),
        ms: groupMs,
        cumulativeMs,
        distKm: groupKm,
        canSever: !isMetro && Boolean(cable),
        startFraction: totalKm > 0 ? startKm / totalKm : 0,
        endFraction: totalKm > 0 ? cumulativeKm / totalKm : 1,
      });
    }

    // Build sampledRoute [lon, lat][] and per-segment speed curve
    const sampledRoute: [number, number][] = [];
    const segmentSpeeds: RouteSegmentSpeed[] = [];
    let runningKm = 0;

    if (edgePath.length > 0) {
      const startN = this.graphIndex.nodesById.get(edgePath[0].u);
      if (startN) sampledRoute.push([startN.lon, startN.lat]);
    }

    for (const e of edgePath) {
      const vNode = this.graphIndex.nodesById.get(e.v);
      const midKm = runningKm + e.distKm * 0.5;
      runningKm += e.distKm;
      const segSpeed = e.latencyMs > 0 ? e.distKm / (e.latencyMs / 1000) : 0;
      segmentSpeeds.push({
        fraction: totalKm > 0 ? midKm / totalKm : 0,
        effectiveKmS: Math.min(205000, Math.max(15000, segSpeed)),
      });

      if (vNode) {
        const last = sampledRoute[sampledRoute.length - 1];
        if (!last || Math.abs(last[0] - vNode.lon) > 1e-5 || Math.abs(last[1] - vNode.lat) > 1e-5) {
          sampledRoute.push([vNode.lon, vNode.lat]);
        }
      }
    }

    return {
      status: 'ok',
      fromHub,
      toHub,
      oneWayMs,
      rttMs,
      totalKm,
      effectiveVelocityKmS,
      percentC,
      hops,
      cableIds: Array.from(cableIdsSet),
      sampledRoute,
      segmentSpeeds,
    };
  }

  private makeIsolatedRoute(fromHub: Hub, toHub: Hub, reason: 'severed' | 'no-link'): Route {
    return {
      status: 'isolated',
      fromHub,
      toHub,
      oneWayMs: 0,
      rttMs: 0,
      totalKm: 0,
      effectiveVelocityKmS: 0,
      percentC: 0,
      hops: [],
      cableIds: [],
      sampledRoute: [],
      segmentSpeeds: [],
      reason,
    };
  }
}
