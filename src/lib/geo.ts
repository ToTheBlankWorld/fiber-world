import * as THREE from 'three';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const phi1 = lat1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD;
  const dPhi = (lat2 - lat1) * DEG2RAD;
  const dLambda = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dPhi * 0.5) * Math.sin(dPhi * 0.5) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda * 0.5) * Math.sin(dLambda * 0.5);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Convert [lon, lat] degrees to 3D Cartesian coordinates matching Three.js SphereGeometry UV mapping:
 * u = (lon + 180) / 360 -> phi = (lon + 180) * DEG2RAD
 * SphereGeometry: x = -r * cos(phi) * sin(theta), y = r * cos(theta), z = r * sin(phi) * sin(theta)
 * where theta = (90 - lat) * DEG2RAD.
 */
export function lonLatToVec3(lon: number, lat: number, radius = 1, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (lon + 180) * DEG2RAD;
  const theta = (90 - lat) * DEG2RAD;
  const sinTheta = Math.sin(theta);
  out.set(
    -radius * Math.cos(phi) * sinTheta,
    radius * Math.cos(theta),
    radius * Math.sin(phi) * sinTheta,
  );
  return out;
}

export function vec3ToLonLat(v: THREE.Vector3): [number, number] {
  const r = v.length();
  if (r === 0) return [0, 0];
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, v.y / r))) * RAD2DEG;
  // atan2(z, -x) yields phi in (-pi, pi]
  let phi = Math.atan2(v.z, -v.x) * RAD2DEG;
  if (phi < 0) phi += 360;
  let lon = phi - 180;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return [lon, lat];
}

/**
 * Unwrap consecutive longitudes so dateline crossings take the shortest longitudinal step.
 */
export function unwrapPolylineLongitudes(points: ReadonlyArray<[number, number]>): [number, number][] {
  if (points.length === 0) return [];
  const out: [number, number][] = [[points[0][0], points[0][1]]];
  for (let i = 1; i < points.length; i++) {
    const prevLon = out[i - 1][0];
    let lon = points[i][0];
    while (lon - prevLon > 180) lon -= 360;
    while (lon - prevLon < -180) lon += 360;
    out.push([lon, points[i][1]]);
  }
  return out;
}

/**
 * Densify a [lon, lat] polyline along great-circle arcs so segments hug the sphere smoothly
 * and handle dateline crossings cleanly without wrapping across the globe.
 */
export function densifyGreatCirclePolyline(
  points: ReadonlyArray<[number, number]>,
  maxStepDeg = 0.75,
): [number, number][] {
  if (points.length < 2) return points.map(([lon, lat]) => [lon, lat]);
  const aVec = new THREE.Vector3();
  const bVec = new THREE.Vector3();
  const interp = new THREE.Vector3();
  const result: [number, number][] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const [lon1, lat1] = points[i];
    const [lon2, lat2] = points[i + 1];
    lonLatToVec3(lon1, lat1, 1, aVec);
    lonLatToVec3(lon2, lat2, 1, bVec);

    const dot = Math.max(-1, Math.min(1, aVec.dot(bVec)));
    const angleRad = Math.acos(dot);
    const angleDeg = angleRad * RAD2DEG;
    const steps = Math.max(1, Math.ceil(angleDeg / maxStepDeg));

    if (i === 0) {
      result.push([lon1, lat1]);
    }

    if (angleRad < 1e-6 || steps === 1) {
      result.push([lon2, lat2]);
      continue;
    }

    const sinAngle = Math.sin(angleRad);
    for (let s = 1; s <= steps; s++) {
      if (s === steps) {
        result.push([lon2, lat2]);
        continue;
      }
      const t = s / steps;
      const wA = Math.sin((1 - t) * angleRad) / sinAngle;
      const wB = Math.sin(t * angleRad) / sinAngle;
      interp.set(
        aVec.x * wA + bVec.x * wB,
        aVec.y * wA + bVec.y * wB,
        aVec.z * wA + bVec.z * wB,
      ).normalize();
      result.push(vec3ToLonLat(interp));
    }
  }
  return result;
}

export function polylineLengthKm(points: ReadonlyArray<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineKm(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return total;
}

export function computeCableOneWayMs(lengthKm: number, segments = 1): number {
  return (lengthKm / 204.19) * 1.055 + Math.max(1, segments) * 0.08;
}

/**
 * Smooth a polyline using centripetal Catmull-Rom spline interpolation (alpha = 0.5)
 * so cable bends flow organically with zero kinks or loops regardless of vertex spacing.
 */
export function smoothPolylineCatmullRom(
  points: ReadonlyArray<[number, number]>,
  subdivisionsPerSegment = 4,
): [number, number][] {
  if (points.length <= 2) return points.map(([lon, lat]) => [lon, lat]);
  const out: [number, number][] = [];
  const n = points.length;

  const knotDist = (a: [number, number], b: [number, number]): number => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return Math.max(1e-4, Math.sqrt(d)); // centripetal (alpha = 0.5 -> d^0.5)
  };

  for (let i = 0; i < n - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    // Reflect virtual endpoints cleanly so start/end tangents match chord direction
    const p0: [number, number] =
      i > 0 ? points[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3: [number, number] =
      i + 2 < n ? points[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];

    const t0 = 0;
    const t1 = t0 + knotDist(p0, p1);
    const t2 = t1 + knotDist(p1, p2);
    const t3 = t2 + knotDist(p2, p3);

    out.push([p1[0], p1[1]]);
    for (let s = 1; s < subdivisionsPerSegment; s++) {
      const t = t1 + ((t2 - t1) * s) / subdivisionsPerSegment;

      const lerpPt = (
        a: [number, number],
        b: [number, number],
        ta: number,
        tb: number,
      ): [number, number] => {
        const w = (t - ta) / (tb - ta);
        return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
      };

      const a1 = lerpPt(p0, p1, t0, t1);
      const a2 = lerpPt(p1, p2, t1, t2);
      const a3 = lerpPt(p2, p3, t2, t3);
      const b1 = lerpPt(a1, a2, t0, t2);
      const b2 = lerpPt(a2, a3, t1, t3);
      const c = lerpPt(b1, b2, t1, t2);

      out.push([c[0], Math.max(-85, Math.min(85, c[1]))]);
    }
  }
  out.push([points[n - 1][0], points[n - 1][1]]);
  return out;
}
