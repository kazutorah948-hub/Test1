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
} from 'lucide-react';
import {
  PLAYER_ROLES,
  TEAM_ROLE_LABELS,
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

const SUB_TABS: { id: SettingsSubTab; label: string }[] = [
  { id: 'profile', label: 'Профиль' },
  { id: 'roster', label: 'Состав' },
  { id: 'stats', label: 'Статистика' },
  { id: 'tasks', label: 'Задачи' },
  { id: 'invites', label: 'Приглашения' },
  { id: 'settings', label: 'Настройки' },
];

export function TeamSettingsView({
  team,
  config,
  initialSubTab,
  onTeamUpdated,
  onOpenCreateTeam,
  onOpenJoinTeam,
  onToast,
}: TeamSettingsViewProps) {
  const isManager = team.myRole === 'manager';
  const canEditRoster =
    team.myRole === 'manager' || team.myRole === 'coach' || team.myRole === 'captain';

  const [subTab, setSubTab] = useState<SettingsSubTab>(initialSubTab ?? 'profile');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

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
            onToast('Ключ LEETIFY_API_KEY не настроен на сервере');
          } else if (hasAnyCooldown) {
            const maxSec = Math.max(
              ...res.players.map((p) => (p.cached ? p.cooldownRemainingSec : 0))
            );
            onToast(`Используется кеш. Обновление через ${maxSec} сек.`);
          } else {
            onToast('Статистика Leetify обновлена');
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Не удалось загрузить статистику Leetify';
        setLeetifyError(msg);
        if (force) onToast(msg);
      } finally {
        setLeetifyLoading(false);
        setLeetifyRefreshing(false);
      }
    },
    [team.id, onToast]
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
  const effectiveSecondaryHex = brandColorSecondary ?? (brandColor ? undefined : autoLogoSecondaryHex ?? undefined);
  const effectivePreview = effectiveHex
    ? buildPaletteFromHex(effectiveHex, effectiveSecondaryHex, gradientIntensity)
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
        onToast('Не удалось скопировать');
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
      setError(err instanceof Error ? err.message : 'Ошибка загрузки логотипа');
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
      setError(err instanceof Error ? err.message : 'Ошибка загрузки баннера');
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
      setError(err instanceof Error ? err.message : 'Ошибка загрузки фона');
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
      onToast('Профиль и брендинг команды сохранены');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить');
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
      onToast('Статистика обновлена');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить статистику');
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
      onToast(
        tgGroupId.trim()
          ? 'Telegram-группа привязана'
          : 'Привязка Telegram-группы снята'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка привязки группы');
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
      onToast('Создан новый код приглашения');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить код');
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
      onToast(res.team.inviteEnabled ? 'Приглашения включены' : 'Приглашения отключены');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления');
    } finally {
      setTogglingInvite(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: TeamRole) => {
    setError('');
    try {
      const res = await api.updateMember(team.id, memberId, { teamRole: role });
      onTeamUpdated(res.team, res.teams);
      onToast(`Роль обновлена: ${TEAM_ROLE_LABELS[role]}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сменить роль');
    }
  };

  const handleSquadToggle = async (memberId: string, nextSquad: 'main' | 'bench') => {
    setError('');
    try {
      const res = await api.updateMember(team.id, memberId, { squad: nextSquad });
      onTeamUpdated(res.team, res.teams);
      onToast(nextSquad === 'main' ? 'Игрок переведён в основу' : 'Игрок переведён в запас');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сменить состав');
    }
  };

  const handleRemoveMember = async (memberId: string, nick: string) => {
    setError('');
    try {
      const res = await api.removeMember(team.id, memberId);
      onTeamUpdated(res.team, res.teams);
      onToast(`Удалён из команды: ${nick}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить участника');
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!newNick.trim()) {
      setError('Введите никнейм игрока');
      return;
    }
    const cleanedSteam = extractSteamId64Input(newSteamId64);
    if (cleanedSteam && !isValidSteamId64Client(cleanedSteam)) {
      setError('Некорректный SteamID64 (требуются 17 цифр, например 76561198000000000)');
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
      onToast('Игрок добавлен');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить игрока');
    }
  };

  const handleSaveSteamId = async (memberId: string, steamId64: string | null) => {
    const res = await api.updateMember(team.id, memberId, { steamId64 });
    onTeamUpdated(res.team, res.teams);
    onToast(steamId64 ? 'SteamID64 привязан' : 'SteamID64 отвязан');
    if (steamId64) {
      try {
        const single = await api.getMemberLeetify(team.id, memberId, false);
        setLeetifyMap((prev) => ({
          ...prev,
          [memberId]: {
            ...single.player,
          },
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

  const openTasksCount = (team.tasks ?? []).filter((t) => t.status !== 'done').length;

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
        tournamentNote={TEAM_ROLE_LABELS[team.myRole]}
        rightSlot={
          <>
            <Button variant="secondary" size="sm" onClick={onOpenJoinTeam}>
              Вступить по коду
            </Button>
            <Button variant="primary" size="sm" onClick={onOpenCreateTeam}>
              + Новая команда
            </Button>
          </>
        }
      />

      {/* Sub-navigation tabs */}
      <div
        className="inline-flex items-center p-1 rounded-xl bg-[#111318] border border-white/[0.08] overflow-x-auto max-w-full"
        role="tablist"
        aria-label="Разделы команды"
      >
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active ? 'brand-bg' : 'text-[#B3BDCB] hover:text-[#F4F6F9]'
              }`}
            >
              {t.label}
              {t.id === 'roster' ? ` (${team.members.length})` : ''}
              {t.id === 'tasks' && openTasksCount > 0 ? ` (${openTasksCount})` : ''}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* SUB-TAB: ПРОФИЛЬ */}
      {subTab === 'profile' && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
              Профиль и фирменный стиль
            </h2>
            <button
              type="button"
              onClick={() => copyValue('team-id', team.id, 'ID команды скопирован')}
              className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-[#A6B0BF] hover:text-[#F4F6F9] cursor-pointer"
            >
              {copiedKey === 'team-id' ? (
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{team.id}</span>
            </button>
          </div>

          <form onSubmit={handleSaveIdentity} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative shrink-0">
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
                    className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-[#111318] shadow"
                  />
                )}
              </div>
              {isManager ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg border border-white/10 bg-[#171A21] hover:bg-[#1E222B] text-xs font-medium text-[#F4F6F9] cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      Загрузить логотип
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {logoUrl && (
                      <Button variant="danger" size="sm" onClick={() => setLogoUrl(null)}>
                        Убрать
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#A6B0BF]">
                    Палитра интерфейса автоматически адаптируется под логотип команды.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#A6B0BF]">
                  Изменять логотип, название, тег и цвет бренда может только менеджер команды.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="cfg-name" className="text-xs font-medium text-[#A6B0BF] block">
                  Название
                </label>
                <input
                  id="cfg-name"
                  type="text"
                  disabled={!isManager}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cfg-tag" className="text-xs font-medium text-[#A6B0BF] block">
                  Тег
                </label>
                <input
                  id="cfg-tag"
                  type="text"
                  disabled={!isManager}
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase())}
                  maxLength={8}
                  className="w-full min-h-[44px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular uppercase text-[#F4F6F9] outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {/* Expanded Banner & Workspace Background Uploads */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F4F6F9] inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 brand-text" />
                    Баннер команды
                  </span>
                  {bannerUrl && (
                    <span className="text-[11px] text-[#4ADE80]">Загружен</span>
                  )}
                </div>
                {bannerUrl ? (
                  <div className="h-24 rounded-lg overflow-hidden border border-white/10 bg-[#0D0F13]">
                    <img
                      src={bannerUrl}
                      alt="Предпросмотр баннера"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                ) : (
                  <div className="h-24 rounded-lg border border-dashed border-white/10 bg-[#0D0F13]/70 flex items-center justify-center text-xs text-[#838FA3]">
                    Используется графитовый градиент
                  </div>
                )}
                {isManager && (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-white/10 bg-[#111318] hover:bg-[#1E222B] text-xs font-medium text-[#F4F6F9] cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      {bannerUrl ? 'Заменить баннер' : 'Загрузить баннер'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBannerUpload}
                        className="sr-only"
                      />
                    </label>
                    {bannerUrl && (
                      <Button variant="danger" size="sm" onClick={() => setBannerUrl(null)}>
                        Убрать
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-[#838FA3]">
                  Отображается в шапке штаба и профиля команды.
                </p>
              </div>

              <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F4F6F9] inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 brand-text" />
                    Фоновое изображение
                  </span>
                  {backgroundUrl && (
                    <span className="text-[11px] text-[#4ADE80]">Активно</span>
                  )}
                </div>
                {backgroundUrl ? (
                  <div className="h-24 rounded-lg overflow-hidden border border-white/10 bg-[#0D0F13] relative">
                    <img
                      src={backgroundUrl}
                      alt="Предпросмотр фона"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center opacity-50"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E]/80 to-transparent" />
                  </div>
                ) : (
                  <div className="h-24 rounded-lg border border-dashed border-white/10 bg-[#0D0F13]/70 flex items-center justify-center text-xs text-[#838FA3]">
                    Чистый глубокий графит
                  </div>
                )}
                {isManager && (
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-white/10 bg-[#111318] hover:bg-[#1E222B] text-xs font-medium text-[#F4F6F9] cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      {backgroundUrl ? 'Заменить фон' : 'Загрузить фон'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBackgroundUpload}
                        className="sr-only"
                      />
                    </label>
                    {backgroundUrl && (
                      <Button variant="danger" size="sm" onClick={() => setBackgroundUrl(null)}>
                        Убрать
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-[#838FA3]">
                  Мягко затемняется графитовым слоем для сохранения читаемости.
                </p>
              </div>
            </div>

            {/* Adaptive / Manual Primary + Secondary Brand Colors & Gradient Intensity */}
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F4F6F9] inline-flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 brand-text" />
                  Фирменные цвета и градиенты
                </span>
                <div className="flex items-center gap-2">
                  {effectivePreview && (
                    <span
                      aria-hidden="true"
                      className="w-16 h-3 rounded-full border border-white/15"
                      style={{
                        background: `linear-gradient(90deg, ${effectivePreview.accent}, ${effectivePreview.secondary})`,
                      }}
                    />
                  )}
                  <span className="text-[11px] text-[#B3BDCB]">
                    {brandColor || brandColorSecondary
                      ? 'Вручную'
                      : autoLogoHex
                        ? `Авто из логотипа (${autoLogoHex})`
                        : 'Нейтральный графит'}
                  </span>
                </div>
              </div>

              {isManager && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[#B3BDCB]">
                      <span>Основной цвет</span>
                      <span className="font-mono-tabular">{brandColor ?? autoLogoHex ?? 'Авто'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {PRESET_BRAND_COLORS.map((swatch) => {
                        const selected =
                          brandColor?.toUpperCase() === swatch.hex.toUpperCase();
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            title={swatch.label}
                            onClick={() => setBrandColor(swatch.hex)}
                            style={{ backgroundColor: swatch.hex }}
                            className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                              selected
                                ? 'scale-110 border-white ring-2 ring-white/30'
                                : 'border-white/15 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label className="text-[11px] text-[#B3BDCB] inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                        <span>Свой</span>
                        <input
                          type="color"
                          value={brandColor ?? autoLogoHex ?? '#DCE4EE'}
                          onChange={(e) => setBrandColor(e.target.value.toUpperCase())}
                          className="w-7 h-7 rounded-md bg-transparent border border-white/15 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between text-[11px] text-[#B3BDCB]">
                      <span>Вторичный цвет (свечение и графики)</span>
                      <span className="font-mono-tabular">
                        {brandColorSecondary ?? autoLogoSecondaryHex ?? 'Авто'}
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
                            className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                              selected
                                ? 'scale-110 border-white ring-2 ring-white/30'
                                : 'border-white/15 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                      <label className="text-[11px] text-[#B3BDCB] inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                        <span>Свой</span>
                        <input
                          type="color"
                          value={brandColorSecondary ?? autoLogoSecondaryHex ?? '#8CA0B8'}
                          onChange={(e) => setBrandColorSecondary(e.target.value.toUpperCase())}
                          className="w-7 h-7 rounded-md bg-transparent border border-white/15 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between text-[11px] text-[#B3BDCB]">
                      <label htmlFor="cfg-gradient-intensity">Интенсивность градиента</label>
                      <span className="font-mono-tabular font-semibold text-[#F4F6F9]">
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
                      Авто из логотипа
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {isManager && (
              <Button type="submit" variant="primary" size="md" disabled={savingIdentity}>
                {savingIdentity ? 'Сохранение...' : 'Сохранить профиль'}
              </Button>
            )}
          </form>
        </SurfaceCard>
      )}

      {/* SUB-TAB: СОСТАВ (Professional Compact Table) */}
      {subTab === 'roster' && (
        <SurfaceCard className="rounded-2xl overflow-hidden">
          <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08]">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                Состав команды
              </h2>
              <p className="text-xs text-[#A6B0BF] mt-0.5">
                Игровая роль в CS2 и права доступа в платформе разделены.
              </p>
            </div>
            {canEditRoster && (
              <Button variant="primary" size="sm" onClick={() => setIsAddMemberOpen(true)}>
                <UserPlus className="w-3.5 h-3.5" />
                Добавить игрока
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0D0F13]/60 text-[11px] font-medium text-[#A6B0BF]">
                  <th className="py-3 pl-5 pr-2 w-12">Аватар</th>
                  <th className="py-3 px-3">Никнейм</th>
                  <th className="py-3 px-3">Игровая роль</th>
                  <th className="py-3 px-3">Состав</th>
                  <th className="py-3 px-3">Роль доступа</th>
                  <th className="py-3 px-3">SteamID64</th>
                  <th className="py-3 px-3 text-right">Явка</th>
                  <th className="py-3 pl-3 pr-5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {team.members.map((member) => {
                  const isMe = member.id === team.myMemberId;
                  const canEditSteam = canEditMemberSteam(member);
                  return (
                    <tr
                      key={member.id}
                      className="hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLeetifyMemberId(member.id)}
                          aria-label={`Статистика ${member.nick}`}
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
                          <p className="text-sm font-semibold text-[#F4F6F9] group-hover:text-[var(--brand-accent)] transition-colors whitespace-nowrap">
                            {member.nick}
                            {isMe && (
                              <span className="text-[11px] font-medium brand-text ml-1.5">
                                вы
                              </span>
                            )}
                          </p>
                          {member.telegramUsername && (
                            <p className="text-[11px] text-[#6B7482] font-mono-tabular">
                              @{member.telegramUsername}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#F4F6F9] whitespace-nowrap">
                        {member.gameRole}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            member.squad === 'main' ? 'brand-text' : 'text-[#A6B0BF]'
                          }`}
                        >
                          {member.squad === 'main' ? 'Основа' : 'Запас'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isManager ? (
                          <select
                            aria-label={`Роль доступа для ${member.nick}`}
                            value={member.teamRole}
                            onChange={(e) =>
                              handleRoleChange(member.id, e.target.value as TeamRole)
                            }
                            className="min-h-[34px] px-2.5 bg-[#171A21] border border-white/10 rounded-lg text-xs font-medium text-[#F4F6F9] outline-none cursor-pointer"
                          >
                            <option value="manager">Менеджер</option>
                            <option value="coach">Тренер</option>
                            <option value="captain">Капитан</option>
                            <option value="player">Игрок</option>
                          </select>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#A6B0BF] bg-[#171A21] border border-white/[0.08] px-2.5 py-1 rounded-lg">
                            <ShieldCheck className="w-3 h-3" />
                            {TEAM_ROLE_LABELS[member.teamRole]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {member.steamId64 ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedLeetifyMemberId(member.id)}
                              className="text-xs font-mono-tabular text-[#A6B0BF] hover:text-[var(--brand-accent)] transition-colors cursor-pointer"
                              title="Открыть статистику Leetify"
                            >
                              {member.steamId64.slice(-6)}
                            </button>
                            {canEditSteam && (
                              <button
                                type="button"
                                onClick={() => setSteamEditMember(member)}
                                aria-label={`Изменить SteamID64 для ${member.nick}`}
                                className="p-1 rounded-md text-[#747F91] hover:text-[#F4F6F9] hover:bg-white/[0.06] cursor-pointer"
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
                            Привязать
                          </button>
                        ) : (
                          <span className="text-xs text-[#6B7482]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                        {getPlayerAttendance(member.id)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedLeetifyMemberId(member.id)}
                            title="Статистика Leetify"
                            aria-label={`Открыть статистику ${member.nick}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-white/10 bg-[#171A21] hover:bg-[#1E222B] text-[#A6B0BF] hover:text-[var(--brand-accent)] cursor-pointer transition-colors"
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
                              title={
                                member.squad === 'main'
                                  ? 'Перевести в запас'
                                  : 'Перевести в основу'
                              }
                              className="min-h-[34px] px-2.5 rounded-lg border border-white/10 bg-[#171A21] hover:bg-[#1E222B] text-xs font-medium text-[#F4F6F9] inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ArrowUpDown className="w-3 h-3 text-[#A6B0BF]" />
                              {member.squad === 'main' ? 'В запас' : 'В основу'}
                            </button>
                          )}
                          {isManager && !isMe && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member.id, member.nick)}
                              aria-label={`Удалить ${member.nick}`}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#6B7482] hover:text-[#FCA5A5] hover:bg-white/[0.05] cursor-pointer"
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

      {/* SUB-TAB: СТАТИСТИКА (Analytics Center + Leetify Public CS API + Team Summary) */}
      {subTab === 'stats' && (
        <div className="space-y-5">
          {/* Analytics Center */}
          <AnalyticsCenter
            team={team}
            leetifyMap={leetifyMap}
            leetifyConfigured={leetifyConfigured}
          />

          {/* Leetify Roster Stats Card */}
          <SurfaceCard className="rounded-2xl overflow-hidden">
            <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08]">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                  Статистика игроков · Leetify
                </h2>
                <p className="text-xs text-[#A6B0BF] mt-0.5">
                  Официальные данные Leetify Public CS API. Нажмите на игрока для графиков и истории матчей.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {leetifyFetchedAt && (
                  <span className="text-[11px] font-mono-tabular text-[#747F91]">
                    {formatDateTime(leetifyFetchedAt)}
                  </span>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={leetifyLoading || leetifyRefreshing}
                  onClick={() => loadLeetifyTeam(true)}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${leetifyRefreshing ? 'animate-spin' : ''}`}
                  />
                  {leetifyRefreshing ? 'Обновление...' : 'Обновить статистику'}
                </Button>
              </div>
            </div>

            {!leetifyConfigured && (
              <div className="px-5 py-3.5 bg-[#F59E0B]/10 border-b border-[#F59E0B]/25 flex items-start gap-2.5 text-xs text-[#FCD34D]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Переменная окружения <span className="font-mono-tabular font-semibold">LEETIFY_API_KEY</span> не найдена на сервере. В окружении Production на Vercel статистика загрузится автоматически.
                </span>
              </div>
            )}

            {leetifyError && (
              <div className="px-5 py-3 bg-[#EF4444]/10 border-b border-[#EF4444]/25 text-xs text-[#FCA5A5]">
                {leetifyError}
              </div>
            )}

            {leetifyLoading ? (
              <div className="p-5 space-y-2.5">
                {Array.from({ length: Math.max(2, Math.min(5, team.members.length)) }).map(
                  (_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-xl skeleton-shimmer border border-white/[0.05]"
                    />
                  )
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0D0F13]/60 text-[11px] font-medium text-[#A6B0BF]">
                      <th className="py-3 pl-5 pr-3">Игрок</th>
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
                  <tbody className="divide-y divide-white/[0.06]">
                    {team.members.map((member) => {
                      const st = leetifyMap[member.id];
                      const canEditSteam = canEditMemberSteam(member);
                      const hasData = st?.status === 'ok';
                      return (
                        <tr
                          key={member.id}
                          onClick={() => setSelectedLeetifyMemberId(member.id)}
                          className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <PlayerAvatar
                                nick={member.nick}
                                sizeClass="w-8 h-8"
                                textClass="text-[11px]"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#F4F6F9] leading-tight">
                                  {member.nick}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[11px] text-[#747F91]">
                                    {member.gameRole}
                                  </span>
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
                                    <span className="inline-flex items-center gap-1 text-[10px] text-[#F59E0B]">
                                      <Lock className="w-2.5 h-2.5" />
                                      Приватный
                                    </span>
                                  )}
                                  {st?.status === 'not_found' && (
                                    <span className="text-[10px] text-[#FCA5A5]">
                                      Не найден
                                    </span>
                                  )}
                                  {st?.status === 'rate_limited' && (
                                    <span className="text-[10px] text-[#F59E0B]">
                                      Лимит API
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td
                            className={`py-3 px-2.5 text-right font-mono-tabular text-xs font-semibold whitespace-nowrap ${
                              hasData ? getPremierColorClass(st.premier) : 'text-[#6B7482]'
                            }`}
                          >
                            {hasData ? formatPremierRating(st.premier) : '—'}
                          </td>
                          <td
                            className={`py-3 px-2.5 text-right font-mono-tabular text-xs font-bold whitespace-nowrap ${
                              hasData
                                ? getLeetifyRatingColorClass(st.leetifyRating)
                                : 'text-[#6B7482]'
                            }`}
                          >
                            {hasData ? formatLeetifyRating(st.leetifyRating) : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatDecimal(st.aim, 1) : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatDecimal(st.positioning, 1) : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatDecimal(st.utility, 1) : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs font-semibold text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatDecimal(st.kd, 2) : '—'}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatDecimal(st.adr, 1) : '—'}
                          </td>
                          <td className="py-3 pl-2.5 pr-5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                            {hasData ? formatPercent(st.winrate, 1) : '—'}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Real average row computed only across loaded public profiles */}
                    {teamLeetifyAverages && (
                      <tr className="bg-[#0D0F13]/75 border-t border-white/[0.1] font-semibold">
                        <td className="py-3 pl-5 pr-3 text-xs text-[#A6B0BF] whitespace-nowrap">
                          Среднее по команде ({teamLeetifyAverages.count})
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
                        <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatDecimal(teamLeetifyAverages.aim, 1)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatDecimal(teamLeetifyAverages.positioning, 1)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatDecimal(teamLeetifyAverages.utility, 1)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatDecimal(teamLeetifyAverages.kd, 2)}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatDecimal(teamLeetifyAverages.adr, 1)}
                        </td>
                        <td className="py-3 pl-2.5 pr-5 text-right font-mono-tabular text-xs text-[#F4F6F9] whitespace-nowrap">
                          {formatPercent(teamLeetifyAverages.winrate, 1)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="px-5 py-3 border-t border-white/[0.06] bg-[#0D0F13]/50 text-[11px] text-[#747F91] flex flex-wrap items-center justify-between gap-2">
              <span>
                K/D и ADR рассчитываются по доступным последним матчам из /v3/profile/matches; Win Rate и рейтинги — из /v3/profile.
              </span>
              <span>Кеш: 15 мин · обновление: не чаще 1 раза в минуту</span>
            </div>
          </SurfaceCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <SurfaceCard className="lg:col-span-6 rounded-2xl p-5 sm:p-6 space-y-5">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                Сводка команды
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4">
                  <p className="text-xs text-[#A6B0BF]">Победы</p>
                  <p className="text-3xl font-bold text-[#22C55E] mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.w ?? team.stats.wins} />
                  </p>
                </div>
                <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4">
                  <p className="text-xs text-[#A6B0BF]">Поражения</p>
                  <p className="text-3xl font-bold text-[#EF4444] mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.l ?? team.stats.losses} />
                  </p>
                </div>
                <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-4 col-span-2 sm:col-span-1">
                  <p className="text-xs text-[#A6B0BF]">Винрейт</p>
                  <p className="text-3xl font-bold text-[#F4F6F9] mt-1 leading-none">
                    <AnimatedNumber value={completedSummary?.winrate ?? manualWinRate} suffix="%" />
                  </p>
                </div>
              </div>
              <p className="text-xs text-[#A6B0BF] leading-relaxed">
                {completedSummary
                  ? `Рассчитано автоматически по ${completedSummary.count} завершённым матчам.`
                  : 'Завершённых матчей с результатами пока нет — используются значения ручного учёта.'}
              </p>
            </SurfaceCard>

            <SurfaceCard className="lg:col-span-6 rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6F9]">
                Ручные показатели и турнир
              </h2>
              <form onSubmit={handleSaveStats} className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6B0BF]">Победы</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditRoster}
                      value={wins}
                      onChange={(e) => setWins(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6B0BF]">Поражения</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditRoster}
                      value={losses}
                      onChange={(e) => setLosses(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6B0BF]">Серия</label>
                    <input
                      type="number"
                      disabled={!canEditRoster}
                      value={streak}
                      onChange={(e) => setStreak(e.target.value)}
                      className="w-full min-h-[42px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none disabled:opacity-60"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6B0BF]">Лига / турнир</label>
                  <input
                    type="text"
                    disabled={!canEditRoster}
                    value={tournamentNote}
                    onChange={(e) => setTournamentNote(e.target.value)}
                    placeholder="Например: открытые квалификации"
                    className="w-full min-h-[42px] px-3.5 bg-[#171A21] border border-white/10 rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none disabled:opacity-60"
                  />
                </div>
                {canEditRoster && (
                  <Button type="submit" variant="primary" size="md" disabled={savingStats}>
                    {savingStats ? 'Сохранение...' : 'Сохранить'}
                  </Button>
                )}
              </form>
            </SurfaceCard>
          </div>
        </div>
      )}

      {/* SUB-TAB: ЗАДАЧИ */}
      {subTab === 'tasks' && (
        <TasksPanel
          team={team}
          canManage={canEditRoster}
          onCreateTask={async (data: {
            title: string;
            description: string;
            category: TaskCategory;
            assigneeMemberId: string | null;
            dueDateISO: string | null;
          }) => {
            const res = await api.addTask(team.id, data);
            onTeamUpdated(res.team);
            onToast('Задача создана');
          }}
          onUpdateTask={async (
            taskId: string,
            data: Partial<{
              title: string;
              description: string;
              category: TaskCategory;
              assigneeMemberId: string | null;
              dueDateISO: string | null;
              status: TaskStatus;
            }>
          ) => {
            const res = await api.updateTask(team.id, taskId, data);
            onTeamUpdated(res.team);
            if (data.status) onToast('Статус задачи обновлён');
            else onToast('Задача обновлена');
          }}
          onDeleteTask={async (taskId: string) => {
            const res = await api.deleteTask(team.id, taskId);
            onTeamUpdated(res.team);
            onToast('Задача удалена');
          }}
        />
      )}

      {/* SUB-TAB: ПРИГЛАШЕНИЯ */}
      {subTab === 'invites' && (
        <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div className="space-y-0.5">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                <Link2 className="w-5 h-5 brand-text" />
                Приглашения в команду
              </h2>
              <p className="text-xs text-[#A6B0BF]">
                {team.inviteEnabled
                  ? 'Новые участники могут вступить по текущему коду или ссылке.'
                  : 'Вступление по коду и ссылкам сейчас отключено.'}
              </p>
            </div>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                team.inviteEnabled
                  ? 'text-[#4ADE80] border-[#4ADE80]/30 bg-[#4ADE80]/10'
                  : 'text-[#FCA5A5] border-[#EF4444]/30 bg-[#EF4444]/10'
              }`}
            >
              {team.inviteEnabled ? 'Активны' : 'Отключены'}
            </span>
          </div>

          {team.inviteCode ? (
            <div className="space-y-5">
              {/* Current invite code */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#A6B0BF]">Текущий код приглашения</div>
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 p-4 bg-[#171A21] border border-white/10 rounded-xl transition-opacity ${
                    team.inviteEnabled ? '' : 'opacity-60'
                  }`}
                >
                  <span className="font-mono-tabular text-xl sm:text-2xl font-bold brand-text tracking-[0.14em] select-all">
                    {team.inviteCode}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      copyValue('inv-code', team.inviteCode!, 'Код приглашения скопирован')
                    }
                  >
                    {copiedKey === 'inv-code' ? (
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'inv-code' ? 'Скопировано' : 'Копировать код'}
                  </Button>
                </div>
              </div>

              {/* Join links */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#A6B0BF]">Ссылка для вступления</div>
                  <div
                    className={`flex items-center gap-2 p-2.5 pl-3.5 bg-[#171A21] border border-white/10 rounded-xl transition-opacity ${
                      team.inviteEnabled ? '' : 'opacity-60'
                    }`}
                  >
                    <span className="flex-1 min-w-0 truncate font-mono-tabular text-xs text-[#F4F6F9] select-all">
                      {webInviteLink}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        copyValue('inv-web', webInviteLink, 'Ссылка для вступления скопирована')
                      }
                      className="shrink-0"
                    >
                      {copiedKey === 'inv-web' ? (
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 brand-text" />
                      )}
                      {copiedKey === 'inv-web' ? 'Готово' : 'Копировать ссылку'}
                    </Button>
                  </div>
                </div>

                {tgInviteLink && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-[#A6B0BF]">
                      Ссылка для Telegram Mini App
                    </div>
                    <div
                      className={`flex items-center gap-2 p-2.5 pl-3.5 bg-[#171A21] border border-white/10 rounded-xl transition-opacity ${
                        team.inviteEnabled ? '' : 'opacity-60'
                      }`}
                    >
                      <span className="flex-1 min-w-0 truncate font-mono-tabular text-xs text-[#F4F6F9] select-all">
                        {tgInviteLink}
                      </span>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          copyValue('inv-tg', tgInviteLink, 'Telegram Mini App ссылка скопирована')
                        }
                        className="shrink-0"
                      >
                        {copiedKey === 'inv-tg' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === 'inv-tg' ? 'Готово' : 'Копировать'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Manager controls */}
              {isManager ? (
                <div className="pt-4 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleRotateInvite}
                      disabled={rotatingInvite || togglingInvite}
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${rotatingInvite ? 'animate-spin' : ''}`}
                      />
                      {rotatingInvite ? 'Генерация...' : 'Сгенерировать новый код'}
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
                        ? 'Сохранение...'
                        : team.inviteEnabled
                          ? 'Отключить приглашения'
                          : 'Включить приглашения'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-[#6B7482] leading-relaxed">
                    После генерации нового кода старый код и прежние ссылки перестанут работать.
                    Игроки, вступившие по приглашению, получают роль «Игрок».
                  </p>
                </div>
              ) : (
                <div className="pt-3 border-t border-white/[0.08] text-xs text-[#6B7482]">
                  Вы можете копировать код и ссылки. Генерировать новый код и отключать
                  приглашения может только менеджер команды.
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-[#0D0F13]/80 border border-white/[0.06]">
              <Lock className="w-4 h-4 text-[#A6B0BF] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F4F6F9]">
                  Доступно только руководству команды
                </p>
                <p className="text-xs text-[#A6B0BF] leading-relaxed">
                  Код приглашения и ссылки для вступления видят менеджер, тренер и капитан команды.
                </p>
              </div>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* SUB-TAB: НАСТРОЙКИ (Telegram Integration) */}
      {subTab === 'settings' && (
        <div className="space-y-5">
          {/* Telegram Group & Bot Sync */}
          <SurfaceCard className="rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-white/[0.08] pb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#F4F6F9] flex items-center gap-2">
                <Send className="w-4 h-4 brand-text" />
                Telegram-группа и бот
              </h2>
              <span className="text-xs text-[#A6B0BF]">
                {team.telegramGroupId ? 'Привязана' : 'Не привязана'}
              </span>
            </div>

            <form onSubmit={handleSaveTelegramGroup} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="tg-group-id" className="text-xs font-medium text-[#A6B0BF] block">
                  Chat ID Telegram-группы
                </label>
                <input
                  id="tg-group-id"
                  type="text"
                  disabled={!isManager}
                  value={tgGroupId}
                  onChange={(e) => setTgGroupId(e.target.value)}
                  placeholder="-1001234567890"
                  className="w-full min-h-[44px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] placeholder:text-[#6B7482] outline-none disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tg-group-title" className="text-xs font-medium text-[#A6B0BF] block">
                  Название группы (для отображения)
                </label>
                <input
                  id="tg-group-title"
                  type="text"
                  disabled={!isManager}
                  value={tgGroupTitle}
                  onChange={(e) => setTgGroupTitle(e.target.value)}
                  placeholder="Название Telegram-группы"
                  className="w-full min-h-[44px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none disabled:opacity-60"
                />
              </div>

              {isManager && (
                <Button type="submit" variant="secondary" size="md" disabled={savingTg}>
                  {savingTg ? 'Сохранение...' : 'Сохранить привязку группы'}
                </Button>
              )}
            </form>

            <div className="p-3.5 bg-[#0D0F13]/80 border border-white/[0.06] rounded-xl space-y-2">
              <p className="text-xs text-[#A6B0BF] leading-relaxed">
                Telegram Bot API не позволяет автоматически получить полный список всех участников
                обычной группы или супергруппы. Игроки попадают в команду через ссылку-приглашение,
                кнопку вступления в Mini App или команду регистрации в вашем Python-боте.
              </p>
              <button
                type="button"
                onClick={() => setShowBotApiDocs((v) => !v)}
                className="text-xs font-semibold brand-text hover:underline cursor-pointer"
              >
                {showBotApiDocs ? 'Скрыть API для bot.py' : 'Показать эндпоинты для bot.py'}
              </button>
              {showBotApiDocs && (
                <ul className="text-[11px] font-mono-tabular text-[#A6B0BF] space-y-1 pt-2 border-t border-white/[0.08]">
                  <li>GET /api/bot/teams/by-group/:chatId</li>
                  <li>GET /api/bot/teams/{team.id}/summary</li>
                  <li>POST /api/bot/teams/{team.id}/link-group</li>
                  <li>POST /api/bot/teams/{team.id}/members/sync</li>
                  <li>POST /api/bot/teams/{team.id}/matches/:matchId/rsvp</li>
                  <li>GET /api/bot/teams/{team.id}/reminders</li>
                  <li className="text-[#6B7482] font-sans pt-1">
                    Заголовок: X-Bot-Api-Key (переменная BOT_API_KEY на сервере).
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
          title="Добавить игрока"
          titleId="settings-add-member-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsAddMemberOpen(false)}
        >
          <form onSubmit={handleAddMember} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="sm-nick" className="text-xs font-medium text-[#A6B0BF] block">
                Никнейм
              </label>
              <input
                id="sm-nick"
                type="text"
                value={newNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewNick(e.target.value)}
                placeholder="Ник игрока"
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-tg" className="text-xs font-medium text-[#A6B0BF] block">
                Telegram username (необязательно)
              </label>
              <input
                id="sm-tg"
                type="text"
                value={newTgUsername}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewTgUsername(e.target.value)}
                placeholder="@username"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-steam" className="text-xs font-medium text-[#A6B0BF] block">
                SteamID64 (необязательно, для Leetify)
              </label>
              <input
                id="sm-steam"
                type="text"
                value={newSteamId64}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewSteamId64(e.target.value)}
                placeholder="76561198000000000"
                className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sm-game-role" className="text-xs font-medium text-[#A6B0BF] block">
                  Игровая роль
                </label>
                <select
                  id="sm-game-role"
                  value={newGameRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewGameRole(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sm-squad" className="text-xs font-medium text-[#A6B0BF] block">
                  Состав
                </label>
                <select
                  id="sm-squad"
                  value={newSquad}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewSquad(e.target.value as 'main' | 'bench')}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  <option value="bench">Запас</option>
                  <option value="main">Основа</option>
                </select>
              </div>
            </div>

            {isManager && (
              <div className="space-y-1.5">
                <label htmlFor="sm-team-role" className="text-xs font-medium text-[#A6B0BF] block">
                  Роль доступа
                </label>
                <select
                  id="sm-team-role"
                  value={newTeamRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewTeamRole(e.target.value as TeamRole)}
                  className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 rounded-xl text-sm text-[#F4F6F9] outline-none"
                >
                  <option value="player">Игрок</option>
                  <option value="captain">Капитан</option>
                  <option value="coach">Тренер</option>
                  <option value="manager">Менеджер</option>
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
                Отмена
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1">
                Добавить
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
