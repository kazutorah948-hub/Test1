import { useState } from 'react';
import type { LeetifyMatchItem } from '../types';
import {
  formatDecimal,
  formatLeetifyRating,
  formatMapName,
  formatShortDate,
} from '../lib/leetifyFormat';

interface RatingTrendChartProps {
  matches: LeetifyMatchItem[];
}

export function LeetifyRatingTrendChart({ matches }: RatingTrendChartProps) {
  // Show chronological order (oldest -> newest)
  const points = [...matches]
    .reverse()
    .filter((m) => typeof m.leetifyRating === 'number' && Number.isFinite(m.leetifyRating));

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-5 text-center text-xs text-[#A6B0BF]">
        Недостаточно матчей для графика тренда Leetify Rating.
      </div>
    );
  }

  const width = 640;
  const height = 190;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const vals = points.map((p) => p.leetifyRating as number);
  const rawMin = Math.min(0, ...vals);
  const rawMax = Math.max(0, ...vals);
  const spread = Math.max(2, rawMax - rawMin);
  const yMin = rawMin - spread * 0.14;
  const yMax = rawMax + spread * 0.14;

  const toX = (i: number) =>
    padLeft + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const toY = (v: number) => padTop + ((yMax - v) / (yMax - yMin)) * innerH;

  const zeroY = toY(0);
  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.leetifyRating as number).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${toX(points.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const selected = activeIndex !== null ? points[activeIndex] : points[points.length - 1];
  const tickValues = [yMax, 0, yMin];

  return (
    <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#F4F6F9]">Тренд Leetify Rating</p>
          <p className="text-[11px] text-[#A6B0BF]">
            Последние {points.length} матчей (от старых к новым)
          </p>
        </div>
        {selected && (
          <div className="text-right font-mono-tabular">
            <p className="text-xs font-bold text-[#F4F6F9]">
              {formatLeetifyRating(selected.leetifyRating)}{' '}
              <span className="font-sans font-normal text-[11px] text-[#A6B0BF]">
                · {formatMapName(selected.mapName)}
              </span>
            </p>
            <p className="text-[11px] text-[#747F91]">
              {formatShortDate(selected.finishedAt)}
              {selected.ourScore !== null && selected.opponentScore !== null
                ? ` · ${selected.ourScore}:${selected.opponentScore}`
                : ''}
            </p>
          </div>
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[170px] sm:h-[190px] block"
          role="img"
          aria-label="График Leetify Rating по последним матчам"
          onMouseLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id="leetifyAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--brand-accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal reference lines */}
          {tickValues.map((tv, idx) => {
            const y = toY(tv);
            const isZero = idx === 1;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isZero ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}
                  strokeDasharray={isZero ? '4 4' : undefined}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#747F91] text-[10px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {isZero ? '0' : tv > 0 ? `+${tv.toFixed(0)}` : tv.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Area fill */}
          <path d={areaPath} fill="url(#leetifyAreaFill)" />

          {/* Line */}
          <path
            d={linePath}
            fill="none"
            stroke="var(--brand-accent)"
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Interactive nodes */}
          {points.map((p, i) => {
            const cx = toX(i);
            const cy = toY(p.leetifyRating as number);
            const isActive = activeIndex === i;
            const dotColor =
              p.outcome === 'win'
                ? '#22C55E'
                : p.outcome === 'loss'
                  ? '#EF4444'
                  : 'var(--brand-accent)';
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => setActiveIndex(i)}
              >
                <rect
                  x={cx - Math.max(8, innerW / points.length / 2)}
                  y={padTop}
                  width={Math.max(16, innerW / points.length)}
                  height={innerH}
                  fill="transparent"
                />
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={height - padBottom}
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5.2 : 3.2}
                  fill={dotColor}
                  stroke="#111318"
                  strokeWidth={1.6}
                />
              </g>
            );
          })}

          {/* Start / end dates */}
          <text
            x={padLeft}
            y={height - 8}
            className="fill-[#747F91] text-[10px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatShortDate(points[0].finishedAt)}
          </text>
          <text
            x={width - padRight}
            y={height - 8}
            textAnchor="end"
            className="fill-[#747F91] text-[10px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatShortDate(points[points.length - 1].finishedAt)}
          </text>
        </svg>
      </div>
    </div>
  );
}

interface MatchMetricChartProps {
  matches: LeetifyMatchItem[];
}

export function MatchMetricBarChart({ matches }: MatchMetricChartProps) {
  const [metric, setMetric] = useState<'adr' | 'kd'>('adr');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const ordered = [...matches].reverse().slice(-20);
  const points = ordered.filter((m) =>
    metric === 'adr'
      ? typeof m.adr === 'number' && Number.isFinite(m.adr)
      : typeof m.kd === 'number' && Number.isFinite(m.kd)
  );

  const width = 640;
  const height = 180;
  const padLeft = 40;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const vals = points.map((p) => (metric === 'adr' ? (p.adr as number) : (p.kd as number)));
  const maxVal = vals.length > 0 ? Math.max(...vals, metric === 'adr' ? 100 : 2) * 1.12 : 100;
  const avgVal = vals.length > 0 ? vals.reduce((s, n) => s + n, 0) / vals.length : 0;

  const selected =
    activeIndex !== null && points[activeIndex]
      ? points[activeIndex]
      : points[points.length - 1];

  return (
    <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-[#111318] border border-white/[0.08]">
            {(['adr', 'kd'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMetric(m);
                  setActiveIndex(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase cursor-pointer transition-colors ${
                  metric === m ? 'brand-bg' : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
                }`}
              >
                {m === 'adr' ? 'ADR' : 'K/D'}
              </button>
            ))}
          </div>
          {vals.length > 0 && (
            <span className="text-[11px] text-[#A6B0BF] font-mono-tabular">
              ср. {metric === 'adr' ? avgVal.toFixed(1) : avgVal.toFixed(2)}
            </span>
          )}
        </div>

        {selected && (
          <p className="text-xs font-mono-tabular text-[#F4F6F9]">
            <span className="font-bold">
              {metric === 'adr'
                ? formatDecimal(selected.adr, 1)
                : formatDecimal(selected.kd, 2)}
            </span>{' '}
            <span className="font-sans text-[11px] text-[#A6B0BF]">
              · {formatMapName(selected.mapName)} ({formatShortDate(selected.finishedAt)})
            </span>
          </p>
        )}
      </div>

      {points.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#A6B0BF]">
          Детальные данные {metric === 'adr' ? 'ADR' : 'K/D'} по матчам отсутствуют.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[160px] sm:h-[180px] block"
          role="img"
          aria-label={`График ${metric === 'adr' ? 'ADR' : 'K/D'} по последним матчам`}
          onMouseLeave={() => setActiveIndex(null)}
        >
          {/* Baseline & average line */}
          <line
            x1={padLeft}
            y1={height - padBottom}
            x2={width - padRight}
            y2={height - padBottom}
            stroke="rgba(255,255,255,0.1)"
            strokeWidth={1}
          />
          {(() => {
            const avgY = padTop + ((maxVal - avgVal) / maxVal) * innerH;
            return (
              <g>
                <line
                  x1={padLeft}
                  y1={avgY}
                  x2={width - padRight}
                  y2={avgY}
                  stroke="rgba(255,255,255,0.28)"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={avgY + 3.5}
                  textAnchor="end"
                  className="fill-[#A6B0BF] text-[10px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {metric === 'adr' ? Math.round(avgVal) : avgVal.toFixed(1)}
                </text>
              </g>
            );
          })()}

          {points.map((p, i) => {
            const v = metric === 'adr' ? (p.adr as number) : (p.kd as number);
            const slotW = innerW / points.length;
            const barW = Math.max(8, Math.min(24, slotW * 0.64));
            const x = padLeft + i * slotW + (slotW - barW) / 2;
            const barH = Math.max(3, (v / maxVal) * innerH);
            const y = height - padBottom - barH;
            const isActive = activeIndex === i;
            const fill =
              p.outcome === 'win'
                ? 'rgba(34,197,94,0.82)'
                : p.outcome === 'loss'
                  ? 'rgba(239,68,68,0.75)'
                  : 'var(--brand-accent)';

            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => setActiveIndex(i)}
              >
                <rect
                  x={padLeft + i * slotW}
                  y={padTop}
                  width={slotW}
                  height={innerH}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={4}
                  fill={fill}
                  opacity={activeIndex === null || isActive ? 1 : 0.45}
                />
              </g>
            );
          })}

          <text
            x={padLeft}
            y={height - 7}
            className="fill-[#747F91] text-[10px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatShortDate(points[0].finishedAt)}
          </text>
          <text
            x={width - padRight}
            y={height - 7}
            textAnchor="end"
            className="fill-[#747F91] text-[10px]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatShortDate(points[points.length - 1].finishedAt)}
          </text>
        </svg>
      )}
    </div>
  );
}

interface SkillBarsProps {
  aim: number | null;
  positioning: number | null;
  utility: number | null;
}

export function LeetifySkillBars({ aim, positioning, utility }: SkillBarsProps) {
  const rows = [
    { label: 'Aim', value: aim, desc: 'Стрельба, преайм и реакция' },
    { label: 'Positioning', value: positioning, desc: 'Трейды и позиционирование' },
    { label: 'Utility', value: utility, desc: 'Флешки, HE и гранаты' },
  ];

  return (
    <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-3.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[#F4F6F9]">Рейтинги навыков Leetify</p>
        <span className="text-[11px] text-[#747F91]">Шкала 0–100 (50 — среднее)</span>
      </div>
      <div className="space-y-3">
        {rows.map((r) => {
          const hasValue = typeof r.value === 'number' && Number.isFinite(r.value);
          const pct = hasValue ? Math.max(0, Math.min(100, r.value as number)) : 0;
          const barColor = !hasValue
            ? 'bg-white/10'
            : pct >= 70
              ? 'bg-[#22C55E]'
              : pct >= 50
                ? 'bg-[var(--brand-accent)]'
                : 'bg-[#F59E0B]';
          return (
            <div key={r.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#F4F6F9]">{r.label}</span>
                  <span className="text-[11px] text-[#747F91] ml-2 hidden sm:inline">
                    {r.desc}
                  </span>
                </div>
                <span className="font-mono-tabular text-xs font-bold text-[#F4F6F9]">
                  {hasValue ? (r.value as number).toFixed(1) : '—'}
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-white/[0.07] overflow-hidden">
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-white/25 z-10"
                />
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
