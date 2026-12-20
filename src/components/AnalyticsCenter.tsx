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
import { usePreferences } from '../contexts/PreferencesContext';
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
  const { t, lang } = usePreferences();
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [compareMetric, setCompareMetric] = useState<CompareMetric>('leetifyRating');

  const copy = useMemo(() => {
    if (lang === 'en') {
      return {
        allSources: 'All sources',
        teamMatches: 'Team matches',
        allTime: 'All time',
        d90: '90d',
        d30: '30d',
        d14: '14d',
        teamTrend: 'Team results trend',
        teamTrendSub: (n: number) => `Win rate across completed team matches (${n})`,
        notEnoughMatches: 'Not enough completed matches',
        notEnoughMatchesSub: 'Record at least 2 match results in this period to build the win-rate chart.',
        mapsNotPlayed: 'No maps played yet',
        mapsNotPlayedSub: 'Add played maps when recording match results to see real win rates.',
        formDynamics: 'Player form dynamics',
        formDynamicsSub: 'Real player match history from Leetify Public CS API',
        needApiKey: 'Leetify integration requires LEETIFY_API_KEY configured on the server.',
        linkSteamHint: 'Link SteamID64 to roster members below to view their form charts.',
        notEnoughLeetify: 'Selected player does not have enough public matches in this period.',
        premierSub: 'Current values from Leetify profile',
        noPremier: 'No Premier Rating data available. Make sure players linked SteamID64 and profiles are public.',
        premierNote: 'Public Leetify API returns current Premier Rating without historical snapshots.',
        compareTitle: 'Roster comparison',
        compareSub: 'Only real loaded player metrics',
        noCompare: 'No loaded Leetify profiles to compare yet.',
      };
    }
    if (lang === 'uk') {
      return {
        allSources: 'Усі джерела',
        teamMatches: 'Матчі команди',
        allTime: 'Весь час',
        d90: '90д',
        d30: '30д',
        d14: '14д',
        teamTrend: 'Динаміка результатів команди',
        teamTrendSub: (n: number) => `Вінрейт за завершеними матчами команди (${n})`,
        notEnoughMatches: 'Недостатньо завершених матчів',
        notEnoughMatchesSub: 'Запишіть мінімум 2 результати матчів за обраний період, щоб побудувати графік.',
        mapsNotPlayed: 'Карти ще не зіграні',
        mapsNotPlayedSub: 'Вказуйте зіграні карти в результатах матчів, щоб бачити реальний вінрейт.',
        formDynamics: 'Динаміка ігрової форми',
        formDynamicsSub: 'Реальна історія матчів гравця з Leetify Public CS API',
        needApiKey: 'Інтеграція Leetify очікує змінну середовища LEETIFY_API_KEY на сервері.',
        linkSteamHint: 'Привʼяжіть SteamID64 учасникам нижче, щоб бачити графіки форми.',
        notEnoughLeetify: 'У вибраного гравця недостатньо відкритих матчів за обраний період.',
        premierSub: 'Поточні значення з профілю Leetify',
        noPremier: 'Немає даних Premier Rating. Переконайтеся, що гравці привʼязали SteamID64 і профілі відкриті.',
        premierNote: 'Публічний API Leetify надає поточний Premier Rating без історичної кривої.',
        compareTitle: 'Порівняння учасників команди',
        compareSub: 'Лише реально завантажені показники гравців',
        noCompare: 'Поки немає завантажених профілів Leetify для порівняння.',
      };
    }
    if (lang === 'de') {
      return {
        allSources: 'Alle Quellen',
        teamMatches: 'Team-Matches',
        allTime: 'Gesamt',
        d90: '90T',
        d30: '30T',
        d14: '14T',
        teamTrend: 'Team-Ergebnistrend',
        teamTrendSub: (n: number) => `Siegquote aus abgeschlossenen Team-Matches (${n})`,
        notEnoughMatches: 'Zu wenige abgeschlossene Matches',
        notEnoughMatchesSub: 'Erfasse mindestens 2 Ergebnisse im Zeitraum für den Trendverlauf.',
        mapsNotPlayed: 'Noch keine Maps gespielt',
        mapsNotPlayedSub: 'Gib gespielte Maps bei Match-Ergebnissen an, um echte Siegquoten zu sehen.',
        formDynamics: 'Spielerform-Verlauf',
        formDynamicsSub: 'Echte Match-Historie über die Leetify Public CS API',
        needApiKey: 'Für Leetify wird LEETIFY_API_KEY auf dem Server benötigt.',
        linkSteamHint: 'Verknüpfe SteamID64 mit Spielern unten, um Form-Charts zu sehen.',
        notEnoughLeetify: 'Nicht genügend öffentliche Matches im gewählten Zeitraum.',
        premierSub: 'Aktuelle Werte aus dem Leetify-Profil',
        noPremier: 'Keine Premier-Rating-Daten verfügbar. Prüfe SteamID64 und öffentliche Profile.',
        premierNote: 'Die öffentliche Leetify API liefert nur das aktuelle Premier-Rating ohne Verlauf.',
        compareTitle: 'Teamvergleich',
        compareSub: 'Nur real geladene Spielerwerte',
        noCompare: 'Noch keine geladenen Leetify-Profile zum Vergleichen.',
      };
    }
    return {
      allSources: 'Все источники',
      teamMatches: 'Матчи команды',
      allTime: 'Всё время',
      d90: '90д',
      d30: '30д',
      d14: '14д',
      teamTrend: 'Динамика результатов команды',
      teamTrendSub: (n: number) => `Винрейт по завершённым матчам команды (${n})`,
      notEnoughMatches: 'Недостаточно завершённых матчей',
      notEnoughMatchesSub: 'Запишите минимум 2 результата матчей за выбранный период, чтобы построить график винрейта команды.',
      mapsNotPlayed: 'Карты ещё не сыграны',
      mapsNotPlayedSub: 'Указывайте сыгранные карты в результатах матчей, чтобы видеть реальный процент побед.',
      formDynamics: 'Динамика игровой формы',
      formDynamicsSub: 'Реальная история матчей игрока из Leetify Public CS API',
      needApiKey: 'Интеграция Leetify ожидает переменную окружения LEETIFY_API_KEY на сервере.',
      linkSteamHint: 'Привяжите SteamID64 к участникам в таблице ниже, чтобы видеть графики их формы.',
      notEnoughLeetify: 'У выбранного игрока недостаточно открытых матчей за выбранный период.',
      premierSub: 'Текущие значения из профиля Leetify',
      noPremier: 'Нет доступных данных Premier Rating. Убедитесь, что игроки привязали SteamID64 и их профили открыты.',
      premierNote: 'Публичный API Leetify предоставляет текущий рейтинг Premier без исторического графика изменений.',
      compareTitle: 'Сравнение участников команды',
      compareSub: 'Только реально загруженные показатели игроков',
      noCompare: 'Пока нет загруженных профилей Leetify для сравнения участников.',
    };
  }, [lang]);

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

  const filteredFormMatches = useMemo(() => {
    const raw = formDetail?.matches ?? [];
    if (!cutoffMs) return raw;
    return raw.filter((m) => {
      if (!m.finishedAt) return true;
      const ts = new Date(m.finishedAt).getTime();
      return Number.isFinite(ts) && ts >= cutoffMs;
    });
  }, [formDetail, cutoffMs]);

  const premierPlayers = useMemo(() => {
    return team.members
      .map((member) => ({ member, stats: leetifyMap[member.id] }))
      .filter(
        (x): x is { member: typeof team.members[number]; stats: LeetifyPlayerSummary } =>
          Boolean(x.stats && x.stats.status === 'ok' && x.stats.premier && x.stats.premier > 0)
      )
      .sort((a, b) => (b.stats.premier ?? 0) - (a.stats.premier ?? 0));
  }, [team.members, leetifyMap]);

  const comparisonRows = useMemo(() => {
    return team.members
      .map((member) => {
        const stats = leetifyMap[member.id];
        if (!stats || stats.status !== 'ok') return null;
        const val = stats[compareMetric];
        if (typeof val !== 'number' || !Number.isFinite(val)) return null;
        return { member, value: val };
      })
      .filter((x): x is { member: typeof team.members[number]; value: number } => Boolean(x))
      .sort((a, b) => b.value - a.value);
  }, [team.members, leetifyMap, compareMetric]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const showTeam = source === 'all' || source === 'team';
  const showLeetify = source === 'all' || source === 'leetify';

  return (
    <div className="space-y-5">
      {/* Analytics Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-surface border border-line self-start overflow-x-auto max-w-full"
          role="tablist"
          aria-label={t('analytics.title')}
        >
          {(
            [
              { id: 'all', label: copy.allSources },
              { id: 'team', label: copy.teamMatches },
              { id: 'leetify', label: 'Leetify' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={source === tab.id}
              onClick={() => setSource(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                source === tab.id ? 'brand-bg' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-surface border border-line self-start"
          role="tablist"
          aria-label={copy.allTime}
        >
          {(
            [
              { id: 'all', label: copy.allTime },
              { id: '90', label: copy.d90 },
              { id: '30', label: copy.d30 },
              { id: '14', label: copy.d14 },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                period === p.id ? 'bg-surface-raised text-ink' : 'text-ink-subtle hover:text-ink'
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
          <SurfaceCard className="lg:col-span-7 rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 brand-text" />
                  {copy.teamTrend}
                </h3>
                <p className="text-xs text-ink-subtle mt-0.5">
                  {copy.teamTrendSub(completedMatches.length)}
                </p>
              </div>
              {teamTrajectory.length > 0 && (() => {
                const pt =
                  hoveredIdx !== null ? teamTrajectory[hoveredIdx] : teamTrajectory[teamTrajectory.length - 1];
                return (
                  <div className="text-right font-mono-tabular">
                    <p className="text-sm font-bold text-ink">{pt.winrate}%</p>
                    <p className="text-[11px] text-ink-subtle">
                      vs {pt.label}
                      {pt.score ? ` · ${pt.score}` : ''}
                    </p>
                  </div>
                );
              })()}
            </div>

            {teamTrajectory.length < 2 ? (
              <div className="flex-1 min-h-[180px] rounded-xl bg-surface-elevated border border-line flex flex-col items-center justify-center text-center p-6 gap-2">
                <BarChart3 className="w-6 h-6 text-ink-subtle" />
                <p className="text-sm font-medium text-ink">{copy.notEnoughMatches}</p>
                <p className="text-xs text-ink-subtle max-w-xs">{copy.notEnoughMatchesSub}</p>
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
                      aria-label={copy.teamTrend}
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
                              stroke={tick === 50 ? 'var(--ui-line-strong)' : 'var(--ui-line)'}
                              strokeDasharray={tick === 50 ? '4 4' : undefined}
                              strokeWidth={1}
                            />
                            <text
                              x={pL - 6}
                              y={y + 3.5}
                              textAnchor="end"
                              fill="var(--ui-ink-subtle)"
                              className="text-[10px]"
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
                            <circle
                              cx={cx}
                              cy={cy}
                              r={hoveredIdx === i ? 5.5 : 3.5}
                              fill={fill}
                              stroke="var(--ui-surface)"
                              strokeWidth={1.6}
                            />
                          </g>
                        );
                      })}
                      <text
                        x={pL}
                        y={H - 8}
                        fill="var(--ui-ink-subtle)"
                        className="text-[10px]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {teamTrajectory[0].dateISO.slice(5)}
                      </text>
                      <text
                        x={W - pR}
                        y={H - 8}
                        textAnchor="end"
                        fill="var(--ui-ink-subtle)"
                        className="text-[10px]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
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
              <h3 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                <MapIcon className="w-4 h-4 brand-text" />
                {t('analytics.byMap')}
              </h3>
              <span className="text-xs font-mono-tabular text-ink-subtle">
                {anyMapPlayed ? t('dash.matchesPlayed', { n: completedMatches.length }) : t('common.noData')}
              </span>
            </div>

            {!anyMapPlayed ? (
              <div className="min-h-[180px] rounded-xl bg-surface-elevated border border-line flex flex-col items-center justify-center text-center p-6 gap-2">
                <MapIcon className="w-6 h-6 text-ink-subtle" />
                <p className="text-sm font-medium text-ink">{copy.mapsNotPlayed}</p>
                <p className="text-xs text-ink-subtle">{copy.mapsNotPlayedSub}</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {mapWinrates.map((m) => (
                  <li key={m.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{m.name}</span>
                      <span className="font-mono-tabular text-ink-muted">
                        {m.played > 0 ? (
                          <>
                            <span className="text-emerald-600 dark:text-[#4ADE80]">{m.wins}W</span>
                            {' / '}
                            <span className="text-red-600 dark:text-[#FCA5A5]">{m.losses}L</span>
                            {' · '}
                            <strong className="text-ink">{m.winrate}%</strong>
                          </>
                        ) : (
                          <span className="text-ink-subtle">{t('maps.matchesCount', { n: 0 })}</span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-hover overflow-hidden">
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
                <h3 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 brand-text" />
                  {copy.formDynamics}
                </h3>
                <p className="text-xs text-ink-subtle mt-0.5">{copy.formDynamicsSub}</p>
              </div>
              {linkedMembers.length > 0 && (
                <select
                  aria-label={t('common.player')}
                  value={selectedFormMemberId}
                  onChange={(e) => setSelectedFormMemberId(e.target.value)}
                  className="min-h-[40px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-ink outline-none cursor-pointer"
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
              <div className="rounded-xl bg-surface-elevated border border-line p-6 text-center text-xs text-ink-muted">
                {copy.needApiKey}
              </div>
            ) : linkedMembers.length === 0 ? (
              <div className="rounded-xl bg-surface-elevated border border-line p-6 text-center text-xs text-ink-muted">
                {copy.linkSteamHint}
              </div>
            ) : formLoading ? (
              <div className="h-[190px] rounded-xl skeleton-shimmer border border-line" />
            ) : filteredFormMatches.length >= 2 ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <LeetifyRatingTrendChart matches={filteredFormMatches} />
                <MatchMetricBarChart matches={filteredFormMatches} />
              </div>
            ) : (
              <div className="rounded-xl bg-surface-elevated border border-line p-6 text-center text-xs text-ink-muted">
                {copy.notEnoughLeetify}
              </div>
            )}
          </SurfaceCard>

          {/* Premier Ratings Snapshot */}
          <SurfaceCard className="lg:col-span-4 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                <Trophy className="w-4 h-4 brand-text" />
                Premier Rating
              </h3>
              <p className="text-xs text-ink-subtle mt-0.5">{copy.premierSub}</p>
            </div>

            {premierPlayers.length === 0 ? (
              <div className="rounded-xl bg-surface-elevated border border-line p-5 text-center text-xs text-ink-muted leading-relaxed">
                {copy.noPremier}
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
                          <span className="text-xs font-semibold text-ink truncate">
                            {member.nick}
                          </span>
                        </div>
                        <span className={`font-mono-tabular text-xs font-bold ${getPremierColorClass(stats.premier)}`}>
                          {formatPremierRating(stats.premier)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-hover overflow-hidden">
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

            <p className="text-[11px] text-ink-subtle leading-relaxed pt-2 border-t border-line">
              {copy.premierNote}
            </p>
          </SurfaceCard>
        </div>
      )}

      {/* Multi-player comparison */}
      {showLeetify && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                <Users className="w-4 h-4 brand-text" />
                {copy.compareTitle}
              </h3>
              <p className="text-xs text-ink-subtle mt-0.5">{copy.compareSub}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface-elevated border border-line">
              {(Object.keys(COMPARE_LABELS) as CompareMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCompareMetric(m)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    compareMetric === m
                      ? 'brand-bg'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {COMPARE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          {comparisonRows.length === 0 ? (
            <p className="text-xs text-ink-subtle py-6 text-center">{copy.noCompare}</p>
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
                          <span className="font-semibold text-ink truncate">{member.nick}</span>
                          <span className="text-[11px] text-ink-subtle hidden sm:inline">
                            {member.gameRole}
                          </span>
                        </div>
                        <span className="font-mono-tabular font-bold text-ink">{display}</span>
                      </div>
                      <div className="h-2 rounded-full bg-hover overflow-hidden">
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
