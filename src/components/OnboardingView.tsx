import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, Trash2, Users, Plus, ArrowRight, Check } from 'lucide-react';
import { PLAYER_ROLES, type TeamDetail, type TeamSummary } from '../types';
import { api } from '../lib/api';
import { compressLogoFile } from '../lib/imageUpload';
import { TeamLogo } from './TeamLogo';
import { scrollFieldIntoView } from './ModalSheet';

interface OnboardingViewProps {
  initialMode?: 'choose' | 'create' | 'join';
  initialInviteCode?: string;
  defaultNick: string;
  onTeamReady: (team: TeamDetail, teams: TeamSummary[]) => void;
  onCancel?: () => void;
}

export function OnboardingView({
  initialMode = 'choose',
  initialInviteCode = '',
  defaultNick,
  onTeamReady,
  onCancel,
}: OnboardingViewProps) {
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(
    initialInviteCode ? 'join' : initialMode
  );

  // Create team state
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [creatorNick, setCreatorNick] = useState(defaultNick);
  const [creatorGameRole, setCreatorGameRole] = useState<string>(PLAYER_ROLES[0]);

  // Join team state
  const [inviteInput, setInviteInput] = useState(initialInviteCode);
  const [joinNick, setJoinNick] = useState(defaultNick);
  const [joinGameRole, setJoinGameRole] = useState<string>(PLAYER_ROLES[5]);
  const [invitePreview, setInvitePreview] = useState<{
    name: string;
    tag: string;
    logoUrl: string | null;
    memberCount: number;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const extractCode = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed.includes('invite=')) {
      return new URLSearchParams(trimmed.split('?')[1] ?? '').get('invite') ?? trimmed;
    }
    return trimmed.replace(/^join_/i, '').toUpperCase();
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

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Введите название команды (минимум 2 символа)');
      return;
    }
    if (tag.trim().length < 2) {
      setError('Введите тег команды (2–8 символов)');
      return;
    }

    setBusy(true);
    try {
      const res = await api.createTeam({
        name: name.trim(),
        tag: tag.trim().toUpperCase(),
        logoUrl,
        creatorNick: creatorNick.trim() || defaultNick,
        creatorGameRole,
      });
      onTeamReady(res.team, res.teams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать команду');
    } finally {
      setBusy(false);
    }
  };

  const handleLookupInvite = async () => {
    const code = extractCode(inviteInput);
    if (!code) {
      setError('Введите код или ссылку-приглашение');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const preview = await api.getInvitePreview(code);
      setInvitePreview(preview);
    } catch (err) {
      setInvitePreview(null);
      setError(err instanceof Error ? err.message : 'Код не найден');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinTeam = async (e: FormEvent) => {
    e.preventDefault();
    const code = extractCode(inviteInput);
    if (!code) {
      setError('Введите код или ссылку-приглашение');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await api.joinTeam({
        inviteCode: code,
        nick: joinNick.trim() || defaultNick,
        gameRole: joinGameRole,
      });
      onTeamReady(res.team, res.teams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось вступить в команду');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-4 sm:py-8 space-y-6">
      <div className="space-y-2 border-b border-[#292D34] pb-4">
        <p className="text-xs font-medium text-[#B4FF39]">
          Управление киберспортивными командами CS2
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F6F7] leading-tight">
          {mode === 'choose' && 'Начало работы'}
          {mode === 'create' && 'Создание команды'}
          {mode === 'join' && 'Вступление в команду'}
        </h1>
        <p className="text-sm text-[#9AA0AA]">
          {mode === 'choose' &&
            'Создайте собственную команду как менеджер или вступите в существующую по коду приглашения.'}
          {mode === 'create' &&
            'Вы автоматически получите роль менеджера, уникальный ID команды и ссылку-приглашение для состава.'}
          {mode === 'join' &&
            'Вставьте код приглашения или ссылку от менеджера команды.'}
        </p>
      </div>

      {mode === 'choose' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => setMode('create')}
            className="text-left p-5 bg-[#181A1E] hover:bg-[#1F2228] border border-[#B4FF39]/60 rounded-[4px] transition-colors cursor-pointer space-y-3"
          >
            <div className="w-10 h-10 rounded-[4px] bg-[#B4FF39] text-[#111214] flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F5F6F7]">
                Создать команду
              </h2>
              <p className="text-xs text-[#9AA0AA] mt-1 leading-relaxed">
                Название, тег, логотип, отдельный маппул, расписание и база демок.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4FF39]">
              Перейти <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMode('join')}
            className="text-left p-5 bg-[#181A1E] hover:bg-[#1F2228] border border-[#292D34] hover:border-[#434A55] rounded-[4px] transition-colors cursor-pointer space-y-3"
          >
            <div className="w-10 h-10 rounded-[4px] bg-[#1F2228] border border-[#343942] text-[#F5F6F7] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F5F6F7]">
                Вступить по коду
              </h2>
              <p className="text-xs text-[#9AA0AA] mt-1 leading-relaxed">
                Присоединиться к составу по уникальному коду или ссылке-приглашению.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F6F7]">
              Ввести код <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}

      {mode === 'create' && (
        <form onSubmit={handleCreateTeam} className="space-y-4">
          {/* Logo Upload Preview */}
          <div className="flex items-center gap-4 p-4 bg-[#181A1E] border border-[#292D34] rounded-[4px]">
            <TeamLogo
              name={name || 'TM'}
              tag={tag || 'TM'}
              logoUrl={logoUrl}
              sizeClass="w-16 h-16"
              textClass="text-2xl"
            />
            <div className="space-y-2 flex-1 min-w-0">
              <p className="text-xs font-medium text-[#9AA0AA]">
                Логотип команды (PNG, JPEG, WebP)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[4px] bg-[#1F2228] hover:bg-[#292D34] border border-[#343942] text-xs font-semibold text-[#F5F6F7] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#B4FF39]" />
                  <span>Загрузить</span>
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
                    className="inline-flex items-center gap-1 min-h-[38px] px-2.5 text-xs font-medium text-[#FF4D4F] hover:bg-[#1F2228] rounded-[4px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Убрать
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="team-name" className="text-xs font-medium text-[#9AA0AA] block">
                Название команды
              </label>
              <input
                id="team-name"
                type="text"
                value={name}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например: Nova Five"
                maxLength={40}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="team-tag" className="text-xs font-medium text-[#9AA0AA] block">
                Тег (2–8)
              </label>
              <input
                id="team-tag"
                type="text"
                value={tag}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setTag(e.target.value.toUpperCase())}
                placeholder="N5"
                maxLength={8}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm font-mono-tabular uppercase text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="creator-nick" className="text-xs font-medium text-[#9AA0AA] block">
                Ваш ник в команде
              </label>
              <input
                id="creator-nick"
                type="text"
                value={creatorNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setCreatorNick(e.target.value)}
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="creator-role" className="text-xs font-medium text-[#9AA0AA] block">
                Игровая роль
              </label>
              <select
                id="creator-role"
                value={creatorGameRole}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setCreatorGameRole(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              >
                {PLAYER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className="text-xs text-[#FF4D4F]">{error}</p>}

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={() => (onCancel ? onCancel() : setMode('choose'))}
              className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] cursor-pointer"
            >
              Назад
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[48px] rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Создание...' : 'Создать команду'}
            </button>
          </div>
        </form>
      )}

      {mode === 'join' && (
        <form onSubmit={handleJoinTeam} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="invite-code" className="text-xs font-medium text-[#9AA0AA] block">
              Код или ссылка-приглашение
            </label>
            <div className="flex gap-2">
              <input
                id="invite-code"
                type="text"
                value={inviteInput}
                onFocus={scrollFieldIntoView}
                onChange={(e) => {
                  setInviteInput(e.target.value);
                  setInvitePreview(null);
                  if (error) setError('');
                }}
                placeholder="Например: XFIGHT01"
                className="flex-1 min-h-[46px] px-3.5 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm font-mono-tabular text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
              />
              <button
                type="button"
                onClick={handleLookupInvite}
                disabled={busy}
                className="min-h-[46px] px-4 rounded-[4px] border border-[#343942] bg-[#1F2228] hover:bg-[#292D34] text-xs font-semibold text-[#F5F6F7] cursor-pointer whitespace-nowrap"
              >
                Проверить
              </button>
            </div>
          </div>

          {invitePreview && (
            <div className="flex items-center gap-3.5 p-3.5 bg-[#191E15] border border-[#B4FF39]/60 rounded-[4px]">
              <TeamLogo
                name={invitePreview.name}
                tag={invitePreview.tag}
                logoUrl={invitePreview.logoUrl}
                sizeClass="w-11 h-11"
                textClass="text-sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#F5F6F7] truncate">
                  {invitePreview.name} ({invitePreview.tag})
                </p>
                <p className="text-xs text-[#9AA0AA]">
                  Участников: {invitePreview.memberCount}
                </p>
              </div>
              <Check className="w-4 h-4 text-[#B4FF39] shrink-0" />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="join-nick" className="text-xs font-medium text-[#9AA0AA] block">
                Ваш ник в CS2
              </label>
              <input
                id="join-nick"
                type="text"
                value={joinNick}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setJoinNick(e.target.value)}
                maxLength={24}
                className="w-full min-h-[46px] px-3.5 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="join-role" className="text-xs font-medium text-[#9AA0AA] block">
                Игровая роль
              </label>
              <select
                id="join-role"
                value={joinGameRole}
                onFocus={scrollFieldIntoView}
                onChange={(e) => setJoinGameRole(e.target.value)}
                className="w-full min-h-[46px] px-3 bg-[#181A1E] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
              >
                {PLAYER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className="text-xs text-[#FF4D4F]">{error}</p>}

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={() => (onCancel ? onCancel() : setMode('choose'))}
              className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] cursor-pointer"
            >
              Назад
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[48px] rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Вступление...' : 'Вступить'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
