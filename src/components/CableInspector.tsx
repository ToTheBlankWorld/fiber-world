import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DistortionWave, type DistortionWaveHandle } from 'distortion-waves';
import { prefersReducedMotion } from '../lib/animation';
import { formatInt, formatMs } from '../lib/format';
import { computeCableOneWayMs, smoothPolylineCatmullRom, unwrapPolylineLongitudes } from '../lib/geo';
import { getCachedCoastlines, getCachedLandPolys } from '../lib/loader';
import type { ScreenAnchor } from '../scene/GlobeScene';
import { getCableGlobalScale } from '../state/selectors';
import { useAtlasStore } from '../state/useAtlasStore';
import type { Cable } from '../types/atlas';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';

interface CableInspectorProps {
  anchorRef: React.MutableRefObject<ScreenAnchor>;
  registerUpdater: (fn: (anchor: ScreenAnchor) => void) => () => void;
}

function formatShortKm(km: number): string {
  if (km >= 1000) return `${Math.round(km / 1000)}k km`;
  return `${Math.round(km)} km`;
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

const INSPECTOR_WAVE_STYLE = {
  anticipation: 0,
  travel: 2.35,
  easeX1: 0.24,
  easeY1: 0.74,
  easeX2: 0.36,
  easeY2: 1,
  rimFade: 2.4,
  hairlineFade: 2.5,
  particleLife: 2.1,
  amplitude: 40,
  lensWidth: 165,
  swell: 26,
  aberration: 0.95,
  blur: 18,
  rimWidth: 20,
  rimStrength: 1.0,
  rimPulse: 0.75,
  particleCount: 72,
} as const;

export const CableInspector: React.FC<CableInspectorProps> = ({
  anchorRef,
  registerUpdater,
}) => {
  const dataset = useAtlasStore((s) => s.dataset);
  const selectedCableId = useAtlasStore((s) => s.selectedCableId);
  const cableClickPos = useAtlasStore((s) => s.cableClickPos);
  const cableWaveSeq = useAtlasStore((s) => s.cableWaveSeq);
  const severedIds = useAtlasStore((s) => s.severedIds);
  const setSelectedCable = useAtlasStore((s) => s.setSelectedCable);
  const severCable = useAtlasStore((s) => s.severCable);
  const repairCable = useAtlasStore((s) => s.repairCable);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<DistortionWaveHandle>(null);
  const leaderLineRef = useRef<SVGLineElement>(null);
  const leaderDotRef = useRef<SVGCircleElement>(null);
  const leaderRingRef = useRef<SVGCircleElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const mapGlowId = useId();
  const scaleGradId = useId();
  const cablePathId = useId();

  const targetCable = selectedCableId ? dataset?.cableById.get(selectedCableId) ?? null : null;
  const [renderedCable, setRenderedCable] = useState<Cable | null>(targetCable);
  const [isClosing, setIsClosing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPlayedWaveSeqRef = useRef<number>(0);

  useEffect(() => {
    setDetailsOpen(false);
  }, [targetCable?.id]);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (targetCable) {
      setIsClosing(false);
      setRenderedCable(targetCable);
      return;
    }

    waveRef.current?.reset();
    if (prefersReducedMotion()) {
      setRenderedCable(null);
      setIsClosing(false);
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      setRenderedCable(null);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 250);
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [targetCable]);

  const cable = renderedCable;
  const isPinned = Boolean(targetCable);
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;

  const boxPlacement = useMemo(() => {
    const cardW = 340;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    // Reserve 78px at the bottom so the card stays cleanly above centered CameraControls
    const estH = Math.min(vh - 156, 522);
    const pt = cableClickPos ?? (anchorRef.current.visible ? anchorRef.current : null);
    const ax = pt ? pt.x : Math.round(vw * 0.56);
    const ay = pt ? pt.y : Math.round(vh * 0.44);

    const canPlaceRight = ax + 24 + cardW <= vw - 24;
    const canPlaceLeft = ax - 24 - cardW >= 24;
    const placedOnRight = canPlaceRight || !canPlaceLeft;
    const rawLeft = placedOnRight ? ax + 24 : ax - cardW - 24;
    const left = Math.round(Math.max(24, Math.min(vw - cardW - 24, rawLeft)));
    const top = Math.round(Math.max(78, Math.min(vh - estH - 78, ay - estH * 0.36)));

    return { left, top, ax, ay, placedOnRight, cardW };
    // Recompute only when opening/switching a cable path so clicks inside the card keep it steady
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cable?.id, cableWaveSeq, cableClickPos, isMobile]);

  // Launch Distortion Wave right as the info box opens (first/subsequent path clicks alike).
  // A 2ms timeout inside useEffect cleanly skips React StrictMode's pass-1 remount cleanup.
  useEffect(() => {
    if (waveTimerRef.current) {
      clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (!targetCable || !renderedCable || cableWaveSeq === 0) return;
    if (cableWaveSeq === lastPlayedWaveSeqRef.current) return;

    if (prefersReducedMotion()) {
      lastPlayedWaveSeqRef.current = cableWaveSeq;
      return;
    }

    const cardH = wrapperRef.current?.offsetHeight || 430;
    const localY = Math.max(
      48,
      Math.min(cardH - 48, boxPlacement.ay - boxPlacement.top),
    );
    const srcX = boxPlacement.placedOnRight ? -16 : boxPlacement.cardW - 12;
    const focusX = boxPlacement.placedOnRight ? 0 : boxPlacement.cardW;

    waveTimerRef.current = setTimeout(() => {
      waveTimerRef.current = null;
      const handle = waveRef.current;
      if (!handle) return;
      lastPlayedWaveSeqRef.current = cableWaveSeq;
      handle.play({
        source: { x: srcX, y: localY - 40, w: 28, h: 80 },
        focus: { x: focusX, y: localY },
      });
    }, 2);

    return () => {
      if (waveTimerRef.current) {
        clearTimeout(waveTimerRef.current);
        waveTimerRef.current = null;
      }
    };
  }, [targetCable, renderedCable, cableWaveSeq, boxPlacement]);

  useEffect(() => {
    if (!isPinned) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedCable(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinned, setSelectedCable]);

  useEffect(() => {
    if (isPinned && isMobile) {
      requestAnimationFrame(() => closeBtnRef.current?.focus());
    }
  }, [isPinned, isMobile]);

  useEffect(() => {
    if (isMobile) return;
    const updatePosition = (anchor: ScreenAnchor) => {
      const el = wrapperRef.current;
      if (!el || !cable) return;

      const cardW = boxPlacement.cardW;
      const cardH = el.offsetHeight || 430;
      const left = boxPlacement.left;
      const top = boxPlacement.top;

      const line = leaderLineRef.current;
      const dot = leaderDotRef.current;
      const ring = leaderRingRef.current;
      if (line && dot && ring) {
        const showLeader = anchor.visible && !isClosing;
        const opacity = showLeader ? '1' : '0';
        line.style.opacity = opacity;
        dot.style.opacity = opacity;
        ring.style.opacity = opacity;
        if (showLeader) {
          const targetX = anchor.x <= left + cardW * 0.5 ? left : left + cardW;
          const targetY = Math.max(top + 32, Math.min(top + cardH - 32, anchor.y));
          line.setAttribute('x1', String(Math.round(anchor.x)));
          line.setAttribute('y1', String(Math.round(anchor.y)));
          line.setAttribute('x2', String(Math.round(targetX)));
          line.setAttribute('y2', String(Math.round(targetY)));
          dot.setAttribute('cx', String(Math.round(anchor.x)));
          dot.setAttribute('cy', String(Math.round(anchor.y)));
          ring.setAttribute('cx', String(Math.round(anchor.x)));
          ring.setAttribute('cy', String(Math.round(anchor.y)));
        }
      }
    };

    updatePosition(anchorRef.current);
    return registerUpdater(updatePosition);
  }, [anchorRef, registerUpdater, cable, isMobile, isClosing, boxPlacement]);

  const miniMap = useMemo(() => {
    if (!cable || cable.polylines.length === 0) return null;
    const validRaw = cable.polylines.filter((p) => p.length >= 2);
    if (validRaw.length === 0) return null;

    // Pick center reference longitude from longest polyline so dateline-crossing cables stay grouped cleanly
    let longestIdx = 0;
    let longestCount = -1;
    const smoothedBranches = validRaw.map((raw, idx) => {
      const s = smoothPolylineCatmullRom(unwrapPolylineLongitudes(raw), 3);
      if (s.length > longestCount) {
        longestCount = s.length;
        longestIdx = idx;
      }
      return s;
    });

    const refLon = smoothedBranches[longestIdx][Math.floor(smoothedBranches[longestIdx].length / 2)][0];
    const alignedBranches = smoothedBranches.map((branch) =>
      branch.map(([lon, lat]): [number, number] => {
        let l = lon;
        while (l - refLon > 180) l -= 360;
        while (l - refLon < -180) l += 360;
        return [l, lat];
      }),
    );

    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const branch of alignedBranches) {
      for (const [lon, lat] of branch) {
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }

    const spanLon = Math.max(12, maxLon - minLon);
    const spanLat = Math.max(8, maxLat - minLat);
    const midLon = (minLon + maxLon) * 0.5;
    const midLat = (minLat + maxLat) * 0.5;

    const W = 360;
    const H = 138;
    const aspect = W / H;

    // Fit box maintaining aspect ratio with generous padding
    let viewLon = spanLon * 1.48;
    let viewLat = spanLat * 1.65;
    const cosLat = Math.max(0.35, Math.cos((midLat * Math.PI) / 180));
    if ((viewLon * cosLat) / viewLat > aspect) {
      viewLat = (viewLon * cosLat) / aspect;
    } else {
      viewLon = (viewLat * aspect) / cosLat;
    }

    const vMinLon = midLon - viewLon * 0.5;
    const vMaxLon = midLon + viewLon * 0.5;
    const vMinLat = midLat - viewLat * 0.5;
    const vMaxLat = midLat + viewLat * 0.5;

    const toX = (lon: number) => ((lon - vMinLon) / (vMaxLon - vMinLon)) * W;
    const toY = (lat: number) => ((vMaxLat - lat) / (vMaxLat - vMinLat)) * H;

    const branchPaths = alignedBranches.map((branch) =>
      branch
        .map(([lon, lat], i) => `${i === 0 ? 'M' : 'L'} ${toX(lon).toFixed(1)} ${toY(lat).toFixed(1)}`)
        .join(' '),
    );
    const branchEndpoints: [number, number][] = [];
    for (const branch of alignedBranches) {
      branchEndpoints.push([toX(branch[0][0]), toY(branch[0][1])]);
      branchEndpoints.push([toX(branch[branch.length - 1][0]), toY(branch[branch.length - 1][1])]);
    }
    const cablePath = branchPaths[longestIdx];
    const mainBranch = alignedBranches[longestIdx];
    const startPt: [number, number] = [toX(mainBranch[0][0]), toY(mainBranch[0][1])];
    const endPt: [number, number] = [
      toX(mainBranch[mainBranch.length - 1][0]),
      toY(mainBranch[mainBranch.length - 1][1]),
    ];

    // Clip closed landmass polygons & coastlines into the visible bounding box
    const clipFlatPolys = (source: number[][], closePath: boolean): string[] => {
      const out: string[] = [];
      for (const flat of source) {
        for (const shift of [0, 360, -360]) {
          let inBounds = false;
          for (let i = 0; i < flat.length; i += 2) {
            const lx = flat[i] + shift;
            const ly = flat[i + 1];
            if (lx >= vMinLon - 18 && lx <= vMaxLon + 18 && ly >= vMinLat - 18 && ly <= vMaxLat + 18) {
              inBounds = true;
              break;
            }
          }
          if (!inBounds) continue;

          let d = '';
          let prevLon = flat[0] + shift;
          for (let i = 0; i < flat.length; i += 2) {
            const lx = flat[i] + shift;
            const ly = flat[i + 1];
            const cmd = i === 0 || Math.abs(lx - prevLon) > 120 ? 'M' : 'L';
            d += `${cmd} ${toX(lx).toFixed(1)} ${toY(ly).toFixed(1)} `;
            prevLon = lx;
          }
          if (d) out.push(closePath ? `${d}Z` : d);
        }
      }
      return out;
    };

    const landPaths = clipFlatPolys(getCachedLandPolys(), true);
    const coastPaths = clipFlatPolys(getCachedCoastlines(), false);

    return { W, H, branchPaths, branchEndpoints, cablePath, startPt, endPt, landPaths, coastPaths };
  }, [cable]);

  const globalScale = useMemo(
    () => (cable ? getCableGlobalScale(dataset, cable) : null),
    [dataset, cable],
  );

  const scaleCurve = useMemo(() => {
    if (!globalScale || globalScale.sortedLengths.length < 3) return null;
    const W = 320;
    const H = 44;
    const lengths = globalScale.sortedLengths;
    const n = lengths.length;
    const maxL = Math.max(1, globalScale.maxKm);
    const samples = 28;
    const pts: [number, number][] = [];

    for (let i = 0; i < samples; i++) {
      const t = i / (samples - 1);
      const idx = Math.min(n - 1, Math.round(t * (n - 1)));
      const valNorm = Math.pow(lengths[idx] / maxL, 0.55); // gentle visual log-like curve
      const x = t * W;
      const y = H - 5 - valNorm * (H - 12);
      pts.push([x, y]);
    }

    const lineD = pts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');
    const areaD = `${lineD} L ${W} ${H} L 0 ${H} Z`;

    const dotT = (globalScale.rank - 1) / Math.max(1, n - 1);
    const dotValNorm = Math.pow((cable?.lengthKm ?? 0) / maxL, 0.55);
    const dotX = dotT * W;
    const dotY = H - 5 - dotValNorm * (H - 12);

    return { W, H, lineD, areaD, dotX, dotY };
  }, [globalScale, cable?.lengthKm]);

  if (!cable) return null;

  const isSevered = severedIds.has(cable.id);
  const oneWayMs = computeCableOneWayMs(cable.lengthKm, Math.max(1, (cable.polylines[0]?.length ?? 2) - 1));
  const stationCount = cable.stationCount ?? 2;
  const ownersList = (cable.owners ?? 'Consortium').split(',').map((o) => o.trim()).filter(Boolean);

  const cardInner = (
    <div
      className={`cable-inspector__card ${isMobile ? 'cable-inspector--mobile' : ''} ${
        isClosing ? 'is-closing' : 'is-opening'
      }`}
      role={isPinned ? 'dialog' : 'region'}
      aria-modal={isPinned && isMobile ? 'true' : undefined}
      aria-label={`Inspecting ${cable.name}`}
    >
      <DistortionWave
        ref={waveRef}
        type="horizontal"
        palette="colorful"
        cornerRadius={16}
        waveStyle={INSPECTOR_WAVE_STYLE}
        prewarm={false}
        reducedMotion="system"
        style={{
          width: '100%',
          borderRadius: 16,
          overflow: 'hidden',
          background: '#0F1116',
        }}
      >
        <div key={cable.id} className="cable-inspector__wave-inner">
          {miniMap && (
        <div className="cable-inspector__map cable-inspector__stagger-1">
          <svg
            viewBox={`0 0 ${miniMap.W} ${miniMap.H}`}
            className="cable-inspector__map-svg"
            aria-hidden="true"
          >
            <defs>
              <filter id={mapGlowId} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect width={miniMap.W} height={miniMap.H} fill="#0C0E13" />
            {miniMap.landPaths.map((d, idx) => (
              <path key={`l-${idx}`} d={d} fill="#1B1F27" stroke="none" />
            ))}
            {miniMap.coastPaths.map((d, idx) => (
              <path
                key={`c-${idx}`}
                d={d}
                fill="none"
                stroke="#252B36"
                strokeWidth="0.65"
                strokeLinejoin="round"
              />
            ))}
            {miniMap.branchPaths.map((bp, idx) => (
              <path
                key={idx}
                d={bp}
                fill="none"
                stroke={isSevered ? '#FF4260' : '#52B2FF'}
                strokeWidth="1.9"
                strokeLinecap="round"
                filter={`url(#${mapGlowId})`}
              />
            ))}
            <path id={cablePathId} d={miniMap.cablePath} fill="none" stroke="none" />
            {miniMap.branchEndpoints.map((pt, idx) => (
              <circle key={idx} cx={pt[0]} cy={pt[1]} r="2" fill="#EEF1F6" fillOpacity="0.9" />
            ))}
            {!isSevered && (
              <circle r="3.2" fill="#FFFFFF" filter={`url(#${mapGlowId})`}>
                <animateMotion dur="2.6s" repeatCount="indefinite">
                  <mpath href={`#${cablePathId}`} />
                </animateMotion>
              </circle>
            )}
          </svg>
          <div className="cable-inspector__map-fade" />
          <Button
            ref={closeBtnRef}
            variant="secondary"
            size="xs"
            iconOnly
            className="cable-inspector__close-float"
            aria-label="Close cable inspector"
            onClick={() => setSelectedCable(null)}
          >
            <Icon name="close" size={14} />
          </Button>
        </div>
      )}

      <div className="cable-inspector__body">
        <div className="cable-inspector__stagger-2">
          <div className="cable-inspector__tags-row">
            <div className="cable-inspector__tags-left">
              {cable.countries && cable.countries.length > 0 ? (
                <>
                  {cable.countries.slice(0, 4).map((cc) => (
                    <span key={cc} className="ui-code-chip">
                      {cc}
                    </span>
                  ))}
                  {cable.countries.length > 4 && (
                    <span className="ui-code-chip">+{cable.countries.length - 4}</span>
                  )}
                </>
              ) : (
                <span className="ui-code-chip">{cable.kind === 'subsea' ? 'SUBSEA' : 'TERR'}</span>
              )}
            </div>
            <button
              type="button"
              className={`ui-badge ui-badge--tile cable-inspector__owner-btn ${detailsOpen ? 'is-open' : ''}`}
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((prev) => !prev)}
              title={
                cable.suppliers
                  ? `Owners: ${ownersList.join(', ')}\nSuppliers: ${cable.suppliers}`
                  : `Owners: ${ownersList.join(', ')}`
              }
            >
              {ownersList.length} {ownersList.length === 1 ? 'owner' : 'owners'}
            </button>
          </div>

          <h3 className="cable-inspector__title">{cable.name}</h3>
          <p className="cable-inspector__status-row">
            <span className={isSevered ? 'cable-inspector__status--fault' : 'cable-inspector__status--ok'}>
              {isSevered ? 'Severed' : cable.isPlanned ? 'Planned' : 'Operational'}
            </span>
            <span>·</span>
            <span>{cable.kind === 'subsea' ? 'Subsea' : 'Terrestrial'}</span>
            {cable.rfs && (
              <>
                <span>·</span>
                <span>RFS {cable.rfs.slice(0, 4)}</span>
              </>
            )}
          </p>
        </div>

        <div className="cable-inspector__stagger-3">
          <div className="cable-inspector__stats">
          <div className="cable-inspector__stat">
            <div className="cable-inspector__stat-val-row">
              <span className="cable-inspector__stat-value tabular-nums">
                {formatInt(cable.lengthKm)}
              </span>
              <span className="cable-inspector__stat-unit">km</span>
            </div>
            <span className="cable-inspector__stat-label">Length</span>
          </div>
          <div className="cable-inspector__stat">
            <div className="cable-inspector__stat-val-row">
              <span className="cable-inspector__stat-value tabular-nums">
                {formatMs(oneWayMs)}
              </span>
              <span className="cable-inspector__stat-unit">ms</span>
            </div>
            <span className="cable-inspector__stat-label">One-way</span>
          </div>
          <div className="cable-inspector__stat">
            <div className="cable-inspector__stat-val-row">
              <span className="cable-inspector__stat-value tabular-nums">
                {formatInt(stationCount)}
              </span>
            </div>
            <span className="cable-inspector__stat-label">
              {stationCount === 1 ? 'Station' : 'Stations'}
            </span>
          </div>
        </div>

        {globalScale && scaleCurve && (
          <div className="cable-inspector__dist">
            <div className="cable-inspector__scale-header">
              <span className="cable-inspector__dist-label">Global scale</span>
              <span className="cable-inspector__scale-meta tabular-nums">
                <strong>{ordinalSuffix(globalScale.percentile)} pct</strong> · #{globalScale.rank} of {globalScale.total}
              </span>
            </div>
            <svg width="100%" height={scaleCurve.H} viewBox={`0 0 ${scaleCurve.W} ${scaleCurve.H}`} aria-hidden="true">
              <defs>
                <linearGradient id={scaleGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#52B2FF" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#52B2FF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={scaleCurve.areaD} fill={`url(#${scaleGradId})`} />
              <path d={scaleCurve.lineD} fill="none" stroke="#52B2FF" strokeOpacity="0.85" strokeWidth="1.5" />
              <line
                x1={scaleCurve.dotX}
                x2={scaleCurve.dotX}
                y1={scaleCurve.dotY}
                y2={scaleCurve.H}
                stroke="#52B2FF"
                strokeOpacity="0.3"
                strokeWidth="1"
              />
              <circle
                cx={scaleCurve.dotX}
                cy={scaleCurve.dotY}
                r="5"
                fill={isSevered ? '#FF4260' : '#52B2FF'}
                fillOpacity="0.35"
              />
              <circle
                cx={scaleCurve.dotX}
                cy={scaleCurve.dotY}
                r="2.6"
                fill="#FFFFFF"
                stroke={isSevered ? '#FF4260' : '#52B2FF'}
                strokeWidth="1"
              />
            </svg>
            <div className="cable-inspector__scale-axis tabular-nums">
              <span>{formatShortKm(globalScale.minKm)}</span>
              <span>{formatShortKm(globalScale.maxKm)}</span>
            </div>
          </div>
        )}

        {detailsOpen && (cable.owners || cable.suppliers || (cable.landingStations && cable.landingStations.length > 0)) && (
          <div className="cable-inspector__details thin-scroll">
            {cable.owners && (
              <div className="cable-inspector__detail-row">
                <span className="cable-inspector__detail-label">Owners</span>
                <span className="cable-inspector__detail-val">{cable.owners}</span>
              </div>
            )}
            {cable.suppliers && (
              <div className="cable-inspector__detail-row">
                <span className="cable-inspector__detail-label">Supplier</span>
                <span className="cable-inspector__detail-val">{cable.suppliers}</span>
              </div>
            )}
            {cable.landingStations && cable.landingStations.length > 0 && (
              <div className="cable-inspector__detail-row cable-inspector__detail-row--col">
                <span className="cable-inspector__detail-label">Landing points</span>
                <span className="cable-inspector__detail-val">
                  {cable.landingStations.join(' · ')}
                </span>
              </div>
            )}
            {cable.url && (
              <div className="cable-inspector__detail-row">
                <span className="cable-inspector__detail-label">Website</span>
                <a
                  href={cable.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cable-inspector__detail-link"
                >
                  {cable.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              </div>
            )}
          </div>
        )}

        </div>

        <div className="cable-inspector__stagger-4">
          <Button
            variant="secondary"
            size="md"
            fullWidth
            className={`cable-inspector__action-btn ${isSevered ? 'is-severed' : ''}`}
            tone={isSevered ? 'blue' : undefined}
            onClick={() => (isSevered ? repairCable(cable.id) : severCable(cable.id))}
          >
            {isSevered ? 'Repair Cable' : 'Sever Cable'}
          </Button>
        </div>
      </div>
        </div>
      </DistortionWave>
    </div>
  );

  if (isMobile) {
    return (
      <div
        className="cable-inspector-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedCable(null);
        }}
      >
        {cardInner}
      </div>
    );
  }

  return (
    <>
      <svg className={`cable-leader-svg ${isClosing ? 'is-closing' : ''}`} aria-hidden="true">
        <line
          ref={leaderLineRef}
          className="cable-leader-svg__line"
          stroke={isSevered ? '#FF4260' : '#52B2FF'}
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        <circle
          ref={leaderRingRef}
          r="8"
          fill="none"
          stroke={isSevered ? '#FF4260' : '#52B2FF'}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          className="cable-leader-svg__ring"
        />
        <circle
          ref={leaderDotRef}
          r="3.2"
          fill={isSevered ? '#FF4260' : '#FFFFFF'}
          stroke={isSevered ? '#FF4260' : '#52B2FF'}
          strokeWidth="1.5"
        />
      </svg>
      <div
        ref={wrapperRef}
        className="cable-inspector"
        style={{ transform: `translate3d(${boxPlacement.left}px, ${boxPlacement.top}px, 0)` }}
      >
        {cardInner}
      </div>
    </>
  );
};
