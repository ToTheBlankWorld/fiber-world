import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WaveController } from 'distortion-waves';
import { CableInspector } from './components/CableInspector';
import { CameraControls } from './components/CameraControls';
import { DestinationCallout } from './components/DestinationCallout';
import { DataErrorCard, ErrorBoundary, WebGLFallbackCard } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { MobileSheet } from './components/MobileSheet';
import { NetworkDock } from './components/NetworkDock';
import { RouteSelector } from './components/RouteSelector';
import { TelemetryPanel } from './components/TelemetryPanel';
import { Badge } from './components/ui/Badge';
import { Icon } from './components/ui/Icon';
import { VisuallyHidden } from './components/ui/VisuallyHidden';
import { Wordmark } from './components/Wordmark';
import { prefersReducedMotion } from './lib/animation';
import { formatInt, formatMs } from './lib/format';
import { loadAtlasDataset } from './lib/loader';
import { GlobeScene, type ScreenAnchor } from './scene/GlobeScene';
import { isRouteRerouted } from './state/selectors';
import { useAtlasStore } from './state/useAtlasStore';
import type { Cable } from './types/atlas';

function checkWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export const App: React.FC = () => {
  const dataset = useAtlasStore((s) => s.dataset);
  const loading = useAtlasStore((s) => s.loading);
  const loadError = useAtlasStore((s) => s.loadError);
  const webglError = useAtlasStore((s) => s.webglError);
  const introDone = useAtlasStore((s) => s.introDone);
  const originId = useAtlasStore((s) => s.originId);
  const destId = useAtlasStore((s) => s.destId);
  const currentRoute = useAtlasStore((s) => s.currentRoute);
  const baselineRoute = useAtlasStore((s) => s.baselineRoute);
  const severedIds = useAtlasStore((s) => s.severedIds);
  const selectedCableId = useAtlasStore((s) => s.selectedCableId);
  const hoveredCableId = useAtlasStore((s) => s.hoveredCableId);
  const hoveredScenarioId = useAtlasStore((s) => s.hoveredScenarioId);
  const hoveredStatLayer = useAtlasStore((s) => s.hoveredStatLayer);
  const pinnedStatLayer = useAtlasStore((s) => s.pinnedStatLayer);
  const pickerOpen = useAtlasStore((s) => s.pickerOpen);
  const mobileSheetExpanded = useAtlasStore((s) => s.mobileSheetExpanded);
  const announcement = useAtlasStore((s) => s.announcement);

  const initDataset = useAtlasStore((s) => s.initDataset);
  const setLoadError = useAtlasStore((s) => s.setLoadError);
  const setWebglError = useAtlasStore((s) => s.setWebglError);
  const setIntroDone = useAtlasStore((s) => s.setIntroDone);
  const setSelectedCable = useAtlasStore((s) => s.setSelectedCable);
  const setHoveredCable = useAtlasStore((s) => s.setHoveredCable);
  const setHoveredHub = useAtlasStore((s) => s.setHoveredHub);
  const setPickerOpen = useAtlasStore((s) => s.setPickerOpen);

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<GlobeScene | null>(null);
  const hoverPillRef = useRef<HTMLDivElement>(null);

  const destAnchorRef = useRef<ScreenAnchor>({ x: 0, y: 0, visible: false });
  const cableAnchorRef = useRef<ScreenAnchor>({ x: 0, y: 0, visible: false });
  const destListenersRef = useRef(new Set<(a: ScreenAnchor) => void>());
  const cableListenersRef = useRef(new Set<(a: ScreenAnchor) => void>());

  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [loaderGone, setLoaderGone] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [overGlobe, setOverGlobe] = useState(false);
  const [hoverPillCableId, setHoverPillCableId] = useState<string | null>(null);

  const prevRouteRef = useRef(currentRoute);
  const prevEndpointsRef = useRef(`${originId}->${destId}`);

  const registerDestUpdater = useCallback((fn: (a: ScreenAnchor) => void) => {
    destListenersRef.current.add(fn);
    return () => {
      destListenersRef.current.delete(fn);
    };
  }, []);

  const registerCableUpdater = useCallback((fn: (a: ScreenAnchor) => void) => {
    cableListenersRef.current.add(fn);
    return () => {
      cableListenersRef.current.delete(fn);
    };
  }, []);

  // Load dataset
  useEffect(() => {
    const ctrl = new AbortController();
    loadAtlasDataset(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) initDataset(data);
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) {
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => ctrl.abort();
  }, [initDataset, setLoadError]);

  // Mount Three.js GlobeScene once dataset is loaded
  useEffect(() => {
    if (!dataset || !currentRoute || !canvasWrapRef.current) return;
    if (!checkWebGLAvailable()) {
      setWebglError(true);
      return;
    }

    const reduced = prefersReducedMotion();
    let instance: GlobeScene;
    try {
      instance = new GlobeScene(
        canvasWrapRef.current,
        dataset,
        currentRoute,
        {
          onHoverCable: (cableId, cx, cy) => {
            const selId = useAtlasStore.getState().selectedCableId;
            const visibleId = cableId && cableId !== selId ? cableId : null;
            setHoverPillCableId(visibleId);
            setHoveredCable(cableId);
            if (hoverPillRef.current) {
              if (visibleId) {
                const left = Math.max(16, Math.min(window.innerWidth - 280, cx + 14));
                const top = Math.max(16, Math.min(window.innerHeight - 44, cy - 38));
                hoverPillRef.current.style.opacity = '1';
                hoverPillRef.current.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
              } else {
                hoverPillRef.current.style.opacity = '0';
              }
            }
          },
          onSelectCable: (cableId, cx, cy) => {
            setPickerOpen(null);
            setHoverPillCableId(null);
            if (hoverPillRef.current) hoverPillRef.current.style.opacity = '0';
            setSelectedCable(cableId, cx != null && cy != null ? { x: cx, y: cy } : null);
          },
          onHoverHub: (hubId) => {
            setHoveredHub(hubId);
          },
          onClickHub: (hubId) => {
            const state = useAtlasStore.getState();
            setPickerOpen(null);
            if (hubId === state.originId) {
              state.swapEndpoints();
            } else {
              state.setEndpoints(state.originId, hubId);
            }
          },
          onClickEmpty: () => {
            setSelectedCable(null);
            setPickerOpen(null);
          },
          onDragChange: (isDrag) => setDragging(isDrag),
          onGlobeHoverChange: (isOver) => setOverGlobe(isOver),
          onAnchorUpdate: (dAnchor, cAnchor) => {
            destAnchorRef.current = dAnchor;
            cableAnchorRef.current = cAnchor;
            for (const fn of destListenersRef.current) fn(dAnchor);
            for (const fn of cableListenersRef.current) fn(cAnchor);
          },
          onFirstFrame: () => setFirstFrameReady(true),
          onIntroComplete: () => setIntroDone(),
        },
        reduced,
      );
    } catch {
      setWebglError(true);
      return;
    }

    sceneRef.current = instance;

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMqChange = () => instance.setReducedMotion(mq.matches);
    mq?.addEventListener?.('change', onMqChange);

    return () => {
      mq?.removeEventListener?.('change', onMqChange);
      instance.dispose();
      sceneRef.current = null;
    };
    // Mount scene once when dataset arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset]);

  // Fade out loading screen once ready, and prewarm distortion-waves shaders + CSS cache on idle
  useEffect(() => {
    if (!loading && firstFrameReady) {
      const id = window.setTimeout(() => setLoaderGone(true), 420);
      const warmId = window.setTimeout(() => {
        if (prefersReducedMotion()) return;
        const root = document.createElement('div');
        const content = document.createElement('div');
        root.style.cssText =
          'position:fixed;left:-9999px;top:0;width:32px;height:32px;pointer-events:none;background:#0F1116;opacity:0;';
        content.textContent = '.';
        root.appendChild(content);
        document.body.appendChild(root);
        const ctrl = new WaveController(root, content);
        ctrl.update({ type: 'horizontal', palette: 'colorful', prewarm: false });
        ctrl
          .prepare()
          .catch(() => {})
          .finally(() => {
            ctrl.destroy();
            root.remove();
          });
      }, 650);
      return () => {
        window.clearTimeout(id);
        window.clearTimeout(warmId);
      };
    }
  }, [loading, firstFrameReady]);

  // Sync store changes to imperative GlobeScene
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const routeChanged = prevRouteRef.current !== currentRoute;
    const epKey = `${originId}->${destId}`;
    const endpointsChanged = prevEndpointsRef.current !== epKey;
    prevRouteRef.current = currentRoute;
    prevEndpointsRef.current = epKey;

    const rerouted = isRouteRerouted(currentRoute, baselineRoute);
    const activeFilterLayer = hoveredStatLayer ?? pinnedStatLayer;

    scene.syncRouteAndStates({
      originId,
      destId,
      route: currentRoute,
      severedIds,
      hoveredCableId,
      selectedCableId,
      hoveredScenarioId,
      activeFilterLayer,
      routeChanged,
      rerouted,
    });

    if (endpointsChanged && currentRoute) {
      scene.frameRoute(currentRoute);
    }
  }, [
    originId,
    destId,
    currentRoute,
    baselineRoute,
    severedIds,
    hoveredCableId,
    selectedCableId,
    hoveredScenarioId,
    hoveredStatLayer,
    pinnedStatLayer,
  ]);

  // Pause orbit controls when picker is open
  useEffect(() => {
    sceneRef.current?.setControlsEnabled(!pickerOpen);
  }, [pickerOpen]);

  // Dolly camera slightly when mobile sheet expands
  useEffect(() => {
    sceneRef.current?.setMobileSheetExpanded(mobileSheetExpanded);
  }, [mobileSheetExpanded]);

  const handleFrameRoute = useCallback(() => {
    sceneRef.current?.frameRoute(currentRoute);
  }, [currentRoute]);

  const handleFocusCable = useCallback((cable: Cable) => {
    sceneRef.current?.frameCable(cable);
  }, []);

  const handleZoomIn = useCallback(() => sceneRef.current?.zoomIn(), []);
  const handleZoomOut = useCallback(() => sceneRef.current?.zoomOut(), []);
  const handleResetView = useCallback(() => sceneRef.current?.resetView(), []);

  // Any keypress skips intro
  useEffect(() => {
    if (introDone) return;
    const onKey = () => sceneRef.current?.skipIntro();
    window.addEventListener('keydown', onKey, { once: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [introDone]);

  const hoverPillCable = hoverPillCableId ? dataset?.cableById.get(hoverPillCableId) : null;
  const isHoveringInteractive = Boolean(hoverPillCableId || hoveredCableId);

  const liveSummary = currentRoute
    ? currentRoute.status === 'isolated'
      ? `No viable path between ${currentRoute.fromHub.name} and ${currentRoute.toHub.name}. ${severedIds.size} cables severed.`
      : `Active route from ${currentRoute.fromHub.name} to ${currentRoute.toHub.name}. ${formatMs(currentRoute.rttMs)} ms round trip, ${formatInt(currentRoute.totalKm)} km, ${currentRoute.hops.length} hops.`
    : 'Loading global fiber network.';

  return (
    <ErrorBoundary>
      <main className="atlas-root">
        <div
          ref={canvasWrapRef}
          className={`atlas-canvas-wrap ${overGlobe ? 'is-over-globe' : ''} ${
            dragging ? 'is-dragging' : ''
          } ${isHoveringInteractive ? 'is-hovering' : ''}`}
          role="img"
          aria-label="Interactive 3D submarine and terrestrial optical fiber globe"
        >
          <VisuallyHidden>{liveSummary}</VisuallyHidden>
        </div>

        <div className="anchors-layer">
          <DestinationCallout
            anchorRef={destAnchorRef}
            registerUpdater={registerDestUpdater}
          />
          <CableInspector
            anchorRef={cableAnchorRef}
            registerUpdater={registerCableUpdater}
          />
        </div>

        <div
          ref={hoverPillRef}
          className="hover-pill"
          style={{ opacity: 0 }}
          aria-hidden="true"
        >
          {hoverPillCable && (
            <>
              <Icon
                name={hoverPillCable.kind === 'subsea' ? 'waveform' : 'metro'}
                size={14}
                className="hover-pill__icon"
              />
              <span className="hover-pill__name">{hoverPillCable.name}</span>
              <span className="hover-pill__meta tabular-nums">
                {formatInt(hoverPillCable.lengthKm)} km
                {hoverPillCable.rfs ? ` · ${hoverPillCable.rfs}` : ''}
              </span>
              {severedIds.has(hoverPillCable.id) && <Badge variant="fault">Fault</Badge>}
            </>
          )}
        </div>

        {!loading && !loadError && !webglError && (
          <div className={`hud-layer hud-intro ${firstFrameReady ? 'is-visible' : ''}`}>
            <Wordmark />
            <RouteSelector />
            <TelemetryPanel
              onFrameRoute={handleFrameRoute}
              onFocusCable={handleFocusCable}
            />
            <NetworkDock />
            <CameraControls
              onZoomOut={handleZoomOut}
              onZoomIn={handleZoomIn}
              onReset={handleResetView}
            />
            <MobileSheet
              onFrameRoute={handleFrameRoute}
              onFocusCable={handleFocusCable}
            />
          </div>
        )}

        <div className="visually-hidden" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {!loaderGone && !loadError && !webglError && (
          <LoadingScreen leaving={!loading && firstFrameReady} />
        )}
        {loadError && <DataErrorCard message={loadError} />}
        {webglError && <WebGLFallbackCard />}
      </main>
    </ErrorBoundary>
  );
};
