import * as THREE from 'three';
import { starsFragmentShader, starsVertexShader } from '../shaders/atlasShaders';

export class StarsLayer {
  readonly points: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(count = 8500) {
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const alphas = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const cWhite = new THREE.Color('#FFFFFF');
    const cIce = new THREE.Color('#DCEBFF');
    const cBlue = new THREE.Color('#3C93FF');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 8.2 + rand() * 4.8;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tier = rand();
      if (tier > 0.935) {
        sizes[i] = 3.8 + rand() * 2.5;
        alphas[i] = 0.78 + rand() * 0.22;
      } else if (tier > 0.72) {
        sizes[i] = 2.2 + rand() * 1.4;
        alphas[i] = 0.56 + rand() * 0.34;
      } else {
        sizes[i] = 1.2 + rand() * 1.05;
        alphas[i] = 0.28 + rand() * 0.48;
      }
      phases[i] = rand();

      const hueRoll = rand();
      if (hueRoll > 0.76) {
        tmp.copy(cBlue).lerp(cIce, rand() * 0.45);
      } else {
        tmp.copy(cWhite).lerp(cIce, rand() * 0.55);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.ShaderMaterial({
      vertexShader: starsVertexShader,
      fragmentShader: starsFragmentShader,
      uniforms: {
        uPixelRatio: { value: 1 },
        uTime: { value: 0 },
        uReducedMotion: { value: 0 },
        uIntroAlpha: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = -1;
  }

  setIntroAlpha(alpha: number): void {
    this.material.uniforms.uIntroAlpha.value = alpha;
  }

  setParallax(nx: number, ny: number): void {
    this.points.rotation.y = nx * 0.028;
    this.points.rotation.x = ny * 0.022;
  }

  update(timeSec: number, pixelRatio: number, reducedMotion: boolean): void {
    this.material.uniforms.uTime.value = timeSec;
    this.material.uniforms.uPixelRatio.value = pixelRatio;
    this.material.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
