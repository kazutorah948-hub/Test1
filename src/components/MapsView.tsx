import { useMemo, useState, type FormEvent } from 'react';
import { Check, X, Minus, RotateCcw, StickyNote } from 'lucide-react';
import type { CS2MapId, MapEntry, MapStatus, MatchItem } from '../types';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button, MAP_MEDIA, SurfaceCard } from './ui';

interface MapsViewProps {
  maps: MapEntry[];
  matches: MatchItem[];
  canManage: boolean;
  onCycleMapStatus: (mapId: CS2MapId) => void;
  onUpdateMapNote: (mapId: CS2MapId, note: string) => Promise<void>;
  onResetPool: () => void;
}

export function MapsView({
  maps,
  matches,
  canManage,
  onCycleMapStatus,
  onUpdateMapNote,
  onResetPool,
}: MapsViewProps) {
  const { t } = usePreferences();
  const [filter, setFilter] = useState<'all' | MapStatus>('all');
  const [failedImages, setFailedImages] = useState<Partial<Record<CS2MapId, boolean>>>({});
  const [editingMap, setEditingMap] = useState<MapEntry | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const statusMeta: Record<
    MapStatus,
    { label: string; badgeClass: string; borderClass: string }
  > = {
    play: {
      label: t('mapStatus.strong'),
      badgeClass: 'bg-black/60 text-[#4ADE80] border border-[#4ADE80]/40',
      borderClass: 'brand-border',
    },
    ban: {
      label: t('mapStatus.ban'),
      badgeClass: 'bg-black/65 text-[#FCA5A5] border border-[#EF4444]/45',
      borderClass: 'border-[#EF4444]/45',
    },
    none: {
      label: t('mapStatus.practice'),
      badgeClass: 'bg-black/60 text-[#E2E8F0] border border-white/20',
      borderClass: 'border-line hover:border-line-strong',
    },
  };

  const playCount = maps.filter((m) => m.status === 'play').length;
  const banCount = maps.filter((m) => m.status === 'ban').length;
  const noneCount = maps.filter((m) => m.status === 'none').length;

  const mapStats = useMemo(() => {
    const stats: Record<
      string,
      {
        played: number;
        wins: number;
        losses: number;
        recent: { score: string; outcome: 'win' | 'loss' | 'draw'; opponent: string }[];
      }
    > = {};

    const sortedCompleted = [...matches]
      .filter((m) => m.status === 'completed' && Array.isArray(m.playedMaps))
      .sort((a, b) => `${b.dateISO}T${b.time}`.localeCompare(`${a.dateISO}T${a.time}`));

    for (const m of sortedCompleted) {
      for (const pm of m.playedMaps ?? []) {
        if (!stats[pm.mapId]) {
          stats[pm.mapId] = { played: 0, wins: 0, losses: 0, recent: [] };
        }
        stats[pm.mapId].played++;
        const outcome: 'win' | 'loss' | 'draw' =
          pm.ourScore > pm.opponentScore
            ? 'win'
            : pm.ourScore < pm.opponentScore
              ? 'loss'
              : 'draw';
        if (outcome === 'win') stats[pm.mapId].wins++;
        else if (outcome === 'loss') stats[pm.mapId].losses++;
        if (stats[pm.mapId].recent.length < 3) {
          stats[pm.mapId].recent.push({
            score: `${pm.ourScore}:${pm.opponentScore}`,
            outcome,
            opponent: m.opponent,
          });
        }
      }
    }
    return stats;
  }, [matches]);

  const visibleMaps =
    filter === 'all' ? maps : maps.filter((item) => item.status === filter);

  const openNoteEditor = (map: MapEntry) => {
    setEditingMap(map);
    setNoteDraft(map.note ?? '');
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMap) return;
    setSavingNote(true);
    try {
      await onUpdateMapNote(editingMap.id, noteDraft.trim());
      setEditingMap(null);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-none">
            {t('maps.title')}
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted">
            {t('mapStatus.strong')}:{' '}
            <strong className="font-mono-tabular brand-text">{playCount}</strong>
            <span aria-hidden="true" className="mx-2 text-ink-subtle">·</span>
            {t('mapStatus.ban')}:{' '}
            <strong className="font-mono-tabular text-red-600 dark:text-[#FCA5A5]">{banCount}</strong>
            <span aria-hidden="true" className="mx-2 text-ink-subtle">·</span>
            {t('mapStatus.practice')}:{' '}
            <strong className="font-mono-tabular text-ink">{noneCount}</strong>
          </p>
        </div>

        {canManage && (
          <Button variant="secondary" size="md" onClick={onResetPool}>
            <RotateCcw className="w-3.5 h-3.5 text-ink-muted" />
            {t('common.reset')}
          </Button>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 rounded-xl bg-surface border border-line self-start overflow-x-auto max-w-full no-scrollbar"
          role="tablist"
          aria-label={t('maps.status')}
        >
          {(
            [
              { id: 'all', label: `${t('common.all')} (${maps.length})` },
              { id: 'play', label: `${t('mapStatus.strong')} (${playCount})` },
              { id: 'ban', label: `${t('mapStatus.ban')} (${banCount})` },
              { id: 'none', label: `${t('mapStatus.practice')} (${noneCount})` },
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
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'brand-bg' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-ink-subtle">{t('maps.subtitle')}</p>
      </div>

      {/* Atmospheric Map Cards (intentionally dark-scrimmed over photography for crisp contrast in both themes) */}
      {visibleMaps.length === 0 ? (
        <SurfaceCard className="rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-ink-muted">{t('common.empty')}</p>
          <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
            {t('common.all')}
          </Button>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleMaps.map((map, idx) => {
            const meta = statusMeta[map.status];
            const media = MAP_MEDIA[map.id] ?? MAP_MEDIA.mirage;
            const showImage = Boolean(media.image) && !failedImages[map.id];
            const st = mapStats[map.id];
            const played = st?.played ?? 0;
            const wins = st?.wins ?? 0;
            const losses = st?.losses ?? 0;
            const winrate = played > 0 ? Math.round((wins / played) * 100) : null;

            return (
              <div
                key={map.id}
                role="button"
                tabIndex={0}
                onClick={() => onCycleMapStatus(map.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onCycleMapStatus(map.id);
                  }
                }}
                style={{ animationDelay: `${idx * 35}ms` }}
                aria-label={`${map.name}: ${meta.label}`}
                className={`group stagger-item relative w-full min-h-[168px] overflow-hidden text-left border rounded-2xl transition-all duration-200 cursor-pointer active:scale-[0.99] shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.36)] ${media.fallbackClass} ${meta.borderClass}`}
              >
                {showImage && (
                  <img
                    src={media.image}
                    alt={map.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [map.id]: true }))
                    }
                    className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04] pointer-events-none ${
                      map.status === 'ban'
                        ? 'grayscale opacity-30'
                        : map.status === 'play'
                          ? 'opacity-72'
                          : 'opacity-52'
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

                <div className="relative z-10 h-full p-4 flex flex-col justify-between gap-3">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl sm:text-[26px] font-bold leading-none text-[#F4F6F9] tracking-tight">
                        {map.name}
                      </h2>
                      <p className="text-[11px] font-mono-tabular text-[#CBD5E1] mt-1">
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

                  {/* Stats + recent results + tactical note */}
                  <div className="space-y-2 pt-2 border-t border-white/15">
                    {winrate !== null ? (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#CBD5E1] font-mono-tabular">
                            {t('maps.matchesCount', { n: played })} ·{' '}
                            <span className="text-[#4ADE80]">{wins}W</span> /{' '}
                            <span className="text-[#FCA5A5]">{losses}L</span>
                          </span>
                          <span className="font-mono-tabular font-bold text-[#F4F6F9]">
                            {winrate}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            style={{
                              width: `${winrate}%`,
                              background:
                                winrate >= 55
                                  ? '#22C55E'
                                  : winrate >= 45
                                    ? '#60A5FA'
                                    : '#EF4444',
                            }}
                            className="h-full rounded-full transition-all duration-300"
                          />
                        </div>
                        {st.recent.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-tabular">
                            {st.recent.map((r, i) => (
                              <span
                                key={i}
                                title={`vs ${r.opponent}`}
                                className={`px-1.5 py-0.5 rounded bg-[#0A0B0E]/75 border ${
                                  r.outcome === 'win'
                                    ? 'text-[#4ADE80] border-[#22C55E]/30'
                                    : r.outcome === 'loss'
                                      ? 'text-[#FCA5A5] border-[#EF4444]/30'
                                      : 'text-[#CBD5E1] border-white/15'
                                }`}
                              >
                                {r.outcome === 'win' ? 'W' : r.outcome === 'loss' ? 'L' : 'D'} {r.score}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-[11px] text-[#CBD5E1]">
                        {t('common.noData')}
                      </p>
                    )}

                    {/* Tactical note line + edit button */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-[#CBD5E1] truncate flex-1">
                        {map.note ? map.note : t('maps.noNotes')}
                      </p>
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openNoteEditor(map);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F4F6F9] hover:underline shrink-0 cursor-pointer bg-black/40 px-2 py-1 rounded-md border border-white/15"
                        >
                          <StickyNote className="w-3 h-3" />
                          {map.note ? t('common.edit') : t('maps.editNotes')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tactical Note Modal */}
      {editingMap && (
        <ModalSheet
          title={`${t('maps.notes')}: ${editingMap.name}`}
          titleId="map-note-title"
          maxWidthClass="sm:max-w-md"
          onClose={() => setEditingMap(null)}
        >
          <form onSubmit={handleSaveNote} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="map-note-input" className="text-xs font-medium text-ink-muted block">
                {t('maps.notes')}
              </label>
              <textarea
                id="map-note-input"
                rows={4}
                maxLength={200}
                value={noteDraft}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder={t('maps.notesPlaceholder')}
                className="w-full p-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none resize-none"
              />
              <p className="text-[11px] text-ink-subtle text-right font-mono-tabular">
                {noteDraft.length}/200
              </p>
            </div>

            <div className="flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setEditingMap(null)}
                className="flex-1"
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="lg" disabled={savingNote} className="flex-1">
                {savingNote ? t('common.saving') : t('maps.saveNotes')}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
