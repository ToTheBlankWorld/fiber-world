import React, { useEffect, useRef } from 'react';
import { pulseBus } from '../lib/animation';
import { formatMs, truncateLabel } from '../lib/format';
import { getFaultSummaryForRoute } from '../state/selectors';
import { useAtlasStore } from '../state/useAtlasStore';
import type { Cable } from '../types/atlas';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';

interface TracerouteProps {
  onFocusCable: (cable: Cable) => void;
}

export const Traceroute: React.FC<TracerouteProps> = ({ onFocusCable }) => {
  const dataset = useAtlasStore((s) => s.dataset);
  const currentRoute = useAtlasStore((s) => s.currentRoute);
  const baselineRoute = useAtlasStore((s) => s.baselineRoute);
  const severedIds = useAtlasStore((s) => s.severedIds);
  const tracerouteCollapsed = useAtlasStore((s) => s.tracerouteCollapsed);
  const setTracerouteCollapsed = useAtlasStore((s) => s.setTracerouteCollapsed);
  const setSelectedCable = useAtlasStore((s) => s.setSelectedCable);
  const setHoveredCable = useAtlasStore((s) => s.setHoveredCable);
  const severCable = useAtlasStore((s) => s.severCable);

  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  const faultSummary = getFaultSummaryForRoute(dataset, baselineRoute, severedIds);
  const hops = currentRoute?.hops ?? [];

  useEffect(() => {
    let lastActive = -1;
    return pulseBus.subscribe((frame) => {
      const next = frame.active ? frame.activeHopIndex : -1;
      if (next === lastActive) return;
      if (lastActive >= 0 && rowRefs.current[lastActive]) {
        rowRefs.current[lastActive]?.classList.remove('tree-row--active');
      }
      if (next >= 0 && rowRefs.current[next]) {
        rowRefs.current[next]?.classList.add('tree-row--active');
      }
      lastActive = next;
    });
  }, [hops]);

  return (
    <div className="traceroute">
      <button
        type="button"
        className="traceroute__header"
        aria-expanded={!tracerouteCollapsed}
        onClick={() => setTracerouteCollapsed(!tracerouteCollapsed)}
      >
        <span className="traceroute__title-group">
          <span className="traceroute__title">Traceroute</span>
          <Badge variant="tile">{hops.length} hops</Badge>
        </span>
        <Icon
          name="chevron"
          size={16}
          className={`traceroute__chevron ${tracerouteCollapsed ? 'is-collapsed' : ''}`}
        />
      </button>

      {!tracerouteCollapsed && (
        <div className="traceroute__list thin-scroll">
          {faultSummary && (
            <div className="tree-row tree-row--fault">
              <button
                type="button"
                className="tree-row__main"
                onClick={() => {
                  const cable = dataset?.cableById.get(faultSummary.cableIds[0]);
                  if (cable) {
                    setSelectedCable(cable.id);
                    onFocusCable(cable);
                  }
                }}
              >
                <Icon name="fault" size={14} className="tree-row__icon" />
                <span className="tree-row__label">
                  {truncateLabel(
                    faultSummary.extraCount > 0
                      ? `${faultSummary.primaryName} +${faultSummary.extraCount}`
                      : faultSummary.primaryName,
                    26,
                  )}
                </span>
              </button>
              <div className="tree-row__right">
                <span className="tree-row__fault-tag">Fault</span>
              </div>
            </div>
          )}

          {hops.length === 0 ? (
            <div className="traceroute__empty">No backbone link</div>
          ) : (
            hops.map((hop, idx) => {
              const cable = hop.canSever ? dataset?.cableById.get(hop.cableId) : undefined;
              return (
                <div
                  key={`${hop.cableId}-${idx}`}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  className={`tree-row ${!hop.canSever ? 'tree-row--muted' : ''}`}
                  onMouseEnter={() => {
                    if (cable) setHoveredCable(cable.id);
                  }}
                  onMouseLeave={() => {
                    if (cable) setHoveredCable(null);
                  }}
                >
                  <button
                    type="button"
                    className="tree-row__main"
                    disabled={!cable}
                    onClick={() => {
                      if (cable) {
                        setSelectedCable(cable.id);
                        onFocusCable(cable);
                      }
                    }}
                  >
                    <Icon
                      name={hop.kind === 'subsea' ? 'waveform' : 'metro'}
                      size={14}
                      className="tree-row__icon"
                    />
                    <span className="tree-row__label" title={hop.cableName}>
                      {truncateLabel(hop.cableName, 28)}
                    </span>
                  </button>

                  <div className="tree-row__right">
                    <span className="tree-row__ms tabular-nums">{formatMs(hop.cumulativeMs)} ms</span>
                    {hop.canSever && cable && (
                      <Button
                        variant="ghost"
                        size="xs"
                        iconOnly
                        aria-label={`Sever ${hop.cableName}`}
                        title={`Sever ${hop.cableName}`}
                        onClick={() => severCable(cable.id)}
                      >
                        <Icon name="scissors" size={14} />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
