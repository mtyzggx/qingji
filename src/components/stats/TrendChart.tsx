import React, { useMemo, useState } from 'react';
import type { TrendPoint } from '../../services/analytics';
import { formatCents } from '../../utils/money';

interface TrendChartProps {
  points: TrendPoint[];
  mode: 'monthly' | 'yearly';
  accentColor: string;
}

export const TrendChart: React.FC<TrendChartProps> = ({ points, mode, accentColor }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const width = 340;
  const height = 156;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { maxVal, avgVal, peakIdx } = useMemo(() => {
    let max = 0;
    let sum = 0;
    let pIdx = -1;
    points.forEach((p, idx) => {
      sum += p.amountCents;
      if (p.amountCents > max) {
        max = p.amountCents;
        pIdx = idx;
      }
    });
    const nonZeroAvg = points.length > 0 ? Math.round(sum / points.length) : 0;
    return { maxVal: max, avgVal: nonZeroAvg, peakIdx: pIdx };
  }, [points]);

  const effectiveIdx =
    activeIdx !== null && activeIdx < points.length
      ? activeIdx
      : peakIdx >= 0
        ? peakIdx
        : null;
  const activePoint = effectiveIdx !== null ? points[effectiveIdx] : null;

  const scaleY = (cents: number): number => {
    if (maxVal <= 0) return padTop + plotH;
    return padTop + plotH - (cents / maxVal) * plotH;
  };

  // Build smooth Bezier path for monthly line chart
  const { linePath, areaPath, coords } = useMemo(() => {
    if (points.length === 0) return { linePath: '', areaPath: '', coords: [] as { x: number; y: number }[] };
    const step = points.length > 1 ? plotW / (points.length - 1) : 0;
    const pts = points.map((p, idx) => ({
      x: padLeft + idx * step,
      y: scaleY(p.amountCents),
    }));

    if (pts.length === 1) {
      return { linePath: '', areaPath: '', coords: pts };
    }

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }

    const baseY = (padTop + plotH).toFixed(1);
    const area = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;
    return { linePath: d, areaPath: area, coords: pts };
  }, [points, maxVal]);

  const avgY = scaleY(avgVal);
  const gradientId = `qj-trend-grad-${mode}-${accentColor.replace('#', '')}`;

  return (
    <div className="space-y-2">
      {/* Top Interactive Readout */}
      <div className="flex items-center justify-between text-[12.5px]">
        <div className="text-[#8E8E93]">
          {activePoint ? (
            <span>
              <span className="font-medium text-[#3A3A3C] dark:text-[#D1D1D6]">
                {activePoint.label}
              </span>{' '}
              <span className="font-bold tabular-nums text-[#1C1C1E] dark:text-white ml-1">
                ¥{formatCents(activePoint.amountCents)}
              </span>
            </span>
          ) : (
            <span>暂无趋势数据</span>
          )}
        </div>
        <div className="text-[11.5px] text-[#8E8E93] tabular-nums">
          {mode === 'monthly' ? '日均' : '月均'} ¥{formatCents(avgVal, { trimZeros: true })}
        </div>
      </div>

      {/* SVG Visualization */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[156px] overflow-visible select-none"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.24" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Baseline */}
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + plotH}
          stroke="currentColor"
          className="text-black/[0.08] dark:text-white/[0.1]"
          strokeWidth="1"
        />

        {/* Subtle Average Dashed Guideline */}
        {maxVal > 0 && avgVal > 0 && (
          <line
            x1={padLeft}
            y1={avgY}
            x2={width - padRight}
            y2={avgY}
            stroke={accentColor}
            strokeOpacity="0.32"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {mode === 'monthly' ? (
          <>
            {maxVal > 0 && (
              <>
                <path d={areaPath} fill={`url(#${gradientId})`} />
                <path
                  d={linePath}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Active vertical guide & dot */}
            {effectiveIdx !== null && coords[effectiveIdx] && maxVal > 0 && (
              <g>
                <line
                  x1={coords[effectiveIdx].x}
                  y1={padTop}
                  x2={coords[effectiveIdx].x}
                  y2={padTop + plotH}
                  stroke={accentColor}
                  strokeOpacity="0.28"
                  strokeWidth="1"
                />
                <circle
                  cx={coords[effectiveIdx].x}
                  cy={coords[effectiveIdx].y}
                  r="4.5"
                  fill={accentColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* Invisible wide tap hit columns */}
            {coords.map((pt, idx) => {
              const colW = points.length > 1 ? plotW / points.length : plotW;
              return (
                <rect
                  key={points[idx].key}
                  x={pt.x - colW / 2}
                  y={padTop}
                  width={Math.max(8, colW)}
                  height={plotH + padBottom}
                  fill="transparent"
                  className="cursor-pointer"
                  onClick={() => setActiveIdx(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                />
              );
            })}

            {/* X-axis sparse labels */}
            {points.map((pt, idx) => {
              const isTick =
                idx === 0 ||
                idx === points.length - 1 ||
                idx === 9 ||
                idx === 19 ||
                (points.length <= 28 && idx === 14);
              if (!isTick || !coords[idx]) return null;
              return (
                <text
                  key={`lbl-${pt.key}`}
                  x={coords[idx].x}
                  y={height - 6}
                  textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
                  fontSize="10"
                  fill="#8E8E93"
                  className="tabular-nums"
                >
                  {pt.shortLabel}日
                </text>
              );
            })}
          </>
        ) : (
          /* Yearly 1-12 Month Rounded Pill Bars */
          <>
            {points.map((pt, idx) => {
              const slotW = plotW / 12;
              const barW = Math.min(16, slotW * 0.56);
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const barH =
                maxVal > 0 && pt.amountCents > 0
                  ? Math.max(4, (pt.amountCents / maxVal) * plotH)
                  : 2;
              const y = padTop + plotH - barH;
              const isSelected = effectiveIdx === idx;

              return (
                <g
                  key={pt.key}
                  className="cursor-pointer"
                  onClick={() => setActiveIdx(idx)}
                  onMouseEnter={() => setActiveIdx(idx)}
                >
                  {/* Transparent hit target */}
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH + padBottom}
                    fill="transparent"
                  />
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={barW / 2}
                    fill={pt.amountCents > 0 ? accentColor : '#AEAEB2'}
                    fillOpacity={pt.amountCents === 0 ? 0.2 : isSelected ? 1 : 0.45}
                    className="transition-all duration-150"
                  />
                  <text
                    x={padLeft + idx * slotW + slotW / 2}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={isSelected ? '600' : '400'}
                    fill={isSelected ? accentColor : '#8E8E93'}
                    className="tabular-nums"
                  >
                    {idx + 1}月
                  </text>
                </g>
              );
            })}
          </>
        )}
      </svg>
    </div>
  );
};
