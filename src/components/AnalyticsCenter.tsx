import { useEffect, useMemo, useState } from 'react';
import { BarChart3, TrendingUp, Users, Map as MapIcon, Trophy } from 'lucide-react';
import type {
  LeetifyPlayerDetail,
  LeetifyPlayerSummary,
  TeamDetail,
} from '../types';
import { api } from '../lib/api';
import {
  formatDecimal,
  formatLeetifyRating,
  formatPremierRating,
  getPremierColorClass,
} from '../lib/leetifyFormat';
import { LeetifyRatingTrendChart, MatchMetricBarChart } from './LeetifyCharts';
import { PlayerAvatar, SurfaceCard } from './ui';

type PeriodFilter = 'all' | '90' | '30' | '14';
type SourceFilter = 'all' | 'team' | 'leetify';
type CompareMetric = 'leetifyRating' | 'aim' | 'positioning' | 'utility' | 'kd' | 'adr' | 'winrate';

const COMPARE_LABELS: Record<CompareMetric, string> = {
  leetifyRating: 'Leetify Rating',
  aim: 'Aim',
  positioning: 'Positioning',
  utility: 'Utility',
  kd: 'K/D',
  adr: 'ADR',
  winrate: 'Win Rate',
};

interface AnalyticsCenterProps {
  team: TeamDetail;
  leetifyMap: Record<string, LeetifyPlayerSummary>;
  leetifyConfigured: boolean;
}

