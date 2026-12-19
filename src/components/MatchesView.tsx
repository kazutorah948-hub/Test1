import { useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  X,
  Plus,
  Trash2,
  Calendar,
  ChevronRight,
  UserCheck,
  ArrowLeftRight,
  Bell,
  Copy,
  ShieldCheck,
  Pencil,
  UserPlus,
} from 'lucide-react';
import {
  PLAYER_ROLES,
  type MatchItem,
  type MatchType,
  type RosterPlayer,
  type RsvpStatus,
  type UserMode,
} from '../types';
import { formatRussianDate } from '../lib/storage';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';

const HERO_ARENA_IMAGE = '/src/assets/images/hero_match_arena_1797697694626.jpg';

interface MatchesViewProps {
  teamName: string;
  canManageMatches: boolean;
  matches: MatchItem[];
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
      return 'text-[#B4FF39]';
    case 'late':
      return 'text-[#F5B942]';
    case 'out':
      return 'text-[#FF4D4F]';
    default:
      return 'text-[#6C727D]';
  }
}

export function MatchesView({
  teamName,
  canManageMatches,
  matches,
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
  onDeleteMatch,
  onAddBenchPlayer,
  onRemoveBenchPlayer,
  onSwapPlayers,
  isAddModalOpen,
  onCloseAddModal,
  onOpenAddModal,
}: MatchesViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Add match modal state
  const [opponent, setOpponent] = useState('');
  const [dateISO, setDateISO] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [time, setTime] = useState('20:00');
  const [format, setFormat] = useState<MatchItem['format']>('BO3');
  const [type, setType] = useState<MatchType>('prac');
  const [mapLabel, setMapLabel] = useState('Mirage / Ancient');
  const [formError, setFormError] = useState('');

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

  const featuredMatch =
    matches.find((item) => item.id === selectedMatchId) ?? matches[0] ?? null;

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

  if (!featuredMatch) {
    return (
      <section className="py-12 text-center border border-[#292D34] bg-[#181A1E] rounded-[4px] px-6">
        <p className="font-display text-2xl font-semibold text-[#F5F6F7] mb-2">
          Нет запланированных игр
        </p>
        <p className="text-sm text-[#9AA0AA] mb-6">
          Добавьте ближайший прак или официальный матч для сбора состава.
        </p>
        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Добавить матч
        </button>
      </section>
    );
  }

  const readyCount = getCountByStatus(featuredMatch, mainRoster, 'ready');
  const lateCount = getCountByStatus(featuredMatch, mainRoster, 'late');
  const outCount = getCountByStatus(featuredMatch, mainRoster, 'out');
  const pendingCount = getCountByStatus(featuredMatch, mainRoster, 'pending');
  const myStatus: RsvpStatus = featuredMatch.responses[activePlayerId] ?? 'pending';

  // Reminder text for Telegram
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
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Role Switcher Strip: Игрок / Менеджер */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#181A1E] border border-[#292D34] rounded-[4px]"
          role="tablist"
          aria-label="Режим интерфейса"
        >
          <button
            type="button"
            role="tab"
            aria-selected={userMode === 'player'}
            onClick={() => onChangeUserMode('player')}
            className={`min-h-[38px] px-4 rounded-[3px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              userMode === 'player'
                ? 'bg-[#B4FF39] text-[#111214]'
                : 'text-[#9AA0AA] hover:text-[#F5F6F7]'
            }`}
          >
            Игрок
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={userMode === 'manager'}
            onClick={() => onChangeUserMode('manager')}
            className={`min-h-[38px] px-4 rounded-[3px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              userMode === 'manager'
                ? 'bg-[#B4FF39] text-[#111214]'
                : 'text-[#9AA0AA] hover:text-[#F5F6F7]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Менеджер
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[4px] border border-[#292D34] bg-[#181A1E] hover:border-[#3A404A] text-xs font-medium text-[#F5F6F7] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className="text-[#9AA0AA]">Ник:</span>
          <span className="font-semibold text-[#B4FF39]">{activePlayerDisplayName}</span>
          <Pencil className="w-3 h-3 text-[#6C727D]" />
        </button>
      </div>

      {/* Manager Panel Card (shown in manager mode) */}
      {userMode === 'manager' && (
        <section className="bg-[#181A1E] border border-[#B4FF39]/40 rounded-[4px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-[4px] bg-[#B4FF39] text-[#111214] flex items-center justify-center font-display text-xl font-bold shrink-0">
                M
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold text-[#F5F6F7] leading-tight truncate">
                  {managerName}
                </p>
                <p className="text-xs text-[#9AA0AA] mt-0.5">
                  Панель управления сбором · {teamName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setReminderCopied(false);
                setIsReminderOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              <Bell className="w-4 h-4 shrink-0" />
              Созвать на матч / Напомнить
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#292D34]">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#B4FF39] leading-none">
                {readyCount}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Готовы</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#F5B942] leading-none">
                {lateCount}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Опоздают</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#FF4D4F] leading-none">
                {outCount}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Не смогут</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#F5F6F7] leading-none">
                {pendingCount}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Без ответа</p>
            </div>
          </div>
        </section>
      )}

      {/* Desktop 2-column split: Featured match card + Roster readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Featured Upcoming Match Card */}
        <article className="lg:col-span-6 relative overflow-hidden bg-[#181A1E] border border-[#292D34] rounded-[4px] flex flex-col justify-between">
          {!heroImgFailed && (
            <img
              src={HERO_ARENA_IMAGE}
              alt="Тренировочная сцена команды"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-50 pointer-events-none"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#14161A] via-[#14161A]/88 to-[#14161A]/55 pointer-events-none"
          />

          <div className="relative z-10 p-5 sm:p-6 flex flex-col justify-between gap-7">
            {/* Top metadata */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#9AA0AA]">
                  <span className={featuredMatch.type === 'official' ? 'text-[#B4FF39]' : ''}>
                    {featuredMatch.type === 'official' ? 'Официалка' : 'Прак'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{featuredMatch.format}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRussianDate(featuredMatch.dateISO)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-[#F5F6F7]">{featuredMatch.time}</span>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F6F7] leading-[1.08] [text-wrap:balance]">
                  {teamName} vs {featuredMatch.opponent}
                </h1>

                <p className="text-sm text-[#9AA0AA]">{featuredMatch.mapLabel}</p>
              </div>

              {/* Readiness counter */}
              <div className="text-right shrink-0 pl-2">
                <div className="font-display text-4xl sm:text-5xl font-bold leading-none tabular-nums text-[#F5F6F7]">
                  <span className={readyCount === mainRoster.length ? 'text-[#B4FF39]' : ''}>
                    {readyCount}
                  </span>
                  <span className="text-[#6C727D] text-2xl sm:text-3xl">
                    /{mainRoster.length}
                  </span>
                </div>
                <p className="text-[11px] text-[#9AA0AA] mt-1 whitespace-nowrap">
                  {lateCount > 0 ? `готовы (+${lateCount} поздно)` : 'готовы'}
                </p>
              </div>
            </div>

            {/* 5-segment crisp roster readiness bar */}
            <div className="space-y-4">
              <div
                className="grid grid-cols-5 gap-1.5"
                role="meter"
                aria-label="Готовность основного состава"
                aria-valuemin={0}
                aria-valuemax={mainRoster.length}
                aria-valuenow={readyCount}
              >
                {mainRoster.map((player) => {
                  const status = featuredMatch.responses[player.id] ?? 'pending';
                  const barColor =
                    status === 'ready'
                      ? 'bg-[#B4FF39]'
                      : status === 'late'
                        ? 'bg-[#F5B942]'
                        : status === 'out'
                          ? 'bg-[#FF4D4F]'
                          : 'bg-[#2E333B]';
                  return (
                    <div
                      key={player.id}
                      title={`${player.nick}: ${RSVP_LABELS[status]}`}
                      className={`h-1.5 transition-colors duration-150 ${barColor}`}
                    />
                  );
                })}
              </div>

              {/* Quick RSVP controls + editable nick link */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9AA0AA]">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="inline-flex items-center gap-1.5 hover:text-[#F5F6F7] transition-colors cursor-pointer"
                  >
                    <span>
                      Ваш ответ ({activePlayerDisplayName}):{' '}
                      <span className={`font-semibold ${getStatusColorClass(myStatus)}`}>
                        {RSVP_LABELS[myStatus]}
                      </span>
                    </span>
                    <Pencil className="w-3 h-3 text-[#6C727D]" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'ready')}
                    className={`min-h-[50px] px-2 rounded-[4px] border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4FF39] ${
                      myStatus === 'ready'
                        ? 'bg-[#B4FF39] border-[#B4FF39] text-[#111214]'
                        : 'bg-[#1F2228] border-[#343942] text-[#F5F6F7] hover:border-[#B4FF39]/70'
                    }`}
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Готов</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'late')}
                    className={`min-h-[50px] px-2 rounded-[4px] border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B942] ${
                      myStatus === 'late'
                        ? 'bg-[#F5B942] border-[#F5B942] text-[#111214]'
                        : 'bg-[#1F2228] border-[#343942] text-[#F5F6F7] hover:border-[#F5B942]/70'
                    }`}
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Опоздаю</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'out')}
                    className={`min-h-[50px] px-2 rounded-[4px] border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D4F] ${
                      myStatus === 'out'
                        ? 'bg-[#FF4D4F] border-[#FF4D4F] text-[#111214]'
                        : 'bg-[#1F2228] border-[#343942] text-[#F5F6F7] hover:border-[#FF4D4F]/70'
                    }`}
                  >
                    <X className="w-4 h-4 shrink-0" />
                    <span>Не смогу</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* Roster attendance card split into Main (5) & Bench */}
        <section className="lg:col-span-6 bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-5">
          {/* Основной состав (5) */}
          <div>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#292D34]">
              <h2 className="font-display text-lg font-semibold text-[#F5F6F7] tracking-wide">
                Основной состав ({mainRoster.length})
              </h2>
              <span className="text-xs text-[#9AA0AA] whitespace-nowrap">
                Нажмите для смены статуса
              </span>
            </div>

            <ul className="divide-y divide-[#292D34]">
              {mainRoster.map((player) => {
                const status = featuredMatch.responses[player.id] ?? 'pending';
                const isMe = player.id === activePlayerId;
                const needsSub =
                  userMode === 'manager' && (status === 'out' || status === 'late');

                return (
                  <li key={player.id} className="py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onCyclePlayerRsvp(featuredMatch.id, player.id)}
                        className="flex-1 min-h-[46px] flex items-center justify-between gap-3 text-left hover:bg-[#1F2228] -mx-2 px-2 rounded-[4px] transition-colors duration-150 cursor-pointer min-w-0"
                      >
                        <div className="min-w-0 flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-[#F5F6F7] truncate">
                            {player.nick}
                          </span>
                          <span className="text-xs text-[#6C727D] shrink-0">
                            {player.role}
                            {isMe ? ' · Вы' : ''}
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap ${getStatusColorClass(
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
                        <button
                          type="button"
                          onClick={() => setSubTargetPlayer(player)}
                          disabled={benchRoster.length === 0}
                          className="min-h-[38px] px-2.5 rounded-[4px] border border-[#B4FF39]/60 bg-[#1B2214] hover:bg-[#B4FF39] hover:text-[#111214] text-[#B4FF39] text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                          <span>Сделать замену</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Запасные (Bench) */}
          <div>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#292D34]">
              <h2 className="font-display text-lg font-semibold text-[#F5F6F7] tracking-wide">
                Запасные ({benchRoster.length})
              </h2>
              <button
                type="button"
                onClick={() => setIsBenchModalOpen(true)}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[4px] bg-[#1F2228] hover:bg-[#292D34] border border-[#343942] text-xs font-semibold text-[#F5F6F7] transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#B4FF39]" />
                Добавить
              </button>
            </div>

            {benchRoster.length === 0 ? (
              <p className="py-4 text-xs text-[#6C727D]">
                На скамейке пока нет игроков. Добавьте запасного для замен на праки.
              </p>
            ) : (
              <ul className="divide-y divide-[#292D34]">
                {benchRoster.map((player) => {
                  const status = featuredMatch.responses[player.id] ?? 'pending';
                  const isMe = player.id === activePlayerId;

                  return (
                    <li key={player.id} className="py-1 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onCyclePlayerRsvp(featuredMatch.id, player.id)}
                        className="flex-1 min-h-[44px] flex items-center justify-between gap-3 text-left hover:bg-[#1F2228] -mx-2 px-2 rounded-[4px] transition-colors cursor-pointer min-w-0"
                      >
                        <div className="min-w-0 flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-[#D6D9DF] truncate">
                            {player.nick}
                          </span>
                          <span className="text-xs text-[#6C727D] shrink-0">
                            {player.role}
                            {isMe ? ' · Вы' : ''}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap ${getStatusColorClass(
                            status
                          )}`}
                        >
                          {status === 'ready' && <UserCheck className="w-3.5 h-3.5" />}
                          {status === 'late' && <Clock className="w-3.5 h-3.5" />}
                          {status === 'out' && <X className="w-3.5 h-3.5" />}
                          <span>{RSVP_LABELS[status]}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveBenchPlayer(player.id)}
                        aria-label={`Удалить запасного ${player.nick}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#6C727D] hover:text-[#FF4D4F] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Upcoming Matches Schedule */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4 border-b border-[#292D34] pb-3">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#F5F6F7]">
              Ближайшие игры
            </h2>
            <span className="text-xs text-[#9AA0AA] font-mono-tabular">
              {matches.length}
            </span>
          </div>

          {canManageMatches && (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="lg:hidden inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-[4px] bg-[#1F2228] hover:bg-[#292D34] border border-[#343942] text-xs font-semibold text-[#F5F6F7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#B4FF39]" />
              Добавить матч
            </button>
          )}
        </div>

        <ul className="divide-y divide-[#292D34]">
          {matches.map((match) => {
            const isSelected = match.id === featuredMatch.id;
            const ready = getCountByStatus(match, mainRoster, 'ready');
            const playerStatus = match.responses[activePlayerId] ?? 'pending';

            return (
              <li
                key={match.id}
                className={`transition-colors duration-150 ${
                  isSelected ? 'bg-[#181A1E]' : 'hover:bg-[#16181C]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 px-3 sm:px-4">
                  <button
                    type="button"
                    onClick={() => onSelectMatch(match.id)}
                    className="flex-1 min-h-[68px] py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer min-w-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <span
                        className={`text-base font-semibold truncate block ${
                          isSelected ? 'text-[#B4FF39]' : 'text-[#F5F6F7]'
                        }`}
                      >
                        {match.opponent}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9AA0AA]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#6C727D]" />
                          {formatRussianDate(match.dateISO)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{match.time}</span>
                        <span aria-hidden="true">·</span>
                        <span>{match.type === 'official' ? 'Официалка' : 'Прак'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{match.format}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="font-mono-tabular text-sm font-semibold text-[#F5F6F7]">
                          {ready}/{mainRoster.length}
                        </div>
                        <div className={`text-[11px] font-medium ${getStatusColorClass(playerStatus)}`}>
                          {RSVP_LABELS[playerStatus]}
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 hidden sm:block ${
                          isSelected ? 'text-[#B4FF39]' : 'text-[#6C727D]'
                        }`}
                      />
                    </div>
                  </button>

                  {matches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteMatch(match.id)}
                      aria-label={`Удалить матч против ${match.opponent}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#6C727D] hover:text-[#FF4D4F] transition-colors cursor-pointer shrink-0 rounded-[4px]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Substitution Picker Modal */}
      {subTargetPlayer && (
        <ModalSheet
          title="Замена игрока"
          titleId="sub-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setSubTargetPlayer(null)}
        >
          <p className="text-xs text-[#9AA0AA] mb-4">
            Вместо{' '}
            <strong className="text-[#F5F6F7]">{subTargetPlayer.nick}</strong> (
            {RSVP_LABELS[featuredMatch.responses[subTargetPlayer.id] ?? 'pending']}) выберите
            игрока со скамейки:
          </p>

          <ul className="divide-y divide-[#292D34] border-t border-b border-[#292D34]">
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
                    className="w-full min-h-[54px] flex items-center justify-between gap-3 py-2.5 text-left hover:bg-[#1F2228] px-2 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#F5F6F7]">
                        {benchPlayer.nick}
                      </p>
                      <p className="text-xs text-[#6C727D]">{benchPlayer.role}</p>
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

      {/* Add Bench Player Full-Screen Form */}
      {isBenchModalOpen && (
        <ModalSheet
          title="Новый запасной"
          titleId="bench-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsBenchModalOpen(false)}
        >
          <form onSubmit={handleCreateBenchPlayer} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bench-nick" className="text-xs font-medium text-[#9AA0AA] block">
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
                placeholder="Например: kross"
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
              {benchError && <p className="text-xs text-[#FF4D4F]">{benchError}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bench-role" className="text-xs font-medium text-[#9AA0AA] block">
                Роль
              </label>
              <select
                id="bench-role"
                value={benchRole}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBenchRole(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              >
                {PLAYER_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setIsBenchModalOpen(false)}
                className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] cursor-pointer"
              >
                Добавить
              </button>
            </div>
          </form>
        </ModalSheet>
      )}

      {/* Reminder Modal for Telegram */}
      {isReminderOpen && (
        <ModalSheet
          title="Напоминание в чат"
          titleId="reminder-modal-title"
          onClose={() => setIsReminderOpen(false)}
        >
          <div className="space-y-4">
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] rounded-[4px] p-4 text-[#F5F6F7]">
              {reminderText}
            </pre>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setIsReminderOpen(false)}
                className="min-h-[48px] px-4 rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] cursor-pointer"
              >
                Закрыть
              </button>
              <button
                type="button"
                onClick={handleCopyReminder}
                className="flex-1 min-h-[48px] px-4 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {reminderCopied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Текст скопирован</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Скопировать текст для Telegram</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </ModalSheet>
      )}

      {/* Add Match Full-Screen Form */}
      {isAddModalOpen && (
        <ModalSheet
          title="Новый матч"
          titleId="add-match-title"
          onClose={onCloseAddModal}
        >
          <form onSubmit={handleCreateMatch} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="match-opponent" className="text-xs font-medium text-[#9AA0AA] block">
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
                placeholder="Введите название команды соперника"
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
              {formError && <p className="text-xs text-[#FF4D4F]">{formError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-date" className="text-xs font-medium text-[#9AA0AA] block">
                  Дата
                </label>
                <input
                  id="match-date"
                  type="date"
                  value={dateISO}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none font-mono-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="match-time" className="text-xs font-medium text-[#9AA0AA] block">
                  Время
                </label>
                <input
                  id="match-time"
                  type="time"
                  value={time}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-type" className="text-xs font-medium text-[#9AA0AA] block">
                  Тип
                </label>
                <select
                  id="match-type"
                  value={type}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setType(e.target.value as MatchType)}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
                >
                  <option value="prac">Прак</option>
                  <option value="official">Официалка</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="match-format" className="text-xs font-medium text-[#9AA0AA] block">
                  Формат
                </label>
                <select
                  id="match-format"
                  value={format}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setFormat(e.target.value as MatchItem['format'])}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
                >
                  <option value="BO1">BO1</option>
                  <option value="BO3">BO3</option>
                  <option value="2 карты">2 карты</option>
                  <option value="3 карты">3 карты</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-maps" className="text-xs font-medium text-[#9AA0AA] block">
                Карты / турнир
              </label>
              <input
                id="match-maps"
                type="text"
                value={mapLabel}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapLabel(e.target.value)}
                placeholder="Например: Mirage / Ancient"
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
            </div>

            <div className="pt-3 flex gap-2">
              <button
                type="button"
                onClick={onCloseAddModal}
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
