import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Map,
  Clapperboard,
  Settings,
  ChevronDown,
  Check,
  Plus,
  Users,
  Pencil,
  ExternalLink,
} from 'lucide-react';
import {
  TEAM_ROLE_LABELS,
  type TabId,
  type TeamDetail,
  type TeamSummary,
} from '../types';
import {
  EXTERNAL_APP_URL,
  isTelegramMiniApp,
  openExternalAppUrl,
} from '../lib/telegram';
import { TeamLogo } from './TeamLogo';
import { FullscreenButton } from './FullscreenButton';

interface NavItem {
  id: TabId;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Главная', icon: LayoutDashboard },
  { id: 'matches', label: 'Матчи', icon: CalendarDays },
  { id: 'maps', label: 'Карты', icon: Map },
  { id: 'demos', label: 'Демки', icon: Clapperboard },
  { id: 'settings', label: 'Команда', icon: Settings },
];

interface FloatingNavProps {
  activeTeam: TeamDetail;
  teams: TeamSummary[];
  activeTab: TabId;
  activeNick: string;
  onTabChange: (tab: TabId) => void;
  onSelectTeam: (teamId: string) => void;
  onOpenCreateTeam: () => void;
  onOpenJoinTeam: () => void;
  onOpenProfile: () => void;
  onToast?: (msg: string) => void;
}

