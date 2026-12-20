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
import { usePreferences } from '../contexts/PreferencesContext';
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
  const { t, lang } = usePreferences();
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
            const sec = res.player.cooldownRemainingSec;
            onToastRef.current(
              lang === 'en'
                ? `Cached data. Retry in ${sec}s.`
                : lang === 'de'
                  ? `Zwischengespeichert. Neu laden in ${sec}s.`
                  : lang === 'uk'
                    ? `Дані з кешу. Повторне оновлення через ${sec} сек.`
                    : `Данные из кеша. Повторное обновление через ${sec} сек.`
            );
          } else if (res.player.status === 'ok') {
            onToastRef.current(t('app.toast.leetifySynced'));
          } else if (res.player.error) {
            onToastRef.current(res.player.error);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : t('leetify.noData');
        setFetchError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [teamId, member.id, lang, t]
  );

  useEffect(() => {
    loadPlayer(false);
  }, [loadPlayer, member.steamId64]);

  const handleCopySteam = async () => {
    if (!member.steamId64) return;
    try {
      await navigator.clipboard.writeText(member.steamId64);
      setCopied(true);
      onToast(t('app.toast.copied'));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onToast(t('app.toast.saveError'));
    }
  };

  const reactionLabel =
    lang === 'en' ? 'Reaction' : lang === 'de' ? 'Reaktion' : lang === 'uk' ? 'Реакція' : 'Реакция';
  const totalMatchesLabel =
    lang === 'en' ? 'Total matches' : lang === 'de' ? 'Matches gesamt' : lang === 'uk' ? 'Усього матчів' : 'Матчей всего';
  const msUnit = lang === 'en' || lang === 'de' ? 'ms' : 'мс';

  return (
    <ModalSheet
      title={member.nick}
      titleId="player-leetify-modal-title"
      maxWidthClass="sm:max-w-4xl"
      onClose={onClose}
    >
      <div className="space-y-5">
        {/* Player Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar nick={member.nick} sizeClass="w-12 h-12" textClass="text-base" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-xl font-bold text-ink leading-none">
                  {member.nick}
                </p>
                <span className="text-xs text-ink-muted">{member.gameRole}</span>
                {data?.leetifyName && data.leetifyName !== member.nick && (
                  <span className="text-[11px] text-ink-subtle">Leetify: {data.leetifyName}</span>
                )}
              </div>
              {member.steamId64 ? (
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={handleCopySteam}
                    className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-[#4ADE80]" />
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
                <p className="text-xs text-ink-subtle mt-1">{t('team.steamNotLinked')}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canEditSteamId && (
              <Button variant="secondary" size="sm" onClick={() => onEditSteamId(member)}>
                <Link2 className="w-3.5 h-3.5" />
                {member.steamId64 ? 'SteamID64' : t('team.linkSteam')}
              </Button>
            )}
            {member.steamId64 && (
              <Button
                variant="primary"
                size="sm"
                disabled={loading || refreshing}
                onClick={() => loadPlayer(true)}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? t('common.updating') : t('common.refresh')}
              </Button>
            )}
          </div>
        </div>

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-20 rounded-xl skeleton-shimmer border border-line" />
              ))}
            </div>
            <div className="h-44 rounded-xl skeleton-shimmer border border-line" />
          </div>
        )}

        {/* Request error */}
        {!loading && fetchError && (
          <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-[#FCA5A5] shrink-0 mt-0.5" />
            <p className="text-xs text-red-600 dark:text-[#FCA5A5] leading-relaxed">{fetchError}</p>
          </div>
        )}

        {/* Non-OK states */}
        {!loading && !fetchError && data && data.status !== 'ok' && (
          <div className="rounded-2xl bg-surface-elevated border border-line p-6 text-center space-y-3">
            {data.status === 'private' ? (
              <Lock className="w-7 h-7 text-amber-500 mx-auto" />
            ) : data.status === 'unlinked' ? (
              <Link2 className="w-7 h-7 brand-text mx-auto" />
            ) : (
              <AlertTriangle className="w-7 h-7 text-red-500 dark:text-[#FCA5A5] mx-auto" />
            )}
            <p className="font-display text-lg font-semibold text-ink">
              {data.status === 'unlinked' && t('team.linkSteam')}
              {data.status === 'unconfigured' && 'LEETIFY_API_KEY'}
              {data.status === 'not_found' && t('leetify.noData')}
              {data.status === 'private' && t('leetify.privateProfile')}
              {data.status === 'rate_limited' && 'Leetify API Rate Limit'}
              {data.status === 'error' && t('leetify.noData')}
            </p>
            {data.error && (
              <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">{data.error}</p>
            )}
            {data.status === 'unlinked' && canEditSteamId && (
              <div className="pt-1">
                <Button variant="primary" size="md" onClick={() => onEditSteamId(member)}>
                  {t('team.linkSteam')}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Loaded real Leetify stats */}
        {!loading && !fetchError && data && data.status === 'ok' && (
          <div className="space-y-5">
            {data.error && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-[#FCD34D]">
                {data.error}
              </div>
            )}

            {/* 8 Core KPI Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Premier Rating</p>
                <p
                  className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 leading-none ${getPremierColorClass(
                    data.premier
                  )}`}
                >
                  {formatPremierRating(data.premier)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Leetify Rating</p>
                <p
                  className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 leading-none ${getLeetifyRatingColorClass(
                    data.leetifyRating
                  )}`}
                >
                  {formatLeetifyRating(data.leetifyRating)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">K/D</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatDecimal(data.kd, 2)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">ADR</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatDecimal(data.adr, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Aim</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatDecimal(data.aim, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Positioning</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatDecimal(data.positioning, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Utility</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatDecimal(data.utility, 1)}
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] text-ink-muted">Win Rate</p>
                <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-ink mt-1 leading-none">
                  {formatPercent(data.winrate, 1)}
                </p>
              </div>
            </div>

            {/* Extra real profile indicators */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">CT Leetify</p>
                <p
                  className={`font-mono-tabular text-xs font-semibold mt-0.5 ${getLeetifyRatingColorClass(
                    data.ctLeetify
                  )}`}
                >
                  {formatLeetifyRating(data.ctLeetify)}
                </p>
              </div>
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">T Leetify</p>
                <p
                  className={`font-mono-tabular text-xs font-semibold mt-0.5 ${getLeetifyRatingColorClass(
                    data.tLeetify
                  )}`}
                >
                  {formatLeetifyRating(data.tLeetify)}
                </p>
              </div>
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">HS%</p>
                <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                  {formatPercent(data.hsPct, 1)}
                </p>
              </div>
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">{reactionLabel}</p>
                <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                  {data.reactionTimeMs !== null ? `${data.reactionTimeMs} ${msUnit}` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">Preaim</p>
                <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                  {data.preaim !== null ? `${data.preaim.toFixed(1)}°` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-inset border border-line px-3 py-2">
                <p className="text-[10px] text-ink-subtle">{totalMatchesLabel}</p>
                <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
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
            <div className="rounded-xl bg-surface-elevated border border-line overflow-hidden">
              <div className="px-4 py-3 border-b border-line flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  {t('leetify.recentMatches')} ({data.matches.length})
                </p>
                <span className="text-[11px] font-mono-tabular text-ink-muted">
                  W {data.recentWins} · L {data.recentLosses}
                  {data.recentDraws > 0 ? ` · D ${data.recentDraws}` : ''}
                </span>
              </div>

              {data.matches.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  {t('leetify.noData')}
                </div>
              ) : (
                <>
                  {/* Mobile-first compact match cards (<sm) */}
                  <ul className="sm:hidden divide-y divide-line">
                    {data.matches.map((m) => {
                      const outcomeBadge =
                        m.outcome === 'win'
                          ? 'text-emerald-600 dark:text-[#4ADE80]'
                          : m.outcome === 'loss'
                            ? 'text-red-600 dark:text-[#FCA5A5]'
                            : 'text-ink-muted';
                      const outcomeLetter =
                        m.outcome === 'win'
                          ? 'W'
                          : m.outcome === 'loss'
                            ? 'L'
                            : m.outcome === 'draw'
                              ? 'D'
                              : '—';
                      return (
                        <li key={m.id} className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={getLeetifyMatchUrl(m.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-[var(--brand-accent)]"
                            >
                              {formatMapName(m.mapName)}
                              <ExternalLink className="w-3 h-3 text-ink-subtle" />
                            </a>
                            <span className="font-mono-tabular text-sm">
                              <span className={`font-bold mr-1.5 ${outcomeBadge}`}>{outcomeLetter}</span>
                              <span className="font-semibold text-ink">
                                {m.ourScore !== null && m.opponentScore !== null
                                  ? `${m.ourScore}:${m.opponentScore}`
                                  : '—'}
                              </span>
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-2 text-center bg-inset rounded-lg p-2 border border-line">
                            <div>
                              <p className="text-[10px] text-ink-subtle">Leetify</p>
                              <p className={`font-mono-tabular text-xs font-bold ${getLeetifyRatingColorClass(m.leetifyRating)}`}>
                                {formatLeetifyRating(m.leetifyRating)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-subtle">K/D</p>
                              <p className="font-mono-tabular text-xs font-semibold text-ink">
                                {formatDecimal(m.kd, 2)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-subtle">ADR</p>
                              <p className="font-mono-tabular text-xs font-semibold text-ink">
                                {formatDecimal(m.adr, 1)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-subtle">HS%</p>
                              <p className="font-mono-tabular text-xs text-ink-muted">
                                {formatPercent(m.hsPct, 0)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-ink-subtle font-mono-tabular">
                            <span>{formatDataSource(m.dataSource)}</span>
                            <span>
                              {m.kills !== null && m.deaths !== null
                                ? `${m.kills}/${m.deaths}/${m.assists ?? 0} · `
                                : ''}
                              {formatShortDate(m.finishedAt)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Desktop table (sm+) */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full min-w-[620px] text-left border-collapse">
                      <thead>
                        <tr className="border-b border-line bg-inset text-[10px] font-medium text-ink-muted uppercase tracking-wider">
                          <th className="py-2.5 pl-4 pr-2">{t('matches.map')}</th>
                          <th className="py-2.5 px-2">{t('leetify.result')}</th>
                          <th className="py-2.5 px-2">Mode</th>
                          <th className="py-2.5 px-2 text-right">{t('leetify.rating')}</th>
                          <th className="py-2.5 px-2 text-right">K / D / A</th>
                          <th className="py-2.5 px-2 text-right">{t('leetify.kd')}</th>
                          <th className="py-2.5 px-2 text-right">{t('leetify.adr')}</th>
                          <th className="py-2.5 px-2 text-right">HS%</th>
                          <th className="py-2.5 pl-2 pr-4 text-right">{t('matches.date')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {data.matches.map((m) => {
                          const outcomeBadge =
                            m.outcome === 'win'
                              ? 'text-emerald-600 dark:text-[#4ADE80]'
                              : m.outcome === 'loss'
                                ? 'text-red-600 dark:text-[#FCA5A5]'
                                : 'text-ink-muted';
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
                              className="hover:bg-hover transition-colors text-xs"
                            >
                              <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                                <a
                                  href={getLeetifyMatchUrl(m.id)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-[var(--brand-accent)] transition-colors"
                                >
                                  {formatMapName(m.mapName)}
                                  <ExternalLink className="w-3 h-3 text-ink-subtle" />
                                </a>
                              </td>
                              <td className="py-2.5 px-2 font-mono-tabular whitespace-nowrap">
                                <span className={`font-bold mr-1.5 ${outcomeBadge}`}>
                                  {outcomeLetter}
                                </span>
                                <span className="text-ink">
                                  {m.ourScore !== null && m.opponentScore !== null
                                    ? `${m.ourScore}:${m.opponentScore}`
                                    : '—'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 text-[11px] text-ink-muted whitespace-nowrap">
                                {formatDataSource(m.dataSource)}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap ${getLeetifyRatingColorClass(
                                  m.leetifyRating
                                )}`}
                              >
                                {formatLeetifyRating(m.leetifyRating)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular text-ink-muted whitespace-nowrap">
                                {m.kills !== null && m.deaths !== null
                                  ? `${m.kills}/${m.deaths}/${m.assists ?? 0}`
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular text-ink whitespace-nowrap">
                                {formatDecimal(m.kd, 2)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular text-ink whitespace-nowrap">
                                {formatDecimal(m.adr, 1)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular text-ink-muted whitespace-nowrap">
                                {formatPercent(m.hsPct, 0)}
                              </td>
                              <td className="py-2.5 pl-2 pr-4 text-right font-mono-tabular text-ink-subtle whitespace-nowrap">
                                {formatShortDate(m.finishedAt)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Data attribution & freshness */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle pt-1">
              <span>Leetify Public CS API</span>
              <span className="font-mono-tabular">
                {t('team.lastSync')}: {formatDateTime(data.fetchedAt)}
              </span>
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
