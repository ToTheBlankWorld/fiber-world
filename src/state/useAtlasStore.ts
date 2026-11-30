import { create } from 'zustand';
import type { AtlasDataset, NetworkStats, Route, StatLayer } from '../types/atlas';
import { DEFAULT_DEST_ID, DEFAULT_ORIGIN_ID } from '../lib/constants';
import { formatInt, formatMs } from '../lib/format';
import { RoutingEngine } from '../lib/routing';

export interface FaultWaveEvent {
  cableIds: string[];
  timestamp: number;
}

interface AtlasState {
  dataset: AtlasDataset | null;
  engine: RoutingEngine | null;
  loading: boolean;
  loadError: string | null;
  webglError: boolean;
  introDone: boolean;

  originId: string;
  destId: string;
  baselineRoute: Route | null;
  currentRoute: Route | null;
  stats: NetworkStats | null;

  activeScenarioIds: Set<string>;
  manualSeveredIds: Set<string>;
  repairedOverrideIds: Set<string>;
  severedIds: Set<string>;
  lastFaultWave: FaultWaveEvent | null;

  selectedCableId: string | null;
  cableClickPos: { x: number; y: number } | null;
  cableWaveSeq: number;
  hoveredCableId: string | null;
  hoveredHubId: string | null;
  hoveredScenarioId: string | null;
  hoveredStatLayer: StatLayer | null;
  pinnedStatLayer: StatLayer | null;

  pickerOpen: 'origin' | 'dest' | null;
  scenarioMenuOpen: boolean;
  tracerouteCollapsed: boolean;
  mobileSheetExpanded: boolean;
  mobileTab: 'route' | 'network';

  announcement: string;

  initDataset: (dataset: AtlasDataset) => void;
  setLoadError: (msg: string) => void;
  setWebglError: (flag: boolean) => void;
  setIntroDone: () => void;

  setEndpoints: (originId: string, destId: string) => void;
  swapEndpoints: () => void;
  severCable: (cableId: string) => void;
  repairCable: (cableId: string) => void;
  toggleScenario: (scenarioId: string) => void;
  restoreAll: () => void;

  setSelectedCable: (cableId: string | null, clickPos?: { x: number; y: number } | null) => void;
  setHoveredCable: (cableId: string | null) => void;
  setHoveredHub: (hubId: string | null) => void;
  setHoveredScenario: (scenarioId: string | null) => void;
  setHoveredStatLayer: (layer: StatLayer | null) => void;
  togglePinnedStatLayer: (layer: StatLayer) => void;

  setPickerOpen: (which: 'origin' | 'dest' | null) => void;
  setScenarioMenuOpen: (open: boolean) => void;
  setTracerouteCollapsed: (collapsed: boolean) => void;
  setMobileSheetExpanded: (expanded: boolean) => void;
  setMobileTab: (tab: 'route' | 'network') => void;
}

const EMPTY_SET = new Set<string>();

function computeSeveredUnion(
  dataset: AtlasDataset,
  activeScenarioIds: ReadonlySet<string>,
  manualSeveredIds: ReadonlySet<string>,
  repairedOverrideIds: ReadonlySet<string>,
): Set<string> {
  const union = new Set<string>(manualSeveredIds);
  for (const sId of activeScenarioIds) {
    const cSet = dataset.scenarioCableMap.get(sId);
    if (cSet) {
      for (const cid of cSet) {
        if (!repairedOverrideIds.has(cid)) union.add(cid);
      }
    }
  }
  return union;
}

function buildRouteAnnouncement(route: Route, baseline: Route | null): string {
  if (route.status === 'isolated') {
    return `No viable path from ${route.fromHub.name} to ${route.toHub.name}.`;
  }
  const delta = baseline && baseline.status === 'ok' ? route.oneWayMs - baseline.oneWayMs : 0;
  const rerouteNote =
    delta >= 0.05 ? ` Route rerouted, plus ${formatMs(delta)} milliseconds.` : '';
  return `Route ${route.fromHub.name} to ${route.toHub.name}. ${formatMs(route.rttMs)} milliseconds round trip. ${formatInt(route.totalKm)} kilometers. ${route.hops.length} hops.${rerouteNote}`;
}

