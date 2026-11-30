import * as THREE from 'three';
import { GLOBE_RADIUS } from '../../lib/constants';
import { atmosphereFragmentShader, atmosphereVertexShader } from '../shaders/atlasShaders';

export class AtmosphereLayer {
  readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.ShaderMaterial[] = [];

  constructor() {
    // 1. Soft feathered FrontSide Fresnel limb bleeding gently inward onto upper edge
    const frontGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.0008, 128, 96);
    const frontMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#429EFF') },
        uHighlightColor: { value: new THREE.Color('#D6F0FF') },
        uPower: { value: 9.5 },
        uIntensity: { value: 0.95 },
        uIntroAlpha: { value: 1.0 },
        uTopBoost: { value: 1.0 },
        uMode: { value: 0 },
        uShellRatio: { value: 1.0 },
      },
      side: THREE.FrontSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const frontMesh = new THREE.Mesh(frontGeo, frontMat);
    frontMesh.renderOrder = 4;

    // 2. Silky cyan-white feathered horizon core hugging the globe edge
    const innerRadius = GLOBE_RADIUS * 1.011;
    const innerGeo = new THREE.SphereGeometry(innerRadius, 128, 96);
    const innerMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#3C96FF') },
        uHighlightColor: { value: new THREE.Color('#E6F6FF') },
        uPower: { value: 4.4 },
        uIntensity: { value: 1.45 },
        uIntroAlpha: { value: 1.0 },
        uTopBoost: { value: 1.0 },
        uMode: { value: 1 },
        uShellRatio: { value: GLOBE_RADIUS / innerRadius },
      },
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.renderOrder = 4;

    // 3. Focused sapphire zenith aurora mist centered cleanly above 12 o'clock
    const outerRadius = GLOBE_RADIUS * 1.155;
    const outerGeo = new THREE.SphereGeometry(outerRadius, 96, 64);
    const outerMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#2578F5') },
        uHighlightColor: { value: new THREE.Color('#64BEFF') },
        uPower: { value: 4.8 },
        uIntensity: { value: 0.62 },
        uIntroAlpha: { value: 1.0 },
        uTopBoost: { value: 1.0 },
        uMode: { value: 2 },
        uShellRatio: { value: GLOBE_RADIUS / outerRadius },
      },
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.renderOrder = 4;

    this.geometries.push(frontGeo, innerGeo, outerGeo);
    this.materials.push(frontMat, innerMat, outerMat);
    this.group.add(outerMesh, innerMesh, frontMesh);
  }

  setIntroAlpha(alpha: number): void {
    for (const mat of this.materials) {
      mat.uniforms.uIntroAlpha.value = alpha;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
