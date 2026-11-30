import React from 'react';
import { formatInt } from '../lib/format';
import { useAtlasStore } from '../state/useAtlasStore';
import type { StatLayer } from '../types/atlas';
import { ScenarioMenu } from './ScenarioMenu';

export const StatsGrid: React.FC = () => {
  const stats = useAtlasStore((s) => s.stats);
  const pinnedStatLayer = useAtlasStore((s) => s.pinnedStatLayer);
  const setHoveredStatLayer = useAtlasStore((s) => s.setHoveredStatLayer);
  const togglePinnedStatLayer = useAtlasStore((s) => s.togglePinnedStatLayer);

  if (!stats) return null;

  const cells: {
    key: StatLayer;
    label: string;
    value: number;
    delta: number;
  }[] = [
    { key: 'stations', label: 'Stations', value: stats.totalStations, delta: stats.severedStations },
    { key: 'subsea', label: 'Subsea', value: stats.totalSubsea, delta: stats.severedSubsea },
    { key: 'ixps', label: 'IXPs', value: stats.totalIxps, delta: stats.isolatedIxps },
    { key: 'terrestrial', label: 'Terrestrial', value: stats.totalTerrestrial, delta: stats.severedTerrestrial },
  ];

  return (
    <div className="stats-grid" role="group" aria-label="Network inventory filters">
      {cells.map((cell) => {
        const isPressed = pinnedStatLayer === cell.key;
        return (
          <button
            key={cell.key}
            type="button"
            className="stat-cell"
            aria-pressed={isPressed}
            onMouseEnter={() => setHoveredStatLayer(cell.key)}
            onMouseLeave={() => setHoveredStatLayer(null)}
            onClick={() => togglePinnedStatLayer(cell.key)}
          >
            <div className="stat-cell__top">
              <span className="stat-cell__value tabular-nums">{formatInt(cell.value)}</span>
              {cell.delta > 0 && (
                <span className="stat-cell__delta tabular-nums">-{formatInt(cell.delta)}</span>
              )}
            </div>
            <span className="stat-cell__label">{cell.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export const NetworkDock: React.FC = () => {
  return (
    <aside className="network-dock hud-item" aria-label="Network inventory and outage scenarios">
      <StatsGrid />
      <ScenarioMenu />
    </aside>
  );
};
