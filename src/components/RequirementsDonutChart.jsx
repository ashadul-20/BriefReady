import { useMemo, useState } from 'react';
import { buildRequirementsDistribution } from '../utils/chartDistribution.js';

const SVG_SIZE = 156;
const CENTER = SVG_SIZE / 2;
const RADIUS = 56;
const STROKE_WIDTH = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function RequirementsDonutChart({
  counts,
  activeCategoryFilter = null,
  onSelectCategory = null,
}) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const distribution = useMemo(
    () => buildRequirementsDistribution(counts),
    [counts]
  );

  const { total, nonZeroCount, segments } = distribution;
  const gapPx = nonZeroCount > 1 ? 2.5 : 0;

  const activeHoverSegment = hoveredKey
    ? segments.find((seg) => seg.key === hoveredKey) ?? null
    : null;
  const activeFilterSegment = activeCategoryFilter
    ? segments.find((seg) => seg.key === activeCategoryFilter) ?? null
    : null;

  function handleToggleCategory(key) {
    if (!onSelectCategory) return;
    onSelectCategory(activeCategoryFilter === key ? null : key);
  }

  return (
    <section
      aria-labelledby="requirements-distribution-heading"
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="requirements-distribution-heading"
          className="text-base font-semibold tracking-tight text-slate-900"
        >
          Requirements Distribution
        </h2>
        {activeFilterSegment ? (
          <button
            type="button"
            onClick={() => onSelectCategory?.(null)}
            className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            Clear filter &times;
          </button>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        {/* SVG Donut Ring */}
        <div className="relative flex shrink-0 items-center justify-center">
          <svg
            width={SVG_SIZE}
            height={SVG_SIZE}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            role="img"
            aria-label={`Requirements distribution donut chart showing ${total} total requirements`}
            className="-rotate-90 overflow-visible"
          >
            {/* Empty / base track */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={STROKE_WIDTH}
            />

            {total > 0
              ? segments.map((segment) => {
                  if (segment.count === 0) return null;
                  const rawArc = segment.ratio * CIRCUMFERENCE;
                  const visibleArc = Math.max(2, rawArc - gapPx);
                  const dashOffset = -(segment.startFraction * CIRCUMFERENCE + gapPx / 2);
                  const isHighlighted =
                    hoveredKey === segment.key || activeCategoryFilter === segment.key;
                  const isDimmed =
                    (activeCategoryFilter && activeCategoryFilter !== segment.key) ||
                    (hoveredKey && hoveredKey !== segment.key);

                  return (
                    <circle
                      key={segment.key}
                      cx={CENTER}
                      cy={CENTER}
                      r={RADIUS}
                      fill="none"
                      stroke={segment.hex}
                      strokeWidth={isHighlighted ? STROKE_WIDTH + 3 : STROKE_WIDTH}
                      strokeDasharray={`${visibleArc} ${CIRCUMFERENCE}`}
                      strokeDashoffset={dashOffset}
                      className="cursor-pointer transition-all duration-200 focus:outline-none"
                      style={{
                        opacity: isDimmed ? 0.38 : 1,
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Filter ${segment.label}: ${segment.count} (${segment.formattedPercentage})`}
                      aria-pressed={activeCategoryFilter === segment.key}
                      onMouseEnter={() => setHoveredKey(segment.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onFocus={() => setHoveredKey(segment.key)}
                      onBlur={() => setHoveredKey(null)}
                      onClick={() => handleToggleCategory(segment.key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleCategory(segment.key);
                        }
                      }}
                    >
                      <title>
                        {`${segment.label}: ${segment.count} (${segment.formattedPercentage})`}
                      </title>
                    </circle>
                  );
                })
              : null}
          </svg>

          {/* Center Total */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {activeHoverSegment
                ? activeHoverSegment.count
                : activeFilterSegment
                  ? activeFilterSegment.count
                  : total}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {activeHoverSegment
                ? activeHoverSegment.label
                : activeFilterSegment
                  ? activeFilterSegment.label
                  : 'Total'}
            </span>
          </div>

          {/* Interactive Hover Tooltip */}
          {activeHoverSegment ? (
            <div
              role="status"
              className="pointer-events-none -bottom-2 left-1/2 -translate-x-1/2 absolute z-20 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg"
            >
              {activeHoverSegment.label}: {activeHoverSegment.count} (
              {activeHoverSegment.formattedPercentage})
            </div>
          ) : null}
        </div>

        {/* Interactive Legend */}
        <ul className="w-full min-w-0 flex-1 space-y-1.5" aria-label="Requirements distribution legend">
          {segments.map((segment) => {
            const isSelected = activeCategoryFilter === segment.key;
            const isDimmed = activeCategoryFilter && !isSelected;

            return (
              <li key={segment.key}>
                <button
                  type="button"
                  onClick={() => handleToggleCategory(segment.key)}
                  onMouseEnter={() => setHoveredKey(segment.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  aria-pressed={isSelected}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelected
                      ? 'bg-indigo-50 font-semibold text-indigo-900 ring-1 ring-indigo-200'
                      : 'hover:bg-slate-50 text-slate-700'
                  } ${isDimmed ? 'opacity-55' : ''}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: segment.hex }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">{segment.label}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-slate-700 tabular-nums">
                    {segment.formattedPercentage}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
