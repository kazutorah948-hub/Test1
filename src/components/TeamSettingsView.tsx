import { useState, type ChangeEvent, type FormEvent } from 'react';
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
} from 'lucide-react';
import {
  PLAYER_ROLES,
  TEAM_ROLE_LABELS,
  type AppConfig,
  type TeamDetail,
  type TeamRole,
  type TeamSummary,
} from '../types';
import { api } from '../lib/api';
import { compressLogoFile } from '../lib/imageUpload';
import { TeamLogo } from './TeamLogo';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';

interface TeamSettingsViewProps {
  team: TeamDetail;
  config: AppConfig | null;
  onTeamUpdated: (team: TeamDetail, teams?: TeamSummary[]) => void;
  onOpenCreateTeam: () => void;
  onOpenJoinTeam: () => void;
  onToast: (msg: string) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  manual: 'Вручную',
  invite: 'По приглашению',
  telegram_bot: 'Telegram-бот',
  migration: 'x-fight (импорт)',
};

export function TeamSettingsView({
  team,
  config,
  onTeamUpdated,
  onOpenCreateTeam,
  onOpenJoinTeam,
  onToast,
}: TeamSettingsViewProps) {
  const isManager = team.myRole === 'manager';
  const canEditRoster =
    team.myRole === 'manager' || team.myRole === 'coach' || team.myRole === 'captain';

  // Identity form
  const [name, setName] = useState(team.name);
  const [tag, setTag] = useState(team.tag);
  const [logoUrl, setLogoUrl] = useState<string | null>(team.logoUrl);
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

  // Copy states
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [showBotApiDocs, setShowBotApiDocs] = useState(false);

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
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onToast(label);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      onToast('Не удалось скопировать');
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

  const handleSaveIdentity = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingIdentity(true);
    try {
      const res = await api.updateTeam(team.id, {
        name: name.trim(),
        tag: tag.trim().toUpperCase(),
        logoUrl,
      });
      onTeamUpdated(res.team, res.teams);
      onToast('Настройки команды сохранены');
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
    try {
      const res = await api.rotateInvite(team.id);
      onTeamUpdated(res.team);
      onToast('Создан новый код приглашения');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить код');
    }
  };

  const handleToggleInvite = async () => {
    try {
      const res = await api.updateTeam(team.id, {
        inviteEnabled: !team.inviteEnabled,
      });
      onTeamUpdated(res.team, res.teams);
      onToast(res.team.inviteEnabled ? 'Приглашения включены' : 'Приглашения отключены');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления');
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
    setError('');
    try {
      const res = await api.addMember(team.id, {
        nick: newNick.trim(),
        gameRole: newGameRole,
        teamRole: isManager ? newTeamRole : 'player',
        squad: newSquad,
        telegramUsername: newTgUsername.trim().replace(/^@/, ''),
      });
      onTeamUpdated(res.team);
      setNewNick('');
      setNewTgUsername('');
      setIsAddMemberOpen(false);
      onToast('Игрок добавлен');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить игрока');
    }
  };

  const totalPlayed = team.stats.wins + team.stats.losses;
  const winRate = totalPlayed > 0 ? Math.round((team.stats.wins / totalPlayed) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#292D34] pb-4">
        <div className="flex items-center gap-3.5">
          <TeamLogo
            name={team.name}
            tag={team.tag}
            logoUrl={team.logoUrl}
            sizeClass="w-12 h-12"
            textClass="text-lg"
          />
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F6F7] leading-none">
              {team.name}
            </h1>
            <p className="text-xs text-[#9AA0AA] mt-1">
              Тег: <span className="font-mono-tabular text-[#F5F6F7]">{team.tag}</span>
              <span aria-hidden="true"> · </span>
              Ваша роль: <span className="text-[#B4FF39] font-semibold">{TEAM_ROLE_LABELS[team.myRole]}</span>
              <span aria-hidden="true"> · </span>
              ID: <span className="font-mono-tabular">{team.id}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenJoinTeam}
            className="min-h-[40px] px-3.5 rounded-[4px] border border-[#343942] bg-[#181A1E] hover:bg-[#1F2228] text-xs font-semibold text-[#F5F6F7] cursor-pointer whitespace-nowrap"
          >
            Вступить по коду
          </button>
          <button
            type="button"
            onClick={onOpenCreateTeam}
            className="min-h-[40px] px-3.5 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-xs font-semibold text-[#111214] cursor-pointer whitespace-nowrap"
          >
            + Новая команда
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-[4px] border border-[#FF4D4F]/60 bg-[#211516] text-xs text-[#FF8A8A]">
          {error}
        </div>
      )}

      {/* Grid: Identity + Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Identity & Logo */}
        <section className="lg:col-span-7 bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#292D34] pb-2.5">
            <h2 className="font-display text-xl font-semibold text-[#F5F6F7]">
              Профиль команды
            </h2>
            <button
              type="button"
              onClick={() => copyValue('team-id', team.id, 'ID команды скопирован')}
              className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#9AA0AA] hover:text-[#B4FF39] cursor-pointer"
            >
              {copiedKey === 'team-id' ? (
                <Check className="w-3.5 h-3.5 text-[#B4FF39]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>ID</span>
            </button>
          </div>

          <form onSubmit={handleSaveIdentity} className="space-y-4">
            <div className="flex items-center gap-4">
              <TeamLogo
                name={name}
                tag={tag}
                logoUrl={logoUrl}
                sizeClass="w-14 h-14"
                textClass="text-xl"
              />
              {isManager ? (
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#B4FF39]" />
                    Загрузить логотип
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl(null)}
                      className="min-h-[38px] px-2.5 text-xs font-medium text-[#FF4D4F] hover:bg-[#1F2228] rounded-[4px] cursor-pointer"
                    >
                      Убрать
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#6C727D]">
                  Изменять логотип, название и тег может только менеджер команды.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="cfg-name" className="text-xs font-medium text-[#9AA0AA] block">
                  Название
                </label>
                <input
                  id="cfg-name"
                  type="text"
                  disabled={!isManager}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cfg-tag" className="text-xs font-medium text-[#9AA0AA] block">
                  Тег
                </label>
                <input
                  id="cfg-tag"
                  type="text"
                  disabled={!isManager}
                  value={tag}
                  onChange={(e) => setTag(e.target.value.toUpperCase())}
                  maxLength={8}
                  className="w-full min-h-[44px] px-3 bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm font-mono-tabular uppercase text-[#F5F6F7] outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {isManager && (
              <button
                type="submit"
                disabled={savingIdentity}
                className="min-h-[44px] px-5 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-xs font-semibold text-[#111214] cursor-pointer disabled:opacity-60"
              >
                {savingIdentity ? 'Сохранение...' : 'Сохранить настройки'}
              </button>
            )}
          </form>
        </section>

        {/* Team Stats */}
        <section className="lg:col-span-5 bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-4">
          <div className="border-b border-[#292D34] pb-2.5 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold text-[#F5F6F7]">
              Статистика команды
            </h2>
            <span className="font-mono-tabular text-sm font-semibold text-[#B4FF39]">
              {winRate}% побед
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 pb-2">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#B4FF39] leading-none">
                {team.stats.wins}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Победы</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#FF4D4F] leading-none">
                {team.stats.losses}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Поражения</p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#F5F6F7] leading-none">
                {team.stats.streak > 0 ? `+${team.stats.streak}` : team.stats.streak}
              </p>
              <p className="text-xs text-[#9AA0AA] mt-1">Серия</p>
            </div>
          </div>

          <form onSubmit={handleSaveStats} className="space-y-3 pt-2 border-t border-[#292D34]">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={0}
                disabled={!canEditRoster}
                aria-label="Победы"
                value={wins}
                onChange={(e) => setWins(e.target.value)}
                className="min-h-[42px] px-2.5 bg-[#111214] border border-[#292D34] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] outline-none disabled:opacity-60"
              />
              <input
                type="number"
                min={0}
                disabled={!canEditRoster}
                aria-label="Поражения"
                value={losses}
                onChange={(e) => setLosses(e.target.value)}
                className="min-h-[42px] px-2.5 bg-[#111214] border border-[#292D34] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] outline-none disabled:opacity-60"
              />
              <input
                type="number"
                disabled={!canEditRoster}
                aria-label="Серия"
                value={streak}
                onChange={(e) => setStreak(e.target.value)}
                className="min-h-[42px] px-2.5 bg-[#111214] border border-[#292D34] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] outline-none disabled:opacity-60"
              />
            </div>
            <input
              type="text"
              disabled={!canEditRoster}
              value={tournamentNote}
              onChange={(e) => setTournamentNote(e.target.value)}
              placeholder="Лига / турнир (например: ESEA Main)"
              className="w-full min-h-[42px] px-3 bg-[#111214] border border-[#292D34] rounded-[4px] text-xs text-[#F5F6F7] placeholder:text-[#6C727D] outline-none disabled:opacity-60"
            />
            {canEditRoster && (
              <button
                type="submit"
                disabled={savingStats}
                className="min-h-[40px] px-4 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] cursor-pointer"
              >
                {savingStats ? 'Сохранение...' : 'Обновить статистику'}
              </button>
            )}
          </form>
        </section>
      </div>

      {/* Members & RBAC Management */}
      <section className="bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#292D34] pb-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F5F6F7]">
              Участники и роли ({team.members.length})
            </h2>
            <p className="text-xs text-[#9AA0AA]">
              Роли доступа: менеджер, тренер, капитан, игрок.
            </p>
          </div>
          {canEditRoster && (
            <button
              type="button"
              onClick={() => setIsAddMemberOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-[4px] bg-[#1F2228] hover:bg-[#292D34] border border-[#343942] text-xs font-semibold text-[#F5F6F7] cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#B4FF39]" />
              Добавить игрока
            </button>
          )}
        </div>

        <ul className="divide-y divide-[#292D34]">
          {team.members.map((member) => {
            const isMe = member.id === team.myMemberId;
            return (
              <li
                key={member.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold text-[#F5F6F7]">
                      {member.nick}
                      {isMe ? ' (Вы)' : ''}
                    </span>
                    <span className="text-xs text-[#9AA0AA]">{member.gameRole}</span>
                    <span aria-hidden="true" className="text-[#6C727D]">
                      ·
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        member.squad === 'main' ? 'text-[#B4FF39]' : 'text-[#9AA0AA]'
                      }`}
                    >
                      {member.squad === 'main' ? 'Основа' : 'Запас'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6C727D]">
                    {member.telegramUsername ? `@${member.telegramUsername} · ` : ''}
                    Источник: {SOURCE_LABELS[member.source] ?? member.source}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isManager ? (
                    <select
                      aria-label={`Роль для ${member.nick}`}
                      value={member.teamRole}
                      onChange={(e) =>
                        handleRoleChange(member.id, e.target.value as TeamRole)
                      }
                      className="min-h-[38px] px-2.5 bg-[#111214] border border-[#292D34] rounded-[4px] text-xs font-semibold text-[#F5F6F7] outline-none cursor-pointer"
                    >
                      <option value="manager">Менеджер</option>
                      <option value="coach">Тренер</option>
                      <option value="captain">Капитан</option>
                      <option value="player">Игрок</option>
                    </select>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2C7CF] px-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#9AA0AA]" />
                      {TEAM_ROLE_LABELS[member.teamRole]}
                    </span>
                  )}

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
                      className="min-h-[38px] px-2.5 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-medium text-[#F5F6F7] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#9AA0AA]" />
                      <span>{member.squad === 'main' ? 'В запас' : 'В основу'}</span>
                    </button>
                  )}

                  {isManager && !isMe && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id, member.nick)}
                      aria-label={`Удалить ${member.nick}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[4px] text-[#6C727D] hover:text-[#FF4D4F] hover:bg-[#1F2228] cursor-pointer"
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

      {/* Invite Link & Telegram Group */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Invite Link */}
        <section className="bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#292D34] pb-2.5">
            <h2 className="font-display text-xl font-semibold text-[#F5F6F7] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#B4FF39]" />
              Ссылка-приглашение
            </h2>
            {isManager && (
              <button
                type="button"
                onClick={handleToggleInvite}
                className={`text-xs font-semibold cursor-pointer ${
                  team.inviteEnabled ? 'text-[#B4FF39]' : 'text-[#FF4D4F]'
                }`}
              >
                {team.inviteEnabled ? 'Включено' : 'Отключено'}
              </button>
            )}
          </div>

          {team.inviteCode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 p-3 bg-[#111214] border border-[#292D34] rounded-[4px]">
                <span className="font-mono-tabular text-base font-bold text-[#B4FF39] tracking-wider">
                  {team.inviteCode}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyValue('inv-code', team.inviteCode!, 'Код приглашения скопирован')
                    }
                    className="min-h-[36px] px-3 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] cursor-pointer"
                  >
                    {copiedKey === 'inv-code' ? 'Готово' : 'Код'}
                  </button>
                  {isManager && (
                    <button
                      type="button"
                      onClick={handleRotateInvite}
                      aria-label="Сгенерировать новый код"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-[#9AA0AA] hover:text-[#F5F6F7] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  copyValue('inv-web', webInviteLink, 'Ссылка на сайт скопирована')
                }
                className="w-full min-h-[44px] px-4 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#B4FF39]" />
                {copiedKey === 'inv-web'
                  ? 'Ссылка скопирована'
                  : 'Скопировать веб-ссылку для вступления'}
              </button>

              {tgInviteLink && (
                <button
                  type="button"
                  onClick={() =>
                    copyValue('inv-tg', tgInviteLink, 'Telegram Mini App ссылка скопирована')
                  }
                  className="w-full min-h-[44px] px-4 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-xs font-semibold text-[#111214] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {copiedKey === 'inv-tg'
                    ? 'Скопировано'
                    : 'Скопировать ссылку для Telegram Mini App'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#6C727D]">
              Ссылку-приглашение видят менеджер, тренер и капитан команды.
            </p>
          )}
        </section>

        {/* Telegram Group & Bot Sync */}
        <section className="bg-[#181A1E] border border-[#292D34] rounded-[4px] p-5 space-y-4">
          <div className="border-b border-[#292D34] pb-2.5 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-[#F5F6F7] flex items-center gap-2">
              <Send className="w-4 h-4 text-[#B4FF39]" />
              Telegram-группа и бот
            </h2>
            <span className="text-xs text-[#9AA0AA]">
              {team.telegramGroupId ? 'Привязана' : 'Не привязана'}
            </span>
          </div>

          <form onSubmit={handleSaveTelegramGroup} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="tg-group-id" className="text-xs font-medium text-[#9AA0AA] block">
                Chat ID Telegram-группы
              </label>
              <input
                id="tg-group-id"
                type="text"
                disabled={!isManager}
                value={tgGroupId}
                onChange={(e) => setTgGroupId(e.target.value)}
                placeholder="-1001234567890"
                className="w-full min-h-[44px] px-3 bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] placeholder:text-[#6C727D] outline-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tg-group-title" className="text-xs font-medium text-[#9AA0AA] block">
                Название группы (для отображения)
              </label>
              <input
                id="tg-group-title"
                type="text"
                disabled={!isManager}
                value={tgGroupTitle}
                onChange={(e) => setTgGroupTitle(e.target.value)}
                placeholder="Например: x-fight | CS2 Main"
                className="w-full min-h-[44px] px-3 bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none disabled:opacity-60"
              />
            </div>

            {isManager && (
              <button
                type="submit"
                disabled={savingTg}
                className="min-h-[42px] px-4 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] cursor-pointer"
              >
                {savingTg ? 'Сохранение...' : 'Сохранить привязку группы'}
              </button>
            )}
          </form>

          <div className="p-3 bg-[#111214] border border-[#292D34] rounded-[4px] space-y-2">
            <p className="text-xs text-[#9AA0AA] leading-relaxed">
              Telegram Bot API не позволяет автоматически получить полный список всех участников
              обычной группы или супергруппы. Игроки попадают в команду через ссылку-приглашение,
              кнопку вступления в Mini App или команду регистрации в вашем Python-боте (`bot.py`).
            </p>
            <button
              type="button"
              onClick={() => setShowBotApiDocs((v) => !v)}
              className="text-xs font-semibold text-[#B4FF39] hover:underline cursor-pointer"
            >
              {showBotApiDocs ? 'Скрыть API для bot.py' : 'Показать эндпоинты для bot.py'}
            </button>
            {showBotApiDocs && (
              <ul className="text-[11px] font-mono-tabular text-[#C2C7CF] space-y-1 pt-1 border-t border-[#292D34]">
                <li>GET /api/bot/teams/by-group/:chatId</li>
                <li>GET /api/bot/teams/{team.id}/summary</li>
                <li>POST /api/bot/teams/{team.id}/link-group</li>
                <li>POST /api/bot/teams/{team.id}/members/sync</li>
                <li>POST /api/bot/teams/{team.id}/matches/:matchId/rsvp</li>
                <li>GET /api/bot/teams/{team.id}/reminders</li>
                <li className="text-[#6C727D] font-sans pt-1">
                  Заголовок: X-Bot-Api-Key (переменная BOT_API_KEY на сервере).
                </li>
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Add Member Full-Screen Modal */}
      {isAddMemberOpen && (
        <ModalSheet
          title="Добавить игрока"
          titleId="settings-add-member-title"
          maxWidthClass="sm:max-w-sm"
          onClose={() => setIsAddMemberOpen(false)}
        >
          <form onSubmit={handleAddMember} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="sm-nick" className="text-xs font-medium text-[#9AA0AA] block">
                Никнейм
              </label>
              <input
                id="sm-nick"
                type="text"
                value={newNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewNick(e.target.value)}
                placeholder="Например: kross"
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sm-tg" className="text-xs font-medium text-[#9AA0AA] block">
                Telegram username (необязательно)
              </label>
              <input
                id="sm-tg"
                type="text"
                value={newTgUsername}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setNewTgUsername(e.target.value)}
                placeholder="@username"
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sm-game-role" className="text-xs font-medium text-[#9AA0AA] block">
                  Игровая роль
                </label>
                <select
                  id="sm-game-role"
                  value={newGameRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewGameRole(e.target.value)}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sm-squad" className="text-xs font-medium text-[#9AA0AA] block">
                  Состав
                </label>
                <select
                  id="sm-squad"
                  value={newSquad}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewSquad(e.target.value as 'main' | 'bench')}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
                >
                  <option value="bench">Запас</option>
                  <option value="main">Основа</option>
                </select>
              </div>
            </div>

            {isManager && (
              <div className="space-y-1.5">
                <label htmlFor="sm-team-role" className="text-xs font-medium text-[#9AA0AA] block">
                  Роль доступа
                </label>
                <select
                  id="sm-team-role"
                  value={newTeamRole}
                  onFocus={scrollFieldIntoView}
                  onChange={(e) => setNewTeamRole(e.target.value as TeamRole)}
                  className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
                >
                  <option value="player">Игрок</option>
                  <option value="captain">Капитан</option>
                  <option value="coach">Тренер</option>
                  <option value="manager">Менеджер</option>
                </select>
              </div>
            )}

            <div className="pt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setIsAddMemberOpen(false)}
                className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] cursor-pointer"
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
    </div>
  );
}
