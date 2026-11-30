import * as THREE from 'three';
import { HUB_RADIUS, STATION_RADIUS } from '../../lib/constants';
import { lonLatToVec3 } from '../../lib/geo';
import type { GraphNode, Hub, StatLayer } from '../../types/atlas';
import { stationFragmentShader, stationVertexShader } from '../shaders/atlasShaders';

export class StationLayer {
  readonly points: THREE.Points;
  readonly pickPoints: THREE.Points;
  readonly ringGroup = new THREE.Group();

  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private pickMaterial: THREE.ShaderMaterial;

  private alphas: Float32Array;
  private states: Float32Array;
  private alphaAttr: THREE.BufferAttribute;
  private stateAttr: THREE.BufferAttribute;

  private stationNodes: GraphNode[];
  private hubs: Hub[];
  private stationOffset: number;
  private totalCount: number;
  private stationCableIds: Map<number, string[]>;

  getPickEndpointId(pickOffset: number): string | null {
    if (pickOffset < 0) return null;
    if (pickOffset < this.hubs.length) {
      return this.hubs[pickOffset]?.id ?? null;
    }
    const stIdx = pickOffset - this.stationOffset;
    return this.stationNodes[stIdx]?.stationId ?? null;
  }

  private originRing: THREE.Mesh;
  private destRing: THREE.Mesh;
  private ringGeo: THREE.RingGeometry;
  private ringMat: THREE.MeshBasicMaterial;
  private zAxis = new THREE.Vector3(0, 0, 1);
  private scratchNormal = new THREE.Vector3();

  constructor(
    hubs: Hub[],
    nodes: GraphNode[],
    stationCableIds: Map<number, string[]>,
  ) {
    this.hubs = hubs;
    this.stationNodes = nodes.filter((n) => n.kind === 'station');
    this.stationCableIds = stationCableIds;
    this.stationOffset = hubs.length;
    this.totalCount = hubs.length + this.stationNodes.length;

    const positions = new Float32Array(this.totalCount * 3);
    const sizes = new Float32Array(this.totalCount);
    this.alphas = new Float32Array(this.totalCount);
    const kinds = new Float32Array(this.totalCount);
    this.states = new Float32Array(this.totalCount);
    const indices = new Float32Array(this.totalCount);

    const v = new THREE.Vector3();

    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      lonLatToVec3(h.lon, h.lat, HUB_RADIUS, v);
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
      sizes[i] = 9.5;
      this.alphas[i] = 0.96;
      kinds[i] = 1;
      this.states[i] = 0;
      indices[i] = i;
    }

