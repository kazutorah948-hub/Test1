import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
  Pencil,
  Users,
  Clapperboard,
  Target,
  Map as MapIcon,
  CalendarCheck2,
  ListTodo,
} from 'lucide-react';
import type { TaskCategory, TaskStatus, TeamDetail, TeamTask } from '../types';
import { formatRussianDate } from '../lib/storage';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button, PlayerAvatar, SurfaceCard } from './ui';

interface TasksPanelProps {
  team: TeamDetail;
  canManage: boolean;
  onCreateTask: (data: {
    title: string;
    description: string;
    category: TaskCategory;
    assigneeMemberId: string | null;
    dueDateISO: string | null;
  }) => Promise<void>;
  onUpdateTask: (
    taskId: string,
    data: Partial<{
      title: string;
      description: string;
      category: TaskCategory;
      assigneeMemberId: string | null;
      dueDateISO: string | null;
      status: TaskStatus;
    }>
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const ALL_CATEGORIES: TaskCategory[] = ['demo', 'tactics', 'rsvp', 'map', 'general'];

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

function CategoryIcon({ category }: { category: TaskCategory }) {
  switch (category) {
    case 'demo':
      return <Clapperboard className="w-3.5 h-3.5 text-amber-600 dark:text-[#FCD34D]" />;
    case 'tactics':
      return <Target className="w-3.5 h-3.5 brand-text" />;
    case 'rsvp':
      return <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" />;
    case 'map':
      return <MapIcon className="w-3.5 h-3.5 text-sky-600 dark:text-[#93C5FD]" />;
    default:
      return <ListTodo className="w-3.5 h-3.5 text-ink-muted" />;
  }
}

export function TasksPanel({
  team,
  canManage,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: TasksPanelProps) {
  const { t, lang } = usePreferences();
  const tasks = Array.isArray(team.tasks) ? team.tasks : [];

  const categoryLabel = (cat: TaskCategory): string => {
    switch (cat) {
      case 'demo':
        return t('taskCat.demo');
      case 'tactics':
        return t('taskCat.tactics');
      case 'map':
        return t('maps.title').split(' ')[0] || t('matches.map');
      case 'rsvp':
        return t('rsvp.ready');
      default:
        return t('taskCat.org');
    }
  };

  const statusLabel = (st: TaskStatus): string => {
    switch (st) {
      case 'in_progress':
        return t('taskStatus.in_progress');
      case 'done':
        return t('taskStatus.done');
      default:
        return t('taskStatus.todo');
    }
  };

  const statusColumns: { id: TaskStatus; label: string; toneClass: string }[] = [
    { id: 'todo', label: t('taskStatus.todo'), toneClass: 'text-ink-muted' },
    {
      id: 'in_progress',
      label: t('taskStatus.in_progress'),
      toneClass: 'text-amber-600 dark:text-[#FCD34D]',
    },
    {
      id: 'done',
      label: t('taskStatus.done'),
      toneClass: 'text-emerald-600 dark:text-[#4ADE80]',
    },
  ];

  const [assigneeFilter, setAssigneeFilter] = useState<'all' | 'mine' | 'team'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TeamTask | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('demo');
  const [assigneeMemberId, setAssigneeMemberId] = useState<string>('');
  const [dueDateISO, setDueDateISO] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const membersById = useMemo(
    () => new Map(team.members.map((m) => [m.id, m])),
    [team.members]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((item) => {
      if (
        assigneeFilter === 'mine' &&
        item.assigneeMemberId !== team.myMemberId &&
        item.assigneeMemberId !== null
      ) {
        return false;
      }
      if (assigneeFilter === 'team' && item.assigneeMemberId !== null) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, assigneeFilter, categoryFilter, team.myMemberId]);

  const openCreateModal = (presetCategory: TaskCategory = 'demo') => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setCategory(presetCategory);
    setAssigneeMemberId('');
    setDueDateISO('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task: TeamTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setCategory(task.category);
    setAssigneeMemberId(task.assigneeMemberId ?? '');
    setDueDateISO(task.dueDateISO ?? '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setFormError(t('tasks.taskTitle'));
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const payload = {
        title: cleanedTitle,
        description: description.trim(),
        category,
        assigneeMemberId: assigneeMemberId || null,
        dueDateISO: dueDateISO || null,
      };
      if (editingTask) {
        await onUpdateTask(editingTask.id, payload);
      } else {
        await onCreateTask(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const canToggleStatus = (task: TeamTask) =>
    canManage || task.assigneeMemberId === null || task.assigneeMemberId === team.myMemberId;

  const isOverdue = (task: TeamTask) => {
    if (!task.dueDateISO || task.status === 'done') return false;
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;
    return task.dueDateISO < todayStr;
  };

  const overduePrefix =
    lang === 'en' ? 'Overdue · ' : lang === 'de' ? 'Überfällig · ' : lang === 'uk' ? 'Прострочено · ' : 'Просрочено · ';

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-surface border border-line"
            role="tablist"
            aria-label={t('tasks.assignee')}
          >
            {(
              [
                { id: 'all', label: `${t('tasks.filterAll')} (${tasks.length})` },
                { id: 'mine', label: t('tasks.filterMine') },
                { id: 'team', label: t('tasks.unassigned') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={assigneeFilter === tab.id}
                onClick={() => setAssigneeFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  assigneeFilter === tab.id
                    ? 'brand-bg'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label={t('tasks.category')}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
            className="min-h-[42px] px-3 bg-surface border border-line focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-ink outline-none cursor-pointer"
          >
            <option value="all">{t('common.all')}</option>
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {categoryLabel(cat)}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <Button variant="primary" size="md" onClick={() => openCreateModal('demo')}>
            <Plus className="w-4 h-4" />
            {t('tasks.newTask')}
          </Button>
        )}
      </div>

      {/* Empty state */}
      {tasks.length === 0 ? (
        <SurfaceCard className="rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-surface-elevated border border-line flex items-center justify-center shrink-0">
              <ListTodo className="w-5 h-5 brand-text" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-semibold text-ink">
                {t('tasks.empty')}
              </h3>
              <p className="text-sm text-ink-muted">
                {t('tasks.emptySub')}
              </p>
            </div>
          </div>
          {canManage && (
            <Button variant="primary" size="md" onClick={() => openCreateModal('demo')}>
              <Plus className="w-4 h-4" />
              {t('tasks.newTask')}
            </Button>
          )}
        </SurfaceCard>
      ) : (
        /* 3-Column Kanban Board */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {statusColumns.map((col) => {
            const colTasks = filteredTasks.filter((item) => item.status === col.id);
            return (
              <SurfaceCard key={col.id} className="rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-line">
                  <h3 className={`text-sm font-semibold ${col.toneClass}`}>
                    {col.label}
                  </h3>
                  <span className="font-mono-tabular text-xs text-ink-subtle">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-ink-subtle py-6 text-center">
                    {t('common.empty')}
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {colTasks.map((task) => {
                      const assignee = task.assigneeMemberId
                        ? membersById.get(task.assigneeMemberId)
                        : null;
                      const overdue = isOverdue(task);
                      const interactive = canToggleStatus(task);

                      return (
                        <li
                          key={task.id}
                          className="rounded-xl bg-surface-elevated border border-line p-3.5 space-y-2.5 hover:border-line-strong transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              disabled={!interactive}
                              onClick={() =>
                                onUpdateTask(task.id, { status: NEXT_STATUS[task.status] })
                              }
                              title={
                                interactive
                                  ? statusLabel(NEXT_STATUS[task.status])
                                  : undefined
                              }
                              className="flex items-start gap-2.5 text-left flex-1 min-w-0 min-h-[36px] py-0.5 cursor-pointer disabled:cursor-default"
                            >
                              {task.status === 'done' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80] shrink-0 mt-0.5" />
                              ) : task.status === 'in_progress' ? (
                                <Clock className="w-4 h-4 text-amber-600 dark:text-[#FCD34D] shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-ink-subtle shrink-0 mt-0.5" />
                              )}
                              <span
                                className={`text-sm font-semibold leading-snug ${
                                  task.status === 'done'
                                    ? 'text-ink-subtle line-through'
                                    : 'text-ink'
                                }`}
                              >
                                {task.title}
                              </span>
                            </button>

                            {canManage && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(task)}
                                  aria-label={`${t('common.edit')} ${task.title}`}
                                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-hover cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTask(task.id)}
                                  aria-label={`${t('common.delete')} ${task.title}`}
                                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {task.description && (
                            <p className="text-xs text-ink-muted leading-relaxed pl-6">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-[11px] text-ink-muted">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 text-ink-subtle">
                                <CategoryIcon category={task.category} />
                                {categoryLabel(task.category)}
                              </span>
                              <span aria-hidden="true" className="text-ink-subtle opacity-50">
                                ·
                              </span>
                              {assignee ? (
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <PlayerAvatar
                                    nick={assignee.nick}
                                    sizeClass="w-4 h-4"
                                    textClass="text-[8px]"
                                  />
                                  <span className="truncate">{assignee.nick}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <Users className="w-3 h-3 text-ink-subtle" />
                                  {t('tasks.unassigned')}
                                </span>
                              )}
                            </div>

                            {task.dueDateISO && (
                              <span
                                className={`font-mono-tabular shrink-0 ${
                                  overdue
                                    ? 'text-red-600 dark:text-[#FCA5A5] font-semibold'
                                    : 'text-ink-subtle'
                                }`}
                              >
                                {overdue ? overduePrefix : ''}
                                {formatRussianDate(task.dueDateISO)}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SurfaceCard>
            );
          })}
        </div>
      )}

      {/* Create / Edit Task Modal */}
      {modalOpen && (
        <ModalSheet
          title={editingTask ? t('common.edit') : t('tasks.newTask')}
          titleId="task-modal-title"
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="task-title" className="text-xs font-medium text-ink-muted block">
                {t('tasks.taskTitle')}
              </label>
              <input
                id="task-title"
                type="text"
                value={title}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder={t('tasks.taskTitlePlaceholder')}
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none"
              />
              {formError && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{formError}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-desc" className="text-xs font-medium text-ink-muted block">
                {t('tasks.description')} ({t('common.optional')})
              </label>
              <textarea
                id="task-desc"
                rows={3}
                value={description}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('tasks.descriptionPlaceholder')}
                className="w-full p-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="task-category" className="text-xs font-medium text-ink-muted block">
                  {t('tasks.category')}
                </label>
                <select
                  id="task-category"
                  value={category}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {categoryLabel(cat)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="task-assignee" className="text-xs font-medium text-ink-muted block">
                  {t('tasks.assignee')}
                </label>
                <select
                  id="task-assignee"
                  value={assigneeMemberId}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setAssigneeMemberId(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
                >
                  <option value="">{t('tasks.unassigned')}</option>
                  {team.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nick} ({m.gameRole})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-due" className="text-xs font-medium text-ink-muted block">
                {t('tasks.dueDate')} ({t('common.optional')})
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDateISO}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setDueDateISO(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
              />
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setModalOpen(false)}
                className="flex-1"
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                {busy ? t('common.saving') : editingTask ? t('common.save') : t('common.create')}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
