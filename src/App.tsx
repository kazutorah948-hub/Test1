import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Map,
  Clapperboard,
  Settings,
  Plus,
  RotateCcw,
  Pencil,
  ChevronDown,
  Check,
  Users,
  ShieldCheck,
} from 'lucide-react';
import {
  TEAM_ROLE_LABELS,
  type AppConfig,
  type CS2MapId,
  type DemoNote,
  type MapStatus,
  type MatchItem,
  type RosterPlayer,
  type RsvpStatus,
  type TabId,
  type TeamDetail,
  type TeamSummary,
  type UserMode,
  type UserProfile,
} from './types';
import { api } from './lib/api';
import {
  getTelegramInitData,
  getTelegramStartParam,
  hapticLight,
  hapticSelect,
  hapticSuccess,
  initTelegramWebApp,
} from './lib/telegram';
import { MatchesView } from './components/MatchesView';
import { MapsView } from './components/MapsView';
import { DemosView } from './components/DemosView';
import { TeamSettingsView } from './components/TeamSettingsView';
import { OnboardingView } from './components/OnboardingView';
import { ProfileModal } from './components/ProfileModal';
import { TeamLogo } from './components/TeamLogo';

const MAP_CYCLE: Record<MapStatus, MapStatus> = {
  none: 'play',
  play: 'ban',
  ban: 'none',
};

const RSVP_CYCLE: Record<RsvpStatus, RsvpStatus> = {
  pending: 'ready',
  ready: 'late',
  late: 'out',
  out: 'pending',
};

const NAV_ITEMS: { id: TabId; label: string; icon: typeof CalendarDays }[] = [
  { id: 'matches', label: 'Матчи', icon: CalendarDays },
  { id: 'maps', label: 'Карты', icon: Map },
  { id: 'demos', label: 'Демки', icon: Clapperboard },
  { id: 'settings', label: 'Команда', icon: Settings },
];

const LAST_TEAM_KEY = 'xfight_last_selected_team_id';

function readInitialInviteCode(): string {
  if (typeof window === 'undefined') return '';
  const urlCode = new URLSearchParams(window.location.search).get('invite');
  if (urlCode) return urlCode.trim().toUpperCase();
  const startParam = getTelegramStartParam();
  if (startParam && /^join_/i.test(startParam)) {
    return startParam.replace(/^join_/i, '').toUpperCase();
  }
  return '';
}

