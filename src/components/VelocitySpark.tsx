import React, { useEffect, useId, useMemo, useRef } from 'react';
import { pulseBus } from '../lib/animation';
import { formatPercent, formatVelocityKmS } from '../lib/format';
import type { Route } from '../types/atlas';

interface VelocitySparkProps {
  route: Route | null;
  baselineRoute: Route | null;
  rerouted: boolean;
}

const W = 320;
const H = 52;
const PAD_Y = 6;
const MAX_VEL = 215000;

function sampleCurvePoints(route: Route | null): [number, number][] {
  if (!route || route.status !== 'ok' || route.segmentSpeeds.length === 0) {
    return [
      [0, H - PAD_Y],
      [W, H - PAD_Y],
    ];
  }

  // Resample into ~22 smooth buckets across the route
  const buckets = 22;
  const pts: [number, number][] = [];
  const segs = route.segmentSpeeds;

  for (let i = 0; i < buckets; i++) {
    const t = i / (buckets - 1);
    let sum = 0;
    let weightSum = 0;
    for (const s of segs) {
      const dist = Math.abs(s.fraction - t);
      const w = Math.exp(-(dist * dist) / 0.0045);
      sum += s.effectiveKmS * w;
      weightSum += w;
    }
    const vel = weightSum > 0 ? sum / weightSum : route.effectiveVelocityKmS;
    const norm = Math.max(0.04, Math.min(0.98, vel / MAX_VEL));
    const x = t * W;
    const y = H - PAD_Y - norm * (H - PAD_Y * 2);
    pts.push([x, y]);
  }
  return pts;
}

function catmullRomToSvgPath(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = Math.max(2, Math.min(H - 2, p1[1] + (p2[1] - p0[1]) / 6));
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = Math.max(2, Math.min(H - 2, p2[1] - (p3[1] - p1[1]) / 6));

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

function interpolateYAtFraction(pts: [number, number][], frac: number): number {
  if (pts.length === 0) return H - PAD_Y;
  const f = Math.max(0, Math.min(1, frac));
  const scaled = f * (pts.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(pts.length - 1, i0 + 1);
  const t = scaled - i0;
  return pts[i0][1] + (pts[i1][1] - pts[i0][1]) * t;
}

export const VelocitySpark: React.FC<VelocitySparkProps> = ({
  route,
  baselineRoute,
  rerouted,
}) => {
  const gradId = useId();
  const glowId = useId();

  const speedTextRef = useRef<HTMLSpanElement>(null);
  const pctTextRef = useRef<HTMLSpanElement>(null);
  const cursorLineRef = useRef<SVGLineElement>(null);
  const cursorDotRef = useRef<SVGCircleElement>(null);
  const cursorGlowRef = useRef<SVGCircleElement>(null);

  const pts = useMemo(() => sampleCurvePoints(route), [route]);
  const linePath = useMemo(() => catmullRomToSvgPath(pts), [pts]);
  const areaPath = useMemo(
    () => `${linePath} L ${W} ${H} L 0 ${H} Z`,
    [linePath],
  );

  const baselinePath = useMemo(() => {
    if (!rerouted || !baselineRoute) return '';
    return catmullRomToSvgPath(sampleCurvePoints(baselineRoute));
  }, [rerouted, baselineRoute]);

  const isIsolated = !route || route.status === 'isolated';

  useEffect(() => {
    if (isIsolated) return;
    return pulseBus.subscribe((frame) => {
      if (!frame.active) return;
      if (speedTextRef.current) {
        speedTextRef.current.textContent = formatVelocityKmS(frame.effectiveKmS);
      }
      if (pctTextRef.current) {
        pctTextRef.current.textContent = ` · ${formatPercent(frame.percentC)} c`;
      }
      const cx = (frame.progress * W).toFixed(2);
      const cy = interpolateYAtFraction(pts, frame.progress).toFixed(2);
      if (cursorLineRef.current) {
        cursorLineRef.current.setAttribute('x1', cx);
        cursorLineRef.current.setAttribute('x2', cx);
      }
      if (cursorDotRef.current) {
        cursorDotRef.current.setAttribute('cx', cx);
        cursorDotRef.current.setAttribute('cy', cy);
      }
      if (cursorGlowRef.current) {
        cursorGlowRef.current.setAttribute('cx', cx);
        cursorGlowRef.current.setAttribute('cy', cy);
      }
    });
  }, [isIsolated, pts]);

  return (
    <div className="velocity-spark">
      <div className="velocity-spark__header">
        <span className="velocity-spark__label">Velocity</span>
        {isIsolated ? (
          <span className="velocity-spark__readout velocity-spark__readout--isolated tabular-nums">
            0 km/s · Isolated
          </span>
        ) : (
          <span className="velocity-spark__readout tabular-nums">
            <span ref={speedTextRef}>{formatVelocityKmS(route.effectiveVelocityKmS)}</span>
            <span ref={pctTextRef} className="velocity-spark__pct">
              {' '}
              · {formatPercent(route.percentC)} c
            </span>
          </span>
        )}
      </div>

      <svg
        className="velocity-spark__svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#52B2FF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#52B2FF" stopOpacity="0" />
          </linearGradient>
          <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Grid lines at 25%, 50%, 75% */}
        {[0.25, 0.5, 0.75].map((r) => (
          <line
            key={r}
            x1={0}
            x2={W}
            y1={H * r}
            y2={H * r}
            stroke="#EEF1F6"
            strokeOpacity="0.06"
            strokeWidth="1"
          />
        ))}

        {isIsolated ? (
          <line
            x1={0}
            x2={W}
            y1={H - 4}
            y2={H - 4}
            stroke="#FF4260"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
        ) : (
          <>
            {baselinePath && (
              <path
                d={baselinePath}
                fill="none"
                stroke="#8E95A2"
                strokeOpacity="0.32"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
              d={linePath}
              fill="none"
              stroke="#52B2FF"
              strokeOpacity="0.82"
              strokeWidth="1.5"
            />
            <line
              ref={cursorLineRef}
              x1={0}
              x2={0}
              y1={4}
              y2={H}
              stroke="#52B2FF"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
            <circle
              ref={cursorGlowRef}
              cx={0}
              cy={H - PAD_Y}
              r="5"
              fill="#52B2FF"
              fillOpacity="0.4"
              filter={`url(#${glowId})`}
            />
            <circle ref={cursorDotRef} cx={0} cy={H - PAD_Y} r="2.5" fill="#FFFFFF" />
          </>
        )}
      </svg>

      <div className="velocity-spark__axis tabular-nums">
        <span>{route?.fromHub.code ?? '—'}</span>
        <span>c/n · 204k km/s</span>
        <span>{route?.toHub.code ?? '—'}</span>
      </div>
    </div>
  );
};
