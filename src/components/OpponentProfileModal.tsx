import { useMemo } from 'react';
import { Trophy, CalendarDays } from 'lucide-react';
import type { CS2MapId, MapEntry, MatchItem, MatchType } from '../types';
import { formatRussianDate } from '../lib/storage';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet } from './ModalSheet';

interface OpponentProfileModalProps {
  opponentName: string;
  matches: MatchItem[];
  maps: MapEntry[];
  onSelectMatch: (matchId: string) => void;
  onClose: () => void;
}

export function OpponentProfileModal({
  opponentName,
  matches,
  maps,
  onSelectMatch,
  onClose,
}: OpponentProfileModalProps) {
  const { t } = usePreferences();

  const matchTypeLabel = (type: MatchType) => {
    if (type === 'official' || type === 'tournament') return t('matchType.official');
    if (type === 'training') return t('matchType.individual');
    if (type === 'demo_review') return t('matchType.demo_review');
    if (type === 'meeting') return t('matchType.theory');
    return t('matchType.pracc');
  };

  const history = useMemo(() => {
    const key = opponentName.trim().toLowerCase();
    return matches
      .filter((m) => m.opponent.trim().toLowerCase() === key)
      .sort((a, b) => `${b.dateISO}T${b.time}`.localeCompare(`${a.dateISO}T${a.time}`));
  }, [matches, opponentName]);

  const completed = history.filter((m) => m.status === 'completed');
  const wins = completed.filter((m) => m.result === 'win').length;
  const losses = completed.filter((m) => m.result === 'loss').length;
  const draws = completed.filter((m) => m.result === 'draw').length;
  const opponentLogo = history.find((m) => m.opponentLogoUrl)?.opponentLogoUrl ?? null;

  const mapNameById = Object.fromEntries(maps.map((m) => [m.id, m.name])) as Record<
    CS2MapId,
    string
  >;

  return (
    <ModalSheet
      title={`${t('opponent.title')}: ${opponentName}`}
      titleId="opponent-profile-title"
      maxWidthClass="sm:max-w-lg"
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          {opponentLogo ? (
            <img
              src={opponentLogo}
              alt={opponentName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover border border-line shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-surface-raised border border-line flex items-center justify-center font-display text-xl font-bold text-ink-muted shrink-0">
              {opponentName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold text-ink truncate">
              {opponentName}
            </p>
            <p className="text-xs text-ink-muted font-mono-tabular">
              {t('opponent.matchesAgainst')}: {history.length} · {t('matches.completed')}: {completed.length}
            </p>
          </div>
        </div>

        {/* Head-to-head real stats */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-surface-elevated border border-line p-3 text-center">
            <p className="text-[11px] text-ink-subtle">{t('matches.resultWin')}</p>
            <p className="font-mono-tabular text-2xl font-bold text-emerald-600 dark:text-[#4ADE80] mt-0.5">
              {wins}
            </p>
          </div>
          <div className="rounded-xl bg-surface-elevated border border-line p-3 text-center">
            <p className="text-[11px] text-ink-subtle">{t('matches.resultLoss')}</p>
            <p className="font-mono-tabular text-2xl font-bold text-red-600 dark:text-[#FCA5A5] mt-0.5">
              {losses}
            </p>
          </div>
          <div className="rounded-xl bg-surface-elevated border border-line p-3 text-center">
            <p className="text-[11px] text-ink-subtle">{t('matches.resultDraw')}</p>
            <p className="font-mono-tabular text-2xl font-bold text-ink-muted mt-0.5">{draws}</p>
          </div>
        </div>

        {/* Matches history */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 brand-text" />
            {t('opponent.matchHistory')}
          </h3>

          {history.length === 0 ? (
            <p className="text-xs text-ink-subtle">{t('opponent.noFinished')}</p>
          ) : (
            <ul className="space-y-2">
              {history.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMatch(m.id);
                      onClose();
                    }}
                    className="w-full text-left rounded-xl bg-surface-elevated hover:bg-surface-raised border border-line p-3 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-ink-muted flex items-center gap-1.5 min-w-0">
                        <CalendarDays className="w-3.5 h-3.5 text-ink-subtle shrink-0" />
                        <span className="truncate">
                          {formatRussianDate(m.dateISO)}, {m.time} · {matchTypeLabel(m.type)}
                        </span>
                      </div>
                      {m.status === 'completed' &&
                      m.ourScore != null &&
                      m.opponentScore != null ? (
                        <span
                          className={`font-mono-tabular text-sm font-bold shrink-0 ${
                            m.result === 'win'
                              ? 'text-emerald-600 dark:text-[#4ADE80]'
                              : m.result === 'loss'
                                ? 'text-red-600 dark:text-[#FCA5A5]'
                                : 'text-ink-muted'
                          }`}
                        >
                          {m.ourScore}:{m.opponentScore}
                        </span>
                      ) : (
                        <span className="text-[11px] brand-text font-medium shrink-0">
                          {t('matches.upcoming')}
                        </span>
                      )}
                    </div>

                    {m.playedMaps && m.playedMaps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.playedMaps.map((pm, idx) => (
                          <span
                            key={`${pm.mapId}-${idx}`}
                            className="text-[11px] font-mono-tabular text-ink-muted bg-inset px-2 py-0.5 rounded-md border border-line"
                          >
                            {mapNameById[pm.mapId] ?? pm.mapId} {pm.ourScore}:{pm.opponentScore}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ModalSheet>
  );
}
