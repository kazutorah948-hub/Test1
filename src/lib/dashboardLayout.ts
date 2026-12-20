import type { DashboardWidgetConfig, DashboardWidgetId, DashboardWidgetSize } from '../types';

export interface WidgetMeta {
  id: DashboardWidgetId;
  label: string;
  description: string;
  defaultSize: DashboardWidgetSize;
}

export const WIDGET_CATALOG: WidgetMeta[] = [
  {
    id: 'next_match',
    label: 'Ближайший матч',
    description: 'Главный матч, обратный отсчёт, логотипы и быстрый RSVP.',
    defaultSize: 'lg',
  },
  {
    id: 'team_stats',
    label: 'Статистика команды',
    description: 'Победы, поражения, винрейт и текущая серия.',
    defaultSize: 'sm',
  },
  {
    id: 'main_roster',
    label: 'Основной состав',
    description: 'Пять слотов основы с ролью, рейтингом и готовностью.',
    defaultSize: 'lg',
  },
  {
    id: 'team_tasks',
    label: 'Командные задачи',
    description: 'Активные поручения игрокам и всему составу.',
    defaultSize: 'sm',
  },
  {
    id: 'week_schedule',
    label: 'Расписание на неделю',
    description: 'Тренировки, праки, матчи и собрания на 7 дней.',
    defaultSize: 'md',
  },
  {
    id: 'player_form',
    label: 'Игровая форма участников',
    description: 'Явка и доступные показатели Leetify по игрокам.',
    defaultSize: 'md',
  },
  {
    id: 'map_pool',
    label: 'Маппул',
    description: 'Статус карт и винрейт по завершённым матчам.',
    defaultSize: 'md',
  },
  {
    id: 'recent_results',
    label: 'Последние результаты',
    description: 'Недавние завершённые матчи со счётом и картами.',
    defaultSize: 'md',
  },
  {
    id: 'recent_activity',
    label: 'Последняя активность',
    description: 'Журнал изменений состава, матчей, задач и карт.',
    defaultSize: 'full',
  },
];

export const DEFAULT_DASHBOARD_LAYOUT: DashboardWidgetConfig[] = WIDGET_CATALOG.map((w) => ({
  id: w.id,
  size: w.defaultSize,
  visible: true,
}));

export const WIDGET_SIZE_SPAN_CLASS: Record<DashboardWidgetSize, string> = {
  sm: 'lg:col-span-4',
  md: 'lg:col-span-6',
  lg: 'lg:col-span-8',
  full: 'lg:col-span-12',
};

export const WIDGET_SIZE_LABELS: Record<DashboardWidgetSize, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  full: 'XL',
};

export function normalizeDashboardLayout(
  saved: DashboardWidgetConfig[] | undefined
): DashboardWidgetConfig[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w }));
  }

  const validIds = new Set<DashboardWidgetId>(WIDGET_CATALOG.map((w) => w.id));
  const seen = new Set<DashboardWidgetId>();
  const result: DashboardWidgetConfig[] = [];

  for (const item of saved) {
    if (!validIds.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push({
      id: item.id,
      size: item.size,
      visible: item.visible,
    });
  }

  // Append any newly introduced widgets not yet in saved layout
  for (const meta of WIDGET_CATALOG) {
    if (!seen.has(meta.id)) {
      result.push({
        id: meta.id,
        size: meta.defaultSize,
        visible: true,
      });
    }
  }

  return result;
}
