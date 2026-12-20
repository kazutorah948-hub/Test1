import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, Trash2, Shield, Plus, ArrowRight, Check } from 'lucide-react';
import { PLAYER_ROLES, type TeamDetail, type TeamSummary } from '../types';
import { api } from '../lib/api';
import { compressLogoFile } from '../lib/imageUpload';
import {
  buildPaletteFromHex,
  extractPaletteFromLogo,
  PRESET_BRAND_COLORS,
} from '../lib/colorTheme';
import { TeamLogo } from './TeamLogo';
import { scrollFieldIntoView } from './ModalSheet';
import { Button } from './ui';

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
  const [extractedHex, setExtractedHex] = useState<string | null>(null);
  const [brandColorOverride, setBrandColorOverride] = useState<string | null>(null);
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

  useEffect(() => {
    let active = true;
    if (!logoUrl) {
      setExtractedHex(null);
      return;
    }
    extractPaletteFromLogo(logoUrl).then((res) => {
      if (active) setExtractedHex(res?.primary ?? null);
    });
    return () => {
      active = false;
    };
  }, [logoUrl]);

  const effectivePreviewHex = brandColorOverride ?? extractedHex;
  const previewPalette = effectivePreviewHex
    ? buildPaletteFromHex(effectivePreviewHex)
    : null;

  const extractCode = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.includes('?')) {
      const query = trimmed.slice(trimmed.indexOf('?') + 1).split('#')[0] ?? '';
      const params = new URLSearchParams(query);
      const inviteParam = params.get('invite');
      if (inviteParam) return inviteParam.trim().toUpperCase();
      const startAppParam = params.get('startapp');
      if (startAppParam) {
        return startAppParam.trim().replace(/^join_/i, '').toUpperCase();
      }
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
      setBrandColorOverride(null);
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
        brandColor: brandColorOverride,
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
    <div className="max-w-xl mx-auto py-6 sm:py-12 space-y-6 view-enter">
      {mode === 'choose' ? (
        <div className="surface-card rounded-2xl p-7 sm:p-10 text-center space-y-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-44 rounded-full blur-3xl opacity-30"
            style={{ background: 'var(--brand-glow)' }}
          />
          <div className="relative space-y-5 flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-[#171A21] border border-white/10 flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
              <Shield className="w-6 h-6 brand-text" strokeWidth={1.75} />
            </div>

            <div className="space-y-2 max-w-md">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-tight">
                Пока нет ни одной команды
              </h1>
              <p className="text-sm text-[#A6B0BF] leading-relaxed">
                Создайте командный центр для CS2: загрузите логотип, настройте состав, расписание матчей, маппул и библиотеку демок.
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 w-full sm:w-auto pt-1">
              <Button
                variant="primary"
                size="lg"
                onClick={() => setMode('create')}
                className="w-full sm:w-auto min-w-[230px]"
              >
                <Plus className="w-4 h-4" />
                Создать команду
              </Button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className="text-xs font-medium text-[#A6B0BF] hover:text-[#F4F6F9] inline-flex items-center gap-1.5 py-2 transition-colors cursor-pointer"
              >
                <span>Вступить по коду приглашения</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1.5 pb-4 border-b border-white/[0.08]">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-tight">
              {mode === 'create' ? 'Создание команды' : 'Вступление в команду'}
            </h1>
            <p className="text-sm text-[#A6B0BF]">
              {mode === 'create'
                ? 'Вы получите роль менеджера, уникальный ID команды и приглашение для состава. Цветовая тема автоматически подстроится под логотип.'
                : 'Введите код приглашения или ссылку от менеджера команды.'}
            </p>
          </div>

          {mode === 'create' && (
            <form onSubmit={handleCreateTeam} className="space-y-4">
              {/* Logo upload + live adaptive color preview */}
              <div className="surface-card rounded-2xl p-4 sm:p-5 flex items-center gap-4">
                <div className="relative shrink-0">
                  <TeamLogo
                    name={name || 'TM'}
                    tag={tag || 'TM'}
                    logoUrl={logoUrl}
                    sizeClass="w-16 h-16"
                    textClass="text-2xl"
                    roundedClass="rounded-2xl"
                  />
                  {previewPalette && (
                    <span
                      title={`Цвет бренда: ${previewPalette.accent}`}
                      style={{ backgroundColor: previewPalette.accent }}
                      className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-[#111318] shadow"
                    />
                  )}
                </div>
                <div className="space-y-2 flex-1 min-w-0">
                  <div>
                    <p className="text-xs font-semibold text-[#F4F6F9]">
                      Логотип команды
                    </p>
                    <p className="text-[11px] text-[#A6B0BF]">
                      PNG, JPEG или WebP — палитра подстроится автоматически
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#171A21] hover:bg-[#1E222B] border border-white/10 text-xs font-medium text-[#F4F6F9] transition-colors cursor-pointer">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      <span>Загрузить</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {logoUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setLogoUrl(null);
                          setExtractedHex(null);
                        }}
                        className="text-[#FCA5A5] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Убрать
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional manual accent color */}
              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A6B0BF]">
                    Акцентный цвет (необязательно)
                  </span>
                  {brandColorOverride && (
                    <button
                      type="button"
                      onClick={() => setBrandColorOverride(null)}
                      className="text-[11px] font-medium text-[#A6B0BF] hover:text-[#F4F6F9] cursor-pointer"
                    >
                      Сбросить на авто
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_BRAND_COLORS.map((swatch) => {
                    const selected =
                      brandColorOverride?.toUpperCase() === swatch.hex.toUpperCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() => setBrandColorOverride(swatch.hex)}
                        style={{ backgroundColor: swatch.hex }}
                        className={`w-7 h-7 rounded-lg transition-transform cursor-pointer border ${
                          selected
                            ? 'scale-110 border-white ring-2 ring-white/30'
                            : 'border-white/15 hover:scale-105'
                        }`}
                      />
                    );
                  })}
                  <label className="text-[11px] text-[#A6B0BF] inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                    <span>Свой</span>
                    <input
                      type="color"
                      value={brandColorOverride ?? extractedHex ?? '#DCE4EE'}
                      onChange={(e) => setBrandColorOverride(e.target.value.toUpperCase())}
                      className="w-7 h-7 rounded-md bg-transparent border border-white/15 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="team-name" className="text-xs font-medium text-[#A6B0BF] block">
                    Название команды
                  </label>
                  <input
                    id="team-name"
                    type="text"
                    value={name}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Введите название команды"
                    maxLength={40}
                    className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="team-tag" className="text-xs font-medium text-[#A6B0BF] block">
                    Тег (2–8)
                  </label>
                  <input
                    id="team-tag"
                    type="text"
                    value={tag}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setTag(e.target.value.toUpperCase())}
                    placeholder="TAG"
                    maxLength={8}
                    className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular uppercase text-[#F4F6F9] placeholder:text-[#6B7482] outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="creator-nick" className="text-xs font-medium text-[#A6B0BF] block">
                    Ваш ник в команде
                  </label>
                  <input
                    id="creator-nick"
                    type="text"
                    value={creatorNick}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setCreatorNick(e.target.value)}
                    maxLength={24}
                    className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="creator-role" className="text-xs font-medium text-[#A6B0BF] block">
                    Игровая роль
                  </label>
                  <select
                    id="creator-role"
                    value={creatorGameRole}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setCreatorGameRole(e.target.value)}
                    className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none transition-colors"
                  >
                    {PLAYER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

              <div className="pt-2 flex gap-2.5">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => (onCancel ? onCancel() : setMode('choose'))}
                  className="flex-1"
                >
                  Назад
                </Button>
                <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                  {busy ? 'Создание...' : 'Создать команду'}
                </Button>
              </div>
            </form>
          )}

          {mode === 'join' && (
            <form onSubmit={handleJoinTeam} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="invite-code" className="text-xs font-medium text-[#A6B0BF] block">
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
                    placeholder="Введите код или ссылку"
                    className="flex-1 min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] placeholder:text-[#6B7482] outline-none transition-colors"
                  />
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={handleLookupInvite}
                    disabled={busy}
                  >
                    Проверить
                  </Button>
                </div>
              </div>

              {invitePreview && (
                <div className="surface-card rounded-2xl p-4 flex items-center gap-3.5 border-[#22C55E]/35 bg-[#22C55E]/[0.06]">
                  <TeamLogo
                    name={invitePreview.name}
                    tag={invitePreview.tag}
                    logoUrl={invitePreview.logoUrl}
                    sizeClass="w-11 h-11"
                    textClass="text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#F4F6F9] truncate">
                      {invitePreview.name} · {invitePreview.tag}
                    </p>
                    <p className="text-xs text-[#A6B0BF]">
                      Участников: {invitePreview.memberCount}
                    </p>
                  </div>
                  <Check className="w-4 h-4 text-[#22C55E] shrink-0" />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="join-nick" className="text-xs font-medium text-[#A6B0BF] block">
                    Ваш ник в CS2
                  </label>
                  <input
                    id="join-nick"
                    type="text"
                    value={joinNick}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setJoinNick(e.target.value)}
                    maxLength={24}
                    className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="join-role" className="text-xs font-medium text-[#A6B0BF] block">
                    Игровая роль
                  </label>
                  <select
                    id="join-role"
                    value={joinGameRole}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setJoinGameRole(e.target.value)}
                    className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none transition-colors"
                  >
                    {PLAYER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

              <div className="pt-2 flex gap-2.5">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => (onCancel ? onCancel() : setMode('choose'))}
                  className="flex-1"
                >
                  Назад
                </Button>
                <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                  {busy ? 'Вступление...' : 'Вступить'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
