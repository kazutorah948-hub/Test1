import { useState } from 'react';
import { Check, X, Minus, RotateCcw } from 'lucide-react';
import type { CS2MapId, MapEntry, MapStatus } from '../types';

interface MapsViewProps {
  maps: MapEntry[];
  onCycleMapStatus: (mapId: CS2MapId) => void;
  onResetPool: () => void;
}

const MAP_VISUALS: Record<
  CS2MapId,
  { image?: string; fallbackClass: string; ambientTint: string }
> = {
  mirage: {
    image: '/src/assets/images/map_mirage_bg_1797698330756.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#3A2B1D] via-[#211C17] to-[#131519]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/72 to-[#1D1610]/25',
  },
  dust2: {
    image: '/src/assets/images/map_dust2_bg_1797698330803.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#4D361F] via-[#261E16] to-[#141416]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/70 to-[#291C10]/20',
  },
  ancient: {
    image: '/src/assets/images/map_ancient_bg_1797698330984.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#173026] via-[#15201C] to-[#111214]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/68 to-[#0F2018]/22',
  },
  cache: {
    image: '/src/assets/images/map_cache_bg_1797698330660.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#233036] via-[#1B2024] to-[#111214]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/70 to-[#182226]/24',
  },
  inferno: {
    image: '/src/assets/images/map_inferno_bg_1797698332258.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#4A281E] via-[#251A17] to-[#111214]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/70 to-[#2B1710]/22',
  },
  anubis: {
    fallbackClass:
      'bg-[radial-gradient(ellipse_at_78%_28%,rgba(196,154,88,0.42),transparent_56%),radial-gradient(ellipse_at_88%_88%,rgba(34,116,120,0.34),transparent_58%),linear-gradient(135deg,#2E261B_0%,#1C1D1B_52%,#11191A_100%)]',
    ambientTint: 'from-[#111214]/92 via-[#111214]/62 to-transparent',
  },
  nuke: {
    image: '/src/assets/images/map_nuke_bg_1797698332358.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#1C2D3D] via-[#161C22] to-[#111214]',
    ambientTint: 'from-[#111214]/94 via-[#111214]/68 to-[#12202E]/24',
  },
};

const STATUS_META: Record<
  MapStatus,
  { label: string; textClass: string; borderClass: string; badgeLineClass: string }
> = {
  play: {
    label: 'Играем',
    textClass: 'text-[#B4FF39]',
    borderClass: 'border-[#B4FF39]',
    badgeLineClass: 'bg-[#B4FF39]',
  },
  ban: {
    label: 'Бан',
    textClass: 'text-[#FF4D4F]',
    borderClass: 'border-[#FF4D4F]/80',
    badgeLineClass: 'bg-[#FF4D4F]',
  },
  none: {
    label: 'Не выбрано',
    textClass: 'text-[#C2C7CF]',
    borderClass: 'border-[#292D34] hover:border-[#434A55]',
    badgeLineClass: 'bg-[#58606D]',
  },
};

