import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Upload,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  UserPlus,
  Link2,
  Send,
  ShieldCheck,
  ArrowUpDown,
  Palette,
  AlertTriangle,
  Lock,
  BarChart3,
  Image as ImageIcon,
  Sun,
  Moon,
  Monitor,
  Globe,
} from 'lucide-react';
import {
  PLAYER_ROLES,
  type AppConfig,
  type LeetifyPlayerSummary,
  type TaskCategory,
  type TaskStatus,
  type TeamDetail,
  type TeamMember,
  type TeamRole,
  type TeamSummary,
} from '../types';
import { api } from '../lib/api';
import { compressBannerFile, compressLogoFile } from '../lib/imageUpload';
import {
  buildPaletteFromHex,
  extractPaletteFromLogo,
  PRESET_BRAND_COLORS,
} from '../lib/colorTheme';
import {
  computeAverage,
  extractSteamId64Input,
  formatDateTime,
  formatDecimal,
  formatLeetifyRating,
  formatPercent,
  formatPremierRating,
  getLeetifyRatingColorClass,
  getPremierColorClass,
  isValidSteamId64Client,
} from '../lib/leetifyFormat';
import { getLangNativeName, LANG_OPTIONS } from '../lib/i18n';
import { usePreferences } from '../contexts/PreferencesContext';
import { TeamBanner } from './TeamBanner';
import { TeamLogo } from './TeamLogo';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { PlayerLeetifyModal } from './PlayerLeetifyModal';
import { SteamIdModal } from './SteamIdModal';
import { AnalyticsCenter } from './AnalyticsCenter';
import { TasksPanel } from './TasksPanel';
import { AnimatedNumber, Button, PlayerAvatar, SurfaceCard } from './ui';

export type SettingsSubTab = 'profile' | 'roster' | 'stats' | 'tasks' | 'invites' | 'settings';

interface TeamSettingsViewProps {
  team: TeamDetail;
  config: AppConfig | null;
  initialSubTab?: SettingsSubTab;
  onTeamUpdated: (team: TeamDetail, teams?: TeamSummary[]) => void;
  onOpenCreateTeam: () => void;
  onOpenJoinTeam: () => void;
  onToast: (msg: string) => void;
}

