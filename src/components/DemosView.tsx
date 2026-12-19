import { useState, type FormEvent } from 'react';
import {
  Plus,
  ExternalLink,
  Copy,
  Check,
  Trash2,
  Pencil,
  FileText,
  Video,
} from 'lucide-react';
import type { CS2MapId, DemoNote, MapEntry } from '../types';
import { formatDomain, formatRussianDate, normalizeSafeUrl } from '../lib/storage';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';

interface DemosViewProps {
  demos: DemoNote[];
  maps: MapEntry[];
  onSaveDemo: (note: Omit<DemoNote, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeleteDemo: (id: string) => void;
  isModalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
}

export function DemosView({
  demos,
  maps,
  onSaveDemo,
  onDeleteDemo,
  isModalOpen,
  onOpenModal,
  onCloseModal,
}: DemosViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'links' | 'notes'>('all');
  const [mapFilter, setMapFilter] = useState<'all' | CS2MapId>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [mapId, setMapId] = useState<CS2MapId | ''>('mirage');
  const [body, setBody] = useState('');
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
    setError('');
    onOpenModal();
  };

  const openEditModal = (demo: DemoNote) => {
    setEditingId(demo.id);
    setTitle(demo.title);
    setUrl(demo.url);
    setMapId(demo.map ?? '');
    setBody(demo.body ?? '');
    setError('');
    onOpenModal();
  };

  const handleClose = () => {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setMapId('mirage');
    setBody('');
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

  const filteredDemos = demos.filter((demo) => {
    if (typeFilter === 'links' && !demo.url) return false;
    if (typeFilter === 'notes' && demo.url) return false;
    if (mapFilter !== 'all' && demo.map !== mapFilter) return false;
    return true;
  });

  const linksCount = demos.filter((d) => Boolean(d.url)).length;
  const notesOnlyCount = demos.length - linksCount;

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#292D34] pb-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F6F7] leading-none">
            Демки и заметки
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9AA0AA]">
            <span>
              Всего:{' '}
              <strong className="font-mono-tabular text-[#F5F6F7] font-semibold">
                {demos.length}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Записей:{' '}
              <strong className="font-mono-tabular text-[#F5F6F7] font-semibold">
                {linksCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Тактик:{' '}
              <strong className="font-mono-tabular text-[#F5F6F7] font-semibold">
                {notesOnlyCount}
              </strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="lg:hidden inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Добавить заметку
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#181A1E] border border-[#292D34] rounded-[4px] self-start"
          role="tablist"
          aria-label="Фильтр записей"
        >
          {(
            [
              { id: 'all', label: 'Все' },
              { id: 'links', label: 'Ссылки' },
              { id: 'notes', label: 'Заметки' },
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
                className={`min-h-[38px] px-3.5 rounded-[3px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

        <select
          value={mapFilter}
          onChange={(e) => setMapFilter(e.target.value as 'all' | CS2MapId)}
          aria-label="Фильтр по карте"
          className="min-h-[44px] px-3 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-xs font-semibold text-[#F5F6F7] outline-none sm:w-44 cursor-pointer"
        >
          <option value="all">Все карты</option>
          {maps.map((map) => (
            <option key={map.id} value={map.id}>
              {map.name}
            </option>
          ))}
        </select>
      </div>

      {/* Notes / Demos List */}
      {filteredDemos.length === 0 ? (
        <div className="border border-[#292D34] bg-[#181A1E] rounded-[4px] py-12 px-6 text-center">
          <p className="font-display text-xl font-semibold text-[#F5F6F7] mb-1.5">
            Записей не найдено
          </p>
          <p className="text-sm text-[#9AA0AA] mb-5">
            {demos.length === 0
              ? 'Сохраните первую ссылку на демку или тактическую заметку.'
              : 'Попробуйте сбросить фильтры или добавьте новую запись.'}
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Добавить заметку
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[#292D34] border-t border-b border-[#292D34]">
          {filteredDemos.map((demo) => {
            const safeHref = demo.url ? normalizeSafeUrl(demo.url) : null;
            const isCopied = copiedId === demo.id;

            return (
              <li
                key={demo.id}
                className="py-5 px-2 sm:px-3 hover:bg-[#16181C] transition-colors duration-150"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    {/* Unboxed metadata row */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9AA0AA]">
                      <span className="inline-flex items-center gap-1 text-[#F5F6F7] font-medium">
                        {safeHref ? (
                          <Video className="w-3.5 h-3.5 text-[#B4FF39]" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-[#9AA0AA]" />
                        )}
                        {safeHref ? 'Демка' : 'Заметка'}
                      </span>
                      {demo.map && mapNameById[demo.map] && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{mapNameById[demo.map]}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatRussianDate(demo.createdAt)}</span>
                      {safeHref && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-[#6C727D] truncate max-w-[180px]">
                            {formatDomain(safeHref)}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Title */}
                    <h2 className="text-lg font-semibold text-[#F5F6F7] leading-snug">
                      {demo.title}
                    </h2>

                    {/* Body note */}
                    {demo.body && (
                      <p className="text-sm text-[#9AA0AA] leading-relaxed max-w-2xl">
                        {demo.body}
                      </p>
                    )}

                    {/* Direct link actions */}
                    {safeHref && (
                      <div className="pt-1 flex flex-wrap items-center gap-4">
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-semibold text-[#B4FF39] hover:text-[#C5FF63] transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Открыть запись
                        </a>

                        <button
                          type="button"
                          onClick={() => handleCopy(demo.id, safeHref)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-medium text-[#9AA0AA] hover:text-[#F5F6F7] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#B4FF39]" />
                              <span className="text-[#B4FF39]">Скопировано</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Копировать ссылку</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Row controls */}
                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => openEditModal(demo)}
                      aria-label={`Изменить: ${demo.title}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[4px] text-[#9AA0AA] hover:text-[#F5F6F7] hover:bg-[#1F2228] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDemo(demo.id)}
                      aria-label={`Удалить: ${demo.title}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[4px] text-[#6C727D] hover:text-[#FF4D4F] hover:bg-[#1F2228] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create / Edit Note Full-Screen Form */}
      {isModalOpen && (
        <ModalSheet
          title={editingId ? 'Редактировать заметку' : 'Новая заметка'}
          titleId="demo-modal-title"
          onClose={handleClose}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="demo-title" className="text-xs font-medium text-[#9AA0AA] block">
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
                placeholder="Например: Разбор Mirage vs Nordic Pulse"
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-url" className="text-xs font-medium text-[#9AA0AA] block">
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
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none font-mono-tabular"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="demo-map" className="text-xs font-medium text-[#9AA0AA] block">
                Карта
              </label>
              <select
                id="demo-map"
                value={mapId}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapId(e.target.value as CS2MapId | '')}
                className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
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
              <label htmlFor="demo-body" className="text-xs font-medium text-[#9AA0AA] block">
                Тактическая заметка
              </label>
              <textarea
                id="demo-body"
                rows={5}
                value={body}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Тайминги, раскидки, ошибки в раундах..."
                className="w-full p-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none resize-none"
              />
            </div>

            {error && <p className="text-xs text-[#FF4D4F]">{error}</p>}

            <div className="pt-3 flex gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] transition-colors cursor-pointer"
              >
                Сохранить
              </button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
