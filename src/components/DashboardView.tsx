import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Plus,
  Settings,
  Check,
  Clock,
  X,
  ArrowRight,
  CalendarDays,
  Users,
  Clapperboard,
  Map as MapIcon,
  Shield,
  Activity as ActivityIcon,
  SlidersHorizontal,
  GripVertical,
  RotateCcw,
  Save,
  EyeOff,
  ChevronUp,
  ChevronDown,
  ListTodo,
  CheckCircle2,
  Circle,
  Trophy,
  BarChart3,
} from 'lucide-react';
import {
  type ActivityType,
  type DashboardWidgetConfig,
  type DashboardWidgetId,
  type DashboardWidgetSize,
  type LeetifyPlayerSummary,
  type MatchItem,
  type MatchType,
  type RsvpStatus,
  type TaskCategory,
  type TaskStatus,
  type TeamDetail,
} from '../types';
import { formatLocalizedDate } from '../lib/storage';
import { api } from '../lib/api';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  WIDGET_SIZE_LABELS,
  WIDGET_SIZE_SPAN_CLASS,
  normalizeDashboardLayout,
} from '../lib/dashboardLayout';
import {
  formatLeetifyRating,
  formatPremierRating,
  getLeetifyRatingColorClass,
} from '../lib/leetifyFormat';
import { usePreferences } from '../contexts/PreferencesContext';
import { TeamBanner } from './TeamBanner';
import { TeamLogo } from './TeamLogo';
import { AnimatedNumber, Button, MAP_MEDIA, PlayerAvatar, SurfaceCard } from './ui';

const HERO_ARENA_IMAGE = '/src/assets/images/hero_match_arena_1797697694626.jpg';

interface DashboardViewProps {
  team: TeamDetail;
  canManage: boolean;
  isManager: boolean;
  onSetRsvp: (matchId: string, playerId: string, status: RsvpStatus) => void;
  onSaveDashboardLayout: (layout: DashboardWidgetConfig[]) => Promise<void>;
  onToggleTaskStatus: (taskId: string, nextStatus: TaskStatus) => void;
  onOpenMatchDetails: (matchId: string) => void;
  onOpenAddMatch: () => void;
  onOpenSettings: (subTab?: 'profile' | 'roster' | 'stats' | 'tasks' | 'invites' | 'settings') => void;
  onOpenMatches: () => void;
  onOpenMaps: () => void;
}

const NEXT_TASK_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

function parseMatchDateTime(match: MatchItem): number {
  const [y, m, d] = match.dateISO.split('-').map(Number);
  const [hh, mm] = (match.time || '20:00').split(':').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0).getTime();
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatCountdown(targetMs: number, nowMs: number) {
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, started: false };
}