export function AnalyticsCenter({
  team,
  leetifyMap,
  leetifyConfigured,
}: AnalyticsCenterProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [compareMetric, setCompareMetric] = useState<CompareMetric>('leetifyRating');

  // On-demand player form detail fetched strictly through existing server proxy
  const linkedMembers = useMemo(
    () => team.members.filter((m) => Boolean(m.steamId64)),
    [team.members]
  );
  const [selectedFormMemberId, setSelectedFormMemberId] = useState<string>(
    () => linkedMembers[0]?.id ?? ''
  );
  const [formDetail, setFormDetail] = useState<LeetifyPlayerDetail | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    if (!selectedFormMemberId && linkedMembers[0]?.id) {
      setSelectedFormMemberId(linkedMembers[0].id);
    }
  }, [linkedMembers, selectedFormMemberId]);

  useEffect(() => {
    if (source === 'team' || !selectedFormMemberId || !leetifyConfigured) {
      setFormDetail(null);
      return;
    }
    let cancelled = false;
    setFormLoading(true);
    api
      .getMemberLeetify(team.id, selectedFormMemberId, false)
      .then((res) => {
        if (!cancelled) setFormDetail(res.player);
      })
      .catch(() => {
        if (!cancelled) setFormDetail(null);
      })
      .finally(() => {
        if (!cancelled) setFormLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [team.id, selectedFormMemberId, leetifyConfigured, source]);

  const cutoffMs = useMemo(() => {
    if (period === 'all') return null;
    const days = Number(period);
    return Date.now() - days * 86_400_000;
  }, [period]);

  // Real completed team matches filtered by period
  const completedMatches = useMemo(() => {
    return team.matches
      .filter((m) => m.status === 'completed')
      .filter((m) => {
        if (!cutoffMs) return true;
        const ts = new Date(`${m.dateISO}T${m.time || '12:00'}:00`).getTime();
        return Number.isFinite(ts) && ts >= cutoffMs;
      })
      .sort((a, b) => `${a.dateISO}T${a.time}`.localeCompare(`${b.dateISO}T${b.time}`));
  }, [team.matches, cutoffMs]);

  // Cumulative team win-rate trajectory from real completed matches
  const teamTrajectory = useMemo(() => {
    let wins = 0;
    let total = 0;
    return completedMatches.map((m) => {
      if (m.result === 'win') {
        wins++;
        total++;
      } else if (m.result === 'loss') {
        total++;
      }
      const winrate = total > 0 ? Math.round((wins / total) * 100) : 0;
      return {
        id: m.id,
        label: m.opponent,
        dateISO: m.dateISO,
        result: m.result ?? 'draw',
        score:
          m.ourScore != null && m.opponentScore != null
            ? `${m.ourScore}:${m.opponentScore}`
            : null,
        winrate,
        wins,
        losses: total - wins,
      };
    });
  }, [completedMatches]);

  // Per-map winrate strictly from completed matches' playedMaps
  const mapWinrates = useMemo(() => {
    const agg: Record<string, { name: string; wins: number; losses: number; played: number }> = {};
    for (const m of team.maps) {
      agg[m.id] = { name: m.name, wins: 0, losses: 0, played: 0 };
    }
    for (const match of completedMatches) {
      if (!Array.isArray(match.playedMaps)) continue;
      for (const pm of match.playedMaps) {
        if (!agg[pm.mapId]) continue;
        agg[pm.mapId].played++;
        if (pm.ourScore > pm.opponentScore) agg[pm.mapId].wins++;
        else if (pm.ourScore < pm.opponentScore) agg[pm.mapId].losses++;
      }
    }
    return Object.entries(agg)
      .map(([id, v]) => ({
        id,
        ...v,
        winrate: v.played > 0 ? Math.round((v.wins / v.played) * 100) : null,
      }))
      .sort((a, b) => (b.winrate ?? -1) - (a.winrate ?? -1));
  }, [team.maps, completedMatches]);

  const anyMapPlayed = mapWinrates.some((m) => m.played > 0);

  // Filtered Leetify match list for player form chart
  const filteredFormMatches = useMemo(() => {
    const raw = formDetail?.matches ?? [];
    if (!cutoffMs) return raw;
    return raw.filter((m) => {
      if (!m.finishedAt) return true;
      const ts = new Date(m.finishedAt).getTime();
      return Number.isFinite(ts) && ts >= cutoffMs;
    });
  }, [formDetail, cutoffMs]);

  // Premier ratings list (only linked players with real positive Premier rating)
  const premierPlayers = useMemo(() => {
    return team.members
      .map((member) => ({ member, stats: leetifyMap[member.id] }))
      .filter(
        (x): x is { member: typeof team.members[number]; stats: LeetifyPlayerSummary } =>
          Boolean(x.stats && x.stats.status === 'ok' && x.stats.premier && x.stats.premier > 0)
      )
      .sort((a, b) => (b.stats.premier ?? 0) - (a.stats.premier ?? 0));
  }, [team.members, leetifyMap]);

  // Multi-player comparison values
  const comparisonRows = useMemo(() => {
    const rows = team.members
      .map((member) => {
        const stats = leetifyMap[member.id];
        if (!stats || stats.status !== 'ok') return null;
        const val = stats[compareMetric];
        if (typeof val !== 'number' || !Number.isFinite(val)) return null;
        return { member, value: val };
      })
      .filter((x): x is { member: typeof team.members[number]; value: number } => Boolean(x))
      .sort((a, b) => b.value - a.value);
    return rows;
  }, [team.members, leetifyMap, compareMetric]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const showTeam = source === 'all' || source === 'team';
  const showLeetify = source === 'all' || source === 'leetify';

  return (
    <div className="space-y-5">
      {/* Analytics Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] self-start overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Источник аналитики"
        >
          {(
            [
              { id: 'all', label: 'Все источники' },
              { id: 'team', label: 'Матчи команды' },
              { id: 'leetify', label: 'Leetify' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={source === tab.id}
              onClick={() => setSource(tab.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                source === tab.id ? 'brand-bg' : 'text-[#B3BDCB] hover:text-[#F4F6F9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] self-start"
          role="tablist"
          aria-label="Период анализа"
        >
          {(
            [
              { id: 'all', label: 'Всё время' },
              { id: '90', label: '90д' },
              { id: '30', label: '30д' },
              { id: '14', label: '14д' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`min-h-[32px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                period === p.id ? 'bg-[#1E222B] text-[#F4F6F9]' : 'text-[#838FA3] hover:text-[#F4F6F9]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Team Results Trend + Map Winrates */}
      {showTeam && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Cumulative Team Results Chart */}
          <SurfaceCard className="lg:col-span-7 rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 brand-text" />
                  Динамика результатов команды
                </h3>
                <p className="text-xs text-[#838FA3] mt-0.5">
                  Винрейт по завершённым матчам команды ({completedMatches.length})
                </p>
              </div>
              {teamTrajectory.length > 0 && (() => {
                const pt =
                  hoveredIdx !== null ? teamTrajectory[hoveredIdx] : teamTrajectory[teamTrajectory.length - 1];
                return (
                  <div className="text-right font-mono-tabular">
                    <p className="text-sm font-bold text-[#F4F6F9]">{pt.winrate}%</p>
                    <p className="text-[11px] text-[#838FA3]">
                      vs {pt.label}
                      {pt.score ? ` · ${pt.score}` : ''}
                    </p>
                  </div>
                );
              })()}
            </div>

            {teamTrajectory.length < 2 ? (
              <div className="flex-1 min-h-[180px] rounded-xl bg-[#171A21] border border-white/[0.06] flex flex-col items-center justify-center text-center p-6 gap-2">
                <BarChart3 className="w-6 h-6 text-[#6E7A8C]" />
                <p className="text-sm font-medium text-[#F4F6F9]">Недостаточно завершённых матчей</p>
                <p className="text-xs text-[#838FA3] max-w-xs">
                  Запишите минимум 2 результата матчей за выбранный период, чтобы построить график винрейта команды.
                </p>
              </div>
            ) : (
              <div className="flex-1 w-full overflow-hidden">
                {(() => {
                  const W = 620;
                  const H = 190;
                  const pL = 38;
                  const pR = 16;
                  const pT = 16;
                  const pB = 28;
                  const iW = W - pL - pR;
                  const iH = H - pT - pB;
                  const toX = (i: number) => pL + (i / (teamTrajectory.length - 1)) * iW;
                  const toY = (v: number) => pT + ((100 - v) / 100) * iH;
                  const line = teamTrajectory
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.winrate).toFixed(1)}`)
                    .join(' ');
                  const area = `${line} L ${toX(teamTrajectory.length - 1).toFixed(1)} ${(H - pB).toFixed(1)} L ${toX(0).toFixed(1)} ${(H - pB).toFixed(1)} Z`;

                  return (
                    <svg
                      viewBox={`0 0 ${W} ${H}`}
                      className="w-full h-[180px] sm:h-[200px] block"
                      role="img"
                      aria-label="График винрейта команды"
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      <defs>
                        <linearGradient id="teamTrendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--brand-accent)" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="var(--brand-accent-secondary)" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[100, 50, 0].map((tick) => {
                        const y = toY(tick);
                        return (
                          <g key={tick}>
                            <line
                              x1={pL}
                              y1={y}
                              x2={W - pR}
                              y2={y}
                              stroke={tick === 50 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)'}
                              strokeDasharray={tick === 50 ? '4 4' : undefined}
                              strokeWidth={1}
                            />
                            <text
                              x={pL - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              className="fill-[#838FA3] text-[10px]"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {tick}%
                            </text>
                          </g>
                        );
                      })}
                      <path d={area} fill="url(#teamTrendGrad)" />
                      <path
                        d={line}
                        fill="none"
                        stroke="var(--brand-accent)"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {teamTrajectory.map((p, i) => {
                        const cx = toX(i);
                        const cy = toY(p.winrate);
                        const fill =
                          p.result === 'win'
                            ? '#22C55E'
                            : p.result === 'loss'
                              ? '#EF4444'
                              : 'var(--brand-accent)';
                        return (
                          <g
                            key={p.id}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredIdx(i)}
                            onClick={() => setHoveredIdx(i)}
                          >
                            <circle cx={cx} cy={cy} r={hoveredIdx === i ? 5.5 : 3.5} fill={fill} stroke="#111318" strokeWidth={1.6} />
                          </g>
                        );
                      })}
                      <text x={pL} y={H - 8} className="fill-[#838FA3] text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                        {teamTrajectory[0].dateISO.slice(5)}
                      </text>
                      <text x={W - pR} y={H - 8} textAnchor="end" className="fill-[#838FA3] text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                        {teamTrajectory[teamTrajectory.length - 1].dateISO.slice(5)}
                      </text>
                    </svg>
                  );
                })()}
              </div>
            )}
          </SurfaceCard>

          {/* Map Winrates */}
          <SurfaceCard className="lg:col-span-5 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                <MapIcon className="w-4 h-4 brand-text" />
                Винрейт по картам
              </h3>
              <span className="text-xs font-mono-tabular text-[#838FA3]">
                {anyMapPlayed ? `${completedMatches.length} матчей` : 'Нет данных'}
              </span>
            </div>

            {!anyMapPlayed ? (
              <div className="min-h-[180px] rounded-xl bg-[#171A21] border border-white/[0.06] flex flex-col items-center justify-center text-center p-6 gap-2">
                <MapIcon className="w-6 h-6 text-[#6E7A8C]" />
                <p className="text-sm font-medium text-[#F4F6F9]">Карты ещё не сыграны</p>
                <p className="text-xs text-[#838FA3]">
                  Указывайте сыгранные карты в результатах матчей, чтобы видеть реальный процент побед.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {mapWinrates.map((m) => (
                  <li key={m.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F4F6F9]">{m.name}</span>
                      <span className="font-mono-tabular text-[#B3BDCB]">
                        {m.played > 0 ? (
                          <>
                            <span className="text-[#4ADE80]">{m.wins}W</span>
                            {' / '}
                            <span className="text-[#FCA5A5]">{m.losses}L</span>
                            {' · '}
                            <strong className="text-[#F4F6F9]">{m.winrate}%</strong>
                          </>
                        ) : (
                          <span className="text-[#6E7A8C]">0 игр</span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                      {m.winrate !== null && (
                        <div
                          style={{
                            width: `${m.winrate}%`,
                            background:
                              m.winrate >= 55
                                ? '#22C55E'
                                : m.winrate >= 45
                                  ? 'linear-gradient(90deg, var(--brand-accent), var(--brand-accent-secondary))'
                                  : '#EF4444',
                          }}
                          className="h-full rounded-full transition-all duration-500"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* Individual Form Dynamics + Premier Rating Snapshot */}
      {showLeetify && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <SurfaceCard className="lg:col-span-8 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 brand-text" />
                  Динамика игровой формы
                </h3>
                <p className="text-xs text-[#838FA3] mt-0.5">
                  Реальная история матчей игрока из Leetify Public CS API
                </p>
              </div>
              {linkedMembers.length > 0 && (
                <select
                  aria-label="Выбор игрока для графика формы"
                  value={selectedFormMemberId}
                  onChange={(e) => setSelectedFormMemberId(e.target.value)}
                  className="min-h-[38px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-[#F4F6F9] outline-none cursor-pointer"
                >
                  {linkedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nick}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!leetifyConfigured ? (
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-6 text-center text-xs text-[#B3BDCB]">
                Интеграция Leetify ожидает переменную окружения <span className="font-mono-tabular font-semibold">LEETIFY_API_KEY</span> на сервере.
              </div>
            ) : linkedMembers.length === 0 ? (
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-6 text-center text-xs text-[#B3BDCB]">
                Привяжите SteamID64 к участникам в таблице ниже, чтобы видеть графики их формы.
              </div>
            ) : formLoading ? (
              <div className="h-[190px] rounded-xl skeleton-shimmer border border-white/[0.05]" />
            ) : filteredFormMatches.length >= 2 ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <LeetifyRatingTrendChart matches={filteredFormMatches} />
                <MatchMetricBarChart matches={filteredFormMatches} />
              </div>
            ) : (
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-6 text-center text-xs text-[#B3BDCB]">
                У выбранного игрока недостаточно открытых матчей за выбранный период.
              </div>
            )}
          </SurfaceCard>

          {/* Premier Ratings Snapshot */}
          <SurfaceCard className="lg:col-span-4 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                <Trophy className="w-4 h-4 brand-text" />
                Рейтинг Premier
              </h3>
              <p className="text-xs text-[#838FA3] mt-0.5">
                Текущие значения из профиля Leetify
              </p>
            </div>

            {premierPlayers.length === 0 ? (
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-5 text-center text-xs text-[#B3BDCB] leading-relaxed">
                Нет доступных данных Premier Rating. Убедитесь, что игроки привязали SteamID64 и их профили открыты.
              </div>
            ) : (
              <ul className="space-y-3">
                {premierPlayers.map(({ member, stats }) => {
                  const pct = Math.min(100, Math.round(((stats.premier ?? 0) / 30000) * 100));
                  return (
                    <li key={member.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar nick={member.nick} sizeClass="w-6 h-6" textClass="text-[10px]" />
                          <span className="text-xs font-semibold text-[#F4F6F9] truncate">
                            {member.nick}
                          </span>
                        </div>
                        <span className={`font-mono-tabular text-xs font-bold ${getPremierColorClass(stats.premier)}`}>
                          {formatPremierRating(stats.premier)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            background: 'linear-gradient(90deg, var(--brand-accent), var(--brand-accent-secondary))',
                          }}
                          className="h-full rounded-full transition-all duration-500"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="text-[11px] text-[#838FA3] leading-relaxed pt-2 border-t border-white/[0.06]">
              Публичный API Leetify предоставляет текущий рейтинг Premier без исторического графика изменений — вымышленные точки не строятся.
            </p>
          </SurfaceCard>
        </div>
      )}

      {/* Multi-player comparison */}
      {showLeetify && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                <Users className="w-4 h-4 brand-text" />
                Сравнение участников команды
              </h3>
              <p className="text-xs text-[#838FA3] mt-0.5">
                Только реально загруженные показатели игроков
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#171A21] border border-white/[0.06]">
              {(Object.keys(COMPARE_LABELS) as CompareMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCompareMetric(m)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    compareMetric === m
                      ? 'brand-bg'
                      : 'text-[#B3BDCB] hover:text-[#F4F6F9]'
                  }`}
                >
                  {COMPARE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          {comparisonRows.length === 0 ? (
            <p className="text-xs text-[#838FA3] py-6 text-center">
              Пока нет загруженных профилей Leetify для сравнения участников.
            </p>
          ) : (() => {
            const values = comparisonRows.map((r) => r.value);
            const maxAbs =
              compareMetric === 'leetifyRating'
                ? Math.max(5, ...values.map((v) => Math.abs(v)))
                : compareMetric === 'winrate' ||
                    compareMetric === 'aim' ||
                    compareMetric === 'positioning' ||
                    compareMetric === 'utility'
                  ? 100
                  : Math.max(...values, compareMetric === 'kd' ? 1.5 : 100);

            return (
              <ul className="space-y-3">
                {comparisonRows.map(({ member, value }) => {
                  const pct =
                    compareMetric === 'leetifyRating'
                      ? Math.min(100, Math.max(6, (Math.abs(value) / maxAbs) * 100))
                      : Math.min(100, Math.max(4, (value / maxAbs) * 100));
                  const display =
                    compareMetric === 'leetifyRating'
                      ? formatLeetifyRating(value)
                      : compareMetric === 'winrate'
                        ? `${value.toFixed(1)}%`
                        : compareMetric === 'kd'
                          ? formatDecimal(value, 2)
                          : formatDecimal(value, 1);

                  return (
                    <li key={member.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar nick={member.nick} sizeClass="w-7 h-7" textClass="text-[10px]" />
                          <span className="font-semibold text-[#F4F6F9] truncate">{member.nick}</span>
                          <span className="text-[11px] text-[#838FA3] hidden sm:inline">
                            {member.gameRole}
                          </span>
                        </div>
                        <span className="font-mono-tabular font-bold text-[#F4F6F9]">{display}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            background:
                              compareMetric === 'leetifyRating' && value < 0
                                ? '#EF4444'
                                : 'linear-gradient(90deg, var(--brand-accent), var(--brand-accent-secondary))',
                          }}
                          className="h-full rounded-full transition-all duration-500"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </SurfaceCard>
      )}
    </div>
  );
}
