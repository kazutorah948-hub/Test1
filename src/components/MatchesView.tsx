import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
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
  ChevronLeft,
  ChevronRight,
  Upload,
  List,
  LayoutGrid,
  StickyNote,
  ExternalLink,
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
import { compressLogoFile } from '../lib/imageUpload';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { OpponentProfileModal } from './OpponentProfileModal';
import { TeamLogo } from './TeamLogo';
import { Button, PlayerAvatar, SurfaceCard } from './ui';

const HERO_ARENA_IMAGE = '/src/assets/images/hero_match_arena_1797697694626.jpg';

const ALL_EVENT_TYPES: MatchType[] = [
  'official',
  'tournament',
  'prac',
  'training',
  'demo_review',
  'meeting',
];

const EVENT_TYPE_DOT_CLASS: Record<MatchType, string> = {
  official: 'bg-[#F59E0B]',
  tournament: 'bg-[#EAB308]',
  prac: 'bg-[var(--brand-accent)]',
  training: 'bg-[#38BDF8]',
  demo_review: 'bg-[#A78BFA]',
  meeting: 'bg-[#94A3B8]',
};

const EVENT_TYPE_TEXT_CLASS: Record<MatchType, string> = {
  official: 'text-amber-600 dark:text-[#FCD34D]',
  tournament: 'text-amber-700 dark:text-[#FDE047]',
  prac: 'brand-text',
  training: 'text-sky-600 dark:text-[#7DD3FC]',
  demo_review: 'text-violet-600 dark:text-[#C4B5FD]',
  meeting: 'text-slate-600 dark:text-[#CBD5E1]',
};

const EVENT_TYPE_TEXT_ON_DARK: Record<MatchType, string> = {
  official: 'text-[#FCD34D]',
  tournament: 'text-[#FDE047]',
  prac: 'brand-text',
  training: 'text-[#7DD3FC]',
  demo_review: 'text-[#C4B5FD]',
  meeting: 'text-[#CBD5E1]',
};

type CalendarViewMode = 'week' | 'month' | 'list';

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

function isVersusEvent(type: MatchType): boolean {
  return type === 'prac' || type === 'official' || type === 'tournament';
}

function getCountByStatus(
  match: MatchItem,
  roster: RosterPlayer[],
  status: RsvpStatus
): number {
  return roster.filter((player) => (match.responses[player.id] ?? 'pending') === status)
    .length;
}