function formatRelativeTime(iso: string, locale: string, todayLabel: string, yesterdayLabel: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return todayLabel;
  const min = Math.floor(ms / 60000);
  if (min < 1) return todayLabel;
  if (min < 60) return `${min}m`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return yesterdayLabel;
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

function ActivityIconGlyph({ type }: { type: ActivityType }) {
  switch (type) {
    case 'match':
      return <CalendarDays className="w-3.5 h-3.5 brand-text" />;
    case 'roster':
      return <Users className="w-3.5 h-3.5 text-blue-600 dark:text-[#93C5FD]" />;
    case 'demo':
      return <Clapperboard className="w-3.5 h-3.5 text-amber-600 dark:text-[#FCD34D]" />;
    case 'map':
      return <MapIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-[#6EE7B7]" />;
    case 'task':
      return <ListTodo className="w-3.5 h-3.5 brand-text" />;
    case 'team':
      return <Shield className="w-3.5 h-3.5 brand-text" />;
    default:
      return <ActivityIcon className="w-3.5 h-3.5 text-ink-muted" />;
  }
}

export function DashboardView({
  team,
  canManage,
  isManager,
  onSetRsvp,
  onSaveDashboardLayout,
  onToggleTaskStatus,
  onOpenMatchDetails,
  onOpenAddMatch,
  onOpenSettings,
  onOpenMatches,
  onOpenMaps,
}: DashboardViewProps) {
  const { t, lang, locale } = usePreferences();
  const [heroFailed, setHeroFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const rsvpLabels: Record<RsvpStatus, string> = {
    ready: t('rsvp.ready'),
    late: t('rsvp.maybe'),
    out: t('rsvp.absent'),
    pending: t('rsvp.pending'),
  };

  const matchTypeLabel = (type: MatchType) => {
    if (type === 'official' || type === 'tournament') return t('matchType.official');
    if (type === 'training') return t('matchType.individual');
    if (type === 'demo_review') return t('matchType.demo_review');
    if (type === 'meeting') return t('matchType.theory');
    return t('matchType.pracc');
  };

  const taskCatLabel = (cat: TaskCategory) => {
    if (cat === 'tactics') return t('taskCat.tactics');
    if (cat === 'demo') return t('taskCat.demo');
    if (cat === 'map') return t('taskCat.utility');
    if (cat === 'rsvp') return t('taskCat.individual');
    return t('taskCat.org');
  };

  const widgetLabel = (id: DashboardWidgetId): string => {
    switch (id) {
      case 'next_match':
        return t('widget.next_match.title');
      case 'week_schedule':
        return t('widget.week_schedule.title');
      case 'main_roster':
        return t('widget.active_roster.title');
      case 'team_stats':
        return t('widget.team_analytics.title');
      case 'recent_results':
        return t('widget.recent_matches.title');
      case 'map_pool':
        return t('widget.map_pool.title');
      case 'team_tasks':
        return t('widget.tasks.title');
      case 'player_form':
        return t('analytics.form');
      case 'recent_activity':
      default:
        return t('dash.quickNotes');
    }
  };

  // Lazy, non-blocking Leetify summary fetch
  const [leetifyMap, setLeetifyMap] = useState<Record<string, LeetifyPlayerSummary>>({});
  const hasAnySteamId = useMemo(
    () => team.members.some((m) => Boolean(m.steamId64)),
    [team.members]
  );

  useEffect(() => {
    if (!hasAnySteamId) {
      setLeetifyMap({});
      return;
    }
    let cancelled = false;
    api
      .getTeamLeetify(team.id, false)
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, LeetifyPlayerSummary> = {};
        for (const p of res.players) map[p.memberId] = p;
        setLeetifyMap(map);
      })
      .catch(() => {
        // Silent
      });
    return () => {
      cancelled = true;
    };
  }, [team.id, hasAnySteamId]);

  // Modular dashboard layout editing state
  const [layout, setLayout] = useState<DashboardWidgetConfig[]>(() =>
    normalizeDashboardLayout(team.dashboardLayout)
  );
  const [editMode, setEditMode] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [draggedId, setDraggedId] = useState<DashboardWidgetId | null>(null);
  const [dragOverId, setDragOverId] = useState<DashboardWidgetId | null>(null);

  useEffect(() => {
    if (!editMode) {
      setLayout(normalizeDashboardLayout(team.dashboardLayout));
    }
  }, [team.dashboardLayout, editMode]);

  const mainRoster = useMemo(
    () => team.members.filter((m) => m.squad === 'main'),
    [team.members]
  );
  const benchRoster = useMemo(
    () => team.members.filter((m) => m.squad === 'bench'),
    [team.members]
  );

  const upcomingMatches = useMemo(() => {
    return team.matches
      .filter((m) => (m.status ?? 'upcoming') !== 'completed')
      .sort((a, b) => parseMatchDateTime(a) - parseMatchDateTime(b));
  }, [team.matches]);

  const completedMatches = useMemo(() => {
    return team.matches
      .filter((m) => m.status === 'completed')
      .sort((a, b) => parseMatchDateTime(b) - parseMatchDateTime(a));
  }, [team.matches]);

  const nextMatch = upcomingMatches[0] ?? null;

  useEffect(() => {
    if (!nextMatch) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nextMatch]);

  const weekEvents = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const startISO = toISODate(start);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const endISO = toISODate(end);
    return team.matches
      .filter((m) => m.dateISO >= startISO && m.dateISO <= endISO)
      .sort((a, b) => parseMatchDateTime(a) - parseMatchDateTime(b));
  }, [team.matches]);

  const computedStats = useMemo(() => {
    const manualWins = team.stats.wins;
    const manualLosses = team.stats.losses;
    const matchWins = completedMatches.filter((m) => m.result === 'win').length;
    const matchLosses = completedMatches.filter((m) => m.result === 'loss').length;

    const useCompleted = completedMatches.length > 0;
    const wins = useCompleted ? matchWins : manualWins;
    const losses = useCompleted ? matchLosses : manualLosses;
    const total = wins + losses;
    const winrate = total > 0 ? Math.round((wins / total) * 100) : 0;

    let streak = team.stats.streak;
    if (useCompleted) {
      let count = 0;
      const first = completedMatches[0]?.result;
      if (first === 'win' || first === 'loss') {
        for (const m of completedMatches) {
          if (m.result === first) count++;
          else break;
        }
        streak = first === 'win' ? count : -count;
      } else {
        streak = 0;
      }
    }

    return { wins, losses, total, winrate, streak };
  }, [completedMatches, team.stats]);

  const mapStats = useMemo(() => {
    const agg: Record<string, { played: number; wins: number; losses: number }> = {};
    for (const m of completedMatches) {
      if (!Array.isArray(m.playedMaps)) continue;
      for (const pm of m.playedMaps) {
        if (!agg[pm.mapId]) agg[pm.mapId] = { played: 0, wins: 0, losses: 0 };
        agg[pm.mapId].played++;
        if (pm.ourScore > pm.opponentScore) agg[pm.mapId].wins++;
        else if (pm.ourScore < pm.opponentScore) agg[pm.mapId].losses++;
      }
    }
    return agg;
  }, [completedMatches]);

  const getPlayerAttendance = (memberId: string): { pct: number; total: number } => {
    const recorded = team.matches.filter(
      (m) => m.responses[memberId] && m.responses[memberId] !== 'pending'
    );
    if (recorded.length === 0) return { pct: 0, total: 0 };
    const positive = recorded.filter(
      (m) => m.responses[memberId] === 'ready' || m.responses[memberId] === 'late'
    ).length;
    return { pct: Math.round((positive / recorded.length) * 100), total: recorded.length };
  };

  const tasks = Array.isArray(team.tasks) ? team.tasks : [];
  const activeTasks = tasks.filter((tk) => tk.status !== 'done');
  const membersById = useMemo(
    () => new Map(team.members.map((m) => [m.id, m])),
    [team.members]
  );

  const moveWidgetById = (fromId: DashboardWidgetId, toId: DashboardWidgetId) => {
    if (fromId === toId) return;
    setLayout((prev) => {
      const fromIdx = prev.findIndex((w) => w.id === fromId);
      const toIdx = prev.findIndex((w) => w.id === toId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const shiftWidget = (id: DashboardWidgetId, dir: -1 | 1) => {
    setLayout((prev) => {
      const visibleIds = prev.filter((w) => w.visible).map((w) => w.id);
      const vIdx = visibleIds.indexOf(id);
      const targetId = visibleIds[vIdx + dir];
      if (!targetId) return prev;
      const fromIdx = prev.findIndex((w) => w.id === id);
      const toIdx = prev.findIndex((w) => w.id === targetId);
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const setWidgetSize = (id: DashboardWidgetId, size: DashboardWidgetSize) => {
    setLayout((prev) => prev.map((w) => (w.id === id ? { ...w, size } : w)));
  };

  const setWidgetVisible = (id: DashboardWidgetId, visible: boolean) => {
    setLayout((prev) => prev.map((w) => (w.id === id ? { ...w, visible } : w)));
  };

  const handleSaveLayout = async () => {
    setSavingLayout(true);
    try {
      await onSaveDashboardLayout(layout);
      setEditMode(false);
    } finally {
      setSavingLayout(false);
    }
  };

  const handleResetLayout = () => {
    setLayout(DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w })));
  };

  const nextCountdown = nextMatch
    ? formatCountdown(parseMatchDateTime(nextMatch), nowMs)
    : null;
  const readyCount = nextMatch
    ? mainRoster.filter((m) => (nextMatch.responses[m.id] ?? 'pending') === 'ready').length
    : 0;
  const myNextStatus: RsvpStatus = nextMatch
    ? (nextMatch.responses[team.myMemberId] ?? 'pending')
    : 'pending';

  const visibleWidgets = layout.filter((w) => w.visible);
  const hiddenWidgets = layout.filter((w) => !w.visible);

  const renderWidgetBody = (id: DashboardWidgetId): ReactNode => {
    switch (id) {
      case 'next_match':
        return (
          <article
            className={`relative h-full overflow-hidden rounded-2xl border flex flex-col justify-between ${
              nextMatch
                ? 'border-white/12 bg-[#111318] shadow-[0_14px_40px_rgba(0,0,0,0.36)]'
                : 'border-line bg-surface shadow-[0_10px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)]'
            }`}
          >
            {nextMatch ? (
              <>
                {!heroFailed && (
                  <img
                    src={HERO_ARENA_IMAGE}
                    alt={t('dash.nextMatch')}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover object-center opacity-30 pointer-events-none"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(10,11,14,0.62) 0%, rgba(17,19,24,0.88) 58%, rgba(17,19,24,0.98) 100%)',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 58% 65% at 88% 12%, var(--brand-glow), transparent 66%)',
                  }}
                />

                <div className="relative z-10 p-5 sm:p-6 flex flex-col justify-between gap-5 h-full">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="text-xs text-[#B3BDCB] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-[#F4F6F9]">{t('dash.nextMatch')}</span>
                      <span aria-hidden="true" className="text-[#6E7A8C]">·</span>
                      <span className={nextMatch.type === 'official' || nextMatch.type === 'tournament' ? 'text-[#93C5FD] font-medium' : ''}>
                        {matchTypeLabel(nextMatch.type)}
                      </span>
                      <span aria-hidden="true" className="text-[#6E7A8C]">·</span>
                      <span className="font-mono-tabular">{nextMatch.format}</span>
                      <span aria-hidden="true" className="text-[#6E7A8C]">·</span>
                      <span>
                        {formatLocalizedDate(nextMatch.dateISO, lang)}, {nextMatch.time}
                      </span>
                    </div>

                    {nextCountdown && (
                      <div className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] bg-[#0A0B0E]/75 border border-white/10 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                        {nextCountdown.started ? (
                          <span className="text-[#F59E0B]">{t('dash.started')}</span>
                        ) : (
                          <>
                            {nextCountdown.days > 0 && <span>{nextCountdown.days}d</span>}
                            <span>{String(nextCountdown.hours).padStart(2, '0')}h</span>
                            <span>{String(nextCountdown.minutes).padStart(2, '0')}m</span>
                            <span className="text-[#93C5FD]">
                              {String(nextCountdown.seconds).padStart(2, '0')}s
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Matchup */}
                  <div className="flex items-center justify-between gap-3 sm:gap-5 py-1">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <TeamLogo
                        name={team.name}
                        tag={team.tag}
                        logoUrl={team.logoUrl}
                        sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                        textClass="text-lg sm:text-xl"
                        roundedClass="rounded-2xl"
                      />
                      <div className="min-w-0">
                        <p className="font-display text-xl sm:text-2xl font-bold text-[#F4F6F9] truncate leading-tight">
                          {team.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-[#B3BDCB] mt-0.5">
                          {team.tag}
                        </p>
                      </div>
                    </div>

                    <div className="text-center shrink-0 px-1">
                      <span className="font-display text-sm sm:text-base font-semibold tracking-widest text-[#6E7A8C]">
                        VS
                      </span>
                      <p className="text-[11px] text-[#B3BDCB] mt-0.5 max-w-[130px] truncate hidden sm:block">
                        {nextMatch.mapLabel}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-3 min-w-0 flex-1 text-right">
                      <div className="min-w-0">
                        <p className="font-display text-xl sm:text-2xl font-bold text-[#F4F6F9] truncate leading-tight">
                          {nextMatch.opponent}
                        </p>
                        <p className="text-[11px] text-[#B3BDCB] mt-0.5 truncate">
                          {nextMatch.mapLabel}
                        </p>
                      </div>
                      {nextMatch.opponentLogoUrl ? (
                        <img
                          src={nextMatch.opponentLogoUrl}
                          alt={nextMatch.opponent}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-white/10 shrink-0"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#1E222B] border border-white/10 flex items-center justify-center font-display text-lg sm:text-xl font-bold text-[#B3BDCB] shrink-0"
                        >
                          {nextMatch.opponent.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Confirmed lineup avatars + readiness bar */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-center -space-x-1.5">
                          {Array.from({ length: 5 }).map((_, idx) => {
                            const p = mainRoster[idx];
                            const st = p ? (nextMatch.responses[p.id] ?? 'pending') : null;
                            const ringClass =
                              st === 'ready'
                                ? 'ring-[#22C55E]'
                                : st === 'late'
                                  ? 'ring-[#F59E0B]'
                                  : st === 'out'
                                    ? 'ring-[#EF4444]'
                                    : 'ring-white/15';
                            return p ? (
                              <div
                                key={p.id}
                                title={`${p.nick}: ${rsvpLabels[st!]}`}
                                className={`rounded-lg ring-2 ${ringClass} bg-[#111318]`}
                              >
                                <PlayerAvatar nick={p.nick} sizeClass="w-7 h-7" textClass="text-[10px]" />
                              </div>
                            ) : (
                              <div
                                key={`empty-slot-${idx}`}
                                className="w-7 h-7 rounded-lg bg-[#171A21] border border-dashed border-white/20"
                              />
                            );
                          })}
                        </div>
                        <span className="text-[#B3BDCB] font-mono-tabular">
                          {t('dash.readyCount', { ready: readyCount, total: Math.max(mainRoster.length, 0) })}
                        </span>
                      </div>

                      <span className="text-[#B3BDCB]">
                        <strong
                          className={
                            myNextStatus === 'ready'
                              ? 'text-[#4ADE80]'
                              : myNextStatus === 'late'
                                ? 'text-[#FCD34D]'
                                : myNextStatus === 'out'
                                  ? 'text-[#FCA5A5]'
                                  : 'text-[#F4F6F9]'
                          }
                        >
                          {rsvpLabels[myNextStatus]}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="grid grid-cols-3 gap-2 flex-1 sm:max-w-[340px]">
                        <button
                          type="button"
                          onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'ready')}
                          className={`min-h-[42px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                            myNextStatus === 'ready'
                              ? 'bg-[#22C55E] border-[#22C55E] text-[#052E16]'
                              : 'bg-[#171A21]/90 border-white/15 text-[#F4F6F9] hover:border-[#22C55E]/50'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {t('rsvp.ready')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'late')}
                          className={`min-h-[42px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                            myNextStatus === 'late'
                              ? 'bg-[#F59E0B] border-[#F59E0B] text-[#111318]'
                              : 'bg-[#171A21]/90 border-white/15 text-[#F4F6F9] hover:border-[#F59E0B]/50'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {t('rsvp.maybe')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'out')}
                          className={`min-h-[42px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                            myNextStatus === 'out'
                              ? 'bg-[#EF4444] border-[#EF4444] text-white'
                              : 'bg-[#171A21]/90 border-white/15 text-[#F4F6F9] hover:border-[#EF4444]/50'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                          {t('common.no')}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenMatchDetails(nextMatch.id)}
                        className="min-h-[40px] px-3.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-[#F4F6F9] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                      >
                        {t('team.playerDetails')}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-6 sm:p-8 flex flex-col items-start justify-center gap-4 h-full min-h-[240px]">
                <div className="w-11 h-11 rounded-xl bg-surface-elevated border border-line flex items-center justify-center">
                  <CalendarDays className="w-5 h-5 brand-text" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h2 className="font-display text-2xl font-bold text-ink">
                    {t('dash.noUpcoming')}
                  </h2>
                  <p className="text-sm text-ink-muted">
                    {t('matches.noUpcomingSub')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {canManage && (
                    <Button variant="primary" size="md" onClick={onOpenAddMatch}>
                      <Plus className="w-4 h-4" />
                      {t('dash.scheduleEvent')}
                    </Button>
                  )}
                  <Button variant="secondary" size="md" onClick={onOpenMatches}>
                    {t('dash.openMatches')}
                  </Button>
                </div>
              </div>
            )}
          </article>
        );

      case 'team_stats':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.teamAnalytics')}
              </h2>
              <span className="text-xs font-mono-tabular text-ink-muted">
                {computedStats.total > 0 ? t('dash.matchesPlayed', { n: computedStats.total }) : t('common.noData')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] font-medium text-ink-muted">{t('analytics.wins')}</p>
                <p className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-[#22C55E] mt-1 leading-none">
                  <AnimatedNumber value={computedStats.wins} />
                </p>
              </div>
              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] font-medium text-ink-muted">{t('analytics.losses')}</p>
                <p className="text-2xl sm:text-3xl font-bold text-red-600 dark:text-[#EF4444] mt-1 leading-none">
                  <AnimatedNumber value={computedStats.losses} />
                </p>
              </div>
              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] font-medium text-ink-muted">{t('dash.winrate')}</p>
                <p className="text-2xl sm:text-3xl font-bold text-ink mt-1 leading-none">
                  {computedStats.total > 0 ? (
                    <AnimatedNumber value={computedStats.winrate} suffix="%" />
                  ) : (
                    <span className="font-mono-tabular text-ink-subtle">—</span>
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-surface-elevated border border-line p-3.5">
                <p className="text-[11px] font-medium text-ink-muted">{t('analytics.form')}</p>
                <p
                  className={`text-2xl sm:text-3xl font-bold mt-1 leading-none font-mono-tabular ${
                    computedStats.streak > 0
                      ? 'text-emerald-600 dark:text-[#22C55E]'
                      : computedStats.streak < 0
                        ? 'text-red-600 dark:text-[#EF4444]'
                        : 'text-ink-subtle'
                  }`}
                >
                  {computedStats.streak > 0
                    ? `+${computedStats.streak}`
                    : computedStats.streak < 0
                      ? `${computedStats.streak}`
                      : '0'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-line">
              <div className="flex flex-wrap items-center gap-1.5">
                {completedMatches.length > 0 ? (
                  completedMatches.slice(0, 5).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenMatchDetails(m.id)}
                      title={`vs ${m.opponent}`}
                      className={`h-7 min-w-[28px] px-1.5 rounded-md border text-[11px] font-mono-tabular font-bold cursor-pointer ${
                        m.result === 'win'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#4ADE80] border-emerald-500/30'
                          : m.result === 'loss'
                            ? 'bg-red-500/15 text-red-700 dark:text-[#FCA5A5] border-red-500/30'
                            : 'bg-surface-elevated text-ink-muted border-line'
                      }`}
                    >
                      {m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'}
                    </button>
                  ))
                ) : (
                  <span className="text-[11px] text-ink-subtle">{t('common.noData')}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenSettings('stats')}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('dash.openAnalytics')} →
              </button>
            </div>
          </SurfaceCard>
        );

      case 'main_roster':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold text-ink">
                  {t('dash.activeRoster')}
                </h2>
                <p className="text-[11px] text-ink-subtle">
                  {mainRoster.length}/5
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSettings('roster')}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('dash.openTeam')} →
              </button>
            </div>

            {/* 5 Main Roster Slots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
              {Array.from({ length: 5 }).map((_, idx) => {
                const player = mainRoster[idx];
                if (!player) {
                  return (
                    <button
                      key={`empty-slot-${idx}`}
                      type="button"
                      onClick={() => onOpenSettings('roster')}
                      className="rounded-xl border border-dashed border-line-strong bg-inset hover:border-[var(--brand-border)] p-3.5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[124px] transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-ink-subtle" />
                      <span className="text-xs font-medium text-ink-subtle">#{idx + 1}</span>
                      <span className="text-[11px] text-ink-subtle">{t('common.empty')}</span>
                    </button>
                  );
                }
                const lStats = leetifyMap[player.id];
                const hasLeetify = lStats?.status === 'ok';
                const status = nextMatch ? (nextMatch.responses[player.id] ?? 'pending') : null;
                const isMe = player.id === team.myMemberId;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => onOpenSettings('stats')}
                    className={`rounded-xl border p-3.5 text-left flex flex-col justify-between gap-3 min-h-[124px] transition-colors cursor-pointer ${
                      isMe
                        ? 'bg-surface-elevated brand-border'
                        : 'bg-surface-elevated border-line hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <PlayerAvatar nick={player.nick} sizeClass="w-9 h-9" />
                      {hasLeetify && (
                        <span
                          className={`font-mono-tabular text-xs font-bold ${getLeetifyRatingColorClass(
                            lStats.leetifyRating
                          )}`}
                        >
                          {lStats.premier && lStats.premier > 0
                            ? formatPremierRating(lStats.premier)
                            : formatLeetifyRating(lStats.leetifyRating)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-ink truncate">
                        {player.nick}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">{player.gameRole}</p>
                    </div>

                    <div className="pt-2 border-t border-line flex items-center justify-between text-[11px]">
                      <span className="text-ink-subtle">RSVP</span>
                      <span
                        className={
                          !status
                            ? 'text-ink-subtle'
                            : status === 'ready'
                              ? 'text-emerald-600 dark:text-[#4ADE80] font-semibold'
                              : status === 'late'
                                ? 'text-amber-600 dark:text-[#FCD34D] font-semibold'
                                : status === 'out'
                                  ? 'text-red-600 dark:text-[#FCA5A5] font-semibold'
                                  : 'text-ink-subtle'
                        }
                      >
                        {status ? rsvpLabels[status] : '—'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {benchRoster.length > 0 && (
              <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-ink-subtle mr-1">
                  Bench ({benchRoster.length}):
                </span>
                {benchRoster.map((player) => (
                  <span
                    key={player.id}
                    className="inline-flex items-center gap-1.5 text-xs text-ink-muted bg-surface-elevated border border-line rounded-lg px-2 py-1"
                  >
                    <PlayerAvatar nick={player.nick} sizeClass="w-4 h-4" textClass="text-[8px]" />
                    <span className="font-medium text-ink">{player.nick}</span>
                    <span className="text-[10px] text-ink-subtle">{player.gameRole}</span>
                  </span>
                ))}
              </div>
            )}
          </SurfaceCard>
        );

      case 'team_tasks':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.tasksWidget')}
              </h2>
              <button
                type="button"
                onClick={() => onOpenSettings('tasks')}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('common.all')} ({tasks.length}) →
              </button>
            </div>

            {activeTasks.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 gap-2">
                <ListTodo className="w-5 h-5 text-ink-subtle" />
                <p className="text-xs text-ink-muted">{t('dash.noOpenTasks')}</p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onOpenSettings('tasks')}
                    className="text-xs font-semibold brand-text hover:underline cursor-pointer"
                  >
                    + {t('tasks.newTask')}
                  </button>
                )}
              </div>
            ) : (
              <ul className="space-y-2.5 flex-1">
                {activeTasks.slice(0, 4).map((task) => {
                  const assignee = task.assigneeMemberId
                    ? membersById.get(task.assigneeMemberId)
                    : null;
                  const canToggle =
                    canManage ||
                    task.assigneeMemberId === null ||
                    task.assigneeMemberId === team.myMemberId;
                  return (
                    <li
                      key={task.id}
                      className="rounded-xl bg-surface-elevated border border-line p-3 flex items-start gap-2.5"
                    >
                      <button
                        type="button"
                        disabled={!canToggle}
                        onClick={() => onToggleTaskStatus(task.id, NEXT_TASK_STATUS[task.status])}
                        aria-label={task.title}
                        className="mt-0.5 shrink-0 cursor-pointer disabled:cursor-default"
                      >
                        {task.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#4ADE80]" />
                        ) : task.status === 'in_progress' ? (
                          <Clock className="w-4 h-4 text-amber-600 dark:text-[#FCD34D]" />
                        ) : (
                          <Circle className="w-4 h-4 text-ink-subtle" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-ink truncate">
                          {task.title}
                        </p>
                        <p className="text-[11px] text-ink-subtle truncate mt-0.5">
                          {taskCatLabel(task.category)} ·{' '}
                          {assignee ? assignee.nick : t('tasks.unassigned')}
                          {task.dueDateISO ? ` · ${task.dueDateISO.slice(5)}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>
        );

      case 'week_schedule':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.weekSchedule')}
              </h2>
              <button
                type="button"
                onClick={onOpenMatches}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('dash.openMatches')} →
              </button>
            </div>

            {weekEvents.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <CalendarDays className="w-5 h-5 text-ink-subtle mx-auto" />
                <p className="text-xs text-ink-muted">{t('dash.noWeekEvents')}</p>
                {canManage && (
                  <button
                    type="button"
                    onClick={onOpenAddMatch}
                    className="text-xs font-semibold brand-text hover:underline cursor-pointer"
                  >
                    + {t('dash.scheduleEvent')}
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {weekEvents.slice(0, 5).map((ev) => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onOpenMatchDetails(ev.id)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-hover -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <span className="font-mono-tabular text-xs font-semibold text-ink-muted w-11 shrink-0">
                          {ev.time}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                            {ev.opponent}
                          </p>
                          <p className="text-[11px] text-ink-subtle truncate">
                            {formatLocalizedDate(ev.dateISO, lang)} · {matchTypeLabel(ev.type)}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-ink-subtle shrink-0">
                        {ev.format}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        );

      case 'player_form':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('analytics.form')}
              </h2>
              <button
                type="button"
                onClick={() => onOpenSettings('stats')}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('team.playerDetails')} →
              </button>
            </div>

            {team.members.length === 0 ? (
              <p className="text-xs text-ink-subtle py-6 text-center">{t('dash.noRoster')}</p>
            ) : (
              <ul className="space-y-2.5">
                {team.members.slice(0, 5).map((m) => {
                  const att = getPlayerAttendance(m.id);
                  const ls = leetifyMap[m.id];
                  const ok = ls?.status === 'ok';
                  return (
                    <li key={m.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar nick={m.nick} sizeClass="w-6 h-6" textClass="text-[10px]" />
                          <span className="font-semibold text-ink truncate">{m.nick}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                          {ok && (
                            <span className={getLeetifyRatingColorClass(ls.leetifyRating)}>
                              {formatLeetifyRating(ls.leetifyRating)}
                            </span>
                          )}
                          <span className="text-ink-muted">
                            {att.total > 0 ? `${att.pct}%` : '—'}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-inset overflow-hidden">
                        <div
                          style={{
                            width: `${att.total > 0 ? att.pct : 0}%`,
                            background: 'linear-gradient(90deg, var(--brand-accent), var(--brand-accent-secondary))',
                          }}
                          className="h-full rounded-full transition-all duration-500"
                        />
                      </div>
                    </li>
                  );
                })}
                {!hasAnySteamId && (
                  <p className="text-[11px] text-ink-subtle pt-1 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    {t('team.noStatsYet')}
                  </p>
                )}
              </ul>
            )}
          </SurfaceCard>
        );

      case 'map_pool':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.mapPoolSummary')}
              </h2>
              <button
                type="button"
                onClick={onOpenMaps}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('dash.openMaps')} →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {team.maps.slice(0, 6).map((m) => {
                const media = MAP_MEDIA[m.id];
                const st = mapStats[m.id];
                const wr = st && st.played > 0 ? Math.round((st.wins / st.played) * 100) : null;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={onOpenMaps}
                    className={`relative h-20 rounded-xl overflow-hidden border text-left p-2.5 flex flex-col justify-between cursor-pointer transition-transform hover:scale-[1.02] ${
                      m.status === 'play'
                        ? 'brand-border'
                        : m.status === 'ban'
                          ? 'border-[#EF4444]/40'
                          : 'border-line'
                    } ${media?.fallbackClass ?? 'bg-[#171A21]'}`}
                  >
                    {media?.image && (
                      <img
                        src={media.image}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
                          m.status === 'ban' ? 'grayscale opacity-30' : 'opacity-50'
                        }`}
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/95 via-[#0A0B0E]/55 to-transparent"
                    />
                    <span className="relative z-10 text-xs font-bold text-[#F4F6F9] leading-none">
                      {m.name}
                    </span>
                    <span
                      className={`relative z-10 font-mono-tabular text-[11px] font-semibold leading-none ${
                        wr !== null
                          ? wr >= 50
                            ? 'text-[#4ADE80]'
                            : 'text-[#FCA5A5]'
                          : m.status === 'play'
                            ? 'text-[#4ADE80]'
                            : m.status === 'ban'
                              ? 'text-[#FCA5A5]'
                              : 'text-[#CBD5E1]'
                      }`}
                    >
                      {wr !== null
                        ? `${wr}% (${st.wins}-${st.losses})`
                        : m.status === 'play'
                          ? t('mapStatus.strong')
                          : m.status === 'ban'
                            ? t('mapStatus.ban')
                            : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </SurfaceCard>
        );

      case 'recent_results':
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.recentMatches')}
              </h2>
              <button
                type="button"
                onClick={onOpenMatches}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer shrink-0"
              >
                {t('dash.openMatches')} →
              </button>
            </div>

            {completedMatches.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <Trophy className="w-5 h-5 text-ink-subtle mx-auto" />
                <p className="text-xs text-ink-muted">{t('dash.noRecentMatches')}</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {completedMatches.slice(0, 4).map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onOpenMatchDetails(m.id)}
                      className="w-full rounded-xl bg-surface-elevated hover:bg-surface-raised border border-line px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                          {team.tag} <span className="text-ink-subtle font-normal">vs</span> {m.opponent}
                        </p>
                        <p className="text-[11px] text-ink-subtle truncate">
                          {formatLocalizedDate(m.dateISO, lang)} · {m.mapLabel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-tabular text-sm font-bold text-ink">
                          {m.ourScore != null && m.opponentScore != null
                            ? `${m.ourScore}:${m.opponentScore}`
                            : '—'}
                        </p>
                        <p
                          className={`text-[10px] font-semibold ${
                            m.result === 'win'
                              ? 'text-emerald-600 dark:text-[#4ADE80]'
                              : m.result === 'loss'
                                ? 'text-red-600 dark:text-[#FCA5A5]'
                                : 'text-ink-muted'
                          }`}
                        >
                          {m.result === 'win'
                            ? t('matches.resultWin')
                            : m.result === 'loss'
                              ? t('matches.resultLoss')
                              : t('matches.resultDraw')}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        );

      case 'recent_activity':
      default:
        return (
          <SurfaceCard className="h-full rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                {t('dash.quickNotes')}
              </h2>
              <span className="text-xs font-mono-tabular text-ink-subtle">
                {team.activity.length}
              </span>
            </div>

            {team.activity.length === 0 ? (
              <p className="text-sm text-ink-muted py-4">
                {t('dash.noAnnouncement')}
              </p>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {team.activity.slice(0, 6).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start gap-3 p-3 rounded-xl bg-surface-elevated border border-line"
                  >
                    <div className="w-7 h-7 rounded-lg bg-surface border border-line flex items-center justify-center shrink-0 mt-0.5">
                      <ActivityIconGlyph type={entry.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-ink leading-snug">{entry.text}</p>
                      <p className="text-[11px] text-ink-subtle mt-0.5">
                        {entry.actorNick} · {formatRelativeTime(entry.createdAt, locale, t('common.today'), t('common.yesterday'))}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        );
    }
  };

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* Branded team header banner */}
      <TeamBanner
        name={team.name}
        tag={team.tag}
        logoUrl={team.logoUrl}
        bannerUrl={team.bannerUrl}
        memberCount={team.members.length}
        mainCount={mainRoster.length}
        tournamentNote={team.stats.tournamentNote}
        rightSlot={
          <>
            {isManager && !editMode && (
              <Button variant="secondary" size="md" onClick={() => setEditMode(true)}>
                <SlidersHorizontal className="w-4 h-4 brand-text" />
                {t('dash.customize')}
              </Button>
            )}
            {canManage && !editMode && (
              <Button variant="primary" size="md" onClick={onOpenAddMatch}>
                <Plus className="w-4 h-4" />
                {t('matches.newEvent')}
              </Button>
            )}
            {!editMode && (
              <Button variant="secondary" size="md" onClick={() => onOpenSettings('profile')}>
                <Settings className="w-4 h-4 text-ink-muted" />
                {t('nav.team')}
              </Button>
            )}
          </>
        }
      />

      {/* Manager Dashboard Customization Toolbar */}
      {editMode && isManager && (
        <SurfaceCard className="rounded-2xl p-4 sm:p-5 space-y-4 brand-border">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-ink">
                {t('dash.customize')} · {team.name}
              </p>
              <p className="text-xs text-ink-muted">
                {t('dash.editHint')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="ghost" size="sm" onClick={handleResetLayout}>
                <RotateCcw className="w-3.5 h-3.5" />
                {t('dash.resetLayout')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLayout(normalizeDashboardLayout(team.dashboardLayout));
                  setEditMode(false);
                }}
              >
                {t('common.cancel')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={savingLayout}
                onClick={handleSaveLayout}
              >
                <Save className="w-3.5 h-3.5" />
                {savingLayout ? t('common.saving') : t('common.save')}
              </Button>
            </div>
          </div>

          {hiddenWidgets.length > 0 && (
            <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-subtle mr-1">{t('dash.addWidget')}:</span>
              {hiddenWidgets.map((hw) => (
                <button
                  key={hw.id}
                  type="button"
                  onClick={() => setWidgetVisible(hw.id, true)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg bg-surface-elevated border border-line hover:border-[var(--brand-border)] text-xs font-medium text-ink cursor-pointer"
                >
                  <Plus className="w-3 h-3 brand-text" />
                  {widgetLabel(hw.id)}
                </button>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {/* Modular Responsive Widget Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {visibleWidgets.map((widget, idx) => {
          const spanClass = WIDGET_SIZE_SPAN_CLASS[widget.size] ?? 'lg:col-span-6';
          const isDropTarget = dragOverId === widget.id && draggedId !== widget.id;

          return (
            <div
              key={widget.id}
              draggable={editMode}
              onDragStart={editMode ? () => setDraggedId(widget.id) : undefined}
              onDragOver={
                editMode
                  ? (e) => {
                      e.preventDefault();
                      if (dragOverId !== widget.id) setDragOverId(widget.id);
                    }
                  : undefined
              }
              onDragLeave={
                editMode
                  ? () => {
                      if (dragOverId === widget.id) setDragOverId(null);
                    }
                  : undefined
              }
              onDrop={
                editMode
                  ? (e) => {
                      e.preventDefault();
                      if (draggedId) moveWidgetById(draggedId, widget.id);
                      setDraggedId(null);
                      setDragOverId(null);
                    }
                  : undefined
              }
              onDragEnd={
                editMode
                  ? () => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }
                  : undefined
              }
              style={{ animationDelay: `${Math.min(idx * 45, 240)}ms` }}
              className={`${spanClass} stagger-item relative flex flex-col transition-transform ${
                editMode ? 'rounded-2xl ring-1 ring-line-strong bg-inset/60 p-2 gap-2' : ''
              } ${isDropTarget ? 'ring-2 ring-[var(--brand-accent)] scale-[1.01]' : ''} ${
                draggedId === widget.id ? 'opacity-50' : ''
              }`}
            >
              {editMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-surface-elevated border border-line">
                  <div className="flex items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing">
                    <GripVertical className="w-4 h-4 text-ink-subtle shrink-0" />
                    <span className="text-xs font-semibold text-ink truncate">
                      {widgetLabel(widget.id)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="inline-flex items-center rounded-lg bg-inset p-0.5 border border-line">
                      {(['sm', 'md', 'lg', 'full'] as DashboardWidgetSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setWidgetSize(widget.id, sz)}
                          className={`px-2 py-1 text-[10px] font-mono-tabular font-semibold rounded cursor-pointer ${
                            widget.size === sz
                              ? 'brand-bg'
                              : 'text-ink-subtle hover:text-ink'
                          }`}
                        >
                          {WIDGET_SIZE_LABELS[sz]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => shiftWidget(widget.id, -1)}
                      disabled={idx === 0}
                      aria-label={t('dash.moveUp')}
                      className="p-1.5 rounded text-ink-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftWidget(widget.id, 1)}
                      disabled={idx === visibleWidgets.length - 1}
                      aria-label={t('dash.moveDown')}
                      className="p-1.5 rounded text-ink-muted hover:text-ink disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setWidgetVisible(widget.id, false)}
                      aria-label={t('dash.hideWidget')}
                      className="p-1.5 rounded text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0">{renderWidgetBody(widget.id)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
