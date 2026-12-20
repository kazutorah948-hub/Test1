import { useMemo } from 'react';
import { Trophy, CalendarDays } from 'lucide-react';
import { MATCH_TYPE_LABELS, type CS2MapId, type MapEntry, type MatchItem } from '../types';
import { formatRussianDate } from '../lib/storage';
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
      title={`Профиль соперника: ${opponentName}`}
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
              className="w-14 h-14 rounded-2xl object-cover border border-white/10 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-[#1E222B] border border-white/10 flex items-center justify-center font-display text-xl font-bold text-[#B3BDCB] shrink-0">
              {opponentName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold text-[#F4F6F9] truncate">
              {opponentName}
            </p>
            <p className="text-xs text-[#B3BDCB] font-mono-tabular">
              Всего встреч: {history.length} · Завершено: {completed.length}
            </p>
          </div>
        </div>

        {/* Head-to-head real stats */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3 text-center">
            <p className="text-[11px] text-[#838FA3]">Победы</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#4ADE80] mt-0.5">{wins}</p>
          </div>
          <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3 text-center">
            <p className="text-[11px] text-[#838FA3]">Поражения</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#FCA5A5] mt-0.5">{losses}</p>
          </div>
          <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3 text-center">
            <p className="text-[11px] text-[#838FA3]">Ничьи</p>
            <p className="font-mono-tabular text-2xl font-bold text-[#B3BDCB] mt-0.5">{draws}</p>
          </div>
        </div>

        {/* Matches history */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-[#B3BDCB] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 brand-text" />
            История встреч
          </h3>

          {history.length === 0 ? (
            <p className="text-xs text-[#838FA3]">История встреч с этим соперником пока пуста.</p>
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
                    className="w-full text-left rounded-xl bg-[#171A21] hover:bg-[#1E222B] border border-white/[0.07] p-3 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-[#B3BDCB] flex items-center gap-1.5 min-w-0">
                        <CalendarDays className="w-3.5 h-3.5 text-[#838FA3] shrink-0" />
                        <span className="truncate">
                          {formatRussianDate(m.dateISO)}, {m.time} · {MATCH_TYPE_LABELS[m.type]}
                        </span>
                      </div>
                      {m.status === 'completed' &&
                      m.ourScore != null &&
                      m.opponentScore != null ? (
                        <span
                          className={`font-mono-tabular text-sm font-bold shrink-0 ${
                            m.result === 'win'
                              ? 'text-[#4ADE80]'
                              : m.result === 'loss'
                                ? 'text-[#FCA5A5]'
                                : 'text-[#B3BDCB]'
                          }`}
                        >
                          {m.ourScore}:{m.opponentScore}
                        </span>
                      ) : (
                        <span className="text-[11px] brand-text font-medium shrink-0">
                          Запланировано
                        </span>
                      )}
                    </div>

                    {m.playedMaps && m.playedMaps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.playedMaps.map((pm, idx) => (
                          <span
                            key={`${pm.mapId}-${idx}`}
                            className="text-[11px] font-mono-tabular text-[#B3BDCB] bg-[#0D0F13] px-2 py-0.5 rounded-md border border-white/[0.06]"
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
