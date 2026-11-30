import React from 'react';
import { formatInt } from '../lib/format';
import { useAtlasStore } from '../state/useAtlasStore';
import { Badge } from './ui/Badge';
import { Icon } from './ui/Icon';

interface ScenarioMenuProps {
  alwaysExpanded?: boolean;
}

export const ScenarioMenu: React.FC<ScenarioMenuProps> = ({ alwaysExpanded = false }) => {
  const dataset = useAtlasStore((s) => s.dataset);
  const activeScenarioIds = useAtlasStore((s) => s.activeScenarioIds);
  const scenarioMenuOpen = useAtlasStore((s) => s.scenarioMenuOpen);
  const setScenarioMenuOpen = useAtlasStore((s) => s.setScenarioMenuOpen);
  const toggleScenario = useAtlasStore((s) => s.toggleScenario);
  const setHoveredScenario = useAtlasStore((s) => s.setHoveredScenario);

  if (!dataset) return null;

  const isExpanded = alwaysExpanded || scenarioMenuOpen;
  const activeCount = activeScenarioIds.size;

  return (
    <div className="scenario-section">
      <button
        type="button"
        className="scenario-section__header"
        aria-expanded={isExpanded}
        onClick={() => {
          if (!alwaysExpanded) setScenarioMenuOpen(!scenarioMenuOpen);
        }}
      >
        <span className="scenario-section__title-group">
          <span className="scenario-section__title">Outage scenarios</span>
          <Badge variant="tile">{dataset.scenarios.length}</Badge>
          {activeCount > 0 && (
            <Badge variant="fault">{activeCount} active</Badge>
          )}
        </span>
        {!alwaysExpanded && (
          <Icon
            name="chevron"
            size={16}
            className={`traceroute__chevron ${!isExpanded ? 'is-collapsed' : ''}`}
          />
        )}
      </button>

      {isExpanded && (
        <div className="scenario-menu__list thin-scroll" role="group" aria-label="Outage scenarios">
          {dataset.scenarios.map((scenario) => {
            const isActive = activeScenarioIds.has(scenario.id);
            const count = dataset.scenarioCableMap.get(scenario.id)?.size ?? 0;
            return (
              <button
                key={scenario.id}
                type="button"
                className={`scenario-row ${isActive ? 'is-active' : ''}`}
                aria-pressed={isActive}
                title={scenario.description}
                onMouseEnter={() => setHoveredScenario(scenario.id)}
                onMouseLeave={() => setHoveredScenario(null)}
                onClick={() => toggleScenario(scenario.id)}
              >
                <span className="scenario-row__left">
                  <Icon name="lightning" size={14} className="scenario-row__icon" />
                  <span className="scenario-row__label">{scenario.label}</span>
                </span>
                <span className="scenario-row__count tabular-nums">
                  {formatInt(count)} {isActive ? 'cut' : 'cables'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
