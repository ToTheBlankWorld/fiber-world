import * as THREE from 'three';
import { pulseBus } from '../lib/animation';
import { GLOBE_RADIUS, HUB_RADIUS } from '../lib/constants';
import { lonLatToVec3 } from '../lib/geo';
import { getHopForFraction } from '../state/selectors';
import type { AtlasDataset, Cable, Route, StatLayer } from '../types/atlas';
import { CableLayer } from './cables/CableLayer';
import { PulseLayer, SelectedCablePulse } from './cables/PulseLayer';
import { RouteLayer } from './cables/RouteLayer';
import { CameraRig } from './camera/CameraRig';
import { AtmosphereLayer } from './globe/Atmosphere';
import { GlobeBorders } from './globe/Borders';
import { GlobeMesh } from './globe/Globe';
import { StarsLayer } from './globe/Stars';
import { StationLayer } from './stations/StationLayer';

export interface ScreenAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneCallbacks {
  onHoverCable: (cableId: string | null, clientX: number, clientY: number) => void;
  onSelectCable: (cableId: string | null, clientX?: number, clientY?: number) => void;
  onHoverHub: (hubId: string | null, clientX: number, clientY: number) => void;
  onClickHub: (hubId: string) => void;
  onClickEmpty: () => void;
  onDragChange: (dragging: boolean) => void;
  onGlobeHoverChange: (overGlobe: boolean) => void;
  onAnchorUpdate: (destAnchor: ScreenAnchor, cableAnchor: ScreenAnchor) => void;
  onFirstFrame: () => void;
  onIntroComplete: () => void;
}

