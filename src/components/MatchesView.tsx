import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  X,
  Plus,
  Trash2,
  Calendar,
  UserCheck,
  ArrowLeftRight,
  Bell,
  Copy,
  ShieldCheck,
  Pencil,
  UserPlus,
  Trophy,
  CalendarDays,
} from 'lucide-react';
import {
  PLAYER_ROLES,
  type CS2MapId,
  type MapEntry,
  type MatchFormat,
  type MatchItem,
  type MatchResult,
  type MatchStatus,
  type MatchType,
  type PlayedMapResult,
  type RosterPlayer,
  type RsvpStatus,
  type UserMode,
} from '../types';
import { formatRussianDate } from '../lib/storage';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { TeamLogo } from './TeamLogo';
import { Button, PlayerAvatar, SurfaceCard } from './ui';

const HERO_ARENA_IMAGE = '/src/assets/images/hero_match_arena_1797697694626.jpg';

interface MatchesViewProps {
  teamName: string;
  teamTag: string;
  teamLogoUrl: string | null;
  canManageMatches: boolean;
  matches: MatchItem[];
  maps: MapEntry[];
  selectedMatchId: string;
  onSelectMatch: (matchId: string) => void;
  mainRoster: RosterPlayer[];
  benchRoster: RosterPlayer[];
  activePlayerId: string;
  activePlayerDisplayName: string;
  userMode: UserMode;
  onChangeUserMode: (mode: UserMode) => void;
  managerName: string;
  onOpenProfile: () => void;
  onSetPlayerRsvp: (matchId: string, playerId: string, status: RsvpStatus) => void;
  onCyclePlayerRsvp: (matchId: string, playerId: string) => void;
  onAddMatch: (match: Omit<MatchItem, 'id' | 'responses'>) => void;
  onUpdateMatch: (
    matchId: string,
    data: Partial<Omit<MatchItem, 'id' | 'responses'>>
  ) => void;
  onDeleteMatch: (matchId: string) => void;
  onAddBenchPlayer: (nick: string, role: string) => void;
  onRemoveBenchPlayer: (playerId: string) => void;
  onSwapPlayers: (mainPlayerId: string, benchPlayerId: string) => void;
  isAddModalOpen: boolean;
  onCloseAddModal: () => void;
  onOpenAddModal: () => void;
}

const RSVP_LABELS: Record<RsvpStatus, string> = {
  ready: 'Готов',
  late: 'Опоздаю',
  out: 'Не смогу',
  pending: 'Ожидается',
};

function getCountByStatus(
  match: MatchItem,
  roster: RosterPlayer[],
  status: RsvpStatus
): number {
  return roster.filter((player) => (match.responses[player.id] ?? 'pending') === status)
    .length;
}