export const useAtlasStore = create<AtlasState>((set, get) => ({
  dataset: null,
  engine: null,
  loading: true,
  loadError: null,
  webglError: false,
  introDone: false,

  originId: DEFAULT_ORIGIN_ID,
  destId: DEFAULT_DEST_ID,
  baselineRoute: null,
  currentRoute: null,
  stats: null,

  activeScenarioIds: new Set<string>(),
  manualSeveredIds: new Set<string>(),
  repairedOverrideIds: new Set<string>(),
  severedIds: new Set<string>(),
  lastFaultWave: null,

  selectedCableId: null,
  cableClickPos: null,
  cableWaveSeq: 0,
  hoveredCableId: null,
  hoveredHubId: null,
  hoveredScenarioId: null,
  hoveredStatLayer: null,
  pinnedStatLayer: null,

  pickerOpen: null,
  scenarioMenuOpen: false,
  tracerouteCollapsed: false,
  mobileSheetExpanded: false,
  mobileTab: 'route',

  announcement: '',

  initDataset: (dataset) => {
    const engine = new RoutingEngine(dataset);
    const baseline = engine.computeRoute(DEFAULT_ORIGIN_ID, DEFAULT_DEST_ID, EMPTY_SET);
    const stats = engine.computeStats(DEFAULT_ORIGIN_ID, EMPTY_SET);
    set({
      dataset,
      engine,
      loading: false,
      loadError: null,
      baselineRoute: baseline,
      currentRoute: baseline,
      stats,
      announcement: buildRouteAnnouncement(baseline, baseline),
    });
  },

  setLoadError: (msg) => set({ loadError: msg, loading: false }),
  setWebglError: (flag) => set({ webglError: flag, loading: false }),
  setIntroDone: () => set({ introDone: true }),

  setEndpoints: (originId, destId) => {
    const { engine, severedIds } = get();
    if (!engine || originId === destId) return;
    const baseline = engine.computeRoute(originId, destId, EMPTY_SET);
    const current =
      severedIds.size === 0 ? baseline : engine.computeRoute(originId, destId, severedIds);
    const stats = engine.computeStats(originId, severedIds);
    set({
      originId,
      destId,
      baselineRoute: baseline,
      currentRoute: current,
      stats,
      pickerOpen: null,
      announcement: buildRouteAnnouncement(current, baseline),
    });
  },

  swapEndpoints: () => {
    const { originId, destId, setEndpoints } = get();
    setEndpoints(destId, originId);
  },

  severCable: (cableId) => {
    const {
      dataset,
      engine,
      originId,
      destId,
      activeScenarioIds,
      manualSeveredIds,
      repairedOverrideIds,
      baselineRoute,
    } = get();
    if (!dataset || !engine) return;
    const nextManual = new Set(manualSeveredIds);
    nextManual.add(cableId);
    const nextOverride = new Set(repairedOverrideIds);
    nextOverride.delete(cableId);
    const severedIds = computeSeveredUnion(dataset, activeScenarioIds, nextManual, nextOverride);
    const current = engine.computeRoute(originId, destId, severedIds);
    const stats = engine.computeStats(originId, severedIds);
    const cable = dataset.cableById.get(cableId);
    set({
      manualSeveredIds: nextManual,
      repairedOverrideIds: nextOverride,
      severedIds,
      currentRoute: current,
      stats,
      lastFaultWave: { cableIds: [cableId], timestamp: performance.now() },
      announcement: `${cable?.name ?? 'Cable'} severed. ${buildRouteAnnouncement(current, baselineRoute)}`,
    });
  },

  repairCable: (cableId) => {
    const {
      dataset,
      engine,
      originId,
      destId,
      activeScenarioIds,
      manualSeveredIds,
      repairedOverrideIds,
      baselineRoute,
    } = get();
    if (!dataset || !engine) return;
    const nextManual = new Set(manualSeveredIds);
    nextManual.delete(cableId);
    const nextOverride = new Set(repairedOverrideIds);
    nextOverride.add(cableId);
    const severedIds = computeSeveredUnion(dataset, activeScenarioIds, nextManual, nextOverride);
    const current =
      severedIds.size === 0 ? baselineRoute : engine.computeRoute(originId, destId, severedIds);
    const stats = engine.computeStats(originId, severedIds);
    const cable = dataset.cableById.get(cableId);
    set({
      manualSeveredIds: nextManual,
      repairedOverrideIds: nextOverride,
      severedIds,
      currentRoute: current,
      stats,
      announcement: `${cable?.name ?? 'Cable'} repaired. ${
        current ? buildRouteAnnouncement(current, baselineRoute) : ''
      }`,
    });
  },

  toggleScenario: (scenarioId) => {
    const {
      dataset,
      engine,
      originId,
      destId,
      activeScenarioIds,
      manualSeveredIds,
      repairedOverrideIds,
      baselineRoute,
    } = get();
    if (!dataset || !engine) return;
    const nextScenarios = new Set(activeScenarioIds);
    const activating = !nextScenarios.has(scenarioId);
    const nextOverride = new Set(repairedOverrideIds);
    const affected = Array.from(dataset.scenarioCableMap.get(scenarioId) ?? []);
    if (activating) {
      nextScenarios.add(scenarioId);
      for (const cid of affected) nextOverride.delete(cid);
    } else {
      nextScenarios.delete(scenarioId);
    }
    const severedIds = computeSeveredUnion(dataset, nextScenarios, manualSeveredIds, nextOverride);
    const current =
      severedIds.size === 0 ? baselineRoute : engine.computeRoute(originId, destId, severedIds);
    const stats = engine.computeStats(originId, severedIds);
    const scenario = dataset.scenarios.find((s) => s.id === scenarioId);
    set({
      activeScenarioIds: nextScenarios,
      repairedOverrideIds: nextOverride,
      severedIds,
      currentRoute: current,
      stats,
      lastFaultWave: activating ? { cableIds: affected, timestamp: performance.now() } : null,
      announcement: `${scenario?.label ?? 'Scenario'} ${activating ? 'applied' : 'removed'}. ${severedIds.size} cables severed. ${
        current ? buildRouteAnnouncement(current, baselineRoute) : ''
      }`,
    });
  },

  restoreAll: () => {
    const { engine, originId, baselineRoute } = get();
    if (!engine) return;
    const stats = engine.computeStats(originId, EMPTY_SET);
    set({
      activeScenarioIds: new Set<string>(),
      manualSeveredIds: new Set<string>(),
      repairedOverrideIds: new Set<string>(),
      severedIds: new Set<string>(),
      currentRoute: baselineRoute,
      stats,
      lastFaultWave: null,
      announcement: `All links restored. ${
        baselineRoute ? buildRouteAnnouncement(baselineRoute, baselineRoute) : ''
      }`,
    });
  },

  setSelectedCable: (cableId, clickPos = null) =>
    set((s) => ({
      selectedCableId: cableId,
      cableClickPos: cableId ? (clickPos ?? null) : null,
      cableWaveSeq: cableId ? s.cableWaveSeq + 1 : s.cableWaveSeq,
    })),
  setHoveredCable: (cableId) => set({ hoveredCableId: cableId }),
  setHoveredHub: (hubId) => set({ hoveredHubId: hubId }),
  setHoveredScenario: (scenarioId) => set({ hoveredScenarioId: scenarioId }),
  setHoveredStatLayer: (layer) => set({ hoveredStatLayer: layer }),
  togglePinnedStatLayer: (layer) =>
    set((s) => ({ pinnedStatLayer: s.pinnedStatLayer === layer ? null : layer })),

  setPickerOpen: (which) => set({ pickerOpen: which }),
  setScenarioMenuOpen: (open) => set({ scenarioMenuOpen: open }),
  setTracerouteCollapsed: (collapsed) => set({ tracerouteCollapsed: collapsed }),
  setMobileSheetExpanded: (expanded) => set({ mobileSheetExpanded: expanded }),
  setMobileTab: (tab) => set({ mobileTab: tab }),
}));