function readLegacyLocalState(): unknown | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem('xfight_cs2_state_v2') ??
      window.localStorage.getItem('xfight_cs2_state_v1');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [activeTeam, setActiveTeam] = useState<TeamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('matches');
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [userMode, setUserMode] = useState<UserMode>('player');

  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [onboardingOverlay, setOnboardingOverlay] = useState<
    null | 'create' | 'join'
  >(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string>(() =>
    readInitialInviteCode()
  );

  const [isAddMatchOpen, setIsAddMatchOpen] = useState(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const syncTeamState = useCallback(
    (team: TeamDetail, nextTeams?: TeamSummary[]) => {
      setActiveTeam(team);
      if (nextTeams) setTeams(nextTeams);
      setSelectedMatchId((prev) =>
        team.matches.some((m) => m.id === prev) ? prev : (team.matches[0]?.id ?? '')
      );
      try {
        window.localStorage.setItem(LAST_TEAM_KEY, team.id);
      } catch {
        // Ignore storage restrictions
      }
      document.title = `${team.name} — Менеджер команды CS2`;
    },
    []
  );

  const loadSelectedTeam = useCallback(
    async (teamId: string) => {
      const { team } = await api.getTeam(teamId);

      // One-time automatic migration of existing localStorage x-fight data to server DB
      if (
        team.id === 'team-xfight' &&
        team.myRole === 'manager' &&
        !team.migratedLocalAt
      ) {
        const legacy = readLegacyLocalState();
        if (legacy) {
          try {
            const migrated = await api.migrateLegacyLocal(team.id, legacy);
            syncTeamState(migrated.team);
            if (migrated.migrated) {
              showToast('Локальные данные x-fight перенесены на сервер');
            }
            return;
          } catch {
            // Fall through with server seed
          }
        }
      }

      syncTeamState(team);
    },
    [showToast, syncTeamState]
  );

  // Initialize Telegram WebApp SDK & authenticate with server
  useEffect(() => {
    const cleanupTg = initTelegramWebApp();
    let cancelled = false;

    const boot = async () => {
      try {
        const runtimeConfig = await api.getConfig();
        if (cancelled) return;
        setConfig(runtimeConfig);

        const initData = getTelegramInitData();
        let authResult: { user: UserProfile; teams: TeamSummary[] };

        if (initData && runtimeConfig.telegramAuthConfigured) {
          authResult = await api.authTelegram(initData);
        } else if (runtimeConfig.previewModeAllowed) {
          authResult = await api.authPreview();
        } else {
          setAuthError(
            'Откройте приложение через Telegram Mini App для защищённого входа.'
          );
          setLoading(false);
          return;
        }

        if (cancelled) return;
        setUser(authResult.user);
        setTeams(authResult.teams);

        const inviteFromUrl = readInitialInviteCode();
        if (inviteFromUrl) {
          setPendingInviteCode(inviteFromUrl);
          setOnboardingOverlay('join');
        }

        if (authResult.teams.length > 0) {
          let preferredId = authResult.teams[0].id;
          try {
            const saved = window.localStorage.getItem(LAST_TEAM_KEY);
            if (saved && authResult.teams.some((t) => t.id === saved)) {
              preferredId = saved;
            }
          } catch {
            // Ignore
          }
          await loadSelectedTeam(preferredId);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Не удалось подключиться к серверу'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    boot();
    return () => {
      cancelled = true;
      cleanupTg();
    };
  }, [loadSelectedTeam]);

  const handleSelectTeam = async (teamId: string) => {
    setIsSwitcherOpen(false);
    setOnboardingOverlay(null);
    if (activeTeam?.id === teamId) return;
    hapticSelect();
    try {
      await loadSelectedTeam(teamId);
      setActiveTab('matches');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка загрузки команды');
    }
  };

  const handleTabChange = (tab: TabId) => {
    setIsSwitcherOpen(false);
    setOnboardingOverlay(null);
    if (tab !== activeTab) {
      hapticSelect();
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleActionError = (err: unknown, fallback: string) => {
    showToast(err instanceof Error ? err.message : fallback);
  };

  // Derive legacy-compatible props for MatchesView
  const canManageMatches = Boolean(
    activeTeam &&
      (activeTeam.myRole === 'manager' ||
        activeTeam.myRole === 'coach' ||
        activeTeam.myRole === 'captain')
  );

  const mainRoster: RosterPlayer[] = (activeTeam?.members ?? [])
    .filter((m) => m.squad === 'main')
    .map((m) => ({
      id: m.id,
      userId: m.userId,
      telegramId: m.telegramId,
      telegramUsername: m.telegramUsername,
      nick: m.nick,
      role: m.gameRole,
      gameRole: m.gameRole,
      teamRole: m.teamRole,
      squad: m.squad,
      source: m.source,
    }));

  const benchRoster: RosterPlayer[] = (activeTeam?.members ?? [])
    .filter((m) => m.squad === 'bench')
    .map((m) => ({
      id: m.id,
      userId: m.userId,
      telegramId: m.telegramId,
      telegramUsername: m.telegramUsername,
      nick: m.nick,
      role: m.gameRole,
      gameRole: m.gameRole,
      teamRole: m.teamRole,
      squad: m.squad,
      source: m.source,
    }));

  const myMember =
    activeTeam?.members.find((m) => m.id === activeTeam.myMemberId) ?? null;

  const managerMember =
    activeTeam?.members.find((m) => m.teamRole === 'manager') ?? myMember;

  // Loading state
  if (loading) {
    return (
      <div className="app-shell bg-[#111214] text-[#F5F6F7] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-3xl font-bold tracking-tight text-[#B4FF39]">
            Синхронизация...
          </p>
          <p className="text-xs text-[#9AA0AA]">
            Загрузка команд и проверка доступа
          </p>
        </div>
      </div>
    );
  }

  // Auth error state
  if (authError) {
    return (
      <div className="app-shell bg-[#111214] text-[#F5F6F7] flex items-center justify-center p-6">
        <div className="max-w-sm w-full border border-[#292D34] bg-[#181A1E] rounded-[4px] p-6 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#F5F6F7]">
            Требуется вход
          </h1>
          <p className="text-sm text-[#9AA0AA] leading-relaxed">{authError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[46px] rounded-[4px] bg-[#B4FF39] text-[#111214] text-sm font-semibold cursor-pointer"
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  // First-time onboarding (user has no teams yet) OR explicit create/join screen
  if (!activeTeam || onboardingOverlay) {
    return (
      <div className="app-shell bg-[#111214] text-[#F5F6F7] flex flex-col">
        <header className="sticky top-0 z-30 bg-[#111214] border-b border-[#292D34] pt-safe">
          <div className="max-w-6xl mx-auto px-4 lg:px-6 h-12 lg:h-16 flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-tight text-[#F5F6F7]">
              {activeTeam ? activeTeam.name : 'Team Tracker'}
            </span>
            {activeTeam && (
              <button
                type="button"
                onClick={() => setOnboardingOverlay(null)}
                className="text-xs font-semibold text-[#9AA0AA] hover:text-[#F5F6F7] cursor-pointer"
              >
                К команде
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-6 py-6">
          <OnboardingView
            initialMode={onboardingOverlay ?? 'choose'}
            initialInviteCode={pendingInviteCode}
            defaultNick={user?.username || user?.firstName || 'Player'}
            onTeamReady={(team, nextTeams) => {
              hapticSuccess();
              setPendingInviteCode('');
              setOnboardingOverlay(null);
              syncTeamState(team, nextTeams);
              setActiveTab('matches');
              showToast(`Активная команда: ${team.name}`);
            }}
            onCancel={activeTeam ? () => setOnboardingOverlay(null) : undefined}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell bg-[#111214] text-[#F5F6F7] flex flex-col">
      {/* Solid opaque Top Bar with Team Switcher */}
      <header className="sticky top-0 z-30 bg-[#111214] border-b border-[#292D34] pt-safe">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 h-12 lg:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Team Switcher Button */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsSwitcherOpen((v) => !v)}
              className="flex items-center gap-2 min-h-[38px] pr-2 py-1 rounded-[4px] hover:bg-[#181A1E] transition-colors cursor-pointer max-w-[200px] sm:max-w-[240px]"
              aria-expanded={isSwitcherOpen}
              aria-haspopup="menu"
            >
              <TeamLogo
                name={activeTeam.name}
                tag={activeTeam.tag}
                logoUrl={activeTeam.logoUrl}
                sizeClass="w-7 h-7 lg:w-8 lg:h-8"
                textClass="text-xs"
              />
              <span className="font-display text-xl lg:text-2xl font-bold tracking-tight text-[#F5F6F7] leading-none truncate">
                {activeTeam.name}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#9AA0AA] shrink-0 transition-transform ${
                  isSwitcherOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSwitcherOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsSwitcherOpen(false)}
                />
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-64 bg-[#181A1E] border border-[#343942] rounded-[4px] shadow-2xl z-50 overflow-hidden"
                >
                  <div className="px-3 py-2 border-b border-[#292D34] text-[11px] font-medium text-[#9AA0AA]">
                    Ваши команды ({teams.length})
                  </div>
                  <ul className="max-h-60 overflow-y-auto divide-y divide-[#292D34]">
                    {teams.map((t) => {
                      const isCurrent = t.id === activeTeam.id;
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectTeam(t.id)}
                            className={`w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-[#1F2228] cursor-pointer ${
                              isCurrent ? 'bg-[#1C2118]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TeamLogo
                                name={t.name}
                                tag={t.tag}
                                logoUrl={t.logoUrl}
                                sizeClass="w-8 h-8"
                                textClass="text-xs"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#F5F6F7] truncate">
                                  {t.name}
                                </p>
                                <p className="text-[11px] text-[#9AA0AA]">
                                  {t.tag} · {TEAM_ROLE_LABELS[t.myRole]}
                                </p>
                              </div>
                            </div>
                            {isCurrent && (
                              <Check className="w-4 h-4 text-[#B4FF39] shrink-0" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="p-2 border-t border-[#292D34] space-y-1 bg-[#14161A]">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSwitcherOpen(false);
                        setOnboardingOverlay('create');
                      }}
                      className="w-full min-h-[38px] px-2.5 rounded-[3px] flex items-center gap-2 text-xs font-semibold text-[#B4FF39] hover:bg-[#1F2228] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Создать команду
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSwitcherOpen(false);
                        setOnboardingOverlay('join');
                      }}
                      className="w-full min-h-[38px] px-2.5 rounded-[3px] flex items-center gap-2 text-xs font-semibold text-[#F5F6F7] hover:bg-[#1F2228] cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-[#9AA0AA]" />
                      Вступить по коду
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Zone 2 (desktop): 4 single-line navigation links */}
          <nav
            aria-label="Основная навигация"
            className="hidden lg:flex items-center gap-8"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`relative h-16 px-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#F5F6F7]'
                      : 'text-[#9AA0AA] hover:text-[#F5F6F7]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#B4FF39]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: clickable profile nick on mobile / primary CTA on desktop */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-[4px] border border-[#292D34] bg-[#181A1E] text-xs font-mono-tabular text-[#F5F6F7] hover:border-[#B4FF39]/60 cursor-pointer max-w-[130px]"
            >
              <span className="truncate">{myMember?.nick ?? user?.firstName}</span>
              <Pencil className="w-3 h-3 text-[#B4FF39] shrink-0" />
            </button>

            {activeTab === 'matches' && canManageMatches && (
              <button
                type="button"
                onClick={() => setIsAddMatchOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить матч
              </button>
            )}

            {activeTab === 'maps' && canManageMatches && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    hapticLight();
                    const res = await api.resetMaps(activeTeam.id);
                    syncTeamState(res.team);
                    showToast('Статусы карт сброшены');
                  } catch (err) {
                    handleActionError(err, 'Ошибка сброса карт');
                  }
                }}
                className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[4px] border border-[#343942] bg-[#181A1E] hover:bg-[#1F2228] text-[#F5F6F7] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Сбросить пул
              </button>
            )}

            {activeTab === 'demos' && (
              <button
                type="button"
                onClick={() => setIsDemoModalOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить заметку
              </button>
            )}

            {activeTab === 'settings' && (
              <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[#9AA0AA]">
                <ShieldCheck className="w-4 h-4 text-[#B4FF39]" />
                {TEAM_ROLE_LABELS[activeTeam.myRole]}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-6 pt-5 lg:pt-8 pb-28 lg:pb-12">
        {activeTab === 'matches' && (
          <MatchesView
            teamName={activeTeam.name}
            canManageMatches={canManageMatches}
            matches={activeTeam.matches}
            selectedMatchId={selectedMatchId}
            onSelectMatch={(id) => {
              hapticSelect();
              setSelectedMatchId(id);
            }}
            mainRoster={mainRoster}
            benchRoster={benchRoster}
            activePlayerId={activeTeam.myMemberId}
            activePlayerDisplayName={myMember?.nick ?? user?.firstName ?? 'Игрок'}
            userMode={userMode}
            onChangeUserMode={(mode) => {
              hapticSelect();
              setUserMode(mode);
            }}
            managerName={
              managerMember
                ? `${managerMember.nick} (${TEAM_ROLE_LABELS[managerMember.teamRole]})`
                : 'Менеджер'
            }
            onOpenProfile={() => setIsProfileOpen(true)}
            onSetPlayerRsvp={async (matchId, playerId, status) => {
              hapticLight();
              try {
                const res = await api.setRsvp(activeTeam.id, matchId, playerId, status);
                syncTeamState(res.team, res.teams);
              } catch (err) {
                handleActionError(err, 'Не удалось сохранить ответ');
              }
            }}
            onCyclePlayerRsvp={async (matchId, playerId) => {
              const match = activeTeam.matches.find((m) => m.id === matchId);
              if (!match) return;
              const current = match.responses[playerId] ?? 'pending';
              const nextStatus = RSVP_CYCLE[current];
              hapticSelect();
              try {
                const res = await api.setRsvp(activeTeam.id, matchId, playerId, nextStatus);
                syncTeamState(res.team, res.teams);
              } catch (err) {
                handleActionError(err, 'Вы можете менять только свой статус');
              }
            }}
            onAddMatch={async (data: Omit<MatchItem, 'id' | 'responses'>) => {
              try {
                hapticSuccess();
                const res = await api.addMatch(activeTeam.id, data);
                syncTeamState(res.team, res.teams);
                if (res.team.matches[0]) setSelectedMatchId(res.team.matches[0].id);
                showToast(`Добавлен матч: ${data.opponent}`);
              } catch (err) {
                handleActionError(err, 'Не удалось добавить матч');
              }
            }}
            onDeleteMatch={async (matchId) => {
              try {
                hapticLight();
                const res = await api.deleteMatch(activeTeam.id, matchId);
                syncTeamState(res.team, res.teams);
              } catch (err) {
                handleActionError(err, 'Не удалось удалить матч');
              }
            }}
            onAddBenchPlayer={async (nick, role) => {
              try {
                hapticSuccess();
                const res = await api.addMember(activeTeam.id, {
                  nick,
                  gameRole: role,
                  squad: 'bench',
                });
                syncTeamState(res.team);
                showToast(`Добавлен запасной: ${nick}`);
              } catch (err) {
                handleActionError(err, 'Не удалось добавить запасного');
              }
            }}
            onRemoveBenchPlayer={async (playerId) => {
              try {
                hapticLight();
                const res = await api.removeMember(activeTeam.id, playerId);
                syncTeamState(res.team, res.teams);
              } catch (err) {
                handleActionError(err, 'Удалять игроков может только менеджер');
              }
            }}
            onSwapPlayers={async (mainPlayerId, benchPlayerId) => {
              try {
                hapticSuccess();
                const res = await api.swapMembers(
                  activeTeam.id,
                  mainPlayerId,
                  benchPlayerId
                );
                syncTeamState(res.team);
                showToast('Замена выполнена');
              } catch (err) {
                handleActionError(err, 'Не удалось выполнить замену');
              }
            }}
            isAddModalOpen={isAddMatchOpen}
            onCloseAddModal={() => setIsAddMatchOpen(false)}
            onOpenAddModal={() => setIsAddMatchOpen(true)}
          />
        )}

        {activeTab === 'maps' && (
          <MapsView
            maps={activeTeam.maps}
            onCycleMapStatus={async (mapId: CS2MapId) => {
              const target = activeTeam.maps.find((m) => m.id === mapId);
              if (!target) return;
              hapticSelect();
              try {
                const res = await api.updateMap(activeTeam.id, mapId, {
                  status: MAP_CYCLE[target.status],
                });
                syncTeamState(res.team);
              } catch (err) {
                handleActionError(
                  err,
                  'Редактировать маппул могут менеджер, тренер или капитан'
                );
              }
            }}
            onResetPool={async () => {
              hapticLight();
              try {
                const res = await api.resetMaps(activeTeam.id);
                syncTeamState(res.team);
                showToast('Статусы карт сброшены');
              } catch (err) {
                handleActionError(err, 'Недостаточно прав для сброса');
              }
            }}
          />
        )}

        {activeTab === 'demos' && (
          <DemosView
            demos={activeTeam.demos}
            maps={activeTeam.maps}
            onSaveDemo={async (
              payload: Omit<DemoNote, 'id' | 'createdAt'>,
              existingId?: string
            ) => {
              hapticSuccess();
              try {
                const res = existingId
                  ? await api.updateDemo(activeTeam.id, existingId, payload)
                  : await api.addDemo(activeTeam.id, payload);
                syncTeamState(res.team);
                showToast(existingId ? 'Заметка обновлена' : 'Заметка сохранена');
              } catch (err) {
                handleActionError(err, 'Не удалось сохранить заметку');
              }
            }}
            onDeleteDemo={async (id) => {
              hapticLight();
              try {
                const res = await api.deleteDemo(activeTeam.id, id);
                syncTeamState(res.team);
              } catch (err) {
                handleActionError(err, 'Не удалось удалить заметку');
              }
            }}
            isModalOpen={isDemoModalOpen}
            onOpenModal={() => setIsDemoModalOpen(true)}
            onCloseModal={() => setIsDemoModalOpen(false)}
          />
        )}

        {activeTab === 'settings' && (
          <TeamSettingsView
            key={activeTeam.id}
            team={activeTeam}
            config={config}
            onTeamUpdated={syncTeamState}
            onOpenCreateTeam={() => setOnboardingOverlay('create')}
            onOpenJoinTeam={() => setOnboardingOverlay('join')}
            onToast={showToast}
          />
        )}
      </main>

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[4px] bg-[#1F2228] border border-[#B4FF39]/60 text-xs font-semibold text-[#F5F6F7] shadow-lg max-w-[90vw] truncate sheet-panel"
        >
          {toastMessage}
        </div>
      )}

      {/* Profile Editor Full-Screen Modal */}
      {myMember && (
        <ProfileModal
          key={`${activeTeam.id}-${myMember.id}-${myMember.nick}-${myMember.gameRole}-${isProfileOpen}`}
          isOpen={isProfileOpen}
          currentNick={myMember.nick}
          currentRole={myMember.gameRole}
          onSave={async (nick, role) => {
            try {
              hapticSuccess();
              const res = await api.updateMyProfile(activeTeam.id, {
                nick,
                gameRole: role,
              });
              syncTeamState(res.team);
              showToast(`Профиль обновлён: ${nick}`);
            } catch (err) {
              handleActionError(err, 'Не удалось обновить профиль');
            }
          }}
          onClose={() => setIsProfileOpen(false)}
        />
      )}

      {/* Fully Opaque Mobile Bottom Tab Bar (4 tabs: Матчи, Карты, Демки, Команда) */}
      <nav
        aria-label="Навигация по разделам"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#16181C] border-t border-[#292D34] pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#B4FF39] ${
                  active ? 'text-[#B4FF39]' : 'text-[#9AA0AA] active:text-[#F5F6F7]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-4 right-4 h-[2px] bg-[#B4FF39]"
                  />
                )}
                <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[11px] font-semibold leading-none tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