    for (let j = 0; j < this.stationNodes.length; j++) {
      const s = this.stationNodes[j];
      const idx = this.stationOffset + j;
      lonLatToVec3(s.lon, s.lat, STATION_RADIUS, v);
      positions[idx * 3] = v.x;
      positions[idx * 3 + 1] = v.y;
      positions[idx * 3 + 2] = v.z;
      sizes[idx] = 5.6;
      this.alphas[idx] = 0.88;
      kinds[idx] = 0;
      this.states[idx] = 0;
      indices[idx] = idx;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    this.stateAttr = new THREE.BufferAttribute(this.states, 1);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    this.geometry.setAttribute('aState', this.stateAttr);
    this.geometry.setAttribute('aIndex', new THREE.BufferAttribute(indices, 1));

    this.material = new THREE.ShaderMaterial({
      vertexShader: stationVertexShader,
      fragmentShader: stationFragmentShader,
      uniforms: {
        uPixelRatio: { value: 1 },
        uPickMode: { value: 0 },
        uIntroAlpha: { value: 1 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });

    this.pickMaterial = new THREE.ShaderMaterial({
      vertexShader: stationVertexShader,
      fragmentShader: stationFragmentShader,
      uniforms: {
        uPixelRatio: { value: 1 },
        uPickMode: { value: 1 },
        uIntroAlpha: { value: 1 },
      },
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 8;

    this.pickPoints = new THREE.Points(this.geometry, this.pickMaterial);

    // Subtle glowing halos hidden by default so endpoints shine cleanly via shader starlight cores
    this.ringGeo = new THREE.RingGeometry(0.011, 0.0155, 32);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#52B2FF',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.originRing = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.destRing = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.originRing.visible = false;
    this.destRing.visible = false;
    this.originRing.renderOrder = 9;
    this.destRing.renderOrder = 9;
    this.ringGroup.add(this.originRing, this.destRing);
  }

  updateStates(params: {
    originId: string;
    destId: string;
    severedIds: ReadonlySet<string>;
    reachableHubs: ReadonlySet<string>;
    activeFilterLayer: StatLayer | null;
  }): void {
    const { originId, destId, severedIds, reachableHubs, activeFilterLayer } = params;

    for (let i = 0; i < this.hubs.length; i++) {
      const h = this.hubs[i];
      const isEndpoint = h.id === originId || h.id === destId;
      const isIsolated = severedIds.size > 0 && !reachableHubs.has(h.id);
      this.states[i] = isIsolated ? 1 : isEndpoint ? 2 : 0;

      let alpha = isEndpoint ? 1.0 : 0.88;
      if (activeFilterLayer && !isEndpoint) {
        alpha = activeFilterLayer === 'ixps' ? 1.0 : 0.25;
      }
      this.alphas[i] = alpha;

      if (h.id === originId) {
        lonLatToVec3(h.lon, h.lat, HUB_RADIUS + 0.001, this.originRing.position);
        this.scratchNormal.copy(this.originRing.position).normalize();
        this.originRing.quaternion.setFromUnitVectors(this.zAxis, this.scratchNormal);
      }
      if (h.id === destId) {
        lonLatToVec3(h.lon, h.lat, HUB_RADIUS + 0.001, this.destRing.position);
        this.scratchNormal.copy(this.destRing.position).normalize();
        this.destRing.quaternion.setFromUnitVectors(this.zAxis, this.scratchNormal);
      }
    }

    for (let j = 0; j < this.stationNodes.length; j++) {
      const s = this.stationNodes[j];
      const idx = this.stationOffset + j;
      const isEndpoint = Boolean(s.stationId && (s.stationId === originId || s.stationId === destId));
      const adj = this.stationCableIds.get(s.id);
      let allSevered = false;
      if (severedIds.size > 0 && adj && adj.length > 0) {
        allSevered = adj.every((cid) => severedIds.has(cid));
      }
      this.states[idx] = allSevered ? 1 : isEndpoint ? 2 : 0;

      let alpha = isEndpoint ? 1.0 : allSevered ? 0.92 : 0.65;
      if (activeFilterLayer && !isEndpoint) {
        alpha = activeFilterLayer === 'stations' ? 0.95 : 0.16;
      }
      this.alphas[idx] = alpha;

      if (s.stationId && s.stationId === originId) {
        lonLatToVec3(s.lon, s.lat, STATION_RADIUS + 0.001, this.originRing.position);
        this.scratchNormal.copy(this.originRing.position).normalize();
        this.originRing.quaternion.setFromUnitVectors(this.zAxis, this.scratchNormal);
      }
      if (s.stationId && s.stationId === destId) {
        lonLatToVec3(s.lon, s.lat, STATION_RADIUS + 0.001, this.destRing.position);
        this.scratchNormal.copy(this.destRing.position).normalize();
        this.destRing.quaternion.setFromUnitVectors(this.zAxis, this.scratchNormal);
      }
    }

    this.alphaAttr.needsUpdate = true;
    this.stateAttr.needsUpdate = true;
  }

  setIntroAlpha(alpha: number): void {
    this.material.uniforms.uIntroAlpha.value = alpha;
  }

  updateFrame(timeSec: number, pixelRatio: number, reducedMotion: boolean): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
    this.pickMaterial.uniforms.uPixelRatio.value = pixelRatio;

    if (reducedMotion) {
      this.originRing.scale.set(1, 1, 1);
      this.destRing.scale.set(1, 1, 1);
      this.ringMat.opacity = 0.45;
    } else {
      const phase = (timeSec % 2.5) / 2.5;
      const scale = 1 + phase * 1.45;
      this.originRing.scale.set(scale, scale, 1);
      this.destRing.scale.set(scale, scale, 1);
      this.ringMat.opacity = (1 - phase) * 0.65;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.pickMaterial.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
