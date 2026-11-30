import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DistortionWave, type DistortionWaveHandle } from 'distortion-waves';
import { CARD_OPEN_WAVE_STYLE, prefersReducedMotion } from '../lib/animation';
import { ROUTE_PRESETS } from '../lib/constants';
import { normalizeSearchText } from '../lib/format';
import { useAtlasStore } from '../state/useAtlasStore';
import type { Hub } from '../types/atlas';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';

interface HubPickerProps {
  mode: 'origin' | 'dest';
  isClosing?: boolean;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

function rankHubs(hubs: Hub[], stations: Hub[], query: string): Hub[] {
  const q = normalizeSearchText(query);
  if (!q) return hubs;

  const scoreList = (items: Hub[], penalty: number): { hub: Hub; score: number }[] => {
    const out: { hub: Hub; score: number }[] = [];
    for (const hub of items) {
      const code = normalizeSearchText(hub.code);
      const name = normalizeSearchText(hub.name);
      const country = normalizeSearchText(hub.country);
      const ixp = normalizeSearchText(hub.ixp);

      let score = -1;
      if (code === q && hub.ixp) score = 0;
      else if (name === q) score = 1 + penalty;
      else if (code.startsWith(q) && hub.ixp) score = 2;
      else if (name.startsWith(q)) score = 3 + penalty;
      else if (country.startsWith(q) || ixp.startsWith(q)) score = 4 + penalty;
      else if (name.includes(q) || code.includes(q) || country.includes(q) || ixp.includes(q)) {
        score = 5 + penalty;
      }

      if (score >= 0) {
        out.push({ hub, score });
      }
    }
    return out;
  };

  const scored = [...scoreList(hubs, 0), ...scoreList(stations, 6)];
  scored.sort((a, b) => a.score - b.score || b.hub.ixpNets - a.hub.ixpNets || a.hub.name.localeCompare(b.hub.name));
  return scored.slice(0, 60).map((s) => s.hub);
}

export const HubPicker: React.FC<HubPickerProps> = ({ mode, isClosing = false, triggerRef }) => {
  const dataset = useAtlasStore((s) => s.dataset);
  const originId = useAtlasStore((s) => s.originId);
  const destId = useAtlasStore((s) => s.destId);
  const setEndpoints = useAtlasStore((s) => s.setEndpoints);
  const setPickerOpen = useAtlasStore((s) => s.setPickerOpen);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [sameHubError, setSameHubError] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<DistortionWaveHandle>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const waveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPlayedKeyRef = useRef<string>('');
  const listboxId = useId();

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;
  const hubs = dataset?.hubs ?? [];
  const stations = dataset?.stations ?? [];
  const selectedId = mode === 'origin' ? originId : destId;
  const otherId = mode === 'origin' ? destId : originId;

  const filteredHubs = useMemo(() => rankHubs(hubs, stations, query), [hubs, stations, query]);

  useEffect(() => {
    setActiveIndex(0);
    setSameHubError(false);
  }, [query, mode]);

  useEffect(() => {
    if (isClosing) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [mode, isClosing]);

  // Center the currently selected hub in the faded list when opening
  useEffect(() => {
    if (isClosing || query) return;
    const id = requestAnimationFrame(() => {
      const selectedEl = listRef.current?.querySelector('.hub-picker__option.is-selected') as HTMLElement | null;
      selectedEl?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(id);
  }, [mode, isClosing, query]);

  // Play the Distortion Wave sweeping downward from the clicked origin/dest pill
  useEffect(() => {
    if (waveTimerRef.current) {
      clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (isClosing) {
      waveRef.current?.reset();
      lastPlayedKeyRef.current = '';
      return;
    }
    if (prefersReducedMotion()) return;
    const playKey = mode;
    if (lastPlayedKeyRef.current === playKey) return;

    const srcX = mode === 'origin' ? 40 : 230;
    const focusX = mode === 'origin' ? 105 : 295;
    waveTimerRef.current = setTimeout(() => {
      waveTimerRef.current = null;
      const handle = waveRef.current;
      if (!handle) return;
      lastPlayedKeyRef.current = playKey;
      handle.play({
        source: { x: srcX, y: -12, w: 130, h: 24 },
        focus: { x: focusX, y: 0 },
      });
    }, 2);

    return () => {
      if (waveTimerRef.current) {
        clearTimeout(waveTimerRef.current);
        waveTimerRef.current = null;
      }
    };
  }, [mode, isClosing]);

  const closeAndRestoreFocus = useCallback(() => {
    setPickerOpen(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, [setPickerOpen, triggerRef]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current &&
        target &&
        !panelRef.current.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setPickerOpen(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [setPickerOpen, triggerRef]);

  const handleSelectHub = (hub: Hub) => {
    if (hub.id === otherId) {
      setSameHubError(true);
      return;
    }
    if (mode === 'origin') {
      setEndpoints(hub.id, destId);
    } else {
      setEndpoints(originId, hub.id);
    }
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAndRestoreFocus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredHubs.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredHubs.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredHubs.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filteredHubs.length) % filteredHubs.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const targetHub = filteredHubs[activeIndex];
      if (targetHub) {
        handleSelectHub(targetHub);
      }
    }
  };

  const placeholder =
    mode === 'origin'
      ? 'Search origin — city, country, IXP'
      : 'Search destination — city, country, IXP';

  const activeOptionId =
    filteredHubs[activeIndex] ? `${listboxId}-opt-${filteredHubs[activeIndex].id}` : undefined;

  return (
    <div
      ref={panelRef}
      className={`hub-picker ${mode === 'origin' ? 'hub-picker--origin' : 'hub-picker--dest'} ${
        isMobile ? 'hub-picker--mobile' : ''
      } ${isClosing ? 'is-closing' : ''}`}
      role="dialog"
      aria-modal={isMobile ? 'true' : undefined}
      aria-label={mode === 'origin' ? 'Select origin hub' : 'Select destination hub'}
      aria-hidden={isClosing || undefined}
      onKeyDown={handleKeyDown}
    >
      <DistortionWave
        ref={waveRef}
        type="vertical"
        palette="colorful"
        cornerRadius={isMobile ? 0 : 20}
        waveStyle={CARD_OPEN_WAVE_STYLE}
        prewarm={false}
        reducedMotion="system"
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          borderRadius: isMobile ? 0 : 20,
          overflow: 'hidden',
          background: '#0F1116',
        }}
      >
        <div className="hub-picker__wave-inner">
          <div className="hub-picker__search-row">
            <Icon name="search" size={16} className="hub-picker__search-icon" />
            <input
              ref={inputRef}
              type="text"
              className="hub-picker__input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              role="combobox"
              aria-expanded="true"
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              aria-autocomplete="list"
              aria-label={
                mode === 'origin' ? 'Origin hub suggestions' : 'Destination hub suggestions'
              }
            />
            {isMobile ? (
              <Button
                variant="ghost"
                size="xs"
                iconOnly
                aria-label="Close hub picker"
                onClick={closeAndRestoreFocus}
              >
                <Icon name="close" size={16} />
              </Button>
            ) : (
              <Badge variant="kbd">Esc</Badge>
            )}
          </div>

          <div className="hub-picker__presets" aria-label="Quick route presets">
            {ROUTE_PRESETS.map((preset) => {
              const isCurrent = originId === preset.from && destId === preset.to;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`hub-picker__preset ${isCurrent ? 'is-active' : ''}`}
                  onClick={() => {
                    setEndpoints(preset.from, preset.to);
                    requestAnimationFrame(() => triggerRef.current?.focus());
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {sameHubError && (
            <div className="hub-picker__notice" role="alert">
              Choose a different hub
            </div>
          )}

          {filteredHubs.length === 0 ? (
            <div className="hub-picker__empty">
              <p className="hub-picker__empty-title">No matching hubs</p>
              <p className="hub-picker__empty-sub">Try a city, country, IATA code, or IXP</p>
            </div>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              className="hub-picker__list"
              aria-label={
                mode === 'origin' ? 'Origin hub suggestions' : 'Destination hub suggestions'
              }
            >
              {filteredHubs.map((hub, idx) => {
                const isSelected = hub.id === selectedId;
                const isFocused = idx === activeIndex;
                return (
                  <li
                    key={hub.id}
                    id={`${listboxId}-opt-${hub.id}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`hub-picker__option ${isSelected ? 'is-selected' : ''} ${
                      isFocused ? 'is-focused' : ''
                    }`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectHub(hub)}
                  >
                    <div className="hub-picker__option-left">
                      <span className="ui-code-chip">{hub.code}</span>
                      <span className="hub-picker__city">{hub.name}</span>
                    </div>
                    <div className="hub-picker__option-right">
                      <span>{hub.ixp || hub.country}</span>
                      {isSelected && <Icon name="check" size={14} className="hub-picker__check" />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DistortionWave>
    </div>
  );
};
