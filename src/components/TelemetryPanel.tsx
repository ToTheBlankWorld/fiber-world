import React, { useEffect, useRef } from 'react';
import { pulseBus } from '../lib/animation';
import { formatInt, formatMs } from '../lib/format';
import { getRouteRerouteDeltaMs, isRouteRerouted } from '../state/selectors';
import { useAtlasStore } from '../state/useAtlasStore';
import type { Cable } from '../types/atlas';
import { Traceroute } from './Traceroute';
import { Chip } from './ui/Chip';
import { VelocitySpark } from './VelocitySpark';

interface TelemetryPanelProps {
  onFrameRoute: () => void;
  onFocusCable: (cable: Cable) => void;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({
  onFrameRoute,
  onFocusCable,
}) => {
  const currentRoute = useAtlasStore((s) => s.currentRoute);
  const baselineRoute = useAtlasStore((s) => s.baselineRoute);
  const severedIds = useAtlasStore((s) => s.severedIds);
  const restoreAll = useAtlasStore((s) => s.restoreAll);

  const liveMsRef = useRef<HTMLSpanElement>(null);
  const legRef = useRef<HTMLSpanElement>(null);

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

  return (
    <section className="telemetry-panel hud-item" aria-label="Route telemetry">
      <div className="telemetry-hero">
        {isIsolated ? (
          <>
            <div className="telemetry-hero__value-row">
              <span className="telemetry-hero__value telemetry-hero__value--isolated">
                No viable path
              </span>
            </div>
            <p className="telemetry-hero__meta">
              {severedIds.size > 0
                ? `${severedIds.size} ${severedIds.size === 1 ? 'cable' : 'cables'} severed · restore links to re-establish optical path`
                : 'No backbone link · select another endpoint'}
            </p>
          </>
        ) : (
          <>
            <div className="telemetry-hero__value-row">
              <span ref={liveMsRef} className="telemetry-hero__value tabular-nums">
                {formatMs(currentRoute.oneWayMs)}
              </span>
              <span className="telemetry-hero__unit">ms</span>
            </div>
            <p className="telemetry-hero__meta tabular-nums">
              <span>{formatMs(currentRoute.rttMs)} ms RTT</span>
              <span>·</span>
              <span>{formatInt(currentRoute.totalKm)} km</span>
              <span>·</span>
              <span ref={legRef}>Outbound</span>
            </p>
          </>
        )}
      </div>

      {(rerouted || severedIds.size > 0) && (
        <div className="telemetry-chips">
          {rerouted && (
            <Chip tone="reroute" onClick={onFrameRoute}>
              {deltaMs >= 0.05 ? `+${formatMs(deltaMs)} ms · Rerouted` : 'Rerouted'}
            </Chip>
          )}
          {severedIds.size > 0 && (
            <Chip onClick={restoreAll}>
              Restore all ({severedIds.size})
            </Chip>
          )}
        </div>
      )}

      <VelocitySpark
        route={currentRoute}
        baselineRoute={baselineRoute}
        rerouted={rerouted}
      />

      <Traceroute onFocusCable={onFocusCable} />
    </section>
  );
};
