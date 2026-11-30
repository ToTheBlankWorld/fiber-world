import * as THREE from 'three';
import { GLOBE_RADIUS } from '../../lib/constants';
import { lonLatToVec3 } from '../../lib/geo';
import { setCachedCoastlines, setCachedLandPolys } from '../../lib/loader';

interface BordersPayload {
  coastlines: number[][];
  borders: number[][];
  states?: number[][];
  landPolys?: number[][];
}

function buildLineSegmentsFromPolylines(lines: number[][], radius: number): THREE.BufferGeometry {
  let segmentCount = 0;
  for (const flat of lines) {
    if (flat.length >= 4) {
      segmentCount += flat.length / 2 - 1;
    }
  }

  const positions = new Float32Array(segmentCount * 6);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  let offset = 0;

  for (const flat of lines) {
    for (let i = 2; i < flat.length; i += 2) {
      const lon1 = flat[i - 2];
      const lat1 = flat[i - 1];
      const lon2 = flat[i];
      const lat2 = flat[i + 1];
      if (Math.abs(lon2 - lon1) > 180) continue;
      lonLatToVec3(lon1, lat1, radius, vA);
      lonLatToVec3(lon2, lat2, radius, vB);
      positions[offset++] = vA.x;
      positions[offset++] = vA.y;
      positions[offset++] = vA.z;
      positions[offset++] = vB.x;
      positions[offset++] = vB.y;
      positions[offset++] = vB.z;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, offset), 3));
  return geo;
}

function buildGraticuleGeometry(stepDeg = 15, radius = GLOBE_RADIUS * 1.0003): THREE.BufferGeometry {
  const verts: number[] = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();

  for (let lon = -180; lon < 180; lon += stepDeg) {
    for (let lat = -84; lat < 84; lat += 4) {
      lonLatToVec3(lon, lat, radius, vA);
      lonLatToVec3(lon, Math.min(84, lat + 4), radius, vB);
      verts.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
    }
  }

  for (let lat = -75; lat <= 75; lat += stepDeg) {
    for (let lon = -180; lon < 180; lon += 4) {
      lonLatToVec3(lon, lat, radius, vA);
      lonLatToVec3(lon + 4, lat, radius, vB);
      verts.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

interface LayerMatEntry {
  mat: THREE.LineBasicMaterial;
  baseOpacity: number;
  zoomOpacity: number;
  baseColor: THREE.Color;
  zoomColor: THREE.Color;
}

export class GlobeBorders {
  readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private layerMats: LayerMatEntry[] = [];
  private introAlpha = 1;
  private lastCamDist = 2.6;

  constructor() {
    const gratGeo = buildGraticuleGeometry(15, GLOBE_RADIUS * 1.0003);
    const gratMat = new THREE.LineBasicMaterial({
      color: 0xeef1f6,
      transparent: true,
      opacity: 0.03,
      depthWrite: false,
    });
    const gratLines = new THREE.LineSegments(gratGeo, gratMat);
    gratLines.renderOrder = 1;
    this.geometries.push(gratGeo);
    this.layerMats.push({
      mat: gratMat,
      baseOpacity: 0.03,
      zoomOpacity: 0.065,
      baseColor: new THREE.Color(0xeef1f6),
      zoomColor: new THREE.Color(0xeef1f6),
    });
    this.group.add(gratLines);
  }

  async load(url: string, signal?: AbortSignal): Promise<void> {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) return;
      const data = (await res.json()) as BordersPayload;
      if (Array.isArray(data.coastlines)) {
        setCachedCoastlines(data.coastlines);
      }
      if (Array.isArray(data.landPolys)) {
        setCachedLandPolys(data.landPolys);
      }

      if (data.states && data.states.length > 0) {
        const stateGeo = buildLineSegmentsFromPolylines(data.states, GLOBE_RADIUS * 1.0005);
        const stateMat = new THREE.LineBasicMaterial({
          color: 0x262d3a,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        });
        const stateLines = new THREE.LineSegments(stateGeo, stateMat);
        stateLines.renderOrder = 2;
        this.geometries.push(stateGeo);
        this.layerMats.push({
          mat: stateMat,
          baseOpacity: 0.14,
          zoomOpacity: 0.78,
          baseColor: new THREE.Color(0x262d3a),
          zoomColor: new THREE.Color(0x4b576d),
        });
        this.group.add(stateLines);
      }

      const borderGeo = buildLineSegmentsFromPolylines(data.borders, GLOBE_RADIUS * 1.0007);
      const borderMat = new THREE.LineBasicMaterial({
        color: 0x2f3746,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.renderOrder = 2;

      const coastGeo = buildLineSegmentsFromPolylines(data.coastlines, GLOBE_RADIUS * 1.0009);
      const coastMat = new THREE.LineBasicMaterial({
        color: 0x384152,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      });
      const coastLines = new THREE.LineSegments(coastGeo, coastMat);
      coastLines.renderOrder = 3;

      this.geometries.push(borderGeo, coastGeo);
      this.layerMats.push(
        {
          mat: borderMat,
          baseOpacity: 0.48,
          zoomOpacity: 0.92,
          baseColor: new THREE.Color(0x2f3746),
          zoomColor: new THREE.Color(0x56647d),
        },
        {
          mat: coastMat,
          baseOpacity: 0.74,
          zoomOpacity: 1.0,
          baseColor: new THREE.Color(0x384152),
          zoomColor: new THREE.Color(0x667590),
        },
      );
      this.group.add(borderLines, coastLines);
      this.applyStyles();
    } catch {
      // Non-fatal; baked globe surface still renders coastlines
    }
  }

  private applyStyles(): void {
    // 0 when zoomed out (>= 2.35), smoothly ramping to 1 when zoomed in (<= 1.28)
    const rawT = (2.35 - this.lastCamDist) / (2.35 - 1.28);
    const zoomT = Math.max(0, Math.min(1, rawT));
    const eased = zoomT * zoomT * (3 - 2 * zoomT);

    for (const item of this.layerMats) {
      const targetOpacity = item.baseOpacity + (item.zoomOpacity - item.baseOpacity) * eased;
      item.mat.opacity = targetOpacity * this.introAlpha;
      item.mat.color.copy(item.baseColor).lerp(item.zoomColor, eased);
    }
  }

  updateZoom(cameraDist: number): void {
    if (Math.abs(cameraDist - this.lastCamDist) < 0.005) return;
    this.lastCamDist = cameraDist;
    this.applyStyles();
  }

  setIntroAlpha(alpha: number): void {
    this.introAlpha = Math.max(0, Math.min(1, alpha));
    this.applyStyles();
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const item of this.layerMats) item.mat.dispose();
  }
}
