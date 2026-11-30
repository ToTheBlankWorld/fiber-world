import React, { useEffect, useRef } from 'react';
import { pulseBus } from '../lib/animation';
import { formatInt, formatMs } from '../lib/format';
import { getRouteRerouteDeltaMs, isRouteRerouted } from '../state/selectors';
import { useAtlasStore } from '../state/useAtlasStore';
import type { Cable } from '../types/atlas';
import { StatsGrid } from './NetworkDock';
import { ScenarioMenu } from './ScenarioMenu';
import { Traceroute } from './Traceroute';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Chip } from './ui/Chip';
import { Icon } from './ui/Icon';
import { VelocitySpark } from './VelocitySpark';

interface MobileSheetProps {
  onFrameRoute: () => void;
  onFocusCable: (cable: Cable) => void;
}

export const MobileSheet: React.FC<MobileSheetProps> = ({
  onFrameRoute,
  onFocusCable,
}) => {
  const currentRoute = useAtlasStore((s) => s.currentRoute);
  const baselineRoute = useAtlasStore((s) => s.baselineRoute);
  const severedIds = useAtlasStore((s) => s.severedIds);
  const activeScenarioIds = useAtlasStore((s) => s.activeScenarioIds);
  const mobileSheetExpanded = useAtlasStore((s) => s.mobileSheetExpanded);
  const setMobileSheetExpanded = useAtlasStore((s) => s.setMobileSheetExpanded);
  const mobileTab = useAtlasStore((s) => s.mobileTab);
  const setMobileTab = useAtlasStore((s) => s.setMobileTab);
  const restoreAll = useAtlasStore((s) => s.restoreAll);

  const sheetRef = useRef<HTMLDivElement>(null);
  const liveMsRef = useRef<HTMLSpanElement>(null);
  const legRef = useRef<HTMLSpanElement>(null);
  const dragStartY = useRef<number | null>(null);
  const dragDelta = useRef(0);

  const isIsolated = !currentRoute || currentRoute.status === 'isolated';
  const rerouted = isRouteRerouted(currentRoute, baselineRoute);
  const deltaMs = getRouteRerouteDeltaMs(currentRoute, baselineRoute);

  useEffect(() => {
    if (isIsolated) return;
    return pulseBus.subscribe((frame) => {
      if (!frame.active) return;
      if (liveMsRef.current) {
        liveMsRef.current.textContent = formatMs(frame.liveMs);
      }
      if (legRef.current) {
        legRef.current.textContent = frame.leg === 'outbound' ? 'Outbound' : 'Return';
      }
    });
  }, [isIsolated]);

  useEffect(() => {
    const updateHeightVar = () => {
      const h = sheetRef.current?.offsetHeight ?? (mobileSheetExpanded ? 460 : 152);
      document.documentElement.style.setProperty('--sheet-height', `${h}px`);
    };
    updateHeightVar();
    const id = setTimeout(updateHeightVar, 340);
    return () => clearTimeout(id);
  }, [mobileSheetExpanded, severedIds.size, rerouted]);

  const onHandlePointerDown = (e: React.PointerEvent) => {
    dragStartY.current = e.clientY;
    dragDelta.current = 0;
    sheetRef.current?.classList.add('is-dragging');
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onHandlePointerMove = (e: React.PointerEvent) => {
    if (dragStartY.current === null) return;
    dragDelta.current = e.clientY - dragStartY.current;
  };

  const onHandlePointerUp = () => {
    if (dragStartY.current === null) return;
    sheetRef.current?.classList.remove('is-dragging');
    if (dragDelta.current < -36) setMobileSheetExpanded(true);
    else if (dragDelta.current > 36) setMobileSheetExpanded(false);
    dragStartY.current = null;
  };

  return (
    <section
      ref={sheetRef}
      className={`mobile-sheet ${mobileSheetExpanded ? 'is-expanded' : ''}`}
      aria-label="Route and network details"
    >
      <div
        className="mobile-sheet__handle-wrap"
        onPointerDown={onHandlePointerDown}
        onPointerMove={onHandlePointerMove}
        onPointerUp={onHandlePointerUp}
      >
        <div className="mobile-sheet__handle" />
      </div>

      <div className="mobile-sheet__header">
        <div>
          {isIsolated ? (
            <>
              <div className="mobile-sheet__ms-row">
                <span className="mobile-sheet__ms mobile-sheet__ms--isolated">No viable path</span>
              </div>
              <p className="mobile-sheet__meta">
                {severedIds.size > 0
                  ? `${severedIds.size} ${severedIds.size === 1 ? 'cable' : 'cables'} severed`
                  : 'No backbone link'}
              </p>
            </>
          ) : (
            <>
              <div className="mobile-sheet__ms-row">
                <span ref={liveMsRef} className="mobile-sheet__ms tabular-nums">
                  {formatMs(currentRoute.oneWayMs)}
                </span>
                <span className="mobile-sheet__unit">ms</span>
              </div>
              <p className="mobile-sheet__meta tabular-nums">
                {formatMs(currentRoute.rttMs)} ms RTT · {formatInt(currentRoute.totalKm)} km ·{' '}
                <span ref={legRef}>Outbound</span>
              </p>
            </>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          iconOnly
          className="mobile-sheet__toggle"
          aria-label={mobileSheetExpanded ? 'Collapse details' : 'Expand details'}
          aria-expanded={mobileSheetExpanded}
          onClick={() => setMobileSheetExpanded(!mobileSheetExpanded)}
        >
          <Icon
            name="chevron"
            size={16}
            className={`traceroute__chevron ${!mobileSheetExpanded ? 'is-collapsed' : ''}`}
          />
        </Button>
      </div>

      {(rerouted || severedIds.size > 0) && (
        <div className="mobile-sheet__chips">
          {rerouted && (
            <Chip tone="reroute" onClick={onFrameRoute}>
              {deltaMs >= 0.05 ? `+${formatMs(deltaMs)} ms · Rerouted` : 'Rerouted'}
            </Chip>
          )}
          {severedIds.size > 0 && (
            <Chip onClick={restoreAll}>Restore all ({severedIds.size})</Chip>
          )}
        </div>
      )}

      {mobileSheetExpanded && (
        <>
          <div className="mobile-sheet__tabs" role="tablist" aria-label="Sheet view">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'route'}
              className={`mobile-sheet__tab ${mobileTab === 'route' ? 'is-active' : ''}`}
              onClick={() => setMobileTab('route')}
            >
              Route
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'network'}
              className={`mobile-sheet__tab ${mobileTab === 'network' ? 'is-active' : ''}`}
              onClick={() => setMobileTab('network')}
            >
              <span>Network</span>
              {activeScenarioIds.size > 0 && (
                <Badge variant="fault">{activeScenarioIds.size}</Badge>
              )}
            </button>
          </div>

          <div className="mobile-sheet__body thin-scroll" role="tabpanel">
            {mobileTab === 'route' ? (
              <>
                <VelocitySpark
                  route={currentRoute}
                  baselineRoute={baselineRoute}
                  rerouted={rerouted}
                />
                <Traceroute onFocusCable={onFocusCable} />
              </>
            ) : (
              <>
                <StatsGrid />
                <ScenarioMenu alwaysExpanded />
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
};
