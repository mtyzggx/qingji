import React from 'react';
import type { CategoryStatItem } from '../../services/analytics';
import { formatCents } from '../../utils/money';

interface DonutChartProps {
  items: CategoryStatItem[];
  totalCents: number;
  selectedCategoryId: string | null;
  onSelectCategory: (categoryId: string | null) => void;
  centerLabel: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  items,
  totalCents,
  selectedCategoryId,
  onSelectCategory,
  centerLabel,
}) => {
  const size = 200;
  const center = size / 2;
  const radius = 74;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  // Group small tail slices beyond top 7 into a clean "其他合并" arc if needed, while keeping top 8 distinct
  const slices = items.slice(0, 8);
  const rest = items.slice(8);
  const displaySlices =
    rest.length > 0
      ? [
          ...slices,
          {
            categoryId: '__rest__',
            name: '其余分类',
            icon: 'more-horizontal' as const,
            color: '#AEAEB2',
            amountCents: rest.reduce((s, x) => s + x.amountCents, 0),
            count: rest.reduce((s, x) => s + x.count, 0),
            percentage: rest.reduce((s, x) => s + x.percentage, 0),
          },
        ]
      : slices;

  const activeItem = selectedCategoryId
    ? displaySlices.find((s) => s.categoryId === selectedCategoryId) ||
      items.find((s) => s.categoryId === selectedCategoryId) ||
      null
    : null;

  let cumulativeFraction = 0;
  const gapPx = displaySlices.length > 1 ? 3 : 0;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-[200px] h-[200px]">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
          {/* Base track */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-black/[0.05] dark:text-white/[0.08]"
            strokeWidth={strokeWidth}
          />

          {totalCents > 0 &&
            displaySlices.map((slice) => {
              const fraction = slice.amountCents / totalCents;
              const rawLen = fraction * circumference;
              const segLen = Math.max(2, rawLen - gapPx);
              const dashOffset = -cumulativeFraction * circumference;
              cumulativeFraction += fraction;

              const isFocused = !selectedCategoryId || selectedCategoryId === slice.categoryId;
              const isSelected = selectedCategoryId === slice.categoryId;

              return (
                <circle
                  key={slice.categoryId}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isSelected ? strokeWidth + 3 : strokeWidth}
                  strokeDasharray={`${segLen} ${circumference - segLen}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  opacity={isFocused ? 1 : 0.3}
                  className="transition-all duration-200 cursor-pointer"
                  onClick={() =>
                    onSelectCategory(
                      slice.categoryId === '__rest__' || selectedCategoryId === slice.categoryId
                        ? null
                        : slice.categoryId
                    )
                  }
                />
              );
            })}
        </svg>

        {/* Center Readout */}
        <button
          type="button"
          onClick={() => onSelectCategory(null)}
          className="absolute inset-0 m-auto w-[124px] h-[124px] rounded-full flex flex-col items-center justify-center text-center px-2"
        >
          <span className="text-[11.5px] font-medium text-[#8E8E93] truncate max-w-full">
            {activeItem ? activeItem.name : centerLabel}
          </span>
          <span className="text-[19px] font-bold tabular-nums text-[#1C1C1E] dark:text-white leading-tight mt-0.5 truncate max-w-full">
            ¥{formatCents(activeItem ? activeItem.amountCents : totalCents, { trimZeros: true })}
          </span>
          {activeItem && (
            <span className="text-[11.5px] font-semibold tabular-nums mt-0.5" style={{ color: activeItem.color }}>
              {activeItem.percentage.toFixed(1)}%
            </span>
          )}
        </button>
      </div>

      {/* Compact Legend Chips */}
      {displaySlices.length > 0 && (
        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1.5 mt-3 px-2">
          {displaySlices.slice(0, 6).map((slice) => {
            const selected = selectedCategoryId === slice.categoryId;
            return (
              <button
                key={slice.categoryId}
                type="button"
                onClick={() =>
                  onSelectCategory(
                    slice.categoryId === '__rest__' || selected ? null : slice.categoryId
                  )
                }
                className={`inline-flex items-center gap-1.5 text-[12px] transition-opacity ${
                  selectedCategoryId && !selected ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-[#3A3A3C] dark:text-[#D1D1D6] font-medium">
                  {slice.name}
                </span>
                <span className="text-[#8E8E93] tabular-nums">
                  {slice.percentage.toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