function getStatusColorClass(status: RsvpStatus): string {
  switch (status) {
    case 'ready':
      return 'text-[#4ADE80]';
    case 'late':
      return 'text-[#FCD34D]';
    case 'out':
      return 'text-[#FCA5A5]';
    default:
      return 'text-[#6B7482]';
  }
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function MatchesView({
  teamName,
  teamTag,
  teamLogoUrl,
  canManageMatches,
  matches,
  maps,
  selectedMatchId,
  onSelectMatch,
  mainRoster,
  benchRoster,
  activePlayerId,
  activePlayerDisplayName,
  userMode,
  onChangeUserMode,
  managerName,
  onOpenProfile,
  onSetPlayerRsvp,
  onCyclePlayerRsvp,
  onAddMatch,
  onUpdateMatch,
  onDeleteMatch,
  onAddBenchPlayer,
  onRemoveBenchPlayer,
  onSwapPlayers,
  isAddModalOpen,
  onCloseAddModal,
  onOpenAddModal,
}: MatchesViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MatchType>('all');
  const [dateFilter, setDateFilter] = useState<string | null>(null);

  // Add match modal state
  const [opponent, setOpponent] = useState('');
  const [dateISO, setDateISO] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toISODate(d);
  });
  const [time, setTime] = useState('20:00');
  const [format, setFormat] = useState<MatchFormat>('BO3');
  const [type, setType] = useState<MatchType>('prac');
  const [mapLabel, setMapLabel] = useState('Mirage / Ancient');
  const [formError, setFormError] = useState('');

  // Result modal state
  const [resultTarget, setResultTarget] = useState<MatchItem | null>(null);
  const [resStatus, setResStatus] = useState<MatchStatus>('completed');
  const [resOurScore, setResOurScore] = useState('1');
  const [resOppScore, setResOppScore] = useState('0');
  const [resOutcome, setResOutcome] = useState<MatchResult>('win');
  const [resMaps, setResMaps] = useState<PlayedMapResult[]>([]);

  // Add bench player modal state
  const [isBenchModalOpen, setIsBenchModalOpen] = useState(false);
  const [benchNick, setBenchNick] = useState('');
  const [benchRole, setBenchRole] = useState<string>(PLAYER_ROLES[5]);
  const [benchError, setBenchError] = useState('');

  // Substitution picker state
  const [subTargetPlayer, setSubTargetPlayer] = useState<RosterPlayer | null>(null);

  // Reminder modal state
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [reminderCopied, setReminderCopied] = useState(false);

  // Calendar strip (14 days starting 3 days ago)
  const calendarDays = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const items: { iso: string; weekday: string; day: number; isToday: boolean }[] = [];
    for (let offset = -3; offset <= 10; offset++) {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      items.push({
        iso: toISODate(d),
        weekday: d.toLocaleDateString('ru-RU', { weekday: 'short' }).replace('.', ''),
        day: d.getDate(),
        isToday: offset === 0,
      });
    }
    return items;
  }, []);

  const matchesByDate = useMemo(() => {
    const map: Record<string, MatchItem[]> = {};
    for (const m of matches) {
      if (!map[m.dateISO]) map[m.dateISO] = [];
      map[m.dateISO].push(m);
    }
    return map;
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const st = m.status ?? 'upcoming';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (dateFilter && m.dateISO !== dateFilter) return false;
      return true;
    });
  }, [matches, statusFilter, typeFilter, dateFilter]);

  const groupedMatches = useMemo(() => {
    const groups: { dateISO: string; items: MatchItem[] }[] = [];
    const sorted = [...filteredMatches].sort((a, b) => {
      const da = `${a.dateISO}T${a.time || '00:00'}`;
      const db = `${b.dateISO}T${b.time || '00:00'}`;
      return da.localeCompare(db);
    });
    for (const m of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.dateISO === m.dateISO) {
        last.items.push(m);
      } else {
        groups.push({ dateISO: m.dateISO, items: [m] });
      }
    }
    return groups;
  }, [filteredMatches]);

  const featuredMatch =
    matches.find((item) => item.id === selectedMatchId) ??
    filteredMatches[0] ??
    matches[0] ??
    null;

  const openResultModal = (match: MatchItem) => {
    setResultTarget(match);
    setResStatus(match.status ?? 'completed');
    setResOurScore(match.ourScore != null ? String(match.ourScore) : '');
    setResOppScore(match.opponentScore != null ? String(match.opponentScore) : '');
    setResOutcome(match.result ?? 'win');
    setResMaps(
      match.playedMaps && match.playedMaps.length > 0
        ? match.playedMaps.map((pm) => ({ ...pm }))
        : []
    );
  };

  const handleSaveResult = (e: FormEvent) => {
    e.preventDefault();
    if (!resultTarget) return;
    const ourScoreVal =
      resOurScore.trim() === '' ? null : Math.max(0, Math.min(99, Number(resOurScore) || 0));
    const oppScoreVal =
      resOppScore.trim() === '' ? null : Math.max(0, Math.min(99, Number(resOppScore) || 0));
    const derivedOutcome: MatchResult | null =
      resStatus === 'upcoming'
        ? null
        : resOutcome ||
          (ourScoreVal != null && oppScoreVal != null
            ? ourScoreVal > oppScoreVal
              ? 'win'
              : ourScoreVal < oppScoreVal
                ? 'loss'
                : 'draw'
            : null);

    onUpdateMatch(resultTarget.id, {
      status: resStatus,
      ourScore: resStatus === 'upcoming' ? null : ourScoreVal,
      opponentScore: resStatus === 'upcoming' ? null : oppScoreVal,
      result: derivedOutcome,
      playedMaps: resStatus === 'upcoming' ? [] : resMaps,
    });
    setResultTarget(null);
  };

  const handleCreateMatch = (e: FormEvent) => {
    e.preventDefault();
    const cleanOpponent = opponent.trim();
    if (!cleanOpponent) {
      setFormError('Укажите название соперника');
      return;
    }
    onAddMatch({
      opponent: cleanOpponent,
      dateISO,
      time: time || '20:00',
      format,
      type,
      mapLabel: mapLabel.trim() || 'Уточняется',
    });
    setOpponent('');
    setMapLabel('Mirage / Ancient');
    setFormError('');
    onCloseAddModal();
  };

  const handleCreateBenchPlayer = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = benchNick.trim();
    if (!cleaned) {
      setBenchError('Введите ник запасного игрока');
      return;
    }
    onAddBenchPlayer(cleaned, benchRole);
    setBenchNick('');
    setBenchRole(PLAYER_ROLES[5]);
    setBenchError('');
    setIsBenchModalOpen(false);
  };

  const upcomingCount = matches.filter((m) => (m.status ?? 'upcoming') !== 'completed').length;
  const completedCount = matches.filter((m) => m.status === 'completed').length;

  const mapNameById = Object.fromEntries(maps.map((m) => [m.id, m.name])) as Record<
    CS2MapId,
    string
  >;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-none">
            Матчи
          </h1>
          <p className="text-xs sm:text-sm text-[#A6B0BF]">
            Предстоящих:{' '}
            <strong className="font-mono-tabular text-[#F4F6F9]">{upcomingCount}</strong>
            <span aria-hidden="true" className="mx-2 text-[#6B7482]">
              ·
            </span>
            Завершённых:{' '}
            <strong className="font-mono-tabular text-[#F4F6F9]">{completedCount}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08]"
            role="tablist"
            aria-label="Режим интерфейса"
          >
            <button
              type="button"
              role="tab"
              aria-selected={userMode === 'player'}
              onClick={() => onChangeUserMode('player')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                userMode === 'player'
                  ? 'brand-bg'
                  : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
              }`}
            >
              Игрок
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={userMode === 'manager'}
              onClick={() => onChangeUserMode('manager')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                userMode === 'manager'
                  ? 'brand-bg'
                  : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Менеджер
            </button>
          </div>

          {canManageMatches && (
            <Button variant="primary" size="md" onClick={onOpenAddModal}>
              <Plus className="w-4 h-4" />
              Добавить матч
            </Button>
          )}
        </div>
      </div>

      {/* Empty state if no matches at all */}
      {!featuredMatch ? (
        <SurfaceCard className="rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#171A21] border border-white/10 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5 brand-text" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                Нет запланированных матчей
              </h2>
              <p className="text-sm text-[#A6B0BF]">
                Добавьте ближайший прак или официальную игру для сбора состава и учёта результатов.
              </p>
            </div>
          </div>
          {canManageMatches && (
            <Button variant="primary" size="md" onClick={onOpenAddModal}>
              <Plus className="w-4 h-4" />
              Добавить матч
            </Button>
          )}
        </SurfaceCard>
      ) : (
        <>
          {/* Compact Interactive Calendar Strip */}
          <SurfaceCard className="rounded-2xl p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-medium text-[#A6B0BF] inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 brand-text" />
                Календарь игр
              </span>
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter(null)}
                  className="text-xs font-medium brand-text hover:underline cursor-pointer"
                >
                  Сбросить дату
                </button>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {calendarDays.map((item) => {
                const dayMatches = matchesByDate[item.iso] ?? [];
                const hasMatch = dayMatches.length > 0;
                const active = dateFilter === item.iso;
                const hasWin = dayMatches.some((m) => m.result === 'win');
                const hasLoss = dayMatches.some((m) => m.result === 'loss');
                const dotClass = hasWin
                  ? 'bg-[#22C55E]'
                  : hasLoss
                    ? 'bg-[#EF4444]'
                    : 'brand-bg';
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() =>
                      setDateFilter((prev) => (prev === item.iso ? null : item.iso))
                    }
                    className={`min-w-[46px] h-14 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all shrink-0 cursor-pointer ${
                      active
                        ? 'brand-soft-bg brand-border text-[#F4F6F9]'
                        : item.isToday
                          ? 'bg-[#1E222B] border-white/20 text-[#F4F6F9]'
                          : hasMatch
                            ? 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-white/25'
                            : 'bg-transparent border-transparent text-[#6B7482] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="text-[10px] uppercase leading-none">{item.weekday}</span>
                    <span className="font-mono-tabular text-sm font-semibold leading-none">
                      {item.day}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${hasMatch ? dotClass : 'opacity-0'}`}
                    />
                  </button>
                );
              })}
            </div>
          </SurfaceCard>

          {/* Featured Match Details + Roster Check-in */}
          {(() => {
            const readyCount = getCountByStatus(featuredMatch, mainRoster, 'ready');
            const lateCount = getCountByStatus(featuredMatch, mainRoster, 'late');
            const outCount = getCountByStatus(featuredMatch, mainRoster, 'out');
            const pendingCount = getCountByStatus(featuredMatch, mainRoster, 'pending');
            const myStatus: RsvpStatus = featuredMatch.responses[activePlayerId] ?? 'pending';
            const isCompleted = featuredMatch.status === 'completed';

            const allPending = [...mainRoster, ...benchRoster].filter(
              (p) => (featuredMatch.responses[p.id] ?? 'pending') === 'pending'
            );
            const lateOrOutMain = mainRoster.filter((p) => {
              const s = featuredMatch.responses[p.id] ?? 'pending';
              return s === 'late' || s === 'out';
            });

            const reminderLines: string[] = [
              `${teamName} | ${featuredMatch.type === 'official' ? 'Официальный матч' : 'Прак'} vs ${featuredMatch.opponent}`,
              `${formatRussianDate(featuredMatch.dateISO)}, ${featuredMatch.time} (${featuredMatch.format}) · ${featuredMatch.mapLabel}`,
              `Сбор основы: ${readyCount}/${mainRoster.length} готовы`,
              '',
            ];
            if (allPending.length > 0) {
              reminderLines.push(
                `Ждём ответ от: ${allPending.map((p) => `@${p.nick}`).join(' ')}`
              );
            } else {
              reminderLines.push('Весь состав уже отметился по готовности.');
            }
            if (lateOrOutMain.length > 0) {
              reminderLines.push(
                `Нужен контроль: ${lateOrOutMain
                  .map((p) => `@${p.nick} (${RSVP_LABELS[featuredMatch.responses[p.id]]})`)
                  .join(', ')}`
              );
            }
            reminderLines.push('', `Отметьтесь в мини-приложении ${teamName}.`);
            const reminderText = reminderLines.join('\n');

            const handleCopyReminder = async () => {
              try {
                await navigator.clipboard.writeText(reminderText);
                setReminderCopied(true);
                window.setTimeout(() => setReminderCopied(false), 2000);
              } catch {
                // Ignore clipboard errors
              }
            };

            return (
              <>
                {userMode === 'manager' && (
                  <SurfaceCard className="rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 brand-border">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#F4F6F9]">
                        Панель менеджера · {managerName}
                      </p>
                      <p className="text-xs text-[#A6B0BF] flex flex-wrap gap-x-3 gap-y-0.5 font-mono-tabular">
                        <span className="text-[#4ADE80]">Готовы: {readyCount}</span>
                        <span className="text-[#FCD34D]">Опоздают: {lateCount}</span>
                        <span className="text-[#FCA5A5]">Не смогут: {outCount}</span>
                        <span>Ждём: {pendingCount}</span>
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => {
                        setReminderCopied(false);
                        setIsReminderOpen(true);
                      }}
                    >
                      <Bell className="w-4 h-4" />
                      Напомнить в Telegram
                    </Button>
                  </SurfaceCard>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Broadcast Match Detail Card */}
                  <article className="lg:col-span-6 relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318] shadow-[0_14px_40px_rgba(0,0,0,0.42)] stagger-item">
                    {!heroImgFailed && (
                      <img
                        src={HERO_ARENA_IMAGE}
                        alt="Игровая сцена"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(10,11,14,0.68) 0%, rgba(17,19,24,0.92) 55%, rgba(17,19,24,0.99) 100%)',
                      }}
                    />

                    <div className="relative z-10 p-5 sm:p-6 space-y-6">
                      {/* Meta row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A6B0BF]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className={featuredMatch.type === 'official' ? 'brand-text font-medium' : ''}>
                            {featuredMatch.type === 'official' ? 'Официалка' : 'Прак'}
                          </span>
                          <span aria-hidden="true" className="text-[#6B7482]">·</span>
                          <span className="font-mono-tabular">{featuredMatch.format}</span>
                          <span aria-hidden="true" className="text-[#6B7482]">·</span>
                          <span>{formatRussianDate(featuredMatch.dateISO)}, {featuredMatch.time}</span>
                        </div>
                        {isCompleted && featuredMatch.result && (
                          <span
                            className={`text-xs font-semibold ${
                              featuredMatch.result === 'win'
                                ? 'text-[#4ADE80]'
                                : featuredMatch.result === 'loss'
                                  ? 'text-[#FCA5A5]'
                                  : 'text-[#A6B0BF]'
                            }`}
                          >
                            {featuredMatch.result === 'win'
                              ? 'Победа'
                              : featuredMatch.result === 'loss'
                                ? 'Поражение'
                                : 'Ничья'}
                          </span>
                        )}
                      </div>

                      {/* Teams matchup / Score */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-col items-center gap-2 min-w-0 flex-1 text-center">
                          <TeamLogo
                            name={teamName}
                            tag={teamTag}
                            logoUrl={teamLogoUrl}
                            sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                            textClass="text-lg"
                            roundedClass="rounded-2xl"
                          />
                          <span className="font-display text-lg font-bold text-[#F4F6F9] truncate max-w-full">
                            {teamName}
                          </span>
                        </div>

                        <div className="text-center shrink-0 px-2">
                          {isCompleted &&
                          featuredMatch.ourScore != null &&
                          featuredMatch.opponentScore != null ? (
                            <p className="font-display text-4xl sm:text-5xl font-bold font-mono-tabular leading-none text-[#F4F6F9]">
                              <span
                                className={
                                  featuredMatch.result === 'win' ? 'text-[#4ADE80]' : ''
                                }
                              >
                                {featuredMatch.ourScore}
                              </span>
                              <span className="text-[#6B7482] mx-1">:</span>
                              <span
                                className={
                                  featuredMatch.result === 'loss' ? 'text-[#FCA5A5]' : ''
                                }
                              >
                                {featuredMatch.opponentScore}
                              </span>
                            </p>
                          ) : (
                            <span className="font-display text-xl font-bold tracking-widest text-[#6B7482]">
                              VS
                            </span>
                          )}
                          <p className="text-[11px] text-[#A6B0BF] mt-1 max-w-[130px] truncate">
                            {featuredMatch.mapLabel}
                          </p>
                        </div>

                        <div className="flex flex-col items-center gap-2 min-w-0 flex-1 text-center">
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#1E222B] border border-white/10 flex items-center justify-center font-display text-lg font-bold text-[#A6B0BF]">
                            {featuredMatch.opponent.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-display text-lg font-bold text-[#F4F6F9] truncate max-w-full">
                            {featuredMatch.opponent}
                          </span>
                        </div>
                      </div>

                      {/* Played Maps summary if completed */}
                      {featuredMatch.playedMaps && featuredMatch.playedMaps.length > 0 && (
                        <div className="rounded-xl bg-[#0A0B0E]/60 border border-white/[0.08] p-3 space-y-1.5">
                          <p className="text-[11px] font-medium text-[#A6B0BF]">
                            Сыгранные карты
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {featuredMatch.playedMaps.map((pm, idx) => {
                              const win = pm.ourScore > pm.opponentScore;
                              const loss = pm.ourScore < pm.opponentScore;
                              return (
                                <div
                                  key={`${pm.mapId}-${idx}`}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#171A21] border border-white/[0.08] text-xs flex items-center gap-2"
                                >
                                  <span className="font-medium text-[#F4F6F9]">
                                    {mapNameById[pm.mapId] ?? pm.mapId}
                                  </span>
                                  <span
                                    className={`font-mono-tabular font-semibold ${
                                      win
                                        ? 'text-[#4ADE80]'
                                        : loss
                                          ? 'text-[#FCA5A5]'
                                          : 'text-[#A6B0BF]'
                                    }`}
                                  >
                                    {pm.ourScore}:{pm.opponentScore}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Readiness bar + Quick RSVP */}
                      {!isCompleted && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-[#A6B0BF]">
                            <span>
                              Готовность:{' '}
                              <strong className="font-mono-tabular text-[#F4F6F9]">
                                {readyCount}/{mainRoster.length}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={onOpenProfile}
                              className="inline-flex items-center gap-1 hover:text-[#F4F6F9] cursor-pointer"
                            >
                              <span>
                                Вы ({activePlayerDisplayName}):{' '}
                                <strong className={getStatusColorClass(myStatus)}>
                                  {RSVP_LABELS[myStatus]}
                                </strong>
                              </span>
                              <Pencil className="w-3 h-3 text-[#6B7482]" />
                            </button>
                          </div>

                          <div className="grid grid-cols-5 gap-1.5">
                            {Array.from({ length: Math.max(5, mainRoster.length) }).map((_, idx) => {
                              const player = mainRoster[idx];
                              const st = player
                                ? (featuredMatch.responses[player.id] ?? 'pending')
                                : null;
                              const barColor =
                                st === 'ready'
                                  ? 'bg-[#22C55E]'
                                  : st === 'late'
                                    ? 'bg-[#F59E0B]'
                                    : st === 'out'
                                      ? 'bg-[#EF4444]'
                                      : st === 'pending'
                                        ? 'bg-white/15'
                                        : 'bg-white/[0.06]';
                              return (
                                <div
                                  key={player?.id ?? `slot-${idx}`}
                                  className={`h-1.5 rounded-full transition-colors ${barColor}`}
                                />
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'ready')}
                              className={`min-h-[44px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'ready'
                                  ? 'bg-[#22C55E] border-[#22C55E] text-[#052E16]'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#22C55E]/50'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                              Готов
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'late')}
                              className={`min-h-[44px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'late'
                                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#111318]'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#F59E0B]/50'
                              }`}
                            >
                              <Clock className="w-4 h-4" />
                              Опоздаю
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'out')}
                              className={`min-h-[44px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'out'
                                  ? 'bg-[#EF4444] border-[#EF4444] text-white'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#EF4444]/50'
                              }`}
                            >
                              <X className="w-4 h-4" />
                              Нет
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Manager Result Action */}
                      {canManageMatches && (
                        <div className="pt-2 border-t border-white/[0.08] flex flex-wrap gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openResultModal(featuredMatch)}
                          >
                            <Trophy className="w-3.5 h-3.5 brand-text" />
                            {isCompleted ? 'Изменить результат' : 'Записать результат'}
                          </Button>
                          {matches.length > 1 && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => onDeleteMatch(featuredMatch.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Удалить
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>

                  {/* Roster Check-in Panel */}
                  <SurfaceCard delayMs={60} className="lg:col-span-6 rounded-2xl p-5 space-y-5">
                    {/* Основной состав */}
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                        <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">
                          Основной состав ({mainRoster.length})
                        </h2>
                        <span className="text-[11px] text-[#6B7482]">
                          Нажмите для смены статуса
                        </span>
                      </div>
                      <ul className="divide-y divide-white/[0.06]">
                        {mainRoster.map((player) => {
                          const status = featuredMatch.responses[player.id] ?? 'pending';
                          const isMe = player.id === activePlayerId;
                          const needsSub =
                            userMode === 'manager' && (status === 'out' || status === 'late');

                          return (
                            <li key={player.id} className="py-1.5 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onCyclePlayerRsvp(featuredMatch.id, player.id)}
                                className="flex-1 min-h-[46px] flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] -mx-2 px-2 rounded-xl transition-colors cursor-pointer min-w-0"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PlayerAvatar nick={player.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[#F4F6F9] truncate">
                                      {player.nick}
                                      {isMe && (
                                        <span className="text-[11px] brand-text font-medium ml-1.5">
                                          вы
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11px] text-[#A6B0BF] truncate">
                                      {player.role}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${getStatusColorClass(
                                    status
                                  )}`}
                                >
                                  {status === 'ready' && <UserCheck className="w-3.5 h-3.5" />}
                                  {status === 'late' && <Clock className="w-3.5 h-3.5" />}
                                  {status === 'out' && <X className="w-3.5 h-3.5" />}
                                  <span>{RSVP_LABELS[status]}</span>
                                </span>
                              </button>
                              {needsSub && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setSubTargetPlayer(player)}
                                  disabled={benchRoster.length === 0}
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5 brand-text" />
                                  Замена
                                </Button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* Запасные */}
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                        <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">
                          Запасные ({benchRoster.length})
                        </h2>
                        {canManageMatches && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setIsBenchModalOpen(true)}
                          >
                            <UserPlus className="w-3.5 h-3.5 brand-text" />
                            Добавить
                          </Button>
                        )}
                      </div>

                      {benchRoster.length === 0 ? (
                        <p className="py-3 text-xs text-[#6B7482]">
                          На скамейке пока нет игроков.
                        </p>
                      ) : (
                        <ul className="divide-y divide-white/[0.06]">
                          {benchRoster.map((player) => {
                            const status = featuredMatch.responses[player.id] ?? 'pending';
                            return (
                              <li key={player.id} className="py-1 flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onCyclePlayerRsvp(featuredMatch.id, player.id)}
                                  className="flex-1 min-h-[44px] flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] -mx-2 px-2 rounded-xl transition-colors cursor-pointer min-w-0"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <PlayerAvatar nick={player.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-[#F4F6F9] truncate">
                                        {player.nick}
                                      </p>
                                      <p className="text-[11px] text-[#6B7482] truncate">
                                        {player.role}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-xs font-semibold shrink-0 ${getStatusColorClass(status)}`}
                                  >
                                    {RSVP_LABELS[status]}
                                  </span>
                                </button>
                                {canManageMatches && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveBenchPlayer(player.id)}
                                    aria-label={`Удалить запасного ${player.nick}`}
                                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#6B7482] hover:text-[#FCA5A5] cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </SurfaceCard>
                </div>

                {/* Match Schedule Filters + Grouped Broadcast Cards */}
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div
                      className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] self-start overflow-x-auto max-w-full"
                      role="tablist"
                      aria-label="Статус матчей"
                    >
                      {(
                        [
                          { id: 'all', label: `Все (${matches.length})` },
                          { id: 'upcoming', label: `Предстоящие (${upcomingCount})` },
                          { id: 'completed', label: `Завершённые (${completedCount})` },
                        ] as const
                      ).map((tab) => {
                        const active = statusFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setStatusFilter(tab.id)}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              active ? 'brand-bg' : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <select
                      aria-label="Фильтр по типу матча"
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value as 'all' | MatchType)}
                      className="min-h-[40px] px-3 bg-[#111318] border border-white/[0.08] focus:border-[var(--brand-accent)] rounded-xl text-xs font-medium text-[#F4F6F9] outline-none sm:w-44 cursor-pointer"
                    >
                      <option value="all">Все типы</option>
                      <option value="prac">Праки</option>
                      <option value="official">Официальные</option>
                    </select>
                  </div>

                  {groupedMatches.length === 0 ? (
                    <SurfaceCard className="rounded-2xl p-6 text-center space-y-3">
                      <p className="text-sm text-[#A6B0BF]">
                        По выбранным фильтрам матчи не найдены.
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStatusFilter('all');
                          setTypeFilter('all');
                          setDateFilter(null);
                        }}
                      >
                        Сбросить фильтры
                      </Button>
                    </SurfaceCard>
                  ) : (
                    <div className="space-y-5">
                      {groupedMatches.map((group) => (
                        <div key={group.dateISO} className="space-y-2.5">
                          <h3 className="text-xs font-semibold text-[#A6B0BF] px-1">
                            {formatRussianDate(group.dateISO)}
                          </h3>
                          <div className="space-y-2.5">
                            {group.items.map((match) => {
                              const isSelected = match.id === featuredMatch.id;
                              const completed = match.status === 'completed';
                              const ready = getCountByStatus(match, mainRoster, 'ready');
                              return (
                                <button
                                  key={match.id}
                                  type="button"
                                  onClick={() => onSelectMatch(match.id)}
                                  className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer surface-card-interactive ${
                                    isSelected
                                      ? 'bg-[#171A21] brand-border'
                                      : 'bg-[#111318] border-white/[0.07]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex items-center gap-3 flex-1">
                                      <span className="font-mono-tabular text-xs font-semibold text-[#A6B0BF] w-11 shrink-0">
                                        {match.time}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm sm:text-base font-semibold text-[#F4F6F9] truncate">
                                          {teamTag} <span className="text-[#6B7482] font-normal">vs</span>{' '}
                                          {match.opponent}
                                        </p>
                                        <p className="text-[11px] text-[#A6B0BF] truncate mt-0.5">
                                          {match.type === 'official' ? 'Официалка' : 'Прак'} ·{' '}
                                          {match.format} · {match.mapLabel}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="text-right shrink-0">
                                      {completed &&
                                      match.ourScore != null &&
                                      match.opponentScore != null ? (
                                        <>
                                          <p className="font-mono-tabular text-base font-bold text-[#F4F6F9]">
                                            <span className={match.result === 'win' ? 'text-[#4ADE80]' : ''}>
                                              {match.ourScore}
                                            </span>
                                            <span className="text-[#6B7482] mx-0.5">:</span>
                                            <span className={match.result === 'loss' ? 'text-[#FCA5A5]' : ''}>
                                              {match.opponentScore}
                                            </span>
                                          </p>
                                          <p
                                            className={`text-[11px] font-medium ${
                                              match.result === 'win'
                                                ? 'text-[#4ADE80]'
                                                : match.result === 'loss'
                                                  ? 'text-[#FCA5A5]'
                                                  : 'text-[#A6B0BF]'
                                            }`}
                                          >
                                            {match.result === 'win'
                                              ? 'Победа'
                                              : match.result === 'loss'
                                                ? 'Поражение'
                                                : 'Ничья'}
                                          </p>
                                        </>
                                      ) : (
                                        <>
                                          <p className="font-mono-tabular text-sm font-semibold text-[#F4F6F9]">
                                            {ready}/{mainRoster.length}
                                          </p>
                                          <p className="text-[11px] text-[#6B7482]">готовы</p>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Reminder Modal */}
                {isReminderOpen && (
                  <ModalSheet
                    title="Напоминание в чат"
                    titleId="reminder-modal-title"
                    onClose={() => setIsReminderOpen(false)}
                  >
                    <div className="space-y-4">
                      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed bg-[#171A21] border border-white/10 rounded-xl p-4 text-[#F4F6F9]">
                        {reminderText}
                      </pre>
                      <div className="flex gap-2.5 pt-2">
                        <Button
                          variant="secondary"
                          size="lg"
                          onClick={() => setIsReminderOpen(false)}
                        >
                          Закрыть
                        </Button>
                        <Button
                          variant="primary"
                          size="lg"
                          onClick={handleCopyReminder}
                          className="flex-1"
                        >
                          {reminderCopied ? (
                            <>
                              <Check className="w-4 h-4" />
                              Скопировано
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Скопировать для Telegram
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </ModalSheet>
                )}
              </>
            );
          })()}
        </>
      )}

      {/* Substitution Picker Modal */}
      {subTargetPlayer && featuredMatch && (
        <ModalSheet
          title="Замена игрока"
          titleId="sub-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setSubTargetPlayer(null)}
        >
          <p className="text-xs text-[#A6B0BF] mb-4">
            Вместо <strong className="text-[#F4F6F9]">{subTargetPlayer.nick}</strong> выберите игрока со скамейки:
          </p>
          <ul className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {benchRoster.map((benchPlayer) => {
              const status = featuredMatch.responses[benchPlayer.id] ?? 'pending';
              return (
                <li key={benchPlayer.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSwapPlayers(subTargetPlayer.id, benchPlayer.id);
                      setSubTargetPlayer(null);
                    }}
                    className="w-full min-h-[54px] flex items-center justify-between gap-3 py-2.5 px-2 text-left hover:bg-white/[0.04] rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar nick={benchPlayer.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                      <div>
                        <p className="text-sm font-semibold text-[#F4F6F9]">{benchPlayer.nick}</p>
                        <p className="text-xs text-[#6B7482]">{benchPlayer.role}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold ${getStatusColorClass(status)}`}>
                      {RSVP_LABELS[status]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </ModalSheet>
      )}

      {/* Result Modal */}
      {resultTarget && (
        <ModalSheet
          title={`Результат vs ${resultTarget.opponent}`}
          titleId="result-modal-title"
          onClose={() => setResultTarget(null)}
        >
          <form onSubmit={handleSaveResult} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="res-status" className="text-xs font-medium text-[#A6B0BF] block">
                Статус матча
              </label>
              <select
                id="res-status"
                value={resStatus}
                onChange={(e) => setResStatus(e.target.value as MatchStatus)}
                className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
              >
                <option value="completed">Завершён</option>
                <option value="upcoming">Предстоящий</option>
              </select>
            </div>

            {resStatus === 'completed' && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="res-our" className="text-xs font-medium text-[#A6B0BF] block">
                      Наш счёт
                    </label>
                    <input
                      id="res-our"
                      type="number"
                      min={0}
                      max={99}
                      value={resOurScore}
                      onFocus={scrollFieldIntoView}
                      onChange={(e) => setResOurScore(e.target.value)}
                      className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="res-opp" className="text-xs font-medium text-[#A6B0BF] block">
                      Соперник
                    </label>
                    <input
                      id="res-opp"
                      type="number"
                      min={0}
                      max={99}
                      value={resOppScore}
                      onFocus={scrollFieldIntoView}
                      onChange={(e) => setResOppScore(e.target.value)}
                      className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="res-outcome" className="text-xs font-medium text-[#A6B0BF] block">
                      Исход
                    </label>
                    <select
                      id="res-outcome"
                      value={resOutcome}
                      onChange={(e) => setResOutcome(e.target.value as MatchResult)}
                      className="w-full min-h-[46px] px-2.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
                    >
                      <option value="win">Победа</option>
                      <option value="loss">Поражение</option>
                      <option value="draw">Ничья</option>
                    </select>
                  </div>
                </div>

                {/* Played maps editor */}
                <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#A6B0BF]">
                      Сыгранные карты (для статистики маппула)
                    </span>
                    {resMaps.length < 5 && (
                      <button
                        type="button"
                        onClick={() =>
                          setResMaps((prev) => [
                            ...prev,
                            { mapId: 'mirage', ourScore: 13, opponentScore: 10 },
                          ])
                        }
                        className="text-xs font-semibold brand-text cursor-pointer"
                      >
                        + Карта
                      </button>
                    )}
                  </div>
                  {resMaps.map((pm, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={pm.mapId}
                        onChange={(e) =>
                          setResMaps((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, mapId: e.target.value as CS2MapId } : item
                            )
                          )
                        }
                        className="flex-1 min-h-[42px] px-2.5 bg-[#171A21] border border-white/10 rounded-xl text-xs text-[#F4F6F9] outline-none"
                      >
                        {maps.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={pm.ourScore}
                        onChange={(e) =>
                          setResMaps((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, ourScore: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                        className="w-16 min-h-[42px] px-2 bg-[#171A21] border border-white/10 rounded-xl text-xs font-mono-tabular text-center text-[#F4F6F9] outline-none"
                      />
                      <span className="text-[#6B7482]">:</span>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={pm.opponentScore}
                        onChange={(e) =>
                          setResMaps((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, opponentScore: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                        className="w-16 min-h-[42px] px-2 bg-[#171A21] border border-white/10 rounded-xl text-xs font-mono-tabular text-center text-[#F4F6F9] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setResMaps((prev) => prev.filter((_, i) => i !== idx))}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#6B7482] hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setResultTarget(null)}
                className="flex-1"
              >
                Отмена
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                Сохранить
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}

      {/* Add Bench Player Modal */}
      {isBenchModalOpen && (
        <ModalSheet
          title="Новый запасной"
          titleId="bench-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsBenchModalOpen(false)}
        >
          <form onSubmit={handleCreateBenchPlayer} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bench-nick" className="text-xs font-medium text-[#A6B0BF] block">
                Никнейм
              </label>
              <input
                id="bench-nick"
                type="text"
                value={benchNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setBenchNick(e.target.value);
                  if (benchError) setBenchError('');
                }}
                placeholder="Ник игрока"
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
              {benchError && <p className="text-xs text-[#FCA5A5]">{benchError}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bench-role" className="text-xs font-medium text-[#A6B0BF] block">
                Игровая роль
              </label>
              <select
                id="bench-role"
                value={benchRole}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBenchRole(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
              >
                {PLAYER_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setIsBenchModalOpen(false)}
                className="flex-1"
              >
                Отмена
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                Добавить
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}

      {/* Add Match Modal */}
      {isAddModalOpen && (
        <ModalSheet
          title="Новый матч"
          titleId="add-match-title"
          onClose={onCloseAddModal}
        >
          <form onSubmit={handleCreateMatch} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="match-opponent" className="text-xs font-medium text-[#A6B0BF] block">
                Соперник
              </label>
              <input
                id="match-opponent"
                type="text"
                value={opponent}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setOpponent(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Название команды соперника"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
              {formError && <p className="text-xs text-[#FCA5A5]">{formError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-date" className="text-xs font-medium text-[#A6B0BF] block">
                  Дата
                </label>
                <input
                  id="match-date"
                  type="date"
                  value={dateISO}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="match-time" className="text-xs font-medium text-[#A6B0BF] block">
                  Время
                </label>
                <input
                  id="match-time"
                  type="time"
                  value={time}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-type" className="text-xs font-medium text-[#A6B0BF] block">
                  Тип
                </label>
                <select
                  id="match-type"
                  value={type}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setType(e.target.value as MatchType)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  <option value="prac">Прак</option>
                  <option value="official">Официалка</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="match-format" className="text-xs font-medium text-[#A6B0BF] block">
                  Формат
                </label>
                <select
                  id="match-format"
                  value={format}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setFormat(e.target.value as MatchFormat)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  <option value="BO1">BO1</option>
                  <option value="BO3">BO3</option>
                  <option value="BO5">BO5</option>
                  <option value="2 карты">2 карты</option>
                  <option value="3 карты">3 карты</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-maps" className="text-xs font-medium text-[#A6B0BF] block">
                Карты / турнир
              </label>
              <input
                id="match-maps"
                type="text"
                value={mapLabel}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapLabel(e.target.value)}
                placeholder="Например: Mirage / Ancient"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={onCloseAddModal}
                className="flex-1"
              >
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
