import type { AtlasDataset, Hop, Route } from '../types/atlas';

export interface FaultSummary {
  primaryName: string;
  extraCount: number;
  cableIds: string[];
}

export function getRouteRerouteDeltaMs(
  current: Route | null,
  baseline: Route | null,
): number {
  if (!current || !baseline) return 0;
  if (current.status !== 'ok' || baseline.status !== 'ok') return 0;
  const diff = current.oneWayMs - baseline.oneWayMs;
  if (diff >= 0.05) return diff;
  // Also detect path difference even if ms difference is tiny
  const samePath =
    current.cableIds.length === baseline.cableIds.length &&
    current.cableIds.every((id, idx) => id === baseline.cableIds[idx]);
  return samePath ? 0 : Math.max(0, diff);
}

export function isRouteRerouted(current: Route | null, baseline: Route | null): boolean {
  if (!current || !baseline) return false;
  if (current.status !== 'ok' || baseline.status !== 'ok') return false;
  if (current.cableIds.length !== baseline.cableIds.length) return true;
  return current.cableIds.some((id, idx) => id !== baseline.cableIds[idx]);
}

export function getFaultSummaryForRoute(
  dataset: AtlasDataset | null,
  baseline: Route | null,
  severedIds: ReadonlySet<string>,
): FaultSummary | null {
  if (!dataset || !baseline || severedIds.size === 0) return null;
  const affectedBaselineCables = baseline.cableIds.filter((id) => severedIds.has(id));
  if (affectedBaselineCables.length === 0) {
    // Still show severed summary if cables are cut globally and current route changed
    const firstId = severedIds.values().next().value;
    if (!firstId) return null;
    const firstCable = dataset.cableById.get(firstId);
    return {
      primaryName: firstCable?.name ?? firstId,
      extraCount: Math.max(0, severedIds.size - 1),
      cableIds: Array.from(severedIds),
    };
  }
  const primary = dataset.cableById.get(affectedBaselineCables[0]);
  return {
    primaryName: primary?.name ?? affectedBaselineCables[0],
    extraCount: Math.max(0, severedIds.size - 1),
    cableIds: affectedBaselineCables,
  };
}

export function getCableGlobalScale(
  dataset: AtlasDataset | null,
  cable: { id: string; kind: 'subsea' | 'terrestrial'; lengthKm: number },
): {
  percentile: number;
  rank: number;
  total: number;
  minKm: number;
  maxKm: number;
  sortedLengths: number[];
} {
  if (!dataset) {
    return { percentile: 50, rank: 1, total: 1, minKm: cable.lengthKm, maxKm: cable.lengthKm, sortedLengths: [cable.lengthKm] };
  }
  const peers = dataset.cables
    .filter((c) => c.kind === cable.kind)
    .map((c) => c.lengthKm)
    .sort((a, b) => a - b);

  const total = peers.length;
  if (total === 0) {
    return { percentile: 50, rank: 1, total: 1, minKm: cable.lengthKm, maxKm: cable.lengthKm, sortedLengths: [cable.lengthKm] };
  }
  let idx = peers.findIndex((len) => len >= cable.lengthKm);
  if (idx < 0) idx = total - 1;
  const rank = idx + 1;
  const percentile = Math.round((idx / Math.max(1, total - 1)) * 100);
  return {
    percentile,
    rank,
    total,
    minKm: peers[0],
    maxKm: peers[total - 1],
    sortedLengths: peers,
  };
}

export function getSameKindLengthDistribution(
  dataset: AtlasDataset | null,
  kind: 'subsea' | 'terrestrial',
  bins = 24,
): { counts: number[]; minKm: number; maxKm: number } {
  if (!dataset) return { counts: [], minKm: 0, maxKm: 0 };
  const lengths = dataset.cables
    .filter((c) => c.kind === kind)
    .map((c) => c.lengthKm);
  if (lengths.length < 3) return { counts: [], minKm: 0, maxKm: 0 };

  const minKm = Math.min(...lengths);
  const maxKm = Math.max(...lengths);
  const span = Math.max(1, maxKm - minKm);
  const counts = new Array<number>(bins).fill(0);

  for (const len of lengths) {
    const idx = Math.min(bins - 1, Math.floor(((len - minKm) / span) * bins));
    counts[idx]++;
  }
  return { counts, minKm, maxKm };
}

export function getHopForFraction(hops: Hop[], fraction: number): number {
  for (let i = 0; i < hops.length; i++) {
    if (fraction >= hops[i].startFraction && fraction <= hops[i].endFraction + 1e-6) {
      return i;
    }
  }
  return hops.length > 0 ? hops.length - 1 : -1;
}