export function FloatingNav({
  activeTeam,
  teams,
  activeTab,
  activeNick,
  onTabChange,
  onSelectTeam,
  onOpenCreateTeam,
  onOpenJoinTeam,
  onOpenProfile,
  onToast,
}: FloatingNavProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);

  // Sliding active indicator for desktop floating nav
  const desktopListRef = useRef<HTMLDivElement | null>(null);
  const desktopBtnRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    dashboard: null,
    matches: null,
    maps: null,
    demos: null,
    settings: null,
  });
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [indicatorReady, setIndicatorReady] = useState(false);

  const measureDesktopIndicator = () => {
    const container = desktopListRef.current;
    const activeBtn = desktopBtnRefs.current[activeTab];
    if (!container || !activeBtn) return;
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    });
    setIndicatorReady(true);
  };

  useLayoutEffect(() => {
    measureDesktopIndicator();
  }, [activeTab]);

  useEffect(() => {
    const onResize = () => measureDesktopIndicator();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeTab]);

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((i) => i.id === activeTab)
  );

  const renderSwitcherDropdown = (alignClass = 'left-0') =>
    switcherOpen && (
      <>
        <div
          className="fixed inset-0 z-40"
          onClick={() => setSwitcherOpen(false)}
        />
        <div
          role="menu"
          className={`absolute ${alignClass} mt-2.5 w-64 rounded-2xl bg-[#111318]/96 backdrop-blur-xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.65)] z-50 overflow-hidden sheet-panel`}
        >
          <div className="px-3.5 py-2.5 border-b border-white/[0.08] text-[11px] font-medium text-[#A6B0BF]">
            Ваши команды ({teams.length})
          </div>
          <ul className="max-h-60 overflow-y-auto divide-y divide-white/[0.06]">
            {teams.map((t) => {
              const isCurrent = t.id === activeTeam.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSwitcherOpen(false);
                      onSelectTeam(t.id);
                    }}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                      isCurrent ? 'brand-soft-bg' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamLogo
                        name={t.name}
                        tag={t.tag}
                        logoUrl={t.logoUrl}
                        sizeClass="w-8 h-8"
                        textClass="text-xs"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4F6F9] truncate">
                          {t.name}
                        </p>
                        <p className="text-[11px] text-[#A6B0BF] truncate">
                          {t.tag} · {TEAM_ROLE_LABELS[t.myRole]}
                        </p>
                      </div>
                    </div>
                    {isCurrent && <Check className="w-4 h-4 brand-text shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="p-2 border-t border-white/[0.08] space-y-1 bg-[#0D0F13]/80">
            <button
              type="button"
              onClick={() => {
                setSwitcherOpen(false);
                onOpenCreateTeam();
              }}
              className="w-full min-h-[38px] px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold brand-text hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Создать команду
            </button>
            <button
              type="button"
              onClick={() => {
                setSwitcherOpen(false);
                onOpenJoinTeam();
              }}
              className="w-full min-h-[38px] px-2.5 rounded-xl flex items-center gap-2 text-xs font-medium text-[#F4F6F9] hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#A6B0BF]" />
              Вступить по коду
            </button>
          </div>
        </div>
      </>
    );

  const inTelegram = isTelegramMiniApp();

  const handleOpenInBrowser = () => {
    openExternalAppUrl(EXTERNAL_APP_URL);
  };

  const renderOpenInBrowserButton = (compact = false) => {
    if (inTelegram) {
      return (
        <button
          type="button"
          onClick={handleOpenInBrowser}
          title="Открыть в браузере"
          aria-label="Открыть в браузере"
          className={
            compact
              ? 'h-9 w-9 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-[#A6B0BF] hover:text-[#F4F6F9] transition-colors cursor-pointer shrink-0'
              : 'glass-nav h-12 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-medium text-[#A6B0BF] hover:text-[#F4F6F9] hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0'
          }
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          {!compact && <span>Открыть в браузере</span>}
        </button>
      );
    }

    return (
      <a
        href={EXTERNAL_APP_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="Открыть в браузере"
        aria-label="Открыть в браузере"
        className={
          compact
            ? 'h-9 w-9 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-[#A6B0BF] hover:text-[#F4F6F9] transition-colors shrink-0'
            : 'glass-nav h-12 px-3.5 rounded-2xl flex items-center gap-2 text-xs font-medium text-[#A6B0BF] hover:text-[#F4F6F9] hover:border-white/20 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <ExternalLink className="w-4 h-4 shrink-0" />
        {!compact && <span className="hidden xl:inline">Открыть в браузере</span>}
      </a>
    );
  };

  return (
    <>
      {/* Desktop Floating Glass Bar (uses full available viewport width) */}
      <header
        style={{ top: 'calc(0.75rem + var(--safe-top))' }}
        className="hidden lg:block fixed left-0 right-0 z-40 page-px-safe pointer-events-none"
      >
        <div className="w-full flex items-center justify-between gap-3">
          {/* Team Switcher pill */}
          <div className="relative pointer-events-auto">
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              aria-haspopup="menu"
              className="glass-nav h-12 pl-2 pr-3 rounded-2xl flex items-center gap-2.5 hover:border-white/20 transition-colors cursor-pointer max-w-[230px]"
            >
              <TeamLogo
                name={activeTeam.name}
                tag={activeTeam.tag}
                logoUrl={activeTeam.logoUrl}
                sizeClass="w-8 h-8"
                textClass="text-xs"
                roundedClass="rounded-lg"
              />
              <span className="font-display text-lg font-semibold text-[#F4F6F9] tracking-tight truncate">
                {activeTeam.name}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#A6B0BF] shrink-0 transition-transform duration-200 ${
                  switcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {renderSwitcherDropdown('left-0')}
          </div>

          {/* Center Floating Navigation with smooth sliding indicator */}
          <nav
            aria-label="Основная навигация"
            className="glass-nav h-12 p-1.5 rounded-2xl pointer-events-auto"
          >
            <div ref={desktopListRef} className="relative flex items-center h-full gap-0.5">
              {indicatorReady && (
                <span
                  aria-hidden="true"
                  style={{
                    width: `${indicator.width}px`,
                    transform: `translateX(${indicator.left}px)`,
                  }}
                  className="absolute top-0 bottom-0 left-0 rounded-xl brand-soft-bg brand-border border transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                />
              )}
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      desktopBtnRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative z-10 h-full px-3.5 rounded-xl flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#F4F6F9]'
                        : 'text-[#A6B0BF] hover:text-[#F4F6F9]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 transition-colors ${active ? 'brand-text' : ''}`}
                      strokeWidth={active ? 2.1 : 1.75}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Profile Trigger + Open in Browser + Fullscreen toggle */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            {renderOpenInBrowserButton(false)}
            <button
              type="button"
              onClick={onOpenProfile}
              className="glass-nav h-12 px-3.5 rounded-2xl flex items-center gap-2 hover:border-white/20 transition-colors cursor-pointer max-w-[180px]"
            >
              <span className="w-6 h-6 rounded-md bg-white/[0.08] border border-white/10 flex items-center justify-center font-display text-[11px] font-semibold text-[#F4F6F9] shrink-0">
                {(activeNick || 'P').slice(0, 2).toUpperCase()}
              </span>
              <span className="text-xs font-medium text-[#F4F6F9] truncate">
                {activeNick}
              </span>
              <Pencil className="w-3 h-3 text-[#A6B0BF] shrink-0" />
            </button>
            <FullscreenButton onError={onToast} />
          </div>
        </div>
      </header>

      {/* Mobile Floating Top Bar (respects Telegram safeAreaInset + contentSafeAreaInset) */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 page-px-safe header-safe-top pointer-events-none">
        <div className="glass-nav h-12 px-2 rounded-2xl flex items-center justify-between gap-1.5 pointer-events-auto">
          <div className="relative min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 h-9 pl-1 pr-2 rounded-xl hover:bg-white/[0.05] transition-colors cursor-pointer max-w-full"
            >
              <TeamLogo
                name={activeTeam.name}
                tag={activeTeam.tag}
                logoUrl={activeTeam.logoUrl}
                sizeClass="w-7 h-7"
                textClass="text-[11px]"
                roundedClass="rounded-lg"
              />
              <span className="font-display text-lg font-semibold text-[#F4F6F9] leading-none truncate">
                {activeTeam.name}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#A6B0BF] shrink-0 transition-transform ${
                  switcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {renderSwitcherDropdown('left-0')}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <FullscreenButton size="compact" onError={onToast} />
            {inTelegram && renderOpenInBrowserButton(true)}
            <button
              type="button"
              onClick={onOpenProfile}
              className="h-9 px-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex items-center gap-1.5 text-xs font-medium text-[#F4F6F9] max-w-[96px] sm:max-w-[120px] shrink-0 cursor-pointer"
            >
              <span className="truncate">{activeNick}</span>
              <Pencil className="w-3 h-3 brand-text shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Floating Bottom Glass Navigation Dock */}
      <nav
        aria-label="Навигация по разделам"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 page-px-safe dock-safe-bottom pointer-events-none"
      >
        <div className="glass-nav rounded-2xl p-1 pointer-events-auto relative">
          <div className="relative grid grid-cols-5 h-[58px]">
            {/* Smooth sliding indicator */}
            <span
              aria-hidden="true"
              style={{
                width: '20%',
                transform: `translateX(${activeIdx * 100}%)`,
              }}
              className="absolute top-0 bottom-0 left-0 p-0.5 pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              <span className="block w-full h-full rounded-xl brand-soft-bg border brand-border" />
            </span>

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative z-10 flex flex-col items-center justify-center gap-1 min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                    active ? 'text-[#F4F6F9]' : 'text-[#A6B0BF]'
                  }`}
                >
                  <Icon
                    className={`w-[19px] h-[19px] transition-colors ${active ? 'brand-text' : ''}`}
                    strokeWidth={active ? 2.15 : 1.75}
                  />
                  <span className="text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
}
