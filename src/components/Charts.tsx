import { useState } from 'react';
import type { FatigueResponsePoint } from '@/src/types';

export interface BarChartBin {
  label: string;
  value: number;
  highlight?: boolean;
}

export interface BarChartSvgProps {
  bins: BarChartBin[];
  title?: string;
  xLabel?: string;
  yLabel?: string;
  yUnit?: string;
  decimals?: number;
}

export function BarChartSvg({
  bins,
  title = 'Bar distribution chart',
  xLabel,
  yLabel,
  yUnit,
  decimals = 0,
}: BarChartSvgProps) {
  if (!bins.length) return null;

  const w = 540;
  const h = 220;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 46;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...bins.map((b) => Number(b.value || 0)));
  const barW = Math.max(10, plotW / bins.length - 8);

  const gridTicks = [0, 1, 2, 3, 4];

  return (
    <svg
      className="chart-svg"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={title}
    >
      {gridTicks.map((t) => {
        const y = padT + (plotH * t) / 4;
        const val = ((maxVal * (4 - t)) / 4).toFixed(decimals);
        return (
          <g key={t}>
            <line
              x1={padL}
              y1={y}
              x2={w - padR}
              y2={y}
              stroke="rgba(36,72,85,0.14)"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10"
              fill="#5C727A"
            >
              {val}
            </text>
          </g>
        );
      })}
      <line
        x1={padL}
        y1={padT}
        x2={padL}
        y2={padT + plotH}
        stroke="#244855"
        strokeWidth="1.2"
      />
      <line
        x1={padL}
        y1={padT + plotH}
        x2={w - padR}
        y2={padT + plotH}
        stroke="#244855"
        strokeWidth="1.2"
      />
      {bins.map((b, idx) => {
        const v = Number(b.value || 0);
        const bh = (v / maxVal) * plotH;
        const x = padL + idx * (plotW / bins.length) + (plotW / bins.length - barW) / 2;
        const y = padT + plotH - bh;
        const fill = b.highlight ? '#E64833' : '#244855';
        return (
          <g key={`${b.label}-${idx}`}>
            <rect
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              width={barW.toFixed(1)}
              height={bh.toFixed(1)}
              fill={fill}
              rx="1"
            >
              <title>{`${b.label}: ${v}${yUnit ? ` ${yUnit}` : ''}`}</title>
            </rect>
            <text
              x={(x + barW / 2).toFixed(1)}
              y={(y - 4).toFixed(1)}
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10"
              fill="#172B33"
            >
              {v}
            </text>
            <text
              x={(x + barW / 2).toFixed(1)}
              y={padT + plotH + 16}
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10"
              fill="#415860"
            >
              {b.label}
            </text>
          </g>
        );
      })}
      {xLabel ? (
        <text
          x={padL + plotW / 2}
          y={h - 6}
          textAnchor="middle"
          fontFamily="Inter, sans-serif"
          fontSize="11"
          fill="#415860"
        >
          {xLabel}
        </text>
      ) : null}
      {yLabel ? (
        <text
          transform="rotate(-90)"
          x={-(padT + plotH / 2)}
          y="14"
          textAnchor="middle"
          fontFamily="Inter, sans-serif"
          fontSize="11"
          fill="#415860"
        >
          {yLabel}
        </text>
      ) : null}
    </svg>
  );
}

interface HoveredSNPoint {
  series: string;
  specimen: string;
  stress: number;
  cycles: number;
  runout: boolean;
}

