import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  Link2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import type { LeetifyPlayerDetail, TeamMember } from '../types';
import { api } from '../lib/api';
import {
  formatDataSource,
  formatDateTime,
  formatDecimal,
  formatLeetifyRating,
  formatMapName,
  formatPercent,
  formatPremierRating,
  formatShortDate,
  getLeetifyMatchUrl,
  getLeetifyProfileUrl,
  getLeetifyRatingColorClass,
  getPremierColorClass,
} from '../lib/leetifyFormat';
import { ModalSheet } from './ModalSheet';
import {
  LeetifyRatingTrendChart,
  LeetifySkillBars,
  MatchMetricBarChart,
} from './LeetifyCharts';
import { Button, PlayerAvatar } from './ui';

interface PlayerLeetifyModalProps {
  teamId: string;
  member: TeamMember;
  canEditSteamId: boolean;
  onEditSteamId: (member: TeamMember) => void;
  onLoaded?: (detail: LeetifyPlayerDetail) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export function PlayerLeetifyModal({
  teamId,
  member,
  canEditSteamId,
  onEditSteamId,
  onLoaded,
  onToast,
  onClose,
}: PlayerLeetifyModalProps) {
  const [data, setData] = useState<LeetifyPlayerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const onLoadedRef = useRef(onLoaded);
  const onToastRef = useRef(onToast);
  onLoadedRef.current = onLoaded;
  onToastRef.current = onToast;

  const loadPlayer = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      else setLoading(true);
      setFetchError(null);

      try {
        const res = await api.getMemberLeetify(teamId, member.id, force);
        setData(res.player);
        onLoadedRef.current?.(res.player);
        if (force) {
          if (res.player.cached && res.player.cooldownRemainingSec > 0 && !res.player.stale) {
            onToastRef.current(
              `Данные из кеша. Повторное обновление через ${res.player.cooldownRemainingSec} сек.`
            );
          } else if (res.player.status === 'ok') {
            onToastRef.current('Статистика Leetify обновлена');
          } else if (res.player.error) {
            onToastRef.current(res.player.error);
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Не удалось загрузить статистику Leetify';
        setFetchError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [teamId, member.id]
  );

  useEffect(() => {
    loadPlayer(false);
  }, [loadPlayer, member.steamId64]);

  const handleCopySteam = async () => {
    if (!member.steamId64) return;
    try {
      await navigator.clipboard.writeText(member.steamId64);
      setCopied(true);
      onToast('SteamID64 скопирован');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onToast('Не удалось скопировать');
    }
  };

  return (
    <ModalSheet
      title={member.nick}
      titleId="player-leetify-modal-title"
      maxWidthClass="sm:max-w-4xl"
      onClose={onClose}
    >
      <div className="space-y-5">
        {/* Player Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              nick={member.nick}
              sizeClass="w-12 h-12"
              textClass="text-base"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-xl font-bold text-[#F4F6F9] leading-none">
                  {member.nick}
                </p>
                <span className="text-xs text-[#A6B0BF]">{member.gameRole}</span>
                {data?.leetifyName && data.leetifyName !== member.nick && (
                  <span className="text-[11px] text-[#747F91]">
                    Leetify: {data.leetifyName}
                  </span>
                )}
              </div>
              {member.steamId64 ? (
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={handleCopySteam}
                    className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#A6B0BF] hover:text-[#F4F6F9] cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {member.steamId64}
                  </button>
                  <a
                    href={getLeetifyProfileUrl(member.steamId64)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] brand-text hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Leetify
                  </a>
                </div>
              ) : (
                <p className="text-xs text-[#747F91] mt-1">SteamID64 не привязан</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEditSteamId && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEditSteamId(member)}
              >
                <Link2 className="w-3.5 h-3.5" />
                {member.steamId64 ? 'SteamID64' : 'Привязать SteamID64'}
              </Button>
            )}
            {member.steamId64 && (
              <Button
                variant="primary"
                size="sm"
                disabled={loading || refreshing}
                onClick={() => loadPlayer(true)}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
                {refreshing ? 'Обновление...' : 'Обновить'}
              </Button>
            )}
          </div>
        </div>

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 rounded-xl skeleton-shimmer border border-white/[0.06]"
                />
              ))}
            </div>
            <div className="h-44 rounded-xl skeleton-shimmer border border-white/[0.06]" />
          </div>
        )}

        {/* Request error */}
        {!loading && fetchError && (
          <div className="rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
            <p className="text-xs text-[#FCA5A5] leading-relaxed">{fetchError}</p>
          </div>
        )}

        {/* Unlinked / Unconfigured / Private / Not found / Rate limited states */}
        {!loading && !fetchError && data && data.status !== 'ok' && (
          <div className="rounded-2xl bg-[#171A21] border border-white/[0.08] p-6 text-center space-y-3">
            {data.status === 'private' ? (
              <Lock className="w-7 h-7 text-[#F59E0B] mx-auto" />
            ) : data.status === 'unlinked' ? (
              <Link2 className="w-7 h-7 brand-text mx-auto" />
            ) : (
              <AlertTriangle className="w-7 h-7 text-[#FCA5A5] mx-auto" />
            )}
            <p className="font-display text-lg font-semibold text-[#F4F6F9]">
              {data.status === 'unlinked' && 'Привяжите SteamID64'}
              {data.status === 'unconfigured' && 'Ключ Leetify API не настроен'}
              {data.status === 'not_found' && 'Профиль не найден в Leetify'}
              {data.status === 'private' && 'Профиль скрыт настройками приватности'}
              {data.status === 'rate_limited' && 'Достигнут лимит запросов Leetify'}
              {data.status === 'error' && 'Не удалось получить статистику'}
            </p>
            {data.error && (
              <p className="text-xs text-[#A6B0BF] max-w-md mx-auto leading-relaxed">
                {data.error}
              </p>
            )}
            {data.status === 'unlinked' && canEditSteamId && (
              <div className="pt-1">
                <Button variant="primary" size="md" onClick={() => onEditSteamId(member)}>
                  Привязать SteamID64
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Loaded real Leetify stats */}
        {!loading && !fetchError && data && data.status === 'ok' && (
          <div className="space-y-5">
            {data.error && (
              <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#FCD34D]">
                {data.error}
              </div>
            )}

            {/* 8 Core KPI Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Premier Rating</p>
                <p
                  className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 leading-none ${getPremierColorClass(
                    data.premier
                  )}`}
                >
                  {formatPremierRating(data.premier)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Leetify Rating</p>
                <p
                  className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 leading-none ${getLeetifyRatingColorClass(
                    data.leetifyRating
                  )}`}
                >
                  {formatLeetifyRating(data.leetifyRating)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">K/D</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatDecimal(data.kd, 2)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">ADR</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatDecimal(data.adr, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Aim</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatDecimal(data.aim, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Positioning</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatDecimal(data.positioning, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Utility</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatDecimal(data.utility, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
                <p className="text-[11px] text-[#A6B0BF]">Win Rate</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F4F6F9] mt-1 leading-none">
                  {formatPercent(data.winrate, 1)}
                </p>
              </div>
            </div>

            {/* Extra real profile indicators */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">CT Leetify</p>
                <p
                  className={`font-mono-tabular text-xs font-semibold mt-0.5 ${getLeetifyRatingColorClass(
                    data.ctLeetify
                  )}`}
                >
                  {formatLeetifyRating(data.ctLeetify)}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">T Leetify</p>
                <p
                  className={`font-mono-tabular text-xs font-semibold mt-0.5 ${getLeetifyRatingColorClass(
                    data.tLeetify
                  )}`}
                >
                  {formatLeetifyRating(data.tLeetify)}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">HS%</p>
                <p className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] mt-0.5">
                  {formatPercent(data.hsPct, 1)}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">Реакция</p>
                <p className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] mt-0.5">
                  {data.reactionTimeMs !== null ? `${data.reactionTimeMs} мс` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">Preaim</p>
                <p className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] mt-0.5">
                  {data.preaim !== null ? `${data.preaim.toFixed(1)}°` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D0F13]/80 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-[#747F91]">Матчей всего</p>
                <p className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] mt-0.5">
                  {data.totalMatches !== null ? data.totalMatches : '—'}
                </p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <LeetifyRatingTrendChart matches={data.matches} />
              <MatchMetricBarChart matches={data.matches} />
            </div>

            <LeetifySkillBars
              aim={data.aim}
              positioning={data.positioning}
              utility={data.utility}
            />

            {/* Match History */}
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#F4F6F9]">
                  История матчей ({data.matches.length})
                </p>
                <span className="text-[11px] font-mono-tabular text-[#A6B0BF]">
                  W {data.recentWins} · L {data.recentLosses}
                  {data.recentDraws > 0 ? ` · D ${data.recentDraws}` : ''}
                </span>
              </div>

              {data.matches.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#A6B0BF]">
                  В публичной истории Leetify пока нет доступных матчей.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.06] bg-[#111318]/60 text-[10px] font-medium text-[#A6B0BF] uppercase tracking-wider">
                        <th className="py-2.5 pl-4 pr-2">Карта</th>
                        <th className="py-2.5 px-2">Счёт</th>
                        <th className="py-2.5 px-2">Режим</th>
                        <th className="py-2.5 px-2 text-right">Leetify</th>
                        <th className="py-2.5 px-2 text-right">K / D / A</th>
                        <th className="py-2.5 px-2 text-right">K/D</th>
                        <th className="py-2.5 px-2 text-right">ADR</th>
                        <th className="py-2.5 px-2 text-right">HS%</th>
                        <th className="py-2.5 pl-2 pr-4 text-right">Дата</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {data.matches.map((m) => {
                        const outcomeBadge =
                          m.outcome === 'win'
                            ? 'text-[#4ADE80]'
                            : m.outcome === 'loss'
                              ? 'text-[#FCA5A5]'
                              : 'text-[#A6B0BF]';
                        const outcomeLetter =
                          m.outcome === 'win'
                            ? 'W'
                            : m.outcome === 'loss'
                              ? 'L'
                              : m.outcome === 'draw'
                                ? 'D'
                                : '—';
                        return (
                          <tr
                            key={m.id}
                            className="hover:bg-white/[0.025] transition-colors text-xs"
                          >
                            <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                              <a
                                href={getLeetifyMatchUrl(m.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-[#F4F6F9] hover:text-[var(--brand-accent)] transition-colors"
                              >
                                {formatMapName(m.mapName)}
                                <ExternalLink className="w-3 h-3 text-[#747F91]" />
                              </a>
                            </td>
                            <td className="py-2.5 px-2 font-mono-tabular whitespace-nowrap">
                              <span className={`font-bold mr-1.5 ${outcomeBadge}`}>
                                {outcomeLetter}
                              </span>
                              <span className="text-[#F4F6F9]">
                                {m.ourScore !== null && m.opponentScore !== null
                                  ? `${m.ourScore}:${m.opponentScore}`
                                  : '—'}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-[11px] text-[#A6B0BF] whitespace-nowrap">
                              {formatDataSource(m.dataSource)}
                            </td>
                            <td
                              className={`py-2.5 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap ${getLeetifyRatingColorClass(
                                m.leetifyRating
                              )}`}
                            >
                              {formatLeetifyRating(m.leetifyRating)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-tabular text-[#A6B0BF] whitespace-nowrap">
                              {m.kills !== null && m.deaths !== null
                                ? `${m.kills}/${m.deaths}/${m.assists ?? 0}`
                                : '—'}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-tabular text-[#F4F6F9] whitespace-nowrap">
                              {formatDecimal(m.kd, 2)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-tabular text-[#F4F6F9] whitespace-nowrap">
                              {formatDecimal(m.adr, 1)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-tabular text-[#A6B0BF] whitespace-nowrap">
                              {formatPercent(m.hsPct, 0)}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right font-mono-tabular text-[#747F91] whitespace-nowrap">
                              {formatShortDate(m.finishedAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Data attribution & freshness */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#747F91] pt-1">
              <span>
                Источник: Leetify Public CS API
                {data.hasDetailedMatchStats
                  ? ` · K/D, ADR и HS% рассчитаны по ${data.recentMatchesCount} матчам`
                  : ' · Win Rate и рейтинги из профиля Leetify'}
              </span>
              <span className="font-mono-tabular">
                Обновлено: {formatDateTime(data.fetchedAt)}
                {data.stale ? ' (кеш)' : data.cached ? ' (из кеша)' : ''}
              </span>
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
