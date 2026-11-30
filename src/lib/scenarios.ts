import type { Cable, Scenario } from '../types/atlas';

function pointInRing(lon: number, lat: number, ring: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const val = (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
  if (Math.abs(val) < 1e-10) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  return (
    bx <= Math.max(ax, cx) + 1e-9 &&
    bx >= Math.min(ax, cx) - 1e-9 &&
    by <= Math.max(ay, cy) + 1e-9 &&
    by >= Math.min(ay, cy) - 1e-9
  );
}

function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): boolean {
  const o1 = orientation(a[0], a[1], b[0], b[1], c[0], c[1]);
  const o2 = orientation(a[0], a[1], b[0], b[1], d[0], d[1]);
  const o3 = orientation(c[0], c[1], d[0], d[1], a[0], a[1]);
  const o4 = orientation(c[0], c[1], d[0], d[1], b[0], b[1]);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a[0], a[1], c[0], c[1], b[0], b[1])) return true;
  if (o2 === 0 && onSegment(a[0], a[1], d[0], d[1], b[0], b[1])) return true;
  if (o3 === 0 && onSegment(c[0], c[1], a[0], a[1], d[0], d[1])) return true;
  if (o4 === 0 && onSegment(c[0], c[1], b[0], b[1], d[0], d[1])) return true;
  return false;
}

function segmentIntersectsPolygon(
  a: [number, number],
  b: [number, number],
  ring: ReadonlyArray<[number, number]>,
): boolean {
  // Ignore globe-wrapping jumps > 180 deg by splitting or checking both shifted representations
  if (Math.abs(b[0] - a[0]) > 180) {
    const bAdj: [number, number] = [b[0] > a[0] ? b[0] - 360 : b[0] + 360, b[1]];
    const aAdj: [number, number] = [a[0] > b[0] ? a[0] - 360 : a[0] + 360, a[1]];
    return segmentIntersectsPolygonSimple(a, bAdj, ring) || segmentIntersectsPolygonSimple(aAdj, b, ring);
  }
  return segmentIntersectsPolygonSimple(a, b, ring);
}

function segmentIntersectsPolygonSimple(
  a: [number, number],
  b: [number, number],
  ring: ReadonlyArray<[number, number]>,
): boolean {
  if (pointInRing(a[0], a[1], ring) || pointInRing(b[0], b[1], ring)) return true;
  const midLon = (a[0] + b[0]) * 0.5;
  const midLat = (a[1] + b[1]) * 0.5;
  if (pointInRing(midLon, midLat, ring)) return true;

  for (let i = 0; i < ring.length; i++) {
    const c = ring[i];
    const d = ring[(i + 1) % ring.length];
    if (segmentsIntersect(a, b, c, d)) return true;
  }
  return false;
}

export function cableIntersectsScenario(cable: Cable, scenario: Scenario): boolean {
  const rings = scenario.corridors && scenario.corridors.length > 0 ? scenario.corridors : [scenario.corridor];
  for (const poly of cable.polylines) {
    if (poly.length === 0) continue;
    for (const ring of rings) {
      if (poly.length === 1) {
        if (pointInRing(poly[0][0], poly[0][1], ring)) return true;
        continue;
      }
      for (let i = 1; i < poly.length; i++) {
        if (segmentIntersectsPolygon(poly[i - 1], poly[i], ring)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function computeScenarioCableMap(
  cables: ReadonlyArray<Cable>,
  scenarios: ReadonlyArray<Scenario>,
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const scenario of scenarios) {
    const matched = new Set<string>();
    for (const cable of cables) {
      if (cableIntersectsScenario(cable, scenario)) {
        matched.add(cable.id);
      }
    }
    map.set(scenario.id, matched);
  }
  return map;
}
