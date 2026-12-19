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
import { formatDomain, formatRussianDate, normalizeSafeUrl } from '../lib/storage';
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
      setError('Введите название демки или заметки');
      return;
    }

    const safeUrl = normalizeSafeUrl(url);
    if (safeUrl === null) {
      setError('Введите корректную ссылку (например, https://faceit.com/...)');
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-none">
            Демки и заметки
          </h1>
          <p className="text-xs sm:text-sm text-[#A6B0BF]">
            Всего: <strong className="font-mono-tabular text-[#F4F6F9]">{demos.length}</strong>
            <span aria-hidden="true" className="mx-2 text-[#6B7482]">·</span>
            Демок: <strong className="font-mono-tabular text-[#F4F6F9]">{linksCount}</strong>
            <span aria-hidden="true" className="mx-2 text-[#6B7482]">·</span>
            Заметок: <strong className="font-mono-tabular text-[#F4F6F9]">{notesOnlyCount}</strong>
          </p>
        </div>

        <Button variant="primary" size="md" onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          Добавить заметку
        </Button>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7482] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, тексту или автору..."
              aria-label="Поиск по демкам и заметкам"
              className="w-full min-h-[42px] pl-10 pr-3.5 bg-[#111318] border border-white/[0.08] focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none transition-colors"
            />
          </div>
          <select
            value={mapFilter}
            onChange={(e) => setMapFilter(e.target.value as 'all' | CS2MapId)}
            aria-label="Фильтр по карте"
            className="min-h-[42px] px-3 bg-[#111318] border border-white/[0.08] focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-[#F4F6F9] outline-none sm:w-44 cursor-pointer"
          >
            <option value="all">Все карты</option>
            {maps.map((map) => (
              <option key={map.id} value={map.id}>
                {map.name}
              </option>
            ))}
          </select>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Фильтр записей"
        >
          {(
            [
              { id: 'all', label: `Все (${demos.length})` },
              { id: 'pinned', label: `Закреплённые (${pinnedCount})` },
              { id: 'links', label: `Демки (${linksCount})` },
              { id: 'notes', label: `Заметки (${notesOnlyCount})` },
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
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'brand-bg' : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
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
            <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
              Записей не найдено
            </h2>
            <p className="text-sm text-[#A6B0BF]">
              {demos.length === 0
                ? 'Сохраните первую ссылку на демку или тактическую заметку для команды.'
                : 'Попробуйте изменить поисковый запрос или сбросить фильтры.'}
            </p>
          </div>
          <Button variant="primary" size="md" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            Новая заметка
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
                {/* Optional compact map preview strip */}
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
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium brand-text">
                          <Pin className="w-3 h-3" />
                          Закреплено
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#A6B0BF]">
                      <span className="inline-flex items-center gap-1 font-medium text-[#F4F6F9]">
                        {safeHref ? (
                          <Video className="w-3.5 h-3.5 brand-text" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-[#A6B0BF]" />
                        )}
                        {safeHref ? 'Демка' : 'Заметка'}
                      </span>
                      <span aria-hidden="true" className="text-[#6B7482]">·</span>
                      <span>{formatRussianDate(demo.createdAt)}</span>
                      {demo.authorNick && (
                        <>
                          <span aria-hidden="true" className="text-[#6B7482]">·</span>
                          <span>{demo.authorNick}</span>
                        </>
                      )}
                      {!demo.map && demo.pinned && (
                        <>
                          <span aria-hidden="true" className="text-[#6B7482]">·</span>
                          <span className="brand-text inline-flex items-center gap-1 font-medium">
                            <Pin className="w-3 h-3" />
                            Закреплено
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base sm:text-lg font-semibold text-[#F4F6F9] leading-snug">
                      {demo.title}
                    </h2>

                    {demo.body && (
                      <p className="text-xs sm:text-sm text-[#A6B0BF] leading-relaxed line-clamp-3">
                        {demo.body}
                      </p>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {safeHref ? (
                        <>
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold brand-text hover:underline whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Открыть
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(demo.id, safeHref)}
                            className="inline-flex items-center gap-1 text-xs text-[#A6B0BF] hover:text-[#F4F6F9] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                                <span className="text-[#4ADE80]">Скопировано</span>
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
                        <span className="text-[11px] text-[#6B7482]">Текстовая заметка</span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePin(demo)}
                        aria-label={demo.pinned ? 'Открепить' : 'Закрепить'}
                        title={demo.pinned ? 'Открепить' : 'Закрепить'}
                        className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          demo.pinned
                            ? 'brand-text brand-soft-bg'
                            : 'text-[#6B7482] hover:text-[#F4F6F9] hover:bg-white/[0.05]'
                        }`}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(demo)}
                        aria-label={`Изменить: ${demo.title}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#6B7482] hover:text-[#F4F6F9] hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDemo(demo.id)}
                        aria-label={`Удалить: ${demo.title}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#6B7482] hover:text-[#FCA5A5] hover:bg-white/[0.05] transition-colors cursor-pointer"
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
          title={editingId ? 'Редактировать заметку' : 'Новая заметка'}
          titleId="demo-modal-title"
          onClose={handleClose}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="demo-title" className="text-xs font-medium text-[#A6B0BF] block">
                Название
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
                placeholder="Название разбора или заметки"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-url" className="text-xs font-medium text-[#A6B0BF] block">
                Ссылка на запись (необязательно)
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
                placeholder="https://www.faceit.com/..."
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-map" className="text-xs font-medium text-[#A6B0BF] block">
                Карта
              </label>
              <select
                id="demo-map"
                value={mapId}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapId(e.target.value as CS2MapId | '')}
                className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
              >
                <option value="">Без привязки</option>
                {maps.map((map) => (
                  <option key={map.id} value={map.id}>
                    {map.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-body" className="text-xs font-medium text-[#A6B0BF] block">
                Тактическая заметка
              </label>
              <textarea
                id="demo-body"
                rows={5}
                value={body}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Тайминги, раскидки, ошибки в раундах..."
                className="w-full p-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none resize-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#F4F6F9] cursor-pointer select-none py-1">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--brand-accent)]"
              />
              <span>Закрепить запись вверху библиотеки</span>
            </label>

            {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

            <div className="pt-2 flex gap-2.5">
              <Button variant="secondary" size="lg" onClick={handleClose} className="flex-1">
                Отмена
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                Сохранить
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
