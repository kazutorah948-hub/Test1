import { useMemo, useState } from 'react';
import { Check, X, Minus, RotateCcw } from 'lucide-react';
import type { CS2MapId, MapEntry, MapStatus, MatchItem } from '../types';
import { Button, MAP_MEDIA, SurfaceCard } from './ui';

interface MapsViewProps {
  maps: MapEntry[];
  matches: MatchItem[];
  canManage: boolean;
  onCycleMapStatus: (mapId: CS2MapId) => void;
  onResetPool: () => void;
}

const STATUS_META: Record<
  MapStatus,
  { label: string; badgeClass: string; borderClass: string }
> = {
  play: {
    label: 'Играем',
    badgeClass: 'brand-soft-bg brand-text brand-border border',
    borderClass: 'brand-border',
  },
  ban: {
    label: 'Бан',
    badgeClass: 'bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35',
    borderClass: 'border-[#EF4444]/40',
  },
  none: {
    label: 'Не выбрано',
    badgeClass: 'bg-black/55 text-[#A6B0BF] border border-white/15',
    borderClass: 'border-white/[0.08] hover:border-white/20',
  },
};

export function MapsView({
  maps,
  matches,
  canManage,
  onCycleMapStatus,
  onResetPool,
}: MapsViewProps) {
  const [filter, setFilter] = useState<'all' | MapStatus>('all');
  const [failedImages, setFailedImages] = useState<Partial<Record<CS2MapId, boolean>>>({});

  const playCount = maps.filter((m) => m.status === 'play').length;
  const banCount = maps.filter((m) => m.status === 'ban').length;
  const noneCount = maps.filter((m) => m.status === 'none').length;

  // Real per-map statistics computed strictly from completed matches' playedMaps
  const mapStats = useMemo(() => {
    const stats: Record<string, { played: number; wins: number; losses: number }> = {};
    for (const m of matches) {
      if (m.status !== 'completed' || !Array.isArray(m.playedMaps)) continue;
      for (const pm of m.playedMaps) {
        if (!stats[pm.mapId]) stats[pm.mapId] = { played: 0, wins: 0, losses: 0 };
        stats[pm.mapId].played++;
        if (pm.ourScore > pm.opponentScore) stats[pm.mapId].wins++;
        else if (pm.ourScore < pm.opponentScore) stats[pm.mapId].losses++;
      }
    }
    return stats;
  }, [matches]);

  const visibleMaps =
    filter === 'all' ? maps : maps.filter((item) => item.status === filter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-none">
            Маппул CS2
          </h1>
          <p className="text-xs sm:text-sm text-[#A6B0BF]">
            Играем:{' '}
            <strong className="font-mono-tabular brand-text">{playCount}</strong>
            <span aria-hidden="true" className="mx-2 text-[#6B7482]">·</span>
            Бан:{' '}
            <strong className="font-mono-tabular text-[#FCA5A5]">{banCount}</strong>
            <span aria-hidden="true" className="mx-2 text-[#6B7482]">·</span>
            Не выбрано:{' '}
            <strong className="font-mono-tabular text-[#F4F6F9]">{noneCount}</strong>
          </p>
        </div>

        {canManage && (
          <Button variant="secondary" size="md" onClick={onResetPool}>
            <RotateCcw className="w-3.5 h-3.5 text-[#A6B0BF]" />
            Сбросить пул
          </Button>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] self-start overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Фильтр карт"
        >
          {(
            [
              { id: 'all', label: `Все (${maps.length})` },
              { id: 'play', label: `Играем (${playCount})` },
              { id: 'ban', label: `Бан (${banCount})` },
              { id: 'none', label: `Свободно (${noneCount})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'brand-bg' : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#6B7482]">
          {canManage
            ? 'Нажмите на карту: Не выбрано → Играем → Бан'
            : 'Статистика считается из завершённых матчей'}
        </p>
      </div>

      {/* Atmospheric Map Cards */}
      {visibleMaps.length === 0 ? (
        <SurfaceCard className="rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-[#A6B0BF]">В этой категории пока нет карт.</p>
          <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
            Показать все 7 карт
          </Button>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleMaps.map((map, idx) => {
            const meta = STATUS_META[map.status];
            const media = MAP_MEDIA[map.id] ?? MAP_MEDIA.mirage;
            const showImage = Boolean(media.image) && !failedImages[map.id];
            const st = mapStats[map.id];
            const played = st?.played ?? 0;
            const wins = st?.wins ?? 0;
            const losses = st?.losses ?? 0;
            const winrate = played > 0 ? Math.round((wins / played) * 100) : null;

            return (
              <button
                key={map.id}
                type="button"
                onClick={() => onCycleMapStatus(map.id)}
                style={{ animationDelay: `${idx * 40}ms` }}
                aria-label={`${map.name}: статус ${meta.label}. Нажмите для переключения`}
                className={`group stagger-item relative w-full min-h-[168px] overflow-hidden text-left border rounded-2xl transition-all duration-200 cursor-pointer active:scale-[0.99] shadow-[0_10px_28px_rgba(0,0,0,0.36)] ${media.fallbackClass} ${meta.borderClass}`}
              >
                {showImage && (
                  <img
                    src={media.image}
                    alt={`Карта ${map.name}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [map.id]: true }))
                    }
                    className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05] pointer-events-none ${
                      map.status === 'ban'
                        ? 'grayscale opacity-35'
                        : map.status === 'play'
                          ? 'opacity-70'
                          : 'opacity-50'
                    }`}
                  />
                )}

                {map.id === 'anubis' && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 240 120"
                    className="absolute right-0 bottom-0 h-full w-auto opacity-25 pointer-events-none"
                    fill="none"
                  >
                    <path
                      d="M40 120V60C40 34 62 16 88 16C114 16 136 34 136 60V120M112 120V74C112 56 128 42 148 42C168 42 184 56 184 74V120M184 120V52H240"
                      stroke="#D4AE6E"
                      strokeWidth="1.5"
                    />
                  </svg>
                )}

                {/* Readability scrim */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 bg-gradient-to-t pointer-events-none ${media.scrimClass}`}
                />

                {/* Content */}
                <div className="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-3xl font-bold leading-none text-[#F4F6F9] tracking-tight">
                        {map.name}
                      </h2>
                      <p className="text-[11px] font-mono-tabular text-[#A6B0BF] mt-1">
                        {map.code}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg backdrop-blur-md shrink-0 ${meta.badgeClass}`}
                    >
                      {map.status === 'play' && <Check className="w-3 h-3" />}
                      {map.status === 'ban' && <X className="w-3 h-3" />}
                      {map.status === 'none' && <Minus className="w-3 h-3" />}
                      {meta.label}
                    </span>
                  </div>

                  {/* Real per-map stats */}
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    {winrate !== null ? (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#A6B0BF] font-mono-tabular">
                            {played} игр · <span className="text-[#4ADE80]">{wins}W</span> /{' '}
                            <span className="text-[#FCA5A5]">{losses}L</span>
                          </span>
                          <span className="font-mono-tabular font-semibold text-[#F4F6F9]">
                            {winrate}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${winrate}%` }}
                            className="h-full rounded-full transition-all duration-300"
                            data-tone={winrate >= 50 ? 'win' : 'loss'}
                          >
                            <div
                              className={`w-full h-full ${
                                winrate >= 50 ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                              }`}
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-[#A6B0BF]">
                        {map.note || 'Нет данных'}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