function getStatusColorClass(status: RsvpStatus, onDark = false): string {
  if (onDark) {
    switch (status) {
      case 'ready':
        return 'text-[#4ADE80]';
      case 'late':
        return 'text-[#FCD34D]';
      case 'out':
        return 'text-[#FCA5A5]';
      default:
        return 'text-[#838FA3]';
    }
  }
  switch (status) {
    case 'ready':
      return 'text-emerald-600 dark:text-[#4ADE80]';
    case 'late':
      return 'text-amber-600 dark:text-[#FCD34D]';
    case 'out':
      return 'text-red-600 dark:text-[#FCA5A5]';
    default:
      return 'text-ink-subtle';
  }
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getStartOfWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function getEventDotClass(match: MatchItem): string {
  if (match.status === 'completed') {
    if (match.result === 'win') return 'bg-[#22C55E]';
    if (match.result === 'loss') return 'bg-[#EF4444]';
    return 'bg-[#94A3B8]';
  }
  return EVENT_TYPE_DOT_CLASS[match.type] ?? 'bg-[var(--brand-accent)]';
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
  const { t, lang, locale } = usePreferences();
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const matchTypeLabel = (mt: MatchType): string => {
    switch (mt) {
      case 'official':
        return t('matchType.official');
      case 'tournament':
        return lang === 'en' ? 'Tournament' : lang === 'de' ? 'Turnier' : lang === 'uk' ? 'Турнір' : 'Турнир';
      case 'training':
        return lang === 'en' ? 'Training' : lang === 'de' ? 'Training' : lang === 'uk' ? 'Тренування' : 'Тренировка';
      case 'demo_review':
        return t('matchType.demo_review');
      case 'meeting':
        return lang === 'en' ? 'Meeting' : lang === 'de' ? 'Meeting' : lang === 'uk' ? 'Збори' : 'Собрание';
      default:
        return t('matchType.pracc');
    }
  };

  const rsvpLabels: Record<RsvpStatus, string> = useMemo(
    () => ({
      ready: t('rsvp.ready'),
      late: t('rsvp.maybe'),
      out: t('rsvp.absent'),
      pending: t('rsvp.pending'),
    }),
    [t]
  );

  const copy = useMemo(() => {
    if (lang === 'en') {
      return {
        freeDay: 'Free',
        resetDate: 'Reset date',
        managerPanel: 'Manager panel',
        remindTelegram: 'Remind in Telegram',
        tapToCycle: 'Tap to toggle',
        bench: 'Bench',
        noBench: 'No bench players yet.',
        subBtn: 'Sub',
        subTitle: 'Substitute player',
        subPrompt: 'Select a bench player to replace',
        newBench: 'New bench player',
        editResult: 'Edit result / notes',
        noteStatus: 'Note / status',
        playedMaps: 'Played maps',
        playedMapsHint: 'Played maps (for map pool analytics)',
        addMap: '+ Map',
        eventNote: 'Event note',
        eventNotePlaceholder: 'Summary, server/stream link, training focus...',
        opponentLogo: 'Opponent logo',
        upload: 'Upload',
        remove: 'Remove',
        mapsOrEvent: 'Maps / tournament',
        mapOrTopic: 'Map / topic',
        statusLabel: 'Event status',
        outcomeLabel: 'Outcome',
        resetFilters: 'Reset filters',
        noFiltered: 'No events match the selected filters.',
        reminderTitle: 'Chat reminder',
        copyForTg: 'Copy for Telegram',
        passed: 'Ended',
        readyShort: 'ready',
        eventName: 'Event title',
        eventPlaceholder: 'e.g. Mirage CT-side review',
        errOpponent: 'Enter opponent name',
        errEvent: 'Enter event title',
        errBenchNick: 'Enter bench player nickname',
        selectedDay: 'Selected day',
      };
    }
    if (lang === 'uk') {
      return {
        freeDay: 'Вільно',
        resetDate: 'Скинути дату',
        managerPanel: 'Панель менеджера',
        remindTelegram: 'Нагадати в Telegram',
        tapToCycle: 'Натисніть для зміни',
        bench: 'Запасні',
        noBench: 'На лавці поки немає гравців.',
        subBtn: 'Заміна',
        subTitle: 'Заміна гравця',
        subPrompt: 'Оберіть гравця запасу замість',
        newBench: 'Новий запасний',
        editResult: 'Змінити результат / нотатку',
        noteStatus: 'Нотатка / статус',
        playedMaps: 'Зіграні карти',
        playedMapsHint: 'Зіграні карти (для аналітики маппулу)',
        addMap: '+ Карта',
        eventNote: 'Нотатка до події',
        eventNotePlaceholder: 'Підсумки, посилання на сервер/стрім, фокус...',
        opponentLogo: 'Логотип суперника',
        upload: 'Завантажити',
        remove: 'Прибрати',
        mapsOrEvent: 'Карти / турнір',
        mapOrTopic: 'Карта / тема',
        statusLabel: 'Статус події',
        outcomeLabel: 'Підсумок',
        resetFilters: 'Скинути фільтри',
        noFiltered: 'За обраними фільтрами подій не знайдено.',
        reminderTitle: 'Нагадування у чат',
        copyForTg: 'Скопіювати для Telegram',
        passed: 'Минуло',
        readyShort: 'готові',
        eventName: 'Назва події',
        eventPlaceholder: 'Наприклад: Розбір CT-сайду Mirage',
        errOpponent: 'Вкажіть назву суперника',
        errEvent: 'Вкажіть назву події',
        errBenchNick: 'Введіть нік запасного гравця',
        selectedDay: 'Обраний день',
      };
    }
    if (lang === 'de') {
      return {
        freeDay: 'Frei',
        resetDate: 'Datum zurücksetzen',
        managerPanel: 'Manager-Panel',
        remindTelegram: 'In Telegram erinnern',
        tapToCycle: 'Tippen zum Wechseln',
        bench: 'Bank',
        noBench: 'Noch keine Ersatzspieler.',
        subBtn: 'Wechsel',
        subTitle: 'Spieler wechseln',
        subPrompt: 'Ersatzspieler wählen statt',
        newBench: 'Neuer Ersatzspieler',
        editResult: 'Ergebnis / Notiz bearbeiten',
        noteStatus: 'Notiz / Status',
        playedMaps: 'Gespielte Maps',
        playedMapsHint: 'Gespielte Maps (für Map-Pool-Analyse)',
        addMap: '+ Map',
        eventNote: 'Event-Notiz',
        eventNotePlaceholder: 'Zusammenfassung, Server-/Stream-Link, Fokus...',
        opponentLogo: 'Gegner-Logo',
        upload: 'Hochladen',
        remove: 'Entfernen',
        mapsOrEvent: 'Maps / Turnier',
        mapOrTopic: 'Map / Thema',
        statusLabel: 'Event-Status',
        outcomeLabel: 'Ergebnis',
        resetFilters: 'Filter zurücksetzen',
        noFiltered: 'Keine Events für die gewählten Filter.',
        reminderTitle: 'Chat-Erinnerung',
        copyForTg: 'Für Telegram kopieren',
        passed: 'Beendet',
        readyShort: 'bereit',
        eventName: 'Event-Titel',
        eventPlaceholder: 'z. B. Mirage CT-Side Review',
        errOpponent: 'Gegnername eingeben',
        errEvent: 'Event-Titel eingeben',
        errBenchNick: 'Nickname des Ersatzspielers eingeben',
        selectedDay: 'Gewählter Tag',
      };
    }
    return {
      freeDay: 'Свободно',
      resetDate: 'Сбросить дату',
      managerPanel: 'Панель менеджера',
      remindTelegram: 'Напомнить в Telegram',
      tapToCycle: 'Нажмите для смены',
      bench: 'Запасные',
      noBench: 'На скамейке пока нет игроков.',
      subBtn: 'Замена',
      subTitle: 'Замена игрока',
      subPrompt: 'Выберите игрока со скамейки вместо',
      newBench: 'Новый запасной',
      editResult: 'Изменить результат / заметку',
      noteStatus: 'Заметка / статус',
      playedMaps: 'Сыгранные карты',
      playedMapsHint: 'Сыгранные карты (для аналитики маппула)',
      addMap: '+ Карта',
      eventNote: 'Заметка к событию',
      eventNotePlaceholder: 'Итоги, ссылка на сервер/стрим, фокус тренировки...',
      opponentLogo: 'Логотип соперника',
      upload: 'Загрузить',
      remove: 'Убрать',
      mapsOrEvent: 'Карты / турнир',
      mapOrTopic: 'Карта / тема',
      statusLabel: 'Статус события',
      outcomeLabel: 'Исход',
      resetFilters: 'Сбросить фильтры',
      noFiltered: 'По выбранным фильтрам события не найдены.',
      reminderTitle: 'Напоминание в чат',
      copyForTg: 'Скопировать для Telegram',
      passed: 'Прошло',
      readyShort: 'готовы',
      eventName: 'Название события',
      eventPlaceholder: 'Например: Разбор CT-сайда Mirage',
      errOpponent: 'Укажите название соперника',
      errEvent: 'Укажите название события',
      errBenchNick: 'Введите ник запасного игрока',
      selectedDay: 'Выбранный день',
    };
  }, [lang]);

  const formatCountdown = (match: MatchItem): string | null => {
    if (match.status === 'completed') return null;
    const [y, m, d] = match.dateISO.split('-').map(Number);
    const [hh, mm] = (match.time || '20:00').split(':').map(Number);
    const target = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0).getTime();
    const diffMs = target - Date.now();
    if (!Number.isFinite(diffMs)) return null;
    if (diffMs < -2 * 3_600_000) return copy.passed;
    if (diffMs <= 0) return t('dash.started');
    const totalMin = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days >= 1) return t('dash.startsIn', { time: t('dash.countdownD', { d: days, h: hours }) });
    if (hours >= 1) return t('dash.startsIn', { time: t('dash.countdownH', { h: hours, m: mins }) });
    return t('dash.startsIn', { time: t('dash.countdownM', { m: Math.max(1, mins) }) });
  };

  // Calendar mode & navigation
  const [calendarMode, setCalendarMode] = useState<CalendarViewMode>('week');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const todayISO = useMemo(() => toISODate(new Date()), []);
  const [mobileSelectedDayISO, setMobileSelectedDayISO] = useState<string>(() => toISODate(new Date()));

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'completed'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MatchType>('all');
  const [dateFilter, setDateFilter] = useState<string | null>(null);

  // Opponent profile modal
  const [profileOpponent, setProfileOpponent] = useState<string | null>(null);

  // Add match/event modal state
  const [opponent, setOpponent] = useState('');
  const [opponentLogoUrl, setOpponentLogoUrl] = useState<string>('');
  const [dateISO, setDateISO] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toISODate(d);
  });
  const [time, setTime] = useState('20:00');
  const [format, setFormat] = useState<MatchFormat>('BO3');
  const [type, setType] = useState<MatchType>('prac');
  const [mapLabel, setMapLabel] = useState('Mirage / Ancient');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Result modal state
  const [resultTarget, setResultTarget] = useState<MatchItem | null>(null);
  const [resStatus, setResStatus] = useState<MatchStatus>('completed');
  const [resOurScore, setResOurScore] = useState('1');
  const [resOppScore, setResOppScore] = useState('0');
  const [resOutcome, setResOutcome] = useState<MatchResult>('win');
  const [resMaps, setResMaps] = useState<PlayedMapResult[]>([]);
  const [resNotes, setResNotes] = useState('');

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

  const weekdayShort = useMemo(() => {
    const baseMonday = new Date(2024, 0, 1); // Monday Jan 1, 2024
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + idx);
      return d.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
    });
  }, [locale]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const st = m.status ?? 'upcoming';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (dateFilter && m.dateISO !== dateFilter) return false;
      return true;
    });
  }, [matches, statusFilter, typeFilter, dateFilter]);

  const calendarMatchesByDate = useMemo(() => {
    const map: Record<string, MatchItem[]> = {};
    for (const m of matches) {
      const st = m.status ?? 'upcoming';
      if (statusFilter !== 'all' && st !== statusFilter) continue;
      if (typeFilter !== 'all' && m.type !== typeFilter) continue;
      if (!map[m.dateISO]) map[m.dateISO] = [];
      map[m.dateISO].push(m);
    }
    for (const iso of Object.keys(map)) {
      map[iso].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }
    return map;
  }, [matches, statusFilter, typeFilter]);

  const weekDays = useMemo(() => {
    const start = getStartOfWeekMonday(cursorDate);
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      const iso = toISODate(d);
      return {
        iso,
        day: d.getDate(),
        weekday: weekdayShort[idx],
        isToday: iso === todayISO,
        monthShort: d.toLocaleDateString(locale, { month: 'short' }).replace('.', ''),
      };
    });
  }, [cursorDate, todayISO, weekdayShort, locale]);

  // Keep mobile selected day within the visible week
  const activeMobileDayISO = weekDays.some((d) => d.iso === mobileSelectedDayISO)
    ? mobileSelectedDayISO
    : weekDays.find((d) => d.isToday)?.iso ?? weekDays[0]?.iso ?? todayISO;

  const monthGrid = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const startOffset = firstOfMonth.getDay() === 0 ? 6 : firstOfMonth.getDay() - 1;
    const totalDays = lastOfMonth.getDate();
    const cellCount = Math.ceil((startOffset + totalDays) / 7) * 7;

    const cells: { iso: string; day: number; inMonth: boolean; isToday: boolean }[] = [];
    for (let i = 0; i < cellCount; i++) {
      const d = new Date(year, month, 1 - startOffset + i);
      const iso = toISODate(d);
      cells.push({
        iso,
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        isToday: iso === todayISO,
      });
    }
    return cells;
  }, [cursorDate, todayISO]);

  const calendarTitle = useMemo(() => {
    if (calendarMode === 'week') {
      const first = weekDays[0];
      const last = weekDays[6];
      if (!first || !last) return '';
      if (first.monthShort === last.monthShort) {
        return `${first.day}–${last.day} ${first.monthShort}`;
      }
      return `${first.day} ${first.monthShort} – ${last.day} ${last.monthShort}`;
    }
    return cursorDate.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  }, [calendarMode, weekDays, cursorDate, locale]);

  const shiftCalendar = (dir: -1 | 1) => {
    setCursorDate((prev) => {
      const next = new Date(prev);
      if (calendarMode === 'week') next.setDate(prev.getDate() + dir * 7);
      else next.setMonth(prev.getMonth() + dir);
      return next;
    });
  };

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
    setResNotes(match.notes ?? '');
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
      notes: resNotes.trim(),
    });
    setResultTarget(null);
  };

  const handleOpponentLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    try {
      const compressed = await compressLogoFile(file);
      setOpponentLogoUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateMatch = (e: FormEvent) => {
    e.preventDefault();
    const cleanOpponent = opponent.trim();
    if (!cleanOpponent) {
      setFormError(isVersusEvent(type) ? copy.errOpponent : copy.errEvent);
      return;
    }
    const logoTrimmed = opponentLogoUrl.trim();
    onAddMatch({
      opponent: cleanOpponent,
      dateISO,
      time: time || '20:00',
      format,
      type,
      mapLabel: mapLabel.trim() || (isVersusEvent(type) ? 'TBD' : '—'),
      opponentLogoUrl: isVersusEvent(type) && logoTrimmed ? logoTrimmed : null,
      notes: notes.trim(),
    });
    setOpponent('');
    setOpponentLogoUrl('');
    setMapLabel('Mirage / Ancient');
    setNotes('');
    setFormError('');
    onCloseAddModal();
  };

  const handleCreateBenchPlayer = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = benchNick.trim();
    if (!cleaned) {
      setBenchError(copy.errBenchNick);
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

  const handleOpenAddForDate = (iso: string) => {
    setDateISO(iso);
    onOpenAddModal();
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-none">
            {t('matches.title')}
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted">
            {t('matches.upcoming')}:{' '}
            <strong className="font-mono-tabular text-ink">{upcomingCount}</strong>
            <span aria-hidden="true" className="mx-2 text-ink-subtle">
              ·
            </span>
            {t('matches.completed')}:{' '}
            <strong className="font-mono-tabular text-ink">{completedCount}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-1 rounded-xl bg-surface border border-line"
            role="tablist"
            aria-label={t('team.roleInTeam')}
          >
            <button
              type="button"
              role="tab"
              aria-selected={userMode === 'player'}
              onClick={() => onChangeUserMode('player')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                userMode === 'player'
                  ? 'brand-bg'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t('common.player')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={userMode === 'manager'}
              onClick={() => onChangeUserMode('manager')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                userMode === 'manager'
                  ? 'brand-bg'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {t('common.manager')}
            </button>
          </div>

          {canManageMatches && (
            <Button variant="primary" size="md" onClick={onOpenAddModal}>
              <Plus className="w-4 h-4" />
              {t('matches.newEvent')}
            </Button>
          )}
        </div>
      </div>

      {/* Empty state if no matches at all */}
      {!featuredMatch ? (
        <SurfaceCard className="rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-surface-elevated border border-line flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5 brand-text" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-ink">
                {t('matches.noUpcoming')}
              </h2>
              <p className="text-sm text-ink-muted">
                {t('matches.noUpcomingSub')}
              </p>
            </div>
          </div>
          {canManageMatches && (
            <Button variant="primary" size="md" onClick={onOpenAddModal}>
              <Plus className="w-4 h-4" />
              {t('matches.newEvent')}
            </Button>
          )}
        </SurfaceCard>
      ) : (
        <>
          {/* Interactive Team Calendar (Week / Month / List) */}
          <SurfaceCard className="rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  className="inline-flex items-center p-1 rounded-xl bg-inset border border-line"
                  role="tablist"
                  aria-label={t('matches.title')}
                >
                  {(
                    [
                      { id: 'week', label: t('matches.viewWeek'), icon: Calendar },
                      { id: 'month', label: t('matches.viewMonth'), icon: LayoutGrid },
                      { id: 'list', label: t('matches.viewList'), icon: List },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = calendarMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setCalendarMode(m.id)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          active ? 'brand-bg' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {calendarMode !== 'list' && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => shiftCalendar(-1)}
                      aria-label={t('matches.prevPeriod')}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-surface-elevated border border-line hover:border-line-strong flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs sm:text-sm font-semibold text-ink min-w-[116px] text-center capitalize">
                      {calendarTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => shiftCalendar(1)}
                      aria-label={t('matches.nextPeriod')}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-surface-elevated border border-line hover:border-line-strong flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCursorDate(new Date());
                        setMobileSelectedDayISO(todayISO);
                        setDateFilter(null);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium text-ink-muted hover:text-ink hover:bg-hover cursor-pointer"
                    >
                      {t('matches.todayBtn')}
                    </button>
                  </div>
                )}
              </div>

              {/* Event type filter & quick reset */}
              <div className="flex flex-wrap items-center gap-2">
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter(null)}
                    className="text-xs font-medium brand-text hover:underline cursor-pointer mr-1"
                  >
                    {copy.resetDate} ({formatRussianDate(dateFilter)})
                  </button>
                )}
                <select
                  aria-label={t('matches.eventType')}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | MatchType)}
                  className="min-h-[38px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-lg text-xs font-medium text-ink outline-none cursor-pointer"
                >
                  <option value="all">{t('matches.filterAllTypes')}</option>
                  {ALL_EVENT_TYPES.map((tItem) => (
                    <option key={tItem} value={tItem}>
                      {matchTypeLabel(tItem)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Week Calendar: Mobile 7-day thumb strip (<sm) + Desktop 7-column grid (sm+) */}
            {calendarMode === 'week' && (
              <>
                {/* Mobile Compact 7-day Strip */}
                <div className="sm:hidden space-y-3">
                  <div className="grid grid-cols-7 gap-1">
                    {weekDays.map((day) => {
                      const events = calendarMatchesByDate[day.iso] ?? [];
                      const isSelected = activeMobileDayISO === day.iso;
                      return (
                        <button
                          key={day.iso}
                          type="button"
                          onClick={() => {
                            setMobileSelectedDayISO(day.iso);
                            if (events[0]) onSelectMatch(events[0].id);
                          }}
                          className={`min-h-[58px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                            isSelected
                              ? 'brand-soft-bg brand-border'
                              : day.isToday
                                ? 'bg-surface-elevated border-line-strong'
                                : 'bg-inset border-line'
                          }`}
                        >
                          <span className="text-[10px] uppercase text-ink-subtle font-medium">
                            {day.weekday}
                          </span>
                          <span
                            className={`font-mono-tabular text-sm font-bold leading-none ${
                              day.isToday || isSelected ? 'brand-text' : 'text-ink'
                            }`}
                          >
                            {day.day}
                          </span>
                          <div className="flex items-center gap-0.5 h-1.5">
                            {events.slice(0, 3).map((ev) => (
                              <span
                                key={ev.id}
                                className={`w-1.5 h-1.5 rounded-full ${getEventDotClass(ev)}`}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Mobile Day Events */}
                  {(() => {
                    const dayEvents = calendarMatchesByDate[activeMobileDayISO] ?? [];
                    return (
                      <div className="rounded-xl bg-inset border border-line p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            {formatRussianDate(activeMobileDayISO)}
                          </span>
                          {canManageMatches && (
                            <button
                              type="button"
                              onClick={() => handleOpenAddForDate(activeMobileDayISO)}
                              className="inline-flex items-center gap-1 text-xs font-semibold brand-text min-h-[32px] px-2 rounded-lg hover:bg-hover cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {t('common.add')}
                            </button>
                          )}
                        </div>
                        {dayEvents.length === 0 ? (
                          <p className="text-xs text-ink-subtle py-1">
                            {t('matches.noDayEvents')}
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {dayEvents.map((ev) => {
                              const selected = ev.id === featuredMatch.id;
                              return (
                                <li key={ev.id}>
                                  <button
                                    type="button"
                                    onClick={() => onSelectMatch(ev.id)}
                                    className={`w-full min-h-[44px] text-left rounded-xl px-3 py-2 border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-surface-raised brand-border'
                                        : 'bg-surface-elevated border-line'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={`w-2 h-2 rounded-full shrink-0 ${getEventDotClass(ev)}`} />
                                      <span className="font-mono-tabular text-xs text-ink-muted shrink-0">
                                        {ev.time}
                                      </span>
                                      <span className="text-xs font-semibold text-ink truncate">
                                        {ev.opponent}
                                      </span>
                                    </div>
                                    {ev.status === 'completed' &&
                                      ev.ourScore != null &&
                                      ev.opponentScore != null ? (
                                        <span className="font-mono-tabular text-xs font-bold text-ink shrink-0">
                                          {ev.ourScore}:{ev.opponentScore}
                                        </span>
                                      ) : (
                                        <span className={`text-[11px] font-medium shrink-0 ${EVENT_TYPE_TEXT_CLASS[ev.type]}`}>
                                          {matchTypeLabel(ev.type)}
                                        </span>
                                      )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Desktop 7-Column Week Grid */}
                <div className="hidden sm:grid sm:grid-cols-7 gap-2">
                  {weekDays.map((day) => {
                    const events = calendarMatchesByDate[day.iso] ?? [];
                    const isActiveDate = dateFilter === day.iso;
                    return (
                      <div
                        key={day.iso}
                        className={`rounded-xl border p-2.5 min-h-[104px] flex flex-col gap-2 transition-colors ${
                          isActiveDate
                            ? 'brand-soft-bg brand-border'
                            : day.isToday
                              ? 'bg-surface-elevated border-line-strong'
                              : 'bg-inset border-line'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDateFilter((prev) => (prev === day.iso ? null : day.iso))
                            }
                            className="flex items-baseline gap-1.5 cursor-pointer"
                          >
                            <span className="text-[11px] uppercase text-ink-subtle font-medium">
                              {day.weekday}
                            </span>
                            <span
                              className={`font-mono-tabular text-sm font-bold ${
                                day.isToday ? 'brand-text' : 'text-ink'
                              }`}
                            >
                              {day.day}
                            </span>
                          </button>
                          {canManageMatches && (
                            <button
                              type="button"
                              onClick={() => handleOpenAddForDate(day.iso)}
                              aria-label={`${t('matches.addOnDay')} ${day.iso}`}
                              className="p-0.5 rounded text-ink-subtle hover:text-ink hover:bg-hover cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {events.length === 0 ? (
                          <span className="text-[11px] text-ink-subtle opacity-60 mt-auto">
                            {copy.freeDay}
                          </span>
                        ) : (
                          <ul className="space-y-1.5">
                            {events.map((ev) => {
                              const selected = ev.id === featuredMatch.id;
                              return (
                                <li key={ev.id}>
                                  <button
                                    type="button"
                                    onClick={() => onSelectMatch(ev.id)}
                                    className={`w-full text-left rounded-lg px-2 py-1.5 border transition-all cursor-pointer ${
                                      selected
                                        ? 'bg-surface-raised brand-border'
                                        : 'bg-surface-elevated border-line hover:border-line-strong'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${getEventDotClass(ev)}`}
                                      />
                                      <span className="font-mono-tabular text-[10px] text-ink-muted shrink-0">
                                        {ev.time}
                                      </span>
                                      {ev.status === 'completed' &&
                                        ev.ourScore != null &&
                                        ev.opponentScore != null && (
                                          <span className="font-mono-tabular text-[10px] font-bold text-ink ml-auto shrink-0">
                                            {ev.ourScore}:{ev.opponentScore}
                                          </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] font-semibold text-ink truncate mt-0.5">
                                      {ev.opponent}
                                    </p>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Month Calendar Grid */}
            {calendarMode === 'month' && (
              <div className="space-y-1.5 overflow-x-auto">
                <div className="grid grid-cols-7 gap-1 min-w-[320px] sm:min-w-[520px]">
                  {weekdayShort.map((wd) => (
                    <div
                      key={wd}
                      className="text-center text-[11px] font-medium text-ink-subtle pb-1"
                    >
                      {wd}
                    </div>
                  ))}
                  {monthGrid.map((cell) => {
                    const events = calendarMatchesByDate[cell.iso] ?? [];
                    const isActiveDate = dateFilter === cell.iso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => {
                          setDateFilter((prev) => (prev === cell.iso ? null : cell.iso));
                          if (events[0]) onSelectMatch(events[0].id);
                        }}
                        className={`min-h-[54px] sm:min-h-[68px] p-1.5 rounded-xl border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                          isActiveDate
                            ? 'brand-soft-bg brand-border'
                            : cell.isToday
                              ? 'bg-surface-elevated border-line-strong'
                              : cell.inMonth
                                ? 'bg-inset border-line hover:border-line-strong'
                                : 'bg-transparent border-line opacity-35'
                        }`}
                      >
                        <span
                          className={`font-mono-tabular text-[11px] font-semibold leading-none ${
                            cell.isToday ? 'brand-text' : 'text-ink-muted'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {events.length > 0 && (
                          <>
                            <div className="flex sm:hidden items-center gap-0.5 mt-auto">
                              {events.slice(0, 3).map((ev) => (
                                <span
                                  key={ev.id}
                                  className={`w-1.5 h-1.5 rounded-full ${getEventDotClass(ev)}`}
                                />
                              ))}
                            </div>
                            <div className="hidden sm:block space-y-0.5 mt-auto">
                              {events.slice(0, 2).map((ev) => (
                                <div
                                  key={ev.id}
                                  className="flex items-center gap-1 text-[10px] text-ink truncate"
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getEventDotClass(ev)}`}
                                  />
                                  <span className="truncate">{ev.opponent}</span>
                                </div>
                              ))}
                              {events.length > 2 && (
                                <span className="text-[10px] text-ink-subtle font-mono-tabular">
                                  +{events.length - 2}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Legend for 6 event types */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-line text-[11px] text-ink-subtle">
              {ALL_EVENT_TYPES.map((tItem) => (
                <span key={tItem} className="inline-flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${EVENT_TYPE_DOT_CLASS[tItem]}`} />
                  {matchTypeLabel(tItem)}
                </span>
              ))}
            </div>
          </SurfaceCard>

          {/* Featured Match / Event Details + Roster Check-in */}
          {(() => {
            const readyPlayers = mainRoster.filter(
              (p) => (featuredMatch.responses[p.id] ?? 'pending') === 'ready'
            );
            const readyCount = readyPlayers.length;
            const lateCount = getCountByStatus(featuredMatch, mainRoster, 'late');
            const outCount = getCountByStatus(featuredMatch, mainRoster, 'out');
            const pendingCount = getCountByStatus(featuredMatch, mainRoster, 'pending');
            const myStatus: RsvpStatus = featuredMatch.responses[activePlayerId] ?? 'pending';
            const isCompleted = featuredMatch.status === 'completed';
            const isVs = isVersusEvent(featuredMatch.type);
            const countdown = formatCountdown(featuredMatch);

            const allPending = [...mainRoster, ...benchRoster].filter(
              (p) => (featuredMatch.responses[p.id] ?? 'pending') === 'pending'
            );
            const lateOrOutMain = mainRoster.filter((p) => {
              const s = featuredMatch.responses[p.id] ?? 'pending';
              return s === 'late' || s === 'out';
            });

            const reminderLines: string[] = [
              `${teamName} | ${matchTypeLabel(featuredMatch.type)}${
                isVs ? ` vs ${featuredMatch.opponent}` : `: ${featuredMatch.opponent}`
              }`,
              `${formatRussianDate(featuredMatch.dateISO)}, ${featuredMatch.time}${
                isVs ? ` (${featuredMatch.format})` : ''
              } · ${featuredMatch.mapLabel}`,
              `${t('dash.readyCount', { ready: readyCount, total: mainRoster.length })}`,
              '',
            ];
            if (allPending.length > 0) {
              reminderLines.push(
                `${t('rsvp.pending')}: ${allPending.map((p) => `@${p.nick}`).join(' ')}`
              );
            }
            if (lateOrOutMain.length > 0) {
              reminderLines.push(
                `${lateOrOutMain
                  .map((p) => `@${p.nick} (${rsvpLabels[featuredMatch.responses[p.id]]})`)
                  .join(', ')}`
              );
            }
            if (featuredMatch.notes) {
              reminderLines.push('', featuredMatch.notes);
            }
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
                      <p className="text-sm font-semibold text-ink">
                        {copy.managerPanel} · {managerName}
                      </p>
                      <p className="text-xs text-ink-muted flex flex-wrap gap-x-3 gap-y-0.5 font-mono-tabular">
                        <span className="text-emerald-600 dark:text-[#4ADE80]">
                          {rsvpLabels.ready}: {readyCount}
                        </span>
                        <span className="text-amber-600 dark:text-[#FCD34D]">
                          {rsvpLabels.late}: {lateCount}
                        </span>
                        <span className="text-red-600 dark:text-[#FCA5A5]">
                          {rsvpLabels.out}: {outCount}
                        </span>
                        <span>
                          {rsvpLabels.pending}: {pendingCount}
                        </span>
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
                      {copy.remindTelegram}
                    </Button>
                  </SurfaceCard>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Broadcast Match / Event Detail Card (intentional dark arena scrim) */}
                  <article className="lg:col-span-6 relative overflow-hidden rounded-2xl border border-line bg-[#111318] shadow-[0_14px_40px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] stagger-item">
                    {!heroImgFailed && (
                      <img
                        src={HERO_ARENA_IMAGE}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="absolute inset-0 w-full h-full object-cover opacity-28 pointer-events-none"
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
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B3BDCB]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${EVENT_TYPE_DOT_CLASS[featuredMatch.type]}`}
                            />
                            <span className={`font-semibold ${EVENT_TYPE_TEXT_ON_DARK[featuredMatch.type]}`}>
                              {matchTypeLabel(featuredMatch.type)}
                            </span>
                          </span>
                          {isVs && (
                            <>
                              <span aria-hidden="true" className="text-[#6E7A8C]">·</span>
                              <span className="font-mono-tabular">{featuredMatch.format}</span>
                            </>
                          )}
                          <span aria-hidden="true" className="text-[#6E7A8C]">·</span>
                          <span>
                            {formatRussianDate(featuredMatch.dateISO)}, {featuredMatch.time}
                          </span>
                        </div>

                        {isCompleted && featuredMatch.result ? (
                          <span
                            className={`text-xs font-semibold ${
                              featuredMatch.result === 'win'
                                ? 'text-[#4ADE80]'
                                : featuredMatch.result === 'loss'
                                  ? 'text-[#FCA5A5]'
                                  : 'text-[#B3BDCB]'
                            }`}
                          >
                            {featuredMatch.result === 'win'
                              ? t('matches.resultWin')
                              : featuredMatch.result === 'loss'
                                ? t('matches.resultLoss')
                                : t('matches.resultDraw')}
                          </span>
                        ) : countdown ? (
                          <span className="text-[11px] font-mono-tabular brand-text font-semibold">
                            {countdown}
                          </span>
                        ) : null}
                      </div>

                      {/* Matchup or Non-VS Event Heading */}
                      {isVs ? (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex flex-col items-center gap-2 min-w-0 flex-1 text-center">
                            <TeamLogo
                              name={teamName}
                              tag={teamTag}
                              logoUrl={teamLogoUrl}
                              sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                              textClass="text-xl"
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
                                <span className="text-[#6E7A8C] mx-1">:</span>
                                <span
                                  className={
                                    featuredMatch.result === 'loss' ? 'text-[#FCA5A5]' : ''
                                  }
                                >
                                  {featuredMatch.opponentScore}
                                </span>
                              </p>
                            ) : (
                              <span className="font-display text-xl font-bold tracking-widest text-[#6E7A8C]">
                                VS
                              </span>
                            )}
                            <p className="text-[11px] text-[#B3BDCB] mt-1 max-w-[140px] truncate">
                              {featuredMatch.mapLabel}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setProfileOpponent(featuredMatch.opponent)}
                            className="flex flex-col items-center gap-2 min-w-0 flex-1 text-center group cursor-pointer"
                            title={t('matches.opponentProfile')}
                          >
                            {featuredMatch.opponentLogoUrl ? (
                              <img
                                src={featuredMatch.opponentLogoUrl}
                                alt={featuredMatch.opponent}
                                referrerPolicy="no-referrer"
                                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border border-white/15 group-hover:border-[var(--brand-accent)] transition-colors"
                              />
                            ) : (
                              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#1E222B] border border-white/10 group-hover:border-[var(--brand-accent)] flex items-center justify-center font-display text-xl font-bold text-[#B3BDCB] transition-colors">
                                {featuredMatch.opponent.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span className="font-display text-lg font-bold text-[#F4F6F9] group-hover:text-[var(--brand-accent)] transition-colors truncate max-w-full inline-flex items-center gap-1">
                              <span className="truncate">{featuredMatch.opponent}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-60 group-hover:opacity-100" />
                            </span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2 py-2">
                          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F4F6F9] leading-tight">
                            {featuredMatch.opponent}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#B3BDCB]">
                            {featuredMatch.mapLabel}
                          </p>
                        </div>
                      )}

                      {/* Event / match notes */}
                      {featuredMatch.notes && (
                        <div className="rounded-xl bg-[#0A0B0E]/60 border border-white/[0.08] p-3 flex items-start gap-2.5">
                          <StickyNote className="w-4 h-4 brand-text shrink-0 mt-0.5" />
                          <p className="text-xs text-[#B3BDCB] leading-relaxed whitespace-pre-wrap break-words">
                            {featuredMatch.notes}
                          </p>
                        </div>
                      )}

                      {/* Played Maps summary if completed */}
                      {featuredMatch.playedMaps && featuredMatch.playedMaps.length > 0 && (
                        <div className="rounded-xl bg-[#0A0B0E]/60 border border-white/[0.08] p-3 space-y-1.5">
                          <p className="text-[11px] font-medium text-[#B3BDCB]">
                            {copy.playedMaps}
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
                                          : 'text-[#B3BDCB]'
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

                      {/* Confirmed lineup avatars + readiness bar + Quick RSVP */}
                      {!isCompleted && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B3BDCB]">
                            <div className="flex items-center gap-2">
                              <span>
                                {t('dash.readyCount', { ready: readyCount, total: mainRoster.length })}
                              </span>
                              {readyPlayers.length > 0 && (
                                <div className="flex -space-x-1.5">
                                  {readyPlayers.slice(0, 5).map((p) => (
                                    <div
                                      key={p.id}
                                      className="rounded-lg ring-2 ring-[#111318]"
                                      title={p.nick}
                                    >
                                      <PlayerAvatar
                                        nick={p.nick}
                                        sizeClass="w-5 h-5"
                                        textClass="text-[8px]"
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={onOpenProfile}
                              className="inline-flex items-center gap-1 hover:text-[#F4F6F9] cursor-pointer"
                            >
                              <span>
                                {t('common.you')} ({activePlayerDisplayName}):{' '}
                                <strong className={getStatusColorClass(myStatus, true)}>
                                  {rsvpLabels[myStatus]}
                                </strong>
                              </span>
                              <Pencil className="w-3 h-3 text-[#838FA3]" />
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
                              className={`min-h-[46px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'ready'
                                  ? 'bg-[#22C55E] border-[#22C55E] text-[#052E16]'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#22C55E]/50'
                              }`}
                            >
                              <Check className="w-4 h-4 shrink-0" />
                              <span className="truncate">{rsvpLabels.ready}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'late')}
                              className={`min-h-[46px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'late'
                                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#111318]'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#F59E0B]/50'
                              }`}
                            >
                              <Clock className="w-4 h-4 shrink-0" />
                              <span className="truncate">{rsvpLabels.late}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetPlayerRsvp(featuredMatch.id, activePlayerId, 'out')}
                              className={`min-h-[46px] px-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                myStatus === 'out'
                                  ? 'bg-[#EF4444] border-[#EF4444] text-white'
                                  : 'bg-[#171A21] border-white/10 text-[#F4F6F9] hover:border-[#EF4444]/50'
                              }`}
                            >
                              <X className="w-4 h-4 shrink-0" />
                              <span className="truncate">{t('common.no')}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Manager Result / Notes Action */}
                      {canManageMatches && (
                        <div className="pt-2 border-t border-white/[0.08] flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openResultModal(featuredMatch)}
                            className="min-h-[38px] px-3 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/12 text-xs font-semibold text-[#F4F6F9] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Trophy className="w-3.5 h-3.5 brand-text" />
                            {isCompleted ? copy.editResult : isVs ? t('matches.addResult') : copy.noteStatus}
                          </button>
                          {matches.length > 1 && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => onDeleteMatch(featuredMatch.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {t('common.delete')}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>

                  {/* Roster Check-in Panel */}
                  <SurfaceCard delayMs={60} className="lg:col-span-6 rounded-2xl p-5 space-y-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line">
                        <h2 className="font-display text-lg font-semibold text-ink">
                          {t('dash.activeRoster')} ({mainRoster.length})
                        </h2>
                        <span className="text-[11px] text-ink-subtle">
                          {copy.tapToCycle}
                        </span>
                      </div>
                      <ul className="divide-y divide-line">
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
                                className="flex-1 min-h-[48px] flex items-center justify-between gap-3 text-left hover:bg-hover -mx-2 px-2 rounded-xl transition-colors cursor-pointer min-w-0"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PlayerAvatar nick={player.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-ink truncate">
                                      {player.nick}
                                      {isMe && (
                                        <span className="text-[11px] brand-text font-medium ml-1.5">
                                          {t('common.you')}
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11px] text-ink-muted truncate">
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
                                  <span>{rsvpLabels[status]}</span>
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
                                  {copy.subBtn}
                                </Button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* Bench */}
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-line">
                        <h2 className="font-display text-lg font-semibold text-ink">
                          {copy.bench} ({benchRoster.length})
                        </h2>
                        {canManageMatches && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setIsBenchModalOpen(true)}
                          >
                            <UserPlus className="w-3.5 h-3.5 brand-text" />
                            {t('common.add')}
                          </Button>
                        )}
                      </div>

                      {benchRoster.length === 0 ? (
                        <p className="py-3 text-xs text-ink-subtle">{copy.noBench}</p>
                      ) : (
                        <ul className="divide-y divide-line">
                          {benchRoster.map((player) => {
                            const status = featuredMatch.responses[player.id] ?? 'pending';
                            return (
                              <li key={player.id} className="py-1 flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onCyclePlayerRsvp(featuredMatch.id, player.id)}
                                  className="flex-1 min-h-[46px] flex items-center justify-between gap-3 text-left hover:bg-hover -mx-2 px-2 rounded-xl transition-colors cursor-pointer min-w-0"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <PlayerAvatar nick={player.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-ink truncate">
                                        {player.nick}
                                      </p>
                                      <p className="text-[11px] text-ink-subtle truncate">
                                        {player.role}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-xs font-semibold shrink-0 ${getStatusColorClass(status)}`}
                                  >
                                    {rsvpLabels[status]}
                                  </span>
                                </button>
                                {canManageMatches && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveBenchPlayer(player.id)}
                                    aria-label={`${t('common.delete')} ${player.nick}`}
                                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] cursor-pointer shrink-0"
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
                      className="inline-flex items-center p-1 rounded-xl bg-surface border border-line self-start overflow-x-auto max-w-full"
                      role="tablist"
                      aria-label={copy.statusLabel}
                    >
                      {(
                        [
                          { id: 'all', label: `${t('common.all')} (${matches.length})` },
                          { id: 'upcoming', label: `${t('matches.upcoming')} (${upcomingCount})` },
                          { id: 'completed', label: `${t('matches.completed')} (${completedCount})` },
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
                            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              active ? 'brand-bg' : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {groupedMatches.length === 0 ? (
                    <SurfaceCard className="rounded-2xl p-6 text-center space-y-3">
                      <p className="text-sm text-ink-muted">{copy.noFiltered}</p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStatusFilter('all');
                          setTypeFilter('all');
                          setDateFilter(null);
                        }}
                      >
                        {copy.resetFilters}
                      </Button>
                    </SurfaceCard>
                  ) : (
                    <div className="space-y-5">
                      {groupedMatches.map((group) => (
                        <div key={group.dateISO} className="space-y-2.5">
                          <h3 className="text-xs font-semibold text-ink-muted px-1">
                            {formatRussianDate(group.dateISO)}
                          </h3>
                          <div className="space-y-2.5">
                            {group.items.map((match) => {
                              const isSelected = match.id === featuredMatch.id;
                              const completed = match.status === 'completed';
                              const vs = isVersusEvent(match.type);
                              const ready = getCountByStatus(match, mainRoster, 'ready');
                              return (
                                <div
                                  key={match.id}
                                  className={`rounded-2xl border p-4 transition-all surface-card-interactive ${
                                    isSelected
                                      ? 'bg-surface-elevated brand-border'
                                      : 'bg-surface border-line'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <button
                                      type="button"
                                      onClick={() => onSelectMatch(match.id)}
                                      className="min-w-0 flex items-center gap-3 flex-1 text-left cursor-pointer"
                                    >
                                      <span className="font-mono-tabular text-xs font-semibold text-ink-muted w-11 shrink-0">
                                        {match.time}
                                      </span>

                                      {vs ? (
                                        match.opponentLogoUrl ? (
                                          <img
                                            src={match.opponentLogoUrl}
                                            alt={match.opponent}
                                            referrerPolicy="no-referrer"
                                            className="w-9 h-9 rounded-xl object-cover border border-line shrink-0"
                                          />
                                        ) : (
                                          <div className="w-9 h-9 rounded-xl bg-surface-raised border border-line flex items-center justify-center font-display text-xs font-bold text-ink-muted shrink-0">
                                            {match.opponent.slice(0, 2).toUpperCase()}
                                          </div>
                                        )
                                      ) : (
                                        <div className="w-9 h-9 rounded-xl bg-surface-elevated border border-line flex items-center justify-center shrink-0">
                                          <span
                                            className={`w-2.5 h-2.5 rounded-full ${EVENT_TYPE_DOT_CLASS[match.type]}`}
                                          />
                                        </div>
                                      )}

                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm sm:text-base font-semibold text-ink truncate">
                                          {vs ? (
                                            <>
                                              {teamTag}{' '}
                                              <span className="text-ink-subtle font-normal">vs</span>{' '}
                                              {match.opponent}
                                            </>
                                          ) : (
                                            match.opponent
                                          )}
                                        </p>
                                        <p className="text-[11px] text-ink-muted truncate mt-0.5 flex items-center gap-1.5">
                                          <span className={`font-medium ${EVENT_TYPE_TEXT_CLASS[match.type]}`}>
                                            {matchTypeLabel(match.type)}
                                          </span>
                                          {vs && <span>· {match.format}</span>}
                                          {match.mapLabel && <span>· {match.mapLabel}</span>}
                                        </p>
                                      </div>
                                    </button>

                                    <div className="flex items-center gap-3 shrink-0">
                                      {vs && (
                                        <button
                                          type="button"
                                          onClick={() => setProfileOpponent(match.opponent)}
                                          className="hidden sm:inline-flex items-center gap-1 text-[11px] text-ink-subtle hover:text-[var(--brand-accent)] transition-colors cursor-pointer"
                                          title={t('opponent.matchHistory')}
                                        >
                                          H2H
                                          <ExternalLink className="w-3 h-3" />
                                        </button>
                                      )}

                                      <div className="text-right shrink-0">
                                        {completed &&
                                        match.ourScore != null &&
                                        match.opponentScore != null ? (
                                          <>
                                            <p className="font-mono-tabular text-base font-bold text-ink">
                                              <span className={match.result === 'win' ? 'text-emerald-600 dark:text-[#4ADE80]' : ''}>
                                                {match.ourScore}
                                              </span>
                                              <span className="text-ink-subtle mx-0.5">:</span>
                                              <span className={match.result === 'loss' ? 'text-red-600 dark:text-[#FCA5A5]' : ''}>
                                                {match.opponentScore}
                                              </span>
                                            </p>
                                            <p
                                              className={`text-[11px] font-medium ${
                                                match.result === 'win'
                                                  ? 'text-emerald-600 dark:text-[#4ADE80]'
                                                  : match.result === 'loss'
                                                    ? 'text-red-600 dark:text-[#FCA5A5]'
                                                    : 'text-ink-muted'
                                              }`}
                                            >
                                              {match.result === 'win'
                                                ? t('matches.resultWin')
                                                : match.result === 'loss'
                                                  ? t('matches.resultLoss')
                                                  : t('matches.resultDraw')}
                                            </p>
                                          </>
                                        ) : (
                                          <>
                                            <p className="font-mono-tabular text-sm font-semibold text-ink">
                                              {ready}/{mainRoster.length}
                                            </p>
                                            <p className="text-[11px] text-ink-subtle">{copy.readyShort}</p>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {match.playedMaps && match.playedMaps.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-line sm:pl-14">
                                      {match.playedMaps.map((pm, idx) => (
                                        <span
                                          key={`${pm.mapId}-${idx}`}
                                          className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-md bg-inset border border-line text-ink-muted"
                                        >
                                          {mapNameById[pm.mapId] ?? pm.mapId}{' '}
                                          <strong
                                            className={
                                              pm.ourScore > pm.opponentScore
                                                ? 'text-emerald-600 dark:text-[#4ADE80]'
                                                : pm.ourScore < pm.opponentScore
                                                  ? 'text-red-600 dark:text-[#FCA5A5]'
                                                  : 'text-ink'
                                            }
                                          >
                                            {pm.ourScore}:{pm.opponentScore}
                                          </strong>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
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
                    title={copy.reminderTitle}
                    titleId="reminder-modal-title"
                    onClose={() => setIsReminderOpen(false)}
                  >
                    <div className="space-y-4">
                      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed bg-surface-elevated border border-line rounded-xl p-4 text-ink">
                        {reminderText}
                      </pre>
                      <div className="flex gap-2.5 pt-2">
                        <Button
                          variant="secondary"
                          size="lg"
                          onClick={() => setIsReminderOpen(false)}
                        >
                          {t('common.close')}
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
                              {t('common.copied')}
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              {copy.copyForTg}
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

      {/* Opponent Profile & Head-to-Head Modal */}
      {profileOpponent && (
        <OpponentProfileModal
          opponentName={profileOpponent}
          matches={matches}
          maps={maps}
          onSelectMatch={onSelectMatch}
          onClose={() => setProfileOpponent(null)}
        />
      )}

      {/* Substitution Picker Modal */}
      {subTargetPlayer && featuredMatch && (
        <ModalSheet
          title={copy.subTitle}
          titleId="sub-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setSubTargetPlayer(null)}
        >
          <p className="text-xs text-ink-muted mb-4">
            {copy.subPrompt} <strong className="text-ink">{subTargetPlayer.nick}</strong>:
          </p>
          <ul className="divide-y divide-line border-y border-line">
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
                    className="w-full min-h-[54px] flex items-center justify-between gap-3 py-2.5 px-2 text-left hover:bg-hover rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar nick={benchPlayer.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                      <div>
                        <p className="text-sm font-semibold text-ink">{benchPlayer.nick}</p>
                        <p className="text-xs text-ink-subtle">{benchPlayer.role}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold ${getStatusColorClass(status)}`}>
                      {rsvpLabels[status]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </ModalSheet>
      )}

      {/* Result / Notes Modal */}
      {resultTarget && (
        <ModalSheet
          title={isVersusEvent(resultTarget.type) ? `${t('matches.resultModalTitle')} · ${resultTarget.opponent}` : resultTarget.opponent}
          titleId="result-modal-title"
          onClose={() => setResultTarget(null)}
        >
          <form onSubmit={handleSaveResult} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="res-status" className="text-xs font-medium text-ink-muted block">
                {copy.statusLabel}
              </label>
              <select
                id="res-status"
                value={resStatus}
                onChange={(e) => setResStatus(e.target.value as MatchStatus)}
                className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
              >
                <option value="completed">{t('matches.completed')}</option>
                <option value="upcoming">{t('matches.upcoming')}</option>
              </select>
            </div>

            {resStatus === 'completed' && isVersusEvent(resultTarget.type) && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="res-our" className="text-xs font-medium text-ink-muted block">
                      {t('matches.scoreOur')}
                    </label>
                    <input
                      id="res-our"
                      type="number"
                      min={0}
                      max={99}
                      value={resOurScore}
                      onFocus={scrollFieldIntoView}
                      onChange={(e) => setResOurScore(e.target.value)}
                      className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="res-opp" className="text-xs font-medium text-ink-muted block">
                      {t('matches.scoreEnemy')}
                    </label>
                    <input
                      id="res-opp"
                      type="number"
                      min={0}
                      max={99}
                      value={resOppScore}
                      onFocus={scrollFieldIntoView}
                      onChange={(e) => setResOppScore(e.target.value)}
                      className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="res-outcome" className="text-xs font-medium text-ink-muted block">
                      {copy.outcomeLabel}
                    </label>
                    <select
                      id="res-outcome"
                      value={resOutcome}
                      onChange={(e) => setResOutcome(e.target.value as MatchResult)}
                      className="w-full min-h-[46px] px-2.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
                    >
                      <option value="win">{t('matches.resultWin')}</option>
                      <option value="loss">{t('matches.resultLoss')}</option>
                      <option value="draw">{t('matches.resultDraw')}</option>
                    </select>
                  </div>
                </div>

                {/* Played maps editor */}
                <div className="space-y-2.5 pt-2 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-ink-muted">
                      {copy.playedMapsHint}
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
                        {copy.addMap}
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
                        className="flex-1 min-h-[42px] px-2.5 bg-surface-elevated border border-line rounded-xl text-xs text-ink outline-none"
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
                        className="w-16 min-h-[42px] px-2 bg-surface-elevated border border-line rounded-xl text-xs font-mono-tabular text-center text-ink outline-none"
                      />
                      <span className="text-ink-subtle">:</span>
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
                        className="w-16 min-h-[42px] px-2 bg-surface-elevated border border-line rounded-xl text-xs font-mono-tabular text-center text-ink outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setResMaps((prev) => prev.filter((_, i) => i !== idx))}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label htmlFor="res-notes" className="text-xs font-medium text-ink-muted block">
                {copy.eventNote}
              </label>
              <textarea
                id="res-notes"
                rows={3}
                value={resNotes}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder={copy.eventNotePlaceholder}
                className="w-full p-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none resize-none"
              />
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setResultTarget(null)}
                className="flex-1"
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                {t('common.save')}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}

      {/* Add Bench Player Modal */}
      {isBenchModalOpen && (
        <ModalSheet
          title={copy.newBench}
          titleId="bench-modal-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsBenchModalOpen(false)}
        >
          <form onSubmit={handleCreateBenchPlayer} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="bench-nick" className="text-xs font-medium text-ink-muted block">
                {t('profile.nickname')}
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
                placeholder={t('profile.nicknamePlaceholder')}
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none"
              />
              {benchError && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{benchError}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bench-role" className="text-xs font-medium text-ink-muted block">
                {t('team.gameRole')}
              </label>
              <select
                id="bench-role"
                value={benchRole}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setBenchRole(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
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
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                {t('common.add')}
              </Button>
            </div>
          </form>
        </ModalSheet>
      )}

      {/* Add Match / Event Modal */}
      {isAddModalOpen && (
        <ModalSheet
          title={t('matches.newEvent')}
          titleId="add-match-title"
          onClose={onCloseAddModal}
        >
          <form onSubmit={handleCreateMatch} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-type" className="text-xs font-medium text-ink-muted block">
                  {t('matches.eventType')}
                </label>
                <select
                  id="match-type"
                  value={type}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setType(e.target.value as MatchType)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
                >
                  {ALL_EVENT_TYPES.map((tItem) => (
                    <option key={tItem} value={tItem}>
                      {matchTypeLabel(tItem)}
                    </option>
                  ))}
                </select>
              </div>
              {isVersusEvent(type) && (
                <div className="space-y-1.5">
                  <label htmlFor="match-format" className="text-xs font-medium text-ink-muted block">
                    {t('matches.format')}
                  </label>
                  <select
                    id="match-format"
                    value={format}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setFormat(e.target.value as MatchFormat)}
                    className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
                  >
                    <option value="BO1">BO1</option>
                    <option value="BO3">BO3</option>
                    <option value="BO5">BO5</option>
                    <option value="2 карты">2 maps</option>
                    <option value="3 карты">3 maps</option>
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-opponent" className="text-xs font-medium text-ink-muted block">
                {isVersusEvent(type) ? t('matches.opponent') : copy.eventName}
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
                placeholder={
                  isVersusEvent(type) ? t('matches.opponentPlaceholder') : copy.eventPlaceholder
                }
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none"
              />
              {formError && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{formError}</p>}
            </div>

            {isVersusEvent(type) && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink-muted block">
                  {copy.opponentLogo} ({t('common.optional')})
                </label>
                <div className="flex items-center gap-2.5">
                  {opponentLogoUrl ? (
                    <img
                      src={opponentLogoUrl}
                      alt={copy.opponentLogo}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-xl object-cover border border-line shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-surface-elevated border border-line flex items-center justify-center text-xs font-bold text-ink-subtle shrink-0">
                      {(opponent || 'VS').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-line bg-surface-elevated hover:bg-surface-raised text-xs font-medium text-ink cursor-pointer transition-colors shrink-0">
                    <Upload className="w-3.5 h-3.5 brand-text" />
                    {copy.upload}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleOpponentLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {opponentLogoUrl && (
                    <Button variant="ghost" size="sm" onClick={() => setOpponentLogoUrl('')}>
                      {copy.remove}
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="match-date" className="text-xs font-medium text-ink-muted block">
                  {t('matches.date')}
                </label>
                <input
                  id="match-date"
                  type="date"
                  value={dateISO}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="match-time" className="text-xs font-medium text-ink-muted block">
                  {t('matches.time')}
                </label>
                <input
                  id="match-time"
                  type="time"
                  value={time}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-maps" className="text-xs font-medium text-ink-muted block">
                {isVersusEvent(type) ? copy.mapsOrEvent : copy.mapOrTopic}
              </label>
              <input
                id="match-maps"
                type="text"
                value={mapLabel}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setMapLabel(e.target.value)}
                placeholder="Mirage / Ancient"
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-notes" className="text-xs font-medium text-ink-muted block">
                {t('matches.comment')} ({t('common.optional')})
              </label>
              <textarea
                id="match-notes"
                rows={2}
                value={notes}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={copy.eventNotePlaceholder}
                className="w-full p-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none resize-none"
              />
            </div>

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={onCloseAddModal}
                className="flex-1"
              >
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