export class GlobeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private pickScene = new THREE.Scene();
  private pickTarget: THREE.WebGLRenderTarget;
  private pickPixel = new Uint8Array(4);
  private pickBlockerMesh: THREE.Mesh;
  private pickBlockerGeo: THREE.SphereGeometry;
  private pickBlockerMat: THREE.MeshBasicMaterial;

  private cameraRig: CameraRig;
  private globe: GlobeMesh;
  private borders: GlobeBorders;
  private atmosphere: AtmosphereLayer;
  private stars: StarsLayer;
  private cableLayer: CableLayer;
  private routeLayer: RouteLayer;
  private pulseLayer: PulseLayer;
  private selectedCablePulse: SelectedCablePulse;
  private stationLayer: StationLayer;

  private dataset: AtlasDataset;
  private callbacks: SceneCallbacks;
  private reducedMotion = false;
  private isMobile = false;

  private currentRoute: Route | null = null;
  private selectedCableId: string | null = null;
  private selectedClickWorldPos: THREE.Vector3 | null = null;
  private hoveredCableId: string | null = null;
  private hoveredHubId: string | null = null;

  private rafId = 0;
  private disposed = false;
  private firstFrameSent = false;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private introStarted = false;
  private introStartMs = performance.now();
  private introDone = false;
  private introDurationMs = 2100;

  // Pulse timer state
  private pulseTimeSec = 0;
  private pulsePausedUntilMs = 0;

  // Pointer & throttled picking
  private pointerInside = false;
  private pointerX = 0;
  private pointerY = 0;
  private lastPickMs = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private isPointerDragging = false;
  private needsPick = false;
  private overGlobe = false;
  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private unitSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLOBE_RADIUS * 1.015);
  private rayHitVec = new THREE.Vector3();

  // Reusable scratch vectors for anchor projection
  private scratchWorld = new THREE.Vector3();
  private scratchProj = new THREE.Vector3();
  private scratchCamDir = new THREE.Vector3();
  private resizeObserver: ResizeObserver;
  private abortCtrl = new AbortController();

  constructor(
    container: HTMLElement,
    dataset: AtlasDataset,
    initialRoute: Route,
    callbacks: SceneCallbacks,
    reducedMotion: boolean,
  ) {
    this.dataset = dataset;
    this.callbacks = callbacks;
    this.reducedMotion = reducedMotion;
    this.currentRoute = initialRoute;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.isMobile = width <= 900;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const dprCap = this.isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor('#0A0B0D', 1);
    container.appendChild(this.renderer.domElement);

    this.pickTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5)),
      { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true },
    );

    this.cameraRig = new CameraRig(this.renderer.domElement, width / height, this.isMobile);

    // Globe + Borders + Atmosphere + Stars
    const segW = this.isMobile ? 192 : 256;
    const segH = this.isMobile ? 128 : 256;
    this.globe = new GlobeMesh(segW, segH);
    this.borders = new GlobeBorders();
    this.atmosphere = new AtmosphereLayer();
    this.stars = new StarsLayer(this.isMobile ? 4800 : 8500);

    this.scene.add(this.globe.mesh);
    this.scene.add(this.borders.group);
    this.scene.add(this.atmosphere.group);
    this.scene.add(this.stars.points);

    // Cables, Route, Pulse
    this.cableLayer = new CableLayer(dataset.cables);
    this.cableLayer.setResolution(width, height);
    this.cableLayer.setOriginPos(initialRoute.fromHub.lon, initialRoute.fromHub.lat);
    this.routeLayer = new RouteLayer();
    this.routeLayer.setResolution(width, height);
    this.routeLayer.setRoute(initialRoute);
    this.pulseLayer = new PulseLayer();
    this.selectedCablePulse = new SelectedCablePulse();

    this.scene.add(this.cableLayer.mesh);
    this.scene.add(this.cableLayer.glowMesh);
    this.scene.add(this.routeLayer.mesh);
    this.scene.add(this.pulseLayer.group);
    this.scene.add(this.selectedCablePulse.points);

    // Stations & Hubs
    const stationCables = new Map<number, string[]>();
    for (const e of dataset.graph.edges) {
      if (e.kind === 'metro') continue;
      let list = stationCables.get(e.u);
      if (!list) {
        list = [];
        stationCables.set(e.u, list);
      }
      if (!list.includes(e.cableId)) list.push(e.cableId);
    }
    this.stationLayer = new StationLayer(dataset.hubs, dataset.graph.nodes, stationCables);
    this.scene.add(this.stationLayer.points);
    this.scene.add(this.stationLayer.ringGroup);

    // Pick scene (black globe occlusion blocker + pick meshes)
    this.pickBlockerGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 0.999, 64, 48);
    this.pickBlockerMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    this.pickBlockerMesh = new THREE.Mesh(this.pickBlockerGeo, this.pickBlockerMat);
    this.pickScene.add(this.pickBlockerMesh);
    this.pickScene.add(this.cableLayer.pickMesh);
    this.pickScene.add(this.stationLayer.pickPoints);

    // Initial state sync
    this.syncLayerStates({
      originId: initialRoute.fromHub.id,
      destId: initialRoute.toHub.id,
      route: initialRoute,
      severedIds: new Set(),
      hoveredCableId: null,
      selectedCableId: null,
      hoveredScenarioId: null,
      activeFilterLayer: null,
    });

    // Intro framing: hold dimmed & zoomed out until assets finish loading, then smoothly reveal
    if (this.reducedMotion) {
      this.introStarted = true;
      this.introDone = true;
      this.cameraRig.frameRoute(initialRoute, this.isMobile, 0, true);
      this.callbacks.onIntroComplete();
    } else {
      this.globe.setIntroAlpha(0);
      this.borders.setIntroAlpha(0);
      this.atmosphere.setIntroAlpha(0);
      this.stars.setIntroAlpha(0);
      this.stationLayer.setIntroAlpha(0);
      this.cameraRig.frameRoute(
        initialRoute,
        this.isMobile,
        0,
        true,
        this.isMobile ? 8.2 : 4.35,
        -0.42,
      );
    }

    // Load earth texture + borders asynchronously, then start opening reveal
    void Promise.all([
      this.globe.loadTexture('/data/earth-surface.png', this.renderer.capabilities.getMaxAnisotropy()),
      this.borders.load('/data/borders.json', this.abortCtrl.signal),
    ]).then(() => {
      if (this.disposed) return;
      if (!this.firstFrameSent) {
        this.firstFrameSent = true;
        this.callbacks.onFirstFrame();
      }
      if (!this.reducedMotion && !this.introStarted) {
        this.beginIntroReveal();
      }
    });

    // Bind pointer events
    this.bindEvents(this.renderer.domElement);

    // ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.handleResize(container));
    this.resizeObserver.observe(container);

    // Start render loop
    this.rafId = requestAnimationFrame(this.animate);
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced && !this.introDone) {
      this.skipIntro();
    }
  }

  private beginIntroReveal(): void {
    this.introStarted = true;
    this.introStartMs = performance.now();
    this.cameraRig.frameRoute(
      this.currentRoute,
      this.isMobile,
      this.introDurationMs,
      false,
      this.isMobile ? 8.2 : 4.35,
      -0.42,
    );
  }

  skipIntro(): void {
    if (this.introDone) return;
    this.introStarted = true;
    this.introDone = true;
    this.globe.setIntroAlpha(1);
    this.borders.setIntroAlpha(1);
    this.atmosphere.setIntroAlpha(1);
    this.stars.setIntroAlpha(1);
    this.stationLayer.setIntroAlpha(1);
    this.callbacks.onIntroComplete();
  }

  setControlsEnabled(enabled: boolean): void {
    this.cameraRig.setEnabled(enabled);
  }

  setMobileSheetExpanded(expanded: boolean): void {
    this.cameraRig.setMobileSheetExpanded(expanded, this.isMobile, this.reducedMotion);
  }

  zoomIn(): void {
    this.skipIntro();
    this.cameraRig.zoomBy(0.85, this.reducedMotion);
  }

  zoomOut(): void {
    this.skipIntro();
    this.cameraRig.zoomBy(1.15, this.reducedMotion);
  }

  resetView(): void {
    this.skipIntro();
    this.cameraRig.reset(this.currentRoute, this.isMobile, this.reducedMotion);
  }

  frameRoute(route: Route | null): void {
    this.currentRoute = route;
    this.cameraRig.frameRoute(route, this.isMobile, 900, this.reducedMotion);
  }

  frameCable(cable: Cable): void {
    this.selectedClickWorldPos = null;
    this.cameraRig.frameCable(cable, this.isMobile, this.reducedMotion);
  }

  syncRouteAndStates(params: {
    originId: string;
    destId: string;
    route: Route | null;
    severedIds: ReadonlySet<string>;
    hoveredCableId: string | null;
    selectedCableId: string | null;
    hoveredScenarioId: string | null;
    activeFilterLayer: StatLayer | null;
    routeChanged: boolean;
    rerouted: boolean;
  }): void {
    const prevSelected = this.selectedCableId;
    this.selectedCableId = params.selectedCableId;
    this.hoveredCableId = params.hoveredCableId;

    if (prevSelected !== params.selectedCableId) {
      if (!params.selectedCableId) {
        this.selectedClickWorldPos = null;
      }
      const selCable = params.selectedCableId
        ? (this.dataset.cableById.get(params.selectedCableId) ?? null)
        : null;
      this.selectedCablePulse.setCable(selCable);
    }

    if (params.routeChanged) {
      this.currentRoute = params.route;
      if (params.route) {
        this.cableLayer.setOriginPos(params.route.fromHub.lon, params.route.fromHub.lat);
      }
      this.routeLayer.setRoute(params.route);
      this.pulseTimeSec = 0;
      if (params.rerouted) {
        this.pulsePausedUntilMs = performance.now() + 250;
      }
    }

    this.syncLayerStates(params);
  }

  private syncLayerStates(params: {
    originId: string;
    destId: string;
    route: Route | null;
    severedIds: ReadonlySet<string>;
    hoveredCableId: string | null;
    selectedCableId: string | null;
    hoveredScenarioId: string | null;
    activeFilterLayer: StatLayer | null;
  }): void {
    const routeCableIds = new Set<string>(params.route?.cableIds ?? []);
    const previewCableIds = params.hoveredScenarioId
      ? (this.dataset.scenarioCableMap.get(params.hoveredScenarioId) ?? null)
      : null;

    this.cableLayer.updateStates({
      severedIds: params.severedIds,
      routeCableIds,
      hoveredCableId: params.hoveredCableId,
      selectedCableId: params.selectedCableId,
      previewCableIds,
      activeFilterLayer: params.activeFilterLayer,
    });

    // Compute reachable hubs for isolated station/hub visual state
    const reachableHubs = new Set<string>([params.originId]);
    if (params.severedIds.size > 0) {
      const adj = new Map<number, number[]>();
      for (const e of this.dataset.graph.edges) {
        if (e.kind !== 'metro' && params.severedIds.has(e.cableId)) continue;
        let list = adj.get(e.u);
        if (!list) {
          list = [];
          adj.set(e.u, list);
        }
        list.push(e.v);
      }
      const start = this.dataset.hubNodeMap.get(params.originId);
      if (start !== undefined) {
        const visited = new Set<number>([start]);
        const q = [start];
        for (let i = 0; i < q.length; i++) {
          const u = q[i];
          const node = this.dataset.graph.nodes[u];
          if (node?.kind === 'hub' && node.cityId) reachableHubs.add(node.cityId);
          for (const v of adj.get(u) ?? []) {
            if (!visited.has(v)) {
              visited.add(v);
              q.push(v);
            }
          }
        }
      }
    } else {
      for (const h of this.dataset.hubs) reachableHubs.add(h.id);
    }

    this.stationLayer.updateStates({
      originId: params.originId,
      destId: params.destId,
      severedIds: params.severedIds,
      reachableHubs,
      activeFilterLayer: params.activeFilterLayer,
    });
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    const onPointerDown = (e: PointerEvent) => {
      this.skipIntro();
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      this.isPointerDragging = false;
      this.callbacks.onDragChange(true);
    };

    const onPointerMove = (e: PointerEvent) => {
      this.pointerInside = true;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      if (e.buttons > 0 && Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 4) {
        this.isPointerDragging = true;
      }

      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.targetParallaxX = nx;
        this.targetParallaxY = ny;
        this.pointerNdc.set(nx, ny);
        this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
        const hitsGlobe = this.raycaster.ray.intersectSphere(this.unitSphere, this.rayHitVec) !== null;
        if (hitsGlobe !== this.overGlobe) {
          this.overGlobe = hitsGlobe;
          this.callbacks.onGlobeHoverChange(hitsGlobe);
        }
      }

      this.needsPick = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      this.callbacks.onDragChange(false);
      const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (moved <= 5 && !this.isPointerDragging) {
        const hit = this.runPickAt(e.clientX, e.clientY);
        if (hit.hubId) {
          this.selectedClickWorldPos = null;
          this.callbacks.onClickHub(hit.hubId);
        } else if (hit.cableId) {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            this.pointerNdc.set(nx, ny);
            this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
            if (this.raycaster.ray.intersectSphere(this.unitSphere, this.rayHitVec)) {
              this.selectedClickWorldPos = this.rayHitVec.clone();
            } else {
              this.selectedClickWorldPos = null;
            }
          }
          this.callbacks.onSelectCable(hit.cableId, e.clientX, e.clientY);
        } else {
          this.selectedClickWorldPos = null;
          this.callbacks.onClickEmpty();
        }
      }
      this.isPointerDragging = false;
    };

    const onPointerLeave = () => {
      this.pointerInside = false;
      this.needsPick = false;
      this.targetParallaxX = 0;
      this.targetParallaxY = 0;
      if (this.overGlobe) {
        this.overGlobe = false;
        this.callbacks.onGlobeHoverChange(false);
      }
      this.callbacks.onDragChange(false);
      if (this.hoveredCableId) {
        this.hoveredCableId = null;
        this.callbacks.onHoverCable(null, 0, 0);
      }
      if (this.hoveredHubId) {
        this.hoveredHubId = null;
        this.callbacks.onHoverHub(null, 0, 0);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
  }

  private runPickAt(clientX: number, clientY: number): { cableId: string | null; hubId: string | null } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { cableId: null, hubId: null };
    const nx = (clientX - rect.left) / rect.width;
    const ny = 1 - (clientY - rect.top) / rect.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return { cableId: null, hubId: null };

    const px = Math.min(this.pickTarget.width - 1, Math.max(0, Math.floor(nx * this.pickTarget.width)));
    const py = Math.min(this.pickTarget.height - 1, Math.max(0, Math.floor(ny * this.pickTarget.height)));

    const prevTarget = this.renderer.getRenderTarget();
    const prevClear = this.renderer.getClearColor(new THREE.Color());
    const prevAlpha = this.renderer.getClearAlpha();

    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(this.pickScene, this.cameraRig.camera);
    this.renderer.readRenderTargetPixels(this.pickTarget, px, py, 1, 1, this.pickPixel);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.setClearColor(prevClear, prevAlpha);

    const id = this.pickPixel[0] + this.pickPixel[1] * 256 + this.pickPixel[2] * 65536;
    if (id === 0) return { cableId: null, hubId: null };
    if (id >= 10000) {
      const endpointId = this.stationLayer.getPickEndpointId(id - 10000);
      return { cableId: null, hubId: endpointId };
    }
    const cable = this.dataset.cables[id - 1];
    return { cableId: cable?.id ?? null, hubId: null };
  }

  private handleResize(container: HTMLElement): void {
    if (this.disposed) return;
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.isMobile = width <= 900;

    const dprCap = this.isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height);
    this.pickTarget.setSize(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5)),
    );

    this.cameraRig.setAspect(width / height);
    this.cableLayer.setResolution(width, height);
    this.routeLayer.setResolution(width, height);
  }

  private projectWorldAnchor(worldPos: THREE.Vector3, camDir: THREE.Vector3): ScreenAnchor {
    this.scratchProj.copy(worldPos).normalize();
    // Hide anchor when on the back hemisphere of the globe
    if (this.scratchProj.dot(camDir) < 0.08) {
      return { x: 0, y: 0, visible: false };
    }
    this.scratchProj.copy(worldPos).project(this.cameraRig.camera);
    if (this.scratchProj.z > 1) return { x: 0, y: 0, visible: false };

    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = (this.scratchProj.x * 0.5 + 0.5) * rect.width;
    const y = (-this.scratchProj.y * 0.5 + 0.5) * rect.height;
    return { x, y, visible: true };
  }

  private animate = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const timeSec = (nowMs - this.startTimeMs) / 1000;
    const pixelRatio = this.renderer.getPixelRatio();

    // Intro progression
    let introProgress = 1;
    if (!this.introDone) {
      if (!this.introStarted) {
        introProgress = 0;
      } else {
        const elapsed = nowMs - this.introStartMs;
        const globeFade = Math.min(1, elapsed / 1150);
        const easedFade = 1 - Math.pow(1 - globeFade, 2.4);
        this.globe.setIntroAlpha(easedFade);
        this.borders.setIntroAlpha(easedFade);
        this.stars.setIntroAlpha(Math.min(1, elapsed / 700));
        this.atmosphere.setIntroAlpha(Math.min(1, elapsed / 1300));
        this.stationLayer.setIntroAlpha(Math.min(1, Math.max(0, (elapsed - 200) / 900)));

        // Cable radial ignition wave runs 150ms -> 1850ms
        introProgress = Math.max(0, Math.min(1, (elapsed - 150) / 1700));
        if (elapsed >= this.introDurationMs) {
          this.introDone = true;
          this.globe.setIntroAlpha(1);
          this.borders.setIntroAlpha(1);
          this.atmosphere.setIntroAlpha(1);
          this.stars.setIntroAlpha(1);
          this.stationLayer.setIntroAlpha(1);
          this.callbacks.onIntroComplete();
        }
      }
    }

    // Camera & controls + zoom-responsive map details (states/borders/coastlines)
    this.cameraRig.update(nowMs, dtSec, this.introDone && !this.reducedMotion);
    this.borders.updateZoom(this.cameraRig.camera.position.length());

    // Subtle deep-space parallax when moving cursor
    if (!this.reducedMotion) {
      const lerpFactor = Math.min(1, dtSec * 4.0);
      this.parallaxX += (this.targetParallaxX - this.parallaxX) * lerpFactor;
      this.parallaxY += (this.targetParallaxY - this.parallaxY) * lerpFactor;
      this.stars.setParallax(this.parallaxX, this.parallaxY);
    }

    // Stars & Cables uniforms
    this.stars.update(timeSec, pixelRatio, this.reducedMotion);
    this.cableLayer.updateFrame(timeSec, introProgress, this.reducedMotion);
    this.stationLayer.updateFrame(timeSec, pixelRatio, this.reducedMotion);

    // Comet Pulse & Live Telemetry Bus (starts once intro wave illuminates the network)
    const route = this.currentRoute;
    const pulseReady = this.introDone || introProgress >= 0.75;
    if (route && route.status === 'ok' && route.sampledRoute.length >= 2) {
      const legDuration = Math.max(2.4, Math.min(5.0, 2.2 + route.totalKm / 12000));
      if (!this.reducedMotion && pulseReady && nowMs >= this.pulsePausedUntilMs) {
        this.pulseTimeSec += dtSec;
      }
      const cycle = legDuration * 2;
      const inCycle = this.reducedMotion ? legDuration * 0.6 : this.pulseTimeSec % cycle;
      const isOutbound = inCycle < legDuration;
      const legT = isOutbound ? inCycle / legDuration : (inCycle - legDuration) / legDuration;
      const progress = isOutbound ? legT : 1 - legT;

      const liveMs = isOutbound
        ? route.oneWayMs * legT
        : route.rttMs - route.oneWayMs * legT;

      const activeHopIndex = getHopForFraction(route.hops, progress);
      let segVel = route.effectiveVelocityKmS;
      if (route.segmentSpeeds.length > 0) {
        const idx = Math.min(
          route.segmentSpeeds.length - 1,
          Math.max(0, Math.floor(progress * route.segmentSpeeds.length)),
        );
        segVel = route.segmentSpeeds[idx].effectiveKmS;
      }
      const pctC = (segVel / 299792.458) * 100;

      // Impact flare right as outbound hits 1.0 or return hits 0.0
      const impactWindow = 0.14;
      let impactProgress = -1;
      if (!this.reducedMotion) {
        if (!isOutbound && legT < impactWindow) impactProgress = legT / impactWindow;
        else if (isOutbound && legT < impactWindow && this.pulseTimeSec > legDuration) {
          impactProgress = legT / impactWindow;
        }
      }

      this.pulseLayer.update(
        this.routeLayer,
        progress,
        isOutbound ? 'outbound' : 'return',
        pixelRatio,
        !this.reducedMotion && pulseReady,
        impactProgress,
      );

      pulseBus.emit({
        active: true,
        progress,
        leg: isOutbound ? 'outbound' : 'return',
        liveMs,
        effectiveKmS: segVel,
        percentC: pctC,
        activeHopIndex,
      });
    } else {
      this.pulseLayer.update(this.routeLayer, 0, 'outbound', pixelRatio, false, -1);
      pulseBus.emit({
        active: false,
        progress: 0,
        leg: 'outbound',
        liveMs: 0,
        effectiveKmS: 0,
        percentC: 0,
        activeHopIndex: -1,
      });
    }

    this.selectedCablePulse.update(timeSec, pixelRatio, this.reducedMotion);

    // Throttled 30Hz GPU picking
    if (this.pointerInside && this.needsPick && !this.isPointerDragging && nowMs - this.lastPickMs >= 33) {
      this.lastPickMs = nowMs;
      this.needsPick = false;
      const hit = this.runPickAt(this.pointerX, this.pointerY);
      if (hit.hubId !== this.hoveredHubId) {
        this.hoveredHubId = hit.hubId;
        this.callbacks.onHoverHub(hit.hubId, this.pointerX, this.pointerY);
      } else if (hit.hubId) {
        this.callbacks.onHoverHub(hit.hubId, this.pointerX, this.pointerY);
      }

      const nextCable = hit.hubId ? null : hit.cableId;
      if (nextCable !== this.hoveredCableId) {
        this.hoveredCableId = nextCable;
        this.callbacks.onHoverCable(nextCable, this.pointerX, this.pointerY);
      } else if (nextCable) {
        this.callbacks.onHoverCable(nextCable, this.pointerX, this.pointerY);
      }
    }

    // Render main frame
    this.renderer.render(this.scene, this.cameraRig.camera);

    // Project anchors (DestinationCallout + CableInspector)
    this.scratchCamDir.copy(this.cameraRig.camera.position).normalize();
    let destAnchor: ScreenAnchor = { x: 0, y: 0, visible: false };
    if (route) {
      lonLatToVec3(route.toHub.lon, route.toHub.lat, HUB_RADIUS, this.scratchWorld);
      destAnchor = this.projectWorldAnchor(this.scratchWorld, this.scratchCamDir);
    }

    let cableAnchor: ScreenAnchor = { x: 0, y: 0, visible: false };
    const inspectId = this.selectedCableId ?? this.hoveredCableId;
    if (inspectId) {
      const worldPt =
        inspectId === this.selectedCableId && this.selectedClickWorldPos
          ? this.selectedClickWorldPos
          : this.cableLayer.cableMidpoints.get(inspectId);
      if (worldPt) {
        cableAnchor = this.projectWorldAnchor(worldPt, this.scratchCamDir);
      }
    }

    this.callbacks.onAnchorUpdate(destAnchor, cableAnchor);

    if (!this.firstFrameSent) {
      this.firstFrameSent = true;
      this.callbacks.onFirstFrame();
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.abortCtrl.abort();
    this.resizeObserver.disconnect();
    this.pickTarget.dispose();
    this.pickBlockerGeo.dispose();
    this.pickBlockerMat.dispose();
    this.globe.dispose();
    this.borders.dispose();
    this.atmosphere.dispose();
    this.stars.dispose();
    this.cableLayer.dispose();
    this.routeLayer.dispose();
    this.pulseLayer.dispose();
    this.selectedCablePulse.dispose();
    this.stationLayer.dispose();
    this.cameraRig.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
