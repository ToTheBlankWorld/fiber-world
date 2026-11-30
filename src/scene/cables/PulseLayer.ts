import * as THREE from 'three';
import { CABLE_RADIUS } from '../../lib/constants';
import { densifyGreatCirclePolyline, lonLatToVec3, smoothPolylineCatmullRom, unwrapPolylineLongitudes } from '../../lib/geo';
import type { Cable } from '../../types/atlas';
import { RouteLayer } from './RouteLayer';

const TAIL_COUNT = 56;

const pulsePointsVert = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;

  uniform float uPixelRatio;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const pulsePointsFrag = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float falloff = pow(smoothstep(1.0, 0.05, r), 1.4);
    gl_FragColor = vec4(vColor, vAlpha * falloff);
  }
`;

export class PulseLayer {
  readonly group = new THREE.Group();
  private points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  private positions = new Float32Array(TAIL_COUNT * 3);
  private sizes = new Float32Array(TAIL_COUNT);
  private alphas = new Float32Array(TAIL_COUNT);
  private colors = new Float32Array(TAIL_COUNT * 3);

  private flareMesh: THREE.Mesh;
  private flareGeo: THREE.RingGeometry;
  private flareMat: THREE.MeshBasicMaterial;

  private posAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  private alphaAttr: THREE.BufferAttribute;

  private scratchVec = new THREE.Vector3();
  private scratchNormal = new THREE.Vector3();
  private scratchQuat = new THREE.Quaternion();
  private zAxis = new THREE.Vector3(0, 0, 1);

  constructor() {
    const cHead = new THREE.Color('#FFFFFF');
    const cCyan = new THREE.Color('#74CEFF');
    const cTail = new THREE.Color('#3C93FF');
    const tmp = new THREE.Color();

    for (let i = 0; i < TAIL_COUNT; i++) {
      const t = i / (TAIL_COUNT - 1);
      if (i <= 2) {
        tmp.copy(cHead);
      } else if (t < 0.35) {
        tmp.copy(cHead).lerp(cCyan, t / 0.35);
      } else {
        tmp.copy(cCyan).lerp(cTail, (t - 0.35) / 0.65);
      }
      this.colors[i * 3] = tmp.r;
      this.colors[i * 3 + 1] = tmp.g;
      this.colors[i * 3 + 2] = tmp.b;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.ShaderMaterial({
      vertexShader: pulsePointsVert,
      fragmentShader: pulsePointsFrag,
      uniforms: {
        uPixelRatio: { value: 1 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 10;
    this.points.frustumCulled = false;

    this.flareGeo = new THREE.RingGeometry(0.008, 0.017, 32);
    this.flareMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flareMesh = new THREE.Mesh(this.flareGeo, this.flareMat);
    this.flareMesh.renderOrder = 10;
    this.flareMesh.visible = false;

    this.group.add(this.points, this.flareMesh);
    this.group.visible = false;
  }

  update(
    routeLayer: RouteLayer,
    progress: number,
    leg: 'outbound' | 'return',
    pixelRatio: number,
    visible: boolean,
    impactProgress: number,
  ): void {
    if (!visible || routeLayer.sampled3D.length < 2) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.material.uniforms.uPixelRatio.value = pixelRatio;

    const dir = leg === 'outbound' ? -1 : 1;
    const tailSpan = 0.14;

    for (let i = 0; i < TAIL_COUNT; i++) {
      const t = i / (TAIL_COUNT - 1);
      const frac = Math.max(0, Math.min(1, progress + dir * t * tailSpan));
      routeLayer.samplePointAtFraction(frac, this.scratchVec);

      this.positions[i * 3] = this.scratchVec.x;
      this.positions[i * 3 + 1] = this.scratchVec.y;
      this.positions[i * 3 + 2] = this.scratchVec.z;

      if (i === 0) {
        // Soft bloom halo around leading head
        this.sizes[i] = 24.0;
        this.alphas[i] = 0.52;
      } else if (i === 1) {
        // Intense pure-white particle core
        this.sizes[i] = 10.5;
        this.alphas[i] = 1.0;
      } else {
        this.sizes[i] = 8.5 * Math.pow(1 - t, 0.9);
        this.alphas[i] = Math.pow(1 - t, 1.55) * 0.85;
      }
    }

    this.posAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;

    if (impactProgress >= 0 && impactProgress <= 1) {
      const endpointFrac = leg === 'outbound' ? 1 : 0;
      routeLayer.samplePointAtFraction(endpointFrac, this.scratchVec);
      this.flareMesh.position.copy(this.scratchVec);
      this.scratchNormal.copy(this.scratchVec).normalize();
      this.scratchQuat.setFromUnitVectors(this.zAxis, this.scratchNormal);
      this.flareMesh.quaternion.copy(this.scratchQuat);
      const s = 1 + impactProgress * 2.8;
      this.flareMesh.scale.set(s, s, 1);
      this.flareMat.opacity = (1 - impactProgress) * 0.85;
      this.flareMesh.visible = true;
    } else {
      this.flareMesh.visible = false;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.flareGeo.dispose();
    this.flareMat.dispose();
  }
}

/**
 * Single glowing packet dot + bloom halo that travels smoothly along a clicked/selected cable.
 */
export class SelectedCablePulse {
  readonly points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  private positions = new Float32Array(2 * 3);
  private sizes = new Float32Array([22.0, 9.5]);
  private alphas = new Float32Array([0.55, 1.0]);
  private colors = new Float32Array([
    0.455, 0.808, 1.0, // cyan bloom halo
    1.0, 1.0, 1.0,     // white core
  ]);
  private posAttr: THREE.BufferAttribute;

  private path3D: THREE.Vector3[] = [];
  private cumDist: number[] = [];
  private totalLen = 0;
  private scratch = new THREE.Vector3();

  constructor() {
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.ShaderMaterial({
      vertexShader: pulsePointsVert,
      fragmentShader: pulsePointsFrag,
      uniforms: {
        uPixelRatio: { value: 1 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 11;
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  setCable(cable: Cable | null): void {
    this.path3D = [];
    this.cumDist = [];
    this.totalLen = 0;

    if (!cable || !cable.polylines[0] || cable.polylines[0].length < 2) {
      this.points.visible = false;
      return;
    }

    let mainPoly = cable.polylines[0];
    if (cable.polylines.length > 1) {
      let bestSpan = -1;
      for (const p of cable.polylines) {
        if (p.length < 2) continue;
        let span = 0;
        for (let i = 1; i < p.length; i++) {
          span += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        }
        if (span > bestSpan) {
          bestSpan = span;
          mainPoly = p;
        }
      }
    }

    const unwrapped = unwrapPolylineLongitudes(mainPoly);
    const smoothed = smoothPolylineCatmullRom(unwrapped, 3);
    const dense = densifyGreatCirclePolyline(smoothed, 1.4);
    for (let i = 0; i < dense.length; i++) {
      const v = lonLatToVec3(dense[i][0], dense[i][1], CABLE_RADIUS + 0.0018, new THREE.Vector3());
      this.path3D.push(v);
      if (i === 0) {
        this.cumDist.push(0);
      } else {
        this.totalLen += v.distanceTo(this.path3D[i - 1]);
        this.cumDist.push(this.totalLen);
      }
    }
    this.points.visible = this.path3D.length >= 2;
  }

  update(timeSec: number, pixelRatio: number, reducedMotion: boolean): void {
    if (this.path3D.length < 2 || this.totalLen <= 0 || reducedMotion) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;
    this.material.uniforms.uPixelRatio.value = pixelRatio;

    // Smooth continuous forward sweep with brief pause, 2.8s per traversal
    const frac = (timeSec % 2.8) / 2.8;
    const target = frac * this.totalLen;
    let lo = 0;
    let hi = this.cumDist.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumDist[mid] <= target) lo = mid;
      else hi = mid;
    }
    const d0 = this.cumDist[lo];
    const d1 = this.cumDist[hi];
    const t = Math.max(0, Math.min(1, (target - d0) / Math.max(1e-6, d1 - d0)));
    this.scratch.copy(this.path3D[lo]).lerp(this.path3D[hi], t).normalize().multiplyScalar(CABLE_RADIUS + 0.0018);

    this.positions[0] = this.scratch.x;
    this.positions[1] = this.scratch.y;
    this.positions[2] = this.scratch.z;
    this.positions[3] = this.scratch.x;
    this.positions[4] = this.scratch.y;
    this.positions[5] = this.scratch.z;
    this.posAttr.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
