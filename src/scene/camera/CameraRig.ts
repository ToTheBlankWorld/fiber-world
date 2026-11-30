import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { lonLatToVec3 } from '../../lib/geo';
import type { Cable, Route } from '../../types/atlas';

function cubicBezierEase(t: number): number {
  // Approximation of cubic-bezier(.23, 1, .32, 1)
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3.2);
}

/**
 * Computes altitude- and FOV-compensated OrbitControls rotation and zoom speeds
 * so mouse drag keeps consistent surface-level responsiveness at high zoom
 * while preserving snappy full-globe rotation when zoomed out.
 */
export function computeOrbitSensitivity(
  dist: number,
  fovDeg: number,
): { rotateSpeed: number; zoomSpeed: number } {
  const altitude = Math.max(0.08, dist - 1.0);
  const halfFovRad = THREE.MathUtils.degToRad(fovDeg * 0.5);
  const exactGrabSpeed = (altitude * Math.tan(halfFovRad)) / Math.PI;
  const tClose = Math.min(1, altitude / 1.68);
  const multiplier = 1.9 + 1.16 * tClose;
  return {
    rotateSpeed: Math.max(0.038, Math.min(0.75, exactGrabSpeed * multiplier)),
    zoomSpeed: 0.38 + 0.42 * tClose,
  };
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  private tweenActive = false;
  private tweenStart = 0;
  private tweenDurationMs = 900;
  private startDir = new THREE.Vector3();
  private endDir = new THREE.Vector3();
  private startDist = 2.7;
  private endDist = 2.7;
  private baseTargetDist = 2.7;
  private mobileSheetExpanded = false;

  private lastFocusDir = new THREE.Vector3(0, 0.35, 1).normalize();
  private hasInteracted = false;

  private scratchDir = new THREE.Vector3();
  private scratchV = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, aspect: number, isMobile: boolean) {
    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 100);
    this.baseTargetDist = isMobile ? 3.55 : 2.68;
    this.camera.position.set(0, 1.0, this.baseTargetDist);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.16;
    this.controls.maxDistance = 9.0;
    const initialSens = computeOrbitSensitivity(this.baseTargetDist, this.camera.fov);
    this.controls.rotateSpeed = initialSens.rotateSpeed;
    this.controls.zoomSpeed = initialSens.zoomSpeed;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI - 0.22;

    this.controls.addEventListener('start', () => {
      this.hasInteracted = true;
      this.tweenActive = false;
    });
  }

  get userHasInteracted(): boolean {
    return this.hasInteracted;
  }

  setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  frameRoute(
    route: Route | null,
    isMobile: boolean,
    durationMs = 900,
    immediate = false,
    startFromDist?: number,
    startLonOffsetRad = 0,
  ): void {
    const dir = new THREE.Vector3();
    const aspectScale = isMobile && this.camera.aspect < 1 ? 1 / Math.max(0.42, this.camera.aspect) : 1;
    let dist = isMobile ? Math.min(7.4, 3.05 * aspectScale) : 2.68;

    if (route && route.status === 'ok' && route.sampledRoute.length >= 2) {
      const sum = new THREE.Vector3();
      const step = Math.max(1, Math.floor(route.sampledRoute.length / 24));
      for (let i = 0; i < route.sampledRoute.length; i += step) {
        const [lon, lat] = route.sampledRoute[i];
        lonLatToVec3(lon, lat, 1, this.scratchV);
        sum.add(this.scratchV);
      }
      if (sum.lengthSq() > 1e-6) {
        dir.copy(sum).normalize();
      } else {
        lonLatToVec3(route.fromHub.lon, route.fromHub.lat, 1, dir).normalize();
      }

      // Compute angular spread for framing
      let maxDot = 1;
      for (let i = 0; i < route.sampledRoute.length; i += step) {
        const [lon, lat] = route.sampledRoute[i];
        lonLatToVec3(lon, lat, 1, this.scratchV);
        maxDot = Math.min(maxDot, dir.dot(this.scratchV));
      }
      const spreadAngle = Math.acos(Math.max(-1, Math.min(1, maxDot)));
      const base = isMobile ? Math.min(7.2, 2.95 * aspectScale) : 2.55;
      dist = Math.min(7.6, Math.max(base, 2.25 + spreadAngle * 0.65));
    } else if (route) {
      lonLatToVec3(route.fromHub.lon, route.fromHub.lat, 1, dir).normalize();
    } else {
      dir.set(0.35, 0.45, -0.82).normalize();
    }

    // Shift focus slightly south on mobile when sheet is expanded so globe stays above sheet
    this.lastFocusDir.copy(dir);
    this.baseTargetDist = dist;
    if (isMobile && this.mobileSheetExpanded) {
      dist = Math.min(8.4, dist + 0.85);
    }

    if (startFromDist !== undefined) {
      const startVec = dir.clone();
      if (Math.abs(startLonOffsetRad) > 1e-4) {
        startVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), startLonOffsetRad);
      }
      this.camera.position.copy(startVec).multiplyScalar(startFromDist);
      this.camera.lookAt(0, 0, 0);
    }

    if (immediate || durationMs <= 0) {
      this.tweenActive = false;
      this.camera.position.copy(dir).multiplyScalar(dist);
      this.controls.target.set(0, isMobile && this.mobileSheetExpanded ? -0.18 : 0, 0);
      this.controls.update();
      return;
    }

    this.tweenTo(dir, dist, durationMs, isMobile);
  }

  frameCable(cable: Cable, isMobile: boolean, immediate = false): void {
    const poly = cable.polylines[0];
    if (!poly || poly.length === 0) return;
    const mid = poly[Math.floor(poly.length / 2)];
    const dir = lonLatToVec3(mid[0], mid[1], 1, new THREE.Vector3()).normalize();
    const dist = Math.min(3.5, Math.max(isMobile ? 3.0 : 2.25, 2.1 + cable.lengthKm / 12000));
    if (immediate) {
      this.tweenActive = false;
      this.camera.position.copy(dir).multiplyScalar(dist);
      this.controls.update();
      return;
    }
    this.tweenTo(dir, dist, 800, isMobile);
  }

  zoomBy(factor: number, immediate = false): void {
    const currentDist = this.camera.position.length();
    const targetDist = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, currentDist * factor),
    );
    const dir = this.camera.position.clone().normalize();
    if (immediate) {
      this.camera.position.copy(dir).multiplyScalar(targetDist);
      this.controls.update();
      return;
    }
    this.tweenTo(dir, targetDist, 320, false);
  }

  reset(route: Route | null, isMobile: boolean, immediate = false): void {
    this.frameRoute(route, isMobile, 900, immediate);
  }

  setMobileSheetExpanded(expanded: boolean, isMobile: boolean, immediate = false): void {
    if (this.mobileSheetExpanded === expanded) return;
    this.mobileSheetExpanded = expanded;
    if (!isMobile) return;
    const dir = this.camera.position.clone().normalize();
    const dist = expanded
      ? Math.min(this.controls.maxDistance, this.baseTargetDist + 0.55)
      : this.baseTargetDist;
    this.controls.target.set(0, expanded ? -0.18 : 0, 0);
    if (immediate) {
      this.tweenActive = false;
      this.camera.position.copy(dir).multiplyScalar(dist);
      this.controls.update();
      return;
    }
    this.tweenTo(dir, dist, 420, isMobile);
  }

  private tweenTo(dir: THREE.Vector3, dist: number, durationMs: number, _isMobile: boolean): void {
    this.startDist = this.camera.position.length();
    this.startDir.copy(this.camera.position).normalize();
    this.endDir.copy(dir).normalize();
    this.endDist = dist;
    this.tweenDurationMs = durationMs;
    this.tweenStart = performance.now();
    this.tweenActive = true;
  }

  update(nowMs: number, dtSec: number, allowIdleDrift: boolean): void {
    if (this.tweenActive) {
      const elapsed = nowMs - this.tweenStart;
      const rawT = Math.min(1, elapsed / this.tweenDurationMs);
      const t = cubicBezierEase(rawT);

      // Spherical direction interpolation
      const qStart = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.startDir);
      const qEnd = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.endDir);
      qStart.slerp(qEnd, t);
      this.scratchDir.set(0, 0, 1).applyQuaternion(qStart).normalize();

      const dist = this.startDist + (this.endDist - this.startDist) * t;
      this.camera.position.copy(this.scratchDir).multiplyScalar(dist);
      if (rawT >= 1) {
        this.tweenActive = false;
      }
    } else if (allowIdleDrift && !this.hasInteracted) {
      // Very subtle pre-interaction drift (0.01 rad/s around Y)
      const angle = 0.01 * dtSec;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x = this.camera.position.x;
      const z = this.camera.position.z;
      this.camera.position.x = x * cos - z * sin;
      this.camera.position.z = x * sin + z * cos;
    }

    this.controls.update();

    // Dynamic wide-angle depth + oblique horizon pitch-up when zooming in close to the surface
    const dist = this.camera.position.length();
    const zoomDepth = Math.max(0, Math.min(1, (2.35 - dist) / (2.35 - 1.16)));
    const smoothZoom = zoomDepth * zoomDepth * (3 - 2 * zoomDepth);

    const targetFov = 34 + smoothZoom * 14.0;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const sens = computeOrbitSensitivity(dist, this.camera.fov);
    this.controls.rotateSpeed = sens.rotateSpeed;
    this.controls.zoomSpeed = sens.zoomSpeed;

    // Subtle oblique tilt toward the northern horizon so close-ups feel flatter and deeply 3D
    if (smoothZoom > 0.001) {
      this.camera.rotateX(smoothZoom * 0.24);
    }
  }

  dispose(): void {
    this.controls.dispose();
  }
}
