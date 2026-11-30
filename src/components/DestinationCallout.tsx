import React, { useEffect, useRef } from 'react';
import { formatInt, formatMs } from '../lib/format';
import type { ScreenAnchor } from '../scene/GlobeScene';
import { isRouteRerouted } from '../state/selectors';
import { useAtlasStore } from '../state/useAtlasStore';

interface DestinationCalloutProps {
  anchorRef: React.MutableRefObject<ScreenAnchor>;
  registerUpdater: (fn: (anchor: ScreenAnchor) => void) => () => void;
}

export const DestinationCallout: React.FC<DestinationCalloutProps> = ({
  anchorRef,
  registerUpdater,
}) => {
  const dataset = useAtlasStore((s) => s.dataset);
  const destId = useAtlasStore((s) => s.destId);
  const currentRoute = useAtlasStore((s) => s.currentRoute);
  const baselineRoute = useAtlasStore((s) => s.baselineRoute);
  const pickerOpen = useAtlasStore((s) => s.pickerOpen);
  const selectedCableId = useAtlasStore((s) => s.selectedCableId);
  const hoveredHubId = useAtlasStore((s) => s.hoveredHubId);

  const cardRef = useRef<HTMLDivElement>(null);
  const leaderSvgRef = useRef<SVGSVGElement>(null);
  const leaderPathRef = useRef<SVGPathElement>(null);

  const endpointMap = dataset?.endpointById ?? dataset?.hubById;
  const displayHub =
    (hoveredHubId ? endpointMap?.get(hoveredHubId) : null) ??
    endpointMap?.get(destId) ??
    null;

  const isHoveringOtherHub = Boolean(hoveredHubId && hoveredHubId !== destId);
  const hiddenByOverlay = Boolean(pickerOpen || selectedCableId);

  useEffect(() => {
    const applyTransform = (anchor: ScreenAnchor) => {
      const el = cardRef.current;
      const svg = leaderSvgRef.current;
      const path = leaderPathRef.current;
      if (!el) return;
      if (hiddenByOverlay || !anchor.visible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        if (svg) svg.style.opacity = '0';
        return;
      }

      const cardW = 248;
      const cardH = el.offsetHeight || 118;
      const pad = 16;
      const offsetX = 42;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left = anchor.x + offsetX;
      if (left + cardW + pad > vw) {
        left = anchor.x - cardW - offsetX;
      }
      left = Math.max(pad, Math.min(vw - cardW - pad, left));

      let top = anchor.y - Math.round(cardH * 0.72);
      if (top < 80) {
        top = anchor.y + 18;
      }
      top = Math.max(pad, Math.min(vh - cardH - pad, top));

      el.style.opacity = '1';
      el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;

      if (svg && path) {
        const cardCenterX = left + cardW * 0.5;
        const endX = anchor.x <= cardCenterX ? left : left + cardW;
        const endY = Math.max(top + 18, Math.min(top + cardH - 18, top + Math.round(cardH * 0.36)));
        const dx = endX - anchor.x;
        const dy = endY - anchor.y;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        if (absDx < 8) {
          svg.style.opacity = '0';
        } else {
          const signX = dx >= 0 ? 1 : -1;
          const signY = dy >= 0 ? 1 : -1;
          // 45-degree diagonal elbow from hub dot into horizontal stem at card edge
          const diag = Math.min(absDy, Math.max(0, absDx - 14));
          const elbowX = anchor.x + signX * diag;
          const elbowY = anchor.y + signY * diag;
          path.setAttribute(
            'd',
            `M ${anchor.x.toFixed(1)} ${anchor.y.toFixed(1)} L ${elbowX.toFixed(1)} ${elbowY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`,
          );
          svg.style.opacity = '1';
        }
      }
    };

    applyTransform(anchorRef.current);
    return registerUpdater(applyTransform);
  }, [anchorRef, registerUpdater, hiddenByOverlay]);

  if (!displayHub) return null;

  const rerouted = !isHoveringOtherHub && isRouteRerouted(currentRoute, baselineRoute);
  const isIsolated = !isHoveringOtherHub && currentRoute?.status === 'isolated';

  return (
    <>
      <svg
        ref={leaderSvgRef}
        className="dest-callout-leader"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
        <path
          ref={leaderPathRef}
          fill="none"
          stroke="rgba(238, 241, 246, 0.24)"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div
        ref={cardRef}
        className="dest-callout ui-surface-card"
        style={{ opacity: 0 }}
        aria-hidden="true"
      >
      <div className="dest-callout__top">
        <h2 className="dest-callout__city">{displayHub.name}</h2>
        <span className="ui-code-chip">{displayHub.code}</span>
      </div>
      <p className="dest-callout__sub">
        {displayHub.ixp
          ? `${displayHub.ixp} · ${formatInt(displayHub.ixpNets)} nets`
          : displayHub.country}
      </p>

      {isHoveringOtherHub ? (
        <div className="dest-callout__bottom">
          <span className="dest-callout__isolated-sub">
            {displayHub.ixp ? 'Click hub to set route' : 'Click station to set route'}
          </span>
        </div>
      ) : isIsolated ? (
        <div className="dest-callout__bottom">
          <span className="dest-callout__isolated-title">Isolated</span>
          <span className="dest-callout__isolated-sub">No viable path</span>
        </div>
      ) : currentRoute ? (
        <div className="dest-callout__bottom">
          <div className="dest-callout__rtt-wrap">
            <span className="dest-callout__rtt tabular-nums">{formatMs(currentRoute.rttMs)}</span>
            <span className="dest-callout__unit">ms</span>
            {rerouted && <span className="dest-callout__rerouted">· rerouted</span>}
          </div>
          <span className="dest-callout__dist tabular-nums">
            {formatInt(currentRoute.totalKm)} km
          </span>
        </div>
      ) : null}
      </div>
    </>
  );
};