export function FatigueSNChartSvg({ points }: { points: FatigueResponsePoint[] }) {
  const [hovered, setHovered] = useState<HoveredSNPoint | null>(null);

  const valid = points.filter(
    (p) =>
      Number(p.cycles_to_failure) > 0 &&
      Number.isFinite(Number(p.stress_amplitude_mpa))
  );
  if (!valid.length) return null;

  const w = 620;
  const h = 280;
  const padL = 62;
  const padR = 24;
  const padT = 20;
  const padB = 48;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const logXs = valid.map((p) => Math.log10(Number(p.cycles_to_failure)));
  const ys = valid.map((p) => Number(p.stress_amplitude_mpa));
  const minLogX = Math.floor(Math.min(...logXs));
  const maxLogX = Math.ceil(Math.max(...logXs, minLogX + 1));
  const minY = Math.floor(Math.min(...ys) / 50) * 50 - 25;
  const maxY = Math.ceil(Math.max(...ys) / 50) * 50 + 25;

  const mapX = (cycles: number): number =>
    padL + ((Math.log10(cycles) - minLogX) / (maxLogX - minLogX)) * plotW;
  const mapY = (stress: number): number =>
    padT + plotH - ((stress - minY) / Math.max(1, maxY - minY)) * plotH;

  const decades: number[] = [];
  for (let lx = minLogX; lx <= maxLogX; lx++) decades.push(lx);

  const yTicks = [0, 1, 2, 3, 4];

  const groups: Record<string, FatigueResponsePoint[]> = {};
  valid.forEach((pt) => {
    const key = String(pt.material_id || pt.grade_id || 'Series');
    if (!groups[key]) groups[key] = [];
    groups[key].push(pt);
  });
  const palette = ['#244855', '#E64833', '#874F41', '#1D6A54'];

  return (
    <div className="chart-frame">
      <div className={`chart-hud${hovered ? ' is-active' : ''}`}>
        {hovered ? (
          <>
            {hovered.series} · {hovered.specimen}
            <br />
            Sa: {hovered.stress} MPa · Nf: {hovered.cycles.toLocaleString()}
            {hovered.runout ? ' [RUNOUT]' : ''}
          </>
        ) : null}
      </div>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Fatigue S-N Response Curve"
      >
        {decades.map((lx) => {
          const gx = padL + ((lx - minLogX) / (maxLogX - minLogX)) * plotW;
          return (
            <g key={`x-${lx}`}>
              <line
                x1={gx}
                y1={padT}
                x2={gx}
                y2={padT + plotH}
                stroke="rgba(36,72,85,0.14)"
                strokeWidth="1"
              />
              <text
                x={gx}
                y={padT + plotH + 16}
                textAnchor="middle"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10"
                fill="#5C727A"
              >
                {`10^${lx}`}
              </text>
            </g>
          );
        })}
        {yTicks.map((s) => {
          const val = minY + ((maxY - minY) * s) / 4;
          const gy = mapY(val);
          return (
            <g key={`y-${s}`}>
              <line
                x1={padL}
                y1={gy}
                x2={w - padR}
                y2={gy}
                stroke="rgba(36,72,85,0.14)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={gy + 3}
                textAnchor="end"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10"
                fill="#5C727A"
              >
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}
        <line
          x1={padL}
          y1={padT}
          x2={padL}
          y2={padT + plotH}
          stroke="#244855"
          strokeWidth="1.3"
        />
        <line
          x1={padL}
          y1={padT + plotH}
          x2={w - padR}
          y2={padT + plotH}
          stroke="#244855"
          strokeWidth="1.3"
        />
        <text
          x={padL + plotW / 2}
          y={h - 6}
          textAnchor="middle"
          fontFamily="Inter, sans-serif"
          fontSize="11"
          fill="#415860"
        >
          Cycles to Failure Nf (log10 scale)
        </text>
        <text
          transform="rotate(-90)"
          x={-(padT + plotH / 2)}
          y="16"
          textAnchor="middle"
          fontFamily="Inter, sans-serif"
          fontSize="11"
          fill="#415860"
        >
          Stress Amplitude (MPa)
        </text>

        {Object.entries(groups).map(([seriesKey, rawPts], gIdx) => {
          const color = palette[gIdx % palette.length];
          const pts = rawPts
            .slice()
            .sort(
              (a, b) => Number(a.cycles_to_failure) - Number(b.cycles_to_failure)
            );
          const polyPoints =
            pts.length > 1
              ? pts
                  .map(
                    (p) =>
                      `${mapX(Number(p.cycles_to_failure)).toFixed(1)},${mapY(
                        Number(p.stress_amplitude_mpa)
                      ).toFixed(1)}`
                  )
                  .join(' ')
              : null;

          return (
            <g key={seriesKey}>
              {polyPoints ? (
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                  points={polyPoints}
                  opacity="0.75"
                />
              ) : null}
              {pts.map((p, pIdx) => {
                const cycles = Number(p.cycles_to_failure);
                const stress = Number(p.stress_amplitude_mpa);
                const cx = mapX(cycles);
                const cy = mapY(stress);
                const isRunout = Boolean(p.runout);
                const specimen = String(p.specimen_id || '');
                const onEnter = () =>
                  setHovered({
                    series: seriesKey,
                    specimen,
                    stress,
                    cycles,
                    runout: isRunout,
                  });
                const onLeave = () => setHovered(null);

                return isRunout ? (
                  <g key={`${seriesKey}-${pIdx}`}>
                    <circle
                      cx={cx.toFixed(1)}
                      cy={cy.toFixed(1)}
                      r="4.5"
                      fill="#FFFDF9"
                      stroke={color}
                      strokeWidth="2"
                      style={{ cursor: 'crosshair' }}
                      onMouseEnter={onEnter}
                      onMouseLeave={onLeave}
                    />
                    <path
                      d={`M ${(cx + 5).toFixed(1)} ${cy.toFixed(
                        1
                      )} l 10 0 m -3 -3 l 3 3 l -3 3`}
                      stroke={color}
                      strokeWidth="1.5"
                      fill="none"
                    />
                  </g>
                ) : (
                  <circle
                    key={`${seriesKey}-${pIdx}`}
                    cx={cx.toFixed(1)}
                    cy={cy.toFixed(1)}
                    r="4.5"
                    fill={color}
                    style={{ cursor: 'crosshair' }}
                    onMouseEnter={onEnter}
                    onMouseLeave={onLeave}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
