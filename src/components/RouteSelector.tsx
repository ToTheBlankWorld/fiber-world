import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/animation';
import { useAtlasStore } from '../state/useAtlasStore';
import { HubPicker } from './HubPicker';
import { Icon } from './ui/Icon';

export const RouteSelector: React.FC = () => {
  const dataset = useAtlasStore((s) => s.dataset);
  const originId = useAtlasStore((s) => s.originId);
  const destId = useAtlasStore((s) => s.destId);
  const pickerOpen = useAtlasStore((s) => s.pickerOpen);
  const setPickerOpen = useAtlasStore((s) => s.setPickerOpen);
  const swapEndpoints = useAtlasStore((s) => s.swapEndpoints);

  const originBtnRef = useRef<HTMLButtonElement>(null);
  const destBtnRef = useRef<HTMLButtonElement>(null);

  const [renderedMode, setRenderedMode] = useState<'origin' | 'dest' | null>(pickerOpen);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (pickerOpen) {
      setIsClosing(false);
      setRenderedMode(pickerOpen);
      return;
    }
    if (!renderedMode) return;
    if (prefersReducedMotion()) {
      setRenderedMode(null);
      setIsClosing(false);
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      setRenderedMode(null);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 210);
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [pickerOpen, renderedMode]);

  const endpointMap = dataset?.endpointById ?? dataset?.hubById;
  const origin = endpointMap?.get(originId);
  const dest = endpointMap?.get(destId);

  if (!origin || !dest) return null;

  return (
    <div className="route-selector-wrap hud-item">
      <div className="route-pill" role="group" aria-label="Route endpoints">
        <button
          ref={originBtnRef}
          type="button"
          className="route-pill__endpoint"
          aria-label={`Origin: ${origin.name} (${origin.code})`}
          aria-expanded={pickerOpen === 'origin'}
          onClick={() => setPickerOpen(pickerOpen === 'origin' ? null : 'origin')}
        >
          <span className="route-pill__code">{origin.code}</span>
          <span className="route-pill__city">{origin.name}</span>
        </button>

        <button
          type="button"
          className="route-pill__swap"
          aria-label="Swap origin and destination"
          title="Swap origin and destination"
          onClick={swapEndpoints}
        >
          <Icon name="arrow" size={14} />
        </button>

        <button
          ref={destBtnRef}
          type="button"
          className="route-pill__endpoint"
          aria-label={`Destination: ${dest.name} (${dest.code})`}
          aria-expanded={pickerOpen === 'dest'}
          onClick={() => setPickerOpen(pickerOpen === 'dest' ? null : 'dest')}
        >
          <span className="route-pill__code">{dest.code}</span>
          <span className="route-pill__city">{dest.name}</span>
        </button>
      </div>

      {renderedMode && (
        <HubPicker
          mode={renderedMode}
          isClosing={isClosing}
          triggerRef={renderedMode === 'origin' ? originBtnRef : destBtnRef}
        />
      )}
    </div>
  );
};
