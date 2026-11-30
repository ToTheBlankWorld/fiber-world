import * as THREE from 'three';
import { GLOBE_RADIUS } from '../../lib/constants';
import { globeFragmentShader, globeVertexShader } from '../shaders/atlasShaders';

export class GlobeMesh {
  readonly mesh: THREE.Mesh;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private texture: THREE.Texture | null = null;
  private hasTexture = false;
  private tmpColor = new THREE.Color();
  private darkBg = new THREE.Color('#0A0B0D');
  private whiteCol = new THREE.Color('#FFFFFF');
  private matteFallback = new THREE.Color('#0E1016');

  constructor(segmentsWidth: number, segmentsHeight: number) {
    this.geometry = new THREE.SphereGeometry(GLOBE_RADIUS, segmentsWidth, segmentsHeight);
    this.material = new THREE.ShaderMaterial({
      vertexShader: globeVertexShader,
      fragmentShader: globeFragmentShader,
      uniforms: {
        uMap: { value: null },
        uHasMap: { value: 0 },
        uTint: { value: new THREE.Color('#0E1016') },
      },
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.renderOrder = 0;
  }

  loadTexture(url: string, maxAnisotropy: number): Promise<void> {
    return new Promise((resolve) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.NoColorSpace;
          tex.anisotropy = Math.min(4, maxAnisotropy);
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
          this.texture = tex;
          this.hasTexture = true;
          this.material.uniforms.uMap.value = tex;
          this.material.uniforms.uHasMap.value = 1;
          resolve();
        },
        undefined,
        () => {
          resolve();
        },
      );
    });
  }

  setIntroAlpha(alpha: number): void {
    const a = Math.max(0, Math.min(1, alpha));
    const target = this.hasTexture ? this.whiteCol : this.matteFallback;
    this.tmpColor.copy(this.darkBg).lerp(target, a);
    this.material.uniforms.uTint.value.copy(this.tmpColor);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture?.dispose();
  }
}
