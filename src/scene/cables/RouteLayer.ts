import * as THREE from 'three';
import { ROUTE_RADIUS } from '../../lib/constants';
import { densifyGreatCirclePolyline, lonLatToVec3, smoothPolylineCatmullRom, unwrapPolylineLongitudes } from '../../lib/geo';
import type { Route } from '../../types/atlas';
import { routeFragmentShader, routeVertexShader } from '../shaders/atlasShaders';

export class RouteLayer {
  readonly mesh: THREE.Mesh;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  // Scratch vectors to avoid allocations
  private vTmp = new THREE.Vector3();
  sampled3D: THREE.Vector3[] = [];
  cumulativeDistances: number[] = [];
  totalArcLen = 0;

  constructor() {
    this.geometry = new THREE.BufferGeometry();
    this.material = new THREE.ShaderMaterial({
      vertexShader: routeVertexShader,
      fragmentShader: routeFragmentShader,
      uniforms: {
        uResolution: { value: new THREE.Vector2(1440, 900) },
        uWidthPx: { value: 1.25 },
        uOpacity: { value: 1.0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.renderOrder = 7;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  setRoute(route: Route | null): void {
    this.sampled3D = [];
    this.cumulativeDistances = [];
    this.totalArcLen = 0;

    if (!route || route.status !== 'ok' || route.sampledRoute.length < 2) {
      this.mesh.visible = false;
      return;
    }

    const unwrapped = unwrapPolylineLongitudes(route.sampledRoute);
    const smoothed = smoothPolylineCatmullRom(unwrapped, 4);
    const dense = densifyGreatCirclePolyline(smoothed, 1.0);
    if (dense.length < 2) {
      this.mesh.visible = false;
      return;
    }

    for (let i = 0; i < dense.length; i++) {
      const vec = lonLatToVec3(dense[i][0], dense[i][1], ROUTE_RADIUS, new THREE.Vector3());
      this.sampled3D.push(vec);
      if (i === 0) {
        this.cumulativeDistances.push(0);
      } else {
        this.totalArcLen += vec.distanceTo(this.sampled3D[i - 1]);
        this.cumulativeDistances.push(this.totalArcLen);
      }
    }

    const n = this.sampled3D.length;
    const positions = new Float32Array(n * 2 * 3);
    const prevs = new Float32Array(n * 2 * 3);
    const nexts = new Float32Array(n * 2 * 3);
    const sides = new Float32Array(n * 2);
    const alongs = new Float32Array(n * 2);
    const indices = new Uint32Array((n - 1) * 6);

    let vCursor = 0;
    let iCursor = 0;
    for (let i = 0; i < n; i++) {
      const cur = this.sampled3D[i];
      const prev = this.sampled3D[Math.max(0, i - 1)];
      const next = this.sampled3D[Math.min(n - 1, i + 1)];
      const along = n > 1 ? i / (n - 1) : 0;

      for (let s = 0; s < 2; s++) {
        const v3 = vCursor * 3;
        positions[v3] = cur.x;
        positions[v3 + 1] = cur.y;
        positions[v3 + 2] = cur.z;

        prevs[v3] = prev.x;
        prevs[v3 + 1] = prev.y;
        prevs[v3 + 2] = prev.z;

        nexts[v3] = next.x;
        nexts[v3 + 1] = next.y;
        nexts[v3 + 2] = next.z;

        sides[vCursor] = s === 0 ? -1 : 1;
        alongs[vCursor] = along;
        vCursor++;
      }

      if (i < n - 1) {
        const a = i * 2;
        indices[iCursor++] = a;
        indices[iCursor++] = a + 1;
        indices[iCursor++] = a + 2;
        indices[iCursor++] = a + 1;
        indices[iCursor++] = a + 3;
        indices[iCursor++] = a + 2;
      }
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aPrev', new THREE.BufferAttribute(prevs, 3));
    this.geometry.setAttribute('aNext', new THREE.BufferAttribute(nexts, 3));
    this.geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
    this.geometry.setAttribute('aAlong', new THREE.BufferAttribute(alongs, 1));
    this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    this.geometry.computeBoundingSphere();

    this.mesh.visible = true;
  }

  samplePointAtFraction(fraction: number, out = this.vTmp): THREE.Vector3 {
    const pts = this.sampled3D;
    if (pts.length === 0) return out.set(0, 0, ROUTE_RADIUS);
    if (pts.length === 1 || this.totalArcLen <= 0) return out.copy(pts[0]);

    const targetDist = Math.max(0, Math.min(1, fraction)) * this.totalArcLen;
    // Binary search cumulativeDistances
    let lo = 0;
    let hi = this.cumulativeDistances.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumulativeDistances[mid] <= targetDist) lo = mid;
      else hi = mid;
    }

    const d0 = this.cumulativeDistances[lo];
    const d1 = this.cumulativeDistances[hi];
    const span = Math.max(1e-6, d1 - d0);
    const t = Math.max(0, Math.min(1, (targetDist - d0) / span));

    out.copy(pts[lo]).lerp(pts[hi], t).normalize().multiplyScalar(ROUTE_RADIUS + 0.0012);
    return out;
  }

  setResolution(width: number, height: number): void {
    this.material.uniforms.uResolution.value.set(width, height);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
