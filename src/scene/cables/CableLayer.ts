import * as THREE from 'three';
import { CABLE_RADIUS } from '../../lib/constants';
import { densifyGreatCirclePolyline, lonLatToVec3, smoothPolylineCatmullRom, unwrapPolylineLongitudes } from '../../lib/geo';
import type { Cable, StatLayer } from '../../types/atlas';
import { cableFragmentShader, cableVertexShader } from '../shaders/atlasShaders';

const STATE_TEX_WIDTH = 1024;

export class CableLayer {
  readonly mesh: THREE.Mesh;
  readonly glowMesh: THREE.Mesh;
  readonly pickMesh: THREE.Mesh;

  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private glowMaterial: THREE.ShaderMaterial;
  private pickMaterial: THREE.ShaderMaterial;

  private stateData: Uint8Array;
  private stateTex: THREE.DataTexture;

  readonly cables: Cable[];
  readonly cableIndexById = new Map<string, number>();
  readonly cableMidpoints = new Map<string, THREE.Vector3>();
  private cableKinds: Uint8Array;

  constructor(cables: Cable[]) {
    this.cables = cables;
    this.cableKinds = new Uint8Array(cables.length);
    this.stateData = new Uint8Array(STATE_TEX_WIDTH * 4);
    for (let i = 0; i < STATE_TEX_WIDTH; i++) {
      this.stateData[i * 4 + 3] = 255; // full visibility
    }

    this.stateTex = new THREE.DataTexture(
      this.stateData,
      STATE_TEX_WIDTH,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType,
    );
    this.stateTex.minFilter = THREE.NearestFilter;
    this.stateTex.magFilter = THREE.NearestFilter;
    this.stateTex.needsUpdate = true;

    // Pre-densify polylines and measure total vertices/indices
    const densifiedPerCable: THREE.Vector3[][][] = [];
    let totalPoints = 0;
    let totalSegments = 0;

    for (let cIdx = 0; cIdx < cables.length; cIdx++) {
      const cable = cables[cIdx];
      this.cableIndexById.set(cable.id, cIdx);
      this.cableKinds[cIdx] = cable.kind === 'terrestrial' ? 1 : 0;

      const polysVec: THREE.Vector3[][] = [];
      for (const rawPoly of cable.polylines) {
        if (rawPoly.length < 2) continue;
        const unwrapped = unwrapPolylineLongitudes(rawPoly);
        const smoothed = smoothPolylineCatmullRom(unwrapped, 6);
        const dense = densifyGreatCirclePolyline(smoothed, 1.35);
        const vecs: THREE.Vector3[] = dense.map(([lon, lat]) =>
          lonLatToVec3(lon, lat, CABLE_RADIUS, new THREE.Vector3()),
        );
        if (vecs.length >= 2) {
          polysVec.push(vecs);
          totalPoints += vecs.length;
          totalSegments += vecs.length - 1;
        }
      }

      if (polysVec.length > 0) {
        let primary = polysVec[0];
        for (const p of polysVec) {
          if (p.length > primary.length) primary = p;
        }
        if (primary.length > 0) {
          this.cableMidpoints.set(cable.id, primary[Math.floor(primary.length / 2)].clone());
        }
      }
      densifiedPerCable.push(polysVec);
    }

    const vertCount = totalPoints * 2;
    const positions = new Float32Array(vertCount * 3);
    const prevs = new Float32Array(vertCount * 3);
    const nexts = new Float32Array(vertCount * 3);
    const sides = new Float32Array(vertCount);
    const alongs = new Float32Array(vertCount);
    const cableIndices = new Float32Array(vertCount);
    const kinds = new Float32Array(vertCount);
    const lengthsNorm = new Float32Array(vertCount);
    const indices = new Uint32Array(totalSegments * 6);

    let vCursor = 0;
    let iCursor = 0;

    for (let cIdx = 0; cIdx < cables.length; cIdx++) {
      const kindVal = this.cableKinds[cIdx];
      const km = Math.max(20, cables[cIdx].lengthKm);
      const lenNorm = Math.max(0, Math.min(1, (Math.log10(km) - 1.3) / 3.35));
      for (const poly of densifiedPerCable[cIdx]) {
        const n = poly.length;
        const baseVertex = vCursor;

        for (let i = 0; i < n; i++) {
          const cur = poly[i];
          const prev = poly[Math.max(0, i - 1)];
          const next = poly[Math.min(n - 1, i + 1)];
          const along = n > 1 ? i / (n - 1) : 0;

          for (let s = 0; s < 2; s++) {
            const vi = vCursor;
            const v3 = vi * 3;
            positions[v3] = cur.x;
            positions[v3 + 1] = cur.y;
            positions[v3 + 2] = cur.z;

            prevs[v3] = prev.x;
            prevs[v3 + 1] = prev.y;
            prevs[v3 + 2] = prev.z;

            nexts[v3] = next.x;
            nexts[v3 + 1] = next.y;
            nexts[v3 + 2] = next.z;

            sides[vi] = s === 0 ? -1 : 1;
            alongs[vi] = along;
            cableIndices[vi] = cIdx;
            kinds[vi] = kindVal;
            lengthsNorm[vi] = lenNorm;
            vCursor++;
          }

          if (i < n - 1) {
            const a = baseVertex + i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            indices[iCursor++] = a;
            indices[iCursor++] = b;
            indices[iCursor++] = c;
            indices[iCursor++] = b;
            indices[iCursor++] = d;
            indices[iCursor++] = c;
          }
        }
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aPrev', new THREE.BufferAttribute(prevs, 3));
    this.geometry.setAttribute('aNext', new THREE.BufferAttribute(nexts, 3));
    this.geometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
    this.geometry.setAttribute('aAlong', new THREE.BufferAttribute(alongs, 1));
    this.geometry.setAttribute('aCableIndex', new THREE.BufferAttribute(cableIndices, 1));
    this.geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    this.geometry.setAttribute('aLengthNorm', new THREE.BufferAttribute(lengthsNorm, 1));
    this.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), CABLE_RADIUS + 0.05);

    const makeUniforms = (glowPass: number, pickMode: number, widthScale: number) => ({
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uWidthScale: { value: widthScale },
      uStateTex: { value: this.stateTex },
      uTexWidth: { value: STATE_TEX_WIDTH },
      uHasRoute: { value: 1 },
      uPickMode: { value: pickMode },
      uIntroProgress: { value: 1 },
      uReducedMotion: { value: 0 },
      uTime: { value: 0 },
      uOriginPos: { value: new THREE.Vector3() },
      uGlowPass: { value: glowPass },
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader: cableVertexShader,
      fragmentShader: cableFragmentShader,
      uniforms: makeUniforms(0, 0, 1.0),
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    this.glowMaterial = new THREE.ShaderMaterial({
      vertexShader: cableVertexShader,
      fragmentShader: cableFragmentShader,
      uniforms: makeUniforms(1, 0, 2.2),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    this.pickMaterial = new THREE.ShaderMaterial({
      vertexShader: cableVertexShader,
      fragmentShader: cableFragmentShader,
      uniforms: makeUniforms(0, 1, 1.0),
      transparent: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;

    this.glowMesh = new THREE.Mesh(this.geometry, this.glowMaterial);
    this.glowMesh.renderOrder = 6;
    this.glowMesh.frustumCulled = false;

    this.pickMesh = new THREE.Mesh(this.geometry, this.pickMaterial);
    this.pickMesh.frustumCulled = false;
  }

  updateStates(params: {
    severedIds: ReadonlySet<string>;
    routeCableIds: ReadonlySet<string>;
    hoveredCableId: string | null;
    selectedCableId: string | null;
    previewCableIds: ReadonlySet<string> | null;
    activeFilterLayer: StatLayer | null;
  }): void {
    const {
      severedIds,
      routeCableIds,
      hoveredCableId,
      selectedCableId,
      previewCableIds,
      activeFilterLayer,
    } = params;

    const hasRoute = routeCableIds.size > 0 ? 1 : 0;
    this.material.uniforms.uHasRoute.value = hasRoute;
    this.glowMaterial.uniforms.uHasRoute.value = hasRoute;

    for (let i = 0; i < this.cables.length; i++) {
      const id = this.cables[i].id;
      const isTerr = this.cableKinds[i] === 1;
      const isSevered = severedIds.has(id);
      const inRoute = routeCableIds.has(id);
      const isFocused = id === hoveredCableId || id === selectedCableId;
      const isPreview = previewCableIds?.has(id) ?? false;

      let vis = 255;
      if (activeFilterLayer && !inRoute) {
        if (activeFilterLayer === 'subsea' && isTerr) vis = 35;
        if (activeFilterLayer === 'terrestrial' && !isTerr) vis = 35;
        if (activeFilterLayer === 'stations' || activeFilterLayer === 'ixps') vis = 65;
      }

      const off = i * 4;
      this.stateData[off] = isSevered ? 255 : 0;
      this.stateData[off + 1] = isFocused ? 255 : isPreview ? 128 : 0;
      this.stateData[off + 2] = inRoute ? 255 : 0;
      this.stateData[off + 3] = vis;
    }

    this.stateTex.needsUpdate = true;
  }

  setOriginPos(lon: number, lat: number): void {
    const pos = lonLatToVec3(lon, lat, CABLE_RADIUS, new THREE.Vector3());
    this.material.uniforms.uOriginPos.value.copy(pos);
    this.glowMaterial.uniforms.uOriginPos.value.copy(pos);
  }

  setResolution(width: number, height: number): void {
    this.material.uniforms.uResolution.value.set(width, height);
    this.glowMaterial.uniforms.uResolution.value.set(width, height);
    this.pickMaterial.uniforms.uResolution.value.set(width, height);
  }

  updateFrame(timeSec: number, introProgress: number, reducedMotion: boolean): void {
    this.material.uniforms.uTime.value = timeSec;
    this.glowMaterial.uniforms.uTime.value = timeSec;
    this.material.uniforms.uIntroProgress.value = introProgress;
    this.glowMaterial.uniforms.uIntroProgress.value = introProgress;
    const rm = reducedMotion ? 1 : 0;
    this.material.uniforms.uReducedMotion.value = rm;
    this.glowMaterial.uniforms.uReducedMotion.value = rm;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.glowMaterial.dispose();
    this.pickMaterial.dispose();
    this.stateTex.dispose();
  }
}