export function TeamSettingsView({
  team,
  config,
  initialSubTab,
  onTeamUpdated,
  onOpenCreateTeam,
  onOpenJoinTeam,
  onToast,
}: TeamSettingsViewProps) {
  const {
    t,
    lang,
    resolvedTheme,
    themePref,
    setThemePref,
    systemTheme,
    langPref,
    setLangPref,
    deviceLang,
  } = usePreferences();

  const isManager = team.myRole === 'manager';
  const canEditRoster =
    team.myRole === 'manager' || team.myRole === 'coach' || team.myRole === 'captain';

  const [subTab, setSubTab] = useState<SettingsSubTab>(initialSubTab ?? 'profile');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const roleLabel = (role: TeamRole): string => {
    switch (role) {
      case 'manager':
        return t('role.manager');
      case 'coach':
        return t('role.coach');
      case 'captain':
        return t('role.captain');
      default:
        return t('role.player');
    }
  };

  const copy = useMemo(() => {
    if (lang === 'en') {
      return {
        subProfile: 'Profile',
        subTasks: 'Tasks',
        newTeamBtn: '+ New team',
        bgImage: 'Workspace background',
        bgActive: 'Active',
        bgDefault: 'Clean neutral surface',
        bgUpload: 'Upload background',
        bgReplace: 'Replace background',
        bgHint: 'Softly tinted to preserve text readability.',
        bannerLoaded: 'Uploaded',
        bannerDefault: 'Adaptive neutral gradient',
        bannerReplace: 'Replace banner',
        bannerHint: 'Displayed at the top of HQ and team profile.',
        colorsTitle: 'Brand colors & gradients',
        manual: 'Manual',
        neutral: 'Neutral',
        custom: 'Custom',
        mainSquad: 'Main',
        benchSquad: 'Bench',
        toMain: 'To main',
        toBench: 'To bench',
        attendance: 'Attendance',
        actions: 'Actions',
        addPlayer: 'Add player',
        rosterSub: 'CS2 in-game role and platform permissions are managed separately.',
        leetifyTitle: 'Player stats · Leetify',
        leetifySub: 'Official Leetify Public CS API data. Tap a player for charts and match history.',
        teamAverage: 'Team average',
        teamSummary: 'Team summary',
        manualStats: 'Manual record & league',
        streak: 'Streak',
        leagueLabel: 'League / tournament',
        leaguePlaceholder: 'e.g. Open qualifiers',
        autoFromCompleted: (n: number) => `Calculated automatically from ${n} completed matches.`,
        manualFallback: 'No completed matches recorded yet — using manual values.',
        tgGroupTitle: 'Telegram group & bot',
        linked: 'Linked',
        unlinked: 'Not linked',
        tgChatId: 'Telegram group Chat ID',
        tgGroupName: 'Group display name',
        saveGroup: 'Save group link',
        tgNote:
          'Telegram Bot API does not allow listing all members of a group automatically. Players join via invite link, Mini App join button, or your Python bot registration command.',
        showBotApi: 'Show endpoints for bot.py',
        hideBotApi: 'Hide bot.py API',
        inviteHint:
          'Generating a new code immediately invalidates the old code and links. Players joining via invite receive the Player role.',
        inviteReadonly:
          'You can copy the code and join links. Only the team manager can regenerate codes or disable invites.',
        inviteRestrictedTitle: 'Team staff only',
        inviteRestrictedSub: 'Invite codes and join links are visible to Manager, Coach, and Captain.',
        privateLabel: 'Private',
        notFoundLabel: 'Not found',
        rateLimitLabel: 'API limit',
      };
    }
    if (lang === 'uk') {
      return {
        subProfile: 'Профіль',
        subTasks: 'Задачі',
        newTeamBtn: '+ Нова команда',
        bgImage: 'Фонове зображення',
        bgActive: 'Активно',
        bgDefault: 'Чиста нейтральна поверхня',
        bgUpload: 'Завантажити фон',
        bgReplace: 'Замінити фон',
        bgHint: 'Мʼяко приглушується для збереження читабельності тексту.',
        bannerLoaded: 'Завантажено',
        bannerDefault: 'Адаптивний градієнт',
        bannerReplace: 'Замінити банер',
        bannerHint: 'Відображається у шапці штабу та профілю команди.',
        colorsTitle: 'Фірмові кольори та градієнти',
        manual: 'Вручну',
        neutral: 'Нейтральний',
        custom: 'Свій',
        mainSquad: 'Основа',
        benchSquad: 'Запас',
        toMain: 'В основу',
        toBench: 'В запас',
        attendance: 'Явка',
        actions: 'Дії',
        addPlayer: 'Додати гравця',
        rosterSub: 'Ігрова роль у CS2 та права доступу на платформі розділені.',
        leetifyTitle: 'Статистика гравців · Leetify',
        leetifySub: 'Офіційні дані Leetify Public CS API. Натисніть на гравця для графіків та історії матчів.',
        teamAverage: 'Середнє по команді',
        teamSummary: 'Зведення команди',
        manualStats: 'Ручні показники та турнір',
        streak: 'Серія',
        leagueLabel: 'Ліга / турнір',
        leaguePlaceholder: 'Наприклад: відкриті кваліфікації',
        autoFromCompleted: (n: number) => `Розраховано автоматично за ${n} завершеними матчами.`,
        manualFallback: 'Завершених матчів поки немає — використовуються ручні значення.',
        tgGroupTitle: 'Telegram-група та бот',
        linked: 'Привʼязана',
        unlinked: 'Не привʼязана',
        tgChatId: 'Chat ID Telegram-групи',
        tgGroupName: 'Назва групи (для відображення)',
        saveGroup: 'Зберегти привʼязку групи',
        tgNote:
          'Telegram Bot API не дозволяє автоматично отримати список усіх учасників групи. Гравці приєднуються через посилання-запрошення, кнопку в Mini App або команду бота.',
        showBotApi: 'Показати ендпоїнти для bot.py',
        hideBotApi: 'Сховати API для bot.py',
        inviteHint:
          'Після генерації нового коду старий код і посилання перестануть працювати. Нові учасники отримують роль «Гравець».',
        inviteReadonly:
          'Ви можете копіювати код і посилання. Генерувати новий код та вимикати запрошення може лише менеджер.',
        inviteRestrictedTitle: 'Доступно лише керівництву команди',
        inviteRestrictedSub: 'Код запрошення та посилання бачать менеджер, тренер і капітан.',
        privateLabel: 'Приватний',
        notFoundLabel: 'Не знайдено',
        rateLimitLabel: 'Ліміт API',
      };
    }
    if (lang === 'de') {
      return {
        subProfile: 'Profil',
        subTasks: 'Aufgaben',
        newTeamBtn: '+ Neues Team',
        bgImage: 'Hintergrundbild',
        bgActive: 'Aktiv',
        bgDefault: 'Neutrale Oberfläche',
        bgUpload: 'Hintergrund hochladen',
        bgReplace: 'Hintergrund ersetzen',
        bgHint: 'Sanft abgetönt für optimale Lesbarkeit.',
        bannerLoaded: 'Hochgeladen',
        bannerDefault: 'Adaptiver Verlauf',
        bannerReplace: 'Banner ersetzen',
        bannerHint: 'Wird im Header des HQ und Teamprofils angezeigt.',
        colorsTitle: 'Markenfarben & Verläufe',
        manual: 'Manuell',
        neutral: 'Neutral',
        custom: 'Eigene',
        mainSquad: 'Stamm',
        benchSquad: 'Bank',
        toMain: 'In Stamm',
        toBench: 'Auf Bank',
        attendance: 'Anwesenheit',
        actions: 'Aktionen',
        addPlayer: 'Spieler hinzufügen',
        rosterSub: 'CS2-Rolle im Spiel und Plattform-Rechte werden getrennt verwaltet.',
        leetifyTitle: 'Spieler-Stats · Leetify',
        leetifySub: 'Offizielle Leetify Public CS API. Spieler antippen für Charts & Match-Historie.',
        teamAverage: 'Team-Durchschnitt',
        teamSummary: 'Team-Bilanz',
        manualStats: 'Manuelle Bilanz & Liga',
        streak: 'Serie',
        leagueLabel: 'Liga / Turnier',
        leaguePlaceholder: 'z. B. Open Qualifier',
        autoFromCompleted: (n: number) => `Automatisch aus ${n} abgeschlossenen Matches berechnet.`,
        manualFallback: 'Noch keine abgeschlossenen Matches — manuelle Werte aktiv.',
        tgGroupTitle: 'Telegram-Gruppe & Bot',
        linked: 'Verknüpft',
        unlinked: 'Nicht verknüpft',
        tgChatId: 'Telegram-Gruppen Chat-ID',
        tgGroupName: 'Gruppenname (Anzeige)',
        saveGroup: 'Gruppenverknüpfung speichern',
        tgNote:
          'Die Telegram Bot API erlaubt kein automatisches Auslesen aller Gruppenmitglieder. Spieler treten über Einladungslink, Mini App oder Bot-Befehl bei.',
        showBotApi: 'Endpoints für bot.py anzeigen',
        hideBotApi: 'bot.py API ausblenden',
        inviteHint:
          'Ein neuer Code macht den alten sofort ungültig. Neue Mitglieder erhalten die Rolle „Spieler“.',
        inviteReadonly:
          'Du kannst Code und Links kopieren. Nur der Team-Manager kann Codes erneuern oder deaktivieren.',
        inviteRestrictedTitle: 'Nur für Teamleitung',
        inviteRestrictedSub: 'Einladungscode und Links sind für Manager, Coach und Kapitän sichtbar.',
        privateLabel: 'Privat',
        notFoundLabel: 'Nicht gefunden',
        rateLimitLabel: 'API-Limit',
      };
    }
    return {
      subProfile: 'Профиль',
      subTasks: 'Задачи',
      newTeamBtn: '+ Новая команда',
      bgImage: 'Фоновое изображение',
      bgActive: 'Активно',
      bgDefault: 'Чистая нейтральная поверхность',
      bgUpload: 'Загрузить фон',
      bgReplace: 'Заменить фон',
      bgHint: 'Мягко приглушается для сохранения читаемости текста.',
      bannerLoaded: 'Загружен',
      bannerDefault: 'Адаптивный градиент',
      bannerReplace: 'Заменить баннер',
      bannerHint: 'Отображается в шапке штаба и профиля команды.',
      colorsTitle: 'Фирменные цвета и градиенты',
      manual: 'Вручную',
      neutral: 'Нейтральный',
      custom: 'Свой',
      mainSquad: 'Основа',
      benchSquad: 'Запас',
      toMain: 'В основу',
      toBench: 'В запас',
      attendance: 'Явка',
      actions: 'Действия',
      addPlayer: 'Добавить игрока',
      rosterSub: 'Игровая роль в CS2 и права доступа в платформе разделены.',
      leetifyTitle: 'Статистика игроков · Leetify',
      leetifySub: 'Официальные данные Leetify Public CS API. Нажмите на игрока для графиков и истории матчей.',
      teamAverage: 'Среднее по команде',
      teamSummary: 'Сводка команды',
      manualStats: 'Ручные показатели и турнир',
      streak: 'Серия',
      leagueLabel: 'Лига / турнир',
      leaguePlaceholder: 'Например: открытые квалификации',
      autoFromCompleted: (n: number) => `Рассчитано автоматически по ${n} завершённым матчам.`,
      manualFallback: 'Завершённых матчей с результатами пока нет — используются значения ручного учёта.',
      tgGroupTitle: 'Telegram-группа и бот',
      linked: 'Привязана',
      unlinked: 'Не привязана',
      tgChatId: 'Chat ID Telegram-группы',
      tgGroupName: 'Название группы (для отображения)',
      saveGroup: 'Сохранить привязку группы',
      tgNote:
        'Telegram Bot API не позволяет автоматически получить полный список всех участников обычной группы. Игроки попадают в команду через ссылку-приглашение, кнопку вступления в Mini App или команду бота.',
      showBotApi: 'Показать эндпоинты для bot.py',
      hideBotApi: 'Скрыть API для bot.py',
      inviteHint:
        'После генерации нового кода старый код и прежние ссылки перестанут работать. Игроки, вступившие по приглашению, получают роль «Игрок».',
      inviteReadonly:
        'Вы можете копировать код и ссылки. Генерировать новый код и отключать приглашения может только менеджер команды.',
      inviteRestrictedTitle: 'Доступно только руководству команды',
      inviteRestrictedSub: 'Код приглашения и ссылки для вступления видят менеджер, тренер и капитан команды.',
      privateLabel: 'Приватный',
      notFoundLabel: 'Не найден',
      rateLimitLabel: 'Лимит API',
    };
  }, [lang]);

  const subTabs: { id: SettingsSubTab; label: string }[] = [
    { id: 'profile', label: copy.subProfile },
    { id: 'roster', label: t('team.tabRoster') },
    { id: 'stats', label: t('team.tabStats') },
    { id: 'tasks', label: copy.subTasks },
    { id: 'invites', label: t('team.tabInvites') },
    { id: 'settings', label: t('team.tabSettings') },
  ];

  // Identity & expanded adaptive brand state
  const [name, setName] = useState(team.name);
  const [tag, setTag] = useState(team.tag);
  const [logoUrl, setLogoUrl] = useState<string | null>(team.logoUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(team.bannerUrl ?? null);
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(team.backgroundUrl ?? null);
  const [brandColor, setBrandColor] = useState<string | null>(team.brandColor ?? null);
  const [brandColorSecondary, setBrandColorSecondary] = useState<string | null>(
    team.brandColorSecondary ?? null
  );
  const [gradientIntensity, setGradientIntensity] = useState<number>(
    typeof team.gradientIntensity === 'number' ? team.gradientIntensity : 55
  );
  const [autoLogoHex, setAutoLogoHex] = useState<string | null>(null);
  const [autoLogoSecondaryHex, setAutoLogoSecondaryHex] = useState<string | null>(null);
  const [savingIdentity, setSavingIdentity] = useState(false);

  // Stats form
  const [wins, setWins] = useState(String(team.stats.wins));
  const [losses, setLosses] = useState(String(team.stats.losses));
  const [streak, setStreak] = useState(String(team.stats.streak));
  const [tournamentNote, setTournamentNote] = useState(team.stats.tournamentNote);
  const [savingStats, setSavingStats] = useState(false);

  // Telegram group form
  const [tgGroupId, setTgGroupId] = useState(team.telegramGroupId ?? '');
  const [tgGroupTitle, setTgGroupTitle] = useState(team.telegramGroupTitle ?? '');
  const [savingTg, setSavingTg] = useState(false);

  // Add member modal
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [newNick, setNewNick] = useState('');
  const [newGameRole, setNewGameRole] = useState<string>(PLAYER_ROLES[5]);
  const [newTeamRole, setNewTeamRole] = useState<TeamRole>('player');
  const [newSquad, setNewSquad] = useState<'main' | 'bench'>('bench');
  const [newTgUsername, setNewTgUsername] = useState('');
  const [newSteamId64, setNewSteamId64] = useState('');

  // Leetify statistics state
  const [leetifyMap, setLeetifyMap] = useState<Record<string, LeetifyPlayerSummary>>({});
  const [leetifyConfigured, setLeetifyConfigured] = useState<boolean>(
    config?.leetifyConfigured ?? true
  );
  const [leetifyLoading, setLeetifyLoading] = useState(false);
  const [leetifyRefreshing, setLeetifyRefreshing] = useState(false);
  const [leetifyFetchedAt, setLeetifyFetchedAt] = useState<string | null>(null);
  const [leetifyLoadedOnce, setLeetifyLoadedOnce] = useState(false);
  const [leetifyError, setLeetifyError] = useState<string | null>(null);

  const [selectedLeetifyMemberId, setSelectedLeetifyMemberId] = useState<string | null>(null);
  const [steamEditMember, setSteamEditMember] = useState<TeamMember | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rotatingInvite, setRotatingInvite] = useState(false);
  const [togglingInvite, setTogglingInvite] = useState(false);
  const [error, setError] = useState('');
  const [showBotApiDocs, setShowBotApiDocs] = useState(false);

  const loadLeetifyTeam = useCallback(
    async (force = false) => {
      if (force) setLeetifyRefreshing(true);
      else setLeetifyLoading(true);
      setLeetifyError(null);

      try {
        const res = await api.getTeamLeetify(team.id, force);
        setLeetifyConfigured(res.configured);
        setLeetifyFetchedAt(res.fetchedAt);
        const nextMap: Record<string, LeetifyPlayerSummary> = {};
        for (const p of res.players) {
          nextMap[p.memberId] = p;
        }
        setLeetifyMap(nextMap);
        setLeetifyLoadedOnce(true);

        if (force) {
          const hasAnyCooldown = res.players.some(
            (p) => p.cached && p.cooldownRemainingSec > 0 && !p.stale && p.steamId64
          );
          if (!res.configured) {
            onToast('LEETIFY_API_KEY is not configured');
          } else if (hasAnyCooldown) {
            const maxSec = Math.max(
              ...res.players.map((p) => (p.cached ? p.cooldownRemainingSec : 0))
            );
            onToast(
              lang === 'en'
                ? `Using cache. Retry in ${maxSec}s.`
                : lang === 'de'
                  ? `Cache aktiv. Erneut in ${maxSec}s.`
                  : lang === 'uk'
                    ? `Використовується кеш. Оновлення через ${maxSec} сек.`
                    : `Используется кеш. Обновление через ${maxSec} сек.`
            );
          } else {
            onToast(t('app.toast.leetifySynced'));
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : t('leetify.noData');
        setLeetifyError(msg);
        if (force) onToast(msg);
      } finally {
        setLeetifyLoading(false);
        setLeetifyRefreshing(false);
      }
    },
    [team.id, onToast, lang, t]
  );

  useEffect(() => {
    if (subTab === 'stats' && !leetifyLoadedOnce && !leetifyLoading) {
      loadLeetifyTeam(false);
    }
  }, [subTab, leetifyLoadedOnce, leetifyLoading, loadLeetifyTeam]);

  const selectedLeetifyMember = useMemo(
    () => team.members.find((m) => m.id === selectedLeetifyMemberId) ?? null,
    [team.members, selectedLeetifyMemberId]
  );

  const canEditMemberSteam = (member: TeamMember) =>
    canEditRoster || member.id === team.myMemberId;

  const teamLeetifyAverages = useMemo(() => {
    const okPlayers = team.members
      .map((m) => leetifyMap[m.id])
      .filter((p): p is LeetifyPlayerSummary => Boolean(p && p.status === 'ok'));
    if (okPlayers.length === 0) return null;
    return {
      count: okPlayers.length,
      premier: computeAverage(okPlayers.map((p) => (p.premier && p.premier > 0 ? p.premier : null))),
      leetifyRating: computeAverage(okPlayers.map((p) => p.leetifyRating)),
      aim: computeAverage(okPlayers.map((p) => p.aim)),
      positioning: computeAverage(okPlayers.map((p) => p.positioning)),
      utility: computeAverage(okPlayers.map((p) => p.utility)),
      kd: computeAverage(okPlayers.map((p) => p.kd)),
      adr: computeAverage(okPlayers.map((p) => p.adr)),
      winrate: computeAverage(okPlayers.map((p) => p.winrate)),
    };
  }, [team.members, leetifyMap]);

  useEffect(() => {
    let active = true;
    if (!logoUrl) {
      setAutoLogoHex(null);
      setAutoLogoSecondaryHex(null);
      return;
    }
    extractPaletteFromLogo(logoUrl).then((res) => {
      if (!active) return;
      setAutoLogoHex(res?.primary ?? null);
      setAutoLogoSecondaryHex(res?.secondary ?? null);
    });
    return () => {
      active = false;
    };
  }, [logoUrl]);

  const effectiveHex = brandColor ?? autoLogoHex;
  const effectiveSecondaryHex =
    brandColorSecondary ?? (brandColor ? undefined : autoLogoSecondaryHex ?? undefined);
  const effectivePreview = effectiveHex
    ? buildPaletteFromHex(effectiveHex, effectiveSecondaryHex, gradientIntensity, resolvedTheme)
    : null;

  const mainCount = team.members.filter((m) => m.squad === 'main').length;

  const completedSummary = useMemo(() => {
    const completed = team.matches.filter((m) => m.status === 'completed');
    if (completed.length === 0) return null;
    const w = completed.filter((m) => m.result === 'win').length;
    const l = completed.filter((m) => m.result === 'loss').length;
    const d = completed.filter((m) => m.result === 'draw').length;
    const total = w + l;
    return { count: completed.length, w, l, d, winrate: total > 0 ? Math.round((w / total) * 100) : 0 };
  }, [team.matches]);

  const getPlayerAttendance = (memberId: string): string => {
    const recorded = team.matches.filter(
      (m) => m.responses[memberId] && m.responses[memberId] !== 'pending'
    );
    if (recorded.length === 0) return '—';
    const positive = recorded.filter(
      (m) => m.responses[memberId] === 'ready' || m.responses[memberId] === 'late'
    ).length;
    return `${Math.round((positive / recorded.length) * 100)}%`;
  };

  const webInviteLink =
    team.inviteCode && typeof window !== 'undefined'
      ? `${window.location.origin}/?invite=${team.inviteCode}`
      : '';
  const tgInviteLink =
    team.inviteCode && config?.botUsername
      ? `https://t.me/${config.botUsername}?startapp=join_${team.inviteCode}`
      : '';

  const copyValue = async (key: string, value: string, label: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopiedKey(key);
      onToast(label);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!copied) throw new Error('execCommand copy failed');
        setCopiedKey(key);
        onToast(label);
        window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
      } catch {
        onToast(t('app.toast.saveError'));
      }
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressLogoFile(file);
      setLogoUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressBannerFile(file, 1280, 540);
      setBannerUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleBackgroundUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressBannerFile(file, 1280, 720);
      setBackgroundUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveIdentity = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingIdentity(true);
    try {
      const res = await api.updateTeam(team.id, {
        name: name.trim(),
        tag: tag.trim().toUpperCase(),
        logoUrl,
        bannerUrl,
        backgroundUrl,
        brandColor,
        brandColorSecondary,
        gradientIntensity,
      });
      onTeamUpdated(res.team, res.teams);
      onToast(t('app.toast.teamSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleSaveStats = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingStats(true);
    try {
      const res = await api.updateStats(team.id, {
        wins: Number(wins) || 0,
        losses: Number(losses) || 0,
        streak: Number(streak) || 0,
        tournamentNote: tournamentNote.trim(),
      });
      onTeamUpdated(res.team);
      onToast(t('app.toast.teamSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setSavingStats(false);
    }
  };

  const handleSaveTelegramGroup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingTg(true);
    try {
      const res = await api.updateTeam(team.id, {
        telegramGroupId: tgGroupId.trim(),
        telegramGroupTitle: tgGroupTitle.trim(),
      });
      onTeamUpdated(res.team, res.teams);
      onToast(t('app.toast.teamSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setSavingTg(false);
    }
  };

  const handleRotateInvite = async () => {
    if (rotatingInvite) return;
    setError('');
    setRotatingInvite(true);
    try {
      const res = await api.rotateInvite(team.id);
      onTeamUpdated(res.team);
      onToast(t('app.toast.inviteRegenerated'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setRotatingInvite(false);
    }
  };

  const handleToggleInvite = async () => {
    if (togglingInvite) return;
    setError('');
    setTogglingInvite(true);
    try {
      const res = await api.updateTeam(team.id, {
        inviteEnabled: !team.inviteEnabled,
      });
      onTeamUpdated(res.team, res.teams);
      onToast(res.team.inviteEnabled ? t('app.toast.inviteToggledOn') : t('app.toast.inviteToggledOff'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setTogglingInvite(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: TeamRole) => {
    setError('');
    try {
      const res = await api.updateMember(team.id, memberId, { teamRole: role });
      onTeamUpdated(res.team, res.teams);
      onToast(`${roleLabel(role)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    }
  };

  const handleSquadToggle = async (memberId: string, nextSquad: 'main' | 'bench') => {
    setError('');
    try {
      const res = await api.updateMember(team.id, memberId, { squad: nextSquad });
      onTeamUpdated(res.team, res.teams);
      onToast(nextSquad === 'main' ? copy.mainSquad : copy.benchSquad);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError('');
    try {
      const res = await api.removeMember(team.id, memberId);
      onTeamUpdated(res.team, res.teams);
      onToast(t('app.toast.memberRemoved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.deleteError'));
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!newNick.trim()) {
      setError(t('profile.nicknamePlaceholder'));
      return;
    }
    const cleanedSteam = extractSteamId64Input(newSteamId64);
    if (cleanedSteam && !isValidSteamId64Client(cleanedSteam)) {
      setError(t('steam.invalid'));
      return;
    }

    setError('');
    try {
      const res = await api.addMember(team.id, {
        nick: newNick.trim(),
        gameRole: newGameRole,
        teamRole: isManager ? newTeamRole : 'player',
        squad: newSquad,
        telegramUsername: newTgUsername.trim().replace(/^@/, ''),
        steamId64: cleanedSteam || null,
      });
      onTeamUpdated(res.team);
      setNewNick('');
      setNewTgUsername('');
      setNewSteamId64('');
      setIsAddMemberOpen(false);
      setLeetifyLoadedOnce(false);
      onToast(t('app.toast.teamSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    }
  };

  const handleSaveSteamId = async (memberId: string, steamId64: string | null) => {
    const res = await api.updateMember(team.id, memberId, { steamId64 });
    onTeamUpdated(res.team, res.teams);
    onToast(t('app.toast.steamLinked'));
    if (steamId64) {
      try {
        const single = await api.getMemberLeetify(team.id, memberId, false);
        setLeetifyMap((prev) => ({
          ...prev,
          [memberId]: { ...single.player },
        }));
      } catch {
        setLeetifyLoadedOnce(false);
      }
    } else {
      setLeetifyMap((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
    }
  };

  const manualTotal = team.stats.wins + team.stats.losses;
  const manualWinRate =
    manualTotal > 0 ? Math.round((team.stats.wins / manualTotal) * 100) : 0;

  const openTasksCount = (team.tasks ?? []).filter((item) => item.status !== 'done').length;

  return (
    <div className="max-w-[1600px] mx-auto space-y-5">
      {/* Branded team header banner */}
      <TeamBanner
        name={name || team.name}
        tag={tag || team.tag}
        logoUrl={logoUrl}
        bannerUrl={bannerUrl}
        memberCount={team.members.length}
        mainCount={mainCount}
        tournamentNote={roleLabel(team.myRole)}
        rightSlot={
          <>
            <Button variant="secondary" size="sm" onClick={onOpenJoinTeam}>
              {t('nav.joinByCode')}
            </Button>
            <Button variant="primary" size="sm" onClick={onOpenCreateTeam}>
              {copy.newTeamBtn}
            </Button>
          </>
        }
      />

      {/* Sub-navigation tabs */}
      <div
        className="inline-flex items-center p-1 rounded-xl bg-surface border border-line overflow-x-auto max-w-full"
        role="tablist"
        aria-label={t('nav.team')}
      >
        {subTabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[38px] px-3.5 sm:px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active ? 'brand-bg' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
              {tab.id === 'roster' ? ` (${team.members.length})` : ''}
              {tab.id === 'tasks' && openTasksCount > 0 ? ` (${openTasksCount})` : ''}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/35 bg-red-500/10 text-xs text-red-600 dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* SUB-TAB: PROFILE & BRANDING */}
      {subTab === 'profile' && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <h2 className="font-display text-2xl font-semibold text-ink">
              {t('team.brandingTitle')}
            </h2>
            <button
              type="button"
              onClick={() => copyValue('team-id', team.id, t('app.toast.copied'))}
              className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-ink-muted hover:text-ink cursor-pointer"
            >
              {copiedKey === 'team-id' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{team.id}</span>
            </button>
          </div>

          <form onSubmit={handleSaveIdentity} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative shrink-0 self-start">
                <TeamLogo
                  name={name}
                  tag={tag}
                  logoUrl={logoUrl}
                  sizeClass="w-16 h-16"
                  textClass="text-2xl"
                  roundedClass="rounded-2xl"
                />
                {effectivePreview && (
                  <span
                    style={{ backgroundColor: effectivePreview.accent }}
                    className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-surface shadow"
                  />
                )}
              </div>
              {isManager ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-line bg-surface-elevated hover:bg-surface-raised text-xs font-medium text-ink cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      {t('team.uploadLogo')}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {logoUrl && (
                      <Button variant="danger" size="sm" onClick={() => setLogoUrl(null)}>
                        {t('team.removeLogo')}
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted">{t('onboarding.logoHint')}</p>
                </div>
              ) : (
                <p className="text-xs text-ink-muted">{t('team.onlyManagerEdit')}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="cfg-name" className="text-xs font-medium text-ink-muted block">
                  {t('team.teamName')}
                </label>
                <input
                  id="cfg-name"
                  type="text"
                  disabled={!isManager}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cfg-tag" className="text-xs font-medium text-ink-muted block">
                  {t('team.teamTag')}
                </label>
                <input
                  id="cfg-tag"
                  type="text"
                  disabled={!isManager}
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase())}
                  maxLength={8}
                  className="w-full min-h-[44px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular uppercase text-ink outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {/* Banner & Workspace Background Uploads */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-surface-elevated border border-line p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 brand-text" />
                    {t('team.banner')}
                  </span>
                  {bannerUrl && (
                    <span className="text-[11px] text-emerald-600 dark:text-[#4ADE80]">
                      {copy.bannerLoaded}
                    </span>
                  )}
                </div>
                {bannerUrl ? (
                  <div className="h-24 rounded-lg overflow-hidden border border-line bg-inset">
                    <img
                      src={bannerUrl}
                      alt={t('team.banner')}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                ) : (
                  <div className="h-24 rounded-lg border border-dashed border-line-strong bg-inset flex items-center justify-center text-xs text-ink-subtle">
                    {copy.bannerDefault}
                  </div>
                )}
                {isManager && (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-line bg-surface hover:bg-surface-raised text-xs font-medium text-ink cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      {bannerUrl ? copy.bannerReplace : t('team.uploadBanner')}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBannerUpload}
                        className="sr-only"
                      />
                    </label>
                    {bannerUrl && (
                      <Button variant="danger" size="sm" onClick={() => setBannerUrl(null)}>
                        {t('team.removeLogo')}
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-ink-subtle">{copy.bannerHint}</p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-line p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 brand-text" />
                    {copy.bgImage}
                  </span>
                  {backgroundUrl && (
                    <span className="text-[11px] text-emerald-600 dark:text-[#4ADE80]">
                      {copy.bgActive}
                    </span>
                  )}
                </div>
                {backgroundUrl ? (
                  <div className="h-24 rounded-lg overflow-hidden border border-line bg-inset relative">
                    <img
                      src={backgroundUrl}
                      alt={copy.bgImage}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center opacity-50"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  </div>
                ) : (
                  <div className="h-24 rounded-lg border border-dashed border-line-strong bg-inset flex items-center justify-center text-xs text-ink-subtle">
                    {copy.bgDefault}
                  </div>
                )}
                {isManager && (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-line bg-surface hover:bg-surface-raised text-xs font-medium text-ink cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      {backgroundUrl ? copy.bgReplace : copy.bgUpload}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBackgroundUpload}
                        className="sr-only"
                      />
                    </label>
                    {backgroundUrl && (
                      <Button variant="danger" size="sm" onClick={() => setBackgroundUrl(null)}>
                        {t('team.removeLogo')}
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-ink-subtle">{copy.bgHint}</p>
              </div>
            </div>

            {/* Brand Colors & Gradient Intensity */}
            <div className="rounded-xl bg-surface-elevated border border-line p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 brand-text" />
                  {copy.colorsTitle}
                </span>
                <div className="flex items-center gap-2">
                  {effectivePreview && (
                    <span
                      aria-hidden="true"
                      className="w-16 h-3 rounded-full border border-line-strong"
                      style={{
                        background: `linear-gradient(90deg, ${effectivePreview.accent}, ${effectivePreview.secondary})`,
                      }}
                    />
                  )}
                  <span className="text-[11px] text-ink-muted">
                    {brandColor || brandColorSecondary
                      ? copy.manual
                      : autoLogoHex
                        ? `${t('team.autoFromLogo')} (${autoLogoHex})`
                        : copy.neutral}
                  </span>
                </div>
              </div>

              {isManager && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>{t('team.primaryColor')}</span>
                      <span className="font-mono-tabular">
                        {brandColor ?? autoLogoHex ?? t('prefs.themeAuto')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESET_BRAND_COLORS.map((swatch) => {
                        const selected = brandColor?.toUpperCase() === swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            title={swatch.label}
                            onClick={() => setBrandColor(swatch.hex)}
                            style={{ backgroundColor: swatch.hex }}
                            className={`w-8 h-8 rounded-lg border transition-transform cursor-pointer ${
                              selected
                                ? 'scale-110 border-ink ring-2 ring-line-strong'
                                : 'border-line-strong hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label className="text-[11px] text-ink-muted inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                        <span>{copy.custom}</span>
                        <input
                          type="color"
                          value={brandColor ?? autoLogoHex ?? '#3B82F6'}
                          onChange={(e) => setBrandColor(e.target.value.toUpperCase())}
                          className="w-8 h-8 rounded-md bg-transparent border border-line-strong cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-line">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span>{t('team.secondaryColor')}</span>
                      <span className="font-mono-tabular">
                        {brandColorSecondary ?? autoLogoSecondaryHex ?? t('prefs.themeAuto')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESET_BRAND_COLORS.map((swatch) => {
                        const selected =
                          brandColorSecondary?.toUpperCase() === swatch.hex.toUpperCase();
                        return (
                          <button
                            key={`sec-${swatch.hex}`}
                            type="button"
                            title={swatch.label}
                            onClick={() => setBrandColorSecondary(swatch.hex)}
                            style={{ backgroundColor: swatch.hex }}
                            className={`w-8 h-8 rounded-lg border transition-transform cursor-pointer ${
                              selected
                                ? 'scale-110 border-ink ring-2 ring-line-strong'
                                : 'border-line-strong hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label className="text-[11px] text-ink-muted inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                        <span>{copy.custom}</span>
                        <input
                          type="color"
                          value={brandColorSecondary ?? autoLogoSecondaryHex ?? '#64748B'}
                          onChange={(e) => setBrandColorSecondary(e.target.value.toUpperCase())}
                          className="w-8 h-8 rounded-md bg-transparent border border-line-strong cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-line">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <label htmlFor="cfg-gradient-intensity">{t('team.gradientIntensity')}</label>
                      <span className="font-mono-tabular font-semibold text-ink">
                        {gradientIntensity}%
                      </span>
                    </div>
                    <input
                      id="cfg-gradient-intensity"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={gradientIntensity}
                      onChange={(e) => setGradientIntensity(Number(e.target.value))}
                      className="w-full accent-[var(--brand-accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setBrandColor(null);
                        setBrandColorSecondary(null);
                      }}
                    >
                      {t('team.autoFromLogo')}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {isManager && (
              <Button type="submit" variant="primary" size="md" disabled={savingIdentity}>
                {savingIdentity ? t('common.saving') : t('team.saveBranding')}
              </Button>
            )}
          </form>
        </SurfaceCard>
      )}

      {/* SUB-TAB: ROSTER (Mobile Card List + Desktop Table) */}
      {subTab === 'roster' && (
        <SurfaceCard className="rounded-2xl overflow-hidden">
          <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-line">
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                {t('team.tabRoster')}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">{copy.rosterSub}</p>
            </div>
            {canEditRoster && (
              <Button variant="primary" size="sm" onClick={() => setIsAddMemberOpen(true)}>
                <UserPlus className="w-3.5 h-3.5" />
                {copy.addPlayer}
              </Button>
            )}
          </div>

          {/* Mobile Roster Cards (<md) */}
          <ul className="md:hidden divide-y divide-line">
            {team.members.map((member) => {
              const isMe = member.id === team.myMemberId;
              const canEditSteam = canEditMemberSteam(member);
              return (
                <li key={member.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedLeetifyMemberId(member.id)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <PlayerAvatar nick={member.nick} sizeClass="w-10 h-10" textClass="text-xs" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">
                          {member.nick}
                          {isMe && (
                            <span className="text-[11px] font-medium brand-text ml-1.5">
                              {t('common.you')}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          {member.gameRole} ·{' '}
                          <span className={member.squad === 'main' ? 'brand-text font-medium' : ''}>
                            {member.squad === 'main' ? copy.mainSquad : copy.benchSquad}
                          </span>
                        </p>
                      </div>
                    </button>

                    <span className="font-mono-tabular text-xs text-ink-subtle shrink-0">
                      {copy.attendance}: <strong className="text-ink">{getPlayerAttendance(member.id)}</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isManager ? (
                      <select
                        aria-label={`${t('team.roleInTeam')} ${member.nick}`}
                        value={member.teamRole}
                        onChange={(e) => handleRoleChange(member.id, e.target.value as TeamRole)}
                        className="min-h-[38px] px-2.5 bg-surface-elevated border border-line rounded-lg text-xs font-medium text-ink outline-none cursor-pointer"
                      >
                        <option value="manager">{t('role.manager')}</option>
                        <option value="coach">{t('role.coach')}</option>
                        <option value="captain">{t('role.captain')}</option>
                        <option value="player">{t('role.player')}</option>
                      </select>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted bg-surface-elevated border border-line px-2.5 py-1.5 rounded-lg">
                        <ShieldCheck className="w-3 h-3" />
                        {roleLabel(member.teamRole)}
                      </span>
                    )}

                    {canEditSteam && (
                      <button
                        type="button"
                        onClick={() => setSteamEditMember(member)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-ink-muted hover:text-ink inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5 brand-text" />
                        {member.steamId64 ? `Steam …${member.steamId64.slice(-4)}` : t('team.linkSteam')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedLeetifyMemberId(member.id)}
                      className="min-h-[38px] px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 brand-text" />
                      Leetify
                    </button>

                    {canEditRoster && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSquadToggle(member.id, member.squad === 'main' ? 'bench' : 'main')
                        }
                        className="min-h-[38px] px-2.5 rounded-lg border border-line bg-surface-elevated text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowUpDown className="w-3 h-3 text-ink-muted" />
                        {member.squad === 'main' ? copy.toBench : copy.toMain}
                      </button>
                    )}

                    {isManager && !isMe && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        aria-label={`${t('team.removeMember')} ${member.nick}`}
                        className="min-h-[38px] min-w-[38px] ml-auto flex items-center justify-center rounded-lg text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Desktop Roster Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-inset text-[11px] font-medium text-ink-muted">
                  <th className="py-3 pl-5 pr-2 w-12" />
                  <th className="py-3 px-3">{t('profile.nickname')}</th>
                  <th className="py-3 px-3">{t('team.gameRole')}</th>
                  <th className="py-3 px-3">{t('team.tabRoster')}</th>
                  <th className="py-3 px-3">{t('team.roleInTeam')}</th>
                  <th className="py-3 px-3">SteamID64</th>
                  <th className="py-3 px-3 text-right">{copy.attendance}</th>
                  <th className="py-3 pl-3 pr-5 text-right">{copy.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {team.members.map((member) => {
                  const isMe = member.id === team.myMemberId;
                  const canEditSteam = canEditMemberSteam(member);
                  return (
                    <tr key={member.id} className="hover:bg-hover transition-colors">
                      <td className="py-3 pl-5 pr-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLeetifyMemberId(member.id)}
                          aria-label={member.nick}
                          className="cursor-pointer block"
                        >
                          <PlayerAvatar nick={member.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLeetifyMemberId(member.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-ink group-hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap">
                            {member.nick}
                            {isMe && (
                              <span className="text-[11px] font-medium brand-text ml-1.5">
                                {t('common.you')}
                              </span>
                            )}
                          </p>
                          {member.telegramUsername && (
                            <p className="text-[11px] text-ink-subtle font-mono-tabular">
                              @{member.telegramUsername}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink whitespace-nowrap">
                        {member.gameRole}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            member.squad === 'main' ? 'brand-text' : 'text-ink-muted'
                          }`}
                        >
                          {member.squad === 'main' ? copy.mainSquad : copy.benchSquad}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isManager ? (
                          <select
                            aria-label={`${t('team.roleInTeam')} ${member.nick}`}
                            value={member.teamRole}
                            onChange={(e) =>
                              handleRoleChange(member.id, e.target.value as TeamRole)
                            }
                            className="min-h-[34px] px-2.5 bg-surface-elevated border border-line rounded-lg text-xs font-medium text-ink outline-none cursor-pointer"
                          >
                            <option value="manager">{t('role.manager')}</option>
                            <option value="coach">{t('role.coach')}</option>
                            <option value="captain">{t('role.captain')}</option>
                            <option value="player">{t('role.player')}</option>
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted bg-surface-elevated border border-line px-2.5 py-1 rounded-lg">
                            <ShieldCheck className="w-3 h-3" />
                            {roleLabel(member.teamRole)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {member.steamId64 ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedLeetifyMemberId(member.id)}
                              className="text-xs font-mono-tabular text-ink-muted hover:text-[var(--brand-accent)] transition-colors cursor-pointer"
                            >
                              {member.steamId64.slice(-6)}
                            </button>
                            {canEditSteam && (
                              <button
                                type="button"
                                onClick={() => setSteamEditMember(member)}
                                aria-label={t('team.updateSteam')}
                                className="p-1 rounded-md text-ink-subtle hover:text-ink hover:bg-hover cursor-pointer"
                              >
                                <Link2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : canEditSteam ? (
                          <button
                            type="button"
                            onClick={() => setSteamEditMember(member)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium brand-text hover:underline cursor-pointer"
                          >
                            <Link2 className="w-3 h-3" />
                            {t('team.linkSteam')}
                          </button>
                        ) : (
                          <span className="text-xs text-ink-subtle">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                        {getPlayerAttendance(member.id)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedLeetifyMemberId(member.id)}
                            title={t('team.tabStats')}
                            aria-label={`${t('team.tabStats')} ${member.nick}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-line bg-surface-elevated hover:bg-surface-raised text-ink-muted hover:text-[var(--brand-accent)] cursor-pointer transition-colors"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                          </button>
                          {canEditRoster && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSquadToggle(
                                  member.id,
                                  member.squad === 'main' ? 'bench' : 'main'
                                )
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-line bg-surface-elevated hover:bg-surface-raised text-xs font-medium text-ink inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ArrowUpDown className="w-3 h-3 text-ink-muted" />
                              {member.squad === 'main' ? copy.toBench : copy.toMain}
                            </button>
                          )}
                          {isManager && !isMe && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member.id)}
                              aria-label={`${t('team.removeMember')} ${member.nick}`}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-ink-subtle hover:text-red-600 dark:hover:text-[#FCA5A5] hover:bg-hover cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      )}

      {/* SUB-TAB: STATS (Analytics Center + Leetify Roster Cards/Table + Summary) */}
      {subTab === 'stats' && (
        <div className="space-y-5">
          <AnalyticsCenter
            team={team}
            leetifyMap={leetifyMap}
            leetifyConfigured={leetifyConfigured}
          />

          <SurfaceCard className="rounded-2xl overflow-hidden">
            <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-line">
              <div>
                <h2 className="font-display text-2xl font-semibold text-ink">
                  {copy.leetifyTitle}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">{copy.leetifySub}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {leetifyFetchedAt && (
                  <span className="text-[11px] font-mono-tabular text-ink-subtle">
                    {formatDateTime(leetifyFetchedAt)}
                  </span>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={leetifyLoading || leetifyRefreshing}
                  onClick={() => loadLeetifyTeam(true)}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${leetifyRefreshing ? 'animate-spin' : ''}`} />
                  {leetifyRefreshing ? t('team.syncing') : t('team.syncAll')}
                </Button>
              </div>
            </div>

            {!leetifyConfigured && (
              <div className="px-5 py-3.5 bg-amber-500/10 border-b border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-700 dark:text-[#FCD34D]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>LEETIFY_API_KEY</span>
              </div>
            )}

            {leetifyError && (
              <div className="px-5 py-3 bg-red-500/10 border-b border-red-500/25 text-xs text-red-600 dark:text-[#FCA5A5]">
                {leetifyError}
              </div>
            )}

            {leetifyLoading ? (
              <div className="p-5 space-y-2.5">
                {Array.from({ length: Math.max(2, Math.min(5, team.members.length)) }).map((_, i) => (
                  <div key={i} className="h-12 rounded-xl skeleton-shimmer border border-line" />
                ))}
              </div>
            ) : (
              <>
                {/* Mobile Leetify Stat Cards (<md) */}
                <div className="md:hidden divide-y divide-line">
                  {team.members.map((member) => {
                    const st = leetifyMap[member.id];
                    const canEditSteam = canEditMemberSteam(member);
                    const hasData = st?.status === 'ok';
                    return (
                      <div
                        key={member.id}
                        onClick={() => setSelectedLeetifyMemberId(member.id)}
                        className="p-4 space-y-3 hover:bg-hover transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerAvatar nick={member.nick} sizeClass="w-9 h-9" textClass="text-xs" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink truncate">{member.nick}</p>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-ink-subtle">{member.gameRole}</span>
                                {!member.steamId64 && canEditSteam && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSteamEditMember(member);
                                    }}
                                    className="text-[11px] font-medium brand-text hover:underline cursor-pointer"
                                  >
                                    + SteamID64
                                  </button>
                                )}
                                {st?.status === 'private' && (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-[#F59E0B]">
                                    <Lock className="w-2.5 h-2.5" />
                                    {copy.privateLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="text-right font-mono-tabular shrink-0">
                            <p className={`text-sm font-bold ${hasData ? getPremierColorClass(st.premier) : 'text-ink-subtle'}`}>
                              {hasData ? formatPremierRating(st.premier) : '—'}
                            </p>
                            <p className={`text-xs font-semibold ${hasData ? getLeetifyRatingColorClass(st.leetifyRating) : 'text-ink-subtle'}`}>
                              {hasData ? formatLeetifyRating(st.leetifyRating) : '—'}
                            </p>
                          </div>
                        </div>

                        {hasData && (
                          <div className="grid grid-cols-3 gap-2 text-center bg-inset rounded-xl p-2 border border-line">
                            <div>
                              <p className="text-[10px] text-ink-subtle">Aim / Pos / Util</p>
                              <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                                {formatDecimal(st.aim, 0)} / {formatDecimal(st.positioning, 0)} / {formatDecimal(st.utility, 0)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-subtle">K/D · ADR</p>
                              <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                                {formatDecimal(st.kd, 2)} · {formatDecimal(st.adr, 0)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-subtle">Win Rate</p>
                              <p className="font-mono-tabular text-xs font-semibold text-ink mt-0.5">
                                {formatPercent(st.winrate, 1)}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {teamLeetifyAverages && (
                    <div className="p-4 bg-inset space-y-2">
                      <p className="text-xs font-semibold text-ink-muted">
                        {copy.teamAverage} ({teamLeetifyAverages.count})
                      </p>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div>
                          <p className="text-[10px] text-ink-subtle">Premier</p>
                          <p className={`font-mono-tabular text-xs font-bold ${getPremierColorClass(teamLeetifyAverages.premier)}`}>
                            {formatPremierRating(teamLeetifyAverages.premier !== null ? Math.round(teamLeetifyAverages.premier) : null)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-ink-subtle">Leetify</p>
                          <p className={`font-mono-tabular text-xs font-bold ${getLeetifyRatingColorClass(teamLeetifyAverages.leetifyRating)}`}>
                            {formatLeetifyRating(teamLeetifyAverages.leetifyRating)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-ink-subtle">K/D · ADR</p>
                          <p className="font-mono-tabular text-xs font-bold text-ink">
                            {formatDecimal(teamLeetifyAverages.kd, 2)} · {formatDecimal(teamLeetifyAverages.adr, 0)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-ink-subtle">WR</p>
                          <p className="font-mono-tabular text-xs font-bold text-ink">
                            {formatPercent(teamLeetifyAverages.winrate, 1)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Desktop Leetify Table (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-line bg-inset text-[11px] font-medium text-ink-muted">
                        <th className="py-3 pl-5 pr-3">{t('common.player')}</th>
                        <th className="py-3 px-2.5 text-right">Premier</th>
                        <th className="py-3 px-2.5 text-right">Leetify</th>
                        <th className="py-3 px-2.5 text-right">Aim</th>
                        <th className="py-3 px-2.5 text-right">Positioning</th>
                        <th className="py-3 px-2.5 text-right">Utility</th>
                        <th className="py-3 px-2.5 text-right">K/D</th>
                        <th className="py-3 px-2.5 text-right">ADR</th>
                        <th className="py-3 pl-2.5 pr-5 text-right">Win Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {team.members.map((member) => {
                        const st = leetifyMap[member.id];
                        const canEditSteam = canEditMemberSteam(member);
                        const hasData = st?.status === 'ok';
                        return (
                          <tr
                            key={member.id}
                            onClick={() => setSelectedLeetifyMemberId(member.id)}
                            className="hover:bg-hover transition-colors cursor-pointer"
                          >
                            <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <PlayerAvatar nick={member.nick} sizeClass="w-8 h-8" textClass="text-[11px]" />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-ink leading-tight">
                                    {member.nick}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-[11px] text-ink-subtle">{member.gameRole}</span>
                                    {!member.steamId64 && canEditSteam && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSteamEditMember(member);
                                        }}
                                        className="text-[11px] font-medium brand-text hover:underline cursor-pointer"
                                      >
                                        + SteamID64
                                      </button>
                                    )}
                                    {st?.status === 'private' && (
                                      <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-[#F59E0B]">
                                        <Lock className="w-2.5 h-2.5" />
                                        {copy.privateLabel}
                                      </span>
                                    )}
                                    {st?.status === 'not_found' && (
                                      <span className="text-[10px] text-red-600 dark:text-[#FCA5A5]">
                                        {copy.notFoundLabel}
                                      </span>
                                    )}
                                    {st?.status === 'rate_limited' && (
                                      <span className="text-[10px] text-amber-600 dark:text-[#F59E0B]">
                                        {copy.rateLimitLabel}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td
                              className={`py-3 px-2.5 text-right font-mono-tabular text-xs font-semibold whitespace-nowrap ${
                                hasData ? getPremierColorClass(st.premier) : 'text-ink-subtle'
                              }`}
                            >
                              {hasData ? formatPremierRating(st.premier) : '—'}
                            </td>
                            <td
                              className={`py-3 px-2.5 text-right font-mono-tabular text-xs font-bold whitespace-nowrap ${
                                hasData ? getLeetifyRatingColorClass(st.leetifyRating) : 'text-ink-subtle'
                              }`}
                            >
                              {hasData ? formatLeetifyRating(st.leetifyRating) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                              {hasData ? formatDecimal(st.aim, 1) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                              {hasData ? formatDecimal(st.positioning, 1) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                              {hasData ? formatDecimal(st.utility, 1) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-xs font-semibold text-ink whitespace-nowrap">
                              {hasData ? formatDecimal(st.kd, 2) : '—'}
                            </td>
                            <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                              {hasData ? formatDecimal(st.adr, 1) : '—'}
                            </td>
                            <td className="py-3 pl-2.5 pr-5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                              {hasData ? formatPercent(st.winrate, 1) : '—'}
                            </td>
                          </tr>
                        );
                      })}

                      {teamLeetifyAverages && (
                        <tr className="bg-inset border-t border-line-strong font-semibold">
                          <td className="py-3 pl-5 pr-3 text-xs text-ink-muted whitespace-nowrap">
                            {copy.teamAverage} ({teamLeetifyAverages.count})
                          </td>
                          <td
                            className={`py-3 px-2.5 text-right font-mono-tabular text-xs whitespace-nowrap ${getPremierColorClass(
                              teamLeetifyAverages.premier
                            )}`}
                          >
                            {formatPremierRating(
                              teamLeetifyAverages.premier !== null
                                ? Math.round(teamLeetifyAverages.premier)
                                : null
                            )}
                          </td>
                          <td
                            className={`py-3 px-2.5 text-right font-mono-tabular text-xs whitespace-nowrap ${getLeetifyRatingColorClass(
                              teamLeetifyAverages.leetifyRating
                            )}`}
                          >
                            {formatLeetifyRating(teamLeetifyAverages.leetifyRating)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatDecimal(teamLeetifyAverages.aim, 1)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatDecimal(teamLeetifyAverages.positioning, 1)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatDecimal(teamLeetifyAverages.utility, 1)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatDecimal(teamLeetifyAverages.kd, 2)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatDecimal(teamLeetifyAverages.adr, 1)}
                          </td>
                          <td className="py-3 pl-2.5 pr-5 text-right font-mono-tabular text-xs text-ink whitespace-nowrap">
                            {formatPercent(teamLeetifyAverages.winrate, 1)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="px-5 py-3 border-t border-line bg-inset text-[11px] text-ink-subtle flex flex-wrap items-center justify-between gap-2">
              <span>Leetify Public CS API · /v3/profile & /v3/profile/matches</span>
              <span>Cache: 15 min</span>
            </div>
          </SurfaceCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SurfaceCard className="lg:col-span-6 rounded-2xl p-5 sm:p-6 space-y-5">
              <h2 className="font-display text-2xl font-semibold text-ink">{copy.teamSummary}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-surface-elevated border border-line p-4">
                  <p className="text-xs text-ink-muted">{t('matches.resultWin')}</p>
                  <p className="text-3xl font-bold text-emerald-600 dark:text-[#22C55E] mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.w ?? team.stats.wins} />
                  </p>
                </div>
                <div className="rounded-xl bg-surface-elevated border border-line p-4">
                  <p className="text-xs text-ink-muted">{t('matches.resultLoss')}</p>
                  <p className="text-3xl font-bold text-red-600 dark:text-[#EF4444] mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.l ?? team.stats.losses} />
                  </p>
                </div>
                <div className="rounded-xl bg-surface-elevated border border-line p-4 col-span-2 sm:col-span-1">
                  <p className="text-xs text-ink-muted">{t('dash.winrate')}</p>
                  <p className="text-3xl font-bold text-ink mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.winrate ?? manualWinRate} suffix="%" />
                  </p>
                </div>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">
                {completedSummary ? copy.autoFromCompleted(completedSummary.count) : copy.manualFallback}
              </p>
            </SurfaceCard>

            <SurfaceCard className="lg:col-span-6 rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-ink">{copy.manualStats}</h2>
              <form onSubmit={handleSaveStats} className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-muted">{t('matches.resultWin')}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditRoster}
                      value={wins}
                      onChange={(e) => setWins(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-surface-elevated border border-line rounded-xl text-sm font-mono-tabular text-ink outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-muted">{t('matches.resultLoss')}</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditRoster}
                      value={losses}
                      onChange={(e) => setLosses(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-surface-elevated border border-line rounded-xl text-sm font-mono-tabular text-ink outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-ink-muted">{copy.streak}</label>
                    <input
                      type="number"
                      disabled={!canEditRoster}
                      value={streak}
                      onChange={(e) => setStreak(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-surface-elevated border border-line rounded-xl text-sm font-mono-tabular text-ink outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">{copy.leagueLabel}</label>
                  <input
                    type="text"
                    disabled={!canEditRoster}
                    value={tournamentNote}
                    onChange={(e) => setTournamentNote(e.target.value)}
                    placeholder={copy.leaguePlaceholder}
                    className="w-full min-h-[42px] px-3.5 bg-surface-elevated border border-line rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none disabled:opacity-60"
                  />
                </div>
                {canEditRoster && (
                  <Button type="submit" variant="primary" size="md" disabled={savingStats}>
                    {savingStats ? t('common.saving') : t('common.save')}
                  </Button>
                )}
              </form>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* SUB-TAB: TASKS */}
      {subTab === 'tasks' && (
        <TasksPanel
          team={team}
          canManage={canEditRoster}
          onCreateTask={async (data) => {
            const res = await api.addTask(team.id, data);
            onTeamUpdated(res.team);
            onToast(t('app.toast.taskCreated'));
          }}
          onUpdateTask={async (taskId, data) => {
            const res = await api.updateTask(team.id, taskId, data);
            onTeamUpdated(res.team);
            onToast(t('app.toast.teamSaved'));
          }}
          onDeleteTask={async (taskId) => {
            const res = await api.deleteTask(team.id, taskId);
            onTeamUpdated(res.team);
            onToast(t('app.toast.taskDeleted'));
          }}
        />
      )}

      {/* SUB-TAB: INVITES */}
      {subTab === 'invites' && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div className="space-y-0.5">
              <h2 className="font-display text-2xl font-semibold text-ink flex items-center gap-2">
                <Link2 className="w-5 h-5 brand-text" />
                {t('team.invitesTitle')}
              </h2>
              <p className="text-xs text-ink-muted">{t('team.invitesSub')}</p>
            </div>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                team.inviteEnabled
                  ? 'text-emerald-600 dark:text-[#4ADE80] border-emerald-500/30 bg-emerald-500/10'
                  : 'text-red-600 dark:text-[#FCA5A5] border-red-500/30 bg-red-500/10'
              }`}
            >
              {team.inviteEnabled ? t('team.invitesActive') : t('team.invitesDisabled')}
            </span>
          </div>

          {team.inviteCode ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-ink-muted">{t('team.currentCode')}</div>
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 bg-surface-elevated border border-line rounded-xl transition-opacity ${
                    team.inviteEnabled ? '' : 'opacity-60'
                  }`}
                >
                  <span className="font-mono-tabular text-xl sm:text-2xl font-bold brand-text tracking-[0.14em] select-all">
                    {team.inviteCode}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyValue('inv-code', team.inviteCode!, t('app.toast.inviteCopied'))}
                  >
                    {copiedKey === 'inv-code' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'inv-code' ? t('common.copied') : t('team.copyCode')}
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-ink-muted">{t('team.inviteLink')}</div>
                  <div
                    className={`flex items-center gap-2 p-2.5 pl-3.5 bg-surface-elevated border border-line rounded-xl transition-opacity ${
                      team.inviteEnabled ? '' : 'opacity-60'
                    }`}
                  >
                    <span className="flex-1 min-w-0 truncate font-mono-tabular text-xs text-ink select-all">
                      {webInviteLink}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => copyValue('inv-web', webInviteLink, t('app.toast.inviteCopied'))}
                      className="shrink-0"
                    >
                      {copiedKey === 'inv-web' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 brand-text" />
                      )}
                      {copiedKey === 'inv-web' ? t('common.done') : t('team.copyLink')}
                    </Button>
                  </div>
                </div>

                {tgInviteLink && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-ink-muted">Telegram Mini App</div>
                    <div
                      className={`flex items-center gap-2 p-2.5 pl-3.5 bg-surface-elevated border border-line rounded-xl transition-opacity ${
                        team.inviteEnabled ? '' : 'opacity-60'
                      }`}
                    >
                      <span className="flex-1 min-w-0 truncate font-mono-tabular text-xs text-ink select-all">
                        {tgInviteLink}
                      </span>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => copyValue('inv-tg', tgInviteLink, t('app.toast.inviteCopied'))}
                        className="shrink-0"
                      >
                        {copiedKey === 'inv-tg' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === 'inv-tg' ? t('common.done') : t('common.copy')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {isManager ? (
                <div className="pt-4 border-t border-line space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleRotateInvite}
                      disabled={rotatingInvite || togglingInvite}
                    >
                      <RefreshCw className={`w-4 h-4 ${rotatingInvite ? 'animate-spin' : ''}`} />
                      {rotatingInvite ? t('common.updating') : t('team.regenerateCode')}
                    </Button>
                    <Button
                      variant={team.inviteEnabled ? 'danger' : 'primary'}
                      size="md"
                      onClick={handleToggleInvite}
                      disabled={togglingInvite || rotatingInvite}
                    >
                      {team.inviteEnabled ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      {togglingInvite
                        ? t('common.saving')
                        : team.inviteEnabled
                          ? t('team.disableInvites')
                          : t('team.enableInvites')}
                    </Button>
                  </div>
                  <p className="text-[11px] text-ink-subtle leading-relaxed">{copy.inviteHint}</p>
                </div>
              ) : (
                <div className="pt-3 border-t border-line text-xs text-ink-subtle">
                  {copy.inviteReadonly}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-inset border border-line">
              <Lock className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-ink">{copy.inviteRestrictedTitle}</p>
                <p className="text-xs text-ink-muted leading-relaxed">{copy.inviteRestrictedSub}</p>
              </div>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* SUB-TAB: SETTINGS (Appearance & Language + Telegram Group) */}
      {subTab === 'settings' && (
        <div className="space-y-5">
          {/* App Preferences (Device Theme & Language) */}
          <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-line pb-3">
              <h2 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                <Globe className="w-4 h-4 brand-text" />
                {t('team.settingsGeneral')}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">{t('team.settingsGeneralSub')}</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Theme control */}
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-ink-muted block">{t('prefs.theme')}</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: t('prefs.themeAuto'), icon: Monitor },
                      { id: 'light', label: t('prefs.themeLight'), icon: Sun },
                      { id: 'dark', label: t('prefs.themeDark'), icon: Moon },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = themePref === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setThemePref(opt.id)}
                        className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'brand-soft-bg brand-border brand-text'
                            : 'bg-surface-elevated border-line text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {themePref === 'auto' && (
                  <p className="text-[11px] text-ink-subtle">
                    {systemTheme === 'dark' ? t('prefs.themeNowDark') : t('prefs.themeNowLight')}
                  </p>
                )}
              </div>

              {/* Language control */}
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-ink-muted block">{t('prefs.language')}</span>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setLangPref('auto')}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                      langPref === 'auto'
                        ? 'brand-soft-bg brand-border'
                        : 'bg-surface-elevated border-line hover:border-line-strong'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-semibold ${langPref === 'auto' ? 'brand-text' : 'text-ink'}`}>
                        {t('prefs.langAuto')}
                      </p>
                      <p className="text-[11px] text-ink-subtle">
                        {t('prefs.langDetected', { lang: getLangNativeName(deviceLang) })}
                      </p>
                    </div>
                    {langPref === 'auto' && <Check className="w-4 h-4 brand-text shrink-0" />}
                  </button>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {LANG_OPTIONS.map((opt) => {
                      const active = langPref === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setLangPref(opt.code)}
                          className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'brand-soft-bg brand-border brand-text'
                              : 'bg-surface-elevated border-line text-ink hover:border-line-strong'
                          }`}
                        >
                          <span className="truncate">{opt.nativeName}</span>
                          <span className="font-mono-tabular text-[10px] opacity-70">{opt.short}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </SurfaceCard>

          {/* Telegram Group & Bot Sync */}
          <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-line pb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-ink flex items-center gap-2">
                <Send className="w-4 h-4 brand-text" />
                {copy.tgGroupTitle}
              </h2>
              <span className="text-xs text-ink-muted">
                {team.telegramGroupId ? copy.linked : copy.unlinked}
              </span>
            </div>

            <form onSubmit={handleSaveTelegramGroup} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="tg-group-id" className="text-xs font-medium text-ink-muted block">
                  {copy.tgChatId}
                </label>
                <input
                  id="tg-group-id"
                  type="text"
                  disabled={!isManager}
                  value={tgGroupId}
                  onChange={(e) => setTgGroupId(e.target.value)}
                  placeholder="-1001234567890"
                  className="w-full min-h-[44px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink placeholder:text-ink-subtle outline-none disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tg-group-title" className="text-xs font-medium text-ink-muted block">
                  {copy.tgGroupName}
                </label>
                <input
                  id="tg-group-title"
                  type="text"
                  disabled={!isManager}
                  value={tgGroupTitle}
                  onChange={(e) => setTgGroupTitle(e.target.value)}
                  placeholder={copy.tgGroupName}
                  className="w-full min-h-[44px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none disabled:opacity-60"
                />
              </div>

              {isManager && (
                <Button type="submit" variant="secondary" size="md" disabled={savingTg}>
                  {savingTg ? t('common.saving') : copy.saveGroup}
                </Button>
              )}
            </form>

            <div className="p-3.5 bg-inset border border-line rounded-xl space-y-2">
              <p className="text-xs text-ink-muted leading-relaxed">{copy.tgNote}</p>
              <button
                type="button"
                onClick={() => setShowBotApiDocs((v) => !v)}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer"
              >
                {showBotApiDocs ? copy.hideBotApi : copy.showBotApi}
              </button>
              {showBotApiDocs && (
                <ul className="text-[11px] font-mono-tabular text-ink-muted space-y-1 pt-2 border-t border-line">
                  <li>GET /api/bot/teams/by-group/:chatId</li>
                  <li>GET /api/bot/teams/{team.id}/summary</li>
                  <li>POST /api/bot/teams/{team.id}/link-group</li>
                  <li>POST /api/bot/teams/{team.id}/members/sync</li>
                  <li>POST /api/bot/teams/{team.id}/matches/:matchId/rsvp</li>
                  <li>GET /api/bot/teams/{team.id}/reminders</li>
                  <li className="text-ink-subtle font-sans pt-1">
                    Header: X-Bot-Api-Key (BOT_API_KEY)
                  </li>
                </ul>
              )}
            </div>
          </SurfaceCard>
        </div>
      )}

      {/* Add Member Modal */}
      {isAddMemberOpen && (
        <ModalSheet
          title={copy.addPlayer}
          titleId="settings-add-member-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsAddMemberOpen(false)}
        >
          <form onSubmit={handleAddMember} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="sm-nick" className="text-xs font-medium text-ink-muted block">
                {t('profile.nickname')}
              </label>
              <input
                id="sm-nick"
                type="text"
                value={newNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewNick(e.target.value)}
                placeholder={t('profile.nicknamePlaceholder')}
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-tg" className="text-xs font-medium text-ink-muted block">
                Telegram username ({t('common.optional')})
              </label>
              <input
                id="sm-tg"
                type="text"
                value={newTgUsername}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewTgUsername(e.target.value)}
                placeholder="@username"
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-steam" className="text-xs font-medium text-ink-muted block">
                SteamID64 ({t('common.optional')})
              </label>
              <input
                id="sm-steam"
                type="text"
                value={newSteamId64}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewSteamId64(e.target.value)}
                placeholder="76561198000000000"
                className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink placeholder:text-ink-subtle outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sm-game-role" className="text-xs font-medium text-ink-muted block">
                  {t('team.gameRole')}
                </label>
                <select
                  id="sm-game-role"
                  value={newGameRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewGameRole(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line rounded-xl text-sm text-ink outline-none"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sm-squad" className="text-xs font-medium text-ink-muted block">
                  {t('team.tabRoster')}
                </label>
                <select
                  id="sm-squad"
                  value={newSquad}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewSquad(e.target.value as 'main' | 'bench')}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line rounded-xl text-sm text-ink outline-none"
                >
                  <option value="bench">{copy.benchSquad}</option>
                  <option value="main">{copy.mainSquad}</option>
                </select>
              </div>
            </div>

            {isManager && (
              <div className="space-y-1.5">
                <label htmlFor="sm-team-role" className="text-xs font-medium text-ink-muted block">
                  {t('team.roleInTeam')}
                </label>
                <select
                  id="sm-team-role"
                  value={newTeamRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewTeamRole(e.target.value as TeamRole)}
                  className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line rounded-xl text-sm text-ink outline-none"
                >
                  <option value="player">{t('role.player')}</option>
                  <option value="captain">{t('role.captain')}</option>
                  <option value="coach">{t('role.coach')}</option>
                  <option value="manager">{t('role.manager')}</option>
                </select>
              </div>
            )}

            <div className="pt-2 flex gap-2.5">
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setIsAddMemberOpen(false)}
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

      {/* Player Leetify Profile & Match History Modal */}
      {selectedLeetifyMember && (
        <PlayerLeetifyModal
          teamId={team.id}
          member={selectedLeetifyMember}
          canEditSteamId={canEditMemberSteam(selectedLeetifyMember)}
          onEditSteamId={(m) => setSteamEditMember(m)}
          onLoaded={(detail) => {
            setLeetifyMap((prev) => ({ ...prev, [detail.memberId]: detail }));
          }}
          onToast={onToast}
          onClose={() => setSelectedLeetifyMemberId(null)}
        />
      )}

      {/* SteamID64 Editor Modal */}
      {steamEditMember && (
        <SteamIdModal
          member={steamEditMember}
          onSave={handleSaveSteamId}
          onClose={() => setSteamEditMember(null)}
        />
      )}
    </div>
  );
}
