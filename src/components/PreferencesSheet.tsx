import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ExternalLink,
  Globe,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { usePreferences, type ThemePreference } from '../contexts/PreferencesContext';
import { getLangNativeName, LANG_OPTIONS, type LanguagePreference } from '../lib/i18n';
import { EXTERNAL_APP_URL, hapticSelect, isTelegramMiniApp, openExternalAppUrl } from '../lib/telegram';

interface PreferencesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  hasTeam?: boolean;
  activeNick?: string;
  onOpenProfile?: () => void;
  onOpenCreateTeam?: () => void;
  onOpenJoinTeam?: () => void;
}

export function PreferencesSheet({
  isOpen,
  onClose,
  hasTeam = false,
  activeNick,
  onOpenProfile,
  onOpenCreateTeam,
  onOpenJoinTeam,
}: PreferencesSheetProps) {
  const {
    themePref,
    resolvedTheme,
    setThemePref,
    langPref,
    lang,
    deviceLang,
    setLangPref,
    t,
  } = usePreferences();

  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const themeOptions: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
    { id: 'auto', label: t('prefs.themeAuto'), icon: Monitor },
    { id: 'light', label: t('prefs.themeLight'), icon: Sun },
    { id: 'dark', label: t('prefs.themeDark'), icon: Moon },
  ];

  const handleSelectTheme = (pref: ThemePreference) => {
    hapticSelect();
    setThemePref(pref);
  };

  const handleSelectLang = (pref: LanguagePreference) => {
    hapticSelect();
    setLangPref(pref);
  };

  const inTg = isTelegramMiniApp();

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/55 dark:bg-black/72 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6 sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preferences-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] bg-surface border-t sm:border border-line-strong rounded-t-3xl sm:rounded-2xl shadow-[0_-12px_40px_rgba(0,0,0,0.22)] sm:shadow-[0_24px_70px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden sheet-panel"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span aria-hidden="true" className="w-10 h-1 rounded-full bg-line-strong" />
        </div>

        {/* Header */}
        <header className="shrink-0 px-5 pt-2 sm:pt-4 pb-3 border-b border-line flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="preferences-sheet-title"
              className="font-display text-xl font-semibold text-ink tracking-tight leading-tight"
            >
              {t('prefs.title')}
            </h2>
            <p className="text-xs text-ink-subtle mt-0.5 truncate">{t('prefs.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer -mr-2 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable body */}
        <div
          className="flex-1 min-h-0 overflow-y-auto modal-scroll-area px-5 py-4 space-y-5"
          style={{ paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}
        >
          {/* Theme selector */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                {t('prefs.theme')}
              </span>
              {themePref === 'auto' && (
                <span className="text-[11px] text-ink-muted">
                  {resolvedTheme === 'dark' ? t('prefs.themeNowDark') : t('prefs.themeNowLight')}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-inset border border-line">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = themePref === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectTheme(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[46px] px-2 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-surface text-ink shadow-sm border border-line-strong'
                        : 'text-ink-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'brand-text' : ''}`} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Language selector */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                {t('prefs.language')}
              </span>
              <span className="text-[11px] font-mono-tabular text-ink-muted uppercase">{lang}</span>
            </div>

            {/* Auto device language card */}
            <button
              type="button"
              onClick={() => handleSelectLang('auto')}
              aria-pressed={langPref === 'auto'}
              className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
                langPref === 'auto'
                  ? 'brand-soft-bg brand-border text-ink'
                  : 'bg-inset border-line text-ink-muted hover:text-ink hover:border-line-strong'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink leading-tight">
                  {t('prefs.langAuto')}
                </p>
                <p className="text-[11px] text-ink-subtle mt-0.5">
                  {t('prefs.langDetected', { lang: getLangNativeName(deviceLang) })}
                </p>
              </div>
              {langPref === 'auto' && <Check className="w-4 h-4 brand-text shrink-0" />}
            </button>

            {/* 2x2 grid of explicit languages */}
            <div className="grid grid-cols-2 gap-2">
              {LANG_OPTIONS.map((opt) => {
                const active = langPref === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleSelectLang(opt.code)}
                    aria-pressed={active}
                    className={`min-h-[48px] px-3.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      active
                        ? 'brand-soft-bg brand-border text-ink'
                        : 'bg-surface-elevated border-line text-ink hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded bg-inset text-ink-muted shrink-0">
                        {opt.short}
                      </span>
                      <span className="text-sm font-medium truncate">{opt.nativeName}</span>
                    </div>
                    {active && <Check className="w-4 h-4 brand-text shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Mobile quick actions */}
          {hasTeam && (onOpenProfile || onOpenCreateTeam || onOpenJoinTeam || inTg) && (
            <section className="space-y-2 pt-2 border-t border-line">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle block">
                {t('prefs.quickActions')}
              </span>
              <div className="space-y-1.5">
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfile();
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-surface-elevated border border-line hover:border-line-strong flex items-center justify-between gap-3 text-sm font-medium text-ink transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Pencil className="w-4 h-4 brand-text shrink-0" />
                      <span className="truncate">{t('prefs.editProfile')}</span>
                    </span>
                    {activeNick && (
                      <span className="text-xs text-ink-subtle truncate max-w-[110px]">
                        {activeNick}
                      </span>
                    )}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {onOpenCreateTeam && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCreateTeam();
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-surface-elevated border border-line hover:border-line-strong flex items-center justify-center gap-1.5 text-xs font-semibold brand-text transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('nav.createTeam')}</span>
                    </button>
                  )}
                  {onOpenJoinTeam && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenJoinTeam();
                      }}
                      className="min-h-[46px] px-3 rounded-xl bg-surface-elevated border border-line hover:border-line-strong flex items-center justify-center gap-1.5 text-xs font-medium text-ink transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-ink-muted shrink-0" />
                      <span className="truncate">{t('nav.joinByCode')}</span>
                    </button>
                  )}
                </div>

                {inTg && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openExternalAppUrl(EXTERNAL_APP_URL);
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-inset border border-line hover:border-line-strong flex items-center justify-between gap-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>{t('prefs.openInBrowser')}</span>
                    </span>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
