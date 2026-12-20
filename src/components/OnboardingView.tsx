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
import { usePreferences } from '../contexts/PreferencesContext';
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
  const { t, resolvedTheme } = usePreferences();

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
    ? buildPaletteFromHex(effectivePreviewHex, undefined, undefined, resolvedTheme)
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
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError(t('onboarding.errNameRequired'));
      return;
    }
    if (tag.trim().length < 2) {
      setError(t('onboarding.teamTag'));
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
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const handleLookupInvite = async () => {
    const code = extractCode(inviteInput);
    if (!code) {
      setError(t('onboarding.errCodeRequired'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      const preview = await api.getInvitePreview(code);
      setInvitePreview(preview);
    } catch (err) {
      setInvitePreview(null);
      setError(err instanceof Error ? err.message : t('onboarding.errCodeRequired'));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinTeam = async (e: FormEvent) => {
    e.preventDefault();
    const code = extractCode(inviteInput);
    if (!code) {
      setError(t('onboarding.errCodeRequired'));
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
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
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
            <div className="w-14 h-14 rounded-2xl bg-surface-elevated border border-line flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.12)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
              <Shield className="w-6 h-6 brand-text" strokeWidth={1.75} />
            </div>

            <div className="space-y-2 max-w-md">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-tight">
                {t('onboarding.title')}
              </h1>
              <p className="text-sm text-ink-muted leading-relaxed">
                {t('onboarding.subtitle')}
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
                {t('onboarding.createTeam')}
              </Button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className="text-xs font-medium text-ink-muted hover:text-ink inline-flex items-center gap-1.5 py-2 transition-colors cursor-pointer"
              >
                <span>{t('onboarding.joinTeam')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1.5 pb-4 border-b border-line">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink tracking-tight leading-tight">
              {mode === 'create' ? t('onboarding.createTitle') : t('onboarding.joinTitle')}
            </h1>
            <p className="text-sm text-ink-muted">
              {mode === 'create'
                ? t('onboarding.logoHint')
                : t('onboarding.inviteCodeHint')}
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
                      style={{ backgroundColor: previewPalette.accent }}
                      className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-surface shadow"
                    />
                  )}
                </div>
                <div className="space-y-2 flex-1 min-w-0">
                  <div>
                    <p className="text-xs font-semibold text-ink">
                      {t('onboarding.teamLogo')}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {t('onboarding.logoHint')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-surface-elevated hover:bg-surface-raised border border-line text-xs font-medium text-ink transition-colors cursor-pointer">
                      <Upload className="w-3.5 h-3.5 brand-text" />
                      <span>{t('onboarding.uploadLogo')}</span>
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
                        className="text-red-600 dark:text-[#FCA5A5]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t('common.delete')}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional manual accent color */}
              <div className="surface-card rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">
                    {t('team.primaryColor')} ({t('common.optional')})
                  </span>
                  {brandColorOverride && (
                    <button
                      type="button"
                      onClick={() => setBrandColorOverride(null)}
                      className="text-[11px] font-medium text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {t('common.reset')}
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
                        className={`w-8 h-8 rounded-lg transition-transform cursor-pointer border ${
                          selected
                            ? 'scale-110 border-ink ring-2 ring-[var(--brand-border)]'
                            : 'border-line-strong hover:scale-105'
                        }`}
                      />
                    );
                  })}
                  <label className="text-[11px] text-ink-muted inline-flex items-center gap-1.5 pl-1 cursor-pointer">
                    <input
                      type="color"
                      value={brandColorOverride ?? extractedHex ?? '#3B82F6'}
                      onChange={(e) => setBrandColorOverride(e.target.value.toUpperCase())}
                      className="w-8 h-8 rounded-md bg-transparent border border-line-strong cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="team-name" className="text-xs font-medium text-ink-muted block">
                    {t('onboarding.teamName')}
                  </label>
                  <input
                    id="team-name"
                    type="text"
                    value={name}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('onboarding.teamNamePlaceholder')}
                    maxLength={40}
                    className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="team-tag" className="text-xs font-medium text-ink-muted block">
                    {t('onboarding.teamTag')}
                  </label>
                  <input
                    id="team-tag"
                    type="text"
                    value={tag}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setTag(e.target.value.toUpperCase())}
                    placeholder={t('onboarding.teamTagPlaceholder')}
                    maxLength={8}
                    className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular uppercase text-ink placeholder:text-ink-subtle outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="creator-nick" className="text-xs font-medium text-ink-muted block">
                    {t('onboarding.yourNick')}
                  </label>
                  <input
                    id="creator-nick"
                    type="text"
                    value={creatorNick}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setCreatorNick(e.target.value)}
                    maxLength={24}
                    className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="creator-role" className="text-xs font-medium text-ink-muted block">
                    {t('team.gameRole')}
                  </label>
                  <select
                    id="creator-role"
                    value={creatorGameRole}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setCreatorGameRole(e.target.value)}
                    className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none transition-colors"
                  >
                    {PLAYER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{error}</p>}

              <div className="pt-2 flex gap-2.5">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => (onCancel ? onCancel() : setMode('choose'))}
                  className="flex-1"
                >
                  {t('common.back')}
                </Button>
                <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                  {busy ? t('common.creating') : t('onboarding.createTeam')}
                </Button>
              </div>
            </form>
          )}

          {mode === 'join' && (
            <form onSubmit={handleJoinTeam} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="invite-code" className="text-xs font-medium text-ink-muted block">
                  {t('onboarding.inviteCode')}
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
                    placeholder={t('onboarding.inviteCodePlaceholder')}
                    className="flex-1 min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink placeholder:text-ink-subtle outline-none transition-colors"
                  />
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={handleLookupInvite}
                    disabled={busy}
                  >
                    {t('common.search')}
                  </Button>
                </div>
              </div>

              {invitePreview && (
                <div className="surface-card rounded-2xl p-4 flex items-center gap-3.5 border-emerald-500/35 bg-emerald-500/[0.06]">
                  <TeamLogo
                    name={invitePreview.name}
                    tag={invitePreview.tag}
                    logoUrl={invitePreview.logoUrl}
                    sizeClass="w-11 h-11"
                    textClass="text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink truncate">
                      {invitePreview.name} · {invitePreview.tag}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {t('team.rosterCount', { n: invitePreview.memberCount })}
                    </p>
                  </div>
                  <Check className="w-4 h-4 text-emerald-600 dark:text-[#22C55E] shrink-0" />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="join-nick" className="text-xs font-medium text-ink-muted block">
                    {t('onboarding.yourNick')}
                  </label>
                  <input
                    id="join-nick"
                    type="text"
                    value={joinNick}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setJoinNick(e.target.value)}
                    maxLength={24}
                    className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="join-role" className="text-xs font-medium text-ink-muted block">
                    {t('team.gameRole')}
                  </label>
                  <select
                    id="join-role"
                    value={joinGameRole}
                    onFocus={scrollFieldIntoView}
                    onChange={(e) => setJoinGameRole(e.target.value)}
                    className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none transition-colors"
                  >
                    {PLAYER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{error}</p>}

              <div className="pt-2 flex gap-2.5">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => (onCancel ? onCancel() : setMode('choose'))}
                  className="flex-1"
                >
                  {t('common.back')}
                </Button>
                <Button type="submit" variant="primary" size="lg" disabled={busy} className="flex-1">
                  {busy ? t('onboarding.joining') : t('onboarding.joinAction')}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
