import { useId, useState } from 'react';
import { GradeScaleMode, SemesterStat } from '../types/academic';
import { useAppLanguage } from '../utils/i18n';

interface GpaLineChartProps {
  semesterStats: SemesterStat[];
  scale: GradeScaleMode;
}

export function GpaLineChart({ semesterStats, scale }: GpaLineChartProps) {
  const { tr } = useAppLanguage();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const gradId = useId();
  const is4 = scale === '4';
  const maxVal = is4 ? 4.0 : 10.0;
  const ticks = is4 ? [0, 1, 2, 3, 4] : [0, 2.5, 5, 7.5, 10];

  const width = 680;
  const height = 240;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  if (semesterStats.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
        {tr('Chưa có học kỳ nào để hiển thị biểu đồ GPA.', 'No semesters yet to display GPA chart.')}
      </div>
    );
  }

  const points = semesterStats.map((s, idx) => {
    const x =
      semesterStats.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (semesterStats.length - 1)) * plotW;
    const actual = is4 ? s.gpa4 ?? s.projectedGpa4 : s.gpa10 ?? s.projectedGpa10;
    const target = is4 ? s.semester.Target_GPA_4 : s.semester.Target_GPA_10;
    const yActual = actual !== null ? padTop + plotH - (Math.min(maxVal, Math.max(0, actual)) / maxVal) * plotH : null;
    const yTarget = padTop + plotH - (Math.min(maxVal, Math.max(0, target)) / maxVal) * plotH;
    return { x, yActual, yTarget, actual, target, name: s.semester.Semester_Name };
  });

  const targetPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yTarget.toFixed(1)}`)
    .join(' ');

  const actualValid = points.filter((p) => p.yActual !== null);
  const actualPath = actualValid
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.yActual as number).toFixed(1)}`)
    .join(' ');

  const areaPath =
    actualValid.length >= 2
      ? `${actualPath} L ${actualValid[actualValid.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${actualValid[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="w-full">
      <div className="relative w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible" role="img" aria-label={tr('Biểu đồ GPA theo học kỳ', 'GPA chart by semester')}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D9488" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Gridlines */}
          {ticks.map((t) => {
            const y = padTop + plotH - (t / maxVal) * plotH;
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] tabular-nums"
                >
                  {t.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Area under actual line */}
          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

          {/* Target dashed line */}
          {points.length >= 2 && (
            <path d={targetPath} fill="none" stroke="#E5671C" strokeWidth="2" strokeDasharray="6 4" />
          )}

          {/* Actual solid line */}
          {actualValid.length >= 2 && (
            <path
              d={actualPath}
              fill="none"
              className="stroke-ueh-teal dark:stroke-teal-400"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Points & hover zones */}
          {points.map((p, idx) => (
            <g key={p.name + idx}>
              <circle
                cx={p.x}
                cy={p.yTarget}
                r={hoveredIdx === idx ? 5.5 : 4}
                className="fill-white dark:fill-slate-900"
                stroke="#E5671C"
                strokeWidth="2"
              />
              {p.yActual !== null && (
                <circle
                  cx={p.x}
                  cy={p.yActual}
                  r={hoveredIdx === idx ? 6 : 4.5}
                  className="fill-ueh-teal dark:fill-teal-400 stroke-white dark:stroke-slate-900"
                  strokeWidth="2"
                />
              )}
              <text
                x={p.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-400 text-[11px] font-medium"
              >
                {p.name}
              </text>
              <rect
                x={p.x - 36}
                y={padTop}
                width={72}
                height={plotH + 24}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>

        {hovered && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-[1.5px] bg-ueh-mint-soft dark:bg-teal-950/60 text-xs text-slate-800 dark:text-slate-200">
            <span className="font-bold text-ueh-teal dark:text-teal-300">{hovered.name}</span>
            <div className="flex items-center gap-4 tabular-nums">
              <span>
                {tr('Thực tế/Dự kiến:', 'Actual/Projected:')}{' '}
                <strong className="text-ueh-teal dark:text-teal-300">
                  {hovered.actual !== null ? hovered.actual.toFixed(2) : '—'}
                </strong>
              </span>
              <span>
                {tr('Mục tiêu:', 'Target:')} <strong className="text-ueh-orange dark:text-orange-400">{hovered.target.toFixed(2)}</strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-0.5 bg-ueh-teal dark:bg-teal-400 inline-block" />
          {tr('Thực tế / Dự kiến', 'Actual / Projected')}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-0.5 border-t-2 border-dashed border-ueh-orange inline-block" />
          {tr('Mục tiêu', 'Target')}
        </span>
      </div>
    </div>
  );
}
