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
import {
  TASK_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
  type TaskCategory,
  type TaskStatus,
  type TeamDetail,
  type TeamTask,
} from '../types';
import { formatRussianDate } from '../lib/storage';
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

const STATUS_COLUMNS: { id: TaskStatus; label: string; toneClass: string }[] = [
  { id: 'todo', label: 'К выполнению', toneClass: 'text-[#B3BDCB]' },
  { id: 'in_progress', label: 'В работе', toneClass: 'text-[#FCD34D]' },
  { id: 'done', label: 'Готово', toneClass: 'text-[#4ADE80]' },
];

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

function CategoryIcon({ category }: { category: TaskCategory }) {
  switch (category) {
    case 'demo':
      return <Clapperboard className="w-3.5 h-3.5 text-[#FCD34D]" />;
    case 'tactics':
      return <Target className="w-3.5 h-3.5 brand-text" />;
    case 'rsvp':
      return <CalendarCheck2 className="w-3.5 h-3.5 text-[#4ADE80]" />;
    case 'map':
      return <MapIcon className="w-3.5 h-3.5 text-[#93C5FD]" />;
    default:
      return <ListTodo className="w-3.5 h-3.5 text-[#B3BDCB]" />;
  }
}

export function TasksPanel({
  team,
  canManage,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: TasksPanelProps) {
  const tasks = Array.isArray(team.tasks) ? team.tasks : [];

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
    return tasks.filter((t) => {
      if (assigneeFilter === 'mine' && t.assigneeMemberId !== team.myMemberId && t.assigneeMemberId !== null) {
        return false;
      }
      if (assigneeFilter === 'team' && t.assigneeMemberId !== null) {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) {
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
      setFormError('Укажите название задачи');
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
      setFormError(err instanceof Error ? err.message : 'Не удалось сохранить задачу');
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

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08]"
            role="tablist"
            aria-label="Фильтр задач по исполнителю"
          >
            {(
              [
                { id: 'all', label: `Все (${tasks.length})` },
                { id: 'mine', label: 'Мои и общие' },
                { id: 'team', label: 'Командные' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={assigneeFilter === tab.id}
                onClick={() => setAssigneeFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  assigneeFilter === tab.id
                    ? 'brand-bg'
                    : 'text-[#B3BDCB] hover:text-[#F4F6F9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Фильтр задач по категории"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
            className="min-h-[40px] px-3 bg-[#111318] border border-white/[0.08] focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-[#F4F6F9] outline-none cursor-pointer"
          >
            <option value="all">Все категории</option>
            {(Object.keys(TASK_CATEGORY_LABELS) as TaskCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {TASK_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <Button variant="primary" size="md" onClick={() => openCreateModal('demo')}>
            <Plus className="w-4 h-4" />
            Новая задача
          </Button>
        )}
      </div>

      {/* Empty state */}
      {tasks.length === 0 ? (
        <SurfaceCard className="rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#171A21] border border-white/10 flex items-center justify-center shrink-0">
              <ListTodo className="w-5 h-5 brand-text" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                Доска задач пуста
              </h3>
              <p className="text-sm text-[#B3BDCB]">
                Ставьте конкретные поручения игрокам: разбор демки, подготовка раскидок, изучение карты или подтверждение участия.
              </p>
            </div>
          </div>
          {canManage && (
            <Button variant="primary" size="md" onClick={() => openCreateModal('demo')}>
              <Plus className="w-4 h-4" />
              Создать задачу
            </Button>
          )}
        </SurfaceCard>
      ) : (
        /* 3-Column Kanban Board */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <SurfaceCard key={col.id} className="rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                  <h3 className={`text-sm font-semibold ${col.toneClass}`}>
                    {col.label}
                  </h3>
                  <span className="font-mono-tabular text-xs text-[#838FA3]">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <p className="text-xs text-[#838FA3] py-6 text-center">
                    Нет задач в этом столбце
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
                          className="rounded-xl bg-[#171A21] border border-white/[0.07] p-3.5 space-y-2.5 hover:border-white/15 transition-colors"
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
                                  ? `Перевести в «${TASK_STATUS_LABELS[NEXT_STATUS[task.status]]}»`
                                  : 'Статус может менять исполнитель или штаб'
                              }
                              className="flex items-start gap-2 text-left flex-1 min-w-0 cursor-pointer disabled:cursor-default"
                            >
                              {task.status === 'done' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                              ) : task.status === 'in_progress' ? (
                                <Clock className="w-4 h-4 text-[#FCD34D] shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-[#838FA3] shrink-0 mt-0.5" />
                              )}
                              <span
                                className={`text-sm font-semibold leading-snug ${
                                  task.status === 'done'
                                    ? 'text-[#838FA3] line-through'
                                    : 'text-[#F4F6F9]'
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
                                  aria-label={`Редактировать задачу ${task.title}`}
                                  className="p-1.5 rounded-lg text-[#838FA3] hover:text-[#F4F6F9] hover:bg-white/[0.05] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTask(task.id)}
                                  aria-label={`Удалить задачу ${task.title}`}
                                  className="p-1.5 rounded-lg text-[#838FA3] hover:text-[#FCA5A5] hover:bg-[#EF4444]/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {task.description && (
                            <p className="text-xs text-[#B3BDCB] leading-relaxed pl-6">
                              {task.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px] text-[#B3BDCB]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center gap-1 text-[#838FA3]">
                                <CategoryIcon category={task.category} />
                                {TASK_CATEGORY_LABELS[task.category]}
                              </span>
                              <span aria-hidden="true" className="text-[#4F5969]">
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
                                  <Users className="w-3 h-3 text-[#838FA3]" />
                                  Вся команда
                                </span>
                              )}
                            </div>

                            {task.dueDateISO && (
                              <span
                                className={`font-mono-tabular shrink-0 ${
                                  overdue ? 'text-[#FCA5A5] font-semibold' : 'text-[#838FA3]'
                                }`}
                              >
                                {overdue ? 'Просрочено · ' : ''}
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
          title={editingTask ? 'Редактировать задачу' : 'Новая задача'}
          titleId="task-modal-title"
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="task-title" className="text-xs font-medium text-[#B3BDCB] block">
                Название задачи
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
                placeholder="Например: Посмотреть демку Mirage (CT-сайд)"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
              {formError && <p className="text-xs text-[#FCA5A5]">{formError}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-desc" className="text-xs font-medium text-[#B3BDCB] block">
                Описание (необязательно)
              </label>
              <textarea
                id="task-desc"
                rows={3}
                value={description}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Что именно нужно сделать или подготовить"
                className="w-full p-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="task-category" className="text-xs font-medium text-[#B3BDCB] block">
                  Тип задачи
                </label>
                <select
                  id="task-category"
                  value={category}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  {(Object.keys(TASK_CATEGORY_LABELS) as TaskCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {TASK_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="task-assignee" className="text-xs font-medium text-[#B3BDCB] block">
                  Исполнитель
                </label>
                <select
                  id="task-assignee"
                  value={assigneeMemberId}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setAssigneeMemberId(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  <option value="">Вся команда</option>
                  {team.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nick} ({m.gameRole})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="task-due" className="text-xs font-medium text-[#B3BDCB] block">
                Срок выполнения (необязательно)
              </label>
              <input
                id="task-due"
                type="date"
                value={dueDateISO}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setDueDateISO(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
              />
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setModalOpen(false)}
                className="flex-1"
              >
                Отмена
              </Button>
              <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                {busy ? 'Сохранение...' : editingTask ? 'Сохранить' : 'Создать задачу'}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}
    </div>
  );
}