export function MapsView({ maps, onCycleMapStatus, onResetPool }: MapsViewProps) {
  const [filter, setFilter] = useState<'all' | MapStatus>('all');
  const [failedImages, setFailedImages] = useState<Partial<Record<CS2MapId, boolean>>>({});

  const playCount = maps.filter((m) => m.status === 'play').length;
  const banCount = maps.filter((m) => m.status === 'ban').length;
  const noneCount = maps.filter((m) => m.status === 'none').length;

  const visibleMaps =
    filter === 'all' ? maps : maps.filter((item) => item.status === filter);

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#292D34] pb-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F6F7] leading-none">
            Маппул CS2
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9AA0AA]">
            <span>
              Играем:{' '}
              <strong className="font-mono-tabular text-[#B4FF39] font-semibold">
                {playCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Бан:{' '}
              <strong className="font-mono-tabular text-[#FF4D4F] font-semibold">
                {banCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Не выбрано:{' '}
              <strong className="font-mono-tabular text-[#F5F6F7] font-semibold">
                {noneCount}
              </strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetPool}
          className="lg:hidden self-start inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-[4px] border border-[#343942] bg-[#181A1E] hover:bg-[#1F2228] text-xs font-semibold text-[#F5F6F7] transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#9AA0AA]" />
          Сбросить пул
        </button>
      </div>

      {/* Filter bar + hint */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#181A1E] border border-[#292D34] rounded-[4px] self-start overflow-x-auto max-w-full"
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
                className={`min-h-[38px] px-3 rounded-[3px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#B4FF39] text-[#111214]'
                    : 'text-[#9AA0AA] hover:text-[#F5F6F7]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#6C727D]">
          Нажмите на карту: Не выбрано → Играем → Бан
        </p>
      </div>

      {/* Wide atmospheric map cards */}
      {visibleMaps.length === 0 ? (
        <div className="border border-[#292D34] bg-[#181A1E] rounded-[4px] py-12 px-6 text-center">
          <p className="text-sm text-[#9AA0AA] mb-4">
            В этой категории пока нет карт.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="min-h-[44px] px-5 rounded-[4px] border border-[#343942] bg-[#1F2228] text-xs font-semibold text-[#F5F6F7] hover:bg-[#292D34] cursor-pointer"
          >
            Показать все 7 карт
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {visibleMaps.map((map) => {
            const meta = STATUS_META[map.status];
            const visual = MAP_VISUALS[map.id];
            const showImage = Boolean(visual.image) && !failedImages[map.id];

            return (
              <button
                key={map.id}
                type="button"
                onClick={() => onCycleMapStatus(map.id)}
                aria-label={`${map.name}: статус ${meta.label}. Нажмите для переключения`}
                className={`group relative w-full min-h-[124px] sm:min-h-[144px] overflow-hidden text-left border rounded-[4px] transition-all duration-150 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4FF39] ${visual.fallbackClass} ${meta.borderClass}`}
              >
                {/* Atmospheric photo background */}
                {showImage && (
                  <img
                    src={visual.image}
                    alt={`Атмосфера карты ${map.name}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [map.id]: true }))
                    }
                    className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03] pointer-events-none ${
                      map.status === 'ban'
                        ? 'grayscale opacity-40'
                        : map.status === 'play'
                          ? 'opacity-75'
                          : 'opacity-55'
                    }`}
                  />
                )}

                {/* Stylized architectural sandstone pattern accent for Anubis */}
                {map.id === 'anubis' && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 240 120"
                    className="absolute right-0 bottom-0 h-full w-auto opacity-20 pointer-events-none"
                    fill="none"
                  >
                    <path
                      d="M40 120V60C40 34 62 16 88 16C114 16 136 34 136 60V120M112 120V74C112 56 128 42 148 42C168 42 184 56 184 74V120M184 120V52H240"
                      stroke="#D4AE6E"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M0 98H240M20 108H240"
                      stroke="#39959A"
                      strokeWidth="1"
                      strokeOpacity="0.6"
                    />
                  </svg>
                )}

                {/* Dark left-to-right readability scrim */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 bg-gradient-to-r pointer-events-none ${visual.ambientTint}`}
                />

                {/* Large semi-transparent map name watermark */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none font-display font-bold text-6xl sm:text-7xl tracking-tight text-white/[0.08] leading-none absolute -right-1 bottom-1 uppercase"
                >
                  {map.name}
                </span>

                {/* Subtle status tone tint bar at bottom edge */}
                <div
                  aria-hidden="true"
                  className={`absolute bottom-0 left-0 right-0 h-[2px] ${
                    map.status === 'none' ? 'opacity-0' : 'opacity-100'
                  } ${meta.badgeLineClass}`}
                />

                {/* Card Foreground Content */}
                <div className="relative z-10 h-full p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-3xl sm:text-[34px] font-bold leading-none text-[#F5F6F7] tracking-tight">
                        {map.name}
                      </h2>
                      <p className="text-[11px] font-mono-tabular text-[#9AA0AA] mt-1">
                        {map.code}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap bg-[#111214]/80 border px-2.5 py-1 rounded-[3px] ${
                        map.status === 'play'
                          ? 'border-[#B4FF39]/60 text-[#B4FF39]'
                          : map.status === 'ban'
                            ? 'border-[#FF4D4F]/60 text-[#FF4D4F]'
                            : 'border-[#343942] text-[#C2C7CF]'
                      }`}
                    >
                      {map.status === 'play' && <Check className="w-3.5 h-3.5" />}
                      {map.status === 'ban' && <X className="w-3.5 h-3.5" />}
                      {map.status === 'none' && <Minus className="w-3.5 h-3.5" />}
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[#D1D5DC] leading-snug max-w-[78%] line-clamp-2">
                    {map.note}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
