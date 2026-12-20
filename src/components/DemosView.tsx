import { useMemo, useState, type FormEvent } from 'react';
import {
  Plus,
  ExternalLink,
  Copy,
  Check,
  Trash2,
  Pencil,
  FileText,
  Video,
  Pin,
  Search,
} from 'lucide-react';
import type { CS2MapId, DemoNote, MapEntry } from '../types';
import { formatDomain, formatLocalizedDate, normalizeSafeUrl } from '../lib/storage';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button, MAP_MEDIA, SurfaceCard } from './ui';

interface DemosViewProps {
  demos: DemoNote[];
  maps: MapEntry[];
  onSaveDemo: (note: Omit<DemoNote, 'id' | 'createdAt'>, existingId?: string) => void;
  onTogglePin: (demo: DemoNote) => void;
  onDeleteDemo: (id: string) => void;
  isModalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
}

export function DemosView({
  demos,
  maps,
  onSaveDemo,
  onTogglePin,
  onDeleteDemo,
  isModalOpen,
  onOpenModal,
  onCloseModal,
}: DemosViewProps) {
  const { t, lang } = usePreferences();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pinned' | 'links' | 'notes'>('all');
  const [mapFilter, setMapFilter] = useState<'all' | CS2MapId>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [failedThumb, setFailedThumb] = useState<Record<string, boolean>>({});

  // Form state
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [mapId, setMapId] = useState<CS2MapId | ''>('mirage');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState('');

  const mapNameById = Object.fromEntries(maps.map((m) => [m.id, m.name])) as Record<
    CS2MapId,
    string
  >;

  const openCreateModal = () => {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setMapId('mirage');
    setBody('');
    setPinned(false);
    setError('');
    onOpenModal();
  };

  const openEditModal = (demo: DemoNote) => {
    setEditingId(demo.id);
    setTitle(demo.title);
    setUrl(demo.url);
    setMapId(demo.map ?? '');
    setBody(demo.body ?? '');
    setPinned(Boolean(demo.pinned));
    setError('');
    onOpenModal();
  };

  const handleClose = () => {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setMapId('mirage');
    setBody('');
    setPinned(false);
    setError('');
    onCloseModal();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(t('demos.errFields'));
      return;
    }

    const safeUrl = normalizeSafeUrl(url);
    if (safeUrl === null) {
      setError(t('demos.errFields'));
      return;
    }

    onSaveDemo(
      {
        title: cleanTitle,
        url: safeUrl,
        map: mapId,
        body: body.trim(),
        pinned,
      },
      editingId ?? undefined
    );

    handleClose();
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const filteredDemos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return demos
      .filter((demo) => {
        if (typeFilter === 'pinned' && !demo.pinned) return false;
        if (typeFilter === 'links' && !demo.url) return false;
        if (typeFilter === 'notes' && demo.url) return false;
        if (mapFilter !== 'all' && demo.map !== mapFilter) return false;
        if (q) {
          const hay = [demo.title, demo.body ?? '', demo.authorNick ?? '', demo.url]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [demos, typeFilter, mapFilter, search]);

  const linksCount = demos.filter((d) => Boolean(d.url)).length;
  const pinnedCount = demos.filter((d) => Boolean(d.pinned)).length;
  const notesOnlyCount = demos.length - linksCount;

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-none">
            {t('demos.title')}
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted">
            {t('common.all')}: <strong className="font-mono-tabular text-ink">{demos.length}</strong>
            <span aria-hidden="true" className="mx-2 text-ink-subtle">·</span>
            {t('nav.demos')}: <strong className="font-mono-tabular text-ink">{linksCount}</strong>
            <span aria-hidden="true" className="mx-2 text-ink-subtle">·</span>
            {t('maps.editNotes')}: <strong className="font-mono-tabular text-ink">{notesOnlyCount}</strong>
          </p>
        </div>

        <Button variant="primary" size="md" onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          {t('demos.addDemo')}
        </Button>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('demos.searchPlaceholder')}
              aria-label={t('common.search')}
              className="w-full min-h-[44px] pl-10 pr-3.5 bg-surface border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors"
            />
          </div>
          <select
            value={mapFilter}
            onChange={(e) => setMapFilter(e.target.value as 'all' | CS2MapId)}
            aria-label={t('demos.demoMap')}
            className="min-h-[44px] px-3 bg-surface border border-line focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-ink outline-none sm:w-44 cursor-pointer"
          >
            <option value="all">{t('demos.filterAllMaps')}</option>
            {maps.map((map) => (
              <option key={map.id} value={map.id}>
                {map.name}
              </option>
            ))}
          </select>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-surface border border-line overflow-x-auto max-w-full no-scrollbar"
          role="tablist"
        >
          {(
            [
              { id: 'all', label: `${t('common.all')} (${demos.length})` },
              { id: 'pinned', label: `★ (${pinnedCount})` },
              { id: 'links', label: `${t('nav.demos')} (${linksCount})` },
              { id: 'notes', label: `${t('maps.editNotes')} (${notesOnlyCount})` },
            ] as const
          ).map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTypeFilter(tab.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'brand-bg' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards Grid */}
      {filteredDemos.length === 0 ? (
        <SurfaceCard className="rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t('demos.emptyTitle')}
            </h2>
            <p className="text-sm text-ink-muted">
              {t('demos.emptySub')}
            </p>
          </div>
          <Button variant="primary" size="md" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            {t('demos.addDemo')}
          </Button>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDemos.map((demo, idx) => {
            const safeHref = demo.url ? normalizeSafeUrl(demo.url) : null;
            const isCopied = copiedId === demo.id;
            const media = demo.map ? MAP_MEDIA[demo.map] : null;
            const showThumb = Boolean(media?.image) && !failedThumb[demo.id];

            return (
              <article
                key={demo.id}
                style={{ animationDelay: `${idx * 35}ms` }}
                className={`stagger-item surface-card surface-card-interactive rounded-2xl overflow-hidden flex flex-col ${
                  demo.pinned ? 'brand-border' : ''
                }`}
              >
                {/* Optional compact map preview strip (intentionally dark-scrimmed) */}
                {demo.map && media && (
                  <div className={`relative h-16 overflow-hidden ${media.fallbackClass}`}>
                    {showThumb && (
                      <img
                        src={media.image}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedThumb((prev) => ({ ...prev, [demo.id]: true }))
                        }
                        className="absolute inset-0 w-full h-full object-cover opacity-55"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-[#0A0B0E]/90 via-[#0A0B0E]/55 to-transparent"
                    />
                    <div className="relative z-10 h-full px-4 flex items-center justify-between">
                      <span className="font-display text-lg font-bold text-[#F4F6F9] tracking-tight">
                        {mapNameById[demo.map] ?? demo.map}
                      </span>
                      {demo.pinned && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F4F6F9] bg-black/45 px-2 py-0.5 rounded-md">
                          <Pin className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-ink">
                        {safeHref ? (
                          <Video className="w-3.5 h-3.5 brand-text" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-ink-muted" />
                        )}
                        {safeHref ? t('nav.demos') : t('maps.editNotes')}
                      </span>
                      <span aria-hidden="true" className="text-ink-subtle">·</span>
                      <span>{formatLocalizedDate(demo.createdAt, lang)}</span>
                      {demo.authorNick && (
                        <>
                          <span aria-hidden="true" className="text-ink-subtle">·</span>
                          <span>{demo.authorNick}</span>
                        </>
                      )}
                      {!demo.map && demo.pinned && (
                        <>
                          <span aria-hidden="true" className="text-ink-subtle">·</span>
                          <span className="brand-text inline-flex items-center gap-1 font-medium">
                            <Pin className="w-3 h-3" />
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
                      {demo.title}
                    </h2>

                    {demo.body && (
                      <p className="text-xs sm:text-sm text-ink-muted leading-relaxed line-clamp-3">
                        {demo.body}
                      </p>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2 border-t border-line flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {safeHref ? (
                        <>
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold brand-text hover:underline whitespace-nowrap min-h-[38px]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {t('demos.openLink')}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(demo.id, safeHref)}
                            className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" />
                                <span className="text-emerald-600 dark:text-[#4ADE80]">{t('common.copied')}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span className="truncate max-w-[120px] hidden sm:inline">
                                  {formatDomain(safeHref)}
                                </span>
                              </>
                            )}
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-ink-subtle">{t('maps.editNotes')}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePin(demo)}
                        aria-label="Pin"
                        className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          demo.pinned
                            ? 'brand-text brand-soft-bg'
                            : 'text-ink-subtle hover:text-ink hover:bg-hover'
                        }`}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(demo)}
                        aria-label={t('common.edit')}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-hover transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDemo(demo.id)}
                        aria-label={t('common.delete')}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] hover:bg-hover transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Full-Screen Modal */}
      {isModalOpen && (
        <ModalSheet
          title={editingId ? t('common.edit') : t('demos.addDemo')}
          titleId="demo-modal-title"
          onClose={handleClose}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="demo-title" className="text-xs font-medium text-ink-muted block">
                {t('demos.demoTitle')}
              </label>
              <input
                id="demo-title"
                type="text"
                value={title}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t('demos.demoTitlePlaceholder')}
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-url" className="text-xs font-medium text-ink-muted block">
                {t('demos.demoUrl')} ({t('common.optional')})
              </label>
              <input
                id="demo-url"
                type="text"
                inputMode="url"
                value={url}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t('demos.demoUrlPlaceholder')}
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink placeholder:text-ink-subtle outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-map" className="text-xs font-medium text-ink-muted block">
                {t('demos.demoMap')}
              </label>
              <select
                id="demo-map"
                value={mapId}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapId(e.target.value as CS2MapId | '')}
                className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
              >
                <option value="">—</option>
                {maps.map((map) => (
                  <option key={map.id} value={map.id}>
                    {map.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-body" className="text-xs font-medium text-ink-muted block">
                {t('demos.demoNotes')}
              </label>
              <textarea
                id="demo-body"
                rows={5}
                value={body}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t('demos.demoNotesPlaceholder')}
                className="w-full p-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-ink cursor-pointer select-none py-1">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--brand-accent)]"
              />
              <span>Pin</span>
            </label>

            {error && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{error}</p>}

            <div className="pt-2 flex gap-2.5">
              <Button variant="secondary" size="lg" onClick={handleClose} className="flex-1">
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                {t('common.save')}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
