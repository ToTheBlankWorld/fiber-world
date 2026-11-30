import * as THREE from 'three';
import { GLOBE_RADIUS } from '../../lib/constants';
import { atmosphereFragmentShader, atmosphereVertexShader } from '../shaders/atlasShaders';

export class AtmosphereLayer {
  readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.ShaderMaterial[] = [];

  constructor() {
    // 1. Razor-sharp FrontSide Fresnel limb hugging ONLY the outer 2-3px silhouette (no inward Arctic washout)
    const frontGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.0008, 128, 96);
    const frontMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#3C93FF') },
        uHighlightColor: { value: new THREE.Color('#B8E8FF') },
        uPower: { value: 18.0 },
        uIntensity: { value: 1.9 },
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

    // 2. Crisp BackSide cyan-white horizon core hugging the globe edge
    const innerRadius = GLOBE_RADIUS * 1.0085;
    const innerGeo = new THREE.SphereGeometry(innerRadius, 128, 96);
    const innerMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#4BA8FF') },
        uHighlightColor: { value: new THREE.Color('#FFFFFF') },
        uPower: { value: 5.4 },
        uIntensity: { value: 2.65 },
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

    // 3. Tall sapphire crown aurora plume rising cleanly above 12 o'clock
    const outerRadius = GLOBE_RADIUS * 1.19;
    const outerGeo = new THREE.SphereGeometry(outerRadius, 96, 64);
    const outerMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertexShader,
      fragmentShader: atmosphereFragmentShader,
      uniforms: {
        uColor: { value: new THREE.Color('#247BFF') },
        uHighlightColor: { value: new THREE.Color('#6CC4FF') },
        uPower: { value: 4.5 },
        uIntensity: { value: 0.78 },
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
